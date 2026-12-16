# KrushiSarthi: Development Report

**Date:** 3 December 2026

This report explains the whole project from the beginning. Each part is marked:

- **[Earlier]** built before 3 December 2026
- **[New]** built on 3 December 2026
- **[Planned]** not built yet

---

## 1. The project in one minute

**KrushiSarthi is an AI farm helper.** The farmer saves a farm's location and crop. The system then collects weather, soil, satellite, market and disease information for that farm and gives simple advice.

Today we added the code for a phone helper. It is designed to **call the farmer first** when danger is near. The farmer will also be able to call and ask questions.

> **Watch → Call → Listen → Advise → Follow up**

| Part | Status |
|---|---|
| Mobile app and backend server | Built [Earlier] |
| Disease, crop and fertilizer models | Built [Earlier] |
| Satellite, weather, soil and market data | Built [Earlier] |
| AI advisor with specialist agents | Built [Earlier] |
| Government danger alerts and phone-call logic | Built [New]; calls are only **simulated** |
| Real phone calls through Sarvam | Waiting for Sarvam account details |
| Telegram bot and demo simulator | Built 15 December 2026, see `BOT_AND_SIMULATOR.md` |
| Public website | Two designs, in `website/` and `website-2/` |

## 2. The problem and our idea

Farm information exists, but it is spread over many places. A farmer may need one app for weather, another for prices and a person to identify a disease. Many apps also wait for the farmer to open them.

We do three things differently:

1. **Combine the data.** One answer can use weather, soil, satellite, disease and price data.
2. **Make it local.** Data is fetched for the farm's location. Prices are by state, and the soil map is coarser than one field.
3. **Reach out first.** A danger alert covering the farm can start a phone call.

The government's Bharat-VISTAAR and MahaVISTAAR services also offer AI help to farmers. Our focus is calling first about the farmer's own field and checking again later. We found no proof that these services do this, but we cannot be sure they do not.

## 3. How a farmer uses it

1. The farmer opens the app. There is no password; the device gets its own secure login token.
2. They add a farm: name, area, crop, soil type and location.
3. They see weather, soil, crop health and prices on the app.
4. They can photograph a leaf, ask the AI advisor, or search government schemes.
5. They can save a mobile number, choose Marathi, Hindi or English, and allow AI calls.
6. Once real calls are connected, they can get warnings and ask questions by phone.

**Example: a hail warning**

1. The government publishes a hail alert.
2. We check whether the farm is inside the alert area.
3. The system places a call with a warning in the chosen language.
4. The next day at 9 am, or as soon as the farmer can be called after that, it calls to ask about damage.
5. If there is damage, it records the cause and time and explains how to report it.
6. It sends reminders before the usual 72-hour insurance deadline. It **does not file the claim**.

## 4. How the parts fit together

```text
      Flutter app                      Farmer's phone
           |                                 |
           |                       Sarvam voice agent
           |                       (not connected yet)
           +----------------+----------------+
                            |
                     FastAPI backend
                            |
      +-----------+---------+---------+------------+
      |           |                   |            |
   AI agents   ML models        Timed checks    Database
      |
   Weather, soil, satellite, disease and market data
```

### Technologies

| Job | Technology | Why we use it |
|---|---|---|
| Mobile app | Flutter | One codebase for several devices |
| App data and pages | Riverpod, GoRouter, Dio | App state, page movement and server calls |
| Backend | Python, FastAPI | Connects the app, data and AI |
| Database | SQLite, SQLAlchemy | Saves users, farms, scans and calls |
| Login | JWT | Secure token for each device |
| Disease AI | PyTorch, Transformers, ViT | Recognises patterns in leaf photos |
| Crop and fertilizer AI | scikit-learn Random Forest | Works well on small tables |
| Agents | LangGraph | Runs specialists and joins their results |
| Language model | Groq, `openai/gpt-oss-120b` | Turns facts into a clear answer |
| Scheme search | all-MiniLM-L6-v2 | Searches by meaning |
| Satellite reading | rasterio | Reads a small part of a satellite image |
| Timed jobs | APScheduler | Runs checks without a user request |
| Phone calls | Sarvam Voice Agents | Speech and calling; not connected yet |
| Hosting | Render configuration | Ready for deployment; needs about 950 MB of memory |

## 5. Where the data comes from

