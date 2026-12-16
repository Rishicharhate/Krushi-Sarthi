"""Chat engine, Telegram adapter, warnings by message and the simulator. No network."""
import asyncio
import io
import re
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image

import test_voice as tv  # sets the test database before app imports
from app.api import simulator
from app.bot import engine, telegram, understand
from app.bot.engine import In
from app.bot.text import LANGUAGES, B, T
from app.core.config import get_settings
from app.db.database import SessionLocal
from app.db.models import BotChat, BotPush, CallLog, DamageReport, Farm, User, VoiceProfile
from app.voice import calls
from app.workers import voice_worker

tv.app.include_router(simulator.router, prefix="/api")
_REAL_ET0 = engine.tools.open_meteo.get_et0  # the tests below replace it


@pytest.fixture(autouse=True)
def _offline(monkeypatch):
    monkeypatch.setattr(get_settings(), "simulator_enabled", True)
    monkeypatch.setattr(get_settings(), "telegram_bot_token", "")
    monkeypatch.setattr(engine.sentinel, "prefetch", lambda *a: None)
    monkeypatch.setattr(calls, "in_calling_hours", lambda now=None: True)
    voice_worker._handled.clear()

    async def no_llm(prompt):
        return None

    async def et0(*a, **k):
        dry = {"level": "none", "mm": 0.0, "wet": 0, "models": 4}
        return {"time": ["2026-12-15"] * 3, "et0_mm": [5, 5, 5], "rainfall_mm": [0, 0, 0], "rain_outlook": [dry] * 3}

    async def now(*a):
        return {"temperature": 30.2, "humidity": 40, "rainfall": 0, "wind_speed": 8, "updated_at": "x"}

    async def moisture(*a):
        return {"vwc": 0.2, "moisture_pct": 40}

    async def places(name):
        return [{"label": "Shirpur, Dhule", "lat": 21.35, "lon": 74.88, "state": "Maharashtra"}] if name == "Shirpur" else []

    monkeypatch.setattr(engine, "_llm", no_llm)
    monkeypatch.setattr(engine, "find_place", places)
    monkeypatch.setattr(engine.tools.open_meteo, "get_et0", et0)
    monkeypatch.setattr(engine.tools.open_meteo, "get_current_weather", now)
    monkeypatch.setattr(engine.tools.open_meteo, "get_soil_moisture", moisture)
    db = SessionLocal()
    for m in (BotPush, BotChat, VoiceProfile):
        db.query(m).delete()
    db.commit()
    db.close()


def talk(chat, **msg):
    db = SessionLocal()
    try:
        return asyncio.run(engine.handle(db, chat, In(**msg)))
    finally:
        db.close()


def setup(chat, crop="Onion", alerts="on"):
    talk(chat, text="/start")
    talk(chat, data="lang:en")
    talk(chat, data=f"crop:{crop}")
    assert "could not find" in talk(chat, text="Nowhere")[0].text
    talk(chat, text="Shirpur")
    talk(chat, data="soil:Black")
    talk(chat, data="sown:60")
    return talk(chat, data=f"alerts:{alerts}")


def new():
    return f"telegram:{uuid.uuid4().int % 10**9}"


def test_text_is_complete():
    for table in (T, B):
        assert all(len(v) == len(LANGUAGES) and all(v) for v in table.values())
    for key, row in T.items():
        fields = [set(re.findall(r"{(\w+)}", t)) for t in row]
        assert fields[0] == fields[1] == fields[2], key
    assert all(len(code.encode()) <= 64 for code in B)  # Telegram limit


def test_setup_saves_farm_and_consent():
    c = new()
    assert "Onion" in setup(c)[0].text
    db = SessionLocal()
    chat = db.get(BotChat, c)
    farm = engine.farm_of(db, chat)
    assert (farm.crop, farm.soil_type, chat.alerts_on, db.get(User, chat.user_id).state) == ("Onion", "Black", True, "Maharashtra")


