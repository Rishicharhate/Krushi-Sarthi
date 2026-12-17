// KrushiSarthi soil probe: ESP32 + RS485 7-in-1 soil probe -> KrushiSarthi server.
//
// This is the real-hardware replacement for the soil simulator. It sends the
// same JSON fields, in the same units, to the same address the app is already
// reading from (POST /api/sensors/readings). The server cannot tell which one
// is talking except by the device key, so nothing after this changes.
//
// NOT YET TESTED ON HARDWARE: written from the probe's usual Modbus layout.
// Check your probe's manual for the baud rate and register order before use.
//
// Parts (about Rs 3,000 to 6,000 in total):
//   - ESP32 dev board
//   - 7-in-1 RS485 soil probe (moisture, temperature, EC, pH, N, P, K), 12 V
//   - MAX485 (or auto-direction RS485) module
//   - 12 V supply for the probe, 5 V for the ESP32
//
// Wiring:
//   probe A+ -> MAX485 A, probe B- -> MAX485 B, probe power -> 12 V, probe GND -> GND
//   MAX485 RO -> ESP32 GPIO16 (RX2), DI -> GPIO17 (TX2), DE and RE together -> GPIO4
//
// Settings: copy secrets.example.h to secrets.h and fill in the four values.
// Get SERVER_URL and DEVICE_KEY from the app (Soil -> Live soil probe ->
// Connect a real probe). secrets.h is ignored by Git, so your Wi-Fi password
// and device key never reach GitHub.

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

#include "secrets.h"  // WIFI_NAME, WIFI_PASSWORD, SERVER_URL, DEVICE_KEY (not in Git)


const unsigned long EVERY_MS = 15UL * 60UL * 1000UL;  // one reading every 15 minutes
const int RS485_DIR = 4;
const long PROBE_BAUD = 4800;  // many probes ship at 4800; some at 9600
const uint8_t PROBE_ADDRESS = 0x01;

// Usual register order of these probes, each one 16-bit word:
// 0 moisture x0.1 %, 1 temperature x0.1 °C (signed), 2 EC uS/cm, 3 pH x0.1, 4 N, 5 P, 6 K mg/kg
const uint16_t FIRST_REGISTER = 0x0000;
const uint16_t REGISTER_COUNT = 7;

uint16_t crc16(const uint8_t* data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (int b = 0; b < 8; b++) crc = (crc & 1) ? (crc >> 1) ^ 0xA001 : crc >> 1;
  }
  return crc;
}

// Modbus RTU "read holding registers". Returns true and fills out[] on success.
bool readProbe(uint16_t out[REGISTER_COUNT]) {
  uint8_t ask[8] = {PROBE_ADDRESS, 0x03, FIRST_REGISTER >> 8, FIRST_REGISTER & 0xFF, 0x00, REGISTER_COUNT};
  uint16_t c = crc16(ask, 6);
  ask[6] = c & 0xFF;
  ask[7] = c >> 8;

  while (Serial2.available()) Serial2.read();  // drop anything left over
  digitalWrite(RS485_DIR, HIGH);
  Serial2.write(ask, sizeof(ask));
  Serial2.flush();
  digitalWrite(RS485_DIR, LOW);

  const size_t expected = 5 + 2 * REGISTER_COUNT;  // address, function, byte count, data, crc(2)
  uint8_t reply[expected];
  size_t got = 0;
  unsigned long start = millis();
  while (got < expected && millis() - start < 1000) {
    if (Serial2.available()) reply[got++] = Serial2.read();
  }
  if (got != expected || reply[0] != PROBE_ADDRESS || reply[1] != 0x03) return false;
  uint16_t crc = reply[expected - 2] | (reply[expected - 1] << 8);
  if (crc != crc16(reply, expected - 2)) return false;
  for (int i = 0; i < REGISTER_COUNT; i++) out[i] = (reply[3 + 2 * i] << 8) | reply[4 + 2 * i];
  return true;
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(500);
}

void sendReading() {
  uint16_t r[REGISTER_COUNT];
  if (!readProbe(r)) {
    Serial.println("probe did not answer: check wiring, power and baud rate");
    return;
  }
  // Same fields and units as the simulator (backend/app/sensors/virtual_field.py).
  char body[200];
  snprintf(body, sizeof(body),
           "{\"moisture\":%.1f,\"temperature\":%.1f,\"ec\":%u,\"ph\":%.1f,"
           "\"nitrogen\":%u,\"phosphorus\":%u,\"potassium\":%u}",
           r[0] / 10.0, (int16_t)r[1] / 10.0, r[2], r[3] / 10.0, r[4], r[5], r[6]);

  connectWifi();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("no wifi; will try again next time");
    return;
  }
  // An https address (like ngrok's) needs a secure client. setInsecure() skips
  // checking the server's certificate: fine for a project, not for a product.
  WiFiClientSecure secure;
  WiFiClient plain;
  bool https = strncmp(SERVER_URL, "https://", 8) == 0;
  if (https) secure.setInsecure();
  HTTPClient http;
  http.begin(https ? static_cast<WiFiClient&>(secure) : plain, SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  int code = http.POST(body);
  Serial.printf("sent %s -> %d %s\n", body, code, http.getString().c_str());
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(RS485_DIR, OUTPUT);
  digitalWrite(RS485_DIR, LOW);
  Serial2.begin(PROBE_BAUD, SERIAL_8N1, 16, 17);
  connectWifi();
}

void loop() {
  sendReading();
  delay(EVERY_MS);
}
