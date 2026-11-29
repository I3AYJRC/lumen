/* ------------------------------------------------------------------
   flow.js — 流光粒子光场
   A hand-written WebGL2 light field: ~90k particles flowing along a
   turbulent ribbon, additive HDR, two-level bloom, filmic composite.
   No libraries.
   ------------------------------------------------------------------ */

const PARTICLE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in float aSeed;
layout(location = 1) in float aLane;
layout(location = 2) in vec4 aRand;

uniform float uTime;
uniform float uDpr;
uniform float uAspect;
uniform vec2 uMouse;

// pointer force field: xy = screen uv, z = strength
uniform vec3 uTrail[6];

out vec3 vColor;
out float vAlpha;
out vec2 vDir;

#define PI 3.14159265359

void main() {
  float speed = 0.021 + 0.031 * aRand.x;
  float s = fract(aSeed + uTime * speed);

  // --- ribbon centreline (screen uv, y down) -------------------------
  float wob = 0.014 * sin(uTime * 0.16 + s * 3.1) * s;
  float cx = 0.445 - 0.105 * sin(PI * s) + 0.235 * pow(s, 2.2) + wob;
  float cy = -0.13 + 1.31 * s;

  // --- lateral spread, widening downstream ---------------------------
  float width = 0.016 + 0.082 * pow(s, 1.35);
  float xs = clamp(uAspect / 1.7, 0.60, 1.05);
  float sway = 0.78 + 0.30 * sin(s * 5.0 + uTime * 0.16 + aLane * 1.6);
  float lane = aLane * width * sway;

  // --- filament turbulence -------------------------------------------
  float n1 = sin(s * 16.0 + aLane * 3.4 + uTime * 0.26);
  float n2 = cos(s * 11.0 - aLane * 6.0 + uTime * 0.19);
  vec2 curl = vec2(n1 * 0.030 + n2 * 0.009, n2 * 0.012) * (0.4 + s * 1.3);

  vec2 uv;
  uv.x = cx + (lane + curl.x) * xs + uMouse.x * (0.010 + 0.020 * s);
  uv.y = cy + curl.y + uMouse.y * 0.010;

  // --- pointer force field --------------------------------------------
  // The cursor behaves like a solid body in a stream: particles are
  // deflected around it and sprayed outward, so nothing piles up into a
  // hard ring — the cloud thins out and disperses instead.
  vec2 ca = (uv - 0.5) * vec2(uAspect, 1.0);
  float hit = 0.0;
  vec2 pushDir = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 tr = uTrail[i];
    if (tr.z < 0.004) continue;
    vec2 tc = (tr.xy - 0.5) * vec2(uAspect, 1.0);
    vec2 dm = ca - tc;
    float d = length(dm) + 1e-4;
    float ang0 = atan(dm.y, dm.x);

    // irregular, breathing obstacle radius
    float R = 0.125 * (0.82 + 0.32 * tr.z);
    R *= 0.74 + 0.42 * aRand.z;
    R *= 1.0 + 0.22 * sin(ang0 * 2.0 + aRand.w * 6.283 + uTime * 0.6);

    float infl = 1.0 - smoothstep(0.0, R, d);
    infl = pow(infl, 1.6);
    float sHit = infl * tr.z;
    hit = max(hit, sHit);

    vec2 dir = dm / d;
    vec2 tang = vec2(-dir.y, dir.x);

    // deflect along the surface (flow around a body) ...
    ca += (dir * 0.62 + tang * 0.50) * sHit * R;
    // ... then scatter, so the displaced particles dissolve instead of
    // condensing into a shell
    vec2 spray = vec2(aRand.z - 0.5, aRand.w - 0.5);
    ca += (normalize(spray + 1e-4) * 0.55 + dir * 0.45) * sHit * R;
    pushDir += dir * sHit;
  }
  uv = ca / vec2(uAspect, 1.0) + 0.5;

  // --- depth ----------------------------------------------------------
  float z = 0.70 + 0.80 * aRand.y;
  vec2 p = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);

  // --- size / twinkle --------------------------------------------------
  float dx = -0.105 * PI * cos(PI * s) + 0.235 * 2.2 * pow(max(s, 1e-4), 1.2);
  vec2 flowDir = normalize(vec2(dx * uAspect, 1.31) + vec2(1e-5, 0.0));
  // particles caught by the pointer's field smear slightly along the push
  vec2 pdir = length(pushDir) > 1e-4 ? normalize(pushDir) : flowDir;
  vDir = normalize(mix(flowDir, pdir, clamp(hit * 0.55, 0.0, 0.55)));

  float big = pow(aRand.z, 3.0);
  float size = (1.0 + 9.5 * big) * (1.0 + 0.9 * hit);
  gl_PointSize = max(1.0, size * uDpr / z);

  float tw = 0.5 + 0.5 * sin(uTime * (1.0 + 3.2 * aRand.w) + aRand.w * 47.0);
  tw = 0.30 + 0.70 * tw * tw;

  float edge = smoothstep(1.0, 0.25, abs(aLane));
  float gate = smoothstep(0.0, 0.075, s) * smoothstep(0.97, 0.84, s);
  float head = smoothstep(0.20, 0.0, s);
  float core = exp(-aLane * aLane * 3.2);

  vAlpha = gate * (0.20 + 0.80 * edge) * (0.45 + 0.55 * tw)
         * (0.45 + 0.55 * core) * (0.55 + 1.7 * head) * 0.95;
  // thinned out where the flow is being pushed aside
  vAlpha *= 1.0 - 0.45 * hit;

  vec3 cCool = vec3(0.50, 0.73, 1.00);
  vec3 cWhite = vec3(0.88, 0.95, 1.00);
  vec3 col = mix(cCool, cWhite, pow(aRand.w, 0.7));
  if (aRand.x > 0.984) col = vec3(1.0, 0.78, 0.50);
  vColor = col;

  gl_Position = vec4(p, 0.0, 1.0);
}`;

const PARTICLE_FRAG = `#version 300 es
precision highp float;

in vec3 vColor;
in float vAlpha;
in vec2 vDir;
out vec4 fragColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  vec2 perp = vec2(-vDir.y, vDir.x);
  float u = dot(d, vDir) + 0.26;
  float v = dot(d, perp);
  float r2 = u * u * 3.1 + v * v * 15.0;
  if (r2 > 2.4) discard;
  float core = exp(-r2 * 2.6);
  float halo = exp(-r2 * 0.95) * 0.22;
  float a = (core + halo) * vAlpha;
  fragColor = vec4(vColor * a, a);
}`;

const BAND_VERT = `#version 300 es
precision highp float;

layout(location = 0) in float aS;
layout(location = 1) in float aSide;

uniform float uTime;
uniform float uAspect;

out float vS;
out float vSide;

#define PI 3.14159265359

vec2 curve(float s) {
  float wob = 0.014 * sin(uTime * 0.16 + s * 3.1) * s;
  float x = 0.445 - 0.105 * sin(PI * s) + 0.235 * pow(s, 2.2) + wob;
  float y = -0.13 + 1.31 * s;
  return vec2(x, y);
}

void main() {
  float s = aS;
  vec2 c0 = curve(s);
  vec2 c1 = curve(min(s + 0.004, 1.0));
  vec2 tg = normalize(c1 - c0 + vec2(1e-5, 0.0));
  vec2 nr = vec2(-tg.y, tg.x);

  float xs = clamp(uAspect / 1.7, 0.60, 1.05);
  float w = (0.007 + 0.086 * pow(s, 1.55)) * (1.0 + 0.20 * sin(s * 13.0 + uTime * 0.55));
  vec2 uv = c0 + nr * aSide * w * 0.62;
  uv.x += (0.011 * sin(s * 7.0 + uTime * 0.4)) * xs;

  vS = s;
  vSide = aSide;
  gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0);
}`;

const BAND_FRAG = `#version 300 es
precision highp float;

in float vS;
in float vSide;
out vec4 fragColor;

uniform float uTime;

