"""How sure we can be about rain, from several independent forecast models.
One model's millimetres sound certain even when the others disagree."""
from statistics import median

WET_MM = 1.0  # less than this does not matter to a farmer


def day_outlook(amounts: list[float | None]) -> dict:
    """level: "none" (no model sees rain), "possible" (they disagree) or
    "likely" (at least three in four agree). A single model is never enough
    for "likely"."""
    known = [a for a in amounts if a is not None]
    wet = sum(a >= WET_MM for a in known)
    if wet == 0:
        level = "none"
    elif len(known) >= 3 and wet / len(known) >= 0.75:
        level = "likely"
    else:
        level = "possible"
    return {"level": level, "mm": round(median(known), 1) if known else 0.0, "wet": wet, "models": len(known)}


def overall(days: list[dict]) -> str:
    levels = {d["level"] for d in days}
    return next((x for x in ("likely", "possible") if x in levels), "none")
