"""The farmer conversation. Knows nothing about Telegram, web pages or phones:
it takes one incoming message and returns the replies to show or speak.

Decisions come from the same rules as the app and the phone tools. A language
model is used only for open questions and translation, never for watering,
warnings or claims.
"""
import asyncio
import json
import logging
import re
import uuid
from contextvars import ContextVar
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from io import BytesIO

import httpx
from PIL import Image
from sqlalchemy.orm import Session

from app.agent import tools
from app.agronomy import markets
from app.agronomy.rain import overall
from app.agent.llm import get_llm
from app.bot import understand
from app.bot.text import B, LANGUAGES, LEVELS, YES_NO, crop_name, day_name, label, rain_words, say, state_name
from app.connectors import agmarknet, sentinel
from app.core.config import get_settings
from app.db.models import (
    BotChat, BotPush, CallLog, DamageReport, DiseaseFeedback, DiseaseScan, Farm, FarmObservation,
    Notification, User, VoiceProfile,
)
from app.voice import answer as spoken
from app.voice import calls, claims

log = logging.getLogger(__name__)
MAX_PHOTO = 10 * 1024 * 1024
_CODES = {"mr": "Marathi", "hi": "Hindi", "en": "English"}
_LANG_BUTTONS = [[("मराठी", "lang:mr"), ("हिंदी", "lang:hi"), ("English", "lang:en")]]
# Crops the leaf model has seen sick (names as in labels.DISEASE_INFO). A healthy-only or
# unknown crop, such as chickpea, must not get a diagnosis.
_LEAF_CROPS = {
    "tomato": "Tomato", "potato": "Potato", "maize": "Corn (Maize)", "corn": "Corn (Maize)", "apple": "Apple",
    "grapes": "Grape", "grape": "Grape", "bell pepper": "Bell Pepper", "squash": "Squash",
    "onion": "Onion", "cotton": "Cotton", "soybean": "Soybean", "wheat": "Wheat", "rice": "Rice", "groundnut": "Groundnut",
}


@dataclass
class In:
    text: str = ""
    data: str = ""  # a pressed button
    photo: bytes | None = None
    lat: float | None = None
    lon: float | None = None
    name: str = ""


@dataclass
class Out:
    text: str
    buttons: list[list[tuple[str, str]]] = field(default_factory=list)
    ask_location: str = ""  # label of a "send my location" key
    done_location: bool = False

    def dict(self) -> dict:
        return asdict(self)


# What happened behind each reply; the simulator shows it.
trace: ContextVar[list[str] | None] = ContextVar("trace", default=None)


def note(text: str) -> None:
    t = trace.get()
    if t is not None:
        t.append(text)


# ── small helpers ──
def is_practice(chat: BotChat) -> bool:
    """A "what if" call from the app: nothing said in it may be saved."""
    return chat.id.startswith("simcall:try:")


def is_call(chat: BotChat) -> bool:
    return chat.id.startswith("simcall:")


def farm_of(db: Session, chat: BotChat) -> Farm | None:
    if chat.user_id is None:
        return None
    return (
        db.query(Farm).filter(Farm.user_id == chat.user_id)
        .order_by(Farm.is_active.desc(), Farm.created_at).first()
    )


def _rows(chat: BotChat, *codes: str, width: int = 2) -> list[list[tuple[str, str]]]:
    b = [(label(c, chat.language), c) for c in codes]
    return [b[i:i + width] for i in range(0, len(b), width)]


def _menu_rows(chat: BotChat) -> list[list[tuple[str, str]]]:
    return _rows(chat, "do:status", width=1) + _rows(chat, "do:water", "do:leaf", "do:weather", "do:price", "do:sat", "do:scheme", "do:damage", "do:settings")


def _menu(chat: BotChat) -> Out:
    if is_call(chat):
        return Out(say("call_more", chat.language), _rows(chat, "do:status", "do:water", "do:weather", "do:price", "do:damage"))
    return Out(say("menu", chat.language), _menu_rows(chat))


def _draft(chat: BotChat) -> dict:
    return json.loads(chat.draft or "{}")


def _keep(chat: BotChat, **values) -> None:
    chat.draft = json.dumps({**_draft(chat), **values}, ensure_ascii=False)


async def _llm(prompt: str) -> str | None:
    try:
        reply = (await asyncio.wait_for(get_llm().ainvoke(prompt), 15)).content.strip()
        return reply or None
    except Exception as exc:  # noqa: BLE001 — no key, rate limit, timeout: caller has a plain fallback
        log.warning("llm unavailable: %s", type(exc).__name__)
        return None


async def to_english(text: str) -> str | None:
    if text.isascii():
        return text
    note("Groq: translated the question to English")
    return await _llm(f"Translate this farmer's message to English. Reply with the translation only.\n\n{text}")


