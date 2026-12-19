/*
 * Meteor Grid Background, plain-WebGL2 port for the Rextoration site (no React, no three.js, no build step).
 *
 * A field of blocks lit from below. Scan waves of light sweep across it and lift the blocks, meteors fall and
 * break on an invisible hex shield above the field, and a click or tap sends a pulse ringing out through it.
 * The camera leans toward the mouse. Bloom, fog and a vignette finish it.
 *
 * Based on the 21st.dev "Meteor Grid Background" (written for React + three.js). The scene logic, shaders
 * and numbers follow the original; the three.js parts (instanced meshes, lights, bloom) are rebuilt here in
 * raw WebGL2 so the site keeps its strict "own scripts only" security policy and loads no 600 KB library.
 *
 * Use:  <section style="position:relative"> <div data-meteor-grid></div> ...your content... </section>
 * Settings are data attributes (see README.md). Renders only while on screen; honors reduced motion.
 */
(function () {
  'use strict'

  var MAX_PIXEL_RATIO = 1.5
  var COMPACT_WIDTH = 768
  var COLUMNS = 64, ROWS = 40, COMPACT_COLUMNS = 36, COMPACT_ROWS = 30
  var INTRO_SECONDS = 2
  var WALL_HEIGHT = 2.6
  var SHIELD_HEIGHT = 2.8
  var FIRST_METEOR = 2.6
  var PULSE_LIFE = 1.6
  var NO_PULSE = 'a, button, input, select, textarea, label, [data-ui]'
  var STILL_AT = 3
  var BLOOM_SCALE = 0.9, BLOOM_THRESHOLD = 0.72
  var THREAT_GLOW = 2.5, IMPACT_FLASH = 12
  var POOL = 3, PACKETS = 6, GAP = 0.55, PACKET_SIZE = 0.13
  var SHARDS = 5, SHARD_LIFE = 0.75
  var INTERCEPT_FADE = 2.2

  // ---------- small math ----------
  function hash(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
  function smooth(t) { return t * t * (3 - 2 * t) }
  function clamp01(t) { return Math.min(1, Math.max(0, t)) }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi)
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  function v3(x, y, z) { return [x || 0, y || 0, z || 0] }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
  function addS(o, a, d, s) { o[0] = a[0] + d[0] * s; o[1] = a[1] + d[1] * s; o[2] = a[2] + d[2] * s; return o }
  function len(a) { return Math.hypot(a[0], a[1], a[2]) }
  function norm(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
  function dist(a, b) { return len(sub(a, b)) }
  function lerpV(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }

  // Column-major 4x4 matrices, as WebGL expects
  function perspective(fovDeg, aspect, near, far) {
    var f = 1 / Math.tan(fovDeg * Math.PI / 360), nf = 1 / (near - far)
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]
  }
  function lookAtView(eye, target) {
    var z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x)
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
      -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1]
  }
  function mul(a, b) {
    var o = new Array(16)
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
    return o
  }
  // position, Euler XYZ rotation, scale (like three's Object3D)
  function compose(out, off, p, rx, ry, rz, sx, sy, sz) {
    var a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz)
    var ae = a * e, af = a * f, be = b * e, bf = b * f
    out[off] = c * e * sx; out[off + 1] = (af + be * d) * sx; out[off + 2] = (bf - ae * d) * sx; out[off + 3] = 0
    out[off + 4] = -c * f * sy; out[off + 5] = (ae - bf * d) * sy; out[off + 6] = (be + af * d) * sy; out[off + 7] = 0
    out[off + 8] = d * sz; out[off + 9] = -b * c * sz; out[off + 10] = a * c * sz; out[off + 11] = 0
    out[off + 12] = p[0]; out[off + 13] = p[1]; out[off + 14] = p[2]; out[off + 15] = 1
  }
  function hideAt(out, off) { compose(out, off, [0, -50, 0], 0, 0, 0, 1e-4, 1e-4, 1e-4) }
  // A unit line along +z, stretched from a to b (three's lookAt for objects aims +z at the target)
  function lineMatrix(a, b, r) {
    var z = norm(sub(b, a)), up = Math.abs(z[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0]
    var x = norm(cross(up, z)), y = cross(z, x), l = dist(a, b)
    return [x[0] * r, x[1] * r, x[2] * r, 0, y[0] * r, y[1] * r, y[2] * r, 0, z[0] * l, z[1] * l, z[2] * l, 0, a[0], a[1], a[2], 1]
  }
  function planeMatrix(px, py, pz, sx, sy, sz) { return [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, px, py, pz, 1] }

  // Hex or rgb() color to linear RGB (three converts sRGB colors to linear the same way)
  function toLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
  function color(str, scale) {
    var probe = document.createElement('span')
    probe.style.color = str
    document.body.appendChild(probe)
    var m = getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0]
    probe.remove()
    var s = scale || 1
    return [toLinear(m[0] / 255) * s, toLinear(m[1] / 255) * s, toLinear(m[2] / 255) * s]
  }

  // ---------- the field ----------
  function buildField(columns, rows) {
    var blocks = []
    for (var c = 0; c < columns; c++) for (var r = 0; r < rows; r++) {
      var seed = hash(c * 1.7, r * 2.3)
      var roll = Math.pow(noise(c * 0.08, r * 0.08) * 0.7 + noise(c * 0.25, r * 0.25) * 0.3, 1.5)
      blocks.push({ x: c - columns / 2 + 0.5, z: 6 - r, info: [roll, seed], sx: 0.9 - seed * 0.04, sz: 0.9 - hash(r, c) * 0.04 })
    }
    return blocks
  }

  // ---------- geometry ----------
  // Unit box with normals; yOffset 0.5 stands it on the floor
  function boxGeometry(yOffset) {
    var P = [], N = [], I = []
    var faces = [
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]
    ]
    faces.forEach(function (f, i) {
      var n = f[0], u = f[1], v = f[2]
      ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) {
        P.push(n[0] * .5 + u[0] * k[0] * .5 + v[0] * k[1] * .5, n[1] * .5 + u[1] * k[0] * .5 + v[1] * k[1] * .5 + yOffset, n[2] * .5 + u[2] * k[0] * .5 + v[2] * k[1] * .5)
        N.push(n[0], n[1], n[2])
      })
      var b = i * 4
      I.push(b, b + 1, b + 2, b, b + 2, b + 3)
    })
    return { pos: new Float32Array(P), nrm: new Float32Array(N), idx: new Uint16Array(I) }
  }
  // Open 6-sided tube along +z from 0 to 1, uv.y = how far along
  function tubeGeometry() {
    var P = [], U = [], I = [], S = 6
    for (var j = 0; j <= 1; j++) for (var i = 0; i <= S; i++) {
      var a = i / S * Math.PI * 2
      P.push(Math.cos(a), Math.sin(a), j); U.push(i / S, j)
    }
    for (i = 0; i < S; i++) { var a0 = i, b0 = i + S + 1; I.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1) }
    return { pos: new Float32Array(P), uv: new Float32Array(U), idx: new Uint16Array(I) }
  }
  // Quads: 'xz' floor/shield (y up), 'xy' sky, 'yz' wall (stands on y=0)
  function quad(kind) {
    var P
    if (kind === 'xz') P = [-.5, 0, .5, .5, 0, .5, .5, 0, -.5, -.5, 0, -.5]
    else if (kind === 'xy') P = [-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]
    else P = [0, 0, .5, 0, 0, -.5, 0, 1, -.5, 0, 1, .5]
    return { pos: new Float32Array(P), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]) }
  }

  // ---------- shaders ----------
  var HEAD = '#version 300 es\nprecision highp float;\n'
  var BLOCK_VS = HEAD + [
    'in vec3 position; in vec3 normal; in vec2 aOffset; in vec2 aScale; in vec2 aInfo;',
    'uniform mat4 uViewProj; uniform float uTime; uniform vec2 uSweep; uniform float uIntro; uniform vec4 uPulse;',
    'uniform vec2 uThreat; uniform float uThreatOn; uniform float uWaveWidth; uniform float uBreathe; uniform float uPulseSpeed; uniform float uHeight;',
    'out vec3 vObjNormal; out vec3 vWorld; out float vWave; out float vPulse; out float vThreat; out float vLocalY;',
    'void main(){',
    ' vec3 origin = vec3(aOffset.x, 0.0, aOffset.y);',
    ' vec2 d = origin.x - uSweep; vec2 waves = exp(-d * d / uWaveWidth); float wave = max(waves.x, waves.y);',
    ' float ring = (length(origin.xz - uPulse.xy) - uPulse.z * uPulseSpeed) / 1.1; float pulse = exp(-ring * ring) * uPulse.w;',
    ' float rise = clamp(uIntro * 1.4 - (6.0 - origin.z) / 50.0, 0.0, 1.0); rise = 1.0 - (1.0 - rise) * (1.0 - rise) * (1.0 - rise);',
    ' float idle = sin(uTime * 0.6 + aInfo.y * 6.2831) * 0.03;',
    ' vThreat = 1.0 - smoothstep(0.2, 0.6, length(origin.xz - uThreat));',
    ' vObjNormal = normal; vLocalY = position.y; vWave = wave; vPulse = pulse;',
    ' float h = (0.2 + aInfo.x * uHeight) * (1.0 + wave * uBreathe + idle + pulse * 1.1 + vThreat * uThreatOn * 0.3) * max(rise, 0.0001);',
    ' vWorld = vec3(origin.x + position.x * aScale.x, position.y * h, origin.z + position.z * aScale.y);',
    ' gl_Position = uViewProj * vec4(vWorld, 1.0);',
    '}'].join('\n')
  var BLOCK_FS = HEAD + [
    'in vec3 vObjNormal; in vec3 vWorld; in float vWave; in float vPulse; in float vThreat; in float vLocalY;',
    'uniform vec3 uAlbedo; uniform vec3 uFlare; uniform vec3 uAmber; uniform vec3 uEmber; uniform float uThreatOn; uniform float uContained;',
    'uniform vec3 uFog; uniform vec3 uEye; uniform vec3 uPLPos[4]; uniform vec3 uPLCol[4];',
    'out vec4 outColor;',
    'const vec3 SKY = vec3(0.1413, 0.1329, 0.1714); const vec3 GROUND = vec3(0.0030, 0.0024, 0.0027);',
    'const vec3 KEY_DIR = vec3(-0.4243, 0.7428, -0.7428); const vec3 KEY = vec3(1.0, 0.4564, 0.2502);',
    'const vec3 FILL_DIR = vec3(0.4851, 0.7276, 0.6063); const vec3 FILL = vec3(0.3231, 0.3419, 0.4508);',
    'void main(){',
    ' vec3 N = vObjNormal;',
    ' vec3 irr = mix(GROUND, SKY, N.y * 0.5 + 0.5) * 1.3;',
    ' irr += KEY * 1.5 * max(dot(N, normalize(KEY_DIR)), 0.0) + FILL * 1.1 * max(dot(N, normalize(FILL_DIR)), 0.0);',
    ' for (int i = 0; i < 4; i++) { vec3 L = uPLPos[i] - vWorld; float d2 = max(dot(L, L), 0.01); irr += uPLCol[i] * max(dot(N, normalize(L)), 0.0) / d2; }',
    ' vec3 col = uAlbedo * 0.84 * irr / 3.14159265;',
    ' float top = step(0.5, N.y); float side = 1.0 - step(0.5, abs(N.y)); float facing = side * max(N.x, 0.0);',
    ' col += uAmber * vWave * (top * 0.1 + facing * 0.22);',
    ' col += mix(uAmber, uFlare, 0.35) * vPulse * (top * 1.6 + side * 0.6);',
    ' col += mix(uFlare, uAmber, uContained) * vThreat * uThreatOn * (top * 1.8 + side * 0.7);',
    ' float fall = 1.0 - vLocalY; float rim = side * (0.3 + 0.7 * fall * fall);',
    ' col += rim * (uEmber * 0.85 + uAmber * vWave * 1.1 + mix(uFlare, uAmber, uContained) * vThreat * uThreatOn * 1.6 + mix(uAmber, uFlare, 0.35) * vPulse * 1.3);',
    ' float f = clamp((distance(vWorld, uEye) - 24.0) / 38.0, 0.0, 1.0);',
    ' outColor = vec4(mix(col, uFog, f), 1.0);',
    '}'].join('\n')

  // Generic vertex shader for quads and lines: world position, uv
  var BASIC_VS = HEAD + 'in vec3 position; in vec2 uv; uniform mat4 uViewProj; uniform mat4 uModel; out vec2 vUv; out vec3 vWorld;\n' +
    'void main(){ vUv = uv; vec4 w = uModel * vec4(position, 1.0); vWorld = w.xyz; gl_Position = uViewProj * w; }'
  var WALL_FS = HEAD + 'in vec2 vUv; uniform vec3 uColor; uniform float uOpacity; out vec4 o;\n' +
    'void main(){ float fall = 1.0 - vUv.y; float ends = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));' +
    ' float a = fall * fall * ends * uOpacity; o = vec4(uColor * a * 1.6, a); }'
  var TRACER_FS = HEAD + 'in vec2 vUv; uniform vec3 uColor; uniform float uOpacity; out vec4 o;\n' +
    'void main(){ float a = vUv.y * vUv.y * uOpacity; o = vec4(uColor * a * 2.0, a); }'
  var FORECAST_FS = HEAD + 'in vec2 vUv; uniform vec3 uColor; uniform float uOpacity; uniform float uLength; uniform float uTime; out vec4 o;\n' +
    'void main(){ float dash = step(0.5, fract(vUv.y * uLength * 2.4 - uTime * 1.6)); float a = dash * uOpacity * (0.45 + vUv.y * 0.55); o = vec4(uColor * a * 1.4, a); }'
  var SHIELD_FS = HEAD + [
    'in vec3 vWorld; uniform vec3 uColor; uniform vec4 uHits[' + POOL + ']; out vec4 o;',
    'float hexEdge(vec2 p){ vec2 r = vec2(1.0, 1.7320508); vec2 h = r * 0.5; vec2 a = mod(p, r) - h; vec2 b = mod(p - h, r) - h;',
    ' vec2 g = abs(dot(a, a) < dot(b, b) ? a : b); return 0.5 - max(dot(g, vec2(0.8660254, 0.5)), g.x); }',
    'void main(){ vec2 xz = vWorld.xz; float e = hexEdge(xz.yx / 0.5); float w = max(fwidth(e), 0.0001) * 1.4;',
    ' float line = 1.0 - smoothstep(0.0, w, e); float a = 0.0;',
    ' for (int i = 0; i < ' + POOL + '; i++) { vec4 hit = uHits[i]; if (hit.w <= 0.0) continue;',
    '  float d = distance(xz, hit.xy); float fade = exp(-hit.z * 1.6) * hit.w; float r = 0.7 + hit.z * 2.6;',
    '  float area = 1.0 - smoothstep(r * 0.35, r, d); float edge = (d - r) / 0.14; float ring = exp(-edge * edge); float core = exp(-d * d * 4.0);',
    '  a += (line * area * 1.2 + ring * 0.45 + core * 0.8) * fade; }',
    ' a = clamp(a, 0.0, 1.0); o = vec4(uColor * a * 1.5, a); }'].join('\n')
  var SKY_FS = HEAD + [
    'in vec3 vWorld; uniform vec3 uEmber; uniform vec3 uAmber; uniform float uTime; uniform float uIntro; uniform vec2 uSweep; out vec4 o;',
    'void main(){ float y = (vWorld.y - 0.4) / 1.8; float x = vWorld.x / 34.0; float band = exp(-y * y) * exp(-x * x);',
    ' float wash = exp(-max(vWorld.y, 0.0) / 5.0) * exp(-x * x * 0.6) * 0.14; vec2 d = (vWorld.x - uSweep) / 7.0;',
    ' float scan = max(exp(-d.x * d.x), exp(-d.y * d.y)) * band; float breathe = 0.9 + sin(uTime * 0.35) * 0.1;',
    ' vec3 c = uEmber * (band * 0.38 + wash) * breathe + uAmber * (band * band * 0.12 + scan * 0.25); o = vec4(c * uIntro, 1.0); }'].join('\n')
  var FLOOR_FS = HEAD + [
    'in vec3 vWorld; uniform vec3 uEmber; uniform vec3 uAmber; uniform vec3 uFlare; uniform vec2 uSweep; uniform vec2 uThreat; uniform float uThreatOn;',
    'uniform float uContained; uniform vec4 uPulse; uniform float uPulseSpeed; uniform float uTime; uniform float uIntro; out vec4 o;',
    'void main(){ vec2 xz = vWorld.xz; float drift = sin(xz.x * 0.32 + uTime * 0.4) * sin(xz.y * 0.27 - uTime * 0.3); float base = 0.3 + 0.18 * drift;',
    ' vec2 d = (xz.x - uSweep) / 3.2; float scan = max(exp(-d.x * d.x), exp(-d.y * d.y)); vec2 t = xz - uThreat;',
    ' float threat = exp(-dot(t, t) / 2.5) * uThreatOn; float ring = (length(xz - uPulse.xy) - uPulse.z * uPulseSpeed) / 1.4; float pulse = exp(-ring * ring) * uPulse.w;',
    ' vec3 c = uEmber * base + uAmber * scan * 1.4 + mix(uFlare, uAmber, uContained) * threat * 3.0 + mix(uAmber, uFlare, 0.35) * pulse * 2.2;',
    ' o = vec4(c * uIntro, 1.0); }'].join('\n')
  // Meteor pieces and shards: instanced boxes in one flat color
  var PIECE_VS = HEAD + 'in vec3 position; in vec4 m0; in vec4 m1; in vec4 m2; in vec4 m3; uniform mat4 uViewProj;\n' +
    'void main(){ gl_Position = uViewProj * mat4(m0, m1, m2, m3) * vec4(position, 1.0); }'
  var FLAT_FS = HEAD + 'uniform vec3 uColor; out vec4 o; void main(){ o = vec4(uColor, 1.0); }'
  // Post: full-screen triangle
  var POST_VS = HEAD + 'in vec2 position; out vec2 vUv; void main(){ vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }'
  var BRIGHT_FS = HEAD + 'in vec2 vUv; uniform sampler2D uTex; uniform float uThreshold; out vec4 o;\n' +
    'void main(){ vec3 c = texture(uTex, vUv).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)); o = vec4(c * smoothstep(uThreshold, uThreshold + 0.01, l), 1.0); }'
  var BLUR_FS = HEAD + 'in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;\n' +
    'void main(){ vec3 c = texture(uTex, vUv).rgb * 0.2270; vec2 s1 = uDir * 1.3846, s2 = uDir * 3.2308;' +
    ' c += (texture(uTex, vUv + s1).rgb + texture(uTex, vUv - s1).rgb) * 0.3162; c += (texture(uTex, vUv + s2).rgb + texture(uTex, vUv - s2).rgb) * 0.0703; o = vec4(c, 1.0); }'
  var FINAL_FS = HEAD + [
    'in vec2 vUv; uniform sampler2D uScene; uniform sampler2D uB0; uniform sampler2D uB1; uniform sampler2D uB2; uniform float uBloom; out vec4 o;',
    'vec3 fit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }',
    'vec3 aces(vec3 c){ const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));',
    ' const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));',
    ' c *= 1.0 / 0.6; c = I * c; c = fit(c); c = O * c; return clamp(c, 0.0, 1.0); }',
    'vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }',
    'void main(){ vec3 c = texture(uScene, vUv).rgb;',
    ' c += uBloom * (texture(uB0, vUv).rgb * 1.0 + texture(uB1, vUv).rgb * 0.8 + texture(uB2, vUv).rgb * 0.6);',
    ' o = vec4(srgb(aces(c)), 1.0); }'].join('\n')

  // ---------- WebGL helpers ----------
  function program(gl, vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      return s
    }
    var p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name) }
    return { p: p, u: u }
  }
  function attr(gl, prog, name, data, size, divisor) {
    var loc = gl.getAttribLocation(prog.p, name)
    if (loc < 0) return null
    var buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, divisor ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
    if (divisor) gl.vertexAttribDivisor(loc, 1)
    return buf
  }
  function mesh(gl, prog, geo) {
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao)
    attr(gl, prog, 'position', geo.pos, 3)
    if (geo.nrm) attr(gl, prog, 'normal', geo.nrm, 3)
    if (geo.uv) attr(gl, prog, 'uv', geo.uv, 2)
    var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW)
    return { vao: vao, count: geo.idx.length }
  }
  // Per-instance 4x4 matrices for a mesh made with mesh()
  function matrixAttr(gl, prog, vao, count) {
    gl.bindVertexArray(vao)
    var data = new Float32Array(count * 16), buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    for (var k = 0; k < 4; k++) {
      var loc = gl.getAttribLocation(prog.p, 'm' + k)
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(loc, 1)
    }
    return { data: data, buf: buf }
  }
  function target(gl, w, h, hdr, depth) {
    var tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    var fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    var rb = null
    if (depth) {
      rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb)
    }
    return { tex: tex, fb: fb, rb: rb, w: w, h: h }
  }
  function freeTarget(gl, t) { if (!t) return; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb) }

  // ---------- the scene ----------
  function createScene(root, canvas, compact, reduce, S, onReady) {
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: false, powerPreference: 'default' })
    if (!gl) return null
    var hdr = !!gl.getExtension('EXT_color_buffer_float')
    gl.getExtension('OES_texture_float_linear')
    var pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)

    var P = {
      block: program(gl, BLOCK_VS, BLOCK_FS), wall: program(gl, BASIC_VS, WALL_FS), tracer: program(gl, BASIC_VS, TRACER_FS),
      forecast: program(gl, BASIC_VS, FORECAST_FS), shield: program(gl, BASIC_VS, SHIELD_FS), sky: program(gl, BASIC_VS, SKY_FS),
      floor: program(gl, BASIC_VS, FLOOR_FS), piece: program(gl, PIECE_VS, FLAT_FS), bright: program(gl, POST_VS, BRIGHT_FS),
      blur: program(gl, POST_VS, BLUR_FS), final: program(gl, POST_VS, FINAL_FS)
    }

    var columns = compact ? COMPACT_COLUMNS : COLUMNS
    var rows = compact ? COMPACT_ROWS : ROWS
    var blocks = buildField(columns, rows)
    var reach = compact ? 4 : Math.min(8, columns * 0.12)
    var targets = blocks.filter(function (b) { return Math.abs(b.x) < reach && b.z < -8 && b.z > -19 })

    // Meshes
    var fieldMesh = mesh(gl, P.block, boxGeometry(0.5))
    attr(gl, P.block, 'aOffset', new Float32Array(blocks.flatMap(function (b) { return [b.x, b.z] })), 2, 1)
    attr(gl, P.block, 'aScale', new Float32Array(blocks.flatMap(function (b) { return [b.sx, b.sz] })), 2, 1)
    attr(gl, P.block, 'aInfo', new Float32Array(blocks.flatMap(function (b) { return b.info })), 2, 1)
    var flatQuad = mesh(gl, P.floor, quad('xz'))
    var shieldQuad = mesh(gl, P.shield, quad('xz'))
    var skyQuad = mesh(gl, P.sky, quad('xy'))
    var wallQuad = mesh(gl, P.wall, quad('yz'))
    var tube = tubeGeometry()
    var tracerTube = mesh(gl, P.tracer, tube)
    var forecastTube = mesh(gl, P.forecast, tube)
    var packetMesh = mesh(gl, P.piece, boxGeometry(0))
    var packetInst = matrixAttr(gl, P.piece, packetMesh.vao, POOL * PACKETS)
    var shardMesh = mesh(gl, P.piece, boxGeometry(0))
    var shardInst = matrixAttr(gl, P.piece, shardMesh.vao, POOL * PACKETS * SHARDS)
    var postVao = gl.createVertexArray(); gl.bindVertexArray(postVao)
    attr(gl, P.final, 'position', new Float32Array([-1, -1, 3, -1, -1, 3]), 2)
    gl.bindVertexArray(null)
    for (var i = 0; i < POOL * PACKETS; i++) hideAt(packetInst.data, i * 16)
    for (i = 0; i < POOL * PACKETS * SHARDS; i++) hideAt(shardInst.data, i * 16)

    // Colors, read only when settings change
    var C = {}
    function applySettings() {
      var s = S()
      C.bg = color(s.backgroundColor); C.block = color(s.blockColor); C.ember = color(s.glowColor)
      C.amber = color(s.scanColor); C.flare = color(s.meteorColor)
      C.packet = color(s.meteorColor, 2.2); C.shard = color(s.shardColor, 2)
      C.bloom = Math.max(0, s.bloom) * BLOOM_SCALE
    }
    applySettings()

    // State
    var U = { sweep: [-999, -999], pulse: [0, 0, 0, 0], threat: [999, 999], threatOn: 0, contained: 0, intro: 0, time: 0 }
    var pointer = { x: 0, y: 0, cx: 0, cy: 0, ndc: [0, 0], inside: false, pick: false }
    var meteors = []
    for (i = 0; i < POOL; i++) meteors.push({ active: false, start: 0, from: v3(), to: v3(), hit: v3(), path: 1, speed: 1, stoppedAt: null, cutAt: null, cutHead: 0, tracer: null, forecast: null, fOpacity: 0, tOpacity: 0, fLen: 1 })
    var lights = []
    for (i = 0; i < POOL + 1; i++) lights.push({ pos: [0, -50, 0], col: [0, 0, 0] })
    var hits = new Float32Array(POOL * 4)
    var press = null, pulse = null, nextMeteor = FIRST_METEOR, clock = 0, wavePhase = 0
    var width = 1, height = 1, eye = [0, 10.5, 15.5], viewProj = null, fov = 32
    var walls = [{ at: -999, op: 0 }, { at: -999, op: 0 }]
    var RT = {}

    function endOf(m) { return m.cutAt !== null ? m.cutAt - m.start : (m.path + (PACKETS - 1) * GAP) / m.speed }
    function setLight(L, p, c, intensity) { L.pos = p.slice(); L.col = [c[0] * intensity, c[1] * intensity, c[2] * intensity] }

    function pickRay(ndc) {
      var f = norm(sub([0, 0.3, -9], eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f)
      var t = Math.tan(fov * Math.PI / 360), a = width / height
      return norm([f[0] + r[0] * ndc[0] * t * a + u[0] * ndc[1] * t, f[1] + r[1] * ndc[0] * t * a + u[1] * ndc[1] * t, f[2] + r[2] * ndc[0] * t * a + u[2] * ndc[1] * t])
    }

    function step(delta) {
      var s = S(), dt = Math.min(delta, 0.1)
      clock += dt
      var now = clock, time = reduce ? STILL_AT : now
      var intro = reduce || !s.riseIn ? 1 : clamp01(now / INTRO_SECONDS)
      U.time = time; U.intro = intro

      var span = columns / 2 + 6
      if (!reduce && now > (s.riseIn ? INTRO_SECONDS * 0.6 : 0)) wavePhase += dt / Math.max(0.1, s.waveDuration)
      for (var w = 0; w < 2; w++) {
        var progress = wavePhase - w / Math.max(1, s.waves)
        U.sweep[w] = reduce || w >= s.waves || progress < 0 ? -999 : -span + (progress % 1) * span * 2
      }

      // A click: a pulse rings out from where it landed and breaks every meteor in flight
      if (pointer.pick) {
        pointer.pick = false
        var dir = pickRay(pointer.ndc), t = dir[1] < 0 ? (0.5 - eye[1]) / dir[1] : -1
        var hx = t > 0 ? eye[0] + dir[0] * t : dir[0] * 40, hz = t > 0 ? eye[2] + dir[2] * t : 6 - rows
        pulse = { x: Math.min(columns / 2, Math.max(-columns / 2, hx)), z: Math.min(6, Math.max(6 - rows, hz)), start: now }
        meteors.forEach(function (m) {
          var head = (now - m.start) * m.speed
          if (!m.active || m.stoppedAt !== null || head < 0.4) return
          m.cutAt = now; m.cutHead = head; m.stoppedAt = now
        })
      }
      var sent = pulse
      if (sent) {
        var pt = now - sent.start
        U.pulse = [sent.x, sent.z, pt, 1 - smooth(clamp01(pt / PULSE_LIFE))]
        if (pt > PULSE_LIFE) pulse = null
      } else U.pulse[3] = 0
      var left = 1 - clamp01((sent ? now - sent.start : PULSE_LIFE) / (PULSE_LIFE * 0.6))
      setLight(lights[POOL], sent ? [sent.x, 1.6, sent.z] : lights[POOL].pos, C.amber, IMPACT_FLASH * left * left)

      // A new meteor toward a block in the middle of the field
      if (s.meteors && !reduce && intro >= 1 && now > nextMeteor && targets.length) {
        var slot = meteors.find(function (m) { return !m.active })
        if (slot) {
          var goal = targets[Math.floor(hash(now, 77) * targets.length)], side = hash(now, 13) > 0.5 ? 1 : -1
          slot.active = true; slot.start = now; slot.stoppedAt = null; slot.cutAt = null
          slot.to = [goal.x, 0.2 + goal.info[0] * s.fieldHeight, goal.z]
          slot.from = [goal.x + side * (5 + hash(now, 21) * 3), SHIELD_HEIGHT + 5.6 + hash(now, 23) * 0.8, goal.z - 3 - hash(now, 29) * 3]
          slot.hit = lerpV(slot.from, slot.to, (slot.from[1] - SHIELD_HEIGHT) / (slot.from[1] - slot.to[1]))
          slot.path = dist(slot.from, slot.hit)
          slot.speed = slot.path / Math.max(0.2, s.meteorFlight)
        }
        nextMeteor = now + Math.max(0.3, s.meteorInterval)
      }

      var latest = null, TIP = v3(), TAIL = v3(), ORIGIN = v3()
      meteors.forEach(function (m, k) {
        var L = lights[k]
        m.tracer = m.forecast = null
        if (!m.active) {
          setLight(L, L.pos, [0, 0, 0], 0)
          hits[k * 4 + 3] = 0
          for (var j = 0; j < PACKETS; j++) {
            hideAt(packetInst.data, (k * PACKETS + j) * 16)
            for (var q = 0; q < SHARDS; q++) hideAt(shardInst.data, ((k * PACKETS + j) * SHARDS + q) * 16)
          }
          return
        }
        if (!latest || m.start > latest.start) latest = m
        var age = now - m.start, cut = m.cutAt !== null, head = cut ? m.cutHead : age * m.speed
        if (m.stoppedAt === null && head >= m.path) m.stoppedAt = now
        var since = m.stoppedAt === null ? 0 : now - m.stoppedAt
        var ending = Math.max(0, age - endOf(m))
        var D = norm(sub(m.hit, m.from))

        if (m.stoppedAt === null) setLight(L, [m.to[0], m.to[1] + 1.3, m.to[2]], C.flare, THREAT_GLOW * smooth(clamp01(age / 0.5)) * (0.85 + Math.sin(now * 3) * 0.15))
        else setLight(L, cut ? addS(v3(), m.from, D, m.cutHead) : m.hit, C.amber, IMPACT_FLASH * Math.exp(-since * 2.4))

        for (j = 0; j < PACKETS; j++) {
          var along = head - j * GAP, pi = (k * PACKETS + j) * 16
          if (!cut && along >= 0 && along < m.path) {
            var sc = PACKET_SIZE * (j === 0 ? 1.3 : 1 - j * 0.07) * smooth(clamp01(along / 0.6))
            compose(packetInst.data, pi, addS(v3(), m.from, D, along), age * 2.4 + j, age * 1.8 + j * 0.6, 0, sc, sc, sc)
          } else hideAt(packetInst.data, pi)
          var broken = cut ? now - m.cutAt : age - (m.path + j * GAP) / m.speed
          var existed = !cut || (along >= 0 && along < m.path)
          if (cut) addS(ORIGIN, m.from, D, Math.max(0, along)); else ORIGIN = m.hit.slice()
          for (q = 0; q < SHARDS; q++) {
            var si = ((k * PACKETS + j) * SHARDS + q) * 16
            if (existed && broken >= 0 && broken < SHARD_LIFE) {
              var angle = (q / SHARDS) * Math.PI * 2 + j * 1.3 + k, spread = broken * (1.4 + hash(j + k * 7, q) * 1.4)
              var life = 1 - broken / SHARD_LIFE, ss = Math.max(0.0001, 0.06 * life)
              compose(shardInst.data, si, [ORIGIN[0] + Math.cos(angle) * spread, ORIGIN[1] + broken * (hash(q, j) - 0.35) * 1.6, ORIGIN[2] + Math.sin(angle) * spread],
                broken * 6 + q, broken * 5 + j, 0, ss, ss, ss)
            } else hideAt(shardInst.data, si)
          }
        }

        addS(TIP, m.from, D, Math.min(m.path, head))
        addS(TAIL, m.from, D, Math.min(m.path, Math.max(0, head - (PACKETS - 1) * GAP - 0.4)))
        if (!cut && dist(TAIL, TIP) > 0.02) { m.tracer = lineMatrix(TAIL, TIP, 0.018); m.tOpacity = 0.55 * smooth(clamp01(age / 0.3)) }
        var fl = dist(TIP, m.to)
        if (fl > 0.02) m.forecast = lineMatrix(TIP, m.to, 0.016)
        m.fLen = fl
        m.fOpacity = m.stoppedAt === null ? 0.32 * smooth(clamp01(age / 0.5)) : 0.32 * (1 - smooth(clamp01(since / 0.9)))
        if (m.stoppedAt === null || cut) hits[k * 4 + 3] = 0
        else { hits[k * 4] = m.hit[0]; hits[k * 4 + 1] = m.hit[2]; hits[k * 4 + 2] = ending; hits[k * 4 + 3] = 1 }
        if (ending > INTERCEPT_FADE) m.active = false
      })

      if (latest) {
        var fe = Math.max(0, now - latest.start - endOf(latest))
        U.threat = [latest.to[0], latest.to[2]]
        U.contained = latest.stoppedAt === null ? 0 : 1
        U.threatOn = latest.stoppedAt === null ? 0.7 + Math.sin(now * 3) * 0.2 : 1 - smooth(clamp01(fe / INTERCEPT_FADE))
      } else U.threatOn = 0

      for (w = 0; w < 2; w++) {
        walls[w].at = U.sweep[w]
        walls[w].op = U.sweep[w] > -900 ? s.wallGlow * smooth(clamp01((intro - 0.6) / 0.4)) : 0
      }

      // Camera: a slow drift and a lean toward the cursor
      var ease = 1 - Math.exp(-dt * 2.5)
      pointer.cx += ((reduce || !pointer.inside ? 0 : pointer.x) - pointer.cx) * ease
      pointer.cy += ((reduce || !pointer.inside ? 0 : pointer.y) - pointer.cy) * ease
      var portrait = width / height < 1
      fov = portrait ? 48 : 32
      eye = [(reduce ? 0 : Math.sin(time * 0.05) * 1.2) + pointer.cx * s.parallax, (portrait ? 13 : 10.5) - pointer.cy * s.parallax * 0.4, portrait ? 16 : 15.5]
      viewProj = mul(perspective(fov, width / height, 0.5, 90), lookAtView(eye, [0, 0.3, -9]))
      return !reduce || pulse !== null
    }

    function u3(p, n, v) { gl.uniform3fv(p.u[n], v) }
    function drawBasic(prog, m, model) {
      gl.useProgram(prog.p)
      gl.uniformMatrix4fv(prog.u.uViewProj, false, viewProj)
      gl.uniformMatrix4fv(prog.u.uModel, false, model)
      gl.bindVertexArray(m.vao)
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0)
    }

    function render() {
      var W = RT.scene.w, H = RT.scene.h
      gl.bindFramebuffer(gl.FRAMEBUFFER, RT.scene.fb)
      gl.viewport(0, 0, W, H)
      gl.clearColor(C.bg[0], C.bg[1], C.bg[2], 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE)

      // Blocks
      var b = P.block
      gl.useProgram(b.p)
      gl.uniformMatrix4fv(b.u.uViewProj, false, viewProj)
      gl.uniform1f(b.u.uTime, U.time); gl.uniform2fv(b.u.uSweep, U.sweep); gl.uniform1f(b.u.uIntro, U.intro)
      gl.uniform4fv(b.u.uPulse, U.pulse); gl.uniform2fv(b.u.uThreat, U.threat); gl.uniform1f(b.u.uThreatOn, U.threatOn)
      gl.uniform1f(b.u.uContained, U.contained)
      var s = S()
      gl.uniform1f(b.u.uWaveWidth, s.waveWidth); gl.uniform1f(b.u.uBreathe, s.waveLift); gl.uniform1f(b.u.uPulseSpeed, s.pulseSpeed); gl.uniform1f(b.u.uHeight, s.fieldHeight)
      u3(b, 'uAlbedo', C.block); u3(b, 'uFlare', C.flare); u3(b, 'uAmber', C.amber); u3(b, 'uEmber', C.ember); u3(b, 'uFog', C.bg); u3(b, 'uEye', eye)
      gl.uniform3fv(b.u.uPLPos, new Float32Array(lights.flatMap(function (L) { return L.pos })))
      gl.uniform3fv(b.u.uPLCol, new Float32Array(lights.flatMap(function (L) { return L.col })))
      gl.bindVertexArray(fieldMesh.vao)
      gl.drawElementsInstanced(gl.TRIANGLES, fieldMesh.count, gl.UNSIGNED_SHORT, 0, blocks.length)
      gl.disable(gl.CULL_FACE)

      // Floor under the blocks
      var f = P.floor
      gl.useProgram(f.p)
      u3(f, 'uEmber', C.ember); u3(f, 'uAmber', C.amber); u3(f, 'uFlare', C.flare)
      gl.uniform2fv(f.u.uSweep, U.sweep); gl.uniform2fv(f.u.uThreat, U.threat); gl.uniform1f(f.u.uThreatOn, U.threatOn); gl.uniform1f(f.u.uContained, U.contained)
      gl.uniform4fv(f.u.uPulse, U.pulse); gl.uniform1f(f.u.uPulseSpeed, s.pulseSpeed); gl.uniform1f(f.u.uTime, U.time); gl.uniform1f(f.u.uIntro, U.intro)
      drawBasic(f, flatQuad, planeMatrix(0, 0.001, 6.5 - rows / 2, columns, 1, rows))

      // Meteor pieces and shards
      var pc = P.piece
      gl.useProgram(pc.p); gl.uniformMatrix4fv(pc.u.uViewProj, false, viewProj)
      gl.uniform3fv(pc.u.uColor, C.packet)
      gl.bindVertexArray(packetMesh.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, packetInst.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, packetInst.data)
      gl.drawElementsInstanced(gl.TRIANGLES, packetMesh.count, gl.UNSIGNED_SHORT, 0, POOL * PACKETS)
      gl.uniform3fv(pc.u.uColor, C.shard)
      gl.bindVertexArray(shardMesh.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, shardInst.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, shardInst.data)
      gl.drawElementsInstanced(gl.TRIANGLES, shardMesh.count, gl.UNSIGNED_SHORT, 0, POOL * PACKETS * SHARDS)

      // Additive layers: horizon, scan walls, shield, trails and paths
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false)
      var sk = P.sky
      gl.useProgram(sk.p); u3(sk, 'uEmber', C.ember); u3(sk, 'uAmber', C.amber)
      gl.uniform1f(sk.u.uTime, U.time); gl.uniform1f(sk.u.uIntro, smooth(U.intro)); gl.uniform2fv(sk.u.uSweep, U.sweep)
      drawBasic(sk, skyQuad, planeMatrix(0, 4, 6 - rows - 10, 150, 26, 1))
      var wl = P.wall
      walls.forEach(function (w) {
        if (w.op <= 0) return
        gl.useProgram(wl.p); u3(wl, 'uColor', C.amber); gl.uniform1f(wl.u.uOpacity, w.op)
        drawBasic(wl, wallQuad, planeMatrix(w.at, 0, 6 - rows / 2, 1, WALL_HEIGHT, rows + 4))
      })
      var sh = P.shield
      gl.useProgram(sh.p); u3(sh, 'uColor', C.amber); gl.uniform4fv(sh.u.uHits, hits)
      drawBasic(sh, shieldQuad, planeMatrix(0, SHIELD_HEIGHT, 6 - rows / 2, columns + 8, 1, rows + 8))
      meteors.forEach(function (m) {
        if (!m.active) return
        if (m.tracer) { gl.useProgram(P.tracer.p); u3(P.tracer, 'uColor', C.flare); gl.uniform1f(P.tracer.u.uOpacity, m.tOpacity); drawBasic(P.tracer, tracerTube, m.tracer) }
        if (m.forecast && m.fOpacity > 0) {
          var fc = P.forecast
          gl.useProgram(fc.p); u3(fc, 'uColor', C.flare); gl.uniform1f(fc.u.uOpacity, m.fOpacity); gl.uniform1f(fc.u.uLength, m.fLen); gl.uniform1f(fc.u.uTime, clock)
          drawBasic(fc, forecastTube, m.forecast)
        }
      })
      gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST)

      // Bloom: bright parts, blurred at three sizes
      gl.bindVertexArray(postVao)
      var blooms = [RT.b0, RT.b1, RT.b2]
      if (C.bloom > 0) {
        var src = RT.scene
        blooms.forEach(function (t, n) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h)
          if (n === 0) {
            gl.useProgram(P.bright.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex)
            gl.uniform1i(P.bright.u.uTex, 0); gl.uniform1f(P.bright.u.uThreshold, BLOOM_THRESHOLD)
          } else {
            gl.useProgram(P.blur.p); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform1i(P.blur.u.uTex, 0); gl.uniform2f(P.blur.u.uDir, 0, 0)
          }
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          // separable blur through the matching temp target
          gl.useProgram(P.blur.p); gl.uniform1i(P.blur.u.uTex, 0)
          var tmp = RT['t' + n]
          gl.bindFramebuffer(gl.FRAMEBUFFER, tmp.fb); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform2f(P.blur.u.uDir, 1 / t.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.bindTexture(gl.TEXTURE_2D, tmp.tex); gl.uniform2f(P.blur.u.uDir, 0, 1 / t.h); gl.drawArrays(gl.TRIANGLES, 0, 3)
          src = t
        })
      }

      // Final: scene + bloom, ACES tone mapping, sRGB
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height)
      var fn = P.final
      gl.useProgram(fn.p)
      ;[RT.scene, RT.b0, RT.b1, RT.b2].forEach(function (t, n) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t.tex) })
      gl.uniform1i(fn.u.uScene, 0); gl.uniform1i(fn.u.uB0, 1); gl.uniform1i(fn.u.uB1, 2); gl.uniform1i(fn.u.uB2, 3)
      gl.uniform1f(fn.u.uBloom, C.bloom)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.activeTexture(gl.TEXTURE0)
    }

    function resize() {
      width = Math.max(1, root.clientWidth); height = Math.max(1, root.clientHeight)
      var W = Math.round(width * pixelRatio), H = Math.round(height * pixelRatio)
      canvas.width = W; canvas.height = H
      ;['scene', 'b0', 'b1', 'b2', 't0', 't1', 't2'].forEach(function (k) { freeTarget(gl, RT[k]) })
      RT.scene = target(gl, W, H, hdr, true)
      ;[2, 4, 8].forEach(function (d, n) {
        var w = Math.max(1, Math.round(W / d)), h = Math.max(1, Math.round(H / d))
        RT['b' + n] = target(gl, w, h, hdr, false); RT['t' + n] = target(gl, w, h, hdr, false)
      })
      requestFrame()
    }

    // Loop: only while on screen and the tab is visible; under reduced motion, draws on demand
    var frameId = 0, last = 0, pending = 2, visible = false, ready = false, disposed = false
    function loop(t) {
      frameId = 0
      var delta = last ? (t - last) / 1000 : 1 / 60
      var keepGoing = step(delta)
      last = t
      render()
      if (!ready) { ready = true; onReady() }
      if (pending > 0) pending--
      if (visible && !document.hidden && !disposed && (keepGoing || pending > 0)) frameId = requestAnimationFrame(loop)
      else last = 0
    }
    function wake() { if (!frameId && visible && !document.hidden && !disposed) frameId = requestAnimationFrame(loop) }
    function requestFrame() { pending = Math.max(pending, 2); wake() }

    // The camera leans toward a mouse; a still press sends a pulse. Read on the parent, since the background takes no pointer events
    var host = root.parentElement || root
    function locate(e) {
      var r = canvas.getBoundingClientRect()
      pointer.ndc = [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]
      pointer.x = pointer.ndc[0]; pointer.y = -pointer.ndc[1]
    }
    function onMove(e) { if (e.pointerType !== 'mouse') return; locate(e); pointer.inside = true }
    function onLeave() { pointer.inside = false }
    function onDown(e) {
      var onControl = e.target instanceof Element && !!e.target.closest(NO_PULSE)
      press = onControl ? null : { x: e.clientX, y: e.clientY }
    }
    function onUp(e) {
      var start = press
      press = null
      if (!S().clickPulse || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return
      locate(e); pointer.pick = true; requestFrame()
    }
    var resizer = new ResizeObserver(resize)
    var onScreen = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; wake() })
    resize()
    resizer.observe(root); onScreen.observe(root)
    host.addEventListener('pointermove', onMove); host.addEventListener('pointerleave', onLeave)
    host.addEventListener('pointerdown', onDown); host.addEventListener('pointerup', onUp)
    document.addEventListener('visibilitychange', wake)

    return {
      update: function () { applySettings(); requestFrame() },
      dispose: function () {
        disposed = true; cancelAnimationFrame(frameId); resizer.disconnect(); onScreen.disconnect()
        host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerleave', onLeave)
        host.removeEventListener('pointerdown', onDown); host.removeEventListener('pointerup', onUp)
        document.removeEventListener('visibilitychange', wake)
        var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext()
      }
    }
  }

  // ---------- mount ----------
  function num(v, d) { var n = parseFloat(v); return isFinite(n) ? n : d }
  function bool(v, d) { return v == null ? d : v !== 'false' }

  function mount(root, opts) {
    var d = root.dataset
    var s = Object.assign({
      backgroundColor: d.background || '#060405', blockColor: d.blockColor || '#2d2a2e', glowColor: d.glow || '#bb3414',
      scanColor: d.scan || '#fbac2d', meteorColor: d.meteor || '#ee2301', shardColor: d.shard || '#ff6a3d',
      fieldHeight: num(d.fieldHeight, 1.1), waves: num(d.waves, 2), waveDuration: num(d.waveDuration, 8),
      waveWidth: num(d.waveWidth, 12), waveLift: num(d.waveLift, 0.32), wallGlow: num(d.wallGlow, 0.35),
      meteors: bool(d.meteors, true), meteorInterval: num(d.meteorInterval, 3.6), meteorFlight: num(d.meteorFlight, 2.2),
      clickPulse: bool(d.clickPulse, true), pulseSpeed: num(d.pulseSpeed, 16), parallax: num(d.parallax, 0.8),
      bloom: num(d.bloom, 0.5), vignette: num(d.vignette, 0.45), riseIn: bool(d.riseIn, true)
    }, opts || {})
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

    root.classList.add('mg-root')
    root.setAttribute('aria-hidden', 'true')
    root.style.backgroundColor = s.backgroundColor
    root.style.setProperty('--mg-glow', s.glowColor)
    var canvas = document.createElement('canvas')
    canvas.className = 'mg-canvas'
    var shade = document.createElement('div')
    shade.className = 'mg-vignette'
    shade.style.backgroundImage = 'radial-gradient(ellipse at center, transparent 45%, rgb(0 0 0 / ' + clamp01(s.vignette) + ') 100%)'
    root.appendChild(canvas); root.appendChild(shade)

    var handle = null, compact = null
    function build() {
      var c = root.clientWidth < COMPACT_WIDTH
      if (c === compact) return
      compact = c
      if (handle) handle.dispose()
      if (handle) { var fresh = canvas.cloneNode(); canvas.replaceWith(fresh); canvas = fresh }
      try {
        handle = createScene(root, canvas, compact, reduce, function () { return s }, function () { canvas.classList.add('is-ready') })
      } catch (err) {
        handle = null
        if (window.console) console.warn('Meteor grid could not start:', err)
      }
      if (!handle) canvas.remove()   // No WebGL2: the still glow stays
    }
    new ResizeObserver(build).observe(root)
    build()
    return { update: function (next) { Object.assign(s, next || {}); if (handle) handle.update() } }
  }

  function auto() {
    document.querySelectorAll('[data-meteor-grid]').forEach(function (el) {
      if (el.__mg) return
      el.__mg = mount(el)
    })
  }
  window.MeteorGrid = { mount: mount }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto)
  else auto()
})()
