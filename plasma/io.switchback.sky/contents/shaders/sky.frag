#version 440

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec2 resolution;
    float time;         // 0..3600, everything below repeats at 3600
    float elevation;    // sun, degrees, lowered during a solar eclipse
    float hourAngle;    // degrees, negative before solar noon
    vec2 sunPosition;   // screen x, altitude in degrees
    vec2 moonPosition;
    vec2 eclipseOffset; // moon from sun, in sun radii, y up
    float sizeRatio;    // moon / sun apparent size
    float obscuration;  // fraction of the sun covered
    vec2 limb;          // unit vector from moon toward its bright side, y up
    float phaseAngle;   // radians, 0 at full moon
    float separation;   // sun to moon, degrees
    vec2 shadowCenter;  // earth's shadow from the moon, in moon radii, y up
    float umbra;
    float penumbra;
    float cloudShift;   // 0..24
    vec3 clouds;        // low, mid and high cover, 0..1
    float rain;
    float snow;
    float fog;
    float wind;         // km/h, rightward
    float windSpeed;    // km/h, any direction
    float frozen;       // 0 open water, 1 iced over
    float evergreen;    // share of trees that are conifers
    float leaf;         // how much leaf the others have, 0..1
    vec3 leafColor;
    float autumn;       // 0..1
    float redness;      // 0 western golds, 1 eastern reds
    vec3 groundColor;   // hillsides in this place and season
    vec3 sunDirection;  // x right, y up, z toward the viewer
    vec3 moonDirection;
    float roost;        // 0 none, 1 birds settled in the trees
    float seed;
    float style;
    float logoScale;    // 0 hides the logo
    vec4 nightColor;
    vec4 morningColor;
    vec4 afternoonColor;
    vec4 nightLogoColor;
    vec4 morningLogoColor;
    vec4 afternoonLogoColor;
};
layout(binding = 1) uniform sampler2D logoTexture;

const float TAU = 6.28318530718;
const float LOOP = 3600.0;

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

// Value noise whose x axis repeats every `period` cells.
float noise(vec2 p, float period) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float x0 = mod(i.x, period), x1 = mod(i.x + 1.0, period);
    return mix(mix(hash(vec2(x0, i.y)), hash(vec2(x1, i.y)), f.x),
               mix(hash(vec2(x0, i.y + 1.0)), hash(vec2(x1, i.y + 1.0)), f.x), f.y);
}

float fbm(vec2 p, float period) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * noise(p, period);
        p = p * 2.0 + vec2(0.0, 17.3);
        period *= 2.0;
        a *= 0.5;
    }
    return v / 0.9375;
}

// A point circling `turns` times per loop, for motion that never jumps.
vec2 orbit(float turns, float radius) {
    float a = TAU * turns * time / LOOP;
    return radius * vec2(cos(a), sin(a));
}

// 0 in the morning, 1 in the evening, with no jump at solar noon or midnight.
float eveningness() {
    return smoothstep(-0.42, 0.42, sin(radians(hourAngle)));
}

const float SKYLINE = 0.74;

float screenY(float altitude) {
    return SKYLINE - 0.02 - sign(altitude) * pow(min(abs(altitude) / 75.0, 1.0), 0.7) * 0.6;
}

// The moon as seen at p, in moon radii with y up, painted over col.
// bare is the sky without stars, night is 1 once it is dark.
vec3 paintMoon(vec3 col, vec3 bare, vec2 p, float edge, float night) {
    float r = length(p);
    float disc = smoothstep(1.0 + edge, 1.0 - edge, r);
    if (disc <= 0.0)
        return col;
    vec3 normal = vec3(p, sqrt(max(1.0 - r * r, 0.0)));
    vec3 light = vec3(limb * sin(phaseAngle), cos(phaseAngle));
    float lit = smoothstep(-0.04, 0.10, dot(normal, light));
    float maria = noise(p * 2.3 + 11.0, 4096.0) * 0.7 + noise(p * 5.0, 4096.0) * 0.3;
    vec3 surface = vec3(0.93, 0.92, 0.85) * 
                   // dark patches fade out toward the rim, so the outline reads as round
                   mix(0.72 + 0.38 * smoothstep(0.25, 0.75, maria), 1.04, smoothstep(0.55, 0.95, r));

    // Lunar eclipse: dimmed in the penumbra, copper in the umbra
    float d = length(p - shadowCenter);
    surface *= 1.0 - 0.5 * smoothstep(penumbra, umbra, d);
    float inUmbra = smoothstep(umbra + 0.12, umbra - 0.12, d);
    surface = mix(surface, vec3(0.55, 0.19, 0.08) * (0.45 + 0.55 * d / umbra) * (0.6 + 0.5 * maria), inUmbra);

    col = mix(col, bare + 0.018, disc * night * (1.0 - lit));    // earthshine
    return mix(col, surface, disc * lit * mix(0.7, 1.0, night));
}

// Solid cloud that hides sun, moon and blue sky.
float overcast() {
    return smoothstep(0.55, 1.0, max(clouds.x, clouds.y * 0.9));
}

// A bird hunched on a perch. p is relative to its feet, in tree heights.
float perched(vec2 p, float facing, float fine) {
    p.x *= facing;
    float body = (length((p - vec2(0.0, 0.045)) / vec2(0.075, 0.052)) - 1.0) * 0.052;
    float head = length(p - vec2(0.055, 0.095)) - 0.032;
    float tail = max(abs(p.y - 0.030 + 0.35 * (p.x + 0.09)) - 0.016, abs(p.x + 0.09) - 0.045);
    return smoothstep(fine, -fine, min(min(body, head), tail));
}

