"""Which market is near the farm, and is a farther one worth the trip?

Agmarknet gives no coordinates. app/data/market_places.json holds them for
market towns and, when a town could not be matched safely, for the district's
main town. Distances are therefore estimates: straight line x 1.3 for roads.
Place data: GeoNames, through Open-Meteo's place search."""
import json
import re
from functools import lru_cache
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

_FILE = Path(__file__).resolve().parents[1] / "data" / "market_places.json"
ROAD = 1.3
WORTH_KM = 150  # farther than this, a higher price is not suggested


@lru_cache
def _places() -> dict:
    return json.loads(_FILE.read_text(encoding="utf-8"))


def short_name(market: str) -> str:
    """"APMC Kalmeshwar " -> "Kalmeshwar"."""
    name = re.sub(r"\((?:F&V|Grain|Veg\w*)\)", "", market, flags=re.I).strip()
    return re.sub(r"^APMC\s+|\s+APMC$", "", name).strip()


def road_km(lat1: float, lon1: float, lat2: float, lon2: float) -> int:
    a = sin(radians(lat2 - lat1) / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ** 2
    return round(12742 * asin(sqrt(a)) * ROAD)


def with_distance(rows: list[dict], lat: float, lon: float) -> list[dict]:
    """One row per market (its best usual price), nearest first. Markets we
    cannot place come last, without a distance."""
    best: dict[tuple, dict] = {}
    for r in rows:
        if not r.get("modal_price") or not r.get("market"):
            continue
        key = (r.get("state"), r.get("district"), r["market"].strip())
        if key not in best or r["modal_price"] > best[key]["modal_price"]:
            best[key] = r
    out = []
    for (state, district, market), r in best.items():
        spot = _places()["markets"].get(f"{state}|{district}|{market}")
        exact = spot is not None
        spot = spot or _places()["districts"].get(f"{state}|{district}")
        out.append({**r, "distance_km": road_km(lat, lon, *spot) if spot else None, "distance_exact": exact})
    return sorted(out, key=lambda r: (r["distance_km"] is None, r["distance_km"] or 0))


def choose(rows: list[dict]) -> tuple[dict | None, dict | None]:
    """(nearest market, a better-paying one within reach). The second is None
    when nothing within WORTH_KM pays more."""
    placed = [r for r in rows if r["distance_km"] is not None]
    if not placed:
        return None, None
    near = placed[0]
    reach = [r for r in placed if r["distance_km"] <= WORTH_KM and r["modal_price"] > near["modal_price"]]
    return near, max(reach, key=lambda r: r["modal_price"], default=None)