async def localise(text: str, lang: str) -> str:
    """Translation is used only if it keeps exactly the same numbers; else English."""
    if lang == "English" or not text:
        return text
    out = await _llm(
        f"Translate to very simple {lang} for a farmer. Keep every number, rupee amount and English disease or "
        f"scheme name unchanged. Add nothing. Reply with the translation only.\n\n{text}"
    )
    if out is None:
        return text
    a, b = (sorted(spoken._NUMBER.findall(understand.ascii_digits(t).replace(",", ""))) for t in (text, out))
    if a != b:
        note("Translation changed a number, so the English text is shown")
        return text
    return out


# ── setting up a farm ──
def _ask_crop(chat: BotChat) -> Out:
    chat.step = "crop"
    return Out(say("crop?", chat.language), _rows(chat, *[c for c in B if c.startswith("crop:")]))


def _ask_place(chat: BotChat) -> Out:
    chat.step = "place"
    return Out(say("place?", chat.language), ask_location=say("place_btn", chat.language))


def _ask_state(chat: BotChat) -> Out:
    chat.step = "state"
    return Out(say("state?", chat.language), _rows(chat, *[c for c in B if c.startswith("state:")]))


def _ask_soil(chat: BotChat) -> Out:
    chat.step = "soil"
    return Out(say("soil?", chat.language), _rows(chat, *[c for c in B if c.startswith("soil:")]))


async def find_place(name: str) -> list[dict]:
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get("https://geocoding-api.open-meteo.com/v1/search",
                        params={"name": name, "count": 5, "countryCode": "IN", "language": "en"})
        r.raise_for_status()
    return [
        {"label": ", ".join(dict.fromkeys(x for x in (p["name"], p.get("admin2"), p.get("admin1")) if x)),
         "lat": p["latitude"], "lon": p["longitude"], "state": p.get("admin1")}
        for p in r.json().get("results", [])
    ]


def _use_place(chat: BotChat, p: dict) -> list[Out]:
    _keep(chat, lat=p["lat"], lon=p["lon"], place=p["label"], state=p["state"])
    note(f"Open-Meteo place search: {p['label']} ({p['lat']:.3f}, {p['lon']:.3f})")
    return [Out(say("place_centre", chat.language), done_location=True),
            _ask_soil(chat) if p["state"] else _ask_state(chat)]



def _save_farm(db: Session, chat: BotChat) -> list[Out]:
    d = _draft(chat)
    user = db.get(User, chat.user_id) if chat.user_id else None
    if user is None:
        user = User(id=str(uuid.uuid4()), device_id=chat.id, name=chat.name or None)
        db.add(user)
        db.flush()
        chat.user_id = user.id
    user.state = d.get("state")
    farm = farm_of(db, chat)
    if farm is None:
        farm = Farm(id=str(uuid.uuid4()), user_id=user.id, name="My farm", area=1, crop=d["crop"], is_active=True)
        db.add(farm)
    else:
        # A new place or crop makes the old soil answers wrong.
        db.query(FarmObservation).filter(FarmObservation.farm_id == farm.id).delete()
    farm.crop, farm.location = d["crop"], d["place"]
    farm.latitude, farm.longitude, farm.soil_type = d["lat"], d["lon"], d.get("soil")
    farm.sowing_date = datetime.now(timezone.utc) - timedelta(days=d["sown"]) if d.get("sown") else None
    chat.step, chat.draft = "", "{}"
    db.commit()
    sentinel.prefetch(farm.latitude, farm.longitude)
    note("Farm saved. Started fetching its Sentinel-2 satellite picture")
    return [Out(say("ready", chat.language, crop=crop_name(farm.crop, chat.language), place=farm.location)), _menu(chat)]


def set_alerts(db: Session, chat: BotChat, on: bool) -> None:
    """Covers both messages and phone calls, so "stop" always means stop."""
    chat.alerts_on = on
    if chat.user_id is None:
        return
    vp = db.get(VoiceProfile, chat.user_id)
    if vp is not None and not on:
        vp.opted_out_at = datetime.now(timezone.utc)
    if not on:
        db.query(BotChat).filter(BotChat.user_id == chat.user_id).update({"alerts_on": False})


def delete_all(db: Session, chat: BotChat) -> None:
    uid, chat_id = chat.user_id, chat.id
    files = []
    if uid:
        files = [s.image_path for s in db.query(DiseaseScan).filter(DiseaseScan.user_id == uid)]
        farms = [f.id for f in db.query(Farm).filter(Farm.user_id == uid)]
        scans = [s.id for s in db.query(DiseaseScan).filter(DiseaseScan.user_id == uid)]
        db.query(DiseaseFeedback).filter(DiseaseFeedback.scan_id.in_(scans)).delete()
        for model in (FarmObservation, DamageReport):
            db.query(model).filter(model.farm_id.in_(farms)).delete()
        for model in (DiseaseScan, Notification, CallLog, VoiceProfile, Farm):
            db.query(model).filter(model.user_id == uid).delete()
        ids = [c.id for c in db.query(BotChat).filter(BotChat.user_id == uid)]
    else:
        ids = [chat_id]
    db.query(BotPush).filter(BotPush.chat_id.in_(ids)).delete()
    db.query(BotChat).filter(BotChat.id.in_(ids)).delete()
    if uid:
        db.query(User).filter(User.id == uid).delete()
    db.commit()
    for name in files:
        (get_settings().static_dir / "uploads" / "disease" / name).unlink(missing_ok=True)


