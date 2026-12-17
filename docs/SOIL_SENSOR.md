# Live soil monitoring: the simulator and the real probe

## In one line

The app monitors soil health live from a soil probe. We have no probe yet, so a
**simulator** plays the probe. A real probe sends the same message to the same
address, so replacing the simulator changes nothing in the software.

## What is real and what is simulated

| Part | Today |
|---|---|
| The probe in the soil | **Simulated** (`backend/app/sensors/virtual_field.py`) |
| The message it sends (fields and units) | Real format of a 7-in-1 RS485 soil probe |
| Receiving, checking and storing readings | Real (`backend/app/sensors/ingest.py`) |
| Healthy / Needs attention / Unhealthy rules | Real, from Soil Health Card ranges (`backend/app/agronomy/soil_health.py`) |
| Alerts when the soil changes | Real, in the app's notifications |
| Live screen in the app | Real; it shows a "Simulated probe" label |
| Program for a real probe | Written (`hardware/esp32_soil_probe/`), not yet tried on hardware |

The app always says "Simulated probe" while the simulator is in use. We never
present simulated readings as real ones.

## How a reading travels

```
Today:     simulator  ──┐
                        ├──>  ingest()  ──>  checks  ──>  database  ──>  app screen + alerts
Later:     real probe ──┘     (one function for both)
           (ESP32 + RS485 probe, over the internet:
            POST /api/sensors/readings with its device key)
```

Both send the same seven values:

| Field | Unit | Example |
|---|---|---|
| moisture | % water | 31.5 |
| temperature | °C | 26.1 |
| ph | pH | 7.1 |
| ec (salt) | µS/cm | 460 |
| nitrogen | mg/kg | 158 |
| phosphorus | mg/kg | 14 |
| potassium | mg/kg | 150 |

## Why replacing the simulator loses nothing

- **One door.** Simulated and real readings both go through `ingest()`. Every
  later step (range checks, health rules, history, alerts, the screen) is shared.
- **A test proves it.** `test_real_probe_replaces_the_simulator_with_nothing_lost`
  in `backend/tests/test_sensors.py` sends one reading through the simulator's
  path and the same numbers as a real probe over the internet. The app shows the
  same values and the same health result for both.
- **The switch is automatic.** The first message from a real probe switches that
  farm to the probe, and the simulator stops. The "Simulated probe" label
  changes to "Real probe".
- **Faults are handled the same way.** A probe pulled out of the soil, a loose
  wire or an impossible value (pH 14) is shown as a probe problem, not as sick
  soil.

## What a real probe does change: accuracy

The software loses nothing, but the readings are only as good as the probe.
No sensor is 100% accurate, and we should say so if asked.

- **Moisture and temperature** are measured directly. A good probe is close
  once it is set for the soil type.
- **pH and salt (EC)** are measured in the soil. They are useful for trends;
  a lab is more exact.
- **N, P and K are the weak point.** Low-cost probes do not measure them
  chemically; they estimate them from the soil's electrical properties. Their
  numbers can be far from a lab test.

That is why the system has **calibration**: enter one lab soil test (Soil Health
Card) and the probe's N, P and K are scaled to match it
(`POST /api/sensors/calibrate`). Repeat it each season. The probe then shows
**changes** day by day, and the lab test keeps the **level** honest.

**If the examiner asks:** "The simulator stands in for the probe only. A real
probe plugs into the same address and every later step is the same, which our
test proves. Real probes are not perfect, especially for N, P and K, so we
calibrate them against a lab soil test."

## Health rules (same for simulated and real readings)

| Value | Healthy | Needs attention | Unhealthy |
|---|---|---|---|
| Nitrogen (kg/ha) | 280 or more | below 280 | two or more of N, P, K low |
| Phosphorus (kg/ha) | 10 or more | below 10 | two or more of N, P, K low |
| Potassium (kg/ha) | 108 or more | below 108 | two or more of N, P, K low |
| pH | 6.5 to 7.5 | 5.5 to 6.5, 7.5 to 8.5 | below 5.5, above 8.5 |
| Salt (EC, µS/cm) | below 1000 | 1000 to 2000 | above 2000 |
| Moisture (%, loam) | 20 to 38 | 12 to 20, 38 to 45 | below 12, above 45 |