| Information | Source | Important limit |
|---|---|---|
| Weather, rain, water loss | Open-Meteo | A forecast, not a certainty |
| Soil moisture, 3–27 cm deep | Open-Meteo model | Estimated; cannot see the farmer's watering |
| Soil pH and texture | SoilGrids | Estimated map with 250 m squares |
| Crop greenness | Sentinel-2 satellite | Clouds can block the view |
| Crop prices | Agmarknet through data.gov.in | Not every market reports every day |
| Danger alerts [New] | NDMA SACHET | We select alerts using keywords, so one may be missed |
| Soil feel, watering and damage [New] | Farmer | Depends on a correct answer |
| Leaf photo | Farmer's camera | Must be clear |
| Schemes | Seven hand-prepared entries based on Wikipedia | Details must be checked on official sites |

Saved copies avoid repeated downloads: weather for 3 hours, prices for 12 hours, satellite results for 5 days and soil maps for 30 days.

## 6. Disease detection model [Earlier]

### How it works

```text
Leaf photo → quality check → ViT model → confidence level → advice
```

1. **Quality check:** rejects photos that are too small, dark, bright or blurry.
2. **ViT model:** a Vision Transformer splits the image into small patches and learns how they relate.
3. **Prediction:** it compares the photo with 28 possible classes.
4. **Confidence level:** it decides how strongly to state the result.
5. **Answer:** it shows the disease, symptoms, advice and other possible diseases.

| Confidence | What the farmer sees |
|---|---|
| High | The diagnosis |
| Medium | "Likely", other possibilities and a warning to compare symptoms |
| Low | "Possibly", and a request to retake the photo or ask a KVK expert |

KVK means Krishi Vigyan Kendra, the local farm-science centre.

### Why we chose this model

Many models are trained on clean laboratory photos. They often fail on real photos with soil, shadows and other leaves. We tested eight models on **215 real field photos**.

| Model | Trained on | Correct on first guess |
|---|---|---:|
| **Chosen: asafe51 ViT** | Field photos | **73.0%** |
| aladinhabibi ViT | Field photos | 43.7% |
| kimcomehome ViT | Lab photos | 40.0% |
| linkanjarad MobileNetV2 | Lab photos | 32.6% |
| plantdoctor Swin-T, advertised 99.83% | Lab photos | 31.6% |
| AgUtkarsh007 EfficientNet | Field photos | 24.2% |
| Our first model, MobileNetV2 | Lab photos | 18.6% |
| A2H0H0R1 Swin-T | Lab photos | 3.7% |

The chosen model had the right answer in its top three guesses **94.4%** of the time.

### How we improved it

- We corrected its confidence scores so they better matched reality.
- We kept the main ViT fixed and retrained only its final layer on 2,342 PlantDoc photos.
- On **236 separate test photos**, first-guess accuracy rose from **72.5% to 78.0%**.
- The 73.0% and 72.5% scores differ because the test sets had 215 and 236 photos.

| Retrained result | Share of photos | Correct when given |
|---|---:|---:|
| High confidence | 70.4% | 87.7% |
| Medium confidence | 13.3% | 69.2% |
| Low confidence | 16.3% | 34.4% |

In testing mode, users can correct a result. Corrected photos are saved for later retraining. New training is accepted only if safety checks pass. A simulation found that extra feedback did **not** help already well-covered diseases: the score went from 78.0% to 77.1%.

### Field crops added on 16 December 2026

The app now knows **64 classes**. We added cotton, onion, soybean, rice, wheat, groundnut and more maize, using about 7,900 labelled photos from open collections. The bot tells the model which crop the farm grows, and the app asks for it.

We tested on **143 web photos** the model never saw. With the crop known:

| Crop | Right | Right when it said "sure" |
|---|---:|---:|
| Onion | 17 of 20 | 15 of 15 |
| Soybean | 32 of 37 | 28 of 30 |
| Maize | 11 of 13 | 10 of 11 |
| Groundnut | 20 of 24 | 10 of 11 |
| Wheat | 21 of 29 | 15 of 16 |
| Rice | 7 of 17 | it never says "sure" |
| Cotton | 0 of 3, too few to judge | it never says "sure" |
| **All** | **108 of 143 (76%)** | |

