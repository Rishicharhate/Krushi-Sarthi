"""Demo page: the real bot, warning and follow-up code with a pretend farmer,
a pretend phone and a clock you can move. Only the warnings are made up;
weather, prices and satellite data are real. Nothing here can dial or message
a real person (see calls.is_demo)."""
import asyncio
import re
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agent import tools
from app.bot import engine
from app.bot.engine import In, Out
from app.bot.text import say
from app.core.config import get_settings
from app.db.database import get_db
from app.db.models import BotChat, BotPush, CallLog, DamageReport, Farm, FarmObservation, VoiceProfile
from app.voice import calls, claims, sarvam
from app.workers import voice_worker

_PAGE = Path(__file__).resolve().parents[1] / "simulator" / "index.html"
_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


def require_enabled() -> None:
    if not get_settings().simulator_enabled:
        raise HTTPException(404, "The simulator is off. Set SIMULATOR_ENABLED=true in backend/.env.")


page = APIRouter(dependencies=[Depends(require_enabled)])
router = APIRouter(prefix="/simulator", tags=["simulator"], dependencies=[Depends(require_enabled)])


@page.get("/simulator", include_in_schema=False)
def simulator_page() -> FileResponse:
    return FileResponse(_PAGE, headers={"Cache-Control": "no-store"})


def sim_id(x_sim_id: str = Header()) -> str:
    """A random id made by the page; it keeps each visitor's demo farmer apart."""
    try:
        return f"sim:{uuid.UUID(x_sim_id)}"
    except ValueError as exc:
        raise HTTPException(422, "Bad simulator id") from exc


