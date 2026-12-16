"""Run from backend/:  .venv\\Scripts\\python -m pytest tests -q   (no network, no calls)"""
import asyncio
import os
import tempfile
import uuid
from datetime import date, datetime, timedelta, timezone

os.environ.update(
    DATABASE_URL="sqlite:///" + os.path.join(tempfile.mkdtemp(), "t.db").replace("\\", "/"),
    STATIC_DIR=tempfile.mkdtemp(), VOICE_LIVE="false", VOICE_TOOL_TOKEN="tok", SARVAM_API_KEY="",
)

import pytest  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.agronomy import irrigation  # noqa: E402
from app.api import auth, voice  # noqa: E402
from app.connectors import sachet  # noqa: E402
from app.core.config import get_settings  # noqa: E402
from app.db.database import SessionLocal, init_db  # noqa: E402
from app.db.models import CallLog, DamageReport, Farm, VoiceProfile  # noqa: E402
from app.voice import calls  # noqa: E402
from app.workers import voice_worker  # noqa: E402

init_db()
app = FastAPI()
app.include_router(auth.router)
app.include_router(voice.router)
client = TestClient(app)
TOOL = {"Authorization": "Bearer tok"}
_n = iter(range(9800000000, 9800009999))


@pytest.fixture(autouse=True)
def _daytime(monkeypatch):
    monkeypatch.setattr(calls, "in_calling_hours", lambda now=None: True)
    voice_worker._handled.clear()
    db = SessionLocal()  # each test starts with no farmer to call
    db.query(VoiceProfile).delete()
    db.query(CallLog).delete()
    db.query(DamageReport).delete()
    db.commit()
    db.close()


def farmer(allowed=True, lat=21.32, lon=74.88):
    r = client.post("/auth/register", json={"device_id": str(uuid.uuid4())}).json()
    h, phone = {"Authorization": f"Bearer {r['token']}"}, f"+91{next(_n)}"
    p = client.put("/profile", headers=h, json={"name": "Ramesh", "mobile": phone, "calls_allowed": allowed})
    assert p.status_code == 200, p.text
    db = SessionLocal()
    db.add(Farm(id=str(uuid.uuid4()), user_id=r["user_id"], name="F", area=1, crop="Onion", latitude=lat, longitude=lon))
    db.commit()
    db.close()
    return h, phone


def alert(poly, kind="hail", aid="1"):
    return {"id": aid, "kind": kind, "polygons": [poly], "status": "Actual", "msgType": "Alert",
            "expires": datetime.now(timezone.utc) + timedelta(hours=3)}


SQUARE = [(21.0, 74.0), (22.0, 74.0), (22.0, 75.0), (21.0, 75.0)]


def poll(monkeypatch, *alerts):
    async def fake(skip):
        return [a for a in alerts if a["id"] not in skip]
    monkeypatch.setattr(sachet, "fetch_dangers", fake)
    return asyncio.run(voice_worker.poll_alerts())


def test_alert_calls_only_fields_inside_and_only_once(monkeypatch):
    farmer()
    farmer(lat=10.0, lon=76.0)
    assert poll(monkeypatch, alert(SQUARE)) == 1
    assert poll(monkeypatch, alert(SQUARE, aid="2")) == 0  # an updated alert, same danger


def test_no_consent_and_opt_out_mean_no_call(monkeypatch):
    farmer(allowed=False)
    h, phone = farmer()
    assert client.post("/voice/tools/stop-calls", headers=TOOL, json={"phone": phone}).status_code == 200
    assert poll(monkeypatch, alert(SQUARE)) == 0
    assert client.post("/voice/demo-call", headers=h, json={}).status_code == 409


def test_drill_never_sounds_real_and_daily_limit_holds(monkeypatch):
    monkeypatch.setattr(get_settings(), "voice_max_demo_calls_per_day", 3)
    h, _ = farmer()
    for _ in range(3):
        r = client.post("/voice/demo-call", headers=h, json={"kind": "hail"})
        assert r.json()["simulated"] is True and "चाचणी" in r.json()["message"]
    assert client.post("/voice/demo-call", headers=h, json={"kind": "hail"}).status_code == 409


