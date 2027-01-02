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
var LIGHTS = 10000;              // and this many times 1 for the sparks, 2 the glow and 4 the grid to always have them
var SUN = 5;                     // how long mode 1's burst of sparks lasts, in the original's frames
var SPARKS = 15;                 // at most, a frame: more only pile up into one bright spot
var MODE_MS = 550 / 30 * 1000;   // the original's 550 frames between switches
var QUIET_MS = 3000;             // this long without sound, and it makes up its own
var LISTEN_MS = 132;             // between readings of the sound: each costs the TV more than a frame's numbers
var LISTEN_QUIET_MS = 500;       // and while it makes up its own, only to notice that the TV plays again
var TEX_W = 1280, TEX_H = 720;   // the trail texture, unless resize() made it smaller
var PALETTE = ["ff7700", "0088ff", "ff2266", "00ee44"];   // what saver.json's color settings start at

/*
 * The modes. stars: how often each is picked, as the original rated them.
 * dwindle: Diminish_Center. sparks: how dense SOLAR is. chasers to atoms: the odds,
 * of 1000, that a visit has that effect. most: how many it can have.
 *
 * And for some, without: the waveform styles the original kept out of it, and dim:
 * how bright the colors are, where not in full. 20 to 23 spread everything over the
 * whole screen, so they have fewer sparks than in the original too.
 */
function traits(stars, dwindle, sparks, chasers, solar, shade, bar, dots, grid, atoms, most, without, dim) {
    return { stars: stars, dwindle: dwindle, sparks: sparks, chasers: chasers, solar: solar, shade: shade, bar: bar,
             dots: dots, grid: grid, atoms: atoms, most: most, without: without || [], dim: dim || 1 };
}
var MODES = {
    //        stars dwindle sparks chasers solar shade bar dots grid atoms most without dim
    1:  traits(    3,      1,   800,    170,  680,  550, 370, 230,  12,  221,   2),               // zoom and spin
    2:  traits(    3,      1,    35,    700,  750,  150, 720, 900,   8,    0,   5),               // fast zoom and spin
    3:  traits(    3,   0.99,    60,     50,  500,  450, 320, 320,  18,    0,   2),               // terra-landing
    4:  traits(    3,   0.98,    34,    450,  100,  150, 320, 320,  38,    0,   2),               // sphere
    5:  traits(    5,   0.99,    60,     50,  500,  650, 570, 320,  23,  234,   2),               // SUPER-perspective
    6:  traits(    5,      1,    60,    350,    0,  150, 340, 420,   8,    0,   2, [5]),          // vortex thingy
    7:  traits(    5,  0.985,    65,      0,  300,  500, 420, 220,   8,  780,   2),               // fuzzy
    8:  traits(    5,   0.96,    60,    100,  150,  150, 370, 370,  33,    0,   2, [6]),          // ripples
    9:  traits(    5,  0.985,    50,    400,  200,  350, 420, 270,   8,  130,   2),               // crazy-ass feedback
    10: traits(    3,      1,     0,    100,    0,  150, 240, 300,   8,  104,   2),               // stretch
    11: traits(    3,      1,   750,    310,  550,  300, 420, 450,  18,  429,   4),               // double twist
    12: traits(    1,  0.915,   500,    310,    0,  150, 420, 450,   8,  429,   2, [4, 6]),       // sideways splitter
    13: traits(    3,   0.98,    34,    450,    0,  150, 220, 320,  38,    0,   2),               // black hole
    14: traits(    3,   0.98,    34,    450,    0,  150, 220, 320,  38,    0,   2, [3, 4]),       // split-world warp
    15: traits(    2,      1,    60,      0,    0,  150, 220, 220,   8,  260,   1),               // petals
    16: traits(    3,   0.98,    34,    450,  100,  150, 320, 320,  38,    0,   2),               // crystal ball
    17: traits(    4,      1,   600,    100,  150,  200, 370, 370,  20,    0,   3),               // horizontal tunnel
    18: traits(    3,      1,   600,    100,  150,  200, 370, 370,  20,    0,   3),               // vertical tunnel
    19: traits(    3,      1,   600,    100,  150,  200, 370, 370,  20,    0,   3),               // vortex
    20: traits(    3,   0.98,   100,    100,  150,  200, 370, 370,  20,    0,   3, [], 0.7),      // terra II
    21: traits(    3,   0.98,   100,    100,  150,  200, 370, 370,  20,    0,   3, [], 0.7),      // diced cube
    22: traits(    3,   0.98,   100,    100,  150,  200, 370, 370,  20,    0,   3, [], 0.7),      // phonic rings
    23: traits(    3,   0.98,   100,    100,  150,  200, 370, 370,  20,    0,   3, [6], 0.7),     // badass phonic rings
    24: traits(    3,      1,   600,    100,  150,  200, 370, 370,  20,    0,   3, [6]),          // fast swirl
    25: traits(    3,      1,   600,    100,  150,  200, 370, 370,  20,    0,   3),               // 1/r zoom
    26: traits(    3,      1,    60,    350,    0,  150, 340, 420,   8,    0,   2, [5])           // smooth vortex, the Mac app's own
};

