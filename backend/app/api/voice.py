"""Phone calls: farmer settings (app login) and tools Sarvam uses mid-call."""
import json
import secrets
import uuid
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.agent import tools
from app.api.deps import get_current_user
from app.bot import engine
from app.core.config import get_settings
from app.db.database import get_db
from app.db.models import BotChat, CallLog, Farm, User, VoiceProfile
from app.voice import answer as spoken
from app.voice import calls, claims, sarvam, scenarios
from app.voice.phones import normalize
from app.workers.voice_worker import send_danger

router = APIRouter(tags=["voice"])


# ── App endpoints ──
class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    mobile: str
    village: str | None = None
    district: str | None = None
    state: str | None = None
    language: Literal["Marathi", "Hindi", "English"] = "Marathi"
    calls_allowed: bool = False


def _profile_out(db: Session, user: User) -> dict:
    vp = db.get(VoiceProfile, user.id)
    return {
        "id": user.id, "name": user.name or "", "mobile": user.mobile or "", "village": user.village,
        "district": user.district, "state": user.state,
        "language": vp.language if vp else "Marathi", "calls_allowed": calls.may_call(vp),
    }


@router.get("/profile")
def get_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return _profile_out(db, user)


@router.put("/profile")
def put_profile(body: ProfileIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    try:
        phone = normalize(body.mobile)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    taken = db.query(VoiceProfile).filter(VoiceProfile.phone == phone, VoiceProfile.user_id != user.id).first()
    if taken:
        raise HTTPException(409, "This mobile number is already registered.")
    now = datetime.now(timezone.utc)
    vp = db.get(VoiceProfile, user.id)
    if vp is None:
        vp = VoiceProfile(user_id=user.id, phone=phone, language=body.language)
        db.add(vp)
    elif vp.phone != phone:
        vp.consent_at = vp.opted_out_at = None  # permission belongs to the old number
    vp.phone, vp.language = phone, body.language
    if body.calls_allowed and not calls.may_call(vp):
        vp.consent_at, vp.opted_out_at = now, None
    elif not body.calls_allowed and vp.consent_at is not None:
        vp.opted_out_at = vp.opted_out_at or now
    for f in ("name", "village", "district", "state"):
        setattr(user, f, getattr(body, f))
    user.mobile = phone
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "This mobile number is already registered.") from exc
    return _profile_out(db, user)


def _farm_of(db: Session, user_id: str) -> Farm | None:
    return (
        db.query(Farm).filter(Farm.user_id == user_id)
        .order_by(Farm.is_active.desc(), Farm.created_at).first()
    )