async def _setup(db: Session, chat: BotChat, msg: In) -> list[Out] | None:
    """Handles one setup answer. None means: not a setup message."""
    step, data, text, lang = chat.step, msg.data, msg.text.strip(), chat.language
    kind, _, value = data.partition(":")
    if msg.lat is not None and msg.lon is not None:
        farm = farm_of(db, chat)
        if not (6 <= msg.lat <= 38 and 68 <= msg.lon <= 98):
            return [Out(say("place_far", lang))]
        spot = f"{msg.lat:.4f}, {msg.lon:.4f}"
        if step == "" and farm is not None:  # a better location for an existing farm
            farm.latitude, farm.longitude, farm.location = msg.lat, msg.lon, spot
            db.commit()
            sentinel.prefetch(msg.lat, msg.lon)
            return [Out(say("place_ok", lang), done_location=True), _menu(chat)]
        if not _draft(chat).get("crop"):
            return [_ask_crop(chat)]
        _keep(chat, lat=msg.lat, lon=msg.lon, place=spot)
        return [Out(say("place_ok", lang), done_location=True), _ask_state(chat)]
    if step == "crop" and kind == "crop" and data in B:
        if value == "other":
            chat.step = "crop_type"
            return [Out(say("crop_type?", lang))]
        _keep(chat, crop=value)
        return [_ask_place(chat)]
    if step in ("crop", "crop_type") and text:
        word = text.lower()
        known = next((c[5:] for c, names in B.items() if c.startswith("crop:") and word in [n.lower() for n in names]), None)
        if known is None and not (text.replace(" ", "").isascii() and text.replace(" ", "").isalpha() and len(text) <= 40):
            return [Out(say("crop_type?", lang))]
        _keep(chat, crop=known or text.title())
        return [_ask_place(chat)]
    if step == "place" and kind == "geo" and value.isdigit():
        found = _draft(chat).get("found", [])
        if int(value) < len(found):
            return _use_place(chat, found[int(value)])
    if step == "place" and text:
        try:
            found = await find_place(text[:60])
        except (httpx.HTTPError, KeyError, ValueError):
            return [Out(say("sorry", lang))]
        if not found:
            return [Out(say("place_none", lang))]
        if len(found) == 1:
            return _use_place(chat, found[0])
        _keep(chat, found=found)
        return [Out(say("place_pick", lang), [[(p["label"], f"geo:{i}")] for i, p in enumerate(found)])]
    if step == "state" and (data in B and kind == "state" or text):
        _keep(chat, state=None if value == "other" else value or text[:60].title())
        return [_ask_soil(chat)]
    if step == "soil" and kind == "soil" and data in B:
        _keep(chat, soil=None if value == "none" else value)
        chat.step = "sown"
        return [Out(say("sown?", lang), _rows(chat, *[c for c in B if c.startswith("sown:")]))]
    if step == "sown" and kind == "sown" and data in B:
        _keep(chat, sown=int(value) if value.isdigit() else None)
        chat.step = "alerts"
        return [Out(say("alerts?", lang), _rows(chat, "alerts:on", "alerts:off"))]
    if step == "alerts" and kind == "alerts" and data in B:
        out = _save_farm(db, chat)
        set_alerts(db, chat, value == "on")
        note(f"Consent saved: warnings {'allowed' if value == 'on' else 'not allowed'}")
        return out
    return None


_ASK_AGAIN = {
    "crop": _ask_crop, "crop_type": _ask_crop, "place": _ask_place, "state": _ask_state, "soil": _ask_soil,
    "sown": lambda c: Out(say("sown?", c.language), _rows(c, *[x for x in B if x.startswith("sown:")])),
    "alerts": lambda c: Out(say("alerts?", c.language), _rows(c, "alerts:on", "alerts:off")),
}


# ── answers ──
async def _weather_data(db: Session, farm: Farm) -> dict | None:
    try:
        return await tools.fetch_weather_and_irrigation(
            db, farm.latitude, farm.longitude, farm.crop, farm_id=farm.id,
            sowing=farm.sowing_date.date() if farm.sowing_date else None, soil_type=farm.soil_type,
        )
    except Exception as exc:  # noqa: BLE001 — source is down
        log.warning("weather unavailable: %s", type(exc).__name__)
        return None


async def water(db: Session, chat: BotChat, farm: Farm, asked: bool = False) -> list[Out]:
    w = await _weather_data(db, farm)
    if w is None:
        return [Out(say("sorry", chat.language), _rows(chat, "do:menu"))]
    advice = w["irrigation"]["advice"]
    rain = round(sum(r for r in w["et0"]["rainfall_mm"] if r is not None))
    note(f"Open-Meteo: rain forecast {rain} mm in 3 days")
    note(f"Watering rule (no AI model): soil water known from '{advice['soil_source']}' → {advice['decision']}. {advice['reason']}")
    if advice["decision"] == "ask_farmer":
        if asked:  # the soil answer is in, so only the weather data is missing
            return [Out(say("sorry", chat.language), _rows(chat, "do:menu"))]
        chat.step = "feel"
        return [Out(say("feel?", chat.language), _rows(chat, "feel:wet", "feel:medium", "feel:dry", width=3))]
    if advice["decision"] == "irrigate":
        return [Out(say("irrigate", chat.language, rain=rain), _rows(chat, "watered", "do:menu"))]
    return [Out(say("hold", chat.language, rain=rain), _rows(chat, "do:menu"))]


