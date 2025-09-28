// DynamoDB imports
import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";

// Return actuation commands
function actuation(settings, lastReadings) {

    const { currentSchedule, scheduleTemps, overrideTemp, doOverride } = settings;
    const readingData = lastReadings.readings;

    const actions = {};             // Actions for each room
    const allowedDisparity = 3;     // Allowed temperature disparity between ESP32 sensor and HVAC sensor

    // Get normal temp for this schedule
    let globalTemp = scheduleTemps[currentSchedule];    
    if (doOverride) globalTemp = overrideTemp;    // Override it if requested

    // Set each room
    for (const room in readingData) {
        if (!settings[room]) continue;

        const { temp, hvacTemp, occupied } = readingData[room];
        let roomMode = "off";
        let fanMode = "auto";
        let localTemp = globalTemp;

        // Set fan mode based on temp disparity
        const tempDisparity = Math.abs(temp - hvacTemp);
        if (tempDisparity > allowedDisparity) {
            fanMode = "high";
        }

        switch (currentSchedule) {
            // ------------
            // WARMUP
            // ------------
            case "warmup":
                roomMode = "auto";
                break;
            // ------------
            // WORKDAY
            // ------------
            case "workday":
                roomMode = "auto"
                if (!occupied)
                    localTemp = scheduleTemps["evening"];   // Lower temp in unoccupied rooms
                break;
            // ------------
            // EVENING
            // ------------
            case "evening":
                roomMode = "auto"
                if (!occupied)
                    localTemp = scheduleTemps["night"];     // Lower temp in unoccupied rooms
                break;
            // ------------
            // NIGHT
            // ------------
            case "night":
                if (occupied) roomMode = "auto";
                else roomMode = "off";
                break;
            // ------------
            // VACANT
            // ------------
            case "vacant":
                if (occupied) roomMode = "auto";
                else roomMode = "off";
                break;
        }

        // Account for user offset
        const offset = settings[room].tempOffset || 0;
        localTemp += offset;

        actions[room] = {
            mode: roomMode,
            fan: fanMode,
            targetTemp: localTemp,
            targetHum: settings.targetHumidity, // Set straight from global settings
            humidifier: "auto",                 // Always remain on auto
            dehumidifier: "auto"                // Always remain on auto
        }
    }
    return actions;
};

// Save lastest sensor readings to DynamoDB
async function saveReadings(readings) {
    const client = new DynamoDBClient({ region: "ap-southeast-2" });
    const params = {
        TableName: "sensor_readings",
        Item: marshall(readings)
    };

    try {
        await client.send(new PutItemCommand(params));
        console.log("DynamoDB update successful");
        return { statusCode: 200, body: "Update successful" };
    } catch (err) {
        console.error("DynamoDB update failed:", err);
        throw err;
    }
}

// Lambda handler
export const handler = async (event, context) => {

    try {
        const { settings, data } = event;
    
        // Validate input
        if (!settings || !data) {
            throw new Error("Missing settings or data");
        }
    
        await saveReadings(data);
        const result = actuation(settings, data);
        return result;
    } catch (err) {
        console.error("Lambda failed:", err);
        throw err;
    }
};