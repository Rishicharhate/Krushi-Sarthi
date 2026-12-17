"""Soil probe: the health rules, the simulator, and the proof that a real probe
goes through exactly the same path. No network."""
import os
import tempfile
import uuid
from datetime import timedelta

os.environ.setdefault("DATABASE_URL", "sqlite:///" + os.path.join(tempfile.mkdtemp(), "t.db").replace("\\", "/"))
os.environ.setdefault("STATIC_DIR", tempfile.mkdtemp())

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.agronomy.soil_health import assess, out_of_range  # noqa: E402
from app.api import auth, sensors  # noqa: E402
from app.db.database import SessionLocal, init_db  # noqa: E402
from app.db.models import Farm, Notification, SoilProbe, User  # noqa: E402
from app.sensors import virtual_field  # noqa: E402
from app.sensors.ingest import utcnow  # noqa: E402

init_db()
app = FastAPI()
app.include_router(auth.router)
app.include_router(sensors.router)
client = TestClient(app)

HEALTHY = {"moisture": 30, "temperature": 26, "ph": 7.0, "ec": 450, "nitrogen": 160, "phosphorus": 14, "potassium": 150}


def farmer(soil="Black"):
    device = str(uuid.uuid4())
    token = client.post("/auth/register", json={"device_id": device}).json()["token"]
    with SessionLocal() as db:
        user = db.query(User).filter(User.device_id == device).one()
        farm = Farm(id=str(uuid.uuid4()), user_id=user.id, name="Test farm", area=2, crop="Onion",
                    soil_type=soil, is_active=True, latitude=21.3, longitude=74.9)
        db.add(farm)
        db.commit()
        return {"Authorization": f"Bearer {token}"}, farm.id, user.id


def ticks(n, start=None):
    """n simulator readings, a few seconds apart."""
    t = start or utcnow()
    with SessionLocal() as db:
        for i in range(n):
            virtual_field.tick(db, t + timedelta(seconds=6 * (i + 1)))
    return t + timedelta(seconds=6 * n)


def test_health_rules():
    assert assess(HEALTHY).overall == "Healthy"
    low_n = assess(HEALTHY | {"nitrogen": 95})  # 213 kg/ha, below 280
    assert low_n.overall == "Needs attention" and "Nitrogen low" in low_n.summary
    poor = assess(HEALTHY | {"nitrogen": 90, "phosphorus": 3})
    assert poor.overall == "Unhealthy" and "Poor fertility" in poor.summary
    assert assess(HEALTHY | {"ph": 5.2}).overall == "Unhealthy"
    assert assess(HEALTHY | {"moisture": 9}).checks[4].level == "Very dry"
    assert assess(HEALTHY | {"moisture": 40}, "Black soil").checks[4].level == "Good"  # black soil holds more water
    assert assess({"moisture": 30}).checks[0].status == "unknown"  # a probe without NPK still works
    assert out_of_range(HEALTHY | {"ph": 14}) and out_of_range(HEALTHY | {"moisture": 0, "ec": 0})
    assert not out_of_range(HEALTHY)
    n = assess(HEALTHY).checks[0]
    assert n.good_from == 280 and "Soil Health Card" in n.source
    assert assess(HEALTHY, "Black").checks[4].healthy == "25% to 43%"  # black soil: the range moves up


def test_simulator_shows_live_readings_and_alerts_on_change():
    h, farm_id, user_id = farmer()
    first = client.get("/sensors/live", headers=h, params={"farm_id": farm_id}).json()
    assert first["mode"] == "simulated" and first["link"] == "live" and first["latest"]["nitrogen"] > 0
    assert first["health"]["overall"] == "Healthy"

    client.post("/sensors/simulator", headers=h, json={"farm_id": farm_id, "event": "poor"})
    ticks(20)
    now = client.get("/sensors/live", headers=h, params={"farm_id": farm_id}).json()
    assert now["health"]["overall"] == "Unhealthy" and now["event"] == "poor"
    assert len(now["history"]) > 10 and now["history"][-1]["n"] < now["history"][0]["n"]
    with SessionLocal() as db:
        alerts = (db.query(Notification).filter(Notification.user_id == user_id, Notification.category == "Soil Alerts")
                  .order_by(Notification.timestamp).all())
    # It may pass through "Needs attention" on the way, but never one alert per reading.
    assert alerts[-1].title == "Soil at Test farm: Unhealthy" and len(alerts) <= 2


