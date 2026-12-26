.pragma library

// Sun, moon and eclipse geometry. Sun: NOAA / Meeus ch. 25. Moon: the largest
// terms of the lunar theory in Meeus, "Astronomical Algorithms", ch. 47.
const RAD = Math.PI / 180;
const EARTH = 6378.14;          // km
const AU = 149597870.7;         // km
const SUN_RADIUS = 696000;      // km
const MOON_RADIUS = 1737.4;     // km
const DELTA_T = 70;             // seconds, terrestrial time minus UTC

const sin = d => Math.sin(d * RAD);
const cos = d => Math.cos(d * RAD);
const clamp = x => Math.max(-1, Math.min(1, x));
const wrap = d => ((d % 360) + 540) % 360 - 180;

// Multipliers of D, M, M', F, then longitude (1e-6 deg) and distance (m) amplitudes.
const LONGITUDE = [
    [0,0,1,0,6288774,-20905355], [2,0,-1,0,1274027,-3699111], [2,0,0,0,658314,-2955968],
    [0,0,2,0,213618,-569925], [0,1,0,0,-185116,48888], [0,0,0,2,-114332,-3149],
    [2,0,-2,0,58793,246158], [2,-1,-1,0,57066,-152138], [2,0,1,0,53322,-170733],
    [2,-1,0,0,45758,-204586], [0,1,-1,0,-40923,-129620], [1,0,0,0,-34720,108743],
    [0,1,1,0,-30383,104755], [2,0,0,-2,15327,10321], [0,0,1,2,-12528,0],
    [0,0,1,-2,10980,79661], [4,0,-1,0,10675,-34782], [0,0,3,0,10034,-23210],
    [4,0,-2,0,8548,-21636], [2,1,-1,0,-7888,24208], [2,1,0,0,-6766,30824],
    [1,0,-1,0,-5163,-8379], [1,1,0,0,4987,-16675], [2,-1,1,0,4036,-12831],
    [2,0,2,0,3994,-10445], [4,0,0,0,3861,-11650], [2,0,-3,0,3665,14403]
];
// Multipliers of D, M, M', F, then latitude amplitude (1e-6 deg).
const LATITUDE = [
    [0,0,0,1,5128122], [0,0,1,1,280602], [0,0,1,-1,277693], [2,0,0,-1,173237],
    [2,0,-1,1,55413], [2,0,-1,-1,46271], [2,0,0,1,32573], [0,0,2,1,17198],
    [2,0,1,-1,9266], [0,0,2,-1,8822], [2,-1,0,-1,8216], [2,0,-2,-1,4324],
    [2,0,1,1,4200], [2,1,0,-1,-3359], [2,-1,-1,1,2463], [2,-1,0,1,2211],
    [2,-1,-1,-1,2065], [0,1,-1,-1,-1870], [4,0,-1,-1,1828], [0,1,0,1,-1794]
];

// Ecliptic longitude and latitude in degrees.
function sunEcliptic(T) {
    const L0 = 280.46646 + T * (36000.76983 + T * 0.0003032);
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T))
            + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
    return {
        lon: L0 + C - 0.00569,
        lat: 0,
        distance: AU * 1.000001018 * (1 - e * e) / (1 + e * cos(M + C))
    };
}

function moonEcliptic(T) {
    const Lp = 218.3164477 + T * (481267.88123421 - 0.0015786 * T);
    const D = 297.8501921 + T * (445267.1114034 - 0.0018819 * T);
    const M = 357.5291092 + T * (35999.0502909 - 0.0001536 * T);
    const Mp = 134.9633964 + T * (477198.8675055 + 0.0087414 * T);
    const F = 93.272095 + T * (483202.0175233 - 0.0036539 * T);
    const E = 1 - T * (0.002516 + 0.0000074 * T);
    const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;

    let l = 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
    let r = 0;
    for (const t of LONGITUDE) {
        const arg = t[0] * D + t[1] * M + t[2] * Mp + t[3] * F;
        const k = Math.pow(E, Math.abs(t[1]));
        l += k * t[4] * sin(arg);
        r += k * t[5] * cos(arg);
    }
    let b = -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F)
            + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
    for (const t of LATITUDE)
        b += Math.pow(E, Math.abs(t[1])) * t[4] * sin(t[0] * D + t[1] * M + t[2] * Mp + t[3] * F);

    return { lon: Lp + l / 1e6, lat: b / 1e6, distance: 385000.56 + r / 1000 };
}

// Ecliptic to equatorial cartesian coordinates, km.
function equatorial(body, eps, nutation) {
    const lon = body.lon + nutation, d = body.distance;
    const x = cos(body.lat) * cos(lon), y = cos(body.lat) * sin(lon), z = sin(body.lat);
    return [d * x, d * (y * cos(eps) - z * sin(eps)), d * (y * sin(eps) + z * cos(eps))];
}

const length = v => Math.hypot(v[0], v[1], v[2]);

// Where a vector appears in the sky of an observer at local sidereal time lst.
function horizontal(v, lst, latitude) {
    const dec = Math.asin(v[2] / length(v)) / RAD;
    const H = wrap(lst - Math.atan2(v[1], v[0]) / RAD);
    const alt = Math.asin(clamp(sin(latitude) * sin(dec) + cos(latitude) * cos(dec) * cos(H))) / RAD;
    const az = Math.atan2(sin(H), cos(H) * sin(latitude) - Math.tan(dec * RAD) * cos(latitude)) / RAD + 180;
    const setH = Math.acos(clamp((sin(-0.833) - sin(latitude) * sin(dec)) / (cos(latitude) * cos(dec)))) / RAD;
    return { alt: alt, az: (az + 360) % 360, hourAngle: H, setAngle: setH };
}

