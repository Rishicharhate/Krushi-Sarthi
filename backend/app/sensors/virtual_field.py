"""The simulator: a pretend field with a pretend probe in it.

It exists only because the project has no probe yet. It keeps the field's
soil values, lets the demo change the field (rain, fertilizer, dry spell...),
and every few seconds "reads" it like a 7-in-1 RS485 soil probe would:
moisture %, temperature °C, pH, EC µS/cm and N, P, K mg/kg, with a little
noise and the probe's rounding. The reading then goes through ingest(), the
same function a real probe's message goes through.

Values drift towards the field's new condition over about a minute instead of
jumping, the way real soil changes (only much faster, so a demo can show it).
"""
import hashlib
import json
import math
import random
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import Farm, SoilProbe
from app.sensors.ingest import aware, ingest, prune, utcnow

_IST = timezone(timedelta(hours=5, minutes=30))

# What can happen to the field: id -> (button label, what happened, changes from the
# healthy field). A number is the new level; ("x", n) multiplies it; ("+", n) adds to it.
EVENTS: dict[str, tuple[str, str, dict]] = {
    "healthy": ("Healthy field", "Soil back to a well-kept field.", {}),
    "dry": ("Dry spell", "No rain or irrigation for many days.", {"moisture": 9, "temperature": ("+", 3)}),
    "irrigate": ("Irrigate", "The farmer irrigated the field.", {"moisture": 30}),
    "rain": ("Heavy rain", "Very heavy rain: the field floods and some nitrogen washes out.",
             {"moisture": 56, "nitrogen": ("x", 0.75), "ec": ("x", 0.7)}),
    "low_n": ("Nitrogen used up", "The crop has used up most of the nitrogen.", {"nitrogen": 95}),
    "fertilizer": ("Add fertilizer", "NPK fertilizer was added.", {"nitrogen": 205, "phosphorus": 18, "potassium": 175, "ec": ("x", 1.5)}),
    "poor": ("Worn-out soil", "Years of the same crop without manure: N, P and K are all low.",
             {"nitrogen": 90, "phosphorus": 3.5, "potassium": 40}),
    "acidic": ("Acidic soil", "The soil has turned acidic.", {"ph": 5.2}),
    "salty": ("Salty soil", "Salt from saline irrigation water has built up.", {"ec": 2600}),
    "fault": ("Probe pulled out", "The probe is out of the soil, so it reads zero.", {}),
}
_NOISE = {"moisture": 0.4, "temperature": 0.15, "ph": 0.03, "ec": 12, "nitrogen": 2.5, "phosphorus": 0.4, "potassium": 2.5}
_DIGITS = {"moisture": 1, "temperature": 1, "ph": 1, "ec": 0, "nitrogen": 0, "phosphorus": 0, "potassium": 0}
_SPEED = 0.3  # share of the gap to the new condition closed per reading


def _baseline(farm: Farm) -> dict:
    """A healthy field, a little different for every farm."""
    r = random.Random(int(hashlib.md5(farm.id.encode()).hexdigest()[:8], 16))
    heavy = any(w in (farm.soil_type or "").lower() for w in ("black", "clay", "regur"))
    return {
        "moisture": (33 if heavy else 28) + r.uniform(-2, 2),
        "ph": (7.3 if heavy else 7.0) + r.uniform(-0.15, 0.15),
        "ec": 450 + r.uniform(-60, 60),
        "nitrogen": 160 + r.uniform(-12, 12),  # mg/kg; x2.24 = about 360 kg/ha, "Medium"
        "phosphorus": 14 + r.uniform(-1.5, 1.5),  # about 31 kg/ha, "High"
        "potassium": (170 if heavy else 145) + r.uniform(-10, 10),  # 320-380 kg/ha, "High"
    }


def _target(farm: Farm, event: str, now: datetime) -> dict:
    t = _baseline(farm)
    hour = now.astimezone(_IST).hour + now.minute / 60
    t["temperature"] = 25 + 5 * math.sin(2 * math.pi * (hour - 9) / 24)  # warmest mid-afternoon
    for k, v in EVENTS[event][2].items():
        if isinstance(v, tuple):
            t[k] = t[k] * v[1] if v[0] == "x" else t[k] + v[1]
        else:
            t[k] = v
    return t


def state(probe: SoilProbe) -> dict:
    return json.loads(probe.field_state or "{}")


def set_event(db: Session, probe: SoilProbe, event: str) -> None:
    s = state(probe)
    s["event"] = event
    probe.field_state = json.dumps(s)
    db.commit()


def read_probe(probe: SoilProbe, farm: Farm, now: datetime, rng: random.Random | None = None) -> dict:
    """Moves the pretend field one step and returns what the probe would send."""
    rng = rng or random.Random()
    s = state(probe)
    event = s.get("event", "healthy")
    target = _target(farm, event, now)
    v = s.get("v") or dict(target)
    for k, goal in target.items():
        v[k] = v[k] + (goal - v[k]) * _SPEED
    s["v"], s["event"] = v, event
    probe.field_state = json.dumps(s)
    if event == "fault":  # a probe lying on the ground: no water, no salt, no nutrients
        return {k: 0.0 for k in v} | {"temperature": round(v["temperature"] + rng.uniform(4, 6), 1)}
    return {k: round(max(0.0, v[k] + rng.gauss(0, _NOISE[k])), _DIGITS[k]) for k in v}


def tick(db: Session, now: datetime | None = None) -> int:
    """Every simulated probe that is due sends one reading. A real probe sends
    every 15 minutes; while someone watches the app screen, the simulator
    sends every few seconds so changes can be seen. Returns readings sent."""
    now = now or utcnow()
    cfg = get_settings()
    sent = 0
    for probe in db.query(SoilProbe).filter(SoilProbe.mode == "simulated").all():
        watched = probe.watched_at is not None and now - aware(probe.watched_at) < timedelta(minutes=10)
        every = timedelta(seconds=cfg.soil_probe_seconds) if watched else timedelta(minutes=15)
        last = aware(probe.last_reading_at)
        if last is not None and now - last < every - timedelta(milliseconds=300):
            continue
        farm = db.get(Farm, probe.farm_id)
        if farm is None:
            continue
        ingest(db, probe, read_probe(probe, farm, now) | {"measured_at": now}, source="simulated")
        sent += 1
    prune(db)
    return sent