def test_probe_pulled_out_is_a_fault_not_a_diagnosis():
    h, farm_id, _ = farmer()
    client.get("/sensors/live", headers=h, params={"farm_id": farm_id})
    client.post("/sensors/simulator", headers=h, json={"farm_id": farm_id, "event": "fault"})
    ticks(2)
    v = client.get("/sensors/live", headers=h, params={"farm_id": farm_id}).json()
    assert "out of the soil" in v["fault"]
    assert v["health"]["overall"] == "Healthy"  # judged on the last good reading


def test_real_probe_replaces_the_simulator_with_nothing_lost():
    h, farm_id, _ = farmer()
    client.get("/sensors/live", headers=h, params={"farm_id": farm_id})
    ticks(3, utcnow() - timedelta(minutes=1))  # so the real probe's reading is the newest
    # What the simulator would send...
    with SessionLocal() as db:
        probe = db.query(SoilProbe).filter(SoilProbe.farm_id == farm_id).one()
        farm = db.get(Farm, farm_id)
        sent = virtual_field.read_probe(probe, farm, utcnow())
    # ...sent by a real probe instead, over HTTP, as hardware/esp32_soil_probe does.
    dev = client.get("/sensors/device", headers=h, params={"farm_id": farm_id}).json()
    assert dev["url"].endswith("/sensors/readings")
    assert client.post("/sensors/readings", headers={"X-Device-Key": "wrong"}, json=sent).status_code == 401
    r = client.post("/sensors/readings", headers={"X-Device-Key": dev["device_key"]}, json=sent)
    assert r.status_code == 200 and r.json()["fault"] is None

    v = client.get("/sensors/live", headers=h, params={"farm_id": farm_id}).json()
    assert v["mode"] == "device" and v["latest"]["source"] == "device" and v["event"] is None
    # The same numbers get the same judgement, whichever path they came by.
    assert v["health"] == assess(sent, "Black").dict()
    assert {k: v["latest"][k] for k in sent} == sent
    # The simulator has stopped for this farm.
    with SessionLocal() as db:
        n = virtual_field.tick(db, utcnow() + timedelta(hours=1))
        assert db.query(SoilProbe).filter(SoilProbe.farm_id == farm_id).one().mode == "device"
    assert v["history"][-1]["n"] == round(sent["nitrogen"] * 2.24)
    # A broken real probe is caught the same way.
    bad = client.post("/sensors/readings", headers={"X-Device-Key": dev["device_key"]}, json=sent | {"ph": 14}).json()
    assert bad["fault"] and bad["health"] is None
    # Going back to the simulator is one button.
    assert client.post("/sensors/simulator", headers=h, json={"farm_id": farm_id, "event": "healthy"}).json()["mode"] == "simulated"
    assert n >= 0


def test_lab_test_calibrates_the_probe():
    h, farm_id, _ = farmer()
    client.get("/sensors/live", headers=h, params={"farm_id": farm_id})
    ticks(10)
    seen = client.get("/sensors/live", headers=h, params={"farm_id": farm_id}).json()["latest"]["nitrogen"]
    m = client.post("/sensors/calibrate", headers=h, json={"farm_id": farm_id, "nitrogen": 100}).json()["multipliers"]
    assert 0.5 < m["nitrogen"] < 0.75
    after = client.get("/sensors/live", headers=h, params={"farm_id": farm_id}).json()
    assert after["calibrated"] and abs(after["latest"]["nitrogen"] - seen * m["nitrogen"]) < 1
