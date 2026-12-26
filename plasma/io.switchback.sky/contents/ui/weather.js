.pragma library

// Current conditions from Open-Meteo (https://open-meteo.com, CC BY 4.0).
// Only a position rounded to 0.1 degree (about 10 km) is sent.
function url(latitude, longitude) {
    return "https://api.open-meteo.com/v1/forecast?latitude=" + latitude.toFixed(1)
        + "&longitude=" + longitude.toFixed(1)
        + "&current=weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,"
        + "precipitation,visibility,wind_speed_10m,wind_direction_10m,temperature_2m";
}

// Turns a reply's "current" block into the numbers the shader draws.
function conditions(c) {
    const code = c.weather_code;
    const snowing = (code >= 71 && code <= 77) || code === 85 || code === 86;
    const drizzle = code >= 51 && code <= 57;
    const raining = drizzle || (code >= 61 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
    const perHour = c.precipitation * 3600 / (c.interval || 900);
    const amount = Math.min(1, Math.sqrt(perHour / 8));
    const intensity = Math.max(amount, drizzle ? 0.15 : 0.3);
    const fog = code === 45 || code === 48 ? 1
        : Math.max(0, Math.min(1, (8000 - c.visibility) / 7000)) * 0.8;
    return {
        low: c.cloud_cover_low / 100,
        mid: c.cloud_cover_mid / 100,
        high: c.cloud_cover_high / 100,
        rain: raining ? intensity : 0,
        snow: snowing ? intensity : 0,
        fog: fog,
        // Rightward speed on screen, facing the equator; wind direction is where it comes from.
        wind: c.wind_speed_10m * Math.sin(c.wind_direction_10m * Math.PI / 180),
        windSpeed: c.wind_speed_10m,
        temperature: c.temperature_2m
    };
}

// Used when the weather is off or unknown: a few passing clouds.
function fair() {
    return { low: 0.35, mid: 0.2, high: 0.15, rain: 0, snow: 0, fog: 0, wind: -10, windSpeed: 10, temperature: 10 };
}
