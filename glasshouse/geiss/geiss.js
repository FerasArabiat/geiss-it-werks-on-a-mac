/*
 * What the Geiss screen saver shows from one frame to the next: the mode and
 * its motion, the waveform, the effects, the color, and how all of it follows
 * the sound, or music it makes up itself when there is none. main.qml calls
 * feed() with each reading of the TV's sound and step() 30 or 60 times a second,
 * then hands the numbers in `frame` to the shaders.
 *
 * Ported from the Mac app (ModeMotion, SceneColor, OverlayEffects and
 * InputController), where each formula's place in Ryan Geiss's source is noted.
 *
 * Plain ES5 with no ".pragma" line and nothing of QML's, so the browser preview
 * (../preview) runs it too.
 */

var FPS = 30;                    // the original's speed, which everything here is counted in
var SMOOTH = 100;                // added to the picked option's number for the 60 fps ones
var SHAPE = 1000;                // and this many times 1-6 for the ones that keep to one shape of line
var LIGHTS = 10000;              // and this many times 1, 2 or 3 to always have the sparks, the glow or both
var SPARKS = 15;                 // at most, a frame: more only pile up into one bright spot
var MODE_MS = 550 / 30 * 1000;   // the original's 550 frames between switches
var QUIET_MS = 3000;             // this long without sound, and it makes up its own
var LISTEN_MS = 132;             // between readings of the sound: each costs the TV more than a frame's numbers
var LISTEN_QUIET_MS = 500;       // and while it makes up its own, only to notice that the TV plays again
var TEX_W = 1280, TEX_H = 720;   // the trail texture, unless resize() made it smaller

/*
 * The modes. stars: how often each is picked, as the original rated them.
 * dwindle: Diminish_Center. sparks: how dense SOLAR is. dim: how bright the colors
 * are, where not in full: 20 to 23 spread everything over the whole screen, so they
 * have fewer sparks than in the original too. chasers, solar, shade:
 * the odds, of 1000, that a visit has that effect. most: how many it can have.
 * without: the waveform styles the original kept out of it.
 */
