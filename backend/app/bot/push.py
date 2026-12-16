"""Messages the bot sends first: warnings, damage checks and claim reminders."""
import json
import logging
import uuid
from datetime import datetime

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.bot import engine, telegram
from app.core.config import get_settings
from app.db.models import BotChat, BotPush

log = logging.getLogger(__name__)


def chats_of(db: Session, user_id: str) -> list[BotChat]:
    return (
        db.query(BotChat).filter(BotChat.user_id == user_id, BotChat.alerts_on.is_(True), ~BotChat.id.startswith("simcall:")).all()
    )


async def push(db: Session, chat: BotChat, kind: str, key: str, follow_up_at: datetime | None = None, **v) -> bool:
    out = engine.opening(chat, kind, **v)
    row = BotPush(
        id=str(uuid.uuid4()), chat_id=chat.id, kind=kind, dedupe_key=f"{key}:{chat.id}",
        payload=json.dumps(out.dict(), ensure_ascii=False), follow_up_at=follow_up_at,
    )
    db.add(row)
    try:
        db.commit()  # reserve first, so a retry cannot send twice
    except IntegrityError:
        db.rollback()
        return False
    if not chat.id.startswith("telegram:"):
        return True  # the simulator page collects it
    if not get_settings().telegram_bot_token:
        return False
    try:
        await telegram.send(chat.id.split(":")[1], [out])
        row.delivered = True
    except telegram.TelegramError as exc:
        log.warning("%s", exc)
        if exc.code == 403:
            chat.alerts_on = False  # the farmer blocked the bot
    db.commit()
    return row.delivered