- Tomato, potato and the other old crops did not get worse: still 78.0%, or 83.9% with the crop known.
- On cotton photo collections it had not seen, it got 63% to 80%.
- On 197 farmers' photos of whole plants or fields, it got only about half right. **It needs one leaf, close up.**
- All numbers: `backend/notebooks/disease_field_crops.json`.

### Limits

- **First supported crops:** tomato, potato, corn, grape, bell pepper, soybean, squash, apple, peach, cherry, strawberry, raspberry and blueberry. Some have only a healthy-leaf class.
- **Weak:** rice and cotton. **Not supported:** chickpea and sugarcane. The bot says so and does not guess.
- Spider mite is weak because PlantDoc has only two training photos of it.
- The test used a public photo set, not photos from our own farmers.

## 7. Crop and fertilizer models [Earlier]

Both use **Random Forest**. Many decision trees each make a choice, and their results are combined.

| | Crop model | Fertilizer model |
|---|---|---|
| Inputs | Nitrogen (N), phosphorus (P), potassium (K), temperature, humidity, pH, rainfall | Nutrients, weather, moisture, soil type, crop |
| Output | One of 22 crops | One of 7 fertilizers |
| Training rows | 2,200 | 99 |
| Five-part test average | 99.4% ± 0.5 | 93.8% ± 6.9 |
| Separate test | 99.6% | 100% on only 20 rows |

**How to explain these scores:** they are scores on neat public datasets, not proof of the same accuracy on real farms. The fertilizer dataset is especially small. For reliable inputs, use a Soil Health Card or lab test for N, P and K.

## 8. Sentinel-2 satellite crop health [Earlier]

Sentinel-2 photographs land in several kinds of light. Healthy green leaves absorb red light and reflect near-infrared light (NIR).

> **NDVI = (NIR − Red) ÷ (NIR + Red)**

NDVI shows how green and dense the plants are.

| NDVI | App label |
|---|---|
| Below 0.2 | Poor |
| 0.2–0.39 | Moderate |
| 0.4–0.59 | Good |
| 0.6 or more | Healthy |

**How we calculate it**

1. Search public Sentinel-2 images for the farm location. No account is needed.
2. Read only a box of about **90 m × 90 m** around the saved farm point.
3. Use the image's cloud map to remove clouds, shadows and unusable pixels.
4. Reject the image if less than 40% of the box is clear.
5. Calculate NDVI and use the middle value.
6. Save the result and compare it with the previous clear image.

We check clouds over the field because the cloud figure for the full image can mislead. One image with 73% cloud was usable for a field, while one with 52% was not.

**Limits:** NDVI cannot name a disease. A young or recently harvested crop can also score low. The box may include a neighbour's field or miss part of a large farm.

## 9. How the six AI roles work [Earlier]

We can describe the advisor as **six roles: five specialists and one Advisor**.

| Role | What it checks | Uses a language model? |
|---|---|---|
| 1. Weather | Forecast and watering decision | No |
| 2. Soil | Moisture and pH | No |
| 3. Disease | Recent leaf scans | No; it reads saved model results |
| 4. NDVI | Satellite crop health | No |
| 5. Market | Recent crop prices | No |
| 6. Advisor | Combines the facts and writes the answer | Yes, in two steps |

```text
                    Farmer's question
                            |
     +----------+-----------+----------+----------+
     |          |           |          |          |
  Weather     Soil       Disease     NDVI      Market
     |          |           |          |          |
     +----------+-----------+----------+----------+
                            |
                    Advisor: synthesis
                            |
                     Advisor: writer
                            |
                  Safety check (rules)
                            |
                          Answer
```

**For a technical question:** the code has eight LangGraph steps: five specialists, synthesis, writer and safety check. Synthesis and writer together make the Advisor. The specialists are fixed programs, so they do not invent facts. Only two steps use the language model.

**Example: "How is my tomato crop?"**

1. The five specialists collect facts at the same time.
2. Synthesis connects them, such as wet weather and a recent blight scan.
3. Writer gives a short answer and one action.
4. The safety check adds an expert warning if it finds risky terms, such as dosage.
5. The app shows the answer with its sources.

The agents do not control machines or spray crops. The safety check uses keywords, so it can miss something.

## 10. Other earlier features

