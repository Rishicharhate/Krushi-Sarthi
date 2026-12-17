"""ORM models.

Auth note: the Flutter app has no login screen today (checked — only
profile/edit_profile exist, no sign-in flow). So `User` is device-bound, not
password-bound: the app calls POST /api/auth/register once with a locally
generated device id, gets a token back, and stores it. This is deliberately
the smallest thing that makes farms/data private-per-install without forcing
a login UI into scope right now. Swap in real accounts later without touching
anything downstream of `get_current_user`.
"""
from datetime import date, datetime, timezone

from sqlalchemy import Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    device_id: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mobile: Mapped[str | None] = mapped_column(String(20), nullable=True)
    village: Mapped[str | None] = mapped_column(String(120), nullable=True)
    district: Mapped[str | None] = mapped_column(String(120), nullable=True)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    farms: Mapped[list["Farm"]] = relationship(back_populates="owner", cascade="all, delete-orphan")


class Farm(Base):
    __tablename__ = "farms"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)

    name: Mapped[str] = mapped_column(String(120))
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    area: Mapped[float] = mapped_column(Float)
    area_unit: Mapped[str] = mapped_column(String(20), default="Acres")
    crop: Mapped[str] = mapped_column(String(80))
    sowing_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    soil_type: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_active: Mapped[bool] = mapped_column(default=False)

    # Every downstream data source (weather, soil, NDVI) is geospatial —
    # without these a farm cannot be advised on at all.
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    owner: Mapped["User"] = relationship(back_populates="farms")