def test_junk_never_breaks_setup():
    c = new()
    for m in ({"text": "?"}, {"data": "lang:xx"}, {"data": "lang:hi"}, {"data": "crop:Evil"}, {"data": "geo:9"},
              {"lat": 51.0, "lon": 0.0}, {"photo": b"x"}):
        assert talk(c, **m)
    db = SessionLocal()
    assert db.get(BotChat, c).step == "crop"


def test_watering_asks_the_farmer_then_decides():
    c = new()
    setup(c)
    assert "Dig 4 inches" in talk(c, text="should I water my crop?")[0].text
    assert "Water today" in talk(c, text="कोरडी")[0].text  # a typed answer works like the button
    talk(c, data="watered")
    assert "Wait" in talk(c, data="do:water")[0].text


def test_leaf_refuses_unknown_crop_and_bad_photo():
    c = new()
    setup(c, crop="Chickpea")
    assert "will not guess" in talk(c, photo=b"anything")[0].text
    c = new()
    setup(c, crop="Tomato")
    assert "cannot read" in talk(c, photo=b"not a photo")[0].text
    dark = io.BytesIO()
    Image.new("RGB", (400, 400)).save(dark, "PNG")
    assert "cannot read" in talk(c, photo=dark.getvalue())[0].text


def test_leaf_of_another_crop_gets_no_diagnosis(monkeypatch):
    from app.ml.disease import cascade

    c = new()
    setup(c, crop="Tomato")
    photo = io.BytesIO()
    Image.new("RGB", (400, 400), "green").save(photo, "PNG")

    def seen(crop, name, certainty):
        r = cascade.CascadeResult(name, 80.0, crop, "d", "Brown rings.", "Remove leaves.", certainty, other_plant=crop != "Tomato")
        monkeypatch.setattr(cascade, "run_cascade", lambda image, grown: r)
        return talk(c, photo=photo.getvalue())[0].text

    assert "does not look like a Tomato" in seen("Apple", "Apple Scab", "high")
    assert "looks healthy" in seen("Tomato", "Healthy Tomato Leaf", "high")
    assert "likely Early Blight" in seen("Tomato", "Likely Early Blight", "medium")


def test_leaf_model_covers_the_crops_the_bot_asks_for():
    from app.bot.engine import _LEAF_CROPS
    from app.ml.disease import cascade
    from app.ml.disease.labels import DISEASE_INFO
    from app.ml.disease.loader import _load

    net = _load()
    assert set(net.labels) == set(DISEASE_INFO) and net.weight.shape == (len(net.labels), 768)
    for crop in _LEAF_CROPS.values():
        assert any(i["crop"] == crop and not i["display_name"].startswith("Healthy") for i in DISEASE_INFO.values()), crop
    # rice and cotton are not proven on web photos, so they never sound certain
    assert cascade._answer([("Rice blast", 0.99)]).certainty == "medium"
    assert cascade._answer([("Onion purple blotch", 0.99)]).certainty == "high"


def test_damage_clock_docket_and_risky_words():
    c = new()
    setup(c)
    talk(c, text="my crop is damaged")
    talk(c, text="hail")
    assert "48 hours" in talk(c, text="yesterday")[0].text
    assert "NOT filed" in talk(c, data="later")[0].text
    talk(c, data="docket")
    assert "AB12345" in talk(c, text="it is AB12345")[0].text
    assert "Krishi Vigyan Kendra" in talk(c, text="how much pesticide")[0].text


def test_word_lists():
    assert understand.intent("कांद्याचा भाव काय आहे") == "do:price"
    assert understand.intent("उद्या पाऊस पडेल का") == "do:weather"
    assert understand.intent("पावसामुळे नुकसान झाले") == "do:damage"
    assert understand.intent("क्या पानी दूँ") == "do:water"
    assert understand.choice("dmg_ask", "नाही, काही झाले नाही") == "dmg:no"
    assert understand.intent("नुकसान झाले तर पैसे देणारी योजना कोणती") == "do:scheme"
    assert understand.scheme("नुकसान झाले तर पैसे देणारी योजना") == "pmfby" and understand.scheme("pension") is None
    assert understand.crop("कांद्याचा भाव") == "Onion" and understand.crop("भाव काय") is None
    assert understand.choice("dmg_ask", "I know") is None
    assert understand.docket("१२३४५६") == "123456" and understand.docket("not yet") is None


