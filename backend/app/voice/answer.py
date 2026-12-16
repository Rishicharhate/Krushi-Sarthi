"""Short spoken answers for phone calls.

The chat agent is too long and too slow for a call. Here watering answers are
fixed text chosen by irrigation.decide() (no LLM), and everything else gets one
LLM call whose numbers must all exist in the facts. Answers stay in English so
the safety check can read them; the Sarvam agent speaks the farmer's language.
"""
import asyncio
import logging
import re
from datetime import date

from app.agent import nodes
from app.agent.llm import get_llm
from app.agronomy import markets
from app.agronomy.soil_status import classify_moisture
from app.bot.text import rain_words
from app.connectors import agmarknet, open_meteo
from app.db.database import SessionLocal

log = logging.getLogger(__name__)
SOURCE_WAIT_S = 6
NDVI_WAIT_S = 2  # a new field's first satellite fetch takes far longer than a call allows
LLM_WAIT_S = 8

UNAVAILABLE = "I cannot check the farm data right now. Please try again later."
EXPERT = "This is about chemicals or a risky step. Please ask your Krishi Vigyan Kendra expert first."
NO_PICTURE = (
    "I do not have a clear satellite picture of your field right now. "
    "Do you see yellow leaves, spots, insects or drying?"
)
_WATERING = {
    "irrigate": "Yes, water your crop today. Your soil is dry and the rain in the forecast will not be enough.",
    "wait": "You can wait. The soil should have enough water for the next few days.",
    "ask_farmer": "I need one thing first. Dig about 4 inches down. Is the soil wet, medium or dry?",
}
_RISKY = re.compile(
    r"pesticid|insecticid|fungicid|herbicid|weedicid|spray|\bdos(?:e|es|age)\b|\bppm\b|\bml\b|chemical|poison|toxic|"
    r"uproot|(?:burn|destroy) the crop|औषध|फवार|दवा|छिड़क|कीटकनाशक|कीटनाशक", re.I)
_WATER = re.compile(
    r"irrigat|\bwater(?:ing)?\s+(?:my|the|it|today|now|tomorrow)\b|\b(?:should|need|give|when|can|must)\b.{0,30}\bwater(?:ing)?\b", re.I)
_NOT_WATER = re.compile(r"flood|log|standing|damag|stagnant|drink|price", re.I)
_CROP_HEALTH = re.compile(
    r"\bhow\s+(?:is|are|does)\b.{0,20}\b(?:crop|field|farm|plants?)\b|crop health|\b(?:crop|field|plants?)\b.{0,15}\bhealthy\b", re.I)
_NUMBER = re.compile(r"\d+(?:\.\d+)?")

_PROMPT = """You are speaking on the phone with an Indian farmer who grows {crop}.
Answer in English in at most 2 short sentences and 40 words. Use very simple words.
Use ONLY these facts. If they do not answer the question, say you do not have that information.
Never give an amount that is not in the facts. No markdown, no technical terms, no source names.
Rain is only a forecast, so say "the forecast shows". With a price, always say "per quintal" and the day.
For soil wetness, also ask the farmer to check 4 inches down. Do not give advice about watering. Soil and satellite values are estimates, so say "about".

Facts:
{facts}

Question: {question}"""


def is_watering_question(q: str) -> bool:
    return bool(_WATER.search(q)) and not _NOT_WATER.search(q)


def numbers_ok(answer: str, facts: str) -> bool:
    """Every number spoken must be a fact, allowing only rounding to a whole number."""
    known = {float(n) for n in _NUMBER.findall(facts)}
    known |= {float(round(n)) for n in known}
    # "4 inches" is our own soil-check instruction, not a data value.
    spoken = re.sub(r"\b(?:4|four)[ -]inch(?:es)?\b", "", answer.replace(",", ""))
    return all(float(n) in known for n in _NUMBER.findall(spoken))


async def _limited(coro, seconds: float | None = None) -> dict:
    try:
        return await asyncio.wait_for(coro, seconds or SOURCE_WAIT_S)
    except Exception:  # noqa: BLE001 — includes timeout; other sources still answer
        return {}