@router.get("/voice/calls")
def my_calls(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[dict]:
    rows = db.query(CallLog).filter(CallLog.user_id == user.id).order_by(CallLog.created_at.desc()).limit(50)
    return [
        {"id": c.id, "kind": c.kind, "status": c.status, "simulated": c.simulated,
         "message": c.message, "created_at": c.created_at}
        for c in rows
    ]


class DemoIn(BaseModel):
    kind: Literal["test", "hail", "lightning", "heavy rain", "flood", "wind"] = "test"


@router.post("/voice/demo-call")
async def demo_call(body: DemoIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """Calls the logged-in farmer only, under all normal rules."""
    farm = _farm_of(db, user.id)
    if farm is None:
        raise HTTPException(400, "Add a farm first.")
    key = f"demo:{uuid.uuid4()}"
    if body.kind == "test":
        call = await calls.place_call(db, farm, "test", key)
    else:
        call = await send_danger(db, farm, body.kind, key, drill=True)
    if call is None:
        raise HTTPException(
            409, "Not called: check permission, the allowed-number list, or the daily limit."
        )
    return {"id": call.id, "status": call.status, "simulated": call.simulated, "message": call.message}


# ── The app's simulator screen ──
class SimulateIn(BaseModel):
    service: Literal[scenarios.SERVICES]
    language: Literal["Marathi", "Hindi", "English"] | None = None


@router.post("/voice/simulate")
async def simulate(body: SimulateIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """One tap, one call. With Sarvam live the farmer's own phone rings;
    until then the app shows the call and speaks the same words."""
    farm = _farm_of(db, user.id)
    if farm is None or farm.latitude is None:
        raise HTTPException(400, "Add a farm with a location first.")
    vp = db.get(VoiceProfile, user.id)
    live = calls.is_live()
    if live:  # say exactly what is missing before looking anything up
        if not calls.may_call(vp):
            raise HTTPException(409, "Save your mobile number and turn on 'Allow AI phone calls' in Edit Profile.")
        if vp.phone not in {n.strip() for n in get_settings().voice_allowed_numbers.split(",")}:
            raise HTTPException(409, "Your number is not in VOICE_ALLOWED_NUMBERS on the server.")
    language = body.language or (vp.language if vp else "Marathi")
    line, text, hints = await scenarios.build(db, farm, language, body.service)
    if live:
        kind = "drill" if body.service in scenarios.PRACTICE else "test"
        call = await calls.place_call(db, farm, kind, f"app:{uuid.uuid4()}", text=text, language=language)
        if call is None:
            raise HTTPException(409, "Today's limit for simulator calls is used up.")
        if call.status == "failed":
            raise HTTPException(502, "Sarvam could not place the call. Check the Sarvam settings.")
        return {"mode": "phone", "phone": f"…{vp.phone[-4:]}", "text": text}
    return await sarvam.voiced({"mode": "app", "line": line, "text": text, "hints": hints, "language": language}, language)


def _app_call(db: Session, line: str, user: User) -> BotChat:
    chat = db.get(BotChat, f"simcall:{line[:60]}")
    if chat is None or chat.user_id != user.id:
        raise HTTPException(404, "This call has ended.")
    return chat


class AppSayIn(BaseModel):
    line: str = Field(max_length=60)
    text: str = Field(default="", max_length=500)
    data: str = Field(default="", max_length=64)


@router.post("/voice/simulate/say")
async def simulate_say(body: AppSayIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    chat = _app_call(db, body.line, user)
    out = engine.for_speech(await engine.handle(db, chat.id, engine.In(text=body.text, data=body.data)))
    return await sarvam.voiced(out, chat.language)


@router.post("/voice/simulate/listen")
async def simulate_listen(line: str, request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """The farmer's spoken answer. `heard` is empty when nothing was understood."""
    chat = _app_call(db, line, user)
    audio, mime = await sarvam.read_audio(request)
    heard = await sarvam.hear(audio, chat.language, mime)
    if heard is None:
        raise HTTPException(503, "Sarvam is not answering right now.")
    if not heard:
        return {"heard": ""}
    out = engine.for_speech(await engine.handle(db, chat.id, engine.In(text=heard[:500])))
    return {"heard": heard, **await sarvam.voiced(out, chat.language)}


# ── Sarvam tools ──
def require_tool_token(authorization: str = Header(default="")) -> None:
    token = get_settings().voice_tool_token
    if not token or not secrets.compare_digest(authorization.encode(), f"Bearer {token}".encode()):
        raise HTTPException(401, "Bad tool token")


class Caller(BaseModel):
    """`phone` is our own variable on calls we make; `caller_id` is Sarvam's
    User Identifier, which exists only on calls the farmer makes."""
    phone: str = ""
    caller_id: str = ""

    @model_validator(mode="after")
    def _pick(self):
        for raw in (self.phone, self.caller_id):
            try:
                self.phone = normalize(raw)
                return self
            except ValueError:
                continue
        raise ValueError("No valid phone number.")


def _caller(db: Session, phone: str) -> tuple[User, Farm]:
    vp = db.query(VoiceProfile).filter(VoiceProfile.phone == phone).first()
    farm = _farm_of(db, vp.user_id) if vp else None
    if vp is None or farm is None:
        raise HTTPException(404, "This number has no registered farm.")
    return db.get(User, vp.user_id), farm


tool = APIRouter(prefix="/voice/tools", dependencies=[Depends(require_tool_token)])


@tool.post("/context")
def context(body: Caller, db: Session = Depends(get_db)) -> dict:
    """On-start hook. Database only, so the greeting is never kept waiting."""
    vp = db.query(VoiceProfile).filter(VoiceProfile.phone == body.phone).first()
    farm = _farm_of(db, vp.user_id) if vp else None
    if vp is None or farm is None:
        return {"known": False}
    said = tools.latest_observations(db, farm.id)
    report = claims.open_report(db, farm.id)
    return {
        "known": True, "farmer_name": db.get(User, vp.user_id).name or "", "language": vp.language,
        "crop": farm.crop, "farm_name": farm.name,
        "last_soil_feel": f"{said['soil_feel'].value} on {said['soil_feel'].observed_on}" if "soil_feel" in said else "",
        "last_irrigated": str(said["irrigated_on"].observed_on) if "irrigated_on" in said else "",
        "open_damage_deadline": report.deadline_at.isoformat() if report else "",
    }


class AskIn(Caller):
    question: str = Field(min_length=1, max_length=500)


@tool.post("/ask")
async def ask(body: AskIn, db: Session = Depends(get_db)) -> dict:
    user, farm = _caller(db, body.phone)
    if farm.latitude is None or farm.longitude is None:
        return {"answer": "The farm location is missing, so I cannot check this field.", "needs_human": True}
    info = {
        "farm_id": farm.id, "crop": farm.crop, "latitude": farm.latitude, "longitude": farm.longitude,
        "soil_type": farm.soil_type,
        "sowing_date": farm.sowing_date.date().isoformat() if farm.sowing_date else None,
    }
    if not spoken._RISKY.search(body.question):
        ready = await engine.for_phone(db, farm, body.question)
        if ready is not None:
            return {"answer": ready, "needs_human": False}
    return await spoken.answer(info, user.id, user.state, body.question)


class ObservationIn(Caller):
    soil_feel: Literal["wet", "medium", "dry"] | None = None
    irrigated_on: date | None = None

    @field_validator("soil_feel", "irrigated_on", mode="before")
    @classmethod
    def _blank(cls, v):
        """Voice agents send "" or "unknown" for what the farmer did not say."""
        v = v.strip().lower() if isinstance(v, str) else v
        return None if v in ("", "unknown", "none", "null") else v


@tool.post("/observation")
def observation(body: ObservationIn, db: Session = Depends(get_db)) -> dict:
    _, farm = _caller(db, body.phone)
    today = datetime.now(calls.IST).date()
    if body.irrigated_on and body.irrigated_on > today:
        raise HTTPException(422, "Irrigation date is in the future.")
    rows = []
    if body.soil_feel:
        rows.append(("soil_feel", body.soil_feel, today))
    if body.irrigated_on:
        rows.append(("irrigated_on", "yes", body.irrigated_on))
    for row in rows:
        claims.observe(db, farm.id, *row)
    return {"saved": len(rows)}


class DamageIn(Caller):
    cause: Literal["hail", "flood", "landslide", "cloudburst", "wild animal", "after harvest", "other"]
    hours_ago: float = Field(ge=0, le=720)


@tool.post("/damage")
def damage(body: DamageIn, db: Session = Depends(get_db)) -> dict:
    _, farm = _caller(db, body.phone)
    left = claims.report_damage(db, farm.id, body.cause, body.hours_ago)
    lead = f"About {left} hours are left to report. " if left else "The usual 72 hours may be over; call today anyway. "
    return {
        "hours_left": left,
        "say": lead + (
            "If you are insured, call 14447 now or use the Crop Insurance app. Take photos with location on, "
            "do not clear the field, and keep the docket number. I have NOT filed a claim for you."
        ),
    }


class DocketIn(Caller):
    docket_number: str = Field(min_length=3, max_length=60)


@tool.post("/docket")
def docket(body: DocketIn, db: Session = Depends(get_db)) -> dict:
    _, farm = _caller(db, body.phone)
    return {"saved": claims.save_docket(db, farm.id, body.docket_number)}


@tool.post("/stop-calls")
def stop_calls(body: Caller, db: Session = Depends(get_db)) -> dict:
    vp = db.query(VoiceProfile).filter(VoiceProfile.phone == body.phone).first()
    if vp:
        vp.opted_out_at = datetime.now(timezone.utc)
        db.commit()
    return {"stopped": True}


@router.post("/voice/webhook/{call_id}/{signature}")
async def webhook(call_id: str, signature: str, request: Request, db: Session = Depends(get_db)) -> dict:
    if not secrets.compare_digest(signature.encode(), calls.webhook_signature(call_id).encode()):
        raise HTTPException(401, "Bad signature")
    call = db.get(CallLog, call_id)
    if call is None:
        raise HTTPException(404, "Unknown call")
    data = await request.json()
    if data.get("status") not in ("connected", "no_answer", "busy", "failed"):
        raise HTTPException(422, "Bad status")
    call.status, call.duration_seconds = data["status"], data.get("duration")
    call.attempt_id = data.get("attempt_id") or call.attempt_id
    keep = ("failure_reason", "final_agent_variables", "interaction_transcript")
    call.result = json.dumps({k: data.get(k) for k in keep}, ensure_ascii=False)
    db.commit()
    return {"ok": True}


router.include_router(tool)
