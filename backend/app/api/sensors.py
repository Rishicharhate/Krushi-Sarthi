"""Soil probe endpoints.

POST /sensors/readings   a real probe (ESP32 + RS485 soil probe) sends a reading
GET  /sensors/live       what the app shows: latest reading, health, history
POST /sensors/simulator  change the pretend field (simulator only)
GET  /sensors/device     address and key to put in a real probe
POST /sensors/calibrate  match the probe's N, P, K to a lab soil test

A real probe and the simulator end in the same ingest() call, see
app/sensors/ingest.py.
"""
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agronomy.soil_health import MG_KG_TO_KG_HA, assess
from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.database import get_db
from app.db.models import Farm, SoilProbe, SoilReading, User
from app.sensors import virtual_field
from app.sensors.ingest import aware, calibrate, calibrated, good_readings, ingest, probe_for, utcnow

router = APIRouter(prefix="/sensors", tags=["sensors"])
_OFFLINE_AFTER = timedelta(minutes=45)  # a real probe sends every 15 minutes


class DeviceReading(BaseModel):
    """Exactly what a 7-in-1 RS485 soil probe measures, in its own units.
    Leave out what your probe does not measure."""
    moisture: float | None = Field(None, description="volumetric water, %")
    temperature: float | None = Field(None, description="°C")
    ph: float | None = None
    ec: float | None = Field(None, description="electrical conductivity, µS/cm")
    nitrogen: float | None = Field(None, description="mg/kg")
    phosphorus: float | None = Field(None, description="mg/kg")
    potassium: float | None = Field(None, description="mg/kg")


class SimulatorEvent(BaseModel):
    farm_id: str
    event: str


class LabTest(BaseModel):
    farm_id: str
    nitrogen: float | None = Field(None, description="mg/kg, from the lab report")
    phosphorus: float | None = None
    potassium: float | None = None


def _farm(db: Session, user: User, farm_id: str | None) -> Farm:
    q = db.query(Farm).filter(Farm.user_id == user.id)
    farm = q.filter(Farm.id == farm_id).first() if farm_id else q.filter(Farm.is_active.is_(True)).first() or q.first()
    if farm is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Farm not found.")
    return farm


@router.post("/readings")
def device_reading(body: DeviceReading, x_device_key: str = Header(...), db: Session = Depends(get_db)) -> dict:
    """The only thing a real probe needs: this address and its key."""
    probe = db.query(SoilProbe).filter(SoilProbe.device_key == x_device_key).first()
    if probe is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unknown device key.")
    reading = ingest(db, probe, body.model_dump(), source="device")
    farm = db.get(Farm, probe.farm_id)
    return {"ok": True, "fault": reading.fault,
            "health": None if reading.fault else assess(calibrated(reading, probe), farm.soil_type).overall}


@router.get("/live")
def live(farm_id: str | None = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    farm = _farm(db, user, farm_id)
    probe = probe_for(db, farm)
    probe.watched_at = utcnow()  # the simulator speeds up while someone is looking
    db.commit()
    if probe.mode == "simulated" and probe.last_reading_at is None and get_settings().soil_simulator:
        virtual_field.tick(db)  # the very first view should not wait for the next tick
    return view(db, probe, farm)


def view(db: Session, probe: SoilProbe, farm: Farm) -> dict:
    latest = (db.query(SoilReading).filter(SoilReading.probe_id == probe.id)
              .order_by(SoilReading.measured_at.desc(), SoilReading.id.desc()).first())
    good = good_readings(db, probe, 60)
    health = assess(calibrated(good[0], probe) if good else {}, farm.soil_type)
    last = aware(probe.last_reading_at)
    if last is None:
        link = "waiting"
    elif probe.mode == "device" and utcnow() - last > _OFFLINE_AFTER:
        link = "offline"
    else:
        link = "live"
    state = virtual_field.state(probe)

    def point(r: SoilReading) -> dict:
        v = calibrated(r, probe)
        kg = {k[0]: None if v[k] is None else round(v[k] * MG_KG_TO_KG_HA) for k in ("nitrogen", "phosphorus", "potassium")}
        return {"t": aware(r.measured_at).isoformat(), "moisture": v["moisture"], "ph": v["ph"], **kg}

    return {
        "farm_id": farm.id,
        "farm_name": farm.name,
        "mode": probe.mode,  # simulated | device
        "link": link,  # live | offline | waiting
        "last_reading_at": last.isoformat() if last else None,
        "interval_seconds": get_settings().soil_probe_seconds if probe.mode == "simulated" else 900,
        "fault": latest.fault if latest is not None else None,
        "latest": None if latest is None else {"measured_at": aware(latest.measured_at).isoformat(), "source": latest.source,
                                               **calibrated(latest, probe)},
        "calibrated": bool(probe.calibration),
        "health": health.dict(),
        "history": [point(r) for r in reversed(good)],
        "event": state.get("event", "healthy") if probe.mode == "simulated" else None,
        "events": [{"id": k, "label": v[0], "about": v[1]} for k, v in virtual_field.EVENTS.items()],
    }


@router.post("/simulator")
def simulate(body: SimulatorEvent, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """Changes the pretend field. Also switches the farm back to the simulator."""
    if body.event not in virtual_field.EVENTS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Unknown event.")
    farm = _farm(db, user, body.farm_id)
    probe = probe_for(db, farm)
    probe.mode = "simulated"
    virtual_field.set_event(db, probe, body.event)
    return view(db, probe, farm)


@router.get("/device")
def device(request: Request, farm_id: str | None = None, db: Session = Depends(get_db),
           user: User = Depends(get_current_user)) -> dict:
    """What to put in a real probe's program (hardware/esp32_soil_probe)."""
    probe = probe_for(db, _farm(db, user, farm_id))
    base = get_settings().public_base_url.rstrip("/") or str(request.base_url).rstrip("/")
    url = f"{base}{get_settings().api_v1_prefix}/sensors/readings"
    example = '{"moisture": 31.5, "temperature": 26.1, "ph": 7.1, "ec": 460, "nitrogen": 158, "phosphorus": 14, "potassium": 150}'
    return {"url": url, "device_key": probe.device_key, "example": example,
            "curl": f"curl -X POST {url} -H \"Content-Type: application/json\" -H \"X-Device-Key: {probe.device_key}\" -d '{example}'"}


@router.post("/calibrate")
def lab_calibrate(body: LabTest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """Low-cost probes estimate N, P and K, so they drift from a lab test. One lab
    test fixes the scale; repeat it each season."""
    probe = probe_for(db, _farm(db, user, body.farm_id))
    if not good_readings(db, probe, 1):
        raise HTTPException(status.HTTP_409_CONFLICT, "No readings from this probe yet.")
    return {"multipliers": calibrate(db, probe, body.model_dump(exclude={"farm_id"}))}
