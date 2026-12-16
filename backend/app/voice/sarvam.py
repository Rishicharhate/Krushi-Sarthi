"""Sarvam's voice (text to speech) and ears (speech to text), used by calls
shown inside the app and the web simulator. Needs only SARVAM_API_KEY. Without
it, or when Sarvam fails, callers fall back to the phone's own voice.

Real phone calls do not pass here: Sarvam's agent platform runs those."""
import json
import logging
from collections import OrderedDict

import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)
_URL = "https://api.sarvam.ai"
MAX_AUDIO = 3 * 1024 * 1024  # about 30 seconds, Sarvam's limit, in any format we send
# Female voices: our sentences use feminine verb forms.
VOICES = {"Marathi": ("mr-IN", "ishita_mr_conversational"), "Hindi": ("hi-IN", "kavya_hi_conversational"), "English": ("en-IN", "ishita_en_customer")}
# Words the listener should expect, so farm terms are not misheard.
_TERMS = {
    "Marathi": ["गारपीट", "कोरडी", "ओली", "मध्यम", "पाणी द्यावे का", "बाजारभाव", "पीक नुकसान", "डॉकेट नंबर", "कांदा", "टोमॅटो", "सोयाबीन"],
    "Hindi": ["ओलावृष्टि", "सूखी", "गीली", "मध्यम", "मंडी भाव", "फसल नुकसान", "डॉकेट नंबर", "प्याज", "टमाटर", "सोयाबीन"],
    "English": ["mandi", "docket number", "hail", "Krishi Vigyan Kendra"],
}
_said: OrderedDict[tuple[str, str], str] = OrderedDict()  # repeats cost nothing


def ready() -> bool:
    return bool(get_settings().sarvam_api_key)


async def _post(path: str, **kw) -> dict | None:
    try:
        async with httpx.AsyncClient(timeout=20) as c:
            r = await c.post(_URL + path, headers={"api-subscription-key": get_settings().sarvam_api_key}, **kw)
        if r.status_code == 200:
            return r.json()
        log.warning("Sarvam %s answered %s: %s", path, r.status_code, r.text[:200])
    except (httpx.HTTPError, ValueError) as exc:
        log.warning("Sarvam %s failed: %s", path, type(exc).__name__)
    return None


async def speak(text: str, language: str) -> str | None:
    """MP3 as base64, or None."""
    if not ready() or not text.strip():
        return None
    key = (language, text)
    if key in _said:
        _said.move_to_end(key)
        return _said[key]
    code, speaker = VOICES[language]
    data = await _post("/text-to-speech", json={
        "text": text[:2500], "language_code": code, "speaker": speaker, "model": "bulbul:v4-flash",
        "output_audio_codec": "mp3", "speech_sample_rate": 24000, "pace": 0.95, "enable_preprocessing": True,
    })
    audio = (data or {}).get("audios") or [None]
    if not audio[0]:
        return None
    _said[key] = audio[0]
    if len(_said) > 60:
        _said.popitem(last=False)
    return audio[0]


async def hear(audio: bytes, language: str, mime: str) -> str | None:
    """What was said, "" for silence, None when Sarvam is unreachable."""
    if not ready():
        return None

    ext = {"audio/mp4": "m4a", "audio/webm": "webm", "audio/ogg": "ogg", "audio/mpeg": "mp3"}.get(mime, "wav")
    data = await _post(
        "/speech-to-text", files={"file": (f"answer.{ext}", audio, mime)},
        data={"model": "saaras:v4", "mode": "transcribe", "language_code": VOICES[language][0],
              "keyterms": json.dumps(_TERMS[language], ensure_ascii=False)},
    )
    return None if data is None else (data.get("transcript") or "").strip()


async def voiced(reply: dict, language: str) -> dict:
    """Adds Sarvam's recording to a call reply. `sarvam` tells the screen
    whether to record the farmer for us or use the phone's own listener."""
    return {**reply, "audio": await speak(reply["text"], language), "sarvam": ready()}


async def read_audio(request) -> tuple[bytes, str]:
    """The recording in a request body, refusing oversized ones early."""
    from fastapi import HTTPException
    raw = bytearray()
    async for part in request.stream():
        raw += part
        if len(raw) > MAX_AUDIO:
            raise HTTPException(413, "Recording too long.")
    mime = request.headers.get("content-type", "").split(";")[0].strip().replace("audio/x-m4a", "audio/mp4")
    if not mime.startswith("audio/") or not raw:
        raise HTTPException(422, "Send an audio recording.")
    return bytes(raw), mime


