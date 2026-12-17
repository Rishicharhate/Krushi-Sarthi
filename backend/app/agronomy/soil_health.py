"""Turns one soil-probe reading into "Healthy / Needs attention / Unhealthy",
with a reason and a next step for every number. Pure functions, no I/O.

The same rules run on every reading, whether it came from the simulator or a
real probe (app/sensors/ingest.py). Swapping the simulator for real hardware
changes where the numbers come from, not how they are judged.

Where the limits come from:
- N, P, K: the low / medium / high ratings printed on India's Soil Health Card
  (available N 280 and 560 kg/ha, available P 10 and 25 kg/ha, available K 108
  and 280 kg/ha).
- pH and salt (EC): the same card's normal ranges (pH 6.5 to 7.5, EC below
  1 dS/m = 1000 uS/cm).
- Moisture: general limits for a loam, moved up for black or clay soil (holds
  more water) and down for sandy soil. A real farm would tune these once.

Low-cost probes report N, P and K in mg/kg. The card uses kg/ha for the top
15 cm of soil. kg/ha = mg/kg x 2.24 (15 cm of soil at about 1.5 g/cm3 weighs
about 2.24 million kg per hectare).
"""
from dataclasses import asdict, dataclass

MG_KG_TO_KG_HA = 2.24

GOOD, ATTENTION, BAD, UNKNOWN = "good", "attention", "bad", "unknown"
_RANK = {UNKNOWN: 0, GOOD: 1, ATTENTION: 2, BAD: 3}
OVERALL = {GOOD: "Healthy", ATTENTION: "Needs attention", BAD: "Unhealthy", UNKNOWN: "Waiting for readings"}

# Every field a probe may send: name, unit, lowest and highest value a working probe can report.
FIELDS = {
    "moisture": ("Moisture", "%", 0.0, 100.0),
    "temperature": ("Soil temperature", "°C", -10.0, 70.0),
    "ph": ("pH", "", 3.0, 10.0),
    "ec": ("Salt (EC)", "µS/cm", 0.0, 20000.0),
    "nitrogen": ("Nitrogen (N)", "mg/kg", 0.0, 1999.0),
    "phosphorus": ("Phosphorus (P)", "mg/kg", 0.0, 1999.0),
    "potassium": ("Potassium (K)", "mg/kg", 0.0, 1999.0),
}


@dataclass
class Check:
    key: str
    name: str
    value: float | None
    shown: str  # what the farmer sees, such as "336 kg/ha"
    level: str  # "Low", "Medium", "Normal", ...
    status: str  # good | attention | bad | unknown
    note: str  # why, and what to do
    healthy: str = ""  # the healthy range, in words
    source: str = ""  # where that range comes from
    good_from: float | None = None  # healthy range in the shown unit, for graphs
    good_to: float | None = None


@dataclass
class Assessment:
    overall: str  # Healthy | Needs attention | Unhealthy | Waiting for readings
    status: str  # good | attention | bad | unknown
    summary: str
    checks: list[Check]

    def dict(self) -> dict:
        return asdict(self)


def _nutrient(key: str, name: str, mg_kg: float | None, low: float, high: float, low_note: str) -> Check:
    if mg_kg is None:
        return Check(key, name, None, "not measured", "-", UNKNOWN, "This probe does not report it.")
    kg_ha = mg_kg * MG_KG_TO_KG_HA
    shown = f"{kg_ha:.0f} kg/ha"
    if kg_ha < low:
        return Check(key, name, mg_kg, shown, "Low", ATTENTION, low_note)
    if kg_ha <= high:
        return Check(key, name, mg_kg, shown, "Medium", GOOD, "Enough for now. Use the usual recommended amount next season.")
    return Check(key, name, mg_kg, shown, "High", GOOD, "Plenty in the soil. You can use less of this fertilizer.")


def _shift(soil_type: str | None) -> int:
    """Black and clay soils hold more water than loam; sandy soils hold less."""
    t = (soil_type or "").lower()
    return 5 if any(w in t for w in ("black", "clay", "regur")) else -5 if "sand" in t else 0


def _moisture(pct: float | None, soil_type: str | None) -> Check:
    name = "Moisture"
    if pct is None:
        return Check("moisture", name, None, "not measured", "-", UNKNOWN, "This probe does not report it.")
    shift = _shift(soil_type)
    shown = f"{pct:.0f}%"
    if pct < 12 + shift:
        return Check("moisture", name, pct, shown, "Very dry", BAD, "Plants are under water stress. Irrigate today.")
    if pct < 20 + shift:
        return Check("moisture", name, pct, shown, "Dry", ATTENTION, "Getting dry. Plan to irrigate in the next day or two.")
    if pct <= 38 + shift:
        return Check("moisture", name, pct, shown, "Good", GOOD, "Enough water for the roots. No need to irrigate now.")
    if pct <= 45 + shift:
        return Check("moisture", name, pct, shown, "Wet", ATTENTION, "Very wet. Do not irrigate. Make sure water can drain.")
    return Check("moisture", name, pct, shown, "Waterlogged", BAD, "Roots cannot breathe. Drain the field and do not add fertilizer until it dries.")


def _ph(ph: float | None) -> Check:
    if ph is None:
        return Check("ph", "pH", None, "not measured", "-", UNKNOWN, "This probe does not report it.")
    shown = f"{ph:.1f}"
    if ph < 5.5:
        return Check("ph", "pH", ph, shown, "Strongly acidic", BAD, "Too acidic for most crops. Ask your KVK about applying lime.")
    if ph < 6.5:
        return Check("ph", "pH", ph, shown, "Slightly acidic", ATTENTION, "A little acidic. Most crops cope; watch it each season.")
    if ph <= 7.5:
        return Check("ph", "pH", ph, shown, "Normal", GOOD, "Good for almost every crop.")
    if ph <= 8.5:
        return Check("ph", "pH", ph, shown, "Slightly alkaline", ATTENTION, "A little alkaline, common in black soil. Organic manure helps.")
    return Check("ph", "pH", ph, shown, "Strongly alkaline", BAD, "Too alkaline (sodic). Ask your KVK about gypsum.")