var MODES = {
    1: { stars: 3, dwindle: 1, sparks: 800, chasers: 170, solar: 680, shade: 550, most: 2 },                          // zoom and spin
    2: { stars: 3, dwindle: 1, sparks: 35, chasers: 700, solar: 750, shade: 150, most: 3 },                           // fast zoom and spin
    3: { stars: 3, dwindle: 0.99, sparks: 60, chasers: 50, solar: 500, shade: 450, most: 2 },                         // terra-landing
    4: { stars: 3, dwindle: 0.98, sparks: 34, chasers: 450, solar: 100, shade: 150, most: 2 },                        // sphere
    5: { stars: 5, dwindle: 0.99, sparks: 60, chasers: 50, solar: 500, shade: 650, most: 2 },                         // SUPER-perspective
    6: { stars: 5, dwindle: 1, sparks: 60, chasers: 350, solar: 0, shade: 150, most: 2, without: [5] },               // vortex thingy
    7: { stars: 5, dwindle: 0.985, sparks: 65, chasers: 0, solar: 300, shade: 500, most: 2 },                         // fuzzy
    8: { stars: 5, dwindle: 0.96, sparks: 60, chasers: 100, solar: 150, shade: 150, most: 2, without: [6] },          // ripples
    9: { stars: 5, dwindle: 0.985, sparks: 50, chasers: 400, solar: 200, shade: 350, most: 2 },                       // crazy-ass feedback
    10: { stars: 3, dwindle: 1, sparks: 0, chasers: 100, solar: 0, shade: 150, most: 2 },                             // stretch
    11: { stars: 3, dwindle: 1, sparks: 750, chasers: 310, solar: 550, shade: 300, most: 3 },                         // double twist
    12: { stars: 1, dwindle: 0.915, sparks: 500, chasers: 310, solar: 0, shade: 150, most: 2, without: [4, 6] },      // sideways splitter
    13: { stars: 3, dwindle: 0.98, sparks: 34, chasers: 450, solar: 0, shade: 150, most: 2 },                         // black hole
    14: { stars: 3, dwindle: 0.98, sparks: 34, chasers: 450, solar: 0, shade: 150, most: 2, without: [3, 4] },        // split-world warp
    15: { stars: 2, dwindle: 1, sparks: 60, chasers: 0, solar: 0, shade: 150, most: 1 },                              // petals
    16: { stars: 3, dwindle: 0.98, sparks: 34, chasers: 450, solar: 100, shade: 150, most: 2 },                       // crystal ball
    17: { stars: 4, dwindle: 1, sparks: 600, chasers: 100, solar: 150, shade: 200, most: 3 },                         // horizontal tunnel
    18: { stars: 3, dwindle: 1, sparks: 600, chasers: 100, solar: 150, shade: 200, most: 3 },                         // vertical tunnel
    19: { stars: 3, dwindle: 1, sparks: 600, chasers: 100, solar: 150, shade: 200, most: 3 },                         // vortex
    20: { stars: 3, dim: 0.7, dwindle: 0.98, sparks: 100, chasers: 100, solar: 150, shade: 200, most: 3 },                      // terra II
    21: { stars: 3, dim: 0.7, dwindle: 0.98, sparks: 100, chasers: 100, solar: 150, shade: 200, most: 3 },                      // diced cube
    22: { stars: 3, dim: 0.7, dwindle: 0.98, sparks: 100, chasers: 100, solar: 150, shade: 200, most: 3 },                      // phonic rings
    23: { stars: 3, dim: 0.7, dwindle: 0.98, sparks: 100, chasers: 100, solar: 150, shade: 200, most: 3, without: [6] },        // badass phonic rings
    24: { stars: 3, dwindle: 1, sparks: 600, chasers: 100, solar: 150, shade: 200, most: 3, without: [6] },           // fast swirl
    25: { stars: 3, dwindle: 1, sparks: 600, chasers: 100, solar: 150, shade: 200, most: 3 },                         // 1/r zoom
    26: { stars: 3, dwindle: 1, sparks: 60, chasers: 350, solar: 0, shade: 150, most: 2, without: [5] }               // smooth vortex, the Mac app's own
};

// Each band's share of the waveform: music is mostly bass.
var WAVE_WEIGHT = [0.30, 0.26, 0.20, 0.14, 0.09, 0.05, 0.03, 0.02];
// And how far each moves along its cycle in a frame, in turns.
var WAVE_DRIFT = [0.07, 0.11, 0.17, 0.23, 0.31, 0.37, 0.41, 0.47];

var COLOR_F = [0.021, 0.027, 0.024, 0.029, 0.022, 0.026];

// What the shaders draw this frame.
var frame = {
    res: [TEX_W, TEX_H], center: [640, 360], rot: [1, 0], motion: [0, 0, 0, 5], fade: [1, 253, 1, 0.5],
    vortex: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
    vortexSpin: [0, 0, 0, 0, 0],
    tint: [0, 0, 0], style: 1, spin: 0,
    amp: [0, 0, 0, 0, 0, 0, 0, 0], phase: [0, 0, 0, 0, 0, 0, 0, 0],
    solar: [0, 0, 0, 0], shade: [0, 0, 0], chasers: 0, clock: 0, reach: 2
};

// What is going on, for the preview and for looking into.
var state = { mode: 5, smooth: false, madeUp: false, switches: 0, silent: true, locked: false, bpm: 0, beats: 0 };

var only = 0;                    // one mode picked in the dashboard, or 0 for all
var shape = 0;                   // one shape of line, a waveform style, or 0 for all
var lights = 0;                  // which of SOLAR (1) and SHADE (2) are always on
/*
 * How much of one of the original's frames each step is: 1 at 30 fps, about a
 * half at 60. Taken from the time between steps, so that a TV which draws 50, or
 * cannot keep up, still moves at the same speed.
 */
