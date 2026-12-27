/*
 * Draws geiss.js's frames with shaders.js in WebGL, on the canvas called "screen", in
 * place of main.qml. For preview.html, and for ../preview. The TV does not run it.
 */
var canvas = document.getElementById("screen");
var gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: true });
var W = TEX_W, H = TEX_H, errors = [];

// Qt's own shaders, for an effect that sets only one of the two.
var plainVertex = "uniform highp mat4 qt_Matrix; attribute highp vec4 qt_Vertex; attribute highp vec2 qt_MultiTexCoord0; varying highp vec2 qt_TexCoord0;\n" +
  "void main() { qt_TexCoord0 = qt_MultiTexCoord0; gl_Position = qt_Matrix * qt_Vertex; }";

function program(vs, fs, name) {
  var p = gl.createProgram();
  [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
    var sh = gl.createShader(s[0]);
    gl.shaderSource(sh, s[1]); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) errors.push(name + ": " + gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  });
  gl.bindAttribLocation(p, 0, "qt_Vertex"); gl.bindAttribLocation(p, 1, "qt_MultiTexCoord0");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) errors.push(name + ": " + gl.getProgramInfoLog(p));
  var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = { at: gl.getUniformLocation(p, a.name), type: a.type }; }
  return { p: p, u: u, name: name };
}
// A GridMesh one column wide, as Qt builds it: two triangles for each row.
function mesh(rows, w, h) {
  var v = [], ix = [];
  for (var j = 0; j <= rows; j++) for (var i = 0; i < 2; i++) v.push(i * w, j / rows * h, i, j / rows);
  for (j = 0; j < rows; j++) { var k = j * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  var vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  return { v: vb, i: ib, n: ix.length };
}
function matrix(w, h, flip) { var s = flip ? -1 : 1; return new Float32Array([2 / w, 0, 0, 0, 0, s * 2 / h, 0, 0, 0, 0, 1, 0, -1, -s, 0, 1]); }

var warp = program(plainVertex, warpFragment, "warp"), wave = program(waveVertex, waveFragment, "wave");
var sprite = program(spriteVertex, spriteFragment, "sprite"), chaser = program(chaserVertex, chaserFragment, "chaser");
var present = program(plainVertex, presentFragment, "present");
var quad = mesh(1, W, H), full = mesh(1, canvas.width, canvas.height), waveMesh = mesh(WAVE_SEGMENTS, W, H);
var spriteMesh = mesh(SPRITES * 4 - 1, W, H), chaserMesh = mesh(CHASER_SEGMENTS, W, H);
var toTexture = matrix(W, H, false), toScreen = matrix(canvas.width, canvas.height, true);

var trails = [0, 1].map(function () {
  var t = gl.createTexture(), f = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
    .forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t: t, f: f };
});
var last = 0;

function draw(prog, m, values, blend) {
  gl.useProgram(prog.p);
  if (blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
  for (var name in prog.u) {
    var un = prog.u[name], v = values[name];
    if (v === undefined) { errors.push(prog.name + ": nothing sets " + name); continue; }
    if (un.type === gl.FLOAT) gl.uniform1f(un.at, v);
    else if (un.type === gl.FLOAT_VEC2) gl.uniform2fv(un.at, v);
    else if (un.type === gl.FLOAT_VEC4) gl.uniform4fv(un.at, v);
    else if (un.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(un.at, false, v);
    else gl.uniform1i(un.at, 0);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, m.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
}

// What main.qml does with geiss.js's frame, in the same order. gain is how bright to
// show it, or 0 to only draw it into the trails.
function render(gain) {
  var f = frame, a = f.amp, p = f.phase, s = f.vortexSpin;
  var v = { qt_Matrix: toTexture, src: 0, res: [W, H], center: f.center, rot: f.rot, motion: f.motion, fade: f.fade,
            v0: f.vortex[0], v1: f.vortex[1], v2: f.vortex[2], v3: f.vortex[3], v4: f.vortex[4], spinA: s.slice(0, 4), spinB: s[4],
            tint: f.tint.concat(1), ampA: a.slice(0, 4), ampB: a.slice(4), phaseA: p.slice(0, 4), phaseB: p.slice(4),
            style: f.style, spin: f.spin, channel: 0, solar: f.solar, shade: f.shade.concat(0), clock: f.clock,
            grid: f.grid, dots: f.dots, bar: f.bar, atoms: f.atoms, atomTint: f.atomTint.concat(1), reach: f.reach, which: 0 };
  gl.bindTexture(gl.TEXTURE_2D, trails[last].t);
  last = 1 - last;
  gl.bindFramebuffer(gl.FRAMEBUFFER, trails[last].f);
  gl.viewport(0, 0, W, H);
  draw(warp, quad, v, false);
  draw(wave, waveMesh, v, true);
  if (f.style === 2 || f.style === 4) { v.channel = 1; draw(wave, waveMesh, v, true); }
  for (var i = 0; i < f.chasers; i++) { v.which = i; draw(chaser, chaserMesh, v, true); }
  if (f.solar[0] > 0 || f.shade[2] > 0 || f.dots[0] > 0 || f.bar[3] > 0 || f.atoms[0] > 0) draw(sprite, spriteMesh, v, true);
  if (!gain) return;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.bindTexture(gl.TEXTURE_2D, trails[last].t);
  draw(present, full, { qt_Matrix: toScreen, src: 0, gain: gain }, false);
}
