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
var SPRITES = 16;        // SOLAR sparks, then SHADE's four
var SOLAR_MAX = 12;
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
    "uniform highp vec2 rot;",       // cos, sin of the turn per frame
    "uniform highp vec4 motion;",    // f1, f2, f3, mode
    "uniform highp vec4 fade;",      // damping, weightsum, center dwindle, protective factor
    "uniform highp vec4 v0;",        // smooth vortex: five points, position and push
    "uniform highp vec4 v1;",
    "uniform highp vec4 v2;",
    "uniform highp vec4 v3;",
    "uniform highp vec4 v4;",
    "uniform highp vec4 spinA;",     // and which way each swirls: -1, 0 or 1
    "uniform highp float spinB;",
    "",
    "float scaleAt(vec2 off, vec2 px) {",
    "    float mode = motion.w;",
    "    float r = length(off) * 640.0 / res.x;",
    "    if (mode < 4.5) return 0.9 + r * 0.00035;",                       // 4 sphere
    "    if (mode < 5.5) {",                                               // 5 SUPER-perspective
    "        float rr = r / 200.0;",
    "        rr = motion.z > 0.5 ? rr * 1.7 : sqrt(rr);",
    "        return (motion.y - motion.x * rr - 1.0) * fade.w + 1.0;",
    "    }",
    "    if (mode < 8.5) return 0.85 + 0.1 * sin(sqrt(r) * motion.x);",    // 8 ripples
    "    if (mode < 9.5) {",                                               // 9 crazy-ass feedback
    "        float other = mod(floor(px.x) + floor(px.y), 2.0);",
    "        float s = other > 0.5 ? motion.z : motion.x - r * motion.y;",
    "        return (s - 1.0) * fade.w + 1.0;",
    "    }",
    "    return (0.04 - r * sqrt(r) * 0.000035) * motion.x + 1.0;",        // 13 black hole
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
    "    vec2 off = px - center;",
    "    if (motion.w > 25.5) {",                                          // 26 smooth vortex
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
    "    vec2 turned = vec2(off.x * rot.x - off.y * rot.y, off.x * rot.y + off.y * rot.x);",
    "    return turned * scaleAt(off, px) + center;",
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
    "    vec2 from = mix(px, sourceAt(px), fade.x);",
    "    if (fade.y < 0.5) return texture2D(src, vec2(mod(from.x, res.x), from.y) / res).rgb;",
    "    vec2 p = from - 0.5;",
    "    vec2 base = floor(p);",
    "    vec2 f = p - base;",
    "    vec4 w = floor(vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y) * fade.y);",
    "    vec3 sum = w.x * texel(base) + w.y * texel(base + vec2(1.0, 0.0))",
    "             + w.z * texel(base + vec2(0.0, 1.0)) + w.w * texel(base + vec2(1.0, 1.0));",
    "    vec3 c = floor(sum / 256.0) / 255.0;",
    // Diminish_Center: a small "+" where the picture stands still.
    "    vec2 d = abs(px - center) * 640.0 / res.x;",
    "    if ((d.x < 0.5 && d.y < 1.5) || (d.x < 1.5 && d.y < 0.5)) c *= fade.z;",
    "    return c;",
    "}",
    ""
].join("\n");

var warpFragment = WARP + [
    "varying highp vec2 qt_TexCoord0;",
    "void main() {",
    "    gl_FragColor = vec4(warped(qt_TexCoord0 * res), 1.0);",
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
    "    if (style < 4.5) return vec2(t * res.y + sound(t, channel) * tall * 0.9 + channel * (res.x - res.y), t * res.y);",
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
 * SOLAR's sparks and SHADE's wobbling glow, a square each: four rows of the
 * mesh, the first and last folded to a point so nothing joins two squares.
 */
var spriteVertex = [
    "uniform highp mat4 qt_Matrix;",
    "attribute highp vec4 qt_Vertex;",
    "attribute highp vec2 qt_MultiTexCoord0;",
    "uniform highp vec2 res;",
    "uniform highp vec2 center;",
    "uniform highp vec4 solar;",     // how many sparks, and this frame's three random numbers
    "uniform highp vec4 shade;",     // SHADE's place and brightness, 0 for off
    "varying highp vec2 corner;",
    "varying highp float light;",
    "highp float chance(highp float n) {",
    "    return fract(sin(n * 12.9898 + solar.y * 78.233 + solar.z * 37.719) * 43758.5453 * (0.5 + solar.w));",
    "}",
    "void main() {",
    "    highp float row = floor(qt_MultiTexCoord0.y * " + (SPRITES * 4 - 1) + ".0 + 0.5);",
    "    highp float id = floor(row / 4.0);",
    "    highp float part = row - id * 4.0;",
    "    corner = vec2(part < 0.5 || part > 2.5 ? -1.0 : qt_MultiTexCoord0.x * 2.0 - 1.0, part < 1.5 ? -1.0 : 1.0);",
    "    highp vec2 p;",
    "    highp float size;",
    "    if (id < " + SOLAR_MAX + ".0) {",
    "        highp float angle = chance(id * 3.0 + 1.0) * 6.2831853;",
    "        highp float r = sqrt(chance(id * 3.0 + 2.0));",
    "        p = vec2(cos(angle), sin(angle)) * r * 35.0;",
    "        light = (0.5 + 0.5 * chance(id * 3.0 + 3.0)) * (1.0 - r);",
    "        size = id < solar.x ? 1.75 : 0.0;",
    "    } else {",
    "        p = shade.xy + (vec2(chance(id * 3.0 + 1.0), chance(id * 3.0 + 2.0)) - 0.5) * 6.0;",
    "        light = shade.z;",
    "        size = shade.z > 0.0 ? 1.3 : 0.0;",
    "    }",
    "    gl_Position = qt_Matrix * vec4(center + (p + corner * size) * res.x / 640.0, 0.0, 1.0);",
    "}"
].join("\n");

// Added to what is there: no alpha, so Qt's blending takes nothing away.
var spriteFragment = PRECISION + [
    "uniform highp vec4 tint;",
    "varying highp vec2 corner;",
    "varying highp float light;",
    "void main() {",
    "    gl_FragColor = vec4(tint.rgb * light * (1.0 - smoothstep(0.6, 1.0, length(corner))), 0.0);",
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

// Halfway to white, as the original's overlapping stamps came to.
var chaserFragment = PRECISION + [
    "void main() {",
    "    gl_FragColor = vec4(0.5);",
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