var part = 1;
var stepMs = 1000 / 60;
var lastStep = 0;
var unfaded = 0;                 // of a frame, since the trails last dimmed
var blank = 1;                   // steps still to draw on black: a new texture can hold anything
var pace = { ms: 0, frames: 0, near: 0, looks: 0, bad: 0, small: false, fifty: false };   // see keepUp()
var motion = null;
var startedAt = 0;
var offset = [0, 0];             // this mode's own nudge of the center
var wander = 0;                  // where the center is on its slow way round
var tick = 0;                    // the original's intframe
var clock = 0;                   // and its floatframe
var colorAt = 0;
var damp = 1;
var pulse = 0;
var glow = 0;
var effects = { solar: false, shade: false, chasers: 0 };
var bands = [0, 0, 0, 0, 0, 0, 0, 0];       // as read
var eased = [0, 0, 0, 0, 0, 0, 0, 0];       // as drawn
var level = 0;
var lastRead = 0;
var lastBeats = -1;
var beatDue = false;             // a beat came in since the last step
var grid = null;                 // the steady beat, once Glasshouse has locked on to one
var lastGridBeat = null;
var hearing = false;             // the TV is playing something
var quietSince = 0;
var song = null;                 // what is made up in silence

function u() { return Math.floor(Math.random() * 1000) * 0.001; }
function chance(perThousand) { return Math.random() * 1000 < perThousand; }
function mod(a, n) { return a - n * Math.floor(a / n); }

// The motion is rolled afresh on each visit, so no two look the same.
function rollMotion(mode) {
    // Most move half of the way; the others all of it.
    var m = { f1: 0, f2: 0, f3: 0, turn: 0, turn2: 0, damping: mode === 3 || mode === 6 || mode > 16 ? 1 : 0.5, points: [] };
    var i, angle, strength, type;
    if (mode === 1) {
        m.f1 = 0.985 - 0.12 * Math.pow(u(), 2);
        m.turn = 0.01 + 0.01 * u();
    } else if (mode === 2) {
        m.f1 = 1 + 0.02 * u();
        m.turn = 0.02 + 0.07 * u();
    } else if (mode === 3) {
        m.turn = 0.01 + 0.015 * u();
    } else if (mode === 7) {
        m.turn = 0.01 + 0.01 * u();
        m.f1 = 0.92 + 0.01 * u();
        m.f2 = 0.0006 + 0.0005 * u();
    } else if (mode === 11) {
        // Two turns and two scales, on alternate pixels.
        m.f1 = m.f2 = 1.008 + 0.008 * u();
        m.turn = 0.12 + 0.06 * u();
        m.turn2 = m.turn * 0.1;
        m.turn *= -0.6;
        m.f1 *= 0.99;
        m.f2 *= 1.01;
    } else if (mode === 15) {
        m.turn = 0.04 * u() + 0.045 * u();
        m.f1 = 2 + Math.floor(Math.random() * 5);       // petals
        m.f2 = 0.92 + 0.06 * u();
        m.f3 = 0.05 + 0.05 * u();
    } else if (mode === 5) {
        m.turn = 0.01 + 0.03 * u();
        m.f1 = 0.05 + 0.05 * u() + 0.07 * u();
        m.f2 = 0.99 - 0.01 * u() - 0.02 * u();
    } else if (mode === 8) {
        m.turn = 0.05 * u();
        m.f1 = 8 * Math.pow(u(), 4) + 1.5;
    } else if (mode === 9) {
        m.turn = 0.01 + 0.03 * u();
        m.f1 = 0.98 + 0.01 * u();
        m.f2 = 0.0009 + 0.0012 * u();
        m.f3 = 0.8 + 0.25 * u();
    } else if (mode === 13) {
        m.turn = 0.007 + 0.02 * u();
        m.f1 = 0.92 + 0.16 * u();
    } else if (mode === 6 || mode === 26) {
        m.f1 = mode === 6 ? 1 : 0.5;
        for (i = 0; i < 5; i++) {
            type = Math.floor(Math.random() * 3);       // 0 pushes, 1 and 2 swirl
            angle = Math.random() * 6.28;
            strength = type === 0 ? 1 + Math.random() * 0.8 : 0;
            m.points.push({ x: u() * frame.res[0], y: u() * frame.res[1], dx: Math.cos(angle) * strength,
                            dy: Math.sin(angle) * strength, spin: type === 0 ? 0 : (type === 1 ? 1 : -1) });
        }
    } else {
        m.turn = 0.007 + 0.02 * u();
    }
    if (Math.random() < 0.5) {
        m.turn = -m.turn;
        m.turn2 = -m.turn2;
    }
    m.turn *= 0.6;
    m.turn2 *= 0.6;
    if (mode === 24) m.turn = 0.05;
    return m;
}

function pickMode() {
    var total = 0, mode, left;
    if (only) return only;
    for (mode in MODES) if (+mode !== state.mode) total += MODES[mode].stars;
    left = Math.random() * total;
    for (mode in MODES) {
        if (+mode === state.mode) continue;
        left -= MODES[mode].stars;
        if (left < 0) return +mode;
    }
    return 5;
}

// Styles 1-6, 6 a little rarer, but for those the original kept out of the mode.
// One picked in the dashboard goes with every mode, as with the original's W key.
function pickStyle(mode) {
    var style, without = MODES[mode].without || [];
    if (shape) return shape;
    do { style = Math.floor(Math.floor(Math.random() * 17) / 3) + 1; } while (without.indexOf(style) >= 0);
    return style;
}

function rollEffects(mode) {
    var odds = MODES[mode], ease = state.silent ? 1 : 0.7, names = ["chasers", "solar", "shade"], on = [], i;
    for (i = 0; i < names.length; i++) if (chance(odds[names[i]] * ease)) on.push(names[i]);
    // In silence there is always one of the first two, or the screen would hold only a line.
    if (state.silent && on.indexOf("chasers") < 0 && on.indexOf("solar") < 0) on.unshift(odds.solar >= odds.chasers ? "solar" : "chasers");
    while (on.length > odds.most) on.pop();
    effects.solar = on.indexOf("solar") >= 0 || lights % 2 === 1;
    effects.shade = on.indexOf("shade") >= 0 || lights > 1;
    effects.chasers = on.indexOf("chasers") >= 0 ? 1 + Math.floor(Math.random() * 2) : 0;
}

function enter(mode, now) {
    state.mode = mode;
    state.switches++;
    startedAt = now;
    motion = rollMotion(mode);
    frame.style = pickStyle(mode);
    offset = [Math.random() * 60 - 30, Math.random() * 30 - 15];
    rollEffects(mode);
}

/*
 * One reading of the TV's sound, as Glasshouse's /api/audio/levels gives it,
 * or null when it could not be read. now is Date.now(), the same clock as the
 * reading's beatAt.
 */
function feed(d, now) {
    var sound = !!(d && d.ok && !d.silent);
    lastRead = now;
    if (sound !== hearing) {
        // From the TV's sound to a made-up one or back: the beats start afresh.
        hearing = sound;
        quietSince = now;
        grid = null;
        lastGridBeat = null;
    }
    // While it makes up its own, a reading of silence is nothing new.
    if (sound || !state.madeUp) hear(d, now);
    if (sound) state.madeUp = false;
}

// How long to wait before the next reading.
function listenMs() { return state.madeUp ? LISTEN_QUIET_MS : LISTEN_MS; }

/*
 * Made-up music, for when nothing plays: a reading of the same kind, worked out
 * from the time. Each song has its own tempo and patterns, and goes through a
 * lighter opening, a full part, a break without the kick and a full part again,
 * eight bars each.
 */