async def weather(db: Session, chat: BotChat, farm: Farm) -> list[Out]:
    w = await _weather_data(db, farm)
    if w is None:
        return [Out(say("sorry", chat.language), _rows(chat, "do:menu"))]
    i = LANGUAGES.index(chat.language)
    names = (("आज", "उद्या", "परवा"), ("आज", "कल", "परसों"), ("today", "tomorrow", "the day after"))[i]
    outlook = w["et0"]["rain_outlook"]
    days = "; ".join(f"{n} {rain_words(d, chat.language)}" for n, d in zip(names, outlook))
    c = w["current"]
    note("Rain compared across " + str(max((d["models"] for d in outlook), default=0)) + " forecast models")
    note(f"Open-Meteo at {farm.latitude:.3f}, {farm.longitude:.3f}, updated {c['updated_at']}")
    return [Out(say("weather", chat.language, t=round(c["temperature"]), h=round(c["humidity"]),
                    w=round(c["wind_speed"]), days=days), _rows(chat, "do:water", "do:menu"))]


def _near_out(chat: BotChat, crop: str, near: list[dict], first: dict, better: dict | None) -> Out:
    lang = chat.language

    def spot(r: dict) -> dict:
        return {"market": markets.short_name(r["market"]), "km": r["distance_km"]}

    if better:
        second = say("near_more", lang, **spot(better), more=f"{better['modal_price'] - first['modal_price']:.0f}")
    else:
        second = say("near_best" if first["distance_km"] <= markets.WORTH_KM else "near_far", lang)
    if is_call(chat):
        line = say("near", lang, crop=crop_name(crop, lang), **spot(first), price=f"{first['modal_price']:.0f}",
                   date=day_name(first["arrival_date"] or "", lang))
        return Out(" ".join([line, second, say("near_note", lang)]), _menu(chat).buttons)
    shown = [r for r in near if r["distance_km"] is not None][:4]
    if better and better not in shown:
        shown.append(better)
    rows = "\n".join(
        f"• {spot(r)['market']}, {say('km', lang, km=r['distance_km'])}: ₹{r['modal_price']:,.0f} ({day_name(r['arrival_date'] or '', lang)})"
        for r in shown
    )
    return Out("\n".join([say("near_list", lang, crop=crop_name(crop, lang), rows=rows), second, say("near_note", lang)]), _rows(chat, "do:menu"))


async def price(db: Session, chat: BotChat, farm: Farm, crop: str | None = None) -> list[Out]:
    crop = crop or farm.crop
    lang, state = chat.language, db.get(User, farm.user_id).state
    try:
        rows = await agmarknet.get_prices_india(db, crop)
    except Exception as exc:  # noqa: BLE001 — shared key is often rate-limited
        log.warning("prices unavailable: %s", type(exc).__name__)
        return [Out(say("sorry", lang), _rows(chat, "do:menu"))]
    near = markets.with_distance(rows, farm.latitude, farm.longitude)
    first, better = markets.choose(near)
    if first is not None:
        note(f"Agmarknet: {len(near)} markets in India with a {crop} price. Nearest {first['market'].strip()} ({first['distance_km']} km)")
        return [_near_out(chat, crop, near, first, better)]
    # No market could be placed on the map: fall back to the highest prices.
    state = None
    rows = sorted((r for r in rows if r.get("modal_price")), key=lambda r: -r["modal_price"])
    rows = list({r["market"].strip(): r for r in reversed(rows)}.values())[::-1]  # best variety of each market
    rows.sort(key=lambda r: -r["modal_price"])
    place = state_name(state, lang) if state else ("भारत", "भारत", "India")[LANGUAGES.index(lang)]
    note(f"Agmarknet: {len(rows)} {crop} prices in {state or 'India'}")
    if not rows:
        return [Out(say("price_none", lang, crop=crop_name(crop, lang), state=place), _rows(chat, "do:menu"))]
    if is_call(chat):
        def spoken_market(r: dict) -> dict:
            return {"market": re.sub(r"^APMC\s+", "", r["market"].strip()), "price": f"{r['modal_price']:.0f}"}
        more = say("call_price2", lang, **spoken_market(rows[1])) if len(rows) > 1 else ""
        return [Out(say("call_price", lang, crop=crop_name(crop, lang), state=place, next=more,
                        date=day_name(rows[0]["arrival_date"] or "", lang), **spoken_market(rows[0])), _menu(chat).buttons)]
    text = "\n".join(f"• {r['market'].strip()}: ₹{r['modal_price']:,.0f} ({r['arrival_date']})" for r in rows[:3])
    return [Out(say("price", lang, crop=crop_name(crop, lang), state=place, rows=text), _rows(chat, "do:menu"))]


