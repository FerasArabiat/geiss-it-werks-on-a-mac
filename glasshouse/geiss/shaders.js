/*
 * The Geiss screen saver's shaders, as OpenGL ES 2 GLSL strings.
 *
 * Ported from the Mac app's Shaders.metal, which holds the reasoning and the
 * references into Ryan Geiss's source. Kept out of main.qml so the browser
 * preview (../preview) runs these same strings through WebGL.
 *
 * Plain ES5 with no ".pragma" line, so both QML and a <script> tag can load it.
 * Every uniform is one line, "uniform highp <type> <name>;", as Qt finds them
 * by reading the source.
 */

// Everything that is not a full-screen pass is drawn by a strip of the mesh.
var WAVE_SEGMENTS = 240;
var SPRITES = 50;        // SOLAR's sparks, SHADE's 4, 20 DOTS, BAR's 3 and NUCLIDE's 7
var SOLAR_MAX = 16;
var CHASER_SEGMENTS = 19;

var PRECISION = [
    "#ifdef GL_ES",
    "precision highp float;",
    "#endif",
    ""
].join("\n");

/*
 * The feedback warp, shared by the full-screen pass and the waveform: the
 * color last frame's picture gives this pixel, in 0-1.
 */
var WARP = PRECISION + [
    "uniform sampler2D src;",
    "uniform highp vec2 res;",       // the trail texture, in pixels
    "uniform highp vec2 center;",    // gXC/gYC
    "uniform highp vec4 rot;",       // cos, sin of the turn per frame, and how far everything drifts
    "uniform highp vec4 motion;",    // f1, f2, f3, mode: what each f is, the mode decides
    "uniform highp vec4 fade;",      // damping, weightsum, center dwindle, protective factor
    "uniform highp vec4 v0;",        // the vortex modes: five points, position and push
    "uniform highp vec4 v1;",
    "uniform highp vec4 v2;",
    "uniform highp vec4 v3;",
    "uniform highp vec4 v4;",
    "uniform highp vec4 spinA;",     // and which way each swirls: -1, 0 or 1
    "uniform highp float spinB;",
    "",
    // How far out each mode looks for a pixel's color, 1 being where it is.
    // Asked in halves, as this runs for every pixel.
    "float scaleAt(vec2 off, vec2 px) {",
    "    float mode = motion.w;",
    "    float r = length(off) * 640.0 / res.x;",
    "    vec2 n = off * 2.0 / res.x;",
    "    if (mode < 9.5) {",
    "        if (mode < 2.5) return motion.x;",                              // 1 zoom and spin, 2 the fast one
    "        if (mode < 3.5) return 0.95 - off.y * 0.24 / res.y;",           // 3 terra-landing
    "        if (mode < 4.5) return 0.9 + r * 0.00035;",                     // 4 sphere
    "        if (mode < 5.5) {",                                             // 5 SUPER-perspective
    "            float rr = r / 200.0;",
    "            rr = motion.z > 0.5 ? rr * 1.7 : sqrt(rr);",
    "            return (motion.y - motion.x * rr - 1.0) * fade.w + 1.0;",
    "        }",
    "        if (mode < 7.5) {",                                             // 7 fuzzy: a grain that stays with the screen
    "            float grain = fract(sin(dot(floor(px), vec2(12.9898, 78.233))) * 43758.5453) * 0.0495;",
    "            return (motion.x - r * motion.y - 1.0) * fade.w + 1.0 + grain;",
    "        }",
    "        if (mode < 8.5) return 0.85 + 0.1 * sin(sqrt(r) * motion.x);",  // 8 ripples
    "        float other = mod(floor(px.x) + floor(px.y), 2.0);",            // 9 crazy-ass feedback
    "        float s = other > 0.5 ? motion.z : motion.x - r * motion.y;",
    "        return (s - 1.0) * fade.w + 1.0;",
    "    }",
    "    if (mode < 18.5) {",
    "        if (mode < 13.5) return (0.04 - r * sqrt(r) * 0.000035) * motion.x + 1.0;",   // 13 black hole
    "        if (mode < 14.5) return 0.9 + 0.2 * cos(off.y * 12.0 / res.y);",              // 14 split-world warp
    "        if (mode < 15.5) return motion.y + motion.z * sin(atan(off.y, off.x) * motion.x);",   // 15 petals
    "        if (mode < 16.5) return max(1.05 - r * r * 0.0000225, -1.5);",                // 16 crystal ball
    "        return 0.97 - 0.4 * (mode < 17.5 ? n.y * n.y : n.x * n.x);",                  // 17, 18 tunnels
    "    }",
    "    if (mode < 21.5) {",
    "        if (mode < 19.5) return 1.04 - 0.25 * length(n);",                            // 19 vortex
    "        if (mode < 20.5) return 1.15 - sqrt(max(0.0, n.y + 1.4)) * 0.2;",             // 20 terra II
    "        return 0.95 - (floor(abs(n.x) * 10.0) + floor(abs(n.y) * 10.0)) * 0.03;",     // 21 diced cube
    "    }",
    "    if (mode < 22.5) return 0.95 - floor(length(n) * 10.0) * 0.04;",                  // 22 phonic rings
    "    if (mode < 23.5) return 0.95 - mod(floor(length(n) * 20.0), 4.0) * 0.12;",        // 23 the badass ones
    "    if (mode < 24.5) return 0.96;",                                                   // 24 fast swirl
    "    return 3.0 / (3.0 + length(n));",                                                 // 25 1/r zoom
    "}",
    "",
    "void pull(vec4 v, float spin, vec2 px, inout vec2 t, inout float f) {",
    "    vec2 d2 = (v.xy - px) * 640.0 / res.x;",
    "    float xxyy = dot(d2, d2);",
    "    float d = 1.0 / (xxyy + 0.1);",
    "    f += d;",
    "    t += v.zw * d + vec2(-d2.y, d2.x) * spin * d * 2.0 / (sqrt(xxyy) + 0.01);",
    "}",
    "",
    "vec2 sourceAt(vec2 px) {",
    "    vec2 off = px - center, turn = rot.xy;",
    "    float mode = motion.w, scale;",
    "    if (mode > 25.5 || (mode > 5.5 && mode < 6.5)) {",                 // 6 vortex thingy, 26 the smooth one
    "        vec2 t = vec2(0.0);",
    "        float f = 0.0;",
    "        pull(v0, spinA.x, px, t, f);",
    "        pull(v1, spinA.y, px, t, f);",
    "        pull(v2, spinA.z, px, t, f);",
    "        pull(v3, spinA.w, px, t, f);",
    "        pull(v4, spinB, px, t, f);",
    "        vec2 push = f > 0.000001 ? t * 1.9 / f * motion.x : vec2(0.0);",
    "        return px + (push + vec2(-0.1, 0.6)) * res.x / 640.0;",
    "    }",
    "    if (mode > 9.5 && mode < 12.5) {",
    "        if (mode < 10.5) return vec2(off.x * (1.03 + 0.03 * px.y / res.y) + center.x, px.y * 1.04);",   // 10 stretch
    "        if (mode > 11.5) {",                                          // 12 sideways splitter
    "            float x = off.x * 640.0 / res.x;",
    "            x = abs(x) > 0.5 ? sign(x) * (sqrt(abs(x)) - 0.9) : 0.0;",
    "            return vec2(center.x + x * res.x / 640.0, px.y);",
    "        }",
    "        scale = motion.x;",                                           // 11 double twist: v0 has the other turn
    "        if (mod(floor(px.x) + floor(px.y), 2.0) > 0.5) { turn = v0.xy; scale = motion.y; }",
    "    } else scale = scaleAt(off, px);",
    "    return vec2(off.x * turn.x - off.y * turn.y, off.x * turn.y + off.y * turn.x) * scale + center;",
    "}",
    "",
    "vec3 texel(vec2 at) {",
    "    vec2 p = vec2(mod(at.x, res.x), clamp(at.y, 0.0, res.y - 1.0));",  // wraps across, stops at top and bottom
    "    return floor(texture2D(src, (p + 0.5) / res).rgb * 255.0 + 0.5);",
    "}",
    "",
    // The original's blend: byte weights out of weightsum, each rounded down,
    // and the sum rounded down too, so every trail ends in true black.
    // At 60 fps every other frame only moves the picture, weightsum 0. A new
    // texture starts from black, weightsum -1.
    "vec3 warped(vec2 px) {",
    "    if (fade.y < -0.5) return vec3(0.0);",
    "    vec2 from = mix(px, sourceAt(px), fade.x) + rot.zw;",
    "    if (fade.y < 0.5) return texture2D(src, vec2(mod(from.x, res.x), from.y) / res).rgb;",
    "    vec2 p = from - 0.5;",
    "    vec2 base = floor(p);",
    "    vec2 f = p - base;",
    "    vec4 w = floor(vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) * fade.y);",
    "    vec3 sum = w.x * texel(base) + w.y * texel(base + vec2(1.0, 0.0))",
    "             + w.z * texel(base + vec2(0.0, 1.0)) + w.w * texel(base + vec2(1.0, 1.0));",
    "    vec3 c = floor(sum / 256.0) / 255.0;",
    // Diminish_Center: a small "+" where the picture stands still, in the
    // sideways splitter a line from top to bottom.
    "    vec2 d = abs(px - center) * 640.0 / res.x;",
    "    if (d.x < 1.5 && (d.y < 0.5 || (d.x < 0.5 && d.y < 1.5) || (motion.w > 11.5 && motion.w < 12.5))) c *= fade.z;",
    "    return c;",
    "}",
    ""
].join("\n");