var KICKS = ["x...x...x...x...", "x.....x.x.......", "x..x....x.x.....", "x...x...x...x.x."];
var SNARES = ["....x.......x...", "....x.......x..x", "........x......."];
var HATS = ["..x...x...x...x.", "x.x.x.x.x.x.x.x.", "x.xxx.x.x.xxx.x."];
var BASSES = ["x..x..x.x..x..x.", "x.x...x...x.x...", "..x...x...x...x."];
var TUNES = ["x..x..x...x..x..", "x...x..x..x...x.", "x.....x...x....."];
var SONG_PARTS = [
    { kick: 0.85, snare: 0.4, hat: 0.8, bass: 0.9, tune: 0.7, pad: 0.8 },
    { kick: 1, snare: 1, hat: 1, bass: 1, tune: 0.9, pad: 0.6 },
    { kick: 0.3, snare: 0.5, hat: 0.8, bass: 0.8, tune: 1, pad: 1 },
    { kick: 1, snare: 1, hat: 1, bass: 1, tune: 1, pad: 0.8 }
];

function pickOf(list) { return list[Math.floor(Math.random() * list.length)]; }

function compose(now) {
    var notes = [], i;
    for (i = 0; i < 16; i++) notes.push(0.55 + 0.45 * Math.random());
    song = { at: now, period: 60000 / (88 + Math.random() * 44), kick: pickOf(KICKS), snare: pickOf(SNARES), hat: pickOf(HATS),
             bass: pickOf(BASSES), tune: pickOf(TUNES), notes: notes, lean: Math.random() * 6 };
}

// How loud an instrument still is: its last note, dying away. at is in sixteenths.
function ringing(pattern, at, fade) {
    var now = Math.floor(at), back;
    for (back = 0; back < 16; back++) {
        if (pattern.charAt(mod(now - back, 16)) === "x") return Math.exp(-(at - now + back) / 4 * fade);
    }
    return 0;
}

function imagine(now) {
    var beats, bar, piece, at, kick, snare, hat, bass, tune, pad, note;
    if (!song || now < song.at || now - song.at >= song.period * 4 * 8 * SONG_PARTS.length) compose(now);
    beats = (now - song.at) / song.period;
    bar = Math.floor(beats / 4);
    piece = SONG_PARTS[Math.floor(bar / 8)];
    at = beats * 4;
    note = song.notes[mod(Math.floor(at / 2), 16)];
    kick = piece.kick * ringing(song.kick, at, 4.5);
    snare = piece.snare * ringing(song.snare, at, 5.5);
    // The hats rise through the last bar of each piece, into the next.
    hat = piece.hat * ringing(song.hat, at, 8) * (bar % 8 === 7 ? 0.8 + 0.4 * (beats / 4 - bar) : 0.8);
    bass = piece.bass * ringing(song.bass, at, 2.2) * note;
    tune = piece.tune * ringing(song.tune, at, 2.8) * song.notes[mod(Math.floor(at / 3) + 5, 16)];
    pad = piece.pad * (0.5 + 0.5 * Math.sin(beats * 0.39 + song.lean));
    function most(v) { return Math.min(1, v); }
    return {
        // As strong in every band as the radio is: recorded music averages 0.3 to 0.7.
        ok: true, silent: false, level: most(0.28 + 0.45 * kick + 0.2 * snare + 0.2 * bass + 0.12 * pad + 0.1 * tune),
        bands: [most(kick + 0.25 * bass), most(0.1 + 0.7 * kick + 0.6 * bass), most(0.15 + 0.2 * kick + 0.8 * bass + 0.3 * pad),
                most(0.2 + 0.7 * snare + 0.4 * pad + 0.3 * bass), most(0.2 + 0.8 * tune + 0.4 * pad), most(0.2 + 0.8 * tune + 0.5 * snare),
                most(0.2 + 0.6 * snare + 0.7 * hat + 0.3 * tune), most(0.15 + 0.9 * hat + 0.3 * snare)],
        music: { locked: true, periodMs: song.period, beatAt: song.at + Math.floor(beats) * song.period, beatIndex: Math.floor(beats), downbeatIndex: 0 }
    };
}

