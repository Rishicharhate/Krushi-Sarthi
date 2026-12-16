"""Keeps market prices ready, so a phone call never waits for data.gov.in."""
import logging

from app.connectors import agmarknet
from app.db.database import SessionLocal
from app.db.models import Farm

log = logging.getLogger(__name__)


async def refresh_prices() -> int:
    """Every hour; crops refreshed in the last 3 hours cost no request."""
    db, done = SessionLocal(), 0
    try:
        crops = {agmarknet.normalize_commodity(c) for (c,) in db.query(Farm.crop).distinct() if c and c.strip()}
        for crop in sorted(crops):
            try:
                await agmarknet.get_prices_india(db, crop)
                done += 1
            except Exception as exc:  # noqa: BLE001 — the next hour tries again
                db.rollback()
                log.warning("no %s prices: %s", crop, type(exc).__name__)
    finally:
        db.close()
    return done