def _ec(us_cm: float | None) -> Check:
    name = "Salt (EC)"
    if us_cm is None:
        return Check("ec", name, None, "not measured", "-", UNKNOWN, "This probe does not report it.")
    shown = f"{us_cm:.0f} µS/cm"
    if us_cm < 1000:
        return Check("ec", name, us_cm, shown, "Normal", GOOD, "Salt level is safe.")
    if us_cm <= 2000:
        return Check("ec", name, us_cm, shown, "High", ATTENTION, "Salt is building up. Seeds may sprout poorly. Avoid extra fertilizer and check the water source.")
    return Check("ec", name, us_cm, shown, "Very high", BAD, "Too salty for most crops. Wash the salt down with good water and improve drainage.")


def _temperature(c: float | None) -> Check:
    name = "Soil temperature"
    if c is None:
        return Check("temperature", name, None, "not measured", "-", UNKNOWN, "This probe does not report it.")
    shown = f"{c:.1f}°C"
    if c < 10:
        return Check("temperature", name, c, shown, "Cold", ATTENTION, "Too cold for most seeds to sprout.")
    if c <= 35:
        return Check("temperature", name, c, shown, "Normal", GOOD, "Fine for roots.")
    return Check("temperature", name, c, shown, "Hot", ATTENTION, "Very hot topsoil. Mulch or irrigate in the evening.")


def _ranges(soil_type: str | None) -> dict:
    """key -> (healthy range in words, where it comes from, from, to)."""
    s = _shift(soil_type)
    soil = (soil_type or "loam").lower().replace(" soil", "") + " soil"
    card = "Soil Health Card rating"
    return {
        "nitrogen": ("280 kg/ha or more", f"{card}: Low below 280, Medium 280 to 560, High above 560 kg/ha", 280, None),
        "phosphorus": ("10 kg/ha or more", f"{card}: Low below 10, Medium 10 to 25, High above 25 kg/ha", 10, None),
        "potassium": ("108 kg/ha or more", f"{card}: Low below 108, Medium 108 to 280, High above 280 kg/ha", 108, None),
        "ph": ("6.5 to 7.5", "Soil Health Card: 6.5 to 7.5 is neutral. Below 5.5 or above 8.5 harms most crops", 6.5, 7.5),
        "moisture": (f"{20 + s}% to {38 + s}%", f"General guide for {soil}: below {12 + s}% is close to the wilting point, "
                     f"above {45 + s}% the soil is full of water. Best set for each field", 20 + s, 38 + s),
        "ec": ("below 1000 µS/cm", "Soil Health Card: below 1 dS/m (1000 µS/cm) is normal. 1 to 2 hurts germination, "
               "above 2 hurts many crops", None, 1000),
        "temperature": ("10°C to 35°C", "General guide: most seeds sprout poorly below 10°C, roots suffer above 35°C", 10, 35),
    }


def assess(reading: dict, soil_type: str | None = None) -> Assessment:
    """reading: field name -> value or None, in the probe's own units (see FIELDS)."""
    g = reading.get
    checks = [
        _nutrient("nitrogen", "Nitrogen (N)", g("nitrogen"), 280, 560,
                  "Nitrogen is low: leaves may turn pale yellow. Add nitrogen in split doses; ask your KVK how much."),
        _nutrient("phosphorus", "Phosphorus (P)", g("phosphorus"), 10, 25,
                  "Phosphorus is low: roots and flowering suffer. Add phosphate at sowing; ask your KVK how much."),
        _nutrient("potassium", "Potassium (K)", g("potassium"), 108, 280,
                  "Potassium is low: leaf edges may brown and stems weaken. Add potash; ask your KVK how much."),
        _ph(g("ph")),
        _moisture(g("moisture"), soil_type),
        _ec(g("ec")),
        _temperature(g("temperature")),
    ]
    for c in checks:
        c.healthy, c.source, c.good_from, c.good_to = _ranges(soil_type)[c.key]
    status = max((c.status for c in checks), key=_RANK.get, default=UNKNOWN)
    low = [c.name.split(" (")[0].lower() for c in checks[:3] if c.level == "Low"]
    if len(low) >= 2:  # one low nutrient is a fertilizer job; two or more means poor soil
        status = BAD
    bad = [c for c in checks if c.status == BAD]
    attention = [c for c in checks if c.status == ATTENTION]
    if status == UNKNOWN:
        summary = "No readings yet."
    elif status == GOOD:
        summary = "All measured values are in the healthy range."
    elif len(low) >= 2:
        summary = f"Poor fertility: {' and '.join(low)} are low."
    else:
        worst = bad or attention
        summary = "; ".join(f"{c.name.split(' (')[0]} {c.level.lower()}" for c in worst) + "."
        summary = summary[0].upper() + summary[1:]
    return Assessment(OVERALL[status], status, summary, checks)


def out_of_range(reading: dict) -> list[str]:
    """Values no working probe can report: a loose wire, a dry or broken probe."""
    bad = [f"{FIELDS[k][0]} {v:g}" for k, v in reading.items()
           if k in FIELDS and v is not None and not FIELDS[k][2] <= v <= FIELDS[k][3]]
    if reading.get("moisture") == 0 and reading.get("ec") == 0:  # no soil around the probe can be this dry
        bad.append("moisture 0 and EC 0: probe seems to be out of the soil")
    return bad