// GRID goes in with it: small lights all over the screen, 21 of the original's
// pixels apart, that only ever brighten.
var warpFragment = WARP + [
    "uniform highp vec4 grid;",      // how far it has slid, and its color
    "varying highp vec2 qt_TexCoord0;",
    "void main() {",
    "    vec2 px = qt_TexCoord0 * res;",
    "    vec3 c = warped(px);",
    "    if (grid.y > 0.0) {",
    "        vec2 cell = mod(px * 640.0 / res.x + vec2(grid.x, 0.0), 21.0) - 10.5;",
    "        c = max(c, grid.yzw * (1.0 - smoothstep(0.7, 1.7, length(cell))));",
    "    }",
    "    gl_FragColor = vec4(c, 1.0);",
    "}"
].join("\n");

/*
 * The waveform. Glasshouse gives eight frequency bands, not the sound itself,
 * so the line is rebuilt from them: one sine per band, with as many cycles
 * along the line as that frequency has in the slice of sound Geiss drew.
 */
var waveVertex = [
    "uniform highp mat4 qt_Matrix;",
    "attribute highp vec4 qt_Vertex;",
    "attribute highp vec2 qt_MultiTexCoord0;",
    "uniform highp vec2 res;",
    "uniform highp vec2 center;",
    "uniform highp vec4 ampA;",      // each band's height
    "uniform highp vec4 ampB;",
    "uniform highp vec4 phaseA;",    // and where it is in its cycle
    "uniform highp vec4 phaseB;",
    "uniform highp float style;",    // 1-6, the original's numbers
    "uniform highp float channel;",  // 0 left, 1 right
    "uniform highp float spin;",     // the X-Y style's slow turn
    "varying highp vec2 at;",
    "",
    "highp float sound(highp float t, highp float side) {",
    // Cycles along a full line (7.3 ms); a ring takes half that, in whole
    // cycles so that it closes.
    "    highp vec4 a = vec4(0.36, 0.82, 1.6, 3.3);",
    "    highp vec4 b = vec4(6.6, 13.0, 23.0, 34.0);",
    "    if (style > 4.5 && style < 5.5) {",
    "        a = vec4(0.0, 1.0, 1.0, 2.0);",
    "        b = vec4(3.0, 6.0, 11.0, 17.0);",
    "    }",
    "    return dot(ampA, sin(6.2831853 * a * t + phaseA + side * vec4(1.3, 2.1, 0.7, 2.9)))",
    "         + dot(ampB, sin(6.2831853 * b * t + phaseB + side * vec4(2.3, 0.9, 1.7, 2.6)));",
    "}",
    "highp vec2 point(highp float t) {",
    "    highp float tall = 0.35 * res.y;",
    "    if (style < 1.5) return vec2(t * res.x, center.y + sound(t, 0.0) * tall);",
    "    if (style < 2.5) return vec2(t * res.x, center.y + sound(t, channel) * tall * 0.7 + (channel - 0.5) * 0.24 * res.y);",
    "    if (style < 3.5) return vec2(center.x + sound(t, 0.0) * tall, t * res.y);",
    // The diagonals follow the center half as far as the rest do, so as not to stay in one place.
    "    if (style < 4.5) return vec2(t * res.y + sound(t, channel) * tall * 0.9 + channel * (res.x - res.y) + center.x * 0.5 - res.x * 0.25, t * res.y);",
    "    if (style < 5.5) {",
    "        highp float radius = max(0.0, 60.0 * res.x / 640.0 + sound(t, 0.0) * tall * 0.7);",
    "        return center + vec2(cos(t * 6.2831853), sin(t * 6.2831853)) * radius;",
    "    }",
    "    highp vec2 p = vec2(sound(t, 0.0), sound(t, 1.0)) * tall * 1.6;",
    "    return center + vec2(p.x * cos(spin) - p.y * sin(spin), p.x * sin(spin) + p.y * cos(spin));",
    "}",
    "void main() {",
    "    highp float step = 1.0 / " + WAVE_SEGMENTS + ".0;",
    "    highp float t = qt_MultiTexCoord0.y;",
    "    highp vec2 along = point(t + step) - point(t - step);",
    "    highp float len = length(along);",
    "    highp vec2 across = len > 0.0001 ? vec2(-along.y, along.x) / len : vec2(0.0, 1.0);",
    // One original pixel thick.
    "    at = point(t) + across * (qt_MultiTexCoord0.x * 2.0 - 1.0) * 0.5 * res.x / 640.0;",
    "    gl_Position = qt_Matrix * vec4(at, 0.0, 1.0);",
    "}"
].join("\n");