- **Moisture limits shift with the soil:** 5 points higher for black or clay
  soil, 5 lower for sandy soil.
- **N, P and K units:** probes report mg/kg. The card uses kg/ha for the top
  15 cm, so we multiply by 2.24.
- **Alerts:** the app alerts only when three readings in a row agree, so one
  odd reading does not trigger an alert.

### How the limits were chosen

- **From the Soil Health Card (official):** N, P, K, pH and salt (EC). These
  are the low / medium / high ratings printed on India's Soil Health Card.
- **General agronomy guides (our choice):** moisture and temperature. Below
  about 12% water a loam is near the point where plants wilt; above about 45%
  its pores are full of water. A real farm would set these per field.
- **Our own rule:** one low nutrient is "Needs attention" (fix it with
  fertilizer); two or more low nutrients is "Unhealthy" (poor soil).
- **Honest limit:** the card's numbers come from lab methods. A probe's N, P
  and K are estimates, so we calibrate the probe against one lab test.

In the app, tap **Why?** on any value to see its healthy range and source.

### Why a button turns the soil "Unhealthy"

Nothing jumps. Each button moves the pretend field towards a new condition over
about a minute. The label changes when a value crosses a limit, as a
thermometer reading becomes "fever" at 38°C. Each button's target was picked
to land clearly in its zone:

| Button | Target | Limit it crosses | Result |
|---|---|---|---|
| Dry spell | moisture 9% | below 12% (17% black, 7% sandy) | Unhealthy (sandy soil: Needs attention, as sand holds less water) |
| Heavy rain | moisture 56% | above 45% (50% for black soil) | Unhealthy |
| Acidic soil | pH 5.2 | below 5.5 | Unhealthy |
| Salty soil | EC 2600 µS/cm | above 2000 | Unhealthy |
| Worn-out soil | N 202, P 8, K 90 kg/ha | all three below their limits | Unhealthy |
| Nitrogen used up | N 213 kg/ha | below 280 | Needs attention |

Real soil crosses these limits over days or weeks; the simulator compresses
that into a minute.

## Demo on the phone

1. Open **Soil** → **Live soil probe**. Readings arrive every 5 seconds.
2. Press **Nitrogen used up**. Within about a minute, nitrogen falls below
   280 kg/ha and the status turns to **Needs attention**, with the reason.
3. Press **Add fertilizer**. It goes back to **Healthy**.
4. Try **Dry spell**, **Heavy rain**, **Acidic soil**, **Salty soil** and
   **Worn-out soil**. Each changes the soil, the status and the advice.
5. Press **Probe pulled out**. The app shows a probe problem, not sick soil.

A real probe sends every 15 minutes. The simulator sends every 5 seconds while
the screen is open, only so changes can be seen during a demo.

## Show a "real device" taking over (no hardware needed)

In the app, open **Connect a real probe** to see the address and key. Any
device that sends this message is accepted, so a computer can play the
hardware:

```
curl -X POST <address> -H "Content-Type: application/json" -H "X-Device-Key: <key>" -d "{\"moisture\": 31.5, \"temperature\": 26.1, \"ph\": 7.1, \"ec\": 460, \"nitrogen\": 158, \"phosphorus\": 14, \"potassium\": 150}"
```

The label changes to **Real probe** and the simulator stops. Press any
simulator button to switch back.

## Buying and connecting a real probe

See `hardware/esp32_soil_probe/esp32_soil_probe.ino`. Parts: an ESP32 board,
a 7-in-1 RS485 soil probe, an RS485 module and a 12 V supply (roughly Rs 3,000
to 6,000). Put the address and key into the program and flash it. Check the
probe's manual for its baud rate and register order first.
