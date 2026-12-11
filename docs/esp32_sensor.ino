// PRISM sensor example for ESP32. Sends one pH reading every 60 seconds.
// Replace the Wi-Fi details and the readPH() function with your real sensor code.
#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* URL = "https://prism-backend-ntwj.onrender.com/api/sensors/ingest";
const char* SENSOR_KEY = "";  // only if you set SENSOR_KEY on Render

float readPH() {
  int raw = analogRead(34);              // sensor on pin 34
  return 7.0 + (raw - 2048) / 1000.0;    // replace with your calibration
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);
}

void loop() {
  HTTPClient http;
  http.begin(URL);
  http.addHeader("Content-Type", "application/json");
  if (strlen(SENSOR_KEY) > 0) http.addHeader("X-Sensor-Key", SENSOR_KEY);
  String body = String("{\"sensor_id\":\"ESP32-01\",\"place\":\"Sector 4\",\"parameter\":\"pH\",\"value\":") + String(readPH(), 2) + "}";
  int code = http.POST(body);
  Serial.println(code);
  http.end();
  delay(60000);
}