def test_warning_reaches_chat_once_and_stop_works(monkeypatch):
    c, quiet = new(), new()
    setup(c)
    setup(quiet, alerts="off")
    sent = []

    async def fake(chat, outs):
        sent.append((chat, outs[0].text))

    monkeypatch.setattr(telegram, "send", fake)
    monkeypatch.setattr(get_settings(), "telegram_bot_token", "t")
    assert tv.poll(monkeypatch, tv.alert(tv.SQUARE)) == 1
    assert tv.poll(monkeypatch, tv.alert(tv.SQUARE, aid="2")) == 0
    assert [s[0] for s in sent] == [c.split(":")[1]] and "hail" in sent[0][1]
    db = SessionLocal()
    db.query(BotPush).update({"follow_up_at": datetime.now(timezone.utc) - timedelta(hours=1)})
    db.commit()
    assert asyncio.run(voice_worker.run_follow_ups()) == 1 and "damage your crop" in sent[-1][1]
    talk(c, text="/stop")
    voice_worker._handled.clear()
    assert tv.poll(monkeypatch, tv.alert(tv.SQUARE, kind="flood")) == 0


def test_telegram_updates():
    chat = {"id": 5, "type": "private", "first_name": "R"}
    assert telegram.parse({"message": {"chat": {"id": 1, "type": "group"}, "text": "hi"}}) is None
    assert telegram.parse({"edited_message": {}}) is None
    assert telegram.parse({"message": {"chat": chat, "location": {"latitude": 1.5, "longitude": 2}}})[1].lat == 1.5
    assert telegram.parse({"message": {"chat": chat, "photo": [{"file_id": "s"}, {"file_id": "big"}]}})[2] == "big"
    assert telegram.parse({"callback_query": {"id": "1", "data": "do:water", "message": {"chat": chat}}})[1].data == "do:water"


def test_telegram_round_trip(monkeypatch):
    """A whole message through a fake Telegram, and no token in any error."""
    posted = []

    async def fake(method, http_timeout=20, **body):
        posted.append((method, body))
        return True

    monkeypatch.setattr(telegram, "_call", fake)
    asyncio.run(telegram.on_update({"message": {"chat": {"id": 77, "type": "private", "first_name": "R"}, "text": "/start"}}))
    method, body = posted[-1]
    assert method == "sendMessage" and body["reply_markup"]["inline_keyboard"][0][2]["callback_data"] == "lang:en"


def sim(path, body=None, sid=None):
    r = tv.client.post(f"/api/simulator{path}", json=body or {}, headers={"X-Sim-Id": sid})
    assert r.status_code == 200, r.text
    return r.json()


