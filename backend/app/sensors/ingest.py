"""The one door every soil reading comes through.

    real probe  -> POST /api/sensors/readings --+
                                                +--> ingest() -> checks -> database -> app
    simulator   -> virtual_field.tick() --------+

Both hand ingest() the same JSON fields in the same units. Everything after
this point (range checks, calibration, health rules, history, alerts, the app
screen) cannot tell them apart, except for the `source` label kept for
honesty. Replacing the simulator with a real probe therefore changes nothing
downstream.
"""
import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.agronomy.soil_health import FIELDS, assess, out_of_range
from app.db.models import Farm, Notification, SoilProbe, SoilReading

NUTRIENTS = ("nitrogen", "phosphorus", "potassium")
_AGREE = 3  # readings in a row that must agree before the farmer is alerted
KEEP_DAYS = 3


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def aware(t: datetime | None) -> datetime | None:
    """SQLite gives times back without a timezone; they were stored in UTC."""
    return t.replace(tzinfo=timezone.utc) if t is not None and t.tzinfo is None else t


def probe_for(db: Session, farm: Farm) -> SoilProbe:
    """Every farm has a probe. A new one starts as the simulator."""
    probe = db.query(SoilProbe).filter(SoilProbe.farm_id == farm.id).first()
    if probe is None:
        probe = SoilProbe(id=str(uuid.uuid4()), farm_id=farm.id, device_key=secrets.token_urlsafe(18), mode="simulated")
        db.add(probe)
        db.commit()
    return probe


def ingest(db: Session, probe: SoilProbe, payload: dict, source: str) -> SoilReading:
    """payload: any of FIELDS (probe units), plus an optional "measured_at"."""
    values = {k: (None if payload.get(k) is None else float(payload[k])) for k in FIELDS}
    when = payload.get("measured_at") or utcnow()
    if isinstance(when, str):
        when = datetime.fromisoformat(when.replace("Z", "+00:00"))
    when = aware(when)
    bad = out_of_range(values)
    reading = SoilReading(probe_id=probe.id, measured_at=when, source=source, fault=", ".join(bad) or None, **values)
    db.add(reading)
    if source == "device":
        probe.mode = "device"  # a real probe has spoken: the simulator stops for this farm
    probe.last_reading_at = max(filter(None, [aware(probe.last_reading_at), when]))
    db.commit()
    if not bad:
        _alert_on_change(db, probe)
    return reading


def calibrated(reading: SoilReading, probe: SoilProbe) -> dict:
    """The reading as we believe it, after the probe's lab-test calibration."""
    factor = json.loads(probe.calibration or "{}")
    return {k: (None if getattr(reading, k) is None else round(getattr(reading, k) * factor.get(k, 1.0), 2)) for k in FIELDS}


def good_readings(db: Session, probe: SoilProbe, n: int) -> list[SoilReading]:
    """Newest first, faulty ones left out."""
    return (db.query(SoilReading).filter(SoilReading.probe_id == probe.id, SoilReading.fault.is_(None))
            .order_by(SoilReading.measured_at.desc(), SoilReading.id.desc()).limit(n).all())


def _alert_on_change(db: Session, probe: SoilProbe) -> None:
    farm = db.get(Farm, probe.farm_id)
    recent = good_readings(db, probe, _AGREE)
    results = [assess(calibrated(r, probe), farm.soil_type) for r in recent]
    if len(results) < _AGREE or len({r.status for r in results}) != 1:
        return  # one odd reading is noise, not news
    now = results[0]
    if now.status == probe.last_status:
        return
    before, probe.last_status = probe.last_status, now.status
    if before is not None:
        title = f"Soil at {farm.name}: {now.overall}"
        db.add(Notification(id=str(uuid.uuid4()), user_id=farm.user_id, title=title, message=now.summary,
                            category="Soil Alerts", icon="soil"))  # the app has an icon for this category
    db.commit()


def calibrate(db: Session, probe: SoilProbe, lab: dict) -> dict:
    """lab: N, P, K from a soil lab test (Soil Health Card), in mg/kg like the
    probe. Each multiplier makes the average of the last 10 good readings match
    the lab. Done once per probe, then again each time the soil is tested."""
    recent = good_readings(db, probe, 10)
    factor = json.loads(probe.calibration or "{}")
    for k in NUTRIENTS:
        seen = [getattr(r, k) for r in recent if getattr(r, k)]
        if lab.get(k) and seen:
            factor[k] = round(lab[k] / (sum(seen) / len(seen)), 3)
    probe.calibration = json.dumps(factor)
    db.commit()
    return factor


def prune(db: Session) -> None:
    db.query(SoilReading).filter(SoilReading.measured_at < utcnow() - timedelta(days=KEEP_DAYS)).delete()
    db.commit()