async def satellite(db: Session, chat: BotChat, farm: Farm) -> list[Out]:
    r, lang = await tools.fetch_ndvi(db, farm.latitude, farm.longitude), chat.language
    if r is None:
        note("Sentinel-2: no clear picture in 90 days, or the source is down")
        return [Out(say("sat_none", lang), _rows(chat, "do:menu"))]
    if r.get("pending"):
        note("Sentinel-2: picture is still being fetched")
        return [Out(say("sat_wait", lang), _rows(chat, "do:sat", "do:menu"))]
    note(f"Sentinel-2: {r['date']}, NDVI {r['ndvi']:.2f}, change {r.get('ndvi_change')}")
    text = say("sat", lang, date=day_name(r["date"], lang), level=LEVELS[r["health_status"]][LANGUAGES.index(lang)], ndvi=f"{r['ndvi']:.2f}")
    if (r.get("ndvi_change") or 0) <= -0.1:
        text += "\n" + say("sat_drop", lang)
    return [Out(text, _rows(chat, "do:menu"))]


async def leaf(db: Session, chat: BotChat, farm: Farm, photo: bytes) -> list[Out]:
    from app.api.disease import save_scan  # heavy model import, only when a photo arrives
    from app.ml.disease.cascade import run_cascade
    from app.ml.disease.quality import QualityRejected

    lang, menu = chat.language, _rows(chat, "do:leaf", "do:menu")
    if farm.crop.lower() not in _LEAF_CROPS:
        note(f"Leaf model has never seen sick {farm.crop} leaves, so it was not run")
        return [Out(say("leaf_crop", lang, crop=crop_name(farm.crop, lang)), _rows(chat, "do:menu"))]
    try:
        if len(photo) > MAX_PHOTO:
            raise ValueError("photo too large")
        image = Image.open(BytesIO(photo))
        image.load()
        result = await asyncio.to_thread(run_cascade, image, _LEAF_CROPS[farm.crop.lower()])
    except (QualityRejected, OSError, ValueError, Image.DecompressionBombError) as exc:
        note(f"Photo check failed: {exc}")
        return [Out(say("leaf_bad", lang), menu)]
    save_scan(db, farm.user_id, image, result)
    name = result.disease.removeprefix("Likely ").removeprefix("Possibly ")
    note(f"Leaf model: {name}, {result.confidence:.0f}% → certainty '{result.certainty}'")
    if result.other_plant:
        note(f"This does not look like a {farm.crop} leaf, so no disease is named")
        return [Out(say("leaf_other", lang, crop=crop_name(farm.crop, lang)), menu)]
    if name.lower().startswith("healthy"):
        return [Out(say("leaf_fine" if result.certainty == "high" else "leaf_fine_maybe", lang), menu)]
    text = say(f"leaf_{result.certainty}", lang, name=name)
    if result.symptoms:
        text += "\n\n" + await localise(result.symptoms, lang)
    if result.certainty != "low" and result.recommendation:
        text += "\n\n" + await localise(result.recommendation, lang)
    return [Out(text + "\n\n" + say("leaf_kvk", lang), menu)]


def _corpus() -> list[dict]:
    from app.rag.search import _CORPUS_PATH
    return json.loads(_CORPUS_PATH.read_text(encoding="utf-8"))


async def _scheme_out(chat: BotChat, s: dict) -> Out:
    if is_call(chat) and s["id"] == "pmfby":
        return Out(say("call_pmfby", chat.language), _menu(chat).buttons)
    body = await localise(s["benefits"], chat.language)
    return Out(f"{s['name']}\n{body}\n{s['application_url'] or ''}\n\n{say('scheme_note', chat.language)}", _rows(chat, "do:scheme", "do:menu"))


async def scheme_search(chat: BotChat, text: str) -> list[Out]:
    topic = understand.scheme(text)
    if topic:
        note(f"Scheme found by word list: {topic}")
        return [await _scheme_out(chat, next(s for s in _corpus() if s["id"] == topic))]
    from app.rag.search import search_schemes
    english = await to_english(text)
    if english is None:
        return [_ask_scheme(chat)]
    s, score = (await asyncio.to_thread(search_schemes, english, 1))[0]
    note(f"Scheme search by meaning: best match {s['name']} (score {score:.2f})")
    return [await _scheme_out(chat, s)]


def _ask_scheme(chat: BotChat) -> Out:
    chat.step = "scheme"
    return Out(say("scheme?", chat.language), _rows(chat, *[c for c in B if c.startswith("sch:")]))


def _ask_cause(chat: BotChat) -> Out:
    chat.step = "cause"
    return Out(say("cause?", chat.language), _rows(chat, *[c for c in B if c.startswith("cause:")]))