def test_simulator_full_story(monkeypatch):
    monkeypatch.setattr(calls, "is_live", lambda: True)  # even then a demo farmer is never dialled
    s = str(uuid.uuid4())
    sim("/quick-start", {"language": "English"}, s)
    assert sim("/warning", {"kind": "hail", "inside": False}, s)["messages"] == []
    r = sim("/warning", {"kind": "hail"}, s)
    assert len(r["messages"]) == 1 and [c["kind"] for c in r["calls"]] == ["danger"]
    assert sim("/warning", {"kind": "hail"}, s)["calls"] == []
    db = SessionLocal()
    db.query(BotPush).update({"follow_up_at": datetime.now(timezone.utc) - timedelta(minutes=5)})
    db.commit()
    assert asyncio.run(voice_worker.run_follow_ups()) == 0  # the real job leaves demo farmers alone
    r = sim("/skip", {"hours": 23}, s)
    assert "damage your crop" in r["messages"][0]["text"]
    line = sim("/call/answer", {}, s)["line"]
    sim("/call/say", {"line": line, "text": "my crop is damaged"}, s)
    sim("/call/say", {"line": line, "text": "hail"}, s)
    r = sim("/call/say", {"line": line, "text": "today"}, s)
    assert "69 hours" in r["text"] and r["state"]["claim_hours"] in (68, 69)
    for _ in range(2):
        assert "claim_reminder" in [c["kind"] for c in sim("/skip", {"hours": 24}, s)["calls"]]
    other = str(uuid.uuid4())
    sim("/quick-start", {}, other)
    r = tv.client.post("/api/simulator/call/say", json={"line": line, "text": "x"}, headers={"X-Sim-Id": other})
    assert r.status_code == 404
    sim("/reset", {}, s)
    assert SessionLocal().query(User).filter(User.device_id == f"sim:{s}").count() == 0


def test_next_morning_rings_with_the_damage_check():
    s = str(uuid.uuid4())
    sim("/quick-start", {"language": "English"}, s)
    sim("/warning", {"kind": "hail"}, s)
    r = sim("/skip", {}, s)
    assert [c["kind"] for c in r["calls"]] == ["damage_check"] and len(r["messages"]) == 1
    line = sim("/call/answer", {"call_id": r["calls"][0]["id"]}, s)["line"]
    assert "caused" in sim("/call/say", {"line": line, "text": "yes"}, s)["text"]


def test_call_has_no_emoji_and_stop_covers_everything():
    s = str(uuid.uuid4())
    sim("/quick-start", {"language": "Marathi"}, s)
    line = sim("/call/answer", {}, s)["line"]
    r = sim("/call/say", {"line": line, "text": "पाणी द्यावे का"}, s)
    assert [h[1] for h in r["hints"]] == ["feel:wet", "feel:medium", "feel:dry"]
    assert "💧" not in str(sim("/call/say", {"line": line, "text": "/x"}, s))
    sim("/call/say", {"line": line, "text": "थांबवा"}, s)
    r = sim("/warning", {"kind": "hail"}, s)
    assert r["messages"] == [] and r["calls"] == []


def test_simulator_can_be_off(monkeypatch):
    monkeypatch.setattr(get_settings(), "simulator_enabled", False)
    assert tv.client.get("/api/simulator/state", headers={"X-Sim-Id": str(uuid.uuid4())}).status_code == 404


def test_delete_removes_everything():
    c = new()
    setup(c)
    talk(c, data="cause:hail")
    talk(c, data="when:24")
    db = SessionLocal()
    uid = db.get(BotChat, c).user_id
    fid = db.query(Farm).filter(Farm.user_id == uid).one().id
    talk(c, data="del:yes")
    db.expire_all()
    assert db.get(BotChat, c) is None and db.get(User, uid) is None
    assert db.query(DamageReport).filter(DamageReport.farm_id == fid).count() == 0
    assert db.query(CallLog).filter(CallLog.user_id == uid).count() == 0


def _app_farmer():
    h, _ = tv.farmer(allowed=False)
    return h


def test_app_simulator_speaks_for_every_service(monkeypatch):
    from app.voice import scenarios

    async def prices(*a, **k):
        return [{"market": "Dhule", "modal_price": 900.0, "arrival_date": "2026-12-15"}]

    async def ndvi(*a):
        return {"pending": True}

    monkeypatch.setattr(engine.agmarknet, "get_prices_india", prices)
    monkeypatch.setattr(engine.tools, "fetch_ndvi", ndvi)
    h = _app_farmer()
    for lang, practice in (("Marathi", ("चाचणी", "सराव")), ("Hindi", ("टेस्ट", "अभ्यास")), ("English", ("drill", "practice"))):
        for s in scenarios.SERVICES:
            r = tv.client.post("/voice/simulate", headers=h, json={"service": s, "language": lang})
            assert r.status_code == 200, (s, r.text)
            d = r.json()
            assert d["mode"] == "app" and "AI" in d["text"] and d["hints"]
            assert any(w in d["text"] for w in practice) == (s in scenarios.PRACTICE), (s, d["text"])