// Birds roosting in this tree, if any: only some trees near enough to see them.
// spread narrows the perches to match a narrow crown.
float roosting(vec2 p, float h, bool conifer, int i, float spread, float fine) {
    if (roost <= 0.0 || i < 2 || fract(h * 47.0) > 0.22)
        return 0.0;
    float side = fract(h * 29.0) < 0.5 ? -1.0 : 1.0;
    // out on the limbs of a bare tree, or on the boughs of a conifer
    vec2 first = conifer ? vec2(side * 0.11, 0.50) : vec2(side * 0.19 * spread, 0.555);
    vec2 second = conifer ? vec2(-side * 0.16, 0.26) : vec2(-side * 0.128 * spread, 0.745);
    float cover = perched(p - first, -side, fine);
    if (fract(h * 67.0) < 0.6)
        cover = max(cover, perched(p - second, side, fine));
    return cover * roost;
}

// Distance from p to the segment a-b.
float segment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

const float LAKE_X = 0.64;          // centre, as a fraction of the width
const float LAKE_Y = 0.947;
const vec2 LAKE_SIZE = vec2(0.14, 0.034);   // half width and height
const float SHORE = 0.903;          // the far bank

// Where in the lake a body at this altitude shows. A true mirror image would
// fall off the screen, so the sky is squeezed into the water: low bodies sit by
// the far bank and high ones toward the near bank.
float reflectedY(float altitude) {
    return SHORE + 0.022 + 0.052 * clamp(altitude / 70.0, 0.0, 1.0);
}

// Flattens a hollow into the third ridge and keeps the front one out of the view.
float hollow(int i, float sx, float ridge) {
    float w = smoothstep(0.27, 0.13, abs(sx - LAKE_X));
    if (i == 3)
        return mix(ridge, SHORE - 0.006, w);
    if (i == 4)
        return mix(ridge, max(ridge, 1.005), w);
    return ridge;
}

// Where the tree in a column of ridge i stands, if there is one.
bool treeAt(float column, int i, out float center, out float height, out float h) {
    float tall = 0.014 + 0.012 * float(i);
    float spacing = tall * 0.55;
    h = hash(vec2(column, float(i) * 7.0 + seed));
    // they grow in stands, with clearings between
    float stand = noise(vec2(column * 0.13, float(i) * 3.0 + seed), 4096.0);
    height = tall * (0.6 + 0.8 * fract(h * 13.0));
    center = (column + 0.5 + 0.16 * (fract(h * 31.0) - 0.5)) * spacing;
    // a stand on the far bank of the lake, to be mirrored in it
    bool bank = i == 3 && abs(center * resolution.y / resolution.x - LAKE_X - 0.02) < 0.10;
    return (stand >= 0.45 || bank) && h >= 0.2;
}

// Lean downwind, and sway in gusts that travel across the slope
float sway(float center, float h) {
    float strength = sqrt(clamp((windSpeed - 2.0) / 40.0, 0.0, 1.0));
    float gust = sin(TAU * time * 1500.0 / LOOP - center * 9.0 * sign(wind) + h * 2.0)
                 + 0.4 * sin(TAU * time * 3700.0 / LOOP + h * 40.0);
    return clamp(wind / 60.0, -0.6, 0.6) * 0.35 + 0.16 * strength * gust;
}