async def _prices(farm: dict) -> dict:
    crop = farm["crop"]
    db = SessionLocal()
    try:
        rows = await agmarknet.get_prices_india(db, crop)
    finally:
        db.close()
    first, better = markets.choose(markets.with_distance(rows, farm["latitude"], farm["longitude"]))
    if first is None:
        return {"findings": [{"summary": f"Market price: no {crop} price is reported near the farm."}]}
    text = "; ".join(
        f"{markets.short_name(r['market'])}, about {r['distance_km']} km away, Rs {r['modal_price']:.0f} per quintal on {r['arrival_date']}"
        for r in (first, better) if r
    )
    return {"findings": [{"summary": f"{crop} price, nearest market first, transport not included: {text}."}]}


async def _soil(farm: dict) -> dict:
    # Not nodes.soil_node: that waits for SoilGrids (10-20 s), too slow for a call.
    db = SessionLocal()
    try:
        m = await open_meteo.get_soil_moisture(db, farm["latitude"], farm["longitude"])
    finally:
        db.close()
    if not m:
        return {}
    level = classify_moisture(m["moisture_pct"])
    return {"findings": [{"summary": f"Soil moisture estimate (not measured, cannot see watering): {level}."}]}


def _rain_fact(weather: dict) -> str | None:
    et0 = weather.get("et0", {})
    days = [f"{date.fromisoformat(d).strftime('%A')} {rain_words(r, 'English')}"
            for d, r in zip(et0.get("time", []), et0.get("rain_outlook", []))]
    return "Rain forecast, starting today: " + "; ".join(days) + "." if days else None


async def answer(farm: dict, user_id: str, state_name: str | None, question: str) -> dict:
    if _RISKY.search(question):
        return {"answer": EXPERT, "needs_human": True}
    state = {"farm": farm, "user_id": user_id, "question": question, "findings": []}

    if is_watering_question(question):
        result = await _limited(nodes.weather_node(state))
        advice = result.get("irrigation", {}).get("advice")
        if advice is None:
            return {"answer": UNAVAILABLE, "needs_human": False}
        return {"answer": _WATERING[advice["decision"]], "needs_human": False}

    weather, soil, disease, ndvi, market = await asyncio.gather(
        _limited(nodes.weather_node(state)), _limited(_soil(farm)), _limited(nodes.disease_node(state)),
        _limited(nodes.ndvi_node(state), NDVI_WAIT_S), _limited(_prices(farm)),
    )
    facts = [
        f["summary"] for r in (weather, soil, disease, ndvi, market)
        for f in r.get("findings", []) if f.get("domain") != "irrigation"
    ]
    if _CROP_HEALTH.search(question) and not ndvi.get("ndvi") and not disease.get("disease"):
        return {"answer": NO_PICTURE, "needs_human": False}
    rain = _rain_fact(weather.get("weather") or {})
    if rain:
        facts.append(rain)
    if not facts:
        return {"answer": UNAVAILABLE, "needs_human": False}
    text = "\n".join(facts)
    prompt = _PROMPT.format(crop=farm["crop"], facts=text, question=question)
    try:
        for _ in range(2):
            reply = (await asyncio.wait_for(get_llm().ainvoke(prompt), LLM_WAIT_S)).content.strip()
            if _RISKY.search(reply):
                return {"answer": EXPERT, "needs_human": True}
            if numbers_ok(reply, text) and len(reply.split()) <= 60:
                return {"answer": reply.replace("*", ""), "needs_human": False}
            prompt += "\n\nYour last answer was too long or used a number not in the facts. Try again without it."
    except Exception:  # noqa: BLE001 — the caller needs a sentence, not an error
        log.exception("voice answer failed")
        return {"answer": UNAVAILABLE, "needs_human": False}
    return {"answer": "I do not have a reliable answer for that. Please ask your Krishi Vigyan Kendra.", "needs_human": True}