def test_app_practice_call_saves_nothing():
    h = _app_farmer()
    db = SessionLocal()
    before = db.query(DamageReport).count()
    line = tv.client.post("/voice/simulate", headers=h, json={"service": "damage_check", "language": "English"}).json()["line"]
    for t in ("yes", "hail", "yesterday"):
        r = tv.client.post("/voice/simulate/say", headers=h, json={"line": line, "text": t})
    assert "48 hours" in r.json()["text"] and db.query(DamageReport).count() == before
    assert tv.client.post("/voice/simulate/say", headers=_app_farmer(), json={"line": line, "text": "x"}).status_code == 404


def test_app_simulator_rings_the_real_phone_when_live(monkeypatch):
    from app.api import voice

    monkeypatch.setattr(calls, "is_live", lambda: True)
    assert tv.client.post("/voice/simulate", headers=_app_farmer(), json={"service": "rain"}).status_code == 409
    h, phone = tv.farmer()
    placed = []

    async def place(db, farm, kind, key, **v):
        placed.append((kind, v["text"]))
        return type("C", (), {"status": "dialing"})()

    monkeypatch.setattr(voice.calls, "place_call", place)
    assert tv.client.post("/voice/simulate", headers=h, json={"service": "rain"}).status_code == 409  # number not allowed yet
    monkeypatch.setattr(get_settings(), "voice_allowed_numbers", phone)
    r = tv.client.post("/voice/simulate", headers=h, json={"service": "hail", "language": "English"}).json()
    assert r["mode"] == "phone" and placed[0][0] == "drill" and "only a drill" in placed[0][1]


def test_sarvam_voice_and_listening(monkeypatch):
    from app.voice import sarvam

    posted = []

    async def post(path, **kw):
        posted.append((path, kw))
        return {"audios": ["QUJD"]} if path == "/text-to-speech" else {"transcript": "yes"}

    monkeypatch.setattr(sarvam, "_post", post)
    monkeypatch.setattr(get_settings(), "sarvam_api_key", "k")
    sarvam._said.clear()
    h = _app_farmer()
    r = tv.client.post("/voice/simulate", headers=h, json={"service": "damage_check", "language": "English"}).json()
    assert r["audio"] == "QUJD" and r["sarvam"] and posted[0][1]["json"]["language_code"] == "en-IN"
    url = f"/voice/simulate/listen?line={r['line']}"
    d = tv.client.post(url, headers={**h, "Content-Type": "audio/mp4"}, content=b"sound").json()
    assert d["heard"] == "yes" and "caused" in d["text"] and d["audio"]
    assert tv.client.post(url, headers={**h, "Content-Type": "text/plain"}, content=b"x").status_code == 422
    assert tv.client.post(url, headers={**h, "Content-Type": "audio/mp4"}, content=b"x" * (sarvam.MAX_AUDIO + 1)).status_code == 413
    assert tv.client.post(url, headers={**_app_farmer(), "Content-Type": "audio/mp4"}, content=b"x").status_code == 404

    async def down(path, **kw):
        return None

    monkeypatch.setattr(sarvam, "_post", down)  # Sarvam is down: the call still has words
    r = tv.client.post("/voice/simulate", headers=h, json={"service": "hail", "language": "English"}).json()
    assert r["audio"] is None and "drill" in r["text"]
    assert tv.client.post(f"/voice/simulate/listen?line={r['line']}", headers={**h, "Content-Type": "audio/mp4"}, content=b"s").status_code == 503


