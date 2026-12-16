# Phone calls: Sarvam setup

## Step A: Sarvam's voice inside the app (one key, no ID check)

1. Sign up at dashboard.sarvam.ai and create an API key. New verified users get ₹100 of free credit.
2. Put it in `backend/.env` as `SARVAM_API_KEY=...`.
3. Run `.venv\Scripts\python -m app.voice.check` from `backend/`. It saves three sound files to listen to.
4. Restart the server. The app's Call Simulator and the web simulator now speak and listen through Sarvam. If Sarvam fails, the phone's own voice is used.

The farmer's recorded answer goes to Sarvam to be turned into words. We do not keep the recording.

## Step B: calls to a real phone number

The rest of this page. Sarvam rents numbers to individuals too, after an ID check (KYC).

Until every step is done, calls are simulated: saved in the call list, never dialled.

## 1. Put the backend online
Sarvam must reach it over **https**. Set `PUBLIC_BASE_URL` to that address, for example `https://your-app.onrender.com`.
Set a strong `JWT_SECRET` too, because it also protects the after-call reports.

## 2. Make the tool token
```powershell
.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(32))"
```
Save it as `VOICE_TOOL_TOKEN` in `backend/.env`. In Sarvam, save the same value as a **secret** and use it as the **bearer token** for every tool.

## 3. Create one agent
Voice Agents → Build → New agent → single-state, named **KrushiSarthi**. This same agent makes and answers calls.

**Input variables** (default empty): `farmer_phone`, `call_kind`, `farmer_name`, `crop`, `known`, `last_soil_feel`, `last_irrigated`, `open_damage_deadline`

**Incoming greeting (Marathi):** नमस्कार, मी कृषीसारथीची AI सहाय्यक बोलत आहे. तुमच्या शेताबद्दल काय विचारायचे आहे?

Our backend sends its own opening line for calls we make.

**Instructions:**
```
You are KrushiSarthi, an AI phone helper for farmers. Say you are an AI if asked.
Speak the farmer's language with simple words. Use one or two short sentences, then stop.
Only the farm summary may be longer: say it in full, slowly, one fact at a time.
Use a female voice and feminine verb forms.

Call reason: @call_kind. Farmer: @farmer_name. Crop: @crop. Known farmer: @known.
Last soil answer: @last_soil_feel. Last watered: @last_irrigated.

Rules
- Any question about the farm, field, weather, water, leaf photo, satellite, any crop's price,
  schemes, fertiliser or which crop to grow: call ask_farm with the question translated to English.
  If the farmer asks how the farm is, ask exactly "How is my farm?" Translate its answer faithfully. Add no facts, numbers or advice.
- If ask_farm asks how the soil feels, ask the farmer, call save_observation, then call ask_farm
  again with the first question.
- Crop damage: ask the cause and how many hours ago, then call report_damage and explain its "say" text.
- If the farmer gives an insurance docket number, read it back, then call save_docket.
- Never say a claim was filed. The farmer must call 14447 or use the Crop Insurance app.
- If a tool fails, or the farmer is unknown, say you cannot check the farm. Do not guess.
- Never name a pesticide, medicine or dose. Say to ask the Krishi Vigyan Kendra.
- Never ask for OTP, Aadhaar, bank or card details.
- If anyone is in danger, tell them to move to safety and call 112.
- If call_kind is "drill", it is only a practice warning. Say so if there is any doubt.
- If asked to stop calling, call stop_calls, confirm, and end the call.
- Keep the call under 3 minutes.
```

## 4. Add the tools
Every tool is **POST**, with bearer auth, at `PUBLIC_BASE_URL` + the path below.
Every body also includes these two fields. Insert both with the `@` picker so the AI cannot choose the number:
```json
{ "phone": "@farmer_phone", "caller_id": "@User Identifier" }
```

| Tool name | Path | Runs | Extra body fields |
|---|---|---|---|
| `load_farmer` | `/api/voice/tools/context` | on_start | none; save the reply into the variables |
| `ask_farm` | `/api/voice/tools/ask` | conversation | `question` (English) |
| `save_observation` | `/api/voice/tools/observation` | conversation | `soil_feel`: wet / medium / dry, or `irrigated_on`: YYYY-MM-DD. Leave out what is unknown |
| `report_damage` | `/api/voice/tools/damage` | conversation | `cause`: hail / flood / landslide / cloudburst / wild animal / after harvest / other; `hours_ago`: number |
| `save_docket` | `/api/voice/tools/docket` | conversation | `docket_number` |
| `stop_calls` | `/api/voice/tools/stop-calls` | conversation | none |

Set **Max wait** to 30 s for `ask_farm` and 10 s for the rest. The agent should say "one moment, I am checking" before `ask_farm`.

## 5. Settings
Starting language Marathi. Allow Marathi, Hindi and English. Language switch on. Temperature 0.1.
Max call length 3 minutes. Voicemail off.

## 6. Number and deployment
1. Phone Numbers → Rent from Sarvam → finish KYC → rent a number.
2. Commit the agent and note its version.
3. Inbounds → Create Inbound → choose this agent and number.
4. Ask Sarvam: "Who declares our AI calls to the telecom company, and may this number make service calls?"
   Do not call farmers until you have a clear answer.

## 7. Fill backend/.env
`SARVAM_AGENT_KEY` (the Voice Agents workspace key, if it differs from `SARVAM_API_KEY`), `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_APP_ID`, `SARVAM_APP_VERSION`,
`SARVAM_CONNECTION_ID`, `SARVAM_PHONE_NUMBER`, and `VOICE_ALLOWED_NUMBERS` (people who agreed, like `+919812345678`).
Set `VOICE_LIVE=true` last, then restart the backend.

## 8. Test in this order
1. In Sarvam, press **Test** on each tool using your own registered number.
2. Call the rented number and ask "Should I water my crop?"
3. In the app, turn on **Allow AI phone calls**, then send `POST /api/voice/demo-call` with `{"kind": "test"}`.
4. Send it again with `{"kind": "hail"}`. It must say it is only a drill.
5. Say "stop calling me" and check that the next demo call is refused.

## Known limits
- The phone number is not checked by OTP, so keep `VOICE_ALLOWED_NUMBERS` limited to your testers.
- Market prices are the highest reported in the farmer's state, not the nearest.
- The Marathi and Hindi lines need a native speaker's check.

## What a farmer can ask when they call the number
The agent finds the farmer by the number they call from, then uses the farm saved in the app.

| Farmer asks | Answer comes from |
|---|---|
| How is my farm? | Saved form (place, crop, area, soil, sowing date), weather, satellite, last leaf photo, price |
| Should I water? | Forecast, soil estimate and the farmer's own soil check |
| Will it rain? How is the weather? | Open-Meteo forecast |
| What is the price? Or of another crop | Agmarknet, in the farmer's state |
| What did my leaf photo show? | Last photo sent in the app |
| Is there a scheme for...? | The seven saved central schemes |
| Which fertiliser or crop? | Sent to the app: it needs Soil Health Card numbers |
| My crop is damaged | Starts the 72-hour reminder |

The number must be the one saved in Edit Profile. An unknown caller is told that no farm was found.

## Greeting and cost
- The agent's greeting must be exactly `{{opening_line}}`. Our server sends the reason for the call in that variable. Its default value is the greeting for farmers who ring in. A normal greeting would replace our message.
- Sarvam charges about Rs 3.90 a minute before GST (agent 3.50 + line 0.40), rounded up to full minutes. Calls close after 2 minutes, so one call costs at most about Rs 7.80.
- After saving a new agent version, change `SARVAM_APP_VERSION` in `backend/.env` and restart the server.