// Offset in degrees from a to b as seen on the sky: x toward increasing azimuth, y up.
function offset(a, b) {
    const dAz = b.az - a.az;
    const x = cos(b.alt) * sin(dAz);
    const y = cos(a.alt) * sin(b.alt) - sin(a.alt) * cos(b.alt) * cos(dAz);
    const z = sin(a.alt) * sin(b.alt) + cos(a.alt) * cos(b.alt) * cos(dAz);
    const sep = Math.atan2(Math.hypot(x, y), z) / RAD;
    const n = Math.hypot(x, y) || 1;
    return { x: sep * x / n, y: sep * y / n, sep: sep };
}

// Fraction of a disc of radius rs covered by a disc of radius rm at distance d.
function covered(rs, rm, d) {
    if (d >= rs + rm)
        return 0;
    if (d <= Math.abs(rs - rm))
        return Math.min(1, (rm * rm) / (rs * rs));
    const a = Math.acos(clamp((d * d + rs * rs - rm * rm) / (2 * d * rs)));
    const b = Math.acos(clamp((d * d + rm * rm - rs * rs) / (2 * d * rm)));
    return (rs * rs * (a - Math.sin(2 * a) / 2) + rm * rm * (b - Math.sin(2 * b) / 2)) / (Math.PI * rs * rs);
}

function sky(ms, latitude, longitude) {
    const jd = ms / 86400000 + 2440587.5;
    const T = (jd + DELTA_T / 86400 - 2451545.0) / 36525;
    const omega = 125.04452 - 1934.136261 * T;
    const nutation = -0.00478 * sin(omega);
    const eps = 23.439291 - 0.0130042 * T + 0.00256 * cos(omega);
    const sunGeo = equatorial(sunEcliptic(T), eps, nutation);
    const moonGeo = equatorial(moonEcliptic(T), eps, nutation);

    const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0);
    const lst = gmst + nutation * cos(eps) + longitude;

    // The observer's offset from the earth's centre moves the moon by up to a degree.
    const u = Math.atan(0.99664719 * Math.tan(latitude * RAD));
    const rc = EARTH * Math.cos(u), rz = EARTH * 0.99664719 * Math.sin(u);
    const here = [rc * cos(lst), rc * sin(lst), rz];
    const sunTopo = sunGeo.map((c, i) => c - here[i]);
    const moonTopo = moonGeo.map((c, i) => c - here[i]);

    const sun = horizontal(sunTopo, lst, latitude);
    const moon = horizontal(moonTopo, lst, latitude);
    sun.radius = Math.asin(SUN_RADIUS / length(sunTopo)) / RAD;
    moon.radius = Math.asin(MOON_RADIUS / length(moonTopo)) / RAD;

    // Phase: the illuminated fraction, and which way the bright side faces.
    const toSun = offset(moon, sun);
    const moonFromSun = offset(sun, moon);
    const between = sunTopo.reduce((s, c, i) => s + c * moonTopo[i], 0) / (length(sunTopo) * length(moonTopo));
    const elongation = Math.acos(clamp(between));
    const phaseAngle = Math.atan2(length(sunTopo) * Math.sin(elongation),
                                  length(moonTopo) - length(sunTopo) * Math.cos(elongation));

    // Lunar eclipse: the earth's shadow at the moon's distance, in moon radii.
    const shadowGeo = horizontal(sunGeo.map(c => -c), lst, latitude);
    const toShadow = offset(horizontal(moonGeo, lst, latitude), shadowGeo);
    const moonSemi = Math.asin(MOON_RADIUS / length(moonGeo)) / RAD;
    const moonPar = Math.asin(EARTH / length(moonGeo)) / RAD;
    const sunSemi = Math.asin(SUN_RADIUS / length(sunGeo)) / RAD;
    const sunPar = Math.asin(EARTH / length(sunGeo)) / RAD;
    const umbra = 1.02 * (0.99834 * moonPar - sunSemi + sunPar) / moonSemi;
    const penumbra = 1.02 * (0.99834 * moonPar + sunSemi + sunPar) / moonSemi;

    return {
        sun: sun,
        moon: moon,
        separation: moonFromSun.sep,
        // Moon relative to the sun, in sun radii (only meaningful when close).
        eclipseX: moonFromSun.x / sun.radius,
        eclipseY: moonFromSun.y / sun.radius,
        sizeRatio: moon.radius / sun.radius,
        obscuration: covered(sun.radius, moon.radius, moonFromSun.sep),
        illuminated: (1 + Math.cos(phaseAngle)) / 2,
        phaseAngle: phaseAngle,
        limbX: toSun.x / (Math.hypot(toSun.x, toSun.y) || 1),
        limbY: toSun.y / (Math.hypot(toSun.x, toSun.y) || 1),
        shadowX: toShadow.x / moonSemi,
        shadowY: toShadow.y / moonSemi,
        umbra: umbra,
        penumbra: penumbra
    };
}