// Trees standing on ridge i. X runs along the ridge in screen heights and
// scale converts it to the ridge's noise coordinate, start. Returns coverage;
// foliage gets the colour of any deciduous leaves here and how strongly to use it.
float trees(float X, float y, int i, float base, float start, float scale, float rough, float px,
            out vec4 foliage, out float frost) {
    foliage = vec4(0.0);
    frost = 0.0;
    float tall = 0.014 + 0.012 * float(i);
    float spacing = tall * 0.55;
    float column = floor(X / spacing);
    float center, height, h;
    if (!treeAt(column, i, center, height, h))
        return 0.0;
    float ground = hollow(i, center * resolution.y / resolution.x,
                          base - (fbm(vec2(start + center * scale, float(i)), 4096.0) - 0.45) * rough);
    float up = (ground - y) / height;      // 0 at the foot, 1 at the tip
    if (up > 1.1 || up < -0.5)
        return 0.0;

    float bend = sway(center, h);
    float x = X - center - bend * height * pow(max(up, 0.0), 2.0);

    if (hash(vec2(column + 71.0, float(i) + seed)) < evergreen) {
        float tiers = 0.7 + 0.45 * (1.0 - fract(up * 4.0));
        float half_ = spacing * 0.34 * clamp(1.0 - up, 0.0, 1.0) * tiers;
        // snow rests on the top of each tier of boughs
        frost = max(smoothstep(0.55, 0.15, fract(up * 4.0)) * smoothstep(0.15, 0.5, abs(x) / max(half_, 1e-5)),
                    smoothstep(0.82, 0.95, up));
        float needles = smoothstep(half_ + px, half_ - px, abs(x)) * step(up, 1.0);
        float sitter = roosting(vec2(x / height, up), h, true, i, 1.0, px / height);
        frost *= 1.0 - sitter;
        return max(needles, sitter);
    }

    // Deciduous: a trunk and limbs, under however much crown the season allows
    vec2 p = vec2(x / height, up);
    float fine = px / height;
    float wood = segment(p, vec2(0.0, -0.5), vec2(0.0, 0.62)) - mix(0.045, 0.015, clamp(up, 0.0, 1.0));
    float side = p.x < 0.0 ? -1.0 : 1.0;
    // the crown has to stay inside this tree's column
    float reach = min(0.27, 0.36 * spacing / height);
    vec2 q = vec2(abs(p.x) * 0.27 / reach, p.y);
    wood = min(wood, segment(q, vec2(0.0, 0.30), vec2(0.24, 0.62 + 0.04 * side)) - 0.012);
    wood = min(wood, segment(q, vec2(0.0, 0.46), vec2(0.17, 0.84)) - 0.010);
    wood = min(wood, segment(q, vec2(0.0, 0.60), vec2(0.06, 0.97)) - 0.008);
    wood = min(wood, segment(q, vec2(0.11, 0.45), vec2(0.27, 0.48)) - 0.006);
    float cover = smoothstep(fine * 0.7, -fine * 0.7, wood - fine * 0.25);

    // Half a crown's worth of fine twigs, seen as haze, keeps bare trees readable
    float crown = length(vec2(p.x / reach, (p.y - 0.64) / 0.36))
                  + 0.35 * (noise(p * 9.0 + h * 50.0, 4096.0) - 0.5);
    float inside = smoothstep(1.0 + fine * 3.0, 1.0 - fine * 3.0, crown);
    cover = max(cover, inside * mix(0.22, 1.0, leaf));

    // Each tree draws one autumn colour; the odds depend on the region
    float draw = fract(h * 57.0);
    float shade = fract(h * 91.0);
    float reds = mix(0.04, 0.45, redness);
    float oranges = reds + mix(0.14, 0.27, redness);
    vec3 turned = mix(vec3(0.93, 0.70, 0.08), vec3(0.85, 0.60, 0.06), shade);      // gold
    if (draw < reds)
        turned = mix(vec3(0.72, 0.09, 0.05), vec3(0.52, 0.06, 0.09), shade);       // scarlet to crimson
    else if (draw < oranges)
        turned = mix(vec3(0.88, 0.38, 0.04), vec3(0.79, 0.28, 0.05), shade);       // orange
    else if (draw > 0.9)
        turned = vec3(0.46, 0.31, 0.11);                                           // bronze
    vec3 own = mix(leafColor, turned, clamp(autumn * 1.6 - fract(h * 23.0) * 0.6, 0.0, 1.0));
    float sitter = roosting(p, h, false, i, reach / 0.27, fine);
    cover = max(cover, sitter);
    foliage = vec4(own * (0.8 + 0.35 * noise(p * 7.0, 4096.0)), inside * leaf * (1.0 - sitter));
    // and in clumps along the limbs
    frost = smoothstep(0.38, 0.62, noise(p * 13.0 + h * 20.0, 4096.0)) * smoothstep(0.15, 0.45, up);
    frost *= 1.0 - sitter;
    return cover;
}

// Invented spurs and gullies running down a ridge's face.
float relief(float x, float down, float layer) {
    // spurs wander, so they do not read as stripes
    float bend = noise(vec2(x * 1.7, down * 7.0 + layer), 4096.0);
    vec2 p = vec2(x * 4.0 + down * 4.0 + bend * 2.2 + layer * 5.0, down * 9.0 + layer * 3.0);
    return noise(p, 4096.0) + 0.35 * noise(p * 2.3, 8192.0);
}

// Coverage of a wing: a swept, tapering blade from the back to its tip.
float blade(vec2 p, vec2 front, vec2 wrist, vec2 tip, vec2 rear, float px) {
    vec2 v[4] = vec2[](front, wrist, tip, rear);
    float d = 1e9, inside = 1.0;
    for (int i = 0, j = 3; i < 4; j = i, i++) {
        vec2 e = v[j] - v[i], w = p - v[i];
        vec2 nearest = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-6), 0.0, 1.0);
        d = min(d, dot(nearest, nearest));
        bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
        if (all(c) || all(not(c)))
            inside = -inside;
    }
    return smoothstep(px, -px, inside * sqrt(d) - 0.025);   // never quite edge-on
}

// A bird in flight seen from the side: x forward and y up, in body lengths.
// phase is the wingbeat, open is 0 with the wings folded, goose gives a long neck.
float flyer(vec2 p, float phase, float open, float goose, float px) {
    float body = (length(p / vec2(0.46, 0.14)) - 1.0) * 0.14;
    vec2 headAt = mix(vec2(0.47, 0.07), vec2(0.86, 0.10), goose);
    float head = length(p - headAt) - mix(0.115, 0.085, goose);
    vec2 a = vec2(0.30, 0.03), pa = p - a, ba = headAt - a;
    float neck = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - mix(0.09, 0.05, goose);
    vec2 b = p - headAt;
    float beak = max(abs(b.y + 0.01) - 0.04 * (1.0 - b.x / 0.22), max(-b.x, b.x - 0.22));
    float back = -p.x - 0.32;
    float tail = max(abs(p.y - 0.01) - (0.04 + 0.22 * back), max(-back, back - mix(0.36, 0.22, goose)));
    float cover = smoothstep(px, -px, min(min(min(body, head), min(neck, beak)), tail));

    // the tip trails the wrist, which makes the stroke look supple
    float lift = sin(phase) * open, tip = sin(phase - 0.8) * open;
    float sweep = 0.30 + 0.55 * (1.0 - open) + 0.40 * (1.0 - abs(tip));   // trails mid-stroke
    cover = max(cover, blade(p, vec2(0.22, 0.04), vec2(0.14 - 0.2 * (1.0 - open), 0.50 * lift),
                             vec2(-0.06 - sweep, 0.98 * tip), vec2(-0.20, 0.03), px));
    return cover;
}

