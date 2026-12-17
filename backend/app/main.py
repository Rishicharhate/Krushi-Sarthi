import asyncio
import logging
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.agent.graph import init_agent, shutdown_agent
from app.api import (
    advisory, auth, crop, disease, environment, farms, market, notifications,
    recommend, schemes, sensors, simulator, soil, voice,
)
from app.bot import telegram
from app.core.config import get_settings
from app.db.database import SessionLocal, init_db
from app.sensors import virtual_field
from app.workers.daily_advisory import run_daily_advisory_for_all_farms
from app.workers.price_worker import refresh_prices
from app.workers.voice_worker import poll_alerts, run_follow_ups

settings = get_settings()

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serves uploaded disease-detection photos back out (see app/api/disease.py).
_STATIC_DIR = settings.static_dir
_STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=_STATIC_DIR), name="static")


@app.on_event("startup")
def _startup() -> None:
    init_db()


@app.on_event("startup")
async def _startup_agent() -> None:
    # Opens the LangGraph checkpointer's SQLite connection for the process
    # lifetime (see app/agent/graph.py). Cheap even without GROQ_API_KEY set
    # — the key is only required when POST /api/advisory/ask actually runs.
    await init_agent()


@app.on_event("shutdown")
async def _shutdown_agent() -> None:
    await shutdown_agent()


_bot_task: asyncio.Task | None = None


@app.on_event("startup")
async def _startup_bot() -> None:
    global _bot_task
    if settings.telegram_bot_token:
        _bot_task = asyncio.create_task(telegram.run())
    if settings.telegram_bot_token or settings.simulator_enabled:
        asyncio.get_running_loop().run_in_executor(None, _load_models)


def _load_models() -> None:
    """Loads both models in the background, so the first farmer does not wait.
    The very first run also downloads them (about 450 MB)."""
    try:
        from app.ml.disease import loader
        from app.rag import search
        loader._load()
        search._load()
    except Exception:  # noqa: BLE001 — offline: they are tried again when needed
        logging.getLogger(__name__).exception("models not loaded yet")


@app.on_event("shutdown")
async def _shutdown_bot() -> None:
    if _bot_task is not None:
        _bot_task.cancel()


_soil_task: asyncio.Task | None = None


def _soil_tick() -> None:
    with SessionLocal() as db:
        virtual_field.tick(db)


async def _soil_loop() -> None:
    """The soil probe simulator. Each probe decides itself whether it is due."""
    while True:
        try:
            await asyncio.to_thread(_soil_tick)
        except Exception:  # noqa: BLE001 — one bad tick must not stop the simulator
            logging.getLogger(__name__).exception("soil simulator tick failed")
        await asyncio.sleep(1)


@app.on_event("startup")
async def _startup_soil() -> None:
    global _soil_task
    if settings.soil_simulator:
        _soil_task = asyncio.create_task(_soil_loop())


@app.on_event("shutdown")
async def _shutdown_soil() -> None:
    if _soil_task is not None:
        _soil_task.cancel()


# Phase 5 automation (docs/IMPLEMENTATION_PLAN.md §5) — runs the daily
# advisory worker for every farm at 05:30 IST. See
# app/workers/daily_advisory.py and POST /api/notifications/run-daily for a
# way to trigger it on demand instead of waiting for the schedule.
_scheduler = AsyncIOScheduler(timezone="Asia/Kolkata")


@app.on_event("startup")
def _startup_scheduler() -> None:
    _scheduler.add_job(
        run_daily_advisory_for_all_farms,
        CronTrigger(hour=5, minute=30),
        id="daily_advisory",
        replace_existing=True,
    )
    _scheduler.add_job(poll_alerts, "interval", minutes=5, id="alerts", max_instances=1, replace_existing=True)
    _scheduler.add_job(run_follow_ups, "interval", minutes=15, id="follow_ups", max_instances=1, replace_existing=True)
    _scheduler.add_job(refresh_prices, "interval", hours=1, id="prices", max_instances=1, replace_existing=True,
                       next_run_time=datetime.now(timezone.utc) + timedelta(seconds=10))
    _scheduler.start()


@app.on_event("shutdown")
def _shutdown_scheduler() -> None:
    _scheduler.shutdown(wait=False)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth.router, prefix=settings.api_v1_prefix)
app.include_router(farms.router, prefix=settings.api_v1_prefix)
app.include_router(environment.router, prefix=settings.api_v1_prefix)
app.include_router(soil.router, prefix=settings.api_v1_prefix)
app.include_router(sensors.router, prefix=settings.api_v1_prefix)
app.include_router(disease.router, prefix=settings.api_v1_prefix)
app.include_router(recommend.router, prefix=settings.api_v1_prefix)
app.include_router(advisory.router, prefix=settings.api_v1_prefix)
app.include_router(schemes.router, prefix=settings.api_v1_prefix)
app.include_router(notifications.router, prefix=settings.api_v1_prefix)
app.include_router(crop.router, prefix=settings.api_v1_prefix)
app.include_router(market.router, prefix=settings.api_v1_prefix)
app.include_router(voice.router, prefix=settings.api_v1_prefix)
app.include_router(simulator.page)
app.include_router(simulator.router, prefix=settings.api_v1_prefix)
