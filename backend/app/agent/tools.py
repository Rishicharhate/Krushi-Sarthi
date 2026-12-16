"""Thin, typed wrappers the specialist nodes call. Every external/DB read the
agent can see goes through here, one function per data source — matching
docs/IMPLEMENTATION_PLAN.md §3.3's tool table. The agent never calls a
connector or the DB directly from a node.
"""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.agronomy import irrigation as irrigation_rules
from app.agronomy import soil_status, water_balance
from app.connectors import agmarknet, open_meteo, sentinel, soilgrids
from app.db.models import DiseaseScan, FarmObservation


async def fetch_weather_and_irrigation(
    db: Session, lat: float, lon: float, crop: str, days: int = 3,
    farm_id: str | None = None, sowing: date | None = None, soil_type: str | None = None,
) -> dict:
    current = await open_meteo.get_current_weather(db, lat, lon)
    et0 = await open_meteo.get_et0(db, lat, lon, days)
    irrigation = water_balance.irrigation_need_mm(et0["et0_mm"], et0["rainfall_mm"], crop)
    vwc = None
    try:
        vwc = (await open_meteo.get_soil_moisture(db, lat, lon) or {}).get("vwc")
    except Exception:  # noqa: BLE001 — decide() handles a missing estimate
        pass
    said = latest_observations(db, farm_id) if farm_id else {}
    feel, watered = said.get("soil_feel"), said.get("irrigated_on")
    # "Dry" in the morning, watered at noon: decide() compares days only.
    if feel and watered and watered.created_at >= feel.created_at and watered.observed_on >= feel.observed_on:
        feel = None
    irrigation["advice"] = irrigation_rules.decide(
        crop, et0["et0_mm"], et0["rainfall_mm"], datetime.now(ZoneInfo("Asia/Kolkata")).date(),
        sowing=sowing, soil_type=soil_type, vwc=vwc,
        feel=feel.value if feel else None, feel_on=feel.observed_on if feel else None,
        irrigated_on=watered.observed_on if watered else None,
    )
    return {"current": current, "et0": et0, "irrigation": irrigation}


def latest_observations(db: Session, farm_id: str) -> dict[str, FarmObservation]:
    """Newest farmer-reported value of each kind."""
    rows = (
        db.query(FarmObservation).filter(FarmObservation.farm_id == farm_id)
        .order_by(FarmObservation.observed_on, FarmObservation.created_at).all()
    )
    return {r.kind: r for r in rows}


async def fetch_soil(db: Session, lat: float, lon: float) -> dict:
    profile = None
    moisture = None
    try:
        profile = await soilgrids.get_soil_profile(db, lat, lon)
    except Exception:  # noqa: BLE001 — degrade gracefully, same as app/api/soil.py
        pass
    try:
        moisture = await open_meteo.get_soil_moisture(db, lat, lon)
    except Exception:  # noqa: BLE001
        pass

    ph = profile["ph"] if profile and profile.get("ph") is not None else None
    moisture_pct = moisture["moisture_pct"] if moisture else None
    return {
        "ph": ph,
        "ph_status": soil_status.classify_ph(ph) if ph is not None else None,
        "moisture_pct": moisture_pct,
        "moisture_status": soil_status.classify_moisture(moisture_pct) if moisture_pct is not None else None,
    }


async def fetch_ndvi(db: Session, lat: float, lon: float) -> dict | None:
    """Latest cloud-free NDVI reading, None when the field has had no clear
    satellite pass (a real answer, not a failure), or {"pending": True} while
    the imagery is still being fetched in the background."""
    try:
        return await sentinel.get_latest_ndvi(db, lat, lon)
    except sentinel.NdviPending:
        return {"pending": True}
    except Exception:  # noqa: BLE001 — degrade gracefully like the other tools
        return None


async def fetch_market_prices(db: Session, crop: str) -> list[dict]:
    try:
        return await agmarknet.get_prices_india(db, crop)
    except Exception:  # noqa: BLE001
        return []


def fetch_recent_disease_scans(db: Session, user_id: str, days: int = 7, limit: int = 3) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    scans = (
        db.query(DiseaseScan)
        .filter(DiseaseScan.user_id == user_id, DiseaseScan.scanned_at >= cutoff)
        .order_by(DiseaseScan.scanned_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "disease": s.disease,
            "confidence": s.confidence,
            "crop": s.crop,
            "scanned_at": s.scanned_at.isoformat(),
        }
        for s in scans
    ]
