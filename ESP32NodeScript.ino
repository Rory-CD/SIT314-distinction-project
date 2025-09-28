// WIFI
#include <WiFi.h>
const char* ssid = "**********";
const char* password = "**************";
unsigned long lastWiFiCheckTime = 0;
WiFiClient espClient;

// MQTT PUBLISHING
#include <PubSubClient.h>
PubSubClient client(espClient);
long lastMsg = 0;
char msg[50];
int value = 0;
const char* mqtt_server = "192.168.0.116";

// MOTION
const int MOTION_PIN = 13; // GPIO19 pin connected to OUTPUT pin of sensor
int motionPinStateCurrent   = LOW;  // current state of pin
int motionPinStatePrevious  = LOW;  // previous state of pin

// TEMP
#include <DHT.h>
#define DHT_SENSOR_PIN 33 // ESP32 pin GPIO33 connected to DHT22 sensor
#define DHT_SENSOR_TYPE DHT22
DHT dht_sensor(DHT_SENSOR_PIN, DHT_SENSOR_TYPE);
unsigned long lastDHTReadTime = 0;
unsigned long DHTReadInterval = 5000;

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  Serial.print("\nConnecting to WiFi Network ..");

  while(WiFi.status() != WL_CONNECTED){
    Serial.print(".");
    delay(1000);
  }

  Serial.println("\nConnected to the WiFi network");
  Serial.print("Local ESP32 IP: ");
  Serial.println(WiFi.localIP());
}

void checkWiFi() {
  // If WiFi is down, try reconnecting every 30 seconds
  if ((WiFi.status() != WL_CONNECTED) && (millis() - lastWiFiCheckTime >= 30000)) {
    Serial.println("Reconnecting to WiFi...");
    WiFi.disconnect();
    WiFi.reconnect();
    lastWiFiCheckTime = millis();
  }
}

void callbackMQTT(char* topic, byte* payload, unsigned int length) {
  Serial.print("Message arrived [");
  Serial.print(topic);
  Serial.print("] ");
  char message[length + 1];
  strncpy(message, (char*)payload, length); // Copy raw bytes to char pointer
  message[length] = '\0';                   // Null terminator for C string handling
  Serial.println(message);

  // Act only if topic matches exactly
  if ((strcmp(topic, "building_01/room_01/esp_32/config/DHT_read_interval") == 0) ||
      (strcmp(topic, "building_01/all/esp_32/config/DHT_read_interval") == 0)) {
    unsigned long newInterval = atol(message);
    if (newInterval >= 1000 && newInterval <= 3600000) {  // Sanity check: 1 sec to 1 hour
      DHTReadInterval = newInterval;
      Serial.print("New temp read interval set to: ");
      Serial.println(DHTReadInterval);
    } else {
      Serial.println("Invalid interval received, ignoring.");
    }
  }
}

void reconnectMQTT() {
  // Loop until we're reconnected
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection...");
    // Attempt to connect
    if (client.connect("ESP32-001")) {
      Serial.println("connected");
      // Once connected, resubscribe
      client.subscribe("building_01/room_01/esp_32/config/#");
      client.subscribe("building_01/all/esp_32/config/#");
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.println(" try again in 5 seconds");
      // Wait 5 seconds before retrying
      delay(5000);
    }
  }
}

void publishDHT() {
  // Take reads
  float temp = dht_sensor.readTemperature();
  float humi  = dht_sensor.readHumidity();

  // Publish temp and humidity
  char readingAsString[8];
  dtostrf(temp, 1, 2, readingAsString); // Converts double to char array (min size 1, 2 decimal places)
  client.publish("building_01/room_01/esp_32/temp", readingAsString);
  Serial.println(readingAsString);
  dtostrf(humi, 1, 2, readingAsString);
  client.publish("building_01/room_01/esp_32/humidity", readingAsString);
}

void checkMotion() {
  motionPinStatePrevious = motionPinStateCurrent;   // Store old state
  motionPinStateCurrent = digitalRead(MOTION_PIN);  // Read new state

  // Pin change LOW -> HIGH
  if (motionPinStatePrevious == LOW && motionPinStateCurrent == HIGH) {
    digitalWrite(LED_BUILTIN, HIGH);    // Set to high (on)
    client.publish("building_01/room_01/esp_32/motion", "1");
  }
  // Pin change HIGH -> LOW
  else
  if (motionPinStatePrevious == HIGH && motionPinStateCurrent == LOW) {
    digitalWrite(LED_BUILTIN, LOW);     // Set to low (off)
    client.publish("building_01/room_01/esp_32/motion", "0");
  }
}

void setup() {
  // Hardware
  Serial.begin(9600);           // Initialize serial
  pinMode(MOTION_PIN, INPUT);   // Set pin to input mode to read value from OUTPUT pin of motion sensor
  pinMode(LED_BUILTIN, OUTPUT); // Initialise the pin as an output
  dht_sensor.begin();           // initialize the DHT sensor

  // Network
  connectWiFi();
  client.setServer(mqtt_server, 1883);
  client.setCallback(callbackMQTT);
  client.subscribe("building_01/room_01/esp_32/config/#");
  client.subscribe("building_01/all/esp_32/config/#");

  // Allow time for setup
  delay(1500);
}

void loop() {
  
  checkWiFi();

  // MOTION
  checkMotion();

  // TEMP
  if (millis() - lastDHTReadTime >= DHTReadInterval) {  // If it's been more than the interval since the last reading
    lastDHTReadTime = millis();                         // Reset the timer
    publishDHT();                                       // Publish readings
  }

  // MQTT
  if (!client.connected()) {
    reconnectMQTT();
  }
  client.loop();
}
