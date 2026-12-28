// How Ironworks draws a frame. One lit pass, then ambient occlusion from the depth buffer, bloom and a single finishing pass.
// Office lamps are not three.js lights: their light is laid out once on a floor plan (setPlan) that every surface reads, so sixty lamps cost the same as one.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// ---------- the light plan ----------
export const PLAN = { planMap: { value: null }, planBox: { value: new THREE.Vector4(0, 0, 1, 1) }, planTop: { value: 6 }, planGain: { value: 1 }, pulsePos: { value: new THREE.Vector4(0, 0, 0, 20) }, pulseCol: { value: new THREE.Color(0) }, deepCol: { value: new THREE.Color(0) } };
export const addPlan = s => Object.assign(s.uniforms, PLAN);
THREE.Material.prototype.onBeforeCompile = addPlan;
const CH = THREE.ShaderChunk;
CH.lights_pars_begin += `
uniform sampler2D planMap; uniform vec4 planBox; uniform float planTop, planGain; uniform vec4 pulsePos; uniform vec3 pulseCol, deepCol;
vec3 planLight(vec3 viewPos, vec3 n) { // viewPos: from the camera to the surface, in view space
  vec3 w = (vec4(viewPos, 0.) * viewMatrix).xyz + cameraPosition, N = (vec4(n, 0.) * viewMatrix).xyz; vec2 uv = (w.xz + N.xz * .35 - planBox.xy) * planBox.zw;
  float in_ = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.) * step(-2.4, w.y) * smoothstep(planTop + 1.2, planTop + .1, w.y);
  vec3 c = texture2D(planMap, uv).rgb * planGain * in_ * (.30 + .70 * smoothstep(-.75, 1., N.y)) * (1. + .10 * clamp(w.y, 0., 4.));
  vec3 d = pulsePos.xyz - w; float l = dot(d, d); c += pulseCol * max(0., dot(N, d) / sqrt(l) * .6 + .4) / (1. + l) * smoothstep(pulsePos.w * pulsePos.w, 0., l);
  return c + deepCol * step(w.y, -4.) * (.55 + .45 * N.y); }`;
CH.lights_fragment_maps = `#if defined( RE_IndirectDiffuse )\n irradiance += planLight(-vViewPosition, geometryNormal);\n#endif\n` + CH.lights_fragment_maps;

/** lamps: { x, z, y (height), w, d (size of the lit patch it shines from), c: colour, k: strength, soft }. box: [xmin, zmin, xmax, zmax]. shade(x, z) may darken a spot. */
export function setPlan(lamps, box, shade, res = 5) {
  const [x0, z0, x1, z1] = box, W = Math.round((x1 - x0) * res), H = Math.round((z1 - z0) * res), D = new Uint16Array(W * H * 4), acc = new Float32Array(W * H * 3), half = THREE.DataUtils.toHalfFloat, c = new THREE.Color();
  for (const l of lamps) { c.set(l.c); const h = l.y ?? 3, w = (l.w || 0) / 2, d = (l.d || 0) / 2, R = Math.max(w, d) + h * 4.5, i0 = Math.max(0, Math.floor((l.x - R - x0) * res)), i1 = Math.min(W, Math.ceil((l.x + R - x0) * res)), j0 = Math.max(0, Math.floor((l.z - R - z0) * res)), j1 = Math.min(H, Math.ceil((l.z + R - z0) * res));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const X = x0 + (i + .5) / res, Z = z0 + (j + .5) / res, dx = Math.max(0, Math.abs(X - l.x) - w), dz = Math.max(0, Math.abs(Z - l.z) - d), q = dx * dx + dz * dz, e = h * h / (q + h * h), v = l.k * e * e * (l.zone && !l.zone(X, Z) ? .12 : 1); const o = (j * W + i) * 3; acc[o] += c.r * v; acc[o + 1] += c.g * v; acc[o + 2] += c.b * v; } }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * W + i, s = shade ? shade(x0 + (i + .5) / res, z0 + (j + .5) / res) : 1; for (let k = 0; k < 3; k++) D[o * 4 + k] = half(acc[o * 3 + k] * s); D[o * 4 + 3] = half(1); }
  PLAN.planMap.value?.dispose(); const t = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; PLAN.planMap.value = t; PLAN.planBox.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
}