// Each band's share of the waveform: music is mostly bass.
var WAVE_WEIGHT = [0.30, 0.26, 0.20, 0.14, 0.09, 0.05, 0.03, 0.02];
// And how far each moves along its cycle in a frame, in turns.
var WAVE_DRIFT = [0.07, 0.11, 0.17, 0.23, 0.31, 0.37, 0.41, 0.47];

var COLOR_TURN = 6 * FPS;        // how long each picked color has, in the original's frames
var COLOR_F = [0.021, 0.027, 0.024, 0.029, 0.022, 0.026];

// What the shaders draw this frame.
var frame = {
    res: [TEX_W, TEX_H], center: [640, 360], rot: [1, 0, 0, 0], motion: [0, 0, 0, 5], fade: [1, 253, 1, 0.5],
    vortex: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
    vortexSpin: [0, 0, 0, 0, 0],
    tint: [0, 0, 0], style: 1, spin: 0,
    amp: [0, 0, 0, 0, 0, 0, 0, 0], phase: [0, 0, 0, 0, 0, 0, 0, 0],
    solar: [0, 0, 0, 0], shade: [0, 0, 0], chasers: 0, clock: 0, reach: 2,
    grid: [0, 0, 0, 0], dots: [0, 0, 0, 0], bar: [0, 0, 0, 0], atoms: [0, 0, 0, 0], atomTint: [0, 0, 0]
};

// What is going on, for the preview and for looking into.
var state = { mode: 5, smooth: false, madeUp: false, switches: 0, silent: true, locked: false, bpm: 0, beats: 0 };

var only = [];                   // the modes to keep to, or none for all of them
var shapes = [];                 // and the shapes of line, which are waveform styles
var colors = [];                 // the colors to keep to, brightest channel 1, or none for all of them
var ringSize = 0;                // ripples' rings: 1 wide, 2 medium, 3 tight, or 0 for any
var ringSpin = 0;                // and their turn: 1 none, 2 and 3 slow, 4 and 5 fast, the even ones to the left
var zoomed = 0;                  // mode 1's zoom: 1 gentle, 2 medium, 3 strong, or 0 for any
var spread = 0;                  // mode 9's: 1 tight, 2 medium, 3 wide
var petals = 0;                  // mode 15's: 2 to 6
var colorPace = 1;               // how fast the colors change, 1 being the original's speed
var ownColors = false;           // the sparks, the glow, BAR and DOTS in red, green and blue, not the scene's color
var lights = 0;                  // which of SOLAR (1), SHADE (2) and GRID (4) are always on
/*
 * How much of one of the original's frames each step is: 1 at 30 fps, about a
 * half at 60. Taken from the time between steps, so that a TV which cannot keep up,
 * or whose screen runs at 50 Hz and shows 50 or 25 a second, still moves at the
 * same speed.
 */