async def open_question(db: Session, chat: BotChat, farm: Farm, text: str) -> list[Out]:
    """Anything without a fixed flow: one short AI answer whose numbers are checked."""
    english = await to_english(text)
    if english is None:
        return [Out(say("huh", chat.language)), _menu(chat)]
    user = db.get(User, farm.user_id)
    info = {
        "farm_id": farm.id, "crop": farm.crop, "latitude": farm.latitude, "longitude": farm.longitude,
        "soil_type": farm.soil_type, "sowing_date": farm.sowing_date.date().isoformat() if farm.sowing_date else None,
    }
    r = await spoken.answer(info, user.id, user.state, english)
    note("Five sources were read; every number in the AI answer was checked against them")
    if r["answer"] == spoken.EXPERT:
        return [Out(say("expert", chat.language), _rows(chat, "do:menu"))]
    if r["answer"] == spoken.UNAVAILABLE:
        return [Out(say("sorry", chat.language), _rows(chat, "do:menu"))]
    return [Out(await localise(r["answer"], chat.language), _rows(chat, "do:menu"))]


def _settings_out(db: Session, chat: BotChat, farm: Farm) -> Out:
    i = LANGUAGES.index(chat.language)
    return Out(
        say("settings", chat.language, crop=crop_name(farm.crop, chat.language), place=farm.location or "-", alerts=YES_NO[chat.alerts_on][i]),
        _rows(chat, "farm:change", "lang:ask", "alerts:off" if chat.alerts_on else "alerts:on", "del:ask", "do:menu"),
    )


def for_speech(outs: list[Out]) -> dict:
    """Speech has no emoji, bullets or web links. Buttons become hints."""
    text = "\n".join(o.text for o in outs)
    text = re.sub(r"https?://\S+", "", text).replace("•", "")
    text = re.sub(r"[\U0001F000-\U0001FAFF☀-➿⏰️]", "", text).strip()
    skip_codes = ("do:menu", "do:leaf", "do:settings")
    hints = [b for o in outs[-1:] for row in o.buttons for b in row if b[1] not in skip_codes]
    return {"text": text, "hints": [(re.sub(r"^[^\wऀ-ॿ]+", "", t), d) for t, d in hints]}


def last_leaf(db: Session, chat: BotChat) -> str:
    """What the newest leaf photo showed, from the app or the chat."""
    lang = chat.language
    scan = db.query(DiseaseScan).filter(DiseaseScan.user_id == chat.user_id).order_by(DiseaseScan.scanned_at.desc()).first()
    if scan is None:
        return say("no_leaf", lang)
    day = scan.scanned_at.replace(tzinfo=timezone.utc).astimezone(calls.IST).date().isoformat()
    return say("last_leaf", lang, name=scan.disease, date=day_name(day, lang))


def farm_intro(db: Session, chat: BotChat, farm: Farm) -> str:
    """The farm as the farmer filled it in."""
    lang, i = chat.language, LANGUAGES.index(chat.language)
    # Chats never ask for the area, so their farms hold a placeholder.
    filled = not db.get(User, farm.user_id).device_id.startswith(("telegram:", "sim:"))
    unit = {"acres": ("एकर", "एकड़", "acres"), "hectares": ("हेक्टर", "हेक्टेयर", "hectares")}.get(farm.area_unit.lower(), (farm.area_unit,) * 3)[i]
    soil = B.get(f"soil:{farm.soil_type}", (farm.soil_type,) * 3)[i] if farm.soil_type else None
    days = (datetime.now(calls.IST).date() - farm.sowing_date.date()).days if farm.sowing_date else -1
    return say(
        "farm_is", lang, place=(farm.location or farm.name).split(",")[0], crop=crop_name(farm.crop, lang),
        size=say("farm_size", lang, n=f"{farm.area:g}", unit=unit) if filled and farm.area else "",
        soil=say("farm_soil", lang, soil=soil) if soil else "",
        age=say("farm_age", lang, days=days) if days >= 0 else "",
    ).strip()


async def short_status(db: Session, chat: BotChat, farm: Farm) -> list[Out]:
    """The farm summary for a phone call, where every second costs money."""
    lang, i = chat.language, LANGUAGES.index(chat.language)

    async def quick(job):
        try:
            return await asyncio.wait_for(job, 8)
        except Exception as exc:  # noqa: BLE001 — leave that part out
            log.warning("farm summary part failed: %s", type(exc).__name__)
            return None

    parts = [farm_intro(db, chat, farm)]
    w = await quick(_weather_data(db, farm))
    if w:
        outlook = w["et0"]["rain_outlook"]
        rain = say(f"rain3_{overall(outlook)}", lang, mm=max(1, round(sum(d["mm"] for d in outlook))))
        parts.append(say("farm_now", lang, t=round(w["current"]["temperature"]), rain=rain))
    sat = await quick(tools.fetch_ndvi(db, farm.latitude, farm.longitude))
    if sat and not sat.get("pending"):
        parts.append(say("farm_sat", lang, level=LEVELS[sat["health_status"]][i]))
    scan = db.query(DiseaseScan).filter(DiseaseScan.user_id == farm.user_id).order_by(DiseaseScan.scanned_at.desc()).first()
    if scan and scan.scanned_at.replace(tzinfo=timezone.utc) >= datetime.now(timezone.utc) - timedelta(days=30):
        parts.append(last_leaf(db, chat))
    rows = await quick(agmarknet.get_prices_india(db, farm.crop)) or []
    near = markets.with_distance(rows, farm.latitude, farm.longitude)
    first, _ = markets.choose(near)
    if first is not None:
        parts.append(say("near", lang, crop=crop_name(farm.crop, lang), market=markets.short_name(first["market"]),
                         km=first["distance_km"], price=f"{first['modal_price']:.0f}", date=day_name(first["arrival_date"] or "", lang)))
    elif near:
        best = max(near, key=lambda r: r["modal_price"])
        parts.append(say("farm_price", lang, crop=crop_name(farm.crop, lang), state=("भारत", "भारत", "India")[i],
                         market=markets.short_name(best["market"]), price=f"{best['modal_price']:.0f}"))
    return [Out("\n".join([*parts, say("farm_ask_call", lang)]), _rows(chat, "do:water", "do:damage", "do:menu"))]


