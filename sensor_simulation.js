const mqtt = require('mqtt');
const client = mqtt.connect("mqtt://broker.hivemq.com:1883");

let nodeCount = 0;
const step = 10;
const updateInterval = 1;    // Every minute
const readingsInterval = 15; // Every 15 seconds

// Increase sensor count every X minutes
setInterval(() => {
  if (nodeCount < 100) nodeCount += step;
  console.log(`Node count is now: ${nodeCount}`);
}, updateInterval * 60 * 1000);

client.on('connect', () =>
{
  console.log('mqtt connected');

  setInterval(() => {
    // For each sensor
    for (let i = 0; i < nodeCount; i++) {
      // Get the room number
      const roomNum = String(i).padStart(2, "0");

      // Publish temp
      let topic = `building_01/room_${roomNum}/esp_32/temp`;
      let temp = Math.floor(Math.random() * (40 - 10) + 10);  // Between 10 and 40 degrees
      client.publish(topic, String(temp));

      // Publish humidity
      topic = `building_01/room_${roomNum}/esp_32/humidity`;
      let hum = Math.floor(Math.random() * (80 - 20) + 20);   // Between 20% and 80%
      client.publish(topic, String(hum));

      // Publish motion
      topic = `building_01/room_${roomNum}/esp_32/motion`;
      let motion = Math.floor(Math.random() * 2);             // Either 0 or 1
      client.publish(topic, String(motion));
    }
  }, readingsInterval * 1000);
});