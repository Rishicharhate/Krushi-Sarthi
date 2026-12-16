"""Checks the token and sets the bot's menu and description. Run once:
    .venv\\Scripts\\python -m app.bot.setup
"""
import asyncio

from app.bot.telegram import TelegramError, _call
from app.core.config import get_settings

COMMANDS = {
    "": [("start", "Set up my farm"), ("settings", "Crop, place, language"), ("stop", "Stop warnings"), ("delete", "Delete my data")],
    "mr": [("start", "माझे शेत जोडा"), ("settings", "पीक, ठिकाण, भाषा"), ("stop", "इशारे बंद करा"), ("delete", "माझी माहिती पुसा")],
    "hi": [("start", "मेरा खेत जोड़ें"), ("settings", "फसल, जगह, भाषा"), ("stop", "चेतावनी बंद करें"), ("delete", "मेरी जानकारी मिटाएँ")],
}
ABOUT = "KrushiSarthi: an AI helper for your farm. Weather, watering, leaf checks, market prices and danger warnings in Marathi, Hindi and English."


async def main() -> None:
    if not get_settings().telegram_bot_token:
        print("No token yet. Paste it after TELEGRAM_BOT_TOKEN= in backend/.env and save the file.")
        return
    try:
        me = await _call("getMe")
        for code, rows in COMMANDS.items():
            await _call("setMyCommands", language_code=code, commands=[{"command": c, "description": d} for c, d in rows])
        await _call("setMyDescription", description=ABOUT)
        await _call("setMyShortDescription", short_description="AI helper for your farm")
        await _call("deleteWebhook")  # a webhook would block our way of reading messages
    except TelegramError as exc:
        print("The token is wrong. Copy it again from @BotFather." if exc.code in (401, 404) else f"Telegram problem: {exc}")
        return
    print(f"Ready. Start the server, then open https://t.me/{me['username']}")


if __name__ == "__main__":
    asyncio.run(main())