def _utc(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _farm(db: Session, chat_id: str) -> tuple[BotChat, Farm]:
    chat = db.get(BotChat, chat_id)
    farm = engine.farm_of(db, chat) if chat else None
    if farm is None:
        raise HTTPException(409, "Set up the farm in the chat first.")
    return chat, farm


def _sync_phone(db: Session, chat_id: str) -> None:
    """Gives the demo farmer a pretend phone with the same permission as the chat."""
    chat = db.get(BotChat, chat_id)
    if chat is None or chat.user_id is None:
        return
    vp = db.get(VoiceProfile, chat.user_id)
    if vp is None:
        vp = VoiceProfile(user_id=chat.user_id, phone=f"sim:{uuid.uuid4().hex[:12]}")
        db.add(vp)
    vp.language = chat.language
    if chat.alerts_on and not calls.may_call(vp):
        vp.consent_at, vp.opted_out_at = datetime.now(timezone.utc), None
    db.commit()


def _state(db: Session, chat_id: str) -> dict:
    chat = db.get(BotChat, chat_id)
    farm = engine.farm_of(db, chat) if chat else None
    if farm is None:
        return {"ready": False, "language": chat.language if chat else None}
    now = datetime.now(timezone.utc)
    said = tools.latest_observations(db, farm.id)
    report = claims.open_report(db, farm.id)
    due = [_utc(p.follow_up_at) for p in db.query(BotPush).filter(BotPush.chat_id == chat_id, BotPush.follow_up_at.isnot(None))]
    return {
        "ready": True, "language": chat.language, "crop": farm.crop, "place": farm.location, "soil": farm.soil_type,
        "alerts": chat.alerts_on,
        "soil_feel": f"{said['soil_feel'].value} ({said['soil_feel'].observed_on})" if "soil_feel" in said else None,
        "check_in_hours": round((min(due) - now).total_seconds() / 3600) if due else None,
        "claim_hours": max(0, int((_utc(report.deadline_at) - now).total_seconds() // 3600)) if report else None,
        "claim_cause": report.cause if report else None,
    }


def _result(db: Session, chat_id: str, outs: list[Out], notes: list[str]) -> dict:
    """Replies, plus anything the workers queued for this farmer."""
    _sync_phone(db, chat_id)
    messages = [o.dict() for o in outs]
    ringing = []
    for p in db.query(BotPush).filter(BotPush.chat_id == chat_id, BotPush.delivered.is_(False)).order_by(BotPush.created_at):
        messages.append(engine.json.loads(p.payload))
        p.delivered = True
    chat = db.get(BotChat, chat_id)
    if chat is not None and chat.user_id:
        for c in db.query(CallLog).filter(CallLog.user_id == chat.user_id, CallLog.status == "simulated").order_by(CallLog.created_at):
            ringing.append({"id": c.id, "kind": c.kind})
            c.status = "ringing"
    db.commit()
    return {"messages": messages, "calls": ringing, "trace": notes, "state": _state(db, chat_id)}


class MessageIn(BaseModel):
    text: str = Field(default="", max_length=500)
    data: str = Field(default="", max_length=64)
    lat: float | None = None
    lon: float | None = None


async def _talk(db: Session, chat_id: str, msg: In) -> dict:
    async with _locks[chat_id]:
        notes: list[str] = []
        engine.trace.set(notes)
        return _result(db, chat_id, await engine.handle(db, chat_id, msg), notes)


@router.get("/state")
async def state(chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    return _state(db, chat_id)


@router.post("/message")
async def message(body: MessageIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    return await _talk(db, chat_id, In(**body.model_dump(), name="Ramesh"))


@router.post("/photo")
async def photo(request: Request, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    raw = bytearray()
    async for part in request.stream():
        raw += part
        if len(raw) > engine.MAX_PHOTO:
            raise HTTPException(413, "Photo too large (max 10 MB).")
    return await _talk(db, chat_id, In(photo=bytes(raw)))


class StartIn(BaseModel):
    language: Literal["Marathi", "Hindi", "English"] = "Marathi"
    crop: Literal["Tomato", "Onion", "Cotton", "Soybean"] = "Tomato"


@router.post("/quick-start")
async def quick_start(body: StartIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    """A ready farmer near Shirpur, so a demo need not go through setup."""
    async with _locks[chat_id]:
        old = db.get(BotChat, chat_id)
        if old is not None:
            engine.delete_all(db, old)
        chat = BotChat(id=chat_id, name="Ramesh" if body.language == "English" else "रमेश", language=body.language, step="", alerts_on=True, draft=engine.json.dumps({
            "crop": body.crop, "lat": 21.3482, "lon": 74.8804, "place": "Shirpur, Dhule, Maharashtra",
            "state": "Maharashtra", "soil": "Black", "sown": 60,
        }))
        db.add(chat)
        db.flush()
        outs = engine._save_farm(db, chat)
        return _result(db, chat_id, outs, [f"Demo farmer ready: {body.crop}, Shirpur, black soil, warnings allowed"])


class EventIn(BaseModel):
    kind: Literal["hail", "lightning", "heavy rain", "flood", "wind"] = "hail"
    inside: bool = True


@router.post("/warning")
async def warning(body: EventIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    """A made-up government alert, sent through the real matching code."""
    async with _locks[chat_id]:
        chat, farm = _farm(db, chat_id)
        la, lo, r = farm.latitude + (0 if body.inside else 1.0), farm.longitude, 0.25
        alert = {"id": "demo", "kind": body.kind, "polygons": [[(la - r, lo - r), (la - r, lo + r), (la + r, lo + r), (la + r, lo - r)]]}
        notes = [f"Made-up alert: {body.kind}, map centre {la:.2f}, {lo:.2f}, about 50 km wide"]
        sent = await voice_worker.warn_farms(db, alert, [farm])
        if not body.inside:
            notes.append("The farm is about 110 km from that area, so nobody was disturbed")
        elif not chat.alerts_on:
            notes.append("The farm is inside, but the farmer said no to warnings, so nothing was sent")
        elif sent:
            notes.append("The farm is inside the map: one message and one call. Next-morning check is booked")
        else:
            notes.append(f"The farm is inside, but it already got a {body.kind} warning in this 12-hour block. No repeat")
        return _result(db, chat_id, [], notes)


class SkipIn(BaseModel):
    hours: int | None = Field(default=None, ge=1, le=72)  # empty: until the booked check


@router.post("/skip")
async def skip(body: SkipIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    """Moves the clock by making this farmer's records older, then runs the real follow-up job."""
    async with _locks[chat_id]:
        chat, farm = _farm(db, chat_id)
        hours = body.hours
        if hours is None:
            hours = max(1, (_state(db, chat_id)["check_in_hours"] or 23) + 1)
        back = timedelta(hours=hours)
        pushes = db.query(BotPush).filter(BotPush.chat_id == chat_id).all()
        logs = db.query(CallLog).filter(CallLog.user_id == chat.user_id).all()
        for row, names in [
            *[(p, ("follow_up_at", "created_at")) for p in pushes], *[(c, ("follow_up_at", "created_at")) for c in logs],
            *[(r, ("happened_at", "deadline_at", "created_at")) for r in db.query(DamageReport).filter(DamageReport.farm_id == farm.id)],
        ]:
            for n in names:
                if getattr(row, n) is not None:
                    setattr(row, n, _utc(getattr(row, n)) - back)
        for row in [*pushes, *logs]:  # an old warning must not block a new day's warning
            if hours >= 12 and re.match(r"(danger|damage):", row.dedupe_key):
                row.dedupe_key = f"old:{uuid.uuid4()}"
        for o in db.query(FarmObservation).filter(FarmObservation.farm_id == farm.id):
            o.observed_on -= timedelta(days=round(hours / 24))
        db.commit()
        sent = await voice_worker.run_follow_ups(demo_user=chat.user_id)
        db.expire_all()
        return _result(db, chat_id, [], [f"Clock moved {hours} hours ahead", f"Follow-up job ran: {sent} messages and calls sent" if sent else "Follow-up job ran: nothing was due"])


# ── the pretend phone ──
_CALL_STEP = {"danger": "danger", "damage_check": "dmg_ask", "claim_reminder": "remind"}


class AnswerIn(BaseModel):
    call_id: str = Field(default="", max_length=36)  # empty: the farmer is calling us


@router.post("/call/answer")
async def call_answer(body: AnswerIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    async with _locks[chat_id]:
        chat, _ = _farm(db, chat_id)
        kind, text = "", say("call_hello", chat.language)
        if body.call_id:
            call = db.get(CallLog, body.call_id)
            if call is None or call.user_id != chat.user_id:
                raise HTTPException(404, "Unknown call")
            kind, text, call.status = call.kind, call.message, "connected"
        key = f"simcall:{body.call_id or uuid.uuid4()}"
        line = db.get(BotChat, key) or BotChat(id=key, user_id=chat.user_id)
        line.language, line.step, line.draft, line.alerts_on = chat.language, _CALL_STEP.get(kind, ""), "{}", chat.alerts_on
        db.add(line)
        db.commit()
        codes = {"danger": ["safe"], "damage_check": ["dmg:yes", "dmg:no"], "claim_reminder": ["docket", "later"]}
        hint = Out("", engine._rows(line, *codes.get(kind, ["do:status", "do:water", "do:weather", "do:price", "do:damage"])))
        r = await sarvam.voiced({"line": key[8:], "text": text, "hints": engine.for_speech([hint])["hints"], "language": chat.language}, chat.language)
        return {**r, "trace": [f"Call answered ({kind or 'farmer called us'}). Voice: {'Sarvam' if r['audio'] else 'this browser'}"]}


@router.post("/call/decline")
async def call_decline(body: AnswerIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    chat, _ = _farm(db, chat_id)
    db.query(CallLog).filter(CallLog.id == body.call_id, CallLog.user_id == chat.user_id).update({"status": "no_answer"})
    db.commit()
    return {"trace": ["Call not answered. The same warning is already in the chat"]}


class SayIn(MessageIn):
    line: str = Field(max_length=36)


@router.post("/call/say")
async def call_say(body: SayIn, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    async with _locks[chat_id]:
        chat, _ = _farm(db, chat_id)
        line = db.get(BotChat, f"simcall:{body.line}")
        if line is None or line.user_id != chat.user_id:
            raise HTTPException(404, "Unknown call")
        notes: list[str] = []
        engine.trace.set(notes)
        outs = await engine.handle(db, line.id, In(text=body.text, data=body.data))
        db.expire_all()
        return {**await sarvam.voiced(engine.for_speech(outs), line.language), "trace": notes, "state": _state(db, chat_id)}


@router.post("/call/listen")
async def call_listen(request: Request, chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    """Turns the recorded answer into words; the page then sends them to /call/say."""
    chat, _ = _farm(db, chat_id)
    audio, mime = await sarvam.read_audio(request)
    heard = await sarvam.hear(audio, chat.language, mime)
    if heard is None:
        raise HTTPException(503, "Sarvam is not answering right now. Type the answer instead.")
    return {"heard": heard}


@router.post("/reset")
async def reset(chat_id: str = Depends(sim_id), db: Session = Depends(get_db)) -> dict:
    async with _locks[chat_id]:
        chat = db.get(BotChat, chat_id)
        if chat is not None:
            engine.delete_all(db, chat)
        return {"messages": [], "calls": [], "trace": ["Demo farmer deleted"], "state": _state(db, chat_id)}
