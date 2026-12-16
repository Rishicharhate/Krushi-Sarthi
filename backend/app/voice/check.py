"""Checks the Sarvam key: speaks one sentence, then listens to it. Costs a few paise.
    .venv\\Scripts\\python -m app.voice.check
"""
import asyncio
import base64
import sys
from pathlib import Path

from app.voice import calls, sarvam

LINE = {"Marathi": "नमस्कार. उद्या पाऊस पडू शकतो. माती कोरडी आहे का?", "Hindi": "नमस्ते. कल बारिश हो सकती है. क्या मिट्टी सूखी है?",
        "English": "Hello. It may rain tomorrow. Is the soil dry?"}


async def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if not sarvam.ready():
        print("No key yet. Paste it after SARVAM_API_KEY= in backend/.env and save the file.")
        return
    for language, line in LINE.items():
        audio = await sarvam.speak(line, language)
        if audio is None:
            print(f"{language}: no voice. The reason from Sarvam is in the warning above.")
            return
        sound = base64.b64decode(audio)
        Path(f"sarvam_{language.lower()}.mp3").write_bytes(sound)
        print(f"{language}: voice saved to sarvam_{language.lower()}.mp3. Sarvam heard: {await sarvam.hear(sound, language, 'audio/mpeg')}")
    print("Voice and listening work. Real phone calls:", "ready" if calls.is_live() else "not set up yet, see docs/VOICE_SETUP.md")


if __name__ == "__main__":
    asyncio.run(main())