var part = 1;
var stepMs = 1000 / FPS;
var lastStep = 0;
var unfaded = 0;                 // of a frame, since the trails last dimmed
var blank = 1;                   // steps still to draw on black: a new texture can hold anything
var pace = { ms: 0, times: [], bad: 0, small: false, refresh: 1000 / 60 };   // see keepUp()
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
var effects = { solar: false, shade: false, chasers: 0, bar: false, dots: false, grid: false, atoms: false };
var gridWay = 1;                 // which way GRID slides
var sliding = false;             // the whole picture drifts, another way on each beat
var slide = [0, 0];              // by how much in each of the original's frames, in its pixels
var sun = 0;                     // of the original's frames, how many mode 1's burst goes on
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
        if (zoomed) m.f1 = [0.97, 0.92, 0.865][zoomed - 1] + 0.015 * u();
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
        m.f1 = petals || 2 + Math.floor(Math.random() * 5);
        m.f2 = 0.92 + 0.06 * u();
        m.f3 = 0.05 + 0.05 * u();
    } else if (mode === 5) {
        m.turn = 0.01 + 0.03 * u();
        m.f1 = 0.05 + 0.05 * u() + 0.07 * u();
        m.f2 = 0.99 - 0.01 * u() - 0.02 * u();
        // A steeper curve after a mode that had the atoms. The new effects are not rolled yet.
        m.f3 = effects.atoms ? 1 : 0;
    } else if (mode === 8) {
        m.turn = 0.05 * u();
        m.f1 = 8 * Math.pow(u(), 4) + 1.5;
        if (ringSize) m.f1 = [1.5, 3.4, 7.5][ringSize - 1] + [0.6, 1.2, 2][ringSize - 1] * u();
    } else if (mode === 9) {
        m.turn = 0.01 + 0.03 * u();
        m.f1 = 0.98 + 0.01 * u();
        m.f2 = 0.0009 + 0.0012 * u();
        m.f3 = 0.8 + 0.25 * u();
        if (spread) m.f3 = [1, 0.9, 0.8][spread - 1] + 0.05 * u();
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
    if (mode === 8 && ringSpin) m.turn = ringSpin === 1 ? 0 : (ringSpin < 4 ? 0.007 : 0.026) * (0.85 + 0.3 * u()) * (ringSpin % 2 ? -1 : 1);
    return m;
}

function pickMode() {
    var total = 0, from = [], mode, left, i;
    if (only.length === 1) return only[0];
    for (mode in MODES) if (+mode !== state.mode && (!only.length || only.indexOf(+mode) >= 0)) from.push(+mode);
    for (i = 0; i < from.length; i++) total += MODES[from[i]].stars;
    left = Math.random() * total;
    for (i = 0; i < from.length; i++) {
        left -= MODES[from[i]].stars;
        if (left < 0) return from[i];
    }
    return from[0];
}

// Styles 1-6, 6 a little rarer, but for those the original kept out of the mode.
// Where only such ones were asked for they go with it after all, as with its W key.
function pickStyle(mode) {
    var style, without = MODES[mode].without;
    var wanted = shapes.filter(function (s) { return without.indexOf(s) < 0; });
    if (shapes.length) return pickOf(wanted.length ? wanted : shapes);
    do { style = Math.floor(Math.floor(Math.random() * 17) / 3) + 1; } while (without.indexOf(style) >= 0);
    return style;
}

