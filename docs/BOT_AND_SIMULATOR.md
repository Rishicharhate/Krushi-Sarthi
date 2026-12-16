# Simulators and Telegram bot

## Call Simulator in the mobile app

Home → **Call Simulator**. Tap a service and the phone rings. KrushiSarthi speaks about your farm, listens to your answer and replies.

- **Your farm today** (rain tomorrow, weather, watering, market price, satellite, leaf, insurance) uses real data. If no rain is forecast, it says so.
- **Practice** (heavy rain, hail, lightning, flood, damage check, claim reminder) is a pretend danger. The call says it is practice, and nothing is saved.

| | Now | After Sarvam is set up (`VOICE_SETUP.md`) |
|---|---|---|
| What rings | The app, full screen, with your ringtone | Your real phone number |
| Voice | The phone's own | Sarvam's agent |
| Words and data | Same | Same |

No app change is needed to switch. It happens when the server has `VOICE_LIVE=true`, every Sarvam value, and your number in `VOICE_ALLOWED_NUMBERS`.

Before you try it:
1. Start the server so the phone can reach it: `.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`
2. Build with your computer's Wi-Fi address: `flutter run --dart-define=API_BASE_URL=http://192.168.x.x:8000` (phone and computer on the same Wi-Fi)
3. In the app, turn **Demo Mode** off in Settings and add a farm with a location.
4. For Marathi speech, install the Marathi voice in Android Settings → Text-to-speech.


Both use the same conversation code (`backend/app/bot/engine.py`), so the simulator shows what real farmers will get.

## Simulator web page (chat, call and clock)

1. In `backend/.env`, set `SIMULATOR_ENABLED=true`.
2. Start the server from `backend/`:
   ```powershell
   .venv\Scripts\python -m uvicorn app.main:app --port 8000
   ```
3. Open <http://localhost:8000/simulator> in Chrome or Edge.

The first start downloads the leaf and search models (about 450 MB). Do this before demo day.

### A 3-minute demo

| Step | Do this | What it shows |
|---|---|---|
| 1 | **Make a ready farmer** | Farm near Shirpur, warnings allowed |
| 2 | Press **Should I water?**, then **Dry** | No soil sensor: the farmer's answer replaces it |
| 3 | Send a close photo of one leaf of the farm's crop (tomato, onion, soybean, groundnut, maize or wheat) | Disease and how sure it is |
| 4 | Warning **110 km away** | Nobody is disturbed |
| 5 | Warning **Over the farm**, then **Answer** | One message and one call |
| 6 | **Over the farm** again | No repeat within the same 12 hours |
| 7 | **Go to the next morning**, answer, say yes → hail → yesterday | The 72-hour claim clock starts |
| 8 | **Jump 24 hours** | Reminder to report the damage |

**Say this clearly:** the farmer and warnings are made up, and the voice is the browser's. Weather, prices, satellite data, leaf checks and all rules are real. No real phone is dialled.

The simulator has no login. Keep it off on a public server.

## Real Telegram bot

1. In Telegram, open **@BotFather** and send `/newbot`. Choose a name and a username ending in `bot`.
2. Put the token in `backend/.env` as `TELEGRAM_BOT_TOKEN=...`. Never share it or commit it.
3. Run `.venv\Scripts\python -m app.bot.setup` once. It checks the token and sets the bot's menu.
4. Restart the server, open your bot and press **Start**.

It needs no public web address. Run it in **one place only**: two servers with the same token block each other.

Commands: `/start`, `/settings`, `/stop` (no more warnings), `/delete` (remove all my data).

## Limits

- Marathi and Hindi sentences need a check by a native speaker.
- The chat cannot yet open a farm saved in the mobile app. It saves its own farm.
- Some long answers are translated by AI. If a translation changes a number, the English text is shown.
- In the simulator, only the word lists and buttons understand speech on a call; the Sarvam agent will understand more.

## Later: the real voice agent

Sarvam will use the tools in `VOICE_SETUP.md`. The call rules, warnings and claim reminders do not change.