def test_live_call_needs_allowed_number(monkeypatch):
    h, phone = farmer()
    s, posted = get_settings(), []
    monkeypatch.setattr(calls, "is_live", lambda: True)

    class Fake:
        def __init__(self, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): pass

        async def post(self, url, json, headers):
            posted.append(json)
            return type("R", (), {"raise_for_status": lambda s: None, "json": lambda s: {"attempt_id": "a1"}})()

    monkeypatch.setattr(calls.httpx, "AsyncClient", Fake)
    assert client.post("/voice/demo-call", headers=h, json={}).status_code == 409 and not posted
    monkeypatch.setattr(s, "voice_allowed_numbers", phone)
    r = client.post("/voice/demo-call", headers=h, json={})
    assert r.status_code == 200 and posted[0]["user_config"]["user_phone_number"] == phone
    assert posted[0]["app_config"]["agent_variables"]["opening_line"] == r.json()["message"]
    hook = posted[0]["webhook_config"]["url"].split("/voice/")[1]
    body = {"status": "connected", "duration": 20, "attempt_id": "a1"}
    assert client.post("/voice/" + hook[:-3] + "bad", json=body).status_code == 401
    assert client.post("/voice/" + hook, json=body).status_code == 200
    assert client.get("/voice/calls", headers=h).json()[0]["status"] == "connected"


def test_tools_need_token_and_phone_is_unique():
    _, phone = farmer()
    assert client.post("/voice/tools/context", json={"phone": phone}).status_code == 401
    assert client.post("/voice/tools/context", headers=TOOL, json={"phone": phone}).json()["farmer_name"] == "Ramesh"
    assert client.post("/voice/tools/context", headers=TOOL, json={"phone": "+919000000001"}).json() == {"known": False}
    r = client.post("/auth/register", json={"device_id": str(uuid.uuid4())}).json()
    dup = client.put("/profile", headers={"Authorization": f"Bearer {r['token']}"}, json={"name": "X", "mobile": phone})
    assert dup.status_code == 409


def test_damage_clock_does_not_restart_and_docket_stops_reminders():
    _, phone = farmer()
    one = client.post("/voice/tools/damage", headers=TOOL, json={"phone": phone, "cause": "hail", "hours_ago": 30}).json()
    two = client.post("/voice/tools/damage", headers=TOOL, json={"phone": phone, "cause": "hail", "hours_ago": 1}).json()
    assert one["hours_left"] in (41, 42) and two["hours_left"] in (41, 42)
    assert asyncio.run(voice_worker.run_follow_ups()) == 1
    assert asyncio.run(voice_worker.run_follow_ups()) == 0
    client.post("/voice/tools/docket", headers=TOOL, json={"phone": phone, "docket_number": "AB123"})
    db = SessionLocal()
    db.query(DamageReport).update({"deadline_at": datetime.now(timezone.utc) + timedelta(hours=5)})
    db.commit()
    assert asyncio.run(voice_worker.run_follow_ups()) == 0


def test_next_day_damage_check(monkeypatch):
    farmer()
    poll(monkeypatch, alert(SQUARE))
    db = SessionLocal()
    db.query(CallLog).update({"follow_up_at": datetime.now(timezone.utc) - timedelta(hours=1)})
    db.commit()
    assert asyncio.run(voice_worker.run_follow_ups()) == 1
    assert asyncio.run(voice_worker.run_follow_ups()) == 0


def test_soil_answer_is_saved():
    _, phone = farmer()
    assert client.post("/voice/tools/observation", headers=TOOL, json={"phone": phone, "soil_feel": "dry"}).json() == {"saved": 1}
    assert "dry" in client.post("/voice/tools/context", headers=TOOL, json={"phone": phone}).json()["last_soil_feel"]


