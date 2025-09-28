function actuation(settings, lastReadings) {

    const { currentSchedule, scheduleTemps, overrideTemp, doOverride } = settings;

    const actions = {};             // Actions for each room
    const allowedDisparity = 3;     // Allowed temperature disparity between ESP32 sensor and HVAC sensor

    // Get normal temp for this schedule
    let globalTemp = scheduleTemps[currentSchedule];    
    if (doOverride) globalTemp = overrideTemp;    // Override it if requested

    // Set each room
    for (const room in lastReadings) {
        if (!settings[room]) continue;

        const { temp, hvacTemp, occupied } = lastReadings[room];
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