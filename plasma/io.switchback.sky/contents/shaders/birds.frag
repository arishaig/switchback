#version 440

// A flock or a lone hawk, on a small quad of its own so that it can move at the full frame
// rate over a landscape that is redrawn far less often.

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    float sceneHeight;  // pixels
    float kind;         // 1 geese in a V, 2 a loose party of small birds
    float birdAge;      // seconds
    float birdSeed;
    float shade;        // how dark the silhouettes are
};

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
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

// A soaring hawk seen nearly side on, in body lengths: a slim body with a hooked
// beak and long tail, and long wings swept back to spread primaries.
float hawkBody(vec2 p, float stretch, float px) {
    vec2 v[18] = vec2[](
        vec2(0.68, 0.0),
        vec2(0.66, 0.07),
        vec2(0.57, 0.13),
        vec2(0.45, 0.14),
        vec2(0.3, 0.12),
        vec2(0.05, 0.12),
        vec2(-0.28, 0.08),
        vec2(-0.48, 0.055),
        vec2(-0.9, 0.1),
        vec2(-0.96, 0.03),
        vec2(-0.95, -0.04),
        vec2(-0.88, -0.09),
        vec2(-0.48, -0.045),
        vec2(-0.22, -0.11),
        vec2(0.1, -0.13),
        vec2(0.36, -0.08),
        vec2(0.52, -0.035),
        vec2(0.62, -0.02));
    float d = 1e9, inside = 1.0;
    for (int i = 0, j = 17; i < 18; j = i, i++) {
        vec2 a = v[i] * vec2(1.0, stretch), e = v[j] * vec2(1.0, stretch) - a, w = p - a;
        vec2 nearest = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-6), 0.0, 1.0);
        d = min(d, dot(nearest, nearest));
        bvec3 c = bvec3(p.y >= a.y, p.y < a.y + e.y, e.x * w.y > e.y * w.x);
        if (all(c) || all(not(c)))
            inside = -inside;
    }
    return smoothstep(px, -px, inside * sqrt(d) - 0.012);
}

float hawkWing(vec2 p, float stretch, float px) {
    vec2 v[15] = vec2[](
        vec2(0.26, 0.06),
        vec2(0.16, 0.42),
        vec2(0.02, 0.8),
        vec2(-0.22, 1.12),
        vec2(-0.52, 1.38),
        vec2(-0.4, 1.14),
        vec2(-0.68, 1.24),
        vec2(-0.48, 1.01),
        vec2(-0.77, 1.06),
        vec2(-0.52, 0.88),
        vec2(-0.78, 0.86),
        vec2(-0.48, 0.72),
        vec2(-0.45, 0.45),
        vec2(-0.38, 0.2),
        vec2(-0.34, 0.03));
    float d = 1e9, inside = 1.0;
    for (int i = 0, j = 14; i < 15; j = i, i++) {
        vec2 a = v[i] * vec2(1.0, stretch), e = v[j] * vec2(1.0, stretch) - a, w = p - a;
        vec2 nearest = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-6), 0.0, 1.0);
        d = min(d, dot(nearest, nearest));
        bvec3 c = bvec3(p.y >= a.y, p.y < a.y + e.y, e.x * w.y > e.y * w.x);
        if (all(c) || all(not(c)))
            inside = -inside;
    }
    return smoothstep(px, -px, inside * sqrt(d) - 0.012);
}

float hawk(vec2 p, float lift, float px) {
    float cover = hawkBody(p, 1.0, px);
    // Held flat and seen from a little below, the near wing shows under the body
    // and the far one over it; beating swings both the same way.
    cover = max(cover, hawkWing(p, lift - 0.24, px));
    return max(cover, hawkWing((p - vec2(0.10, 0.02)) / 0.88, lift + 0.20, px / 0.88));
}

float birdCover() {
    float cover = 0.0;
    vec2 at = (qt_TexCoord0 * vec2(0.42, 0.32) - vec2(0.34, 0.16)) * vec2(1.0, -1.0);   // x forward, y up
    if (kind > 2.5) {
        const float SIZE = 0.030;           // body length
        vec2 p = at / SIZE;
        if (abs(p.x) > 1.4 || abs(p.y) > 1.7)
            return 0.0;
        // mostly soaring, rocking a little; now and then a few slow beats
        float beating = smoothstep(0.85, 0.95, sin(birdAge * 0.37 + birdSeed));
        float lift = mix(0.03 * sin(birdAge * 0.9), 0.55 * sin(birdAge * 6.0), beating);
        return hawk(p, lift, 1.0 / (SIZE * sceneHeight));
    }
    bool skein = kind < 1.5;
    int count = skein ? 11 : 13;
    for (int i = 0; i < 13; i++) {
        if (i >= count)
            break;
        float n = float(i);
        float h = hash(vec2(n, birdSeed));
        float g = hash(vec2(birdSeed, n + 3.0));
        vec2 offset;
        float size;
        if (skein) {        // two uneven arms behind the leader
            float rank = ceil(n / 2.0);
            float arm = mod(n, 2.0) < 0.5 ? -1.0 : 1.0;
            offset = vec2(-rank * 0.042 + (h - 0.5) * 0.010, arm * rank * 0.017 + (g - 0.5) * 0.006);
            size = 0.022;       // body length
        } else {            // a shifting cloud
            offset = vec2(-h * 0.22, (g - 0.5) * 0.14);
            offset += 0.012 * vec2(sin(birdAge * 0.9 + h * 30.0), sin(birdAge * 1.3 + g * 30.0));
            size = 0.011 + 0.004 * fract(h * 7.0);
        }
        vec2 p = (at - offset) / size;
        if (abs(p.x) > 1.25 || abs(p.y) > 1.15)
            continue;
        float phase, open = 1.0;
        if (skein) {
            phase = birdAge * 9.0 + h * 6.0;
        } else {
            // small birds flap in bursts, then tuck their wings and bound
            float cycle = fract(birdAge * (0.9 + 0.3 * g) + h);
            open = smoothstep(0.0, 0.08, cycle) * smoothstep(0.72, 0.62, cycle);
            phase = birdAge * 24.0 + h * 6.0;
            p.y -= 0.35 * sin(6.2832 * cycle);
        }
        cover = max(cover, flyer(p, phase, open, skein ? 1.0 : 0.0, 1.0 / (size * sceneHeight)));
    }
    return cover;
}

void main() {
    // black, partly transparent: darkens whatever is behind
    fragColor = vec4(0.0, 0.0, 0.0, shade * birdCover()) * qt_Opacity;
}