// ---------- the frame ----------
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false }));
const U = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
export class Pipeline {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.scale = 1; this.high = true; this.w = this.h = 8;
    const T = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = null; this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false })); this.mips = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(8, 8, T)); this.ups = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(8, 8, T));
    this.qAO = pass(U({ tDepth: null, px: new THREE.Vector2(), P: new THREE.Matrix4(), Pi: new THREE.Matrix4(), radius: .75 }), `
      uniform sampler2D tDepth; uniform vec2 px; uniform mat4 P, Pi; uniform float radius; varying vec2 vUv;
      vec3 at(vec2 u){ vec2 z = vec2(textureSize(tDepth, 0)); ivec2 i = ivec2(clamp(floor(u * z + .01), vec2(0.), z - 1.)); vec4 c = Pi * vec4(vec3((vec2(i) + .5) / z, texelFetch(tDepth, i, 0).r) * 2. - 1., 1.); return c.xyz / c.w; } // the exact spot this depth was measured at, or flat floors show faint lines
      void main(){
        float d = textureLod(tDepth, vUv, 0.).r; vec3 p = at(vUv); if (d > .99999 || -p.z > 110.) { gl_FragColor = vec4(1.); return; }
        vec3 r = at(vUv + vec2(px.x, 0.)) - p, l = p - at(vUv - vec2(px.x, 0.)), u = at(vUv + vec2(0., px.y)) - p, b = p - at(vUv - vec2(0., px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
        float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, occ = 0., rs = min(radius * P[1][1] / -p.z * .5, .16);
        for (int i = 0; i < N; i++) { float k = (float(i) + .5) / float(N), t = a + k * 14.9; vec2 o = vec2(cos(t) * P[0][0] / P[1][1], sin(t)) * rs * k; vec3 v = at(vUv + o) - p; float q = dot(v, v); occ += max(0., dot(v, n) - .012 + p.z * .0006) / (q + .02) * smoothstep(radius * radius, 0., q); }
        float ao = pow(clamp(1. - occ * 1.25 * radius / float(N), 0., 1.), 1.45); gl_FragColor = vec4(mix(ao, 1., smoothstep(60., 110., -p.z)), 0., 0., 1.); }`, { N: 12 });
    this.qBlur = pass(U({ tAO: null, tDepth: null, dir: new THREE.Vector2(), nf: new THREE.Vector2() }), `
      uniform sampler2D tAO, tDepth; uniform vec2 dir, nf; varying vec2 vUv; float z(vec2 u){ float d = textureLod(tDepth, u, 0.).r; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
      void main(){ float c = z(vUv), s = texture2D(tAO, vUv).r, w = 1.; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = vUv + dir * float(i); float k = exp(-abs(z(u) - c) / (c * .012)) * (1. - abs(float(i)) * .16); s += texture2D(tAO, u).r * k; w += k; } gl_FragColor = vec4(s / w); }`);
    this.qDown = pass(U({ t: null, px: new THREE.Vector2(), first: 0, thr: 1.35 }), `
      uniform sampler2D t; uniform vec2 px; uniform float first, thr; varying vec2 vUv; vec3 g(vec2 o){ vec3 c = clamp(texture2D(t, vUv + o * px).rgb, 0., 24.); return c; }
      void main(){ vec3 c = g(vec2(0.)) * .25 + (g(vec2(-1., -1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.)) + g(vec2(1., 1.))) * .1875; gl_FragColor = vec4(c, 1.); }`);
    this.qUp = pass(U({ t: null, b: null, px: new THREE.Vector2(), k: .6, first: 0, thr: 1.35 }), `
      uniform sampler2D t, b; uniform vec2 px; uniform float k, first, thr; varying vec2 vUv;
      void main(){ vec3 s = texture2D(t, vUv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : vec2(0., -1.); s += texture2D(t, vUv + o * px).rgb * 2.; s += texture2D(t, vUv + (o + o.yx * vec2(1., -1.)) * px).rgb; }
        vec3 c = texture2D(b, vUv).rgb; float m = max(c.r, max(c.g, c.b)); c *= max(0., m - thr) / max(m, 1e-4); gl_FragColor = vec4(c + s / 16. * k, 1.); }`);
    this.qEnd = pass(U({ t: null, tAO: null, tBloom: null, tSoft: null, px: new THREE.Vector2(), aoOn: 1, bloom: .5, tilt: 0, expo: 1.05, time: 0, cctv: 0, sharp: 0 }), `
      uniform sampler2D t, tAO, tBloom, tSoft; uniform vec2 px; uniform float aoOn, bloom, tilt, expo, time, cctv, sharp; varying vec2 vUv;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 aces(vec3 c){ const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); c = A * (c * expo / .6); c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(B * c, 0., 1.); }
      void main(){
        vec3 c = max(texture2D(t, vUv).rgb, 0.); if (sharp > 0.) { vec3 b = (texture2D(t, vUv + vec2(px.x, 0.)).rgb + texture2D(t, vUv - vec2(px.x, 0.)).rgb + texture2D(t, vUv + vec2(0., px.y)).rgb + texture2D(t, vUv - vec2(0., px.y)).rgb) * .25; c = max(c + clamp((c - b) * sharp, -.12, .12), 0.); }
        c = min(c, vec3(48.)); float lum = max(c.r, max(c.g, c.b)); if (aoOn > .5) c *= mix(texture2D(tAO, vUv).r, 1., smoothstep(.9, 1.8, lum));
        if (tilt > 0.) c = mix(c, texture2D(tSoft, vUv).rgb, smoothstep(.26, .52, abs(vUv.y - .52)) * tilt);
        c += texture2D(tBloom, vUv).rgb * bloom; c = aces(c); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
        float l = dot(c, vec3(.299, .587, .114)); c = mix(c * vec3(.96, 1., 1.04), c, smoothstep(0., .5, l)); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .62;
        if (cctv > .5) { float g = dot(c, vec3(.3, .59, .11)); c = mix(c, vec3(g * .86, g * 1.03, g * .90), .34); c *= .95 + .05 * sin(vUv.y * 720. + time * 30.); }
        c += (rnd(vUv * 900. + fract(time)) - .5) * (cctv > .5 ? .05 : .008); gl_FragColor = vec4(c, 1.); }`);
    this.time = this.qEnd.material.uniforms.time; this.cctv = this.qEnd.material.uniforms.cctv; this.tilt = this.qEnd.material.uniforms.tilt; this.timer = null; this.ms = 0; this.steady = 0;
    const gl = renderer.getContext(); this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.queries = [];
  }
  build() {
    this.main?.dispose(); this.main?.depthTexture?.dispose(); const d = new THREE.DepthTexture(this.w, this.h); d.type = THREE.UnsignedIntType; d.minFilter = d.magFilter = THREE.NearestFilter;
    this.main = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: this.high ? 4 : 2, depthTexture: d, depthBuffer: true });
  }
  setSize(w, h, force) { // w, h: pixels on screen; the picture itself is drawn at scale times that
    this.W = w; this.H = h; const a = Math.max(8, Math.round(w * this.scale)), b = Math.max(8, Math.round(h * this.scale)); if (!force && a === this.w && b === this.h) return; this.w = a; this.h = b; this.build();
    for (const t of this.ao) t.setSize(a >> 1, b >> 1); this.mips.forEach((t, i) => t.setSize(Math.max(2, a >> (i + 1)), Math.max(2, b >> (i + 1)))); this.ups.forEach((t, i) => t.setSize(Math.max(2, a >> (i + 1)), Math.max(2, b >> (i + 1))));
  }
  quality(high) { this.high = high; this.scale = high ? 1 : .8; this.setSize(this.W, this.H, true); }
  draw(q, to) { this.r.setRenderTarget(to); q.render(this.r); }
  render() {
    const r = this.r, c = this.camera, gl = this.gl; let Q = null; if (this.ext && this.queries.length < 4) { Q = gl.createQuery(); gl.beginQuery(this.ext.TIME_ELAPSED_EXT, Q); }
    const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.main); r.clear(); r.render(this.scene, c); const D = this.main.depthTexture;
    if (this.high) { const u = this.qAO.material.uniforms, b = this.qBlur.material.uniforms; u.tDepth.value = b.tDepth.value = D; u.px.value.set(1 / this.w, 1 / this.h); u.P.value.copy(c.projectionMatrix); u.Pi.value.copy(c.projectionMatrixInverse); b.nf.value.set(c.near, c.far); this.draw(this.qAO, this.ao[0]);
      b.tAO.value = this.ao[0].texture; b.dir.value.set(2 / this.w, 0); this.draw(this.qBlur, this.ao[1]); b.tAO.value = this.ao[1].texture; b.dir.value.set(0, 2 / this.h); this.draw(this.qBlur, this.ao[0]); }
    let src = this.main; for (const m of this.mips) { const u = this.qDown.material.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); this.draw(this.qDown, m); src = m; }
    let up = this.mips[5]; for (let i = 4; i >= 0; i--) { const u = this.qUp.material.uniforms; u.t.value = up.texture; u.b.value = this.mips[i].texture; u.px.value.set(1 / up.width, 1 / up.height); this.draw(this.qUp, this.ups[i]); up = this.ups[i]; }
    const e = this.qEnd.material.uniforms; e.t.value = this.main.texture; e.tAO.value = this.ao[0].texture; e.tBloom.value = this.ups[0].texture; e.tSoft.value = this.mips[1].texture; e.aoOn.value = this.high ? 1 : 0; e.expo.value = r.toneMappingExposure; e.px.value.set(1 / this.w, 1 / this.h); e.sharp.value = this.scale < .99 ? .35 : 0; this.draw(this.qEnd, null); r.toneMapping = tm;
    if (Q) { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.queries.push(Q); }
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.queries.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT) && v < 500) this.ms += (v - this.ms) * .06; }
  }
  adapt(budget, late) { // frames arrive late because the graphics card is too slow for this window: draw a little smaller. On time again: back up. Checked about once a second.
    // The measured time alone is not enough: an idle card lowers its own clock, and every frame then looks slow
    if (!this.ext || ++this.steady < 75) return; this.steady = 0; this.wait = Math.max(0, (this.wait || 0) - 1); const top = this.high ? 1 : .8; let s = this.scale;
    if (late && this.ms > budget) { s = Math.max(.6, s - .1); this.wait = this.rose ? 120 : 8; this.rose = false; } else if (!late && s < top && !this.wait) { s = Math.min(top, s + .1); this.rose = true; this.wait = 8; } else if (!this.wait) this.rose = false;
    if (Math.abs(s - this.scale) > .01) { this.scale = s; this.setSize(this.W, this.H); }
  }
}