// The original only ever brightens: the line's color or the trail under it,
// whichever is brighter in each channel.
var waveFragment = WARP + [
    "uniform highp vec4 tint;",
    "varying highp vec2 at;",
    "void main() {",
    "    gl_FragColor = vec4(max(warped(at), tint.rgb), 1.0);",
    "}"
].join("\n");

/*
 * Everything small, a square each: SOLAR's sparks, SHADE's wobbling glow, DOTS, the
 * three colors of BAR and NUCLIDE's atoms. Four rows of the mesh to a square, the
 * first and last folded to a point so nothing joins two squares.
 */
var spriteVertex = [
    "uniform highp mat4 qt_Matrix;",
    "attribute highp vec4 qt_Vertex;",
    "attribute highp vec2 qt_MultiTexCoord0;",
    "uniform highp vec2 res;",
    "uniform highp vec2 center;",
    "uniform highp vec4 tint;",
    "uniform highp float clock;",
    "uniform highp vec4 solar;",     // how many sparks, and this frame's three random numbers
    "uniform highp vec4 shade;",     // SHADE's place and brightness, 0 for off
    "uniform highp vec4 dots;",      // on or off, how old the newest is, 1 for the scene's color, in BAR too, and
                                     // how fast SOLAR's and SHADE's own colors change, 0 for the scene's
    "uniform highp vec4 bar;",       // where each color is on its way, and how strong
    "uniform highp vec4 atoms;",     // how many, the ring's turn, their size and the ring's
    "uniform highp vec4 atomTint;",
    "varying highp vec3 corner;",    // where in the square, and its kind: 0 a soft disc, 1 a cone, 2 all of it
    "varying highp vec4 paint;",
    "highp float chance(highp float n) {",
    "    return fract(sin(n * 12.9898 + solar.y * 78.233 + solar.z * 37.719) * 43758.5453 * (0.5 + solar.w));",
    "}",
    "void main() {",
    "    highp float row = floor(qt_MultiTexCoord0.y * " + (SPRITES * 4 - 1) + ".0 + 0.5);",
    "    highp float id = floor(row / 4.0);",
    "    highp float part = row - id * 4.0;",
    "    corner = vec3(part < 0.5 || part > 2.5 ? -1.0 : qt_MultiTexCoord0.x * 2.0 - 1.0, part < 1.5 ? -1.0 : 1.0, 0.0);",
    "    highp vec2 p = vec2(0.0);",
    "    highp float size = 0.0;",
    "    paint = vec4(0.0);",
    "    highp float strong = max(tint.r, max(tint.g, tint.b));",
    "    if (id < " + SOLAR_MAX + ".0) {",
    "        if (id < solar.x) {",
    "            highp float angle = chance(id * 3.0 + 1.0) * 6.2831853;",
    "            highp float r = sqrt(chance(id * 3.0 + 2.0));",
    "            p = vec2(cos(angle), sin(angle)) * r * 35.0;",
    "            size = solar.x > " + SOLAR_MAX + ".5 ? 6.0 : 2.4;",       // mode 1's burst, or a spark
    "            paint = vec4(tint.rgb, 0.6) * (0.5 + 0.5 * chance(id * 3.0 + 3.0)) * (1.0 - r);",
    "            if (dots.w > 0.0) {",
    // Any color but the grays, which would pile up to white.
    "                highp vec3 own = vec3(chance(id * 3.0 + 60.0), chance(id * 3.0 + 61.0), chance(id * 3.0 + 62.0));",
    "                own -= min(own.r, min(own.g, own.b)) * 0.8;",
    "                paint = vec4(own * strong * (size > 3.0 ? 1.4 : 2.1), 0.6) * (1.0 - r);",
    "            }",
    "        }",
    "    } else if (id < " + (SOLAR_MAX + 4) + ".0) {",
    "        if (shade.z > 0.0) {",
    "            p = shade.xy + (vec2(chance(id * 3.0 + 1.0), chance(id * 3.0 + 2.0)) - 0.5) * 6.0;",
    "            size = 2.6;",
    "            paint = vec4(tint.rgb, 0.6) * shade.z;",
    // Each of the three goes on and off by itself, as in the original.
    "            highp vec3 lit = step(0.0, sin(clock * dots.w * vec3(0.093, 0.121, 0.154)));",
    "            if (dots.w > 0.0) paint = vec4(lit * strong * 1.2, 0.6 * max(lit.r, max(lit.g, lit.b))) * shade.z;",
    "        }",
    "    } else if (id < " + (SOLAR_MAX + 24) + ".0) {",
    "        if (dots.x > 0.0) {",
    // Each keeps the place and the color it had when it was new, but for a drift to the right.
    "            highp float age = id - " + (SOLAR_MAX + 4) + ".0 + dots.y;",
    "            highp float t = clock - 1.6 * age;",
    "            p = vec2(64.0 * cos(t * 0.0613 + 33.0) + 55.0 * cos(t * 0.0708 + 15.0) + age,",
    "                     52.0 * cos(t * 0.0704 + 12.0) + 51.0 * cos(t * 0.0503 + 21.0));",
    "            size = 0.9;",
    "            corner.z = 2.0;",
    "            paint = vec4(0.27 + 0.25 * sin(t * vec3(0.0513, 0.0713, 0.0613) + vec3(27.0, 30.0, 33.0)), 1.0);",
    "            if (dots.z > 0.0) paint.rgb = tint.rgb * (0.7 + 0.5 * sin(t * 0.0613));",
    "        }",
    "    } else if (id < " + (SOLAR_MAX + 27) + ".0) {",
    "        if (bar.w > 0.0) {",
    "            highp float n = id - " + (SOLAR_MAX + 24) + ".0;",
    "            highp float f = (n < 0.5 ? bar.x : n < 1.5 ? bar.y : bar.z) * 0.34375;",
    "            highp vec2 from = vec2(16.0 * cos(f * 0.1102 + 10.0) + 15.0 * cos(f * 0.1312 + 20.0),",
    "                                   15.0 * cos(f * 0.1204 + 40.0) + 10.0 * cos(f * 0.1715 + 30.0));",
    "            highp vec2 along = vec2(14.0 * cos(f * 0.1213 + 33.0) + 13.0 * cos(f * 0.1408 + 15.0),",
    "                                    13.0 * cos(f * 0.1304 + 12.0) + 11.0 * cos(f * 0.1103 + 21.0)) - from;",
    "            highp float len = max(length(along), 1.0);",
    "            p = from + along * (corner.y * 0.5 + 0.5) + vec2(-along.y, along.x) / len * corner.x * 0.75;",
    "            corner.z = 2.0;",
    // As much light on a short bar as on a long one. Blue, green and red.
    "            highp float light = min(0.3, 3.1 / len) * bar.w;",
    "            paint = vec4(n > 1.5 ? 0.6 : 0.0, n > 0.5 && n < 1.5 ? 0.6 : 0.0, n < 0.5 ? 0.6 : 0.0, 0.5);",
    "            if (dots.z > 0.0) paint.rgb = tint.rgb;",
    "            paint *= light;",
    "        }",
    "    } else if (id - " + (SOLAR_MAX + 27) + ".0 < atoms.x) {",
    "        highp float turn = (id - " + (SOLAR_MAX + 27) + ".0) / atoms.x * 6.2831853 + atoms.y;",
    "        p = vec2(cos(turn), sin(turn)) * atoms.w;",
    "        size = atoms.z;",
    "        corner.z = 1.0;",
    "        paint = vec4(atomTint.rgb * 0.7, 0.6);",
    "    }",
    "    gl_Position = qt_Matrix * vec4(center + (p + corner.xy * size) * res.x / 640.0, 0.0, 1.0);",
    "}"
].join("\n");

