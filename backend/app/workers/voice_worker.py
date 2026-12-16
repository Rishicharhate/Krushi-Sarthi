"""Danger warnings, next-day damage checks and claim reminders, by call and message."""
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import exists, or_

from app.bot.push import chats_of, push
from app.connectors import sachet
from app.db.database import SessionLocal
from app.db.models import BotChat, BotPush, CallLog, DamageReport, Farm, User, VoiceProfile
from app.voice import calls, messages

log = logging.getLogger(__name__)
_handled: dict[str, datetime] = {}  # alert id -> expiry; CallLog still blocks repeats after a restart


def _utc(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)  # SQLite drops the zone


def _next_morning(now: datetime) -> datetime:
    local = now.astimezone(calls.IST) + timedelta(days=1)
    return local.replace(hour=9, minute=0, second=0, microsecond=0).astimezone(timezone.utc)


async def send_danger(db, farm: Farm, kind: str, key: str, drill: bool = False) -> CallLog | None:
    profile = db.get(VoiceProfile, farm.user_id)
    if profile is None:
        return None
    return await calls.place_call(
        db, farm, "drill" if drill else "danger", key,
        follow_up_at=None if drill else _next_morning(datetime.now(timezone.utc)),
        event=messages.event_name(kind, profile.language),
    )


def _reachable_farms(db) -> list[Farm]:
    """Real farmers with a location who agreed to calls or messages."""
    can_call = exists().where(
        VoiceProfile.user_id == Farm.user_id, VoiceProfile.consent_at.isnot(None), VoiceProfile.opted_out_at.is_(None),
    )
    can_text = exists().where(BotChat.user_id == Farm.user_id, BotChat.alerts_on.is_(True))
    return (
        db.query(Farm).join(User, User.id == Farm.user_id)
        .filter(
            Farm.latitude.isnot(None), Farm.longitude.isnot(None), or_(can_call, can_text),
            ~User.device_id.startswith("sim:"),
        ).all()
    )


async def warn_farms(db, alert: dict, farms: list[Farm]) -> int:
    """Calls and messages every farm inside the alert's map. At most once per
    farmer, danger type and 12-hour block."""
    now, sent = datetime.now(timezone.utc), 0
    block = int(now.timestamp() // (12 * 3600))
    for farm in farms:
        if not any(sachet.contains(p, farm.latitude, farm.longitude) for p in alert["polygons"]):
            continue
        key = f"danger:{farm.user_id}:{alert['kind']}:{block}"
        try:
            sent += await send_danger(db, farm, alert["kind"], key) is not None
            for chat in chats_of(db, farm.user_id):
                event = messages.event_name(alert["kind"], chat.language)
                sent += await push(db, chat, "danger", key, _next_morning(now), event=event)
        except Exception:  # noqa: BLE001 — one farmer must not block the rest
            db.rollback()
            log.exception("danger warning failed")
    return sent


async def poll_alerts() -> int:
    """Every 5 minutes."""
    now = datetime.now(timezone.utc)
    for ident in [i for i, exp in _handled.items() if exp < now - timedelta(days=1)]:
        del _handled[ident]
    db, sent = SessionLocal(), 0
    try:
        farms = _reachable_farms(db)
        if not farms:
            return 0
        for alert in await sachet.fetch_dangers(set(_handled)):
            sent += await warn_farms(db, alert, farms)
            # An active alert without a polygon is retried: its map may come later.
            if alert["polygons"] or not sachet.is_active(alert):
                _handled[alert["id"]] = alert["expires"] or now
    except Exception:  # noqa: BLE001 — feed is down; try again in 5 minutes
        log.exception("alert poll failed")
    finally:
        db.close()
    return sent


def _demo_rule(demo_user: str | None):
    """Normal runs skip simulator farmers; a simulator run sees only its own."""
    return User.id == demo_user if demo_user else ~User.device_id.startswith("sim:")


async def run_follow_ups(demo_user: str | None = None) -> int:
    """Every 15 minutes: damage checks, then claim reminders."""
    now = datetime.now(timezone.utc)
    if demo_user is None and not calls.in_calling_hours(now):
        return 0
    db, sent, who = SessionLocal(), 0, _demo_rule(demo_user)
    day = now.astimezone(calls.IST).date()
    try:
        for c in db.query(CallLog).join(User, User.id == CallLog.user_id).filter(CallLog.follow_up_at.isnot(None), who).all():
            due = _utc(c.follow_up_at)
            if due > now:
                continue
            farm = db.get(Farm, c.farm_id)
            call = None
            if farm is not None and now - due <= timedelta(hours=24):
                # One check per farmer per day, even after several warnings.
                key = f"damage:{c.user_id}:{day}"
                call = await calls.place_call(db, farm, "damage_check", key)
                done = call is not None or db.query(CallLog).filter(CallLog.dedupe_key == key).count() > 0
                if not done:
                    continue  # e.g. daily limit reached; try again later
            sent += call is not None
            c.follow_up_at = None
            db.commit()
        pushes = (
            db.query(BotPush).join(BotChat, BotChat.id == BotPush.chat_id).join(User, User.id == BotChat.user_id)
            .filter(BotPush.follow_up_at.isnot(None), who)
        )
        for p in pushes.all():
            due = _utc(p.follow_up_at)
            if due > now:
                continue
            p.follow_up_at = None
            db.commit()
            chat = db.get(BotChat, p.chat_id)
            if chat.alerts_on and now - due <= timedelta(hours=24):
                sent += await push(db, chat, "damage_check", f"damage:{chat.user_id}:{day}")
        reports = (
            db.query(DamageReport).join(Farm, Farm.id == DamageReport.farm_id).join(User, User.id == Farm.user_id)
            .filter(DamageReport.docket_number.is_(None), who)
        )
        for r in reports.all():
            left = (_utc(r.deadline_at) - now).total_seconds() / 3600
            if left <= 0 or left > 48:
                continue
            farm = db.get(Farm, r.farm_id)
            key, hours = f"claim:{r.id}:{'last' if left <= 24 else 'mid'}", max(int(left), 1)
            sent += await calls.place_call(db, farm, "claim_reminder", key, hours=hours) is not None
            for chat in chats_of(db, farm.user_id):
                sent += await push(db, chat, "claim_reminder", key, hours=hours)
    except Exception:  # noqa: BLE001
        log.exception("follow-ups failed")
    finally:
        db.close()
    return sent