// One roosting bird in each stretch of hillside changes trees now and then.
float traveller(float X, float y, int i, float base, float start, float scale, float rough, float px) {
    const float STRETCH = 10.0;     // columns
    const float STAY = 360.0;       // seconds in one tree; divides LOOP
    float tall = 0.014 + 0.012 * float(i);
    float spacing = tall * 0.55;
    float stretch = floor(X / spacing / STRETCH);
    float since = time + hash(vec2(stretch, float(i) + 31.0)) * STAY;
    float visit = mod(floor(since / STAY), LOOP / STAY);
    float u = clamp(mod(since, STAY) / 2.6, 0.0, 1.0);     // 0..1 while in flight

    // the perches it is leaving and making for
    vec2 ends[2];
    for (int k = 0; k < 2; k++) {
        float when = mod(visit - 1.0 + float(k), LOOP / STAY);
        bool found = false;
        float center = 0.0, height = 0.0, h = 0.0;
        for (int tries = 0; tries < 6 && !found; tries++) {
            float pick = hash(vec2(stretch * 17.0 + when, float(tries) + float(i) * 11.0));
            found = treeAt(stretch * STRETCH + floor(pick * STRETCH), i, center, height, h);
        }
        if (!found)
            return 0.0;
        float ground = hollow(i, center * resolution.y / resolution.x,
                              base - (fbm(vec2(start + center * scale, float(i)), 4096.0) - 0.45) * rough);
        // near the top, riding the sway
        ends[k] = vec2(center + sway(center, h) * height * 0.8, ground - height * 0.93);
    }

    float glide = u * u * (3.0 - 2.0 * u);
    vec2 at = mix(ends[0], ends[1], glide);
    at.y -= sin(3.14159 * u) * tall * 0.7;
    float size = tall;
    vec2 p = vec2(X - at.x, at.y - y) / size;      // y up
    if (dot(p, p) > 0.09)
        return 0.0;
    float facing = sign(ends[1].x - ends[0].x + 1e-5);
    float fine = px / size;
    if (u >= 1.0)
        return perched(p, facing, fine);
    vec2 q = (p - vec2(0.0, 0.05)) / 0.2;
    q.x *= facing;
    return flyer(q, mod(since, STAY) * 11.0, 1.0, 0.0, fine / 0.2);
}

