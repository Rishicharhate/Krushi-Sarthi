"""Irrigate-or-wait decision without a soil probe. Pure functions, no I/O.

FAO-56 root-zone bucket. The starting water level comes from, in order of trust:
  1. the farmer's own answer ("wet / medium / dry 4 inches down"), up to 3 days old
  2. a recent irrigation date given by the farmer, up to 3 days old
  3. Open-Meteo's modelled 3-27 cm soil moisture, which cannot see irrigation

Values are typical FAO-56 figures, not calibrated for any one field, so results
are estimates and say where they came from.
"""
from datetime import date

# crop: (Kc start, Kc mid, Kc end, season days, root depth m, allowed depletion)
CROPS: dict[str, tuple[float, float, float, int, float, float]] = {
    "rice": (1.05, 1.20, 0.90, 130, 0.5, 0.20),
    "wheat": (0.40, 1.15, 0.40, 125, 1.0, 0.55),
    "maize": (0.40, 1.20, 0.60, 120, 1.0, 0.55),
    "cotton": (0.40, 1.15, 0.70, 180, 1.0, 0.65),
    "soybean": (0.40, 1.15, 0.50, 105, 0.8, 0.50),
    "groundnut": (0.40, 1.15, 0.60, 120, 0.6, 0.50),
    "tomato": (0.60, 1.15, 0.80, 130, 0.8, 0.40),
    "potato": (0.50, 1.15, 0.75, 115, 0.5, 0.35),
    "onion": (0.70, 1.05, 0.75, 120, 0.4, 0.30),
    "chickpea": (0.40, 1.00, 0.35, 110, 0.8, 0.50),
}
DEFAULT_CROP = (0.50, 1.00, 0.70, 120, 0.7, 0.45)

# soil: (field capacity, wilting point), m3/m3
SOILS = {
    "sandy": (0.15, 0.06), "red": (0.24, 0.12), "loam": (0.28, 0.13),
    "alluvial": (0.29, 0.14), "clay": (0.38, 0.22), "black": (0.40, 0.23),
}
DEFAULT_SOIL = (0.30, 0.15)
FEEL_DEPLETION = {"wet": 0.10, "medium": 0.40, "dry": 0.75}
FRESH_DAYS = 3
EFFECTIVE_RAIN = 0.8


def _soil(soil_type: str | None) -> tuple[float, float]:
    name = (soil_type or "").lower()
    return next((v for k, v in SOILS.items() if k in name), DEFAULT_SOIL)


def crop_coefficient(crop: str, sowing: date | None, today: date) -> float:
    ini, mid, end, length, _, _ = CROPS.get(crop.strip().lower(), DEFAULT_CROP)
    if sowing is None or sowing > today:
        return mid
    f = (today - sowing).days / length
    if f < 0.15:
        return ini
    if f < 0.40:
        return round(ini + (mid - ini) * (f - 0.15) / 0.25, 2)
    if f < 0.75:
        return mid
    if f <= 1.0:
        return round(mid + (end - mid) * (f - 0.75) / 0.25, 2)
    return end


def decide(
    crop: str,
    et0_mm: list[float | None],
    rain_mm: list[float | None],
    today: date,
    sowing: date | None = None,
    soil_type: str | None = None,
    vwc: float | None = None,
    feel: str | None = None,
    feel_on: date | None = None,
    irrigated_on: date | None = None,
) -> dict:
    _, _, _, _, root, p = CROPS.get(crop.strip().lower(), DEFAULT_CROP)
    fc, wp = _soil(soil_type)
    capacity = 1000 * (fc - wp) * root
    limit = p * capacity
    kc = crop_coefficient(crop, sowing, today)
    et0 = [e for e in et0_mm if e is not None]

    def fresh(d: date | None) -> bool:
        return d is not None and 0 <= (today - d).days <= FRESH_DAYS

    # Watering after the farmer described the soil makes that answer outdated.
    feel_ok = feel in FEEL_DEPLETION and fresh(feel_on) and not (
        irrigated_on is not None and irrigated_on > feel_on
    )
    if feel_ok:
        depletion, source = FEEL_DEPLETION[feel] * capacity, "farmer"
    elif fresh(irrigated_on):
        daily = kc * (sum(et0) / len(et0)) if et0 else 5.0
        depletion, source = daily * (today - irrigated_on).days, "recent irrigation"
    elif vwc is not None:
        depletion, source = 1000 * (fc - vwc) * root, "weather model"
    else:
        depletion, source = None, "unknown"

    out = {"kc_used": kc, "soil_source": source, "estimate": True}
    if depletion is None or not et0:
        return {**out, "decision": "ask_farmer", "reason": "Not enough data to judge soil water."}
    use = kc * sum(et0)
    rain = EFFECTIVE_RAIN * sum(r for r in rain_mm if r is not None)
    depletion = min(max(depletion, 0.0), capacity)
    after = min(max(depletion + use - rain, 0.0), capacity)
    if after <= limit:
        decision, reason = "wait", "Soil water plus expected rain should be enough for now."
    elif source == "weather model":
        decision, reason = "ask_farmer", "The estimate says dry, but it cannot see irrigation. Ask how the soil feels."
    else:
        decision, reason = "irrigate", "The root zone is expected to become too dry."
    return {
        **out, "decision": decision, "reason": reason,
        "water_short_mm": round(after, 1), "safe_limit_mm": round(limit, 1),
    }