class DiseaseScan(Base):
    """One photo submitted to /api/disease/detect, with the cascade's verdict.
    Persisted per user so /api/disease/history has something real to show
    instead of staying mock-only in real mode."""
    __tablename__ = "disease_scans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)

    disease: Mapped[str] = mapped_column(String(160))
    confidence: Mapped[float] = mapped_column(Float)
    crop: Mapped[str | None] = mapped_column(String(80), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    symptoms: Mapped[str | None] = mapped_column(Text, nullable=True)
    recommendation: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_path: Mapped[str] = mapped_column(String(255))
    scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class DiseaseFeedback(Base):
    """A tester's verdict on one scan — collected only when FEEDBACK_MODE is
    on (never from farmers in production). Retraining reads these rows; see
    app/ml/disease/retrain.py. One row per scan: re-answering overwrites."""
    __tablename__ = "disease_feedback"

    scan_id: Mapped[str] = mapped_column(ForeignKey("disease_scans.id"), primary_key=True)
    # The model's own top-1 label (model vocabulary, not display name).
    predicted_label: Mapped[str] = mapped_column(String(80))
    is_correct: Mapped[bool] = mapped_column()
    # Model-vocabulary label of what it really was. Equal to predicted_label
    # when is_correct; None if the tester said "none of these" (a disease the
    # model has no class for — kept, but unusable for retraining).
    true_label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class Notification(Base):
    """A notification written by the daily automation worker
    (app/workers/daily_advisory.py) — either the 05:30 IST cron job or its
    manual trigger (POST /api/notifications/run-daily, for demos/testing).
    This is what makes the app "automated for farmers" per
    docs/IMPLEMENTATION_PLAN.md §5, rather than real data on request."""
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)

    title: Mapped[str] = mapped_column(String(160))
    message: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(60))
    icon: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_read: Mapped[bool] = mapped_column(default=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class ApiCache(Base):
    """Generic TTL cache for external API responses (Open-Meteo, SoilGrids, ...).

    SoilGrids' fair-use policy is ~5 calls/minute and Open-Meteo's free tier is
    capped at 10k calls/day — caching isn't an optimization here, it's what
    keeps the app inside those limits at all.
    """
    __tablename__ = "api_cache"
    __table_args__ = (UniqueConstraint("cache_key", name="uq_api_cache_key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cache_key: Mapped[str] = mapped_column(String(255), index=True)
    payload: Mapped[str] = mapped_column(Text)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


# ── Phone calls (app/voice/) ── New tables only: create_all() cannot add
# columns to the users/farms tables of an existing database.
class VoiceProfile(Base):
    """A farmer's number and permission to be called. No row, no consent or an
    opt-out all mean we never dial."""
    __tablename__ = "voice_profiles"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    phone: Mapped[str] = mapped_column(String(20), unique=True, index=True)  # +91XXXXXXXXXX
    language: Mapped[str] = mapped_column(String(20), default="Marathi")
    consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    opted_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CallLog(Base):
    __tablename__ = "call_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    farm_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    kind: Mapped[str] = mapped_column(String(30))  # danger, drill, damage_check, claim_reminder, test
    status: Mapped[str] = mapped_column(String(20))
    simulated: Mapped[bool] = mapped_column(default=True)
    # One call per event: the unique key stops repeats, even between workers.
    dedupe_key: Mapped[str] = mapped_column(String(160), unique=True)
    message: Mapped[str] = mapped_column(Text)
    attempt_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    result: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON from the webhook
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class FarmObservation(Base):
    """What the farmer told us — our stand-in for a soil probe."""
    __tablename__ = "farm_observations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), index=True)
    kind: Mapped[str] = mapped_column(String(30))  # soil_feel, irrigated_on
    value: Mapped[str] = mapped_column(String(60))
    observed_on: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class SoilProbe(Base):
    """One soil probe per farm. mode "simulated": app/sensors/virtual_field.py
    makes the readings. mode "device": a real probe sends them to
    POST /api/sensors/readings with this device_key. The first reading from a
    real probe switches the farm to it."""
    __tablename__ = "soil_probes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), unique=True, index=True)
    device_key: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    mode: Mapped[str] = mapped_column(String(20), default="simulated")
    field_state: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON, simulator only
    calibration: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON: field -> multiplier, from a lab test
    last_status: Mapped[str | None] = mapped_column(String(20), nullable=True)  # to notify only on a change
    watched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_reading_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class SoilReading(Base):
    """One message from a probe, in the probe's own units (see
    app/agronomy/soil_health.FIELDS). A missing value is None."""
    __tablename__ = "soil_readings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    probe_id: Mapped[str] = mapped_column(ForeignKey("soil_probes.id"), index=True)
    measured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    source: Mapped[str] = mapped_column(String(20))  # simulated | device
    moisture: Mapped[float | None] = mapped_column(Float, nullable=True)
    temperature: Mapped[float | None] = mapped_column(Float, nullable=True)
    ph: Mapped[float | None] = mapped_column(Float, nullable=True)
    ec: Mapped[float | None] = mapped_column(Float, nullable=True)
    nitrogen: Mapped[float | None] = mapped_column(Float, nullable=True)
    phosphorus: Mapped[float | None] = mapped_column(Float, nullable=True)
    potassium: Mapped[float | None] = mapped_column(Float, nullable=True)
    fault: Mapped[str | None] = mapped_column(String(200), nullable=True)  # set when the probe sent impossible values


class DamageReport(Base):
    """Our own reminder record. NOT an insurance claim: the farmer still has to
    report to 14447 or the Crop Insurance app."""
    __tablename__ = "damage_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    farm_id: Mapped[str] = mapped_column(ForeignKey("farms.id"), index=True)
    cause: Mapped[str] = mapped_column(String(60))
    happened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    docket_number: Mapped[str | None] = mapped_column(String(60), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


# ── Chats (app/bot/) ── Telegram and the simulator share these tables.
class BotChat(Base):
    """One conversation. `id` is "telegram:<chat>", "sim:<uuid>" or "simcall:<call>"."""
    __tablename__ = "bot_chats"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(120), default="")
    language: Mapped[str] = mapped_column(String(20), default="Marathi")
    step: Mapped[str] = mapped_column(String(30), default="lang")  # the question we are waiting on
    draft: Mapped[str] = mapped_column(Text, default="{}")  # JSON: answers not saved to a farm yet
    alerts_on: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class BotPush(Base):
    """A message we sent first. The unique key stops repeats."""
    __tablename__ = "bot_pushes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    chat_id: Mapped[str] = mapped_column(ForeignKey("bot_chats.id"), index=True)
    kind: Mapped[str] = mapped_column(String(30))  # danger, damage_check, claim_reminder
    dedupe_key: Mapped[str] = mapped_column(String(160), unique=True)
    payload: Mapped[str] = mapped_column(Text)  # JSON
    delivered: Mapped[bool] = mapped_column(default=False)
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