- **Morning check:** at 5:30 am it checks weather, soil and recent disease scans. It saves up to three in-app notifications, only when useful. It does not yet use NDVI or prices.
- **Scheme search:** a search such as "money if rain destroys my crop" can find crop insurance without using its name. It returns saved entries and does not let AI invent schemes.
- **Schemes covered:** PM-KISAN, PMFBY, KCC, Soil Health Card, e-NAM, PMKSY and RKVY.
- **Market prices:** current prices from reporting markets.
- **App pages:** dashboard, farms, soil, weather, crop map, disease history, recommendations, chat, market, schemes, notifications and profile.
- **Demo Mode:** shows sample data. Turn it off when presenting live data.

## 11. What we built on 3 December [New]

### A. Watering decision

It treats soil near the roots like a small water tank. Rain and watering fill it; crop use and heat empty it. The method follows the idea of FAO-56, an international irrigation guide.

The system trusts information in this order:

1. The farmer's recent answer: soil is wet, medium or dry
2. A recent watering date
3. The soil moisture estimate

The estimate alone **never says "water now"**. If dry soil is possible, the system asks the farmer to check 4 inches down. Its crop and soil constants still need checking against FAO-56 tables.

### B. Danger alerts

Every 5 minutes, the running server checks government alerts. It looks for cyclone, hail, flood, lightning, heavy rain, strong wind, heat and cold. It then checks whether the farm's location is inside the alert area.

### C. Phone-call rules

- Calls need the farmer's permission, and the farmer can stop them any time.
- Normal calls are allowed only from 8 am to 8 pm. Danger calls can be made outside those hours.
- There is a daily limit of three calls, and the same danger is not called twice.
- During testing, real calls can reach only numbers on an approved list.
- Practice calls clearly say they are drills.
- The message that reports a call's result has a security signature.

### D. Short phone answers

```text
Farmer speaks → Sarvam turns speech into text → our backend finds the answer
→ safety checks → Sarvam translates and speaks
```

- Watering answers use fixed sentences.
- Questions about pesticides or other risky actions are sent to a KVK expert.
- Other questions use one language-model call.
- Every number in those answers must match collected facts.
- If it has no reliable answer, it says so.

Phone calls use a **separate, shorter path** because the full chat process is too slow. They use the same data sources.

| Answer type | Time measured in our backend |
|---|---:|
| Watering with saved data, or pesticide | About 0 seconds |
| Other answer with saved data | About 1 second |
| New farm without saved data | 3–7 seconds |

These times do not include Sarvam's speech and phone delay.

### E. Damage follow-up

The system can save a damage report, calculate time left, send reminders and store the insurance claim number (docket). Saving the number stops reminders. The 72-hour rule must be checked with an official source.

### F. App changes

- Profile now saves to the server.
- Call language and permission were added.
- Incorrect claims about sensors and technology were removed.

### Main new files

| File or folder | Purpose |
|---|---|
| `backend/app/agronomy/irrigation.py` | Watering decision |
| `backend/app/connectors/sachet.py` | Government alerts |
| `backend/app/voice/` | Call rules, messages and answers |
| `backend/app/workers/voice_worker.py` | Timed alerts and follow-ups |
| `backend/app/api/voice.py` | Profile and voice connections |
| `backend/tests/test_voice.py` | Automatic tests |
| `docs/VOICE_SETUP.md` | Sarvam setup steps |

Four database tables were added: voice profile, call log, farmer observation and damage report.

## 12. How we replaced physical sensors

> **We replaced the sensor's job, not its accuracy.**

| Sensor job | What we use |
|---|---|
| Air temperature, humidity and rain | Weather model for the location |
| Soil moisture | Weather-based estimate plus farmer's hand check |
| Soil pH | Estimated soil map |
| N, P and K | Farmer's lab report or Soil Health Card values |
| Crop health | Satellite NDVI and leaf photo |

**Answer for a guide or examiner:**

> "Sensors cost money and need power, internet and repair on every farm. For the first version, we use public weather, soil and satellite data, and ask the farmer to check the soil. This is cheaper and easier to expand, but less accurate than a working sensor. We label values as estimates, and a sensor can be added later."

We tested satellite radar as another choice. Across 14 passes, it had only a 0.21 match with modelled moisture on a scale where 1 is perfect. We did **not** use it.

If sensors were in the approved proposal, tell the guide about this change. Before claiming accuracy, compare our estimates with hand or meter checks on at least 3–5 fields.

