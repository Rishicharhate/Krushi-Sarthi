"""The only code that can ring a phone. Every safety check lives in place_call."""
import hashlib
import hmac
import json
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import CallLog, Farm, User, VoiceProfile
from app.voice import messages

IST = ZoneInfo("Asia/Kolkata")
ASKED = ("test", "drill")


def is_live() -> bool:
    s = get_settings()
    return s.voice_live and all([
        s.sarvam_api_key, s.sarvam_org_id, s.sarvam_workspace_id, s.sarvam_app_id,
        s.sarvam_connection_id, s.sarvam_phone_number, s.public_base_url, s.voice_tool_token,
    ])


def may_call(profile: VoiceProfile | None) -> bool:
    return profile is not None and profile.consent_at is not None and profile.opted_out_at is None


def is_demo(user: User | None) -> bool:
    """A simulator farmer: no real person, never dialled or messaged for real."""
    return user is not None and user.device_id.startswith("sim:")


def webhook_signature(call_id: str) -> str:
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"voice:{call_id}".encode(), hashlib.sha256).hexdigest()


def in_calling_hours(now: datetime | None = None) -> bool:
    return 8 <= (now or datetime.now(IST)).astimezone(IST).hour < 20


async def place_call(
    db: Session, farm: Farm, kind: str, dedupe_key: str,
    follow_up_at: datetime | None = None, text: str | None = None, language: str | None = None, **values,
) -> CallLog | None:
    """Returns the log row, or None when a rule says not to call.
    "test" and "drill" are asked for by the farmer's own tap, so they have
    their own daily limit and may ring outside calling hours."""
    s = get_settings()
    profile = db.get(VoiceProfile, farm.user_id)
    if not may_call(profile):
        return None
    user = db.get(User, farm.user_id)
    demo = is_demo(user)
    asked = kind in ASKED
    if kind != "danger" and not demo and not asked and not in_calling_hours():
        return None
    live = is_live() and not demo
    if live and profile.phone not in {n.strip() for n in s.voice_allowed_numbers.split(",")}:
        return None
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    same = CallLog.kind.in_(ASKED) if asked else CallLog.kind.not_in(ASKED)
    recent = db.query(CallLog).filter(CallLog.user_id == farm.user_id, CallLog.created_at >= since, same).count()
    if not demo and recent >= (s.voice_max_demo_calls_per_day if asked else s.voice_max_calls_per_day):
        return None

    text = text or messages.render(kind, language or profile.language, name=user.name or "", **values)
    call = CallLog(
        id=str(uuid.uuid4()), user_id=farm.user_id, farm_id=farm.id, kind=kind,
        status="dialing" if live else "simulated", simulated=not live,
        dedupe_key=dedupe_key, message=text, follow_up_at=follow_up_at,
    )
    db.add(call)
    try:
        db.commit()  # reserve before dialling, so a retry cannot ring twice
    except IntegrityError:
        db.rollback()
        return None
    if not live:
        return call

    url = (
        f"https://apps.sarvam.ai/api/outbounds/v1/orgs/{s.sarvam_org_id}"
        f"/workspaces/{s.sarvam_workspace_id}/outbounds"
    )
    hook = f"{s.public_base_url.rstrip('/')}{s.api_v1_prefix}/voice/webhook/{call.id}/{webhook_signature(call.id)}"
    body = {
        "app_config": {
            "app_id": s.sarvam_app_id,
            "app_version": s.sarvam_app_version,
            "connection_config": {
                "connection_id": s.sarvam_connection_id,
                "agent_phone_number": s.sarvam_phone_number,
            },
            # Sarvam fills "User Identifier" only on inbound calls.
            "agent_variables": {
                "farmer_phone": profile.phone, "call_kind": kind,
                "farmer_name": user.name or "", "crop": farm.crop,
                # The agent's greeting is {{opening_line}}. initial_bot_message alone
                # loses to the agent's own per-language greeting.
                "opening_line": text,
            },
            "app_overrides": {"initial_bot_message": text, "initial_language_name": language or profile.language},
        },
        "user_config": {"user_phone_number": profile.phone},
        "webhook_config": {"url": hook},
    }
    try:
        async with httpx.AsyncClient(timeout=20) as c:
            r = await c.post(url, json=body, headers={"X-API-Key": s.sarvam_agent_key or s.sarvam_api_key})
            r.raise_for_status()
            attempt_id = r.json()["attempt_id"]
        # Update by query: the webhook may have set the status while we waited.
        db.query(CallLog).filter(CallLog.id == call.id).update({"attempt_id": attempt_id})
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        # Not retried: after a timeout the phone may already be ringing.
        db.query(CallLog).filter(CallLog.id == call.id, CallLog.status == "dialing").update(
            {"status": "failed", "result": json.dumps({"error": type(exc).__name__})}
        )
    db.commit()
    db.refresh(call)
    return call