def test_alert_parsing():
    xml = ('<cap:alert xmlns:cap="urn:x"><cap:status>Actual</cap:status><cap:msgType>Update</cap:msgType>'
           '<cap:info><cap:expires>2026-12-03T16:00:00+05:30</cap:expires></cap:info></cap:alert>')
    a = sachet.parse_alert(xml)
    assert sachet.is_active(a, datetime(2026, 12, 3, 10, 0, tzinfo=timezone.utc))
    assert not sachet.is_active(a, datetime(2026, 12, 3, 11, 0, tzinfo=timezone.utc))
    assert sachet.parse_feed('<a href="x?identifier=12">Hail &amp; rain</a>') == [("12", "Hail & rain")]
    assert sachet.danger_kind("Light rain with Thunderstorm") is None
    assert sachet.danger_kind("Heavy to very heavy rain likely") == "heavy rain"
    with pytest.raises(ValueError):
        sachet.parse_alert("<!DOCTYPE x><x/>")


def test_irrigation_trust_order():
    t = date(2026, 12, 3)
    base = dict(crop="onion", et0_mm=[5, 5, 5], rain_mm=[0, 0, 0], today=t, soil_type="Black")
    assert irrigation.decide(**base, vwc=0.24)["decision"] == "ask_farmer"  # model alone never says irrigate
    assert irrigation.decide(**base, vwc=0.24, feel="dry", feel_on=t)["decision"] == "irrigate"
    assert irrigation.decide(**base, vwc=0.24, irrigated_on=t)["decision"] == "wait"
    stale = irrigation.decide(**base, vwc=0.24, feel="dry", feel_on=t - timedelta(days=2), irrigated_on=t)
    assert stale["soil_source"] == "recent irrigation"
    assert irrigation.decide(**{**base, "rain_mm": [60, 0, 0]}, feel="dry", feel_on=t)["decision"] == "wait"
    assert irrigation.crop_coefficient("onion", t - timedelta(days=5), t) < irrigation.crop_coefficient("onion", t - timedelta(days=60), t)


def test_spoken_answer_rules(monkeypatch):
    from app.voice import answer as sp

    assert sp.is_watering_question("Should I water my onion today?")
    assert sp.is_watering_question("Does my crop need irrigation?")
    assert not sp.is_watering_question("Flood water damaged my crop, what should I do?")
    assert not sp.is_watering_question("Will it rain tomorrow?")
    assert sp.numbers_ok("About 30 degrees, Rs 1,850", "30.1 degrees; Rs 1850")
    assert not sp.numbers_ok("Give 4 mm", "11.3 mm")
    assert sp.numbers_ok("Check 4 inches down", "")
    assert sp._CROP_HEALTH.search("How is my crop doing?")
    assert not sp._CROP_HEALTH.search("How is the weather?")

    async def weather(decision):
        return {"irrigation": {"advice": {"decision": decision}}, "findings": [{"domain": "weather", "summary": "30 degrees"}]}

    farm = {"farm_id": "x", "crop": "Onion", "latitude": 1.0, "longitude": 1.0, "soil_type": None, "sowing_date": None}
    for d in ("irrigate", "wait", "ask_farmer"):
        monkeypatch.setattr(sp.nodes, "weather_node", lambda st, d=d: weather(d))
        out = asyncio.run(sp.answer(farm, "u", None, "Should I water my crop?"))
        assert out["answer"] == sp._WATERING[d]
    assert asyncio.run(sp.answer(farm, "u", None, "How much pesticide?"))["needs_human"] is True

    async def none(*a):
        return {}

    for n in ("disease_node", "ndvi_node"):
        monkeypatch.setattr(sp.nodes, n, none)
    monkeypatch.setattr(sp, "_soil", none)

    class Bad:
        async def ainvoke(self, prompt):
            return type("R", (), {"content": "Give 4 mm now."})()

    monkeypatch.setattr(sp, "get_llm", lambda: Bad())
    out = asyncio.run(sp.answer(farm, "u", None, "How is the weather?"))
    assert out["needs_human"] is True and "4" not in out["answer"]


def test_number_works_from_either_call_direction():
    _, phone = farmer()
    for body in ({"phone": phone, "caller_id": ""}, {"phone": "", "caller_id": phone}, {"phone": "{{farmer_phone}}", "caller_id": phone}):
        assert client.post("/voice/tools/context", headers=TOOL, json=body).json()["known"] is True
    assert client.post("/voice/tools/context", headers=TOOL, json={}).status_code == 422
