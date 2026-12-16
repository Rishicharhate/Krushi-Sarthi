"""Telegram side of the bot. Long polling, so no public web address is needed.

The bot token is part of every Telegram URL, so URLs and httpx errors must
never be logged here.
"""
import asyncio
import logging
from collections import defaultdict

import httpx

from app.bot import engine
from app.bot.engine import In, Out
from app.core.config import get_settings
from app.db.database import SessionLocal
from app.db.models import BotChat

log = logging.getLogger(__name__)
logging.getLogger("httpx").setLevel(logging.WARNING)  # its INFO lines contain the token
_locks: dict[int, asyncio.Lock] = defaultdict(asyncio.Lock)
_tasks: set[asyncio.Task] = set()


class TelegramError(Exception):
    def __init__(self, code: int, text: str):
        super().__init__(f"Telegram {code}: {text}")
        self.code = code


async def _call(method: str, http_timeout: float = 20, **body) -> dict | list | bool:
    url = f"https://api.telegram.org/bot{get_settings().telegram_bot_token}/{method}"
    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=http_timeout) as c:
                data = (await c.post(url, json=body)).json()
        except (httpx.HTTPError, ValueError) as exc:
            if attempt == 2 or method == "getUpdates":
                raise TelegramError(0, type(exc).__name__) from None
            await asyncio.sleep(1 + attempt)
            continue
        if data.get("ok"):
            return data["result"]
        wait = data.get("parameters", {}).get("retry_after")
        if wait is None or wait > 30 or attempt == 2:
            raise TelegramError(data.get("error_code", 0), data.get("description", ""))
        await asyncio.sleep(wait)
    raise TelegramError(0, "no answer")


async def _photo(file_id: str) -> bytes:
    info = await _call("getFile", file_id=file_id)
    if info.get("file_size", 0) > engine.MAX_PHOTO:
        raise TelegramError(0, "photo too large")
    try:
        async with httpx.AsyncClient(timeout=40) as c:
            r = await c.get(f"https://api.telegram.org/file/bot{get_settings().telegram_bot_token}/{info['file_path']}")
            r.raise_for_status()
            return r.content
    except httpx.HTTPError as exc:
        raise TelegramError(0, type(exc).__name__) from None


async def send(chat: int | str, outs: list[Out]) -> None:
    for o in outs:
        body: dict = {"chat_id": chat, "text": o.text[:4000], "link_preview_options": {"is_disabled": True}}
        if o.buttons:
            body["reply_markup"] = {"inline_keyboard": [[{"text": t, "callback_data": d} for t, d in row] for row in o.buttons]}
        elif o.ask_location:
            body["reply_markup"] = {"keyboard": [[{"text": o.ask_location, "request_location": True}]], "resize_keyboard": True, "one_time_keyboard": True}
        elif o.done_location:
            body["reply_markup"] = {"remove_keyboard": True}
        await _call("sendMessage", **body)


def parse(update: dict) -> tuple[int, In, str] | None:
    """(chat, message, photo file id). None for anything we do not handle."""
    query = update.get("callback_query")
    m = (query or {}).get("message") or update.get("message")
    if not m or m.get("chat", {}).get("type") != "private":
        return None  # a farm is private, so the bot stays out of groups
    chat = m["chat"]["id"]
    if query:
        return chat, In(data=query.get("data", "")), ""
    msg, photo = In(text=m.get("text", ""), name=m["chat"].get("first_name", "")), ""
    if "location" in m:
        msg.lat, msg.lon = m["location"]["latitude"], m["location"]["longitude"]
    if m.get("photo"):
        photo = m["photo"][-1]["file_id"]
    elif m.get("document", {}).get("mime_type", "").startswith("image/"):
        photo = m["document"]["file_id"]
    return chat, msg, photo


async def on_update(update: dict) -> None:
    parsed = parse(update)
    if parsed is None:
        return
    chat, msg, photo = parsed
    async with _locks[chat]:  # one farmer's messages are answered in order
        db = SessionLocal()
        try:
            if "callback_query" in update:
                await _call("answerCallbackQuery", callback_query_id=update["callback_query"]["id"])
            await _call("sendChatAction", chat_id=chat, action="typing")
            if photo:
                msg.photo = await _photo(photo)
            await send(chat, await engine.handle(db, f"telegram:{chat}", msg))
        except Exception as exc:  # noqa: BLE001 — one bad message must not stop the bot
            db.rollback()
            log.error("bot message failed: %s", exc if isinstance(exc, TelegramError) else type(exc).__name__,
                      exc_info=not isinstance(exc, TelegramError))
            row = db.get(BotChat, f"telegram:{chat}")
            try:
                await send(chat, [Out(engine.say("sorry", row.language if row else "English"))])
            except TelegramError:
                pass
        finally:
            db.close()


async def run() -> None:
    """Runs for as long as the server does."""
    offset = 0
    while True:
        try:
            for u in await _call(
                "getUpdates", http_timeout=45, timeout=30, offset=offset, allowed_updates=["message", "callback_query"],
            ):
                offset = u["update_id"] + 1
                task = asyncio.create_task(on_update(u))
                _tasks.add(task)
                task.add_done_callback(_tasks.discard)
        except TelegramError as exc:
            log.warning("%s", exc)  # 401: wrong token. 409: the bot is running somewhere else too.
            await asyncio.sleep(60 if exc.code in (401, 404) else 5)
