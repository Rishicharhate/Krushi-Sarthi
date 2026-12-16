"""Official disaster alerts (NDMA SACHET, CAP format). Free, no key.
The feed is national; each alert has a polygon, so we match the exact field."""
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html import unescape

import httpx

from app.core.config import get_settings

_BASE = "https://sachet.ndma.gov.in/cap_public_website"
_HEADERS = {"User-Agent": "KrushiSarthi/1.0"}
# First match wins, so the most dangerous event names the call.
_DANGER = [
    ("cyclone", r"cyclon"), ("hail", r"\bhail"), ("flood", r"flood|cloud ?burst|inundation"),
    ("lightning", r"lightning"), ("heavy rain", r"heavy (?:to [a-z ]*)?rain"),
    ("wind", r"squall|gusty|strong wind|gale"), ("heat", r"heat ?wave"), ("cold", r"cold ?wave|\bfrost"),
]


def danger_kind(text: str) -> str | None:
    t = text.lower()
    return next((k for k, pat in _DANGER if re.search(pat, t)), None)


def parse_feed(body: str) -> list[tuple[str, str]]:
    """[(identifier, headline)]. The server sends plain RSS or a styled HTML page."""
    found = re.findall(r'identifier=(\d+)"[^>]*>([^<]+)<', body)
    for item in re.findall(r"<item>(.*?)</item>", body, re.S):
        ident = re.search(r"identifier=(\d+)", item)
        title = re.search(r"<title>(.*?)</title>", item, re.S)
        if ident and title:
            found.append((ident[1], re.sub(r"<!\[CDATA\[|\]\]>", "", title[1]).strip()))
    return list({i: unescape(t) for i, t in found}.items())


def _xml(body: str) -> ET.Element:
    if "<!DOCTYPE" in body or "<!ENTITY" in body:
        raise ValueError("unexpected DTD in alert")
    return ET.fromstring(body)


def _find(root: ET.Element, name: str) -> str | None:
    el = next((e for e in root.iter() if e.tag.split("}")[-1] == name), None)
    return el.text.strip() if el is not None and el.text else None


def parse_alert(body: str) -> dict:
    root = _xml(body)
    expires = _find(root, "expires")
    alert = {k: _find(root, k) for k in ("status", "msgType", "event", "severity", "headline")}
    alert["expires"] = datetime.fromisoformat(expires) if expires else None
    return alert


def parse_polygons(body: str) -> list[list[tuple[float, float]]]:
    out = []
    for el in _xml(body).iter():
        if el.tag.split("}")[-1] == "polygon" and el.text:
            pts = [(float(a), float(b)) for a, b in (p.split(",") for p in el.text.split())]
            if len(pts) >= 3:
                out.append(pts)
    return out


def is_active(alert: dict, now: datetime | None = None) -> bool:
    now = now or datetime.now(timezone.utc)
    return (
        alert["status"] == "Actual"
        and alert["msgType"] in ("Alert", "Update")
        and alert["expires"] is not None
        and alert["expires"].tzinfo is not None
        and alert["expires"] > now
    )


def contains(polygon: list[tuple[float, float]], lat: float, lon: float) -> bool:
    inside = False
    for (la1, lo1), (la2, lo2) in zip(polygon, polygon[1:] + polygon[:1]):
        if (la1 > lat) != (la2 > lat) and lon < (lo2 - lo1) * (lat - la1) / (la2 - la1) + lo1:
            inside = not inside
    return inside


async def _get(client: httpx.AsyncClient, url: str) -> str:
    r = await client.get(url)
    r.raise_for_status()
    return r.text


async def fetch_dangers(skip: set[str]) -> list[dict]:
    """Dangerous alerts not in `skip`, with polygons for active ones. One bad
    alert never hides the rest, and is retried on the next poll."""
    out = []
    async with httpx.AsyncClient(timeout=25, headers=_HEADERS, follow_redirects=True) as c:
        for ident, headline in parse_feed(await _get(c, get_settings().sachet_feed_url)):
            kind = danger_kind(headline)
            if ident in skip or kind is None:
                continue
            try:
                alert = parse_alert(await _get(c, f"{_BASE}/FetchXMLFile?identifier={ident}"))
                polys = []
                if is_active(alert):
                    polys = parse_polygons(await _get(c, f"{_BASE}/FetchPolygonXMLFile?identifier={ident}"))
            except (httpx.HTTPError, ValueError, ET.ParseError):
                continue
            out.append({**alert, "id": ident, "kind": kind, "polygons": polys})
    return out