## 13. Testing

| Check | Result |
|---|---|
| New voice tests | 12 of 12 passed |
| Flutter code check | No issues |
| Flutter test | 1 of 1 passed |
| Disease model | 78.0% on 236 test photos, 83.9% with the crop known; 76% on 143 web photos |
| Live backend answers | Checked with real data |
| Real Sarvam phone call | **Not tested** |
| New profile page on a phone | **Not tested** |
| Advice accuracy with farmers | **Not tested** |

The automatic voice tests use simulated calls. They check permission, call limits, alert areas, damage deadlines, watering choices and number safety.

### Important problems we solved

| Problem | Fix |
|---|---|
| Disease model with high lab claims failed on field photos | Compared eight models and changed it |
| AI invented a watering amount | Used fixed watering answers and number checks |
| Cloud shadows could look like unhealthy crops | Removed cloud and shadow pixels |
| Nearby farms got the same NDVI | Reduced the box from 210 m to about 90 m |
| SoilGrids made phone answers slow | Removed it from the phone path |
| Market service stopped responding | Changed the request name and saved recent data |

## 14. Expected call cost

Estimated from the Sarvam prices we found; check them before buying.

| Item | Cost |
|---|---:|
| Voice agent | About ₹3.50 per minute |
| Phone line | About ₹0.40 per minute |
| One 2-minute call | About ₹8 |
| Phone number | About ₹59 for 30 days |
| 50 two-minute calls | About ₹390, plus the number |

Hosting is extra.

## 15. Current limits

1. No real phone call has been made.
2. Phone numbers are not checked with an OTP.
3. Soil values are estimates, and watering advice is not field-tested.
4. Disease detection misses several major Indian crops.
5. Phone prices show the highest price in the state, not the nearest market. Chat prices are not limited by state.
6. Disease history belongs to the user, not one particular farm.
7. Marathi and Hindi lines need a native speaker's check.
8. Rules for AI calls in India must be confirmed with Sarvam.
9. Scheme details came from Wikipedia and need official checking.
10. Phone push notifications are not built, and chat does not continue a conversation.
11. Today's code is not yet committed to Git.

## 16. Next steps

1. Create the Sarvam agent and add its account details privately.
2. Put the backend online.
3. Test calls with team members who agree.
4. Check the language, call rules and insurance deadline.
5. Check soil advice on 3–5 real farms.
6. Telegram bot: built 15 December 2026. Add the token from @BotFather to switch it on.
7. Build the **public website** [Planned].

## 17. Two-minute explanation

> "KrushiSarthi is an AI farm helper. A farmer adds their crop and location in our Flutter app. Our FastAPI backend collects weather, soil, market and Sentinel-2 satellite data.
>
> "For disease, the farmer takes a leaf photo. A Vision Transformer checks it against 64 classes. When told the crop, it got 84% right on 236 field photos and 76% on 143 web photos. If unsure, it says so. We also use Random Forest models to suggest crops and fertilizers.
>
> "Our AI advisor has six roles. Weather, soil, disease, NDVI and market specialists collect facts. The Advisor combines them and writes the answer. A separate rule-based check warns about risky advice.
>
> "Our newest work is a phone helper. It checks government danger alerts for the farm, prepares a call, and follows up on crop damage. Farmers will also be able to call with questions. Calls are simulated today because Sarvam is not connected.
>
> "We do not use physical sensors now. We use estimates and ask the farmer to check the soil. This costs less but is not as accurate as a sensor. Our main idea is simple: watch, call, listen, advise and follow up."

## 18. Short answers to likely questions

**Is this only a chatbot?**
No. It also collects live data, checks photos, reads satellites and starts its own alerts.

**Did you train every model?**
No. We trained the crop and fertilizer models. We used a ready-made ViT and retrained its last layer. The language and scheme-search models are ready-made.

**Why not use one AI for everything?**
Fixed programs are better for facts and calculations. The language model mainly explains them.

**Can the AI be wrong?**
Yes. We use sources, confidence levels, number checks and expert warnings, but these do not remove all mistakes.

**Why use both satellite and leaf photos?**
The satellite shows that a field may have a problem. A close photo can help find the cause.

**Is the system finished?**
The main app and backend are built. Real calls and farm testing remain.