vec3 landscape(vec2 uv, float aspect) {
    float e = elevation;
    float day = smoothstep(-4.0, 12.0, e);
    float civil = smoothstep(-12.0, 1.0, e);
    float golden = smoothstep(-9.0, 0.0, e) * (1.0 - smoothstep(2.0, 14.0, e));
    float evening = eveningness();

    vec3 zenith = mix(vec3(0.012, 0.016, 0.045), vec3(0.10, 0.17, 0.38), civil);
    zenith = mix(zenith, vec3(0.20, 0.45, 0.80), day);
    vec3 horizon = mix(vec3(0.045, 0.055, 0.11), vec3(0.34, 0.33, 0.52), civil);
    horizon = mix(horizon, mix(vec3(0.72, 0.85, 0.94), vec3(0.83, 0.85, 0.87), evening), day);
    vec3 glowColor = mix(vec3(1.0, 0.56, 0.48), vec3(1.0, 0.42, 0.17), evening);
    horizon = mix(horizon, glowColor, golden * 0.75);

    float height = clamp((SKYLINE - uv.y) / SKYLINE, 0.0, 1.0);
    vec3 col = mix(horizon, zenith, pow(height, 0.65));

    float total = smoothstep(0.995, 1.0, obscuration);
    // Totality leaves a sunset-like glow all around the horizon
    col += vec3(0.55, 0.25, 0.10) * total * pow(1.0 - height, 6.0);
    vec3 bare = col;

    // Stars
    float dark = 1.0 - smoothstep(-12.0, -3.0, e);
    vec2 grid = vec2(uv.x * aspect, uv.y) * 90.0;
    vec2 cell = floor(grid);
    float h = hash(cell + seed);
    if (h > 0.965) {
        vec2 offset = vec2(hash(cell + 1.7), hash(cell + 9.2)) * 0.6 + 0.2;
        float twinkle = 0.75 + 0.25 * sin(TAU * (floor(h * 5000.0) - 4700.0) * time / LOOP + h * 100.0);
        col += dark * twinkle * smoothstep(0.17, 0.0, length(fract(grid) - offset))
               * step(uv.y, SKYLINE) * vec3(0.85, 0.88, 1.0);
    }

    // Moon, left out while lost in the sun's glare
    float night = 1.0 - smoothstep(-8.0, 4.0, e);
    const float MOON_SIZE = 0.032;
    vec2 m = vec2((uv.x - moonPosition.x) * aspect, screenY(moonPosition.y) - uv.y) / MOON_SIZE;
    float moonShows = smoothstep(5.0, 14.0, separation) * smoothstep(-2.0, 0.0, moonPosition.y);
    if (moonShows > 0.0) {
        float glow = 0.05 * (0.5 + 0.5 * cos(phaseAngle)) * night * exp(-length(m) * 0.3);
        col += moonShows * glow;
        if (length(m) < 1.2)
            col = mix(col, paintMoon(col, bare, m, 1.5 / (MOON_SIZE * resolution.y), night), moonShows);
    }

    // Sun, with the moon passing across it during an eclipse
    const float SUN_SIZE = 0.034;
    vec2 s = vec2((uv.x - sunPosition.x) * aspect, screenY(sunPosition.y) - uv.y) / SUN_SIZE;
    float sunDist = length(s) * SUN_SIZE;
    float sunUp = smoothstep(-8.0, -1.0, sunPosition.y);
    vec3 sunColor = mix(glowColor, vec3(1.0, 0.96, 0.86), smoothstep(0.0, 18.0, sunPosition.y));
    float shining = 1.0 - 0.9 * obscuration;
    col += sunColor * sunUp * shining * (0.22 * exp(-sunDist * 6.0) + 0.30 * golden * exp(-sunDist * 2.0));
    float edge = 1.5 / (SUN_SIZE * resolution.y);
    float sunDisc = smoothstep(1.0 + edge, 1.0 - edge, length(s));
    float cover = 0.0;
    if (obscuration > 0.0) {
        float md = length(s - eclipseOffset);
        // An annular eclipse's ring is drawn a little wider than life, to be visible
        float size = sizeRatio - 0.06 * smoothstep(1.01, 0.98, sizeRatio);
        cover = smoothstep(size + edge, size - edge, md);
        // corona
        float away = max(md - size, 0.0);
        col += sunUp * total * (1.0 - cover) * vec3(0.90, 0.93, 1.0)
               * (0.75 * exp(-away * 3.5) + 0.2 * exp(-away * 0.9));
        col = mix(col, vec3(0.015, 0.018, 0.03), sunUp * total * cover);
        col = mix(col, col * 0.45, sunUp * (1.0 - total) * cover * sunDisc);
    }
    col = mix(col, sunColor, sunUp * sunDisc * (1.0 - cover));

    // Clouds, as much of each height as the weather reports
    float drift = time / LOOP;
    float heavy = overcast();
    float wet = max(rain, snow);
    // Clouds part around an eclipse so that it can be seen
    float parting = 1.0 - 0.9 * smoothstep(0.0, 0.1, obscuration) * exp(-sunDist * 7.0);
    vec3 grey = mix(vec3(0.055, 0.062, 0.085), vec3(0.60, 0.64, 0.69), day) * (1.0 - 0.35 * wet);
    grey = mix(grey, glowColor * 0.6, golden * 0.35 * (1.0 - heavy));
    vec3 cloudColor = mix(vec3(0.07, 0.08, 0.14), vec3(0.97, 0.97, 0.99), day);
    cloudColor = mix(cloudColor, glowColor * 1.08, golden * 0.8);

    if (uv.y < 0.9) {     // past the skyline, to fill the valleys
        if (clouds.z > 0.01) {      // high wisps
            vec2 hp = vec2(uv.x * aspect * 1.5 + cloudShift, uv.y * 13.0 + seed * 1.9);
            float wisp = fbm(hp + orbit(2.0, 0.4) + vec2(0.0, uv.x * 3.0), 24.0);
            float th = mix(0.78, 0.22, clouds.z);
            col = mix(col, cloudColor, 0.45 * smoothstep(th, th + 0.3, wisp) * parting);
        }
        float amount = max(clouds.x, clouds.y * 0.85);
        if (amount > 0.01) {
            vec2 cp = vec2(uv.x * aspect * 2.2 + cloudShift, uv.y * 6.0 + seed);
            float cover = fbm(cp + orbit(3.0, 0.35) + 0.8 * fbm(cp + orbit(5.0, 0.3), 24.0), 24.0);
            float th = mix(0.80, 0.18, amount);
            float cloud = smoothstep(th, th + 0.25, cover)
                          * smoothstep(SKYLINE, mix(0.30, 0.66, heavy), uv.y);
            // Under a closed deck the cloud itself turns grey and textured
            vec3 body = mix(cloudColor, grey * (0.75 + 0.6 * cover), max(heavy, 0.6 * wet));
            // the veil: flat grey filling the gaps, faintly brighter around the sun
            vec3 veil = grey * (0.92 + 0.3 * cover) + sunColor * sunUp * 0.10 * exp(-sunDist * 5.0);
            col = mix(col, veil, heavy * 0.92 * parting);
            col = mix(col, body, cloud * mix(0.75, 0.9, amount) * parting);
        }
    }

    // Ridges, far to near
    vec3 farColor = mix(vec3(0.050, 0.060, 0.11), vec3(0.45, 0.58, 0.70), day);
    farColor = mix(farColor, glowColor * 0.55, golden * 0.5);
    vec3 nearColor = mix(vec3(0.008, 0.010, 0.022), groundColor * 0.55, day);
    nearColor = mix(nearColor, vec3(0.13, 0.06, 0.11), golden * 0.6);
    float px = 1.5 / resolution.y;
    // Grey weather drains the colour from the land
    farColor = mix(farColor, grey * 0.72, heavy * 0.7);
    nearColor = mix(nearColor, grey * 0.16, heavy * 0.5);
    horizon = mix(horizon, grey, heavy * 0.85);

    // Direct light on the land, from wherever the sun and moon really are
    float clearSky = 1.0 - 0.85 * heavy;
    float sunPower = smoothstep(-1.5, 9.0, sunPosition.y) * clearSky * (1.0 - obscuration);
    vec3 sunLight = mix(vec3(1.0, 0.45, 0.20), vec3(1.0, 0.93, 0.80), smoothstep(1.0, 20.0, sunPosition.y));
    float fullness = 0.5 + 0.5 * cos(phaseAngle);
    float eclipsed = smoothstep(umbra + 1.0, umbra - 0.8, length(shadowCenter));   // lunar
    float moonPower = smoothstep(-1.0, 10.0, moonPosition.y) * fullness * fullness * clearSky
                      * (1.0 - smoothstep(-10.0, -2.0, e)) * (1.0 - 0.85 * eclipsed);
    vec3 moonLight = mix(vec3(0.30, 0.40, 0.62), vec3(0.45, 0.14, 0.07), eclipsed);
    for (int i = 0; i < 5; i++) {
        // Nothing of this ridge or its mist reaches higher than this
        float base = 0.71 + 0.075 * float(i);
        if (uv.y < base - 0.25)
            continue;
        float depth = float(i) / 4.0;
        float x = uv.x * aspect * (2.6 - depth) + seed * 1.37 + float(i) * 13.1;
        float ridge = base - (fbm(vec2(x, float(i)), 4096.0) - 0.45) * (0.34 - 0.14 * depth);
        ridge = hollow(i, uv.x, ridge);
        float below = uv.y - ridge;
        vec3 layer = mix(farColor, nearColor, pow(depth, 0.8));
        // and even the middle distance shows some of the season
        layer = mix(layer, groundColor * 0.9, day * (1.0 - golden * 0.6) * (1.0 - heavy * 0.5)
                    * depth * (1.0 - depth) * 1.6);
        layer = mix(layer, horizon, (1.0 - depth) * 0.25 * exp(-max(below, 0.0) * 14.0));
        float solid = smoothstep(-px, px, below);
        // Falling snow also lies on things: thickest along each crest, patchy below
        vec3 snowy = mix(vec3(0.13, 0.15, 0.23), vec3(0.88, 0.91, 0.96), day);
        snowy = mix(snowy, horizon, (1.0 - depth) * 0.45);
        float lying = smoothstep(0.0, 0.25, snow);
        vec3 ground = layer;
        if (lying > 0.0 && below > -px) {
            float patches = noise(vec2(uv.x * aspect * 28.0 + float(i) * 9.0, uv.y * 70.0), 4096.0);
            float thick = mix(0.45 + 0.2 * patches, 0.95, exp(-max(below, 0.0) * 22.0));
            ground = mix(layer, snowy, lying * thick);
        }
        // Light the slope: brighter where it turns toward the source, and a thin
        // rim along the crest when the source is behind the hill
        float facingSun = 0.0, facingMoon = 0.0;
        if (below > -0.07 && sunPower + moonPower > 0.001) {
            float x_ = uv.x * aspect * (2.6 - depth) + seed * 1.37 + float(i) * 13.1;
            float down = max(below, 0.0);
            float slope = (relief(x_ + 0.04, down, float(i)) - relief(x_ - 0.04, down, float(i))) / 0.08;
            vec3 normal = normalize(vec3(-slope * 0.22, 0.65, 0.75));
            facingSun = max(dot(normal, sunDirection), 0.0);
            facingMoon = max(dot(normal, moonDirection), 0.0);
            float crest = exp(-down * 110.0);
            float reach = 0.12 + 0.88 * depth;       // distance haze softens the far ones
            float albedo = 0.11 + 0.52 * lying;
            vec3 added = sunLight * sunPower * (facingSun * albedo * reach
                         + crest * (0.015 + 0.05 * max(-sunDirection.z, 0.0)))
                       + moonLight * moonPower * (facingMoon * (0.34 + 0.24 * lying) * reach
                         + crest * (0.03 + 0.06 * max(-moonDirection.z, 0.0)));
            // turned away from the sun is shade
            ground *= 1.0 - 0.28 * sunPower * reach * (1.0 - smoothstep(0.0, 0.7, facingSun));
            // bare land keeps its own colour in the light; snow reflects the light's
            ground += added * mix(ground * 1.4 + 0.3, vec3(1.0), 0.15 + 0.6 * lying);
        }
        vec3 surface = ground;
        if (i > 0 && solid < 1.0 && below > -0.1) {
            float start = seed * 1.37 + float(i) * 13.1;
            vec4 foliage;
            float frost;
            float tree = trees(uv.x * aspect, uv.y, i, base, start, 2.6 - depth,
                               0.34 - 0.14 * depth, px, foliage, frost);
            if (tree > solid) {
                vec3 lit = foliage.rgb * (0.10 + 0.90 * day);
                vec3 standing = mix(layer * 0.72, lit, foliage.a * (0.30 + 0.50 * depth) * (1.0 - 0.7 * heavy * (1.0 - depth)));
                standing = mix(standing, snowy, frost * lying * 0.85);
                standing += (sunLight * sunPower * facingSun * 0.07 + moonLight * moonPower * facingMoon * 0.05);
                // where the tree meets the hill, the hill's own surface shows
                surface = mix(standing, ground, solid / tree);
                solid = tree;
            }
        }
        if (i >= 2 && roost > 0.0 && below > -0.1) {
            float mover = roost * traveller(uv.x * aspect, uv.y, i, base, seed * 1.37 + float(i) * 13.1,
                                            2.6 - depth, 0.34 - 0.14 * depth, px);
            if (mover > 0.0) {
                surface = mix(surface, layer * 0.55, mover);
                solid = max(solid, mover);
            }
        }
        col = mix(col, surface, solid);

        // The lake lies on the third ridge, behind anything nearer
        if (i == 3) {
            vec2 q = (uv - vec2(LAKE_X, LAKE_Y)) / LAKE_SIZE;
            float edge = length(q) + 0.22 * (noise(vec2(uv.x * aspect * 22.0, uv.y * 40.0 + seed), 4096.0) - 0.5);
            if (edge < 1.15) {
                float soft = px / LAKE_SIZE.y;
                float bank = smoothstep(1.13, 1.0, edge);
                col = mix(col, col * 0.62, bank * 0.7);       // wet margin

                // ripples drift across, faster in wind, and settle when frozen
                float run = time / LOOP * 1024.0 * (1.0 + step(12.0, windSpeed));
                float wave = noise(vec2(uv.x * aspect * 34.0 + run, uv.y * 330.0), 1024.0) - 0.5;
                float ripple = wave * (0.35 + 0.65 * clamp(windSpeed / 25.0, 0.0, 1.0)) * (1.0 - frozen);

                // the sky, upside down
                float up = clamp((uv.y - SHORE) * 7.0 + ripple * 0.3, 0.0, 1.0);
                vec3 water = mix(horizon, zenith, pow(up, 0.8) * 0.85);
                water = mix(water, grey, heavy * 0.8) * 0.82;

                // the far bank and its trees, mirrored and broken by ripples
                vec2 mirrored = vec2(uv.x * aspect + ripple * 0.008, 2.0 * SHORE - uv.y + ripple * 0.004);
                vec4 unused; float unusedFrost;
                float image = trees(mirrored.x, mirrored.y, 3, base, seed * 1.37 + 3.0 * 13.1, 2.6 - depth,
                                    0.34 - 0.14 * depth, px * 2.0, unused, unusedFrost);
                image = max(image, smoothstep(SHORE + 0.02, SHORE + 0.006, uv.y + ripple * 0.012));
                water = mix(water, ground * 0.7, image * 0.85);

                // a shimmering path under the sun or moon
                float toSun = (uv.x - sunPosition.x) * aspect + wave * 0.03;
                float toMoon = (uv.x - moonPosition.x) * aspect + wave * 0.03;
                float spark = smoothstep(0.02, 0.35, wave + 0.08);
                water += sunLight * sunPower * exp(-toSun * toSun * 260.0) * (0.05 + 0.30 * spark);
                water += moonLight * moonPower * exp(-toMoon * toMoon * 500.0) * (0.25 + 1.2 * spark);
                // and scattered glints elsewhere while either is up
                water += (sunLight * sunPower * 0.16 + moonLight * moonPower * 0.22)
                         * smoothstep(0.22, 0.42, wave) * (1.0 - frozen);

                // the sun and moon themselves, mirrored, when they stand over the lake
                float wobble = ripple * 0.010 * sin(uv.y * 900.0);
                float clear = (1.0 - image) * (1.0 - 0.9 * heavy);
                const float DISC = 0.024;
                vec2 ms = vec2((uv.x - moonPosition.x) * aspect + wobble,
                               (uv.y - reflectedY(moonPosition.y)) / 0.7) / DISC;     // flipped
                if (length(ms) < 1.2) {
                    float shows = smoothstep(0.0, 5.0, moonPosition.y) * smoothstep(5.0, 14.0, separation) * clear;
                    water = mix(water, paintMoon(water, water, ms, px / (DISC * 0.7), night) * vec3(0.90, 0.93, 1.0), shows);
                }
                vec2 ss = vec2((uv.x - sunPosition.x) * aspect + wobble,
                               (uv.y - reflectedY(sunPosition.y)) / 0.7) / DISC;
                if (length(ss) < 3.0) {
                    float shows = smoothstep(0.0, 6.0, sunPosition.y) * clear;
                    float soft_ = px / (DISC * 0.7);
                    float face = smoothstep(1.0 + soft_, 1.0 - soft_, length(ss));
                    if (obscuration > 0.0)      // the eclipse shows in the water too
                        face *= 1.0 - smoothstep(sizeRatio + soft_, sizeRatio - soft_,
                                                 length(ss - eclipseOffset * vec2(1.0, 1.0)));
                    water += sunColor * shows * (1.0 - obscuration * 0.9) * 0.25 * exp(-length(ss) * 1.5);
                    // deeper in colour than the sun itself, to stand out on bright water;
                    // it shines through the mirrored trees
                    float bright = smoothstep(0.0, 6.0, sunPosition.y) * (1.0 - 0.9 * heavy);
                    water = mix(water, sunColor * vec3(1.0, 0.86, 0.50), face * bright * (0.95 - 0.35 * image));
                }

                if (frozen > 0.0) {
                    vec2 p = vec2(uv.x * aspect, uv.y * 3.0) * 26.0;
                    float mottled = noise(p, 4096.0);
                    vec2 jag = p + 1.6 * vec2(noise(p * 2.3, 4096.0), noise(p * 2.3 + 19.0, 4096.0));
                    float crack = smoothstep(0.025, 0.0, abs(noise(jag * 0.9 + 7.0, 4096.0) - 0.5))
                                  * smoothstep(0.45, 0.7, noise(p * 0.5 + 3.0, 4096.0));
                    vec3 ice = mix(vec3(0.11, 0.14, 0.23), vec3(0.62, 0.72, 0.80), day);
                    ice = mix(ice, horizon, 0.22) * (0.9 + 0.2 * mottled) + crack * (0.03 + 0.07 * day);
                    ice += (sunLight * sunPower * exp(-toSun * toSun * 90.0) * 0.25
                            + moonLight * moonPower * 0.30);
                    ice = mix(ice, snowy, lying * (0.5 + 0.4 * mottled));
                    water = mix(water, mix(ice, water, 0.12), frozen);
                }
                col = mix(col, water, smoothstep(1.0 + soft, 1.0 - soft, edge));
            }
        }

        // Mist pooling in the valleys
        if (i < 4) {
            float mist = fbm(vec2(uv.x * aspect * 3.0 + drift * 36.0, uv.y * 9.0 + float(i) * 5.0), 36.0);
            float band = exp(-pow((uv.y - ridge - 0.085) * 17.0, 2.0));
            col = mix(col, mix(horizon, farColor, 0.3), band * mist * 0.32);
        }
    }
    return col;
}