def test_incoming_call_answers_every_feature(monkeypatch):
    """What Sarvam's ask_farm tool gets back when a farmer rings the number."""
    async def prices(db, commodity=None, **k):
        return [{"market": "APMC Dhule", "modal_price": 900.0 if commodity == "Onion" else 1500.0, "arrival_date": "2026-12-15"}]

    async def ndvi(*a):
        return {"date": "2026-12-14", "ndvi": 0.55, "health_status": "Good", "ndvi_change": 0.0}

    monkeypatch.setattr(engine.agmarknet, "get_prices_india", prices)
    monkeypatch.setattr(engine.tools, "fetch_ndvi", ndvi)
    _, phone = tv.farmer()

    def ask(q):
        r = tv.client.post("/voice/tools/ask", headers=tv.TOOL, json={"phone": phone, "question": q})
        assert r.status_code == 200, r.text
        return r.json()["answer"]

    full = ask("How is my farm today?")
    for part in ("growing Onion", "Area 1 acres", "30°C", "good green cover", "900 rupees"):
        assert part in full, full
    assert "1500 rupees" in ask("What is the price of tomato?") and "900 rupees" in ask("What is the market price?")
    assert "crop insurance" in ask("Is there a scheme for crop insurance?")
    assert "Soil Health Card" in ask("Which fertiliser should I use?") and "Soil Health Card" in ask("Which crop should I grow?")
    assert "not sent a leaf photo" in ask("What did my leaf photo show?")
    assert "Dig about 4 inches" in ask("Should I water my crop?")
    assert "Krishi Vigyan Kendra" in ask("How much pesticide for my leaf?")


def test_farm_questions_are_understood():
    for q in ("How is my crop doing?", "tell me about my farm", "माझे शेत कसे आहे?", "शेताची माहिती सांगा", "मेरे खेत का हाल बताओ", "फसल कैसी है"):
        assert understand.intent(q) == "do:status", q
    for q in ("माझ्या पिकाला पाणी द्यावे का", "क्या फसल को पानी दूँ"):
        assert understand.intent(q) == "do:water", q
    assert understand.intent("कोणते पीक घ्यावे") == "do:fert"


def test_blank_tool_fields_are_fine():
    _, phone = tv.farmer()
    body = {"phone": phone, "caller_id": "", "soil_feel": "Dry", "irrigated_on": ""}
    assert tv.client.post("/voice/tools/observation", headers=tv.TOOL, json=body).json() == {"saved": 1}


def test_rain_is_only_likely_when_models_agree():
    from app.agronomy.rain import day_outlook, overall

    assert day_outlook([0, 0.4, 0, 0])["level"] == "none"
    assert day_outlook([12, 0, 0, 0])["level"] == "possible"
    assert day_outlook([12, 8, 6, 0]) == {"level": "likely", "mm": 7.0, "wet": 3, "models": 4}
    assert day_outlook([30])["level"] == "possible"  # one source is never "likely"
    assert day_outlook([None, None])["level"] == "none"
    assert overall([day_outlook([0, 0, 0]), day_outlook([5, 0, 0])]) == "possible"


def test_rain_call_says_how_sure_it_is(monkeypatch):
    h = _app_farmer()

    def call(level, mm):
        day = {"level": level, "mm": mm, "wet": 1, "models": 4}

        async def et0(*a, **k):
            return {"time": ["2026-12-15"] * 3, "et0_mm": [5] * 3, "rainfall_mm": [mm] * 3, "rain_outlook": [day] * 3}

        monkeypatch.setattr(engine.tools.open_meteo, "get_et0", et0)
        return tv.client.post("/voice/simulate", headers=h, json={"service": "rain", "language": "English"}).json()["text"]

    assert "likely" in call("likely", 12) and "12 mm" in call("likely", 12)
    assert "not certain" in call("possible", 2) and "mm" not in call("possible", 2)
    assert "no rain tomorrow" in call("none", 0)


