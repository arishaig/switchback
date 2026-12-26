.pragma library
.import "forestdata.js" as Data

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// One byte of the base64 grid (Qt.atob cannot be trusted with binary data).
function byteAt(index) {
    const start = Math.floor(index / 3) * 4;
    let group = 0;
    for (let i = 0; i < 4; i++)
        group = group * 64 + Math.max(0, ALPHABET.indexOf(Data.data.charAt(start + i)));
    return (group >> (16 - 8 * (index % 3))) & 255;
}

// Share of the local forest that keeps its leaves, 0..1.
function evergreenShare(latitude, longitude) {
    const row = Math.floor((Data.north - latitude) / Data.cell);
    const column = Math.floor((longitude - Data.west) / Data.cell);
    if (row >= 0 && row < Data.rows && column >= 0 && column < Data.columns) {
        const value = byteAt(row * Data.columns + column);
        if (value !== 255)
            return value / 250;
    }
    // Outside the map, a rough rule: conifers take over toward the poles.
    return Math.max(0.2, Math.min(0.95, (Math.abs(latitude) - 40) / 20));
}

const ramp = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// How eastern-North-American the autumn is: 1 where maples and oaks bring reds,
// near 0 where it is mostly aspen, cottonwood and larch gold (the West, and as a
// rougher guess everywhere else).
function redness(longitude) {
    if (longitude > -170 && longitude < -30)
        return 0.05 + 0.95 * ramp(-105, -88, longitude);
    return 0.15;
}

// What deciduous trees are wearing: how much leaf, its colour, and how far into
// autumn. Goes by date and latitude only, so real timing will differ by weeks.
function season(ms, latitude) {
    let day = (ms - Date.UTC(new Date(ms).getUTCFullYear(), 0, 1)) / 86400000;
    if (latitude < 0)
        day = (day + 182) % 365;
    const north = Math.max(-10, Math.min(20, Math.abs(latitude) - 40));
    const spring = 108 + 3 * north;     // leaves start to open
    const fall = 278 - 2 * north;       // colour starts to turn
    const summer = [0.22, 0.42, 0.18];
    if (Math.abs(latitude) < 23)
        return { leaf: 1, colour: summer, autumn: 0, day: day, spring: -365, fall: 730 };

    const leaf = ramp(spring, spring + 35, day) * (1 - ramp(fall + 24, fall + 48, day));
    const colour = mix([0.48, 0.66, 0.24], summer, ramp(spring + 25, spring + 65, day));
    return { leaf: leaf, colour: colour, autumn: ramp(fall - 5, fall + 20, day),
             day: day, spring: spring, fall: fall };
}

// Colour of the hillsides: the undergrowth and canopy seen from far off.
function ground(when, evergreen, redness) {
    const dormant = [0.34, 0.26, 0.18];
    const fresh = [0.36, 0.50, 0.19];
    const summer = [0.19, 0.36, 0.15];
    const autumn = mix([0.56, 0.43, 0.14], [0.52, 0.25, 0.12], redness);
    const conifer = [0.09, 0.23, 0.16];

    let colour = mix(dormant, fresh, ramp(when.spring - 10, when.spring + 30, when.day));
    colour = mix(colour, summer, ramp(when.spring + 30, when.spring + 75, when.day));
    colour = mix(colour, autumn, ramp(when.fall - 10, when.fall + 18, when.day));
    colour = mix(colour, dormant, ramp(when.fall + 30, when.fall + 55, when.day));
    // conifers hold their green all year, and their share of the slope with it
    return mix(colour, conifer, evergreen * 0.85);
}