// Takes a reading in, whether of the TV or made up.
function hear(d, now) {
    var ok = !!(d && d.ok), m = ok ? d.music : null, i;
    state.silent = !ok || !!d.silent;
    level = state.silent ? 0 : (d.level || 0);
    for (i = 0; i < 8; i++) bands[i] = state.silent || !d.bands ? 0 : (d.bands[i] || 0);

    if (ok && typeof d.beats === "number") {
        if (lastBeats >= 0 && d.beats > lastBeats && !state.silent) beatDue = true;
        lastBeats = d.beats;
    }
    if (m && m.locked && m.periodMs > 0 && !state.silent) {
        // A new tempo or a new count starts the beats afresh.
        if (!grid || Math.abs(m.periodMs - grid.period) > grid.period * 0.1) lastGridBeat = null;
        grid = { at: m.beatAt, period: m.periodMs, index: m.beatIndex, down: m.downbeatIndex };
        state.bpm = 60000 / m.periodMs;
    } else {
        grid = null;
        lastGridBeat = null;
        state.bpm = 0;
    }
    state.locked = !!grid;
}

// Whether a beat falls in this step: 0 for none, 1 for a beat, 2 for the first of a bar.
function beatNow(now) {
    var due = beatDue, n, was;
    beatDue = false;
    if (!grid) return due ? 1 : 0;
    n = grid.index + Math.floor((now - grid.at) / grid.period);
    was = lastGridBeat;
    lastGridBeat = n;
    // Each reading can put the count one back or forward: only a new beat counts.
    if (was === null || n <= was) { if (was !== null && was - n < 4) lastGridBeat = was; return 0; }
    return mod(n - grid.down, 4) === 0 ? 2 : 1;
}

// The scene's color, drifting: each channel two slow waves, never quite together.
function color(t, base) {
    var f = 7 * Math.sin(t * 0.006 + 59) + 5 * Math.cos(t * 0.0077 + 17), g = COLOR_F;
    function channel(a, pa, b, pb) {
        var v = base * 1.07 * (1 + 0.55 * Math.sin(t * g[a] + pa)) * (1 + 0.5 * Math.cos(t * g[b] + pb));
        return Math.max(0, Math.min(1, v));
    }
    return [channel(0, 10 - f, 1, 37 + f), channel(2, 32 + f, 3, 16 - f), channel(4, 87 - f, 5, 25 + f)];
}

// picked is the dashboard's option: a mode or 0 for all, plus SMOOTH for 60 fps,
// plus SHAPE times the number of the only waveform style to draw, plus LIGHTS
// times the lights to keep on.
function begin(now, picked) {
    lights = Math.floor(picked / LIGHTS) % 4;
    shape = Math.floor(picked % LIGHTS / SHAPE) % 7;
    picked %= SHAPE;
    state.smooth = picked >= SMOOTH;
    only = MODES[picked % SMOOTH] ? picked % SMOOTH : 0;
    part = state.smooth ? 0.5 : 1;
    stepMs = 1000 / 60;
    lastStep = 0;
    unfaded = 0;
    blank = 1;
    pace.looks = pace.bad = 0;
    pace.small = pace.fifty = false;
    pace.ms = -500;
    pace.frames = pace.near = 0;
    // A random start, so no two runs light the same pixels in the same order.
    wander = Math.random() * 1000;
    colorAt = Math.random() * 100000;
    clock = Math.random() * 40000;
    tick = Math.random() * 10000;
    for (var i = 0; i < 8; i++) frame.phase[i] = Math.random() * 6.2832;
    hearing = false;
    state.madeUp = false;
    quietSince = now - QUIET_MS + 1000;
    state.mode = 0;
    enter(pickMode(), now);
}