// Partly drawn over what is there, so that where many land on one spot it comes to
// a bright version of their color. The original's added up to a white glare.
var spriteFragment = PRECISION + [
    "varying highp vec3 corner;",
    "varying highp vec4 paint;",
    "void main() {",
    "    float far = length(corner.xy);",
    "    float cover = corner.z > 1.5 ? 1.0 : corner.z > 0.5 ? max(0.0, 1.0 - far) : 1.0 - smoothstep(0.6, 1.0, far);",
    "    gl_FragColor = paint * cover;",
    "}"
].join("\n");

// CHASERS: a point racing along a looping path, this frame's stretch of it
// and a little of the next, or the warp opens gaps between them.
var chaserVertex = [
    "uniform highp mat4 qt_Matrix;",
    "attribute highp vec4 qt_Vertex;",
    "attribute highp vec2 qt_MultiTexCoord0;",
    "uniform highp vec2 res;",
    "uniform highp vec2 center;",
    "uniform highp float clock;",
    "uniform highp float reach;",
    "uniform highp float which;",
    "highp vec2 path(highp float t) {",
    "    if (which < 0.5) return vec2(74.0 * cos(t * 0.1102 + 10.0) + 65.0 * cos(t * 0.1312 + 20.0),",
    "                                 54.0 * cos(t * 0.1204 + 40.0) + 55.0 * cos(t * 0.1715 + 30.0));",
    "    return vec2(64.0 * cos(t * 0.1213 + 33.0) + 55.0 * cos(t * 0.1408 + 15.0),",
    "                52.0 * cos(t * 0.1304 + 12.0) + 51.0 * cos(t * 0.1103 + 21.0));",
    "}",
    "void main() {",
    "    highp float t = clock + qt_MultiTexCoord0.y * reach;",
    "    highp vec2 along = path(t + 0.05) - path(t - 0.05);",
    "    highp float len = length(along);",
    "    highp vec2 across = len > 0.0001 ? vec2(-along.y, along.x) / len : vec2(0.0, 1.0);",
    "    highp vec2 p = path(t) + across * (qt_MultiTexCoord0.x - 0.5);",
    "    gl_Position = qt_Matrix * vec4(center + p * res.x / 640.0, 0.0, 1.0);",
    "}"
].join("\n");

// Halfway to a soft white: the original's went to full white, too bright on a TV.
var chaserFragment = PRECISION + [
    "void main() {",
    "    gl_FragColor = vec4(0.3, 0.3, 0.3, 0.5);",
    "}"
].join("\n");

// The original's "gamma correction": twice as bright, stopping at full.
var presentFragment = PRECISION + [
    "uniform sampler2D src;",
    "uniform highp float gain;",
    "varying highp vec2 qt_TexCoord0;",
    "void main() {",
    "    gl_FragColor = vec4(min(texture2D(src, qt_TexCoord0).rgb * 2.0, 1.0) * gain, 1.0);",
    "}"
].join("\n");