async def status(db: Session, chat: BotChat, farm: Farm) -> list[Out]:
    """The whole farm in one answer: the saved form, weather, satellite, last
    leaf photo and price. Parts that fail or are slow are left out."""
    note("Full farm summary: saved farm details + weather + satellite + last leaf photo + price. No AI model")
    if is_call(chat):
        return await short_status(db, chat, farm)
    sorry, parts = say("sorry", chat.language), [farm_intro(db, chat, farm)]
    for job in (weather, satellite, price):
        try:
            text = (await asyncio.wait_for(job(db, chat, farm), 8))[0].text
        except asyncio.TimeoutError:
            log.warning("farm summary: %s was too slow", job.__name__)
            continue
        if text != sorry:
            parts.append(text)
    recent = datetime.now(timezone.utc) - timedelta(days=30)  # an older leaf says nothing about today
    if db.query(DiseaseScan).filter(DiseaseScan.user_id == farm.user_id, DiseaseScan.scanned_at >= recent).first() is not None:
        parts.insert(-1 if len(parts) > 2 else len(parts), last_leaf(db, chat))
    return [Out("\n".join([*parts, say("farm_ask", chat.language)]), _rows(chat, "do:water", "do:damage", "do:menu"))]


async def for_phone(db: Session, farm: Farm, question: str) -> str | None:
    """English answer for the Sarvam agent when a fixed feature fits the
    question; None means: use the general answer in app/voice/answer.py."""
    code = understand.intent(question)
    chat = BotChat(id="simcall:phone", user_id=farm.user_id, language="English", step="", draft="{}")  # never saved
    if code == "do:status":
        out = await status(db, chat, farm)
    elif code == "do:price":
        out = await price(db, chat, farm, understand.crop(question))
    elif code == "do:weather":
        out = await weather(db, chat, farm)
    elif code == "do:sat":  # fixed words: the AI answer mixed soil moisture into a satellite question
        out = await satellite(db, chat, farm)
    elif code == "do:leaf":
        return last_leaf(db, chat)
    elif code == "do:fert":
        return say("fert", "English")
    elif code == "do:scheme":
        out = await scheme_search(chat, question)
        if chat.step == "scheme":
            return None
    else:
        return None
    return for_speech(out)["text"]


# ── the conversation ──
async def handle(db: Session, chat_id: str, msg: In) -> list[Out]:
    chat = db.get(BotChat, chat_id)
    if chat is None:
        chat = BotChat(id=chat_id, name=msg.name[:120], step="lang", draft="{}", language="Marathi", alerts_on=False)
        db.add(chat)
        db.commit()
    out = await _reply(db, chat, msg)
    db.commit()
    return out