// Goes on in a trail texture of another size, from black.
function resize(w, h) {
    var i, by = w / frame.res[0];
    for (i = 0; motion && i < motion.points.length; i++) {
        motion.points[i].x *= by;
        motion.points[i].y *= by;
    }
    frame.res = [w, h];
    blank = 1;
    pace.ms = -500;
    pace.frames = pace.near = 0;
}

/*
 * What to change to keep an even pace at 60 fps, asked with the time each frame
 * took: "" for nothing, "smaller" or "larger" for the trail texture, or "halve"
 * for a picture on every second refresh.
 *
 * Looks at two seconds at a time, after half a second to settle. On average a
 * frame may take a little over a sixtieth: at 20 ms every fifth picture or so
 * stays up twice as long as the others, and the motion hurries and holds back.
 * Only a screen that itself runs at 50 is even at 20 ms. That shows by a smaller
 * texture being no faster, and then the larger one comes back.
 */
function keepUp(ms) {
    var mean, fits, fifty;
    pace.ms += ms;
    if (pace.ms <= 0) return "";
    pace.frames++;
    if (Math.abs(ms - 20) <= 2) pace.near++;
    if (pace.ms < 2000) return "";
    mean = pace.ms / pace.frames;
    fifty = Math.abs(mean - 20) < 0.4 && pace.near > pace.frames * 0.9;
    fits = mean < 17.5 || (pace.fifty && fifty);
    pace.ms = pace.frames = pace.near = 0;
    pace.looks++;
    if (fits) { pace.bad = 0; return ""; }
    if (pace.small && fifty && !pace.fifty) {
        pace.fifty = true;
        pace.small = false;
        return "larger";
    }
    // At first one bad look is enough. Later on it takes two in a row, as the TV may only have been busy.
    if (++pace.bad < 2 && pace.looks > 4) return "";
    pace.bad = 0;
    if (pace.small) return "halve";
    pace.small = true;
    return "smaller";
}

// What an easing of `rate` for each of the original's frames comes to in this step.
function ease(rate) { return part === 1 ? rate : 1 - Math.pow(1 - rate, part); }

