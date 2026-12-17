"""Application settings.

Every default here keeps the project free to run: SQLite needs no server,
Open-Meteo and SoilGrids need no API key. Nothing in this file requires a
credit card. Override via a local .env file (see .env.example) or real
environment variables — never hardcode secrets in code.
"""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "KrushiSarthi API"
    api_v1_prefix: str = "/api"

    # SQLite by default — a single file, zero infrastructure cost.
    # Point DATABASE_URL at Postgres later if/when the project needs it.
    database_url: str = "sqlite:///./krushisarthi.db"

    # The other two pieces of runtime state. Defaults keep them inside
    # backend/ for local dev; on a host whose code folder is wiped on every
    # deploy (Render), point these — and DATABASE_URL — at a persistent disk.
    agent_checkpoint_db: Path = _BACKEND_DIR / "agent_checkpoints.db"
    static_dir: Path = _BACKEND_DIR / "app" / "static"  # uploaded disease photos

    # Testing-phase switch for the disease model's human-feedback loop
    # ("was this diagnosis right?" after every scan, see app/api/disease.py).
    # Off by default and off in render.yaml: farmers must never be asked to
    # label diseases. Turn on only in a tester's local .env.
    feedback_mode: bool = False
    # Retrained classifier head written by app/ml/disease/retrain.py; the
    # loader uses it instead of the published one when the file exists.
    disease_head_path: Path = _BACKEND_DIR / "disease_head.pt"
    # Labelled disease photos, one folder per class (ImageFolder layout):
    # tester feedback lands here, and photos from other sources can be
    # dropped in too. retrain.py trains on whatever is in it. Never committed
    # — these are real users' field photos.
    disease_dataset_dir: Path = _BACKEND_DIR / "datasets" / "disease_feedback"

    # Secret used to sign the app's own JWTs (device-bound auth — see
    # app/core/security.py). Generate a real one for anything beyond local dev:
    #   python -c "import secrets; print(secrets.token_urlsafe(48))"
    jwt_secret: str = "dev-only-insecure-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 30  # 30 days — this is a device token, not a session

    # Allow the Flutter app (emulator / device / web) to call this API during dev.
    cors_origins: list[str] = ["*"]

    # Open-Meteo — free, no API key, non-commercial cap of 10k calls/day.
    open_meteo_forecast_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_archive_url: str = "https://archive-api.open-meteo.com/v1/archive"

    # SoilGrids v2 (ISRIC) — free, no API key, fair-use ~5 calls/minute.
    # Results are cached hard (see connectors/soilgrids.py) because of that limit.
    soilgrids_url: str = "https://rest.isric.org/soilgrids/v2.0/properties/query"

    # Sentinel-2 NDVI via the AWS Open Data mirror + Earth Search STAC —
    # free, and notably **no account or API key**, unlike the Copernicus Data
    # Space route the plan sketches. See connectors/sentinel.py.
    stac_search_url: str = "https://earth-search.aws.element84.com/v1/search"

    # data.gov.in (Agmarknet mandi prices). The default below is the sample
    # key published in data.gov.in's own API docs — shared by everyone using
    # those docs and revocable, so register a free personal key and set
    # DATA_GOV_API_KEY in .env for anything beyond a demo.
    data_gov_api_key: str = "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b"

    # Cache TTLs, in seconds.
    weather_cache_ttl: int = 3 * 60 * 60      # 3h, matches the plan's connector table
    # "Current" readings need to be fresh: over 3h a mid-afternoon peak (e.g.
    # 32°C at 3pm) kept being shown into the evening. Open-Meteo updates its
    # current conditions every 15 min, and the cache key is shared by all
    # farms in a ~1km cell, so this stays far under the 10k calls/day cap.
    current_weather_cache_ttl: int = 15 * 60  # 15 min
    soil_cache_ttl: int = 30 * 24 * 60 * 60   # 30 days — SoilGrids is a static raster
    ndvi_cache_ttl: int = 5 * 24 * 60 * 60    # 5 days — one Sentinel-2 revisit cycle
    # A past satellite pass never changes, so a per-scene verdict is good
    # forever. This is what stops the same COG being re-read (plan §4).
    scene_cache_ttl: int = 365 * 24 * 60 * 60
    market_near_cache_ttl: int = 3 * 60 * 60  # markets keep reporting through the day
    market_cache_ttl: int = 12 * 60 * 60      # 12h — Agmarknet publishes daily

    # Phone calls (app/voice/). Until VOICE_LIVE=true AND every Sarvam value is
    # set, calls are only simulated: logged, never dialled, cost nothing.
    voice_live: bool = False
    # SARVAM_API_KEY alone gives the app Sarvam's voice and listening. Real
    # phone calls also need the values below it.
    sarvam_api_key: str = ""
    # Workspace key of the Voice Agents platform; empty = use SARVAM_API_KEY.
    sarvam_agent_key: str = ""
    sarvam_org_id: str = ""
    sarvam_workspace_id: str = ""
    sarvam_app_id: str = ""
    sarvam_app_version: int = 1
    sarvam_connection_id: str = ""
    sarvam_phone_number: str = ""
    # Public https address of this backend, for Sarvam's after-call report.
    public_base_url: str = ""
    # Secret Sarvam sends when it calls our tools. Tools stay off while empty.
    voice_tool_token: str = ""
    # Live calls go ONLY to these numbers (comma-separated), so a wrong or
    # unverified number in the app can never ring a stranger.
    voice_allowed_numbers: str = ""
    voice_max_calls_per_day: int = 3
    # Calls the farmer starts from the app's simulator, counted separately.
    voice_max_demo_calls_per_day: int = 20
    sachet_feed_url: str = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml"

    # Telegram bot (app/bot/). Empty = off. Token comes from @BotFather.
    telegram_bot_token: str = ""
    # Demo page at /simulator. No login, so keep it off on a public server.
    simulator_enabled: bool = False

    # Soil probe simulator (app/sensors/virtual_field.py). It runs until a real
    # probe sends its first reading for a farm; then that farm uses the probe.
    soil_simulator: bool = True
    soil_probe_seconds: int = 5  # how often while someone watches; otherwise every 15 minutes

    # Groq — the one paid-capable service in this file, but has a free tier.
    # The advisory agent (Phase 4, app/agent/) needs an LLM for every node;
    # nothing else in this backend does. Get a key at console.groq.com and
    # put it in backend/.env — never commit it.
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"


@lru_cache
def get_settings() -> Settings:
    return Settings()