function rollEffects(mode) {
    var odds = MODES[mode], ease = state.silent ? 1 : 0.7, on = [], i;
    var names = ["chasers", "solar", "shade", "bar", "dots", "grid", "atoms"];
    for (i = 0; i < names.length; i++) if (chance(odds[names[i]] * ease)) on.push(names[i]);
    // In silence there is always one of the first two, or the screen would hold only a line.
    if (state.silent && on.indexOf("chasers") < 0 && on.indexOf("solar") < 0) on.unshift(odds.solar >= odds.chasers ? "solar" : "chasers");
    while (on.length > odds.most) on.splice(Math.floor(Math.random() * on.length), 1);
    for (i = 1; i < names.length; i++) effects[names[i]] = on.indexOf(names[i]) >= 0;
    effects.chasers = on.indexOf("chasers") >= 0 ? 1 + Math.floor(Math.random() * 2) : 0;
    // The original turned its heavy bar off for the grid. One that is always on would never let it in.
    if (effects.grid) effects.bar = false;
    if (lights & 1) effects.solar = true;
    if (lights & 2) effects.shade = true;
    if (lights & 4) effects.grid = true;
    gridWay = Math.random() < 0.5 ? 1 : -1;
    sliding = chance(330);
    slide = [0, 0];
    sun = mode === 1 && Math.random() < 0.5 ? SUN : 0;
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

/*
 * The scene's color where some were picked: the only one, or each for six seconds,
 * the last quarter on the way to the next, as halfway between two is often gray. Never above a half, which the TV is shown twice as
 * bright: past that its strongest part is cut off, and orange turns yellow.
 */
function pickedColor(t, base) {
    var at = t / COLOR_TURN, n = Math.floor(at), way = at - n, i, mixed = [], high, most;
    var from = colors[mod(n, colors.length)], to = colors[mod(n + 1, colors.length)];
    way = Math.max(0, way * 4 - 3);
    way = way * way * (3 - 2 * way);
    for (i = 0; i < 3; i++) mixed.push(from[i] + (to[i] - from[i]) * way);
    high = Math.max(mixed[0], mixed[1], mixed[2]);
    // White is all three at once, and would glare.
    most = Math.min(0.5, 0.12 + base * 0.9) * (1 - 0.3 * Math.min(mixed[0], mixed[1], mixed[2]) / high);
    return mixed.map(function (c) { return c / high * most; });
}

// "f80" or "ff8800" to what pickedColor() mixes: how much of red, green and blue.
function readColor(hex) {
    var digits = /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex) ? hex.length / 3 : 0, rgb = [0, 1, 2], high;
    rgb = rgb.map(function (i) { return digits ? parseInt(hex.substr(i * digits, digits), 16) : 0; });
    high = Math.max(rgb[0], rgb[1], rgb[2]);
    return high ? rgb.map(function (c) { return c / high; }) : null;
}

// The scene's color, drifting: each channel two slow waves, never quite together.
function color(t, base) {
    if (colors.length) return pickedColor(t, base);
    var f = 7 * Math.sin(t * 0.006 + 59) + 5 * Math.cos(t * 0.0077 + 17), g = COLOR_F;
    function channel(a, pa, b, pb) {
        var v = base * 1.07 * (1 + 0.55 * Math.sin(t * g[a] + pa)) * (1 + 0.5 * Math.cos(t * g[b] + pb));
        return Math.max(0, Math.min(1, v));
    }
    return [channel(0, 10 - f, 1, 37 + f), channel(2, 32 + f, 3, 16 - f), channel(4, 87 - f, 5, 25 + f)];
}

// The atoms' own color, drifting apart from the scene's.
function atomColor(t, strength) {
    if (colors.length && !ownColors) return pickedColor(t, strength * 0.5);
    var f = 7 * Math.sin(t * 0.007 + 29) + 5 * Math.cos(t * 0.0057 + 27), g = COLOR_F;
    function channel(a, pa, b, pb) { return strength * (0.5 + 0.25 * Math.sin(t * g[a] + pa) + 0.25 * Math.cos(t * g[b] + pb)); }
    return [channel(2, 57 - f, 5, 35 + f), channel(1, 42 + f, 4, 26 - f), channel(0, 20 - f, 3, 17 + f)];
}