function step(now) {
    var i, beat, ready, quiet, target, loud, t, density, want;
    // Readings have stopped: treat it as silence rather than hold the last one.
    if (now - lastRead > 2000 && hearing) feed(null, now);
    if (!hearing && now - quietSince > QUIET_MS) {
        if (!state.madeUp) song = null;
        state.madeUp = true;
        hear(imagine(now), now);
    }
    if (state.smooth) {
        if (lastStep) stepMs += (Math.max(8, Math.min(42, now - lastStep)) - stepMs) * 0.05;
        lastStep = now;
        part = stepMs * FPS / 1000;
        // Exactly a half at 60, so that the trails dim on every other frame.
        if (Math.abs(part - 0.5) < 0.03) part = 0.5;
        else if (Math.abs(part - 1) < 0.03) part = 1;
    }
    quiet = state.silent;
    beat = quiet ? 0 : beatNow(now);
    if (beat) state.beats++;

    // On to the next mode: on the first beat of a bar where the tempo is known,
    // on any beat where it is not, at once in silence, and in the end anyway.
    ready = now - startedAt - MODE_MS;
    if (ready >= 0 && (quiet || beat === 2 || (beat === 1 && !grid) || ready >= MODE_MS)) enter(pickMode(), now);

    tick += part;
    clock += 1.6 * part;
    colorAt += part;
    wander += part / FPS;

    // The beat: a brighter line, and the zoom held back for a moment.
    pulse = beat ? 1 : pulse * (1 - ease(0.28));
    damp += ((beat ? 0.85 : 1) - damp) * ease(0.15);

    // In the first seconds of silence, a slow swell in place of music.
    glow += ((quiet ? 0.5 + 0.12 * Math.sin(wander * 0.7) : Math.max(0.05, Math.min(1, level * 1.1))) - glow) * ease(quiet ? 0.04 : 0.45);
    for (i = 0; i < 8; i++) {
        target = quiet ? 0.34 * (0.5 + 0.5 * Math.sin(wander * (0.31 + i * 0.13) + i * 1.9)) : bands[i];
        // Quick to rise, slower to fall.
        want = target > eased[i] ? 0.5 : 0.25;
        eased[i] += (target - eased[i]) * ease(quiet ? 0.05 : want);
        frame.amp[i] = eased[i] * WAVE_WEIGHT[i] * (quiet ? 1 : 0.35 + 0.65 * glow);
        frame.phase[i] = mod(frame.phase[i] + 6.2831853 * part * (WAVE_DRIFT[i] * (quiet ? 0.35 : 1) + (quiet ? 0 : (Math.random() - 0.5) * 0.06)), 6.2831853);
    }

    // The zoom's center goes slowly round most of the screen: it is the brightest
    // place, and an OLED should not have it in one spot for hours.
    t = wander * 6.2831853;
    frame.center[0] = frame.res[0] / 2 + (offset[0] + 130 * Math.sin(t / 233) + 40 * Math.sin(t / 89)) * frame.res[0] / 640;
    frame.center[1] = frame.res[1] / 2 + (offset[1] + 62 * Math.sin(t / 181 + 1) + 20 * Math.sin(t / 71)) * frame.res[0] / 640;

    frame.rot[0] = Math.cos(motion.turn);
    frame.rot[1] = Math.sin(motion.turn);
    frame.motion = [motion.f1, motion.f2, motion.f3, state.mode];
    // Each step goes its part of the way. The trails dim once for each of the
    // original's frames, whole: half a step of dimming would round away in 8 bits.
    unfaded += part;
    // The sideways splitter's go a little faster.
    want = MODES[state.mode].dwindle;
    frame.fade = [damp * motion.damping * part, unfaded > 0.999 ? (state.mode === 12 ? 247 : 253) : 0,
                  part === 1 ? want : Math.pow(want, part), 640 / TEX_W];
    if (unfaded > 0.999) unfaded = Math.min(1, unfaded - 1);
    if (blank > 0) { blank--; frame.fade[1] = -1; }
    if (state.mode === 11) frame.vortex[0] = [Math.cos(motion.turn2), Math.sin(motion.turn2), 0, 0];
    for (i = 0; i < motion.points.length; i++) {
        var p = motion.points[i];
        frame.vortex[i] = [p.x, p.y, p.dx, p.dy];
        frame.vortexSpin[i] = p.spin;
    }

    loud = glow * (0.55 + 0.45 * pulse) * (MODES[state.mode].dim || 1);
    frame.tint = color(colorAt, loud);
    frame.spin = Math.sin(tick * 0.01);

    if (effects.solar) {
        // Where the original has none, as many as in most modes.
        density = MODES[state.mode].sparks || 60;
        density = (3 + density * 1.6 + density * 0.43 * (Math.sin(tick * 0.05) + Math.sin(tick * 0.038 + 1))) * 0.05;
        frame.solar = [Math.floor(Math.min(SPARKS, density) * part + Math.random()), Math.random(), Math.random(), Math.random()];
    } else {
        frame.solar = [0, Math.random(), Math.random(), Math.random()];
    }
    frame.shade = effects.shade ? [
        3.1 * Math.cos(clock * 0.112) + 4.2 * Math.cos(clock * 0.137),
        2.6 * Math.cos(clock * 0.124) + 3.7 * Math.cos(clock * 0.146),
        (0.6 + 0.4 * Math.sin(clock * 0.11)) * 0.25 * part
    ] : [0, 0, 0];
    frame.chasers = effects.chasers;
    // The path's periods have no common length worth waiting for: it only has to stay precise.
    frame.clock = mod(clock, 40000);
    frame.reach = 2 * part;
}