// Rain streaks or snowflakes over everything.
vec3 precipitation(vec3 col, vec2 uv, float aspect) {
    float light = 0.25 + 0.75 * smoothstep(-6.0, 8.0, elevation);
    float slant = clamp(wind / 60.0, -0.6, 0.6);
    if (rain > 0.01) {
        for (int i = 0; i < 2; i++) {
            float cells = 70.0 + 45.0 * float(i);
            float x = (uv.x * aspect - uv.y * slant) * cells;
            float column = floor(x);
            float h = hash(vec2(column, 3.0 + float(i)));
            float y = fract(uv.y * (2.2 + float(i)) - time * (1.5 + 0.25 * floor(h * 4.0)) + h * 17.0);
            float streak = smoothstep(0.16, 0.02, abs(fract(x) - 0.5))
                           * smoothstep(0.0, 0.14, y) * smoothstep(0.22, 0.14, y);
            float shown = step(hash(vec2(column, 8.0)), 0.25 + 0.75 * rain);
            col = mix(col, vec3(0.75, 0.80, 0.90) * light, streak * shown * (0.20 + 0.25 * rain));
        }
    }
    if (snow > 0.01) {
        for (int i = 0; i < 3; i++) {
            float cells = 14.0 + 11.0 * float(i);
            vec2 p = vec2(uv.x * aspect - uv.y * slant, uv.y) * cells;
            p.y -= time * 360.0 * (8.0 - 2.0 * float(i)) / LOOP;
            // the grid repeats along y every 360 cells, matching the loop
            p.x += 0.25 * sin(TAU * time * 900.0 / LOOP + floor(p.y) * 2.1);
            vec2 cell = vec2(floor(p.x), mod(floor(p.y), 360.0));
            vec2 at = vec2(hash(cell + 4.1), hash(cell + 7.7)) * 0.5 + 0.25;
            float flake = smoothstep(0.14, 0.04, length(fract(p) - at));
            float shown = step(hash(cell + float(i) * 31.0), 0.2 + 0.7 * snow);
            col = mix(col, vec3(0.95, 0.96, 1.0) * light, flake * shown * 0.85);
        }
    }
    return col;
}