async def _reply(db: Session, chat: BotChat, msg: In) -> list[Out]:
    lang, text, data = chat.language, msg.text.strip()[:500], msg.data
    farm = farm_of(db, chat)
    if data.startswith("lang:") and data[5:] in _CODES:
        chat.language = _CODES[data[5:]]
        db.query(VoiceProfile).filter(VoiceProfile.user_id == chat.user_id).update({"language": chat.language})
        if farm is not None:
            chat.step = ""
            return [_menu(chat)]
        return [Out(say("hello", chat.language)), _ask_crop(chat)]
    if chat.step == "lang" or data == "lang:ask" or (text.startswith("/start") and farm is None):
        chat.step = "lang"
        return [Out("भाषा निवडा / भाषा चुनें / Choose a language", _LANG_BUTTONS)]
    if data == "del:ask" or text == "/delete":
        return [Out(say("delete?", lang), _rows(chat, "del:yes", "do:menu"))]
    if data == "del:yes":
        delete_all(db, chat)
        return [Out(say("deleted", lang))]
    if text == "/stop" or data == "alerts:off" and chat.step != "alerts":
        set_alerts(db, chat, False)
        return [Out(say("alerts_off", lang))]

    setup = await _setup(db, chat, msg)
    if setup is not None:
        return setup
    if chat.step in _ASK_AGAIN:  # half-way through setup: repeat the open question
        return [_ASK_AGAIN[chat.step](chat)]
    if farm is None or farm.latitude is None:
        return [_ask_crop(chat)]
    if data == "alerts:on":
        chat.alerts_on = True
        return [Out(say("alerts_on", lang))]
    if data == "farm:change":
        chat.draft = "{}"
        return [_ask_crop(chat)]
    if msg.photo is not None:
        chat.step = ""
        return await leaf(db, chat, farm, msg.photo)

    # A typed or spoken answer to our question counts like the button.
    step, wanted = chat.step, None
    if not data and text and not text.startswith("/"):
        wanted = understand.intent(text)
        if wanted in ("stop", "help112"):
            note(f"Understood by word list: {wanted}")
            if wanted == "stop":
                set_alerts(db, chat, False)
                return [Out(say("alerts_off", lang))]
            return [Out(say("help112", lang))]
        if step == "docket":
            number = understand.docket(text)
            if number:
                saved = is_practice(chat) or claims.save_docket(db, farm.id, number)
                chat.step = ""
                return [Out(say("docket_ok" if saved else "docket_none", lang, n=number), _rows(chat, "do:menu"))]
        data = understand.choice(step, text) or ""
        if data:
            note(f"Understood “{text}” as {data} (word list, no AI model)")
    kind, _, value = data.partition(":")
    today = datetime.now(calls.IST).date()

    if kind == "feel" and data in B:
        chat.step = ""
        claims.observe(db, farm.id, "soil_feel", value, today)
        note(f"Saved the farmer's soil answer: {value}. It replaces the weather estimate for 3 days")
        return await water(db, chat, farm, asked=True)
    if data == "watered":
        chat.step = ""
        claims.observe(db, farm.id, "irrigated_on", "yes", today)
        return [Out(say("watered", lang), _rows(chat, "do:menu"))]
    if kind == "cause" and value in claims.CAUSES:
        _keep(chat, cause=value)
        chat.step = "when"
        return [Out(say("when?", lang), _rows(chat, "when:3", "when:24", "when:48", "when:80"))]
    if kind == "when" and data in B and _draft(chat).get("cause"):
        if is_practice(chat):
            left = max(0, claims.CLAIM_HOURS - int(value))
        else:
            left = claims.report_damage(db, farm.id, _draft(chat)["cause"], int(value))
        chat.step, chat.draft = "docket", "{}"
        note(f"72-hour clock started from the time of damage: {left} hours left. Reminders at 48 and 24 hours")
        first = say("claim", lang, hours=left) if left else say("claim_late", lang)
        return [Out(first + "\n" + say("claim_how", lang), _rows(chat, "do:menu"))]
    if data == "dmg:yes":
        return [_ask_cause(chat)]
    if data == "dmg:no":
        chat.step = ""
        return [Out(say("dmg_no", lang), _rows(chat, "do:menu"))]
    if data == "safe":
        chat.step = ""
        return [Out(say("danger_ok", lang))]
    if data == "docket":
        chat.step = "docket"
        return [Out(say("docket?", lang))]
    if data == "later":
        chat.step = ""
        return [Out(say("claim_how", lang), _rows(chat, "do:menu"))]
    if kind == "sch" and data in B:
        chat.step = ""
        s = next((s for s in _corpus() if s["id"] == value), None)
        return [await _scheme_out(chat, s)] if s else [_menu(chat)]

    chat.step = ""
    if text and spoken._RISKY.search(text):
        note("Risky word (chemical or dose): sent to an expert, AI model not used")
        return [Out(say("expert", lang), _rows(chat, "do:menu"))]
    if step == "scheme" and text and wanted in (None, "do:scheme"):
        return await scheme_search(chat, text)
    if wanted and not data:
        data = wanted
        note(f"Understood by word list: {wanted}")
    actions = {"do:water": water, "do:weather": weather, "do:sat": satellite, "do:status": status}
    if data == "do:fert":
        return [Out(say("fert", lang), _rows(chat, "sch:soil-health-card", "do:menu"))]
    if data == "do:price":
        return await price(db, chat, farm, understand.crop(text))
    if data in actions:
        return await actions[data](db, chat, farm)
    if data == "do:leaf":
        return [Out(last_leaf(db, chat), _menu(chat).buttons) if is_call(chat) else Out(say("leaf?", lang))]
    if data == "do:scheme":
        return await scheme_search(chat, text) if len(text.split()) > 2 else [_ask_scheme(chat)]
    if data == "do:damage":
        return [_ask_cause(chat)]
    if data == "do:settings" or text == "/settings":
        return [_settings_out(db, chat, farm)]
    if data or not text or text.startswith("/"):
        return [_menu(chat)]
    return await open_question(db, chat, farm, text)


# ── messages we send first ──
def opening(chat: BotChat, kind: str, **v) -> Out:
    """Sets the question we wait on, so the farmer's answer is understood."""
    lang = chat.language
    if kind == "danger":
        chat.step = "danger"
        return Out(say("danger", lang, event=v["event"]), _rows(chat, "safe"))
    if kind == "damage_check":
        chat.step = "dmg_ask"
        return Out(say("dmg_ask", lang), _rows(chat, "dmg:yes", "dmg:no"))
    chat.step = "remind"
    return Out(say("remind", lang, hours=v["hours"]), _rows(chat, "docket", "later"))