void main() {
  float edge = pow(max(0.0, 1.0 - abs(vSide)), 2.4);
  float along = smoothstep(0.0, 0.10, vS) * smoothstep(0.98, 0.86, vS);
  float head = smoothstep(0.22, 0.0, vS);
  float streak = 0.70 + 0.30 * sin(vS * 64.0 + uTime * 1.05 + vSide * 1.8);
  float a = edge * along * (0.06 + 0.26 * head) * streak;
  vec3 col = mix(vec3(0.36, 0.60, 0.95), vec3(0.95, 0.99, 1.00), head * 0.85);
  fragColor = vec4(col * a, a);
}`;

const BOKEH_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in float aSeed;

uniform float uTime;
uniform float uDpr;
uniform float uAspect;

out float vHue;
out float vAlpha;

void main() {
  float t = uTime * 0.06;
  vec2 uv = aPos + vec2(
    sin(t * 1.7 + aSeed * 6.1) * 0.022,
    cos(t * 1.3 + aSeed * 9.7) * 0.016
  );
  vec2 p = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  gl_Position = vec4(p, 0.0, 1.0);
  gl_PointSize = aSize * uDpr * (1.0 + 0.10 * sin(uTime * 0.4 + aSeed * 12.0));
  vHue = aSeed;
  vAlpha = 0.5 + 0.5 * sin(uTime * 0.25 + aSeed * 20.0);
}`;

const BOKEH_FRAG = `#version 300 es
precision highp float;

in float vHue;
in float vAlpha;
out vec4 fragColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float a = exp(-r2 * 4.2) * (0.30 + 0.70 * vAlpha) * 0.17;
  vec3 cold = vec3(0.045, 0.115, 0.205);
  vec3 warm = vec3(0.075, 0.155, 0.245);
  vec3 col = mix(cold, warm, vHue);
  fragColor = vec4(col * a, a);
}`;

const FS_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BRIGHT_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uTex;
uniform float uThreshold;
out vec4 fragColor;

void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThreshold, uThreshold + 0.55, br);
  fragColor = vec4(c * k, 1.0);
}`;

const BLUR_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;

void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.2270270270;
  c += texture(uTex, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture(uTex, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture(uTex, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture(uTex, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  fragColor = vec4(c, 1.0);
}`;