// Flow palette: night -> a warm, still dark twilight -> morning or afternoon.
// Going straight from night to day would pass through a flat grey.
vec3 flowBase() {
    vec3 twilight = mix(vec3(0.36, 0.23, 0.31), vec3(0.42, 0.20, 0.17), eveningness());
    vec3 dayColor = mix(morningColor.rgb, afternoonColor.rgb, smoothstep(-30.0, 30.0, hourAngle));
    vec3 col = mix(nightColor.rgb, twilight, smoothstep(-9.0, 0.0, elevation));
    return mix(col, dayColor, smoothstep(0.0, 10.0, elevation));
}

// The logo flips from light to dark quickly, to spend little time low in contrast.
vec3 flowInk() {
    vec3 dayInk = mix(morningLogoColor.rgb, afternoonLogoColor.rgb, smoothstep(-30.0, 30.0, hourAngle));
    return mix(nightLogoColor.rgb, dayInk, smoothstep(3.5, 6.0, elevation));
}

vec3 flow(vec2 uv, float aspect) {
    vec3 base = flowBase();
    vec3 ink = flowInk();
    float golden = smoothstep(-9.0, 0.0, elevation) * (1.0 - smoothstep(2.0, 14.0, elevation));
    vec3 warm = mix(vec3(0.91, 0.60, 0.55), vec3(0.87, 0.46, 0.25), eveningness());

    vec2 p = vec2(uv.x * aspect, uv.y) * 1.6 + seed * 0.731;
    vec2 q = vec2(fbm(p + orbit(9.0, 0.7), 4096.0), fbm(p + 5.2 + orbit(7.0, 0.8), 4096.0));
    vec2 r = vec2(fbm(p + 3.0 * q + orbit(13.0, 0.4), 4096.0), fbm(p + 3.0 * q + 8.3 + orbit(11.0, 0.5), 4096.0));
    float f = fbm(p + 2.5 * r, 4096.0);

    vec3 col = mix(base, ink, 0.42 * smoothstep(0.35, 0.80, f));
    col = mix(col, mix(ink, warm, 0.35 + 0.65 * golden), (0.14 + 0.5 * golden) * smoothstep(0.40, 0.75, r.x));
    col = mix(col, base, 0.55 * smoothstep(0.45, 0.75, q.y));
    return col;
}