/*
 * picked is the option's value: a mode or 0 for all, plus SMOOTH for 60 fps, plus
 * SHAPE times the only waveform style to draw, plus LIGHTS times the lights to keep
 * on. The mixer page can ask for several modes and styles, listed after it, and then
 * for the size and spin of ripples' rings, and the colors: as in
 * "70100.8.17-2.5-1.4-f80.08f", modes 8 and 17 with styles 2 and 5, in 8 wide rings
 * turning fast to the left, and all of it between orange and blue.
 *
 * The settings in saver.json that were changed from what the option starts at follow
 * it, as in "0&modes=5,8&sparks=1", and so do those of a mix that have no place in it.
 * An empty list is all of them. Of two for the same setting the last counts.
 */
function read(picked) {
    var pairs = String(picked).split("&"), lists = pairs.shift().split("-");
    var modes = lists[0].split(".").map(Number), number = modes.shift() || 0;
    var styles = (lists[1] || "").split(".").map(Number), rings = (lists[2] || "").split(".").map(Number);
    var hex = (lists[3] || "").split(".").filter(readColor), many = hex.length, set = {};
    pairs.forEach(function (pair) { set[pair.split("=")[0]] = pair.split("=")[1]; });
    // A setting's number where it was changed to one it can have, or else the option's.
    function either(key, most, own) { return /^\d+$/.test(set[key]) && +set[key] <= most ? +set[key] : own; }

    state.smooth = !!either("smooth", 1, number % SHAPE >= SMOOTH ? 1 : 0);
    if (set.modes !== undefined) modes = set.modes.split(",").map(Number); else modes.push(number % SMOOTH);
    only = modes.filter(function (m) { return MODES[m]; });
    if (set.waves !== undefined) styles = set.waves.split(",").map(Number); else styles.push(Math.floor(number % LIGHTS / SHAPE));
    shapes = styles.filter(function (s) { return s >= 1 && s <= 6; });
    lights = Math.floor(number / LIGHTS) % 8;
    ["sparks", "glow", "grid"].forEach(function (key, i) {
        var bit = 1 << i;
        lights = lights & ~bit | (either(key, 1, lights & bit ? 1 : 0) ? bit : 0);
    });
    ringSize = either("rings", 3, rings[0] >= 1 && rings[0] <= 3 ? Math.floor(rings[0]) : 0);
    ringSpin = either("spin", 5, rings[1] >= 1 && rings[1] <= 5 ? Math.floor(rings[1]) : 0);
    zoomed = either("zoom", 3, 0);
    spread = either("spread", 3, 0);
    petals = either("petals", 6, 0);
    if (petals < 2) petals = 0;
    ownColors = !!either("rgb", 1, 0);
    colorPace = [1, 0.5, 2][either("colorspeed", 2, 0)];
    colors = PALETTE.map(function (own, i) {
        return readColor(set["color" + (i + 1)]) || readColor(hex[i]) || readColor(own);
    }).slice(0, either("colors", 4, many));
}