const COMPOSITE_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform vec2 uRes;
uniform float uTime;
uniform float uAspect;
uniform float uOpacity;
uniform float uScroll;
uniform float uDebug;
uniform vec2 uBloom;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  // texture space (v = 0 at the bottom) and design space (y = 0 at the top)
  vec2 tuv = vUv;
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 c = uv - 0.5;
  vec2 ca = c * vec2(uAspect, 1.0);

  // --- background -----------------------------------------------------
  vec3 bg = vec3(0.005, 0.008, 0.015);
  bg += vec3(0.010, 0.026, 0.048) * exp(-dot(ca - vec2(-0.20, 0.44), ca - vec2(-0.20, 0.44)) * 6.0);
  bg += vec3(0.006, 0.015, 0.028) * exp(-dot(ca - vec2(0.12, -0.40), ca - vec2(0.12, -0.40)) * 8.0);
  bg *= 1.0 - 0.68 * smoothstep(0.26, 1.05, length(ca));

  if (uDebug > 0.5) {
    vec3 dbg = texture(uScene, tuv).rgb * 8.0;
    if (uDebug > 1.5) dbg = bg * 12.0;
    if (uDebug > 2.5) dbg = aces((bg + texture(uScene, tuv).rgb) * 1.08) * 12.0;
    fragColor = vec4(dbg, 1.0);
    return;
  }

  // --- light ----------------------------------------------------------
  vec3 scene = texture(uScene, tuv).rgb;
  vec3 b1 = texture(uBloom1, tuv).rgb;
  vec3 b2 = texture(uBloom2, tuv).rgb;

  vec2 hp = vec2(0.405, -0.02);
  vec2 hd = (uv - hp) * vec2(uAspect, 1.0);
  float hg = exp(-(hd.x * hd.x * 62.0 + hd.y * hd.y * 13.0)) * 1.10
           + exp(-dot(hd, hd) * 9.0) * 0.13;
  hg *= 0.86 + 0.14 * sin(uTime * 1.6);

  vec3 col = bg + scene + b1 * uBloom.x + b2 * uBloom.y;
  col += vec3(0.72, 0.85, 1.00) * hg * 0.75;

  col = aces(col * 1.08);
  col = pow(col, vec3(1.0 / 2.2));

  // --- grain + vignette ----------------------------------------------
  float g = hash(uv * uRes + fract(uTime) * 91.7) - 0.5;
  col += g * 0.016;

  col *= 1.0 - 0.32 * smoothstep(0.50, 1.12, length(ca));
  col *= uOpacity;

  fragColor = vec4(col, 1.0);
}`;

/* ------------------------------------------------------------------ */

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error("Shader compile error: " + log);
  }
  return sh;
}

function program(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error("Program link error: " + gl.getProgramInfoLog(p));
  }
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { prog: p, u: uniforms };
}

function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export class FlowField {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.opts = Object.assign(
      { count: 90000, dprCap: 1.9, onStats: null },
      options
    );
    this.gl = null;
    this.running = false;
    this.paused = false;
    this.visible = true;
    this.opacity = 1;
    this.time = 0;
    this.last = 0;
    this.frames = 0;
    this.fpsSmooth = 60;
    this.quality = 1;
    this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false };
    this.trail = [];
    this.trailBuf = new Float32Array(18);
    this.testPointer = null;
    this.raf = 0;
    this.w = 0;
    this.h = 0;
    this.layers = { bokeh: true, band: false, particles: true, bloom: true };
    this.dpr = 1;
    this.fallback = false;
    this._onResize = () => this.resize();
  }

  init() {
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      this.initFallback();
      return false;
    }
    this.gl = gl;

    try {
      this.particles = program(gl, PARTICLE_VERT, PARTICLE_FRAG);
      this.band = program(gl, BAND_VERT, BAND_FRAG);
      this.bokeh = program(gl, BOKEH_VERT, BOKEH_FRAG);
      this.bright = program(gl, FS_VERT, BRIGHT_FRAG);
      this.blur = program(gl, FS_VERT, BLUR_FRAG);
      this.composite = program(gl, FS_VERT, COMPOSITE_FRAG);
    } catch (err) {
      this.error = err && err.message ? err.message : String(err);
      console.error(err);
      this.initFallback();
      return false;
    }

    this.emptyVao = gl.createVertexArray();

    // particle buffer
    const count = this.opts.count;
    const data = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      const spray = Math.random() < 0.13;
      let lane;
      if (spray) {
        lane = (Math.random() < 0.5 ? -1 : 1) * (1.0 + Math.pow(Math.random(), 2) * 2.0);
      } else {
        lane = Math.max(-1, Math.min(1, gauss() * 0.34));
      }
      data[o] = Math.random();                    // seed
      data[o + 1] = lane;                         // lane
      data[o + 2] = Math.random();                // speed jitter
      data[o + 3] = Math.random();                // depth
      data[o + 4] = Math.pow(Math.random(), 1.5); // size
      data[o + 5] = Math.random();                // colour
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = 6 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 1, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 8);
    this.particleVao = vao;
    this.count = count;
    this.drawCount = count;

    // band geometry
    const SEG = 260;
    const band = new Float32Array((SEG + 1) * 2 * 2);
    let bi = 0;
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG;
      band[bi++] = s; band[bi++] = -1;
      band[bi++] = s; band[bi++] = 1;
    }
    const bvao = gl.createVertexArray();
    gl.bindVertexArray(bvao);
    const bbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bbuf);
    gl.bufferData(gl.ARRAY_BUFFER, band, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 8, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 8, 4);
    this.bandVao = bvao;

    // bokeh points
    const BN = 22;
    const bk = new Float32Array(BN * 4);
    for (let i = 0; i < BN; i++) {
      const o = i * 4;
      bk[o] = Math.random();
      bk[o + 1] = Math.random() * 1.1 - 0.05;
      bk[o + 2] = 55 + Math.pow(Math.random(), 2) * 170;
      bk[o + 3] = Math.random();
    }
    const kvao = gl.createVertexArray();
    gl.bindVertexArray(kvao);
    const kbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, kbuf);
    gl.bufferData(gl.ARRAY_BUFFER, bk, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 16, 12);
    this.bokehVao = kvao;
    this.bokehCount = BN;

    gl.bindVertexArray(null);

    // HDR target support
    this.hdr = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    gl.getExtension("OES_texture_float_linear");

    this.resize(true);
    this.bindEvents();
    return true;
  }

  /* ---------------------------------------------------------------- */
  bindEvents() {
    window.addEventListener("resize", this._onResize);
    window.addEventListener("orientationchange", this._onResize);
    this._onMove = (e) => {
      this.mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;

      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;
      this.pointer.tx = x;
      this.pointer.ty = y;
      this.pointer.active = true;
      this.pushTrail(x, y);
    };
    window.addEventListener("pointermove", this._onMove, { passive: true });
    window.addEventListener("pointerdown", this._onMove, { passive: true });
    this._onLeave = () => {
      this.pointer.active = false;
    };
    document.addEventListener("pointerleave", this._onLeave);
    window.addEventListener("blur", this._onLeave);
    this._onLost = (e) => {
      e.preventDefault();
      this.stop();
    };
    this.canvas.addEventListener("webglcontextlost", this._onLost);
  }

  /* ---------------------------------------------------------------- */
  makeTarget(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (this.hdr) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    if (!ok && this.hdr) {
      // Retry with 8-bit targets on this device.
      this.hdr = false;
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      return this.makeTarget(w, h);
    }
    return { tex, fb, w, h };
  }

  freeTarget(t) {
    if (!t) return;
    const gl = this.gl;
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fb);
  }

  /* ---------------------------------------------------------------- */
  pushTrail(x, y) {
    const now = performance.now();
    const last = this.trail[this.trail.length - 1];
    if (last) {
      const d = Math.hypot(x - last.x, y - last.y);
      if (d < 0.004 && now - last.t < 40) return;
    }
    this.trail.push({ x, y, t: now });
    if (this.trail.length > 10) this.trail.shift();
  }

  fillTrail() {
    const buf = this.trailBuf;
    buf.fill(0);
    if (this.testPointer) {
      buf[0] = this.testPointer.x;
      buf[1] = this.testPointer.y;
      buf[2] = 1;
      return;
    }
    if (!this.pointer.active) return;

    const now = performance.now();
    const px = this.pointer.x;
    const py = this.pointer.y;
    buf[0] = px;
    buf[1] = py;
    buf[2] = 1;

    let n = 1;
    for (let i = this.trail.length - 1; i >= 0 && n < 5; i--) {
      const s = this.trail[i];
      const age = (now - s.t) / 1000;
      if (age > 1.2) break;
      const str = Math.exp(-age / 0.20) * 0.5;
      if (str < 0.05) continue;
      if (Math.hypot(s.x - px, s.y - py) < 0.05) continue;
      buf[n * 3] = s.x;
      buf[n * 3 + 1] = s.y;
      buf[n * 3 + 2] = str;
      n++;
    }
    if (this.trail.length > 10) this.trail.shift();
  }

  resize(force = false) {
    if (!this.gl) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.dprCap);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (!force && w === this.w && h === this.h) return;

    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.aspect = rect.width / Math.max(1, rect.height);

    this.canvas.width = w;
    this.canvas.height = h;

    this.freeTarget(this.scene);
    this.freeTarget(this.bright1);
    this.freeTarget(this.blur1a);
    this.freeTarget(this.blur1b);
    this.freeTarget(this.bright2);
    this.freeTarget(this.blur2a);
    this.freeTarget(this.blur2b);

    this.scene = this.makeTarget(w, h);
    const hw = Math.max(1, Math.round(w / 2));
    const hh = Math.max(1, Math.round(h / 2));
    this.bright1 = this.makeTarget(hw, hh);
    this.blur1a = this.makeTarget(hw, hh);
    this.blur1b = this.makeTarget(hw, hh);
    const qw = Math.max(1, Math.round(w / 4));
    const qh = Math.max(1, Math.round(h / 4));
    this.bright2 = this.makeTarget(qw, qh);
    this.blur2a = this.makeTarget(qw, qh);
    this.blur2b = this.makeTarget(qw, qh);
  }

  /* ---------------------------------------------------------------- */
  start() {
    if (this.fallback) {
      this.startFallback();
      return;
    }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      if (this.paused) {
        this.last = now;
        return;
      }
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (!this.freeze) this.time += dt;

      // smooth pointer
      this.mouse.x += (this.mouse.tx - this.mouse.x) * Math.min(1, dt * 3.2);
      this.mouse.y += (this.mouse.ty - this.mouse.y) * Math.min(1, dt * 3.2);
      this.pointer.x += (this.pointer.tx - this.pointer.x) * Math.min(1, dt * 16);
      this.pointer.y += (this.pointer.ty - this.pointer.y) * Math.min(1, dt * 16);
      this.fillTrail();

      this.render();
      this.track(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.running = false;
  }

  setPaused(p) {
    this.paused = p;
    this.last = performance.now();
  }

  setVisible(v) {
    this.visible = v;
    if (!v) this.setPaused(true);
    else this.setPaused(false);
  }

  setOpacity(o) {
    this.opacity = Math.max(0, Math.min(1, o));
  }

  track(dt) {
    this.frames++;
    if (dt > 0) this.fpsSmooth += ((1 / dt) - this.fpsSmooth) * 0.05;
    if (this.frames % 30 === 0) {
      this.opts.onStats && this.opts.onStats({
        fps: Math.round(this.fpsSmooth),
        count: this.drawCount,
      });
      // adaptive particle budget
      if (this.fpsSmooth < 46 && this.quality > 0.42) {
        this.quality = Math.max(0.42, this.quality - 0.1);
        this.drawCount = Math.round(this.count * this.quality);
      } else if (this.fpsSmooth > 57 && this.quality < 1) {
        this.quality = Math.min(1, this.quality + 0.05);
        this.drawCount = Math.round(this.count * this.quality);
      }
    }
  }

  /* ---------------------------------------------------------------- */
  render() {
    const gl = this.gl;
    const { w, h } = this;
    const dpr = this.dpr;

    // ---- scene -----------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    // bokeh haze
    if (this.layers.bokeh) {
    gl.useProgram(this.bokeh.prog);
    gl.uniform1f(this.bokeh.u.uTime, this.time);
    gl.uniform1f(this.bokeh.u.uDpr, dpr);
    gl.uniform1f(this.bokeh.u.uAspect, this.aspect);
    gl.bindVertexArray(this.bokehVao);
    gl.drawArrays(gl.POINTS, 0, this.bokehCount);
    }

    // ribbon band
    if (this.layers.band) {
    gl.useProgram(this.band.prog);
    gl.uniform1f(this.band.u.uTime, this.time);
    gl.uniform1f(this.band.u.uAspect, this.aspect);
    gl.bindVertexArray(this.bandVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 522);
    }

    // particles
    if (this.layers.particles) {
    gl.useProgram(this.particles.prog);
    gl.uniform1f(this.particles.u.uTime, this.time);
    gl.uniform1f(this.particles.u.uDpr, dpr);
    gl.uniform1f(this.particles.u.uAspect, this.aspect);
    gl.uniform2f(this.particles.u.uMouse, this.mouse.x, this.mouse.y);
    const trailLoc = this.particles.u["uTrail[0]"] || this.particles.u.uTrail;
    if (trailLoc) gl.uniform3fv(trailLoc, this.trailBuf);
    gl.bindVertexArray(this.particleVao);
    gl.drawArrays(gl.POINTS, 0, this.drawCount);
    }

    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    // ---- bloom extract --------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bright1.fb);
    gl.viewport(0, 0, this.bright1.w, this.bright1.h);
    gl.useProgram(this.bright.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex);
    gl.uniform1i(this.bright.u.uTex, 0);
    gl.uniform1f(this.bright.u.uThreshold, 1.02);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.blurPass(this.bright1, this.blur1a, this.blur1b, 1.0);
    this.blurPass(this.blur1b, this.blur2a, this.blur2b, 0.5);

    // ---- composite -------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.composite.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex);
    gl.uniform1i(this.composite.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.blur1b.tex);
    gl.uniform1i(this.composite.u.uBloom1, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.blur2b.tex);
    gl.uniform1i(this.composite.u.uBloom2, 2);
    gl.uniform2f(this.composite.u.uRes, w, h);
    gl.uniform1f(this.composite.u.uTime, this.time);
    gl.uniform1f(this.composite.u.uAspect, this.aspect);
    gl.uniform1f(this.composite.u.uOpacity, this.opacity);
    gl.uniform1f(this.composite.u.uDebug, this.debugView || 0);
    gl.uniform2f(this.composite.u.uBloom, this.layers.bloom ? 0.30 : 0, this.layers.bloom ? 0.36 : 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    if (this.testDraw) {
      gl.clearColor(1, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  blurPass(src, a, b, scale) {
    const gl = this.gl;
    const first = src === a ? b : a;
    // horizontal
    gl.bindFramebuffer(gl.FRAMEBUFFER, first.fb);
    gl.viewport(0, 0, first.w, first.h);
    gl.useProgram(this.blur.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(this.blur.u.uTex, 0);
    gl.uniform2f(this.blur.u.uDir, 1.35 / first.w, 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // vertical
    const second = first === a ? b : a;
    gl.bindFramebuffer(gl.FRAMEBUFFER, second.fb);
    gl.viewport(0, 0, second.w, second.h);
    gl.bindTexture(gl.TEXTURE_2D, first.tex);
    gl.uniform2f(this.blur.u.uDir, 0, 1.35 / second.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return second;
  }

  /* ----------------------------------------------------------------
     Canvas2D fallback — quieter, still alive.
     ---------------------------------------------------------------- */
  initFallback() {
    this.fallback = true;
    let ctx = null;
    try {
      ctx = this.canvas.getContext("2d");
    } catch (e) {
      ctx = null;
    }
    if (!ctx) {
      // A WebGL context already owns this canvas; swap in a fresh one.
      const clone = this.canvas.cloneNode(false);
      if (this.canvas.parentNode) this.canvas.parentNode.replaceChild(clone, this.canvas);
      this.canvas = clone;
      ctx = clone.getContext("2d");
    }
    this.ctx = ctx;
    this.resizeFallback();
    window.addEventListener("resize", () => this.resizeFallback());
    this.fallbackDots = [];
    const N = window.innerWidth < 820 ? 900 : 1800;
    for (let i = 0; i < N; i++) {
      this.fallbackDots.push({
        s: Math.random(),
        lane: gauss() * 0.45,
        speed: 0.018 + Math.random() * 0.03,
        size: 0.6 + Math.pow(Math.random(), 3) * 3.2,
        tw: Math.random() * 10,
        hue: Math.random(),
      });
    }
    // pre-render sprite
    const s = document.createElement("canvas");
    s.width = s.height = 64;
    const c = s.getContext("2d");
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(190,225,255,0.55)");
    g.addColorStop(1, "rgba(120,180,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    this.sprite = s;
  }

  resizeFallback() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.fdpr = dpr;
  }

  startFallback() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      if (this.paused) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.time += dt;
      this.renderFallback();
    };
    this.raf = requestAnimationFrame(loop);
  }

  renderFallback() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const t = this.time;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#04070b";
    ctx.fillRect(0, 0, W, H);

    const g = ctx.createRadialGradient(W * 0.42, -H * 0.05, 0, W * 0.42, -H * 0.05, H * 0.9);
    g.addColorStop(0, "rgba(120,180,255,0.28)");
    g.addColorStop(1, "rgba(80,140,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = "lighter";
    for (const d of this.fallbackDots) {
      const s = (d.s + t * d.speed) % 1;
      const cx = 0.445 - 0.245 * Math.sin(Math.PI * s) + 0.205 * s * s;
      const cy = -0.13 + 1.31 * s;
      const width = 0.009 + 0.135 * Math.pow(s, 1.45);
      const x = (cx + d.lane * width * 2.4) * W;
      const y = cy * H;
      const a = 0.30 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 2 + d.tw * 6), 3);
      const size = d.size * this.fdpr * 6;
      ctx.globalAlpha = a * (1 - Math.max(0, s - 0.9) * 8);
      ctx.drawImage(this.sprite, x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  get activeTime() {
    return this.time;
  }

  probe() {
    const gl = this.gl;
    if (!gl || !this.scene) return null;
    const out = {};
    const w = 96, h = 96;
    const x = Math.max(0, Math.floor(this.w / 2 - w / 2));
    const y = Math.max(0, Math.floor(this.h / 2 - h / 2));
    const buf = new Float32Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
    gl.readPixels(x, y, w, h, gl.RGBA, gl.FLOAT, buf);
    let m = 0;
    for (let i = 0; i < buf.length; i += 4) m = Math.max(m, buf[i], buf[i + 1], buf[i + 2]);
    out.sceneMax = +m.toFixed(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const px = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    out.default = Array.from(px);
    out.err = gl.getError();
    return out;
  }
}