void main() {
    float aspect = resolution.x / resolution.y;
    vec2 uv = qt_TexCoord0;
    vec3 col = style < 0.5 ? landscape(uv, aspect) : flow(uv, aspect);

    // Fog thickens toward the ground
    if (fog > 0.0) {
        vec3 mistColor = mix(vec3(0.07, 0.08, 0.11), vec3(0.72, 0.74, 0.77), smoothstep(-8.0, 10.0, elevation));
        col = mix(col, mistColor, fog * mix(0.35, 0.9, smoothstep(0.15, 0.85, uv.y)));
    }
    if (rain > 0.01 || snow > 0.01)
        col = precipitation(col, uv, aspect);

    if (logoScale > 0.0) {
        float centerY = style < 0.5 ? 0.40 : 0.5;
        vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - centerY) / logoScale + 0.5;
        if (all(greaterThan(p, vec2(0.0))) && all(lessThan(p, vec2(1.0)))) {
            vec4 texel = textureLod(logoTexture, p, 0.0);   // premultiplied alpha
            vec3 ink = style < 0.5
                ? mix(nightLogoColor.rgb, vec3(1.0), smoothstep(-8.0, 8.0, elevation))
                : flowInk();
            col = mix(col, ink, texel.a * 0.92);
        }
    }

    // Dither, to stop dark gradients from banding
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0) * qt_Opacity;
}