function begin(now, picked) {
    read(picked);
    part = state.smooth ? 0.5 : 1;
    stepMs = part * 1000 / FPS;
    lastStep = 0;
    unfaded = 0;
    blank = 1;
    pace.small = false;
    settle();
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

// What is asked of a mode's motion, where it has something to ask for.
function wanted(mode) {
    return String(mode === 1 ? zoomed : mode === 8 ? [ringSize, ringSpin] : mode === 9 ? spread : mode === 15 ? petals : 0);
}

/*
 * The settings were changed while it runs. The picture goes on: only what no longer
 * fits is picked again, and what was just asked for shows at once.
 */
function change(now, picked) {
    var before = { smooth: state.smooth, lights: lights, wanted: wanted(state.mode), colors: colors }, fresh;
    read(picked);
    if (state.smooth !== before.smooth) {
        part = state.smooth ? 0.5 : 1;
        stepMs = part * 1000 / FPS;
        lastStep = 0;
        settle();
    }
    // To the color that is new, at the start of its turn.
    fresh = colors.map(function (c, i) { return !before.colors[i] || String(c) !== String(before.colors[i]); }).indexOf(true);
    if (fresh >= 0) colorAt = fresh * COLOR_TURN;
    if (only.length && only.indexOf(state.mode) < 0) return enter(pickMode(), now);
    if (before.wanted !== wanted(state.mode)) motion = rollMotion(state.mode);
    if (shapes.length && shapes.indexOf(frame.style) < 0) frame.style = pickStyle(state.mode);
    ["solar", "shade", "grid"].forEach(function (name, i) {
        if ((lights ^ before.lights) & 1 << i) effects[name] = !!(lights & 1 << i);
    });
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
    settle();
}

// Starts timing afresh, once what has just changed has settled.
function settle() {
    pace.ms = -1500;
    pace.times = [];
    pace.bad = 0;
}

/*
 * What to change to keep an even pace at 60 fps, asked with the time each frame
 * took: "" for nothing, "smaller" for the trail texture, or "halve" for a picture
 * on every second refresh.
 *
 * Looks at two seconds at a time, after one and a half to settle. The screen itself
 * can run at 60, 50 or 48, which a TV changes with what it last showed: nearly all
 * frames then take the same time, one refresh. A TV that is too slow shows some
 * pictures twice as long as others, and the motion hurries and holds back. One late
 * frame in ten is let go, and it takes three bad looks in a row, as the TV may only
 * have been busy.
 */
function keepUp(ms) {
    var times = pace.times, usual, prompt, mean, screen;
    pace.ms += ms;
    if (pace.ms <= 0) return "";
    times.push(ms);
    if (pace.ms < 2000) return "";
    times.sort(function (a, b) { return a - b; });
    usual = times[times.length >> 1];
    prompt = times.filter(function (t) { return t < usual * 1.6; });
    mean = prompt.reduce(function (sum, t) { return sum + t; }, 0) / prompt.length;
    screen = mean < 17.7 || Math.abs(mean - 1000 / 50) < 0.5 || Math.abs(mean - 1000 / 48) < 0.4;
    // Each picture up for two refreshes is even too, but a smaller texture may do better.
    if (prompt.length >= times.length * 0.9 && (screen || (pace.small && mean > 30))) pace.bad = 0;
    else pace.bad++;
    // Its quickest frames tell how long a refresh is.
    pace.refresh = times[Math.floor(times.length / 10)] < 18.5 ? 1000 / 60 : 1000 / 50;
    pace.ms = 0;
    pace.times = [];
    if (pace.bad < 3) return "";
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
    if (lastStep) stepMs += (Math.max(8, Math.min(42, now - lastStep)) - stepMs) * 0.05;
    lastStep = now;
    part = stepMs * FPS / 1000;
    // Exactly a half at 60, so that the trails dim on every other frame, and exactly
    // the original's frames at 30.
    if (Math.abs(part - 0.5) < 0.03) part = 0.5;
    else if (Math.abs(part - 1) < 0.03) part = 1;
    quiet = state.silent;
    beat = quiet ? 0 : beatNow(now);
    if (beat) state.beats++;

    // On to the next mode: on the first beat of a bar where the tempo is known,
    // on any beat where it is not, at once in silence, and in the end anyway.
    ready = now - startedAt - MODE_MS;
    if (ready >= 0 && (quiet || beat === 2 || (beat === 1 && !grid) || ready >= MODE_MS)) enter(pickMode(), now);

    tick += part;
    clock += 1.6 * part;
    colorAt += part * colorPace;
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

    if (beat && sliding) {
        // To the other side than last time, or not at all, and up, down or level.
        slide = [Math.floor((50 + Math.random() * 320) / 145) * (slide[1] > 0 || (!slide[1] && slide[0] > 0) ? -1 : 1), Math.floor(Math.random() * 3) - 1];
    }
    t = part * frame.res[0] / 640;
    frame.rot = [Math.cos(motion.turn), Math.sin(motion.turn), slide[0] * t, slide[1] * t];
    frame.motion = [motion.f1, motion.f2, motion.f3, state.mode];
    // Each step goes its part of the way. The trails dim once for each of the
    // original's frames, whole: half a step of dimming would round away in 8 bits.
    // At 25 a second every fifth step has two of them to make up for.
    unfaded += part;
    i = Math.floor(unfaded + 0.001);
    unfaded -= i;
    // The sideways splitter's go a little faster.
    t = state.mode === 12 ? 247 : 253;
    want = MODES[state.mode].dwindle;
    frame.fade = [damp * motion.damping * part, i ? t * Math.pow(t / 256, i - 1) : 0,
                  part === 1 ? want : Math.pow(want, part), 640 / TEX_W];
    if (blank > 0) { blank--; frame.fade[1] = -1; }
    if (state.mode === 11) frame.vortex[0] = [Math.cos(motion.turn2), Math.sin(motion.turn2), 0, 0];
    for (i = 0; i < motion.points.length; i++) {
        var p = motion.points[i];
        frame.vortex[i] = [p.x, p.y, p.dx, p.dy];
        frame.vortexSpin[i] = p.spin;
    }

    loud = glow * (0.55 + 0.45 * pulse) * MODES[state.mode].dim;
    frame.tint = color(colorAt, loud);
    frame.spin = Math.sin(tick * 0.01);

    if (sun > 0) {
        // More than there are, which the shader takes for the burst.
        sun -= part;
        frame.solar = [SPARKS + 2, Math.random(), Math.random(), Math.random()];
    } else if (effects.solar) {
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
    // GRID: how far it has slid, and the color of its lights. They pulse as the
    // original's gray ones did, but near the scene's color, as trails can fill the screen.
    if (effects.grid) {
        want = Math.max(1, 65 + 45 * Math.sin(tick * 0.06033) + 35 * Math.cos(tick * 0.0471 + 1) + 25 * Math.cos(tick * 0.00523 - 1)) / 255;
        t = 0.7 / Math.max(0.01, frame.tint[0], frame.tint[1], frame.tint[2]);
        frame.grid = [mod(tick * gridWay, 21), want * (0.3 + t * frame.tint[0]), want * (0.3 + t * frame.tint[1]), want * (0.3 + t * frame.tint[2])];
    } else {
        frame.grid = [0, 0, 0, 0];
    }
    // DOTS: how far into a frame, as each leaves a new dot. And whether they and BAR give
    // up their own colors for the scene's, or SOLAR and SHADE the scene's for their own. That
    // is also how fast SHADE's go on and off: hardly faster than in the original, or it flickers.
    frame.dots = [effects.dots ? 1 : 0, mod(tick, 1), colors.length && !ownColors ? 1 : 0, ownColors ? Math.min(1.2, colorPace) : 0];
    // BAR: where each of its three colors is on the way round, and how strong.
    if (effects.bar) {
        frame.bar = [clock, clock + 14 * (Math.sin(clock * 0.03 + 1) + Math.cos(clock * 0.04 + 3)),
                     clock - 14 * (Math.cos(clock * 0.05 + 2) + Math.sin(clock * 0.06 + 4)), part];
    } else {
        frame.bar = [0, 0, 0, 0];
    }
    // NUCLIDE's atoms: while nothing plays, a ring of them flashes every twelfth frame or so.
    if (effects.atoms && (state.madeUp || quiet) && Math.random() < part / 12) {
        frame.atoms = [3 + Math.floor(Math.random() * 5), Math.random() * 6.28, 3 + Math.floor(Math.random() * 8), 34 + Math.floor(Math.random() * 8)];
        frame.atomTint = atomColor(tick * colorPace, frame.atoms[2] * 25 / 255);
    } else {
        frame.atoms = [0, 0, 0, 0];
    }
    frame.chasers = effects.chasers;
    // The path's periods have no common length worth waiting for: it only has to stay precise.
    frame.clock = mod(clock, 40000);
    frame.reach = 2 * part;
}