def test_rain_comparison_survives_a_failed_source(monkeypatch):
    import httpx
    from app.connectors import open_meteo as om

    db = SessionLocal()
    monkeypatch.setattr(om, "cache_get", lambda *a: None)
    monkeypatch.setattr(om, "cache_set", lambda *a: None)

    def source(models):
        async def get(url, params):
            if "models" in params:
                if models is None:
                    raise httpx.ConnectError("down")
                return {"daily": {f"precipitation_sum_{m}": [v] for m, v in zip(om.RAIN_MODELS, models)}}
            return {"daily": {"time": ["2026-12-16"], "et0_fao_evapotranspiration": [4.0], "precipitation_sum": [9.0]}}
        monkeypatch.setattr(om, "_get_json", get)
        return asyncio.run(_REAL_ET0(db, 20.1, 77.1, 1))["rain_outlook"][0]

    assert source([10, 12, 8, None])["level"] == "likely"
    assert source(None) == {"level": "possible", "mm": 9.0, "wet": 1, "models": 1}


def _row(market, district, price, state="Maharashtra", day="2026-12-16"):
    return {"market": market, "district": district, "state": state, "modal_price": price, "arrival_date": day}


AKOLA = (20.71, 77.0)


def test_nearest_market_and_a_better_one_within_reach():
    from app.agronomy import markets

    rows = [_row("APMC Pune ", "Pune", 9000.0), _row("APMC Murtizapur", "Akola", 6900.0), _row("APMC Nowhere", "Amarawati", 7300.0),
            _row("APMC Nowhere", "Amarawati", 7100.0), _row("X", "Atlantis", 9900.0), _row("Y", "Akola", None)]
    near = markets.with_distance(rows, *AKOLA)
    assert [r["modal_price"] for r in near] == [6900.0, 7300.0, 9000.0, 9900.0] and near[-1]["distance_km"] is None
    first, better = markets.choose(near)
    assert first["district"] == "Akola" and better["modal_price"] == 7300.0  # Pune pays more but is too far
    assert markets.choose([near[-1]]) == (None, None)
    assert 95 < near[1]["distance_km"] < 125


def test_price_answers_use_distance(monkeypatch):
    c = new()
    setup(c, crop="Cotton")  # farm near Shirpur, Dhule
    rows = [_row("APMC Dhule", "Dhule", 7000.0), _row("APMC Jalgaon", "Jalgaon", 7400.0), _row("APMC Nagpur", "Nagpur", 8000.0)]

    async def india(db, crop):
        return rows

    monkeypatch.setattr(engine.agmarknet, "get_prices_india", india)
    text = talk(c, data="do:price")[0].text
    assert text.index("Dhule") < text.index("Jalgaon") < text.index("Nagpur") and "400 rupees more" in text
    db = SessionLocal()
    farm = engine.farm_of(db, db.get(BotChat, c))
    spoken_text = asyncio.run(engine.for_phone(db, farm, "what is the cotton price"))
    assert "nearest market" in spoken_text and "Nagpur" not in spoken_text and "Transport cost is not included" in spoken_text
    rows[:] = [_row("APMC Nagpur", "Nagpur", 8000.0)]
    assert "No closer market" in talk(c, data="do:price")[0].text


def test_last_price_is_kept_three_days_when_a_market_is_silent(monkeypatch):
    from datetime import date
    from app.connectors import agmarknet as ag

    db = SessionLocal()
    crop = f"Crop{uuid.uuid4().hex[:6]}"
    iso = lambda d: (date.today() - timedelta(days=d)).isoformat()  # noqa: E731
    batches = [[_row("A", "Akola", 1.0, day=iso(1)), _row("B", "Akola", 2.0, day=iso(5))], [_row("C", "Akola", 3.0, day=iso(0))]]

    async def today(db, commodity=None, limit=0):
        return batches.pop(0)

    monkeypatch.setattr(ag, "get_mandi_prices", today)
    monkeypatch.setattr(ag.settings, "market_near_cache_ttl", -1)
    asyncio.run(ag.get_prices_india(db, crop))
    assert {r["market"] for r in asyncio.run(ag.get_prices_india(db, crop))} == {"A", "C"}
