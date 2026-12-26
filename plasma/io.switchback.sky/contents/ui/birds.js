.pragma library

// Kinds of flypast. 0 is an empty sky.
const SKEIN = 1;    // geese in a V, during migration
const FLOCK = 2;    // a loose party of small birds
const HAWK = 3;     // one soaring bird of prey

// Seconds until the next flypast: several minutes, never regular.
function wait() {
    return 240 + Math.random() * 660;
}

function start(ms) {
    const month = new Date(ms).getMonth();
    const migrating = (month >= 2 && month <= 3) || (month >= 8 && month <= 10);
    const kind = Math.random() < 0.3 ? HAWK : migrating && Math.random() < 0.5 ? SKEIN : FLOCK;
    return {
        kind: kind,
        age: 0,
        duration: kind === HAWK ? 70 : kind === SKEIN ? 55 : 32,
        heading: Math.random() < 0.5 ? -1 : 1,
        height: 0.14 + Math.random() * 0.32,
        seed: Math.random() * 100
    };
}

// Screen position of the head of the flock, as fractions.
function position(flight, age) {
    // Far enough off both edges that the whole flock enters and leaves unseen
    const along = -0.3 + 1.6 * age / flight.duration;
    return {
        x: flight.heading > 0 ? along : 1 - along,
        // a hawk rises and sinks on the air as it goes
        y: flight.height - 0.05 * (age / flight.duration - 0.5)
           + (flight.kind === HAWK ? 0.025 * Math.sin(age * 0.3 + flight.seed) : 0)
    };
}
