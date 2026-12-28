// The Ironworks crew: robots modelled in Sculta (models/iw-robots.glb), moved by Mixamo clips (models/iw-motion.glb)
// for idling, walking, running, nodding and shaking the head, and by inverse kinematics wherever a hand or foot has to touch something.
// Everything here works in the robot's own space: x to its left-hand side of the picture (+x = its "R" joints), y up, z forward, metres.
import * as THREE from 'three';
import { addPlan } from '/render.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, PI = Math.PI;
const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, mix = (a, b, t) => a + (b - a) * t, X1 = V(1, 0, 0), Y1 = V(0, 1, 0), Z1 = V(0, 0, 1);
const quat = (x, y = 0, z = 0) => Qn().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const basis = (x, y, z) => Qn().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

// ---------- looks ----------
const FINISH = { shell: [.34, .05, .55], shell2: [.42, .08, .3], frame: [.5, .55, 0], metal: [.28, .95, 0], rubber: [.82, 0, 0], accent: [.32, .08, .55] }; // roughness, metalness, clear coat
const LOOK = {
  claude: { shell: 0xe9e2d6, shell2: 0xb9afa2, frame: 0x25272c, metal: 0x9ea4ad, rubber: 0x141518, accent: 0xc9603c },
  tech: { shell: 0x7f9c8a, shell2: 0x47544e, frame: 0x25282c, metal: 0x9ea4ad, rubber: 0x141518 },
  runner: { shell: 0xc3d0dc, shell2: 0x5b6774, frame: 0x24272d, metal: 0xa4abb4, rubber: 0x141518 },
  repair: { shell: 0xe0a21c, shell2: 0x3b3f47, frame: 0x24262a, metal: 0x9aa0a8, rubber: 0x141518 },
  drone: { shell: 0x56606d, shell2: 0x343a43, frame: 0x202329, metal: 0x9aa0a8, rubber: 0x141518 },
};
const noiseTex = (() => { // one soft noise tile: r = fine grain, g = broad patches
  const n = 128, d = new Uint8Array(n * n * 4), lat = (c, s) => { const g = Array.from({ length: c * c }, () => Math.random()); return (x, y) => { const u = x / n * c, v = y / n * c, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j), q = (p, r) => g[(p % c) + (r % c) * c]; return mix(mix(q(i, j), q(i + 1, j), a), mix(q(i, j + 1), q(i + 1, j + 1), a), b) * s; }; };
  const f = [lat(64, .5), lat(32, .5)], b = [lat(4, .5), lat(9, .3), lat(20, .2)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; d[o] = 255 * f.reduce((s, q) => s + q(x, y), 0); d[o + 1] = 255 * b.reduce((s, q) => s + q(x, y), 0); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: .18, roughness: 1, metalness: 1 });
skin.onBeforeCompile = s => { addPlan(s);
  s.uniforms.tNoise = { value: noiseTex };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 finish; varying vec3 vFin, vBind, vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = finish; vBind = position; vBN = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tNoise; varying vec3 vFin, vBind, vBN;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 an = abs(vBN); vec2 buv = an.x > max(an.y, an.z) ? vBind.zy : an.y > an.z ? vBind.xz : vBind.xy; vec2 grime = texture2D(tNoise, buv * 1.7).rg;
      diffuseColor.rgb *= .88 + .2 * grime.g;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFin.x * (.72 + .3 * grime.r + .45 * (1. - grime.g)), .05, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y;')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = vFin.z;');
};
const visorSkin = new THREE.MeshPhysicalMaterial({ color: 0x05070b, roughness: .08, metalness: .2, clearcoat: 1, clearcoatRoughness: .03 });
const SLOT = { eye: 0, core: 1, glow: 2, tip: 3, lamp: 4 };
function litSkin() { // eyes, core, light lines, antenna tip and work lamp in one draw, each with its own live colour
  const cols = Object.keys(SLOT).map(() => new THREE.Color(0)), m = new THREE.MeshBasicMaterial();
  m.onBeforeCompile = s => {
    s.uniforms.uLit = { value: cols };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float slot; uniform vec3 uLit[5]; varying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = uLit[int(slot + .5)];');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <color_fragment>', 'diffuseColor.rgb = vLit;');
  };
  m.customProgramCacheKey = () => 'iw-lit'; return { m, cols };
}

// ---------- loading ----------
class Clip { // a Mixamo clip sampled at 30 frames a second
  constructor(a, names, times = 30) {
    this.dur = a.duration; this.n = Math.max(2, Math.round(a.duration * times)); this.q = {}; this.hips = new Float32Array((this.n + 1) * 3);
    for (const t of a.tracks) {
      const [node, what] = [t.name.slice(0, t.name.lastIndexOf('.')), t.name.slice(t.name.lastIndexOf('.') + 1)], it = t.createInterpolant(), size = what === 'quaternion' ? 4 : 3;
      if (what === 'position' && node !== 'pelvis') continue; if (what === 'scale') continue;
      const out = what === 'position' ? this.hips : (this.q[node] = new Float32Array((this.n + 1) * 4));
      for (let i = 0; i <= this.n; i++) { const r = it.evaluate(Math.min(a.duration, i / this.n * a.duration)); for (let c = 0; c < size; c++) out[i * size + c] = r[c]; }
    }
    for (const k in this.q) { const d = this.q[k]; for (let i = 1; i <= this.n; i++) { const o = i * 4; if (d[o] * d[o - 4] + d[o + 1] * d[o - 3] + d[o + 2] * d[o - 2] + d[o + 3] * d[o - 1] < 0) for (let c = 0; c < 4; c++) d[o + c] *= -1; } }
  }
  at(u, joint, out) { const d = this.q[joint]; if (!d) return out.identity(); const f = (u - Math.floor(u)) * this.n, i = Math.floor(f), w = f - i, o = i * 4; return out.set(mix(d[o], d[o + 4], w), mix(d[o + 1], d[o + 5], w), mix(d[o + 2], d[o + 6], w), mix(d[o + 3], d[o + 7], w)).normalize(); }
  hip(u, out) { const f = (u - Math.floor(u)) * this.n, i = Math.floor(f), w = f - i, o = i * 3, d = this.hips; return out.set(mix(d[o], d[o + 3], w), mix(d[o + 1], d[o + 4], w), mix(d[o + 2], d[o + 5], w)); }
}
const SRC = {}, CLIP = {};
export async function loadCrew(base = '/models/') {
  const L = new GLTFLoader(), [bots, moves] = await Promise.all([L.loadAsync(base + 'iw-robots.glb'), L.loadAsync(base + 'iw-motion.glb')]);
  for (const a of moves.animations) CLIP[a.name] = new Clip(a);
  for (const n in CLIP) { const c = CLIP[n]; let x = 0, z = 0; for (let i = 0; i < c.n; i++) { x += c.hips[i * 3] / c.n; z += c.hips[i * 3 + 2] / c.n; } for (let i = 0; i <= c.n; i++) { c.hips[i * 3] -= x; c.hips[i * 3 + 2] -= z; } } // sway around the middle, not off to one side
  for (const o of [...bots.scene.children]) SRC[o.name] = { joints: o.userData.joints, dims: o.userData.dims, parts: o.isMesh ? [o] : o.children.slice() };
  for (const n in SRC) if (n.endsWith('_lod')) { SRC[n.slice(0, -4)].far = SRC[n].parts; delete SRC[n]; }
  for (const n in SRC) prepare(n);
}
const mergeGeo = (parts, extra) => { // joins primitives that end up in one draw; extra(part) gives per-vertex values to add
  let nv = 0, ni = 0; for (const p of parts) { nv += p.geometry.attributes.position.count; ni += p.geometry.index.count; }
  const g = new THREE.BufferGeometry(), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), J = new Uint16Array(nv * 4), Wt = new Float32Array(nv * 4), I = new Uint32Array(ni); let o = 0, oi = 0;
  const E = {}; for (const p of parts) {
    const a = p.geometry.attributes, c = a.position.count;
    for (let i = 0; i < c; i++) { const v = o + i; P[v * 3] = a.position.getX(i); P[v * 3 + 1] = a.position.getY(i); P[v * 3 + 2] = a.position.getZ(i); N[v * 3] = a.normal.getX(i); N[v * 3 + 1] = a.normal.getY(i); N[v * 3 + 2] = a.normal.getZ(i); J[v * 4] = a.skinIndex.getX(i); Wt[v * 4] = 1; const e = extra(p, i, a); for (const k in e) { const q = e[k]; (E[k] ||= new Float32Array(nv * q.length)).set(q, v * q.length); E[k].size = q.length; } }
    const ix = p.geometry.index; for (let i = 0; i < ix.count; i++) I[oi + i] = ix.getX(i) + o; o += c; oi += ix.count;
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Wt, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
  for (const k in E) g.setAttribute(k, new THREE.BufferAttribute(E[k], E[k].size)); return g;
};
function prepare(type) {
  const S = SRC[type], idx = S.idx = Object.fromEntries(S.joints.map((j, i) => [j.n, i])), solid = S.parts.filter(p => FINISH[p.material.name]), lit = S.parts.filter(p => SLOT[p.material.name] !== undefined), vis = S.parts.filter(p => p.material.name === 'visor');
  const far = S.far.filter(p => FINISH[p.material.name]); S.near = solid.reduce((a, p) => a + p.geometry.index.count, 0); S.all = [...solid, ...far];
  S.body = mergeGeo(S.all, p => ({ finish: FINISH[p.material.name] })); S.tag = []; for (const p of S.all) S.tag.push([p.material.name, p.geometry.attributes.position.count]);
  S.lit = mergeGeo(lit, (p, i, a) => ({ slot: [a.skinIndex.getX(i) === idx.tip ? SLOT.tip : a.skinIndex.getX(i) === idx.b2 ? SLOT.lamp : SLOT[p.material.name]] })); S.visor = mergeGeo(vis, () => ({}));
  if (type !== 'drone') { shoeShape(S, solid.reduce((a, p) => a + p.geometry.attributes.position.count, 0)); gait(type); thighShape(S); for (const j of ['chest', 'legR', 'kneeR']) (S.round ||= {})[j] = outline(S, solid.reduce((a, p) => a + p.geometry.attributes.position.count, 0), j); }
}
// the points of each shoe that can be the lowest one, whichever way the foot is tipped
function shoeShape(S, n) {
  const P = S.body.attributes.position, J = S.body.attributes.skinIndex, at = S.joints.map(j => ({ p: V(...j.t), q: j.q ? Qn().fromArray(j.q) : Qn() })); S.joints.forEach((j, i) => { if (j.p >= 0) { const a = at[j.p]; at[i].p.applyQuaternion(a.q).add(a.p); at[i].q.premultiply(a.q); } }); S.shoe = {};
  for (const name of ['footL', 'footR', 'toeL', 'toeR']) {
    const id = S.idx[name], best = []; for (let i = 0; i < n; i++) { if (J.getX(i) !== id) continue; const x = P.getX(i) - at[id].p.x, y = P.getY(i), z = P.getZ(i) - at[id].p.z; let k = 0; for (const u of [-1.2, -.7, -.35, -.15, 0, .15, .35, .7, 1.2]) for (const w of [-.12, .12]) { const v = y + u * z + w * x; if (!best[k] || v < best[k][0]) best[k] = [v, i]; k++; } }
    const iq = at[id].q.clone().invert(); S.shoe[name] = [...new Set(best.map(b => b[1]))].map(i => V(P.getX(i), P.getY(i), P.getZ(i)).sub(at[id].p).applyQuaternion(iq));
  }
}
// the real outline of the right thigh (radius by height and direction), so a swinging hand can be kept just clear of it
const TH = 12, TA_ = 20, tv0 = V();
function thighShape(S) {
  const d = S.dims, R = S.thigh = new Float32Array(TH * TA_), a = S.body.attributes, leg = S.idx.legR, raw = new Float32Array(TH * TA_); for (let i = 0; i < a.position.count; i++) { if (a.skinIndex.getX(i) !== leg) continue; const x = a.position.getX(i) - d.hipX, y = d.hipY - a.position.getY(i), z = a.position.getZ(i), h = clamp(Math.floor(y / d.thigh * TH), 0, TH - 1), g = Math.floor((Math.atan2(z, x) / PI / 2 + 1) * TA_) % TA_; raw[h * TA_ + g] = Math.max(raw[h * TA_ + g], Math.hypot(x, z)); }
  for (let h = 0; h < TH; h++) for (let g = 0; g < TA_; g++) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (raw[clamp(h + i, 0, TH - 1) * TA_ + (g + j + TA_) % TA_] > R[h * TA_ + g]) R[h * TA_ + g] = raw[clamp(h + i, 0, TH - 1) * TA_ + (g + j + TA_) % TA_];
}
// the same for the chest, so hands changing from one pose to the next go round it
function outline(S, solidCount, joint) {
  const id = S.idx[joint], o = V(); for (let i = id; i >= 0; i = S.joints[i].p) o.add(tv0.set(...S.joints[i].t)); const at = []; let lo = 9, hi = -9;
  for (const [a, n] of [[S.body.attributes, solidCount], [S.lit.attributes, S.lit.attributes.position.count]]) for (let i = 0; i < n; i++) { if (a.skinIndex.getX(i) !== id) continue; const x = a.position.getX(i) - o.x, y = a.position.getY(i) - o.y, z = a.position.getZ(i) - o.z; at.push([x, y, z]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const raw = new Float32Array(TH * TA_), R = new Float32Array(TH * TA_), g = (x, z) => Math.floor((Math.atan2(z, x) / PI / 2 + 1) * TA_) % TA_; for (const [x, y, z] of at) { const i = clamp(Math.floor((y - lo) / (hi - lo) * TH), 0, TH - 1) * TA_ + g(x, z); raw[i] = Math.max(raw[i], Math.hypot(x, z)); }
  for (let h = 0; h < TH; h++) for (let k = 0; k < TA_; k++) for (const i of [-1, 0, 1]) R[h * TA_ + k] = Math.max(R[h * TA_ + k], raw[clamp(h + i, 0, TH - 1) * TA_ + k]); return { lo, hi, R };
}
// how far the clip's planted foot travels in a second, and how high the lowest sole is at each moment, for this robot's leg lengths
function gait(type) {
  const S = SRC[type], r = new Rig(type, null); S.gait = {};
  for (const n of ['Walk', 'Run', 'Idle']) {
    const c = CLIP[n], low = [], N = 48, pos = [];
    for (let i = 0; i < N; i++) { r.sample([[c, i / N, 1]]); const f = ['L', 'R'].map(s => { let y = 9, z = 0; for (const p of r.soles(s)) if (p.y < y) { y = p.y; z = p.z; } return { y, z, a: r.fk('foot' + s).p.z }; }); low.push(Math.min(f[0].y, f[1].y)); pos.push(f); }
    const min = Math.min(...low), vs = []; for (let i = 0; i < N; i++) for (const j of [0, 1]) { const v = (pos[i][j].a - pos[(i + 1) % N][j].a) * N / c.dur; if (v > 0) vs.push(v); } vs.sort((x, y) => x - y);
    let best = 0; for (let i = 0; i < N; i++) if (pos[i][0].a > pos[best][0].a) best = i;                                   // the left foot furthest forward: used to keep walk and run in step
    S.gait[n] = { low, min, speed: Math.max(.5, vs[Math.floor(vs.length * (n === 'Run' ? .82 : .6))] || 0), dur: c.dur, thr: n === 'Run' ? min + .05 * r.k : 9, phase: best / N };
  }
}

// ---------- the skeleton ----------
const FEEL = [['fore', -.02, .066], ['fore', .28, .06], ['fore', .04, .066], ['fore', .10, .066], ['fore', .16, .064], ['fore', .22, .060], ['hand', .05, .044], ['hand', .10, .040], ['ta', .012, .032], ['ta', .04, .028], ['ta', .068, .025], ['tb', .03, .020], ['tb', .062, .018], ['f0a', .04, .020], ['f0b', .04, .019], ['f0c', .04, .018], ['f1b', .04, .019], ['f1c', .04, .018], ['f2b', .04, .019], ['f2c', .04, .018], ['f3a', .04, .020], ['f3b', .04, .018], ['f3c', .035, .017], ['palm', .04, .036, -.052], ['palm', .04, .036, .052], ['palm', .12, .036, -.056], ['palm', .12, .036, .056]]; // points along a forearm and hand: joint, how far along, how thick
const LIMBS = ['waist', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];
const tq = [Qn(), Qn(), Qn(), Qn(), Qn(), Qn()], tv = Array.from({ length: 8 }, () => V());
export class Rig {
  constructor(type, line, eye) {
    const S = SRC[type]; this.type = type; this.S = S; this.d = S.dims; this.k = S.dims?.hand ?? .8; this.big = type === 'repair' ? 1.14 : 1; this.b = { claude: 1, tech: .95, runner: .84, repair: 1.22 }[type] ?? 1; this.id = S.idx; this.J = S.joints; const n = S.joints.length;
    this.T = S.joints.map(j => j.q ? Qn().fromArray(j.q) : Qn()); this.rest = this.T.map(q => q.clone()); this.off = this.T.map(() => Qn()); this.now = this.T.map(q => q.clone()); this.pos = S.joints.map(j => V(...j.t));
    this.P = V(); this.Pnow = V(); this.Poff = V(); this.blendT = 1; this.blendD = .001; this.key = ''; this.yaw = this.pitch = 0; this.lift = V(); this.liftNow = V(); this.fk_ = S.joints.map(() => ({ p: V(), q: Qn() }));
    if (line === null) return;
    const pal = { accent: line, ...LOOK[type] }, col = new Float32Array(S.body.attributes.position.count * 3), c = new THREE.Color(); let o = 0; for (const [m, cnt] of S.tag) { c.set(pal[m]); for (let i = 0; i < cnt; i++, o++) { col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b; } }
    const g = S.body.clone(); for (const a of ['position', 'normal', 'skinIndex', 'skinWeight', 'finish']) g.setAttribute(a, S.body.attributes[a]); g.setIndex(S.body.index); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.geo = g;
    this.root = new THREE.Group(); this.bones = S.joints.map(j => { const b = new THREE.Bone(); b.name = j.n; b.position.set(...j.t); if (j.q) b.quaternion.fromArray(j.q); return b; }); S.joints.forEach((j, i) => { if (j.p < 0) this.root.add(this.bones[i]); else this.bones[j.p].add(this.bones[i]); });
    this.root.updateMatrixWorld(true); const sk = new THREE.Skeleton(this.bones), { m, cols } = litSkin(); this.cols = cols; this.meshes = [[g, skin, 1], [S.visor, visorSkin, 0], [S.lit, m, 0]].map(([geo, mat, sh]) => { const s = new THREE.SkinnedMesh(geo, mat); s.frustumCulled = false; s.castShadow = !!sh; s.receiveShadow = !!sh; s.userData.keep = true; s.userData.noAO = mat === m; this.root.add(s); s.bind(sk, new THREE.Matrix4()); return s; });
    { const b = this.meshes[0], g = b.geometry, far = g.index.count - S.near, use = lod => lod ? g.setDrawRange(S.near, far) : g.setDrawRange(0, S.near); use(false); b.onBeforeShadow = () => use(true); b.onAfterShadow = () => use(this.far); this.detail = lod => { this.far = lod; use(lod); }; }
    cols[SLOT.glow].set(line).multiplyScalar(1.5); cols[SLOT.core].set(line).multiplyScalar(1.7); cols[SLOT.eye].set(eye).multiplyScalar(2.2); cols[SLOT.tip].set(line).multiplyScalar(2);
  }
  dispose() { this.geo?.dispose(); }
  bone(n) { return this.bones[this.id[n]]; }
  set(n, q) { const i = this.id[n]; if (i !== undefined) this.T[i].copy(this.rest[i]).multiply(q); }
  eul(n, x, y = 0, z = 0) { this.set(n, tq[5].setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))); }
  add(n, x, y = 0, z = 0) { const i = this.id[n]; if (i !== undefined) this.T[i].multiply(tq[5].setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))); }
  fk(n) { // where a joint is under the target pose, in the robot's space (before lift and lying down)
    const i = typeof n === 'number' ? n : this.id[n], j = this.J[i], o = this.fk_[i]; if (j.p < 0) { o.p.set(0, 0, 0); o.q.identity(); return o; }
    const a = this.fk(j.p); o.p.copy(this.pos[i]); if (j.n === 'pelvis' || j.n === 'body') o.p.add(this.P); o.p.applyQuaternion(a.q).add(a.p); o.q.copy(a.q).multiply(this.T[i]); return o;
  }
  toLocal(n, world) { const a = this.fk(this.J[this.id[n]].p).q; return Qn().copy(a).invert().multiply(world); } // the local turn that gives joint n this orientation
  aim(n, world) { this.T[this.id[n]].copy(this.toLocal(n, world)); }
  soles(s) { const o = []; for (const n of ['foot', 'toe']) { const f = this.fk(n + s); for (const p of this.S.shoe[n + s]) o.push(V().copy(p).applyQuaternion(f.q).add(f.p)); } return o; }
  // mix of clips: [[clip, phase 0..1, weight], ...]
  sample(list) {
    const a = tq[0], leg = this.d.thigh + this.d.shin; this.P.set(0, 0, 0); this.reset(); let tot = 0; const names = CLIP.Idle.q;
    for (const [c, u, w] of list) { if (w <= 0) continue; tot += w; const f = w / tot; for (const n in names) { const i = this.id[n]; if (i === undefined) continue; c.at(u, n, a); if (f >= 1) this.T[i].copy(a); else this.T[i].slerp(a, f); } tv[0].copy(c.hip(u, tv[0])).multiplyScalar(leg); tv[0].y -= this.d.hipY; if (f >= 1) this.P.copy(tv[0]); else this.P.lerp(tv[0], f); }
    for (const h of ['L', 'R']) { this.add('foot' + h, .055); const z = tv[3].set(0, 0, 1).applyQuaternion(this.fk('foot' + h).q), p = Math.asin(clamp(-z.y, -1, 1)); this.eul('toe' + h, -clamp(p, 0, .95)); } // level the source's slightly raised toes; the toe joint bends so the front of the foot stays flat at push-off
  }
  reset() { this.T.forEach((q, i) => q.copy(this.rest[i])); }
  // two bones from a shoulder or hip to a point; pole = which way the elbow or knee points
  limb(a, b, L1, L2, W, pole, sign) {
    const s = this.fk(a).p, d = tv[1].copy(W).sub(s); let L = d.length(); const lim = (L1 + L2) * .9985; if (L > lim) { d.multiplyScalar(lim / L); L = lim; } L = Math.max(L, Math.abs(L1 - L2) + .02); d.normalize();
    const e = tv[2].copy(pole).addScaledVector(d, -pole.dot(d)); if (e.lengthSq() < 1e-6) e.set(0, 0, -sign); e.normalize(); const ca = clamp((L1 * L1 + L * L - L2 * L2) / (2 * L1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const E = V().copy(s).addScaledVector(d, L1 * ca).addScaledVector(e, L1 * sa), w = V().copy(s).addScaledVector(d, L), x = V().crossVectors(d, e).normalize(); if (sign > 0) x.negate(); // hinge axis
    const mk = (from, to) => { const y = V().copy(from).sub(to).normalize(), z = V().crossVectors(x, y).normalize(); return basis(x, y, z); };
    this.aim(a, mk(s, E)); this.aim(b, mk(E, w)); return { E, w, slack: L / lim };
  }
  // put a point of the hand somewhere: at = where, n = the way the palm faces, f = the way the fingers point, off = the point in palm space
  hand(s, at, n, f, off, pole, wristMax = 1.45) {
    const z = V().copy(n).normalize(), y = V().copy(f).addScaledVector(z, -f.dot(z)).normalize().negate(), x = V().crossVectors(y, z), q = basis(x, y, z), W = V().copy(off).applyQuaternion(q).negate().add(at), d = this.d, r = this.limb('arm' + s, 'fore' + s, d.upper, d.fore, W, pole || V(s === 'L' ? -.55 : .55, -.75, -.45), -1);
    this.aim('hand' + s, Qn().copy(q).multiply(tq[1].copy(this.rest[this.id['palm' + s]]).invert())); // the palm joint's own quarter turn is part of the model
    const h = this.T[this.id['hand' + s]], bendA = 2 * Math.acos(clamp(Math.hypot(h.w, h.y), 0, 1)); // how far the wrist bends, leaving its roll aside
    if (bendA > wristMax) { const l = Math.hypot(h.w, h.y) || 1, roll = tq[2].set(0, h.y / l, 0, h.w / l), swing = tq[3].copy(h).multiply(tq[4].copy(roll).invert()); h.copy(Qn().slerp(swing, wristMax / bendA)).multiply(roll); }
    r.bend = bendA; (this.reachLog ||= {})[s] = { bend: +bendA.toFixed(2), slack: +r.slack.toFixed(3), gap: +W.distanceTo(r.w).toFixed(3) }; return r;
  }
  foot(s, x, z, yaw = 0, y = 0, pitch = 0, pole) { (this.placed ||= {})[s] = [x, z, yaw, y, pitch, pole]; const d = this.d, q = quat(pitch, yaw), W = V(x, d.ankle + y, z); if (pitch) { const heel = V(0, -d.ankle, pitch > 0 ? d.toe : -.14 * this.k); W.set(x, y, z).add(V(heel.x, 0, heel.z)).sub(heel.applyQuaternion(q)); } this.limb('leg' + s, 'knee' + s, d.thigh, d.shin, W, pole || V(Math.sin(yaw) + (s === 'L' ? -.12 : .12), .1, 1), 1); this.aim('foot' + s, q); this.eul('toe' + s, pitch > 0 ? -pitch : 0); }
  stance(w = 1.15, z = 0, yaw = .12) { const x = this.d.hipX * w; for (let i = 0; i < 3; i++) { this.foot('L', -x, z, -yaw); this.foot('R', x, z, yaw); const hi = Math.max(this.sole('L'), this.sole('R')); if (hi < .0005) break; this.P.y -= hi * 1.05; } } // legs too straight to reach the floor: the hips come down until both shoes stand on it
  sole(s) { return Math.min(...this.soles(s).map(p => p.y)); }
  lean(p, y = 0, r = 0) { this.add('pelvis', p * .35, y * .2, r * .3); this.add('waist', p * .3, y * .4, r * .4); this.add('chest', p * .35, y * .4, r * .3); if (this.placed) for (const h in this.placed) this.foot(h, ...this.placed[h]); } // feet already put down stay down when the trunk leans

  // ---------- hands ----------
  fingers(s, c) { // c: up to four [a, b, c] curls, or one for all; th: [swing, roll, curl a, curl b]
    for (let i = 0; i < 4; i++) { const q = Array.isArray(c[0]) ? c[i] : c, spread = c.spread ?? 0; this.eul(`f${i}a${s}`, -q[0], 0, (i - 1.5) * spread * (s === 'L' ? 1 : -1)); this.eul(`f${i}b${s}`, -q[1]); this.eul(`f${i}c${s}`, -q[2]); }
  }
  thumb(s, a, b, out = 0) { this.eul('ta' + s, -a, 0, out * (s === 'L' ? -1 : 1)); this.eul('tb' + s, -b); }
  relaxed(s, t = 0, amt = 1) { const w = Math.sin(t * .7 + (s === 'L' ? 0 : 1.7)) * .04; this.fingers(s, [0, 1, 2, 3].map(i => [(.20 + i * .055 + w) * amt, (.34 + i * .05 + w) * amt, .22 * amt])); this.thumb(s, .05, .22); }
  open(s, spread = .09) { const c = [[.02, .04, .03], [0, .03, .02], [0, .03, .02], [.03, .05, .03]]; c.spread = spread; this.fingers(s, c); this.thumb(s, -.12, .02, .2); }
  fist(s, point) { const c = [1.42, 1.5, 1.0]; this.fingers(s, point ? [[.05, .07, .04], c, c, c] : c); this.thumb(s, .62, .72); }
  grip(s, r, u = 1) { const g = gripFor(this, r), m = s === 'L' ? 1 : -1; this.fingers(s, g.f); if (g.q) { this.eul('ta' + s, TA, 0, -TO * m); const T = this.T[this.id['ta' + s]]; T.slerp(tq[4].set(g.q.x, g.q.y * m, g.q.z * m, g.q.w), u); this.eul('tb' + s, mix(-.02, -g.b, u)); return; } this.eul('ta' + s, mix(TA, -g.t[0], u), 0, mix(-TO, g.t[1], u) * m); this.eul('tb' + s, mix(-.02, -g.t[2], u)); } // u: how far the thumb has closed; it comes round last
  closing(s, r, w) { // part of the way from an open hand to a full grip
    if (w >= 1) return this.grip(s, r); this.grip(s, r); const id = ['f0', 'f1', 'f2', 'f3'].flatMap(f => ['a', 'b', 'c'].map(j => f + j)).concat('ta', 'tb').map(n => this.id[n + s]), G = id.map(i => this.T[i].clone()); this.open(s, .04); id.forEach((i, n) => this.T[i].slerp(G[n], w));
  }
  gripPoint(r) { return V(0, -.112 * this.k, .036 * this.k + r); } // centre of a round bar of radius r held in the hand
  tip(s, i) { // the pad of finger i in palm space under the current finger pose
    const k = this.k, m = s === 'L' ? 1 : -1, fk = [.94, 1.04, 1, .84][i], L = [.062, .048, .040], p = V((-.054 + i * .036) * k * this.big * m, -.158 * k, 0), q = Qn(); for (let j = 0; j < 3; j++) { q.multiply(this.T[this.id[`f${i}${'abc'[j]}${s}`]]); p.add(V(0, -L[j] * k * fk, 0).applyQuaternion(q)); } return p.add(V(0, .006 * k, .013 * k).applyQuaternion(q)); }
  mount(s, r) { const g = new THREE.Group(), i = this.bone('palm' + s); g.position.copy(this.gripPoint(r)); g.rotation.z = (s === 'L' ? 1 : -1) * PI / 2; i.add(g); return g; } // things held in a fist: +y comes out on the thumb side

  // ---------- finishing a frame ----------
  look(yaw, pitch, dt, k = 7) { this.yaw += (clamp(yaw, -1.15, 1.15) - this.yaw) * Math.min(1, dt * k); this.pitch += (clamp(pitch, -.5, .62) - this.pitch) * Math.min(1, dt * k); this.add('neck', this.pitch * .35, this.yaw * .35); this.add('head', this.pitch * .65, this.yaw * .65); }
  offBody() { // between two poses: swing an arm away by exactly as much as it would touch the chest or its own leg
    const T = this.T, P = this.P, k = this.k, S = this.S.round; this.T = this.now; this.P = this.Pnow;
    for (const h of ['L', 'R']) for (let turn = 0; turn < 4; turn++) {
      const m = h === 'L' ? -1 : 1, at = V(), n = V(); let need = 0;
      for (const [part, c, mir] of [['chest', S.chest, 1], ['leg' + h, S.legR, m], ['knee' + h, S.kneeR, m]]) {
        const C = this.fk(part), o = C.p.clone(), cq = C.q.clone(), iq = cq.clone().invert(), chest = part === 'chest';
        for (const [j, len, th, side = 0] of FEEL) {
          if (j === 'fore' && !chest) continue; const J = this.fk(j + h), w = tv[5].set(side * k * this.big, -len * k, 0).applyQuaternion(J.q).add(J.p), q = tv[6].copy(w).sub(o).applyQuaternion(iq), y = (q.y - c.lo) / (c.hi - c.lo); if (y < -.04 || y > 1.04) continue;
          const rr = Math.hypot(q.x, q.z) || 1e-3, gap = rr - c.R[clamp(Math.floor(y * TH), 0, TH - 1) * TA_ + Math.floor((Math.atan2(q.z, q.x * mir) / PI / 2 + 1) * TA_) % TA_] - th * k * (j === 'fore' ? this.big ** 1.6 : 1); if (.006 - gap > need) { need = .006 - gap; at.copy(w); n.set(q.x / rr + (chest ? 0 : m * .5), 0, q.z / rr).normalize().applyQuaternion(cq); }
        }
      }
      if (!(need > 0)) break; const A = this.fk('arm' + h), i = this.id['arm' + h], ax = V().crossVectors(at.sub(A.p), n), l = ax.length(); if (l < .05) break; const world = Qn().setFromAxisAngle(ax.divideScalar(l), Math.min(.3, need / l * 1.1)).multiply(A.q); this.now[i].copy(this.toLocal('arm' + h, world)); this.bones[i].quaternion.copy(this.now[i]);
    }
    this.T = T; this.P = P;
  }
  offThigh() { // turn an arm out by exactly as much as its thumb or first finger would touch the leg swinging past
    const T = this.T, P = this.P, S = this.S, k = this.k, d = this.d; this.T = this.now; this.P = this.Pnow;
    for (const h of ['L', 'R']) {
      const m = h === 'L' ? -1 : 1, W = this.fk('hand' + h), L = this.fk('leg' + h); if (Math.abs(W.p.y - L.p.y) > d.thigh + .2 || W.p.z - L.p.z > d.thigh) continue; const iq = tq[0].copy(L.q).invert(), lp = tv[4].copy(L.p); let need = 0;
      for (const [n, len, th = .021] of [['fore', .30, .058], ['hand', .10, .046], ['ta', .068], ['tb', .062], ['f0a', .062], ['f0b', .048], ['f0c', .046], ['f1b', .050], ['f1c', .046], ['f2b', .048], ['f2c', .046]]) { const J = this.fk(n + h); for (const u of n === 'ta' ? [.6] : [.3, 1]) { const q = tv[5].set(0, -len * k * u, 0).applyQuaternion(J.q).add(J.p).sub(lp).applyQuaternion(iq), y = -q.y / d.thigh; if (y < 0 || y > 1.05) continue; const x = q.x * m, rr = Math.hypot(x, q.z), g = Math.floor((Math.atan2(q.z, x) / PI / 2 + 1) * 20) % 20, gap = rr - S.thigh[Math.min(11, Math.floor(y * 12)) * 20 + g] - th * k; if (gap < .012) need = Math.max(need, (.012 - gap) / Math.max(.45, x / rr)); } }
      if (need > 0) { const A = this.fk('arm' + h), i = this.id['arm' + h], a = Math.min(.35, need / Math.max(.3, A.p.y - W.p.y + .1 * k)), world = tq[1].setFromAxisAngle(tv[6].set(0, 0, 1), m * a).multiply(A.q); this.now[i].copy(this.toLocal('arm' + h, world)); this.bones[i].quaternion.copy(this.now[i]); }
    }
    this.T = T; this.P = P;
  }
  leaps(dt, key) { // does the pose asked for move much further in this step than in the last one, although it still has the same name?
    const was = this.was ||= this.T.map(q => q.clone()), step = this.step ||= new Float32Array(this.T.length), lim = .5 * Math.max(1, dt * 30); let yes = false;
    for (const n of LIMBS) { const i = this.id[n]; if (i === undefined) continue; const a = 2 * Math.acos(Math.min(1, Math.abs(was[i].dot(this.T[i])))); if (a > lim && a > 2.2 * step[i] && !(key === 'move' && /^(leg|knee)/.test(n))) yes = true; step[i] = a; was[i].copy(this.T[i]); } return yes;
  }
  commit(key, dt, dur = .26) { // show the target pose; when the pose changes kind, fade the old one's difference out so nothing jumps and contacts still land exactly
    const jump = this.leaps(dt, key) && key === this.key && key !== 'hammer'; if (jump) dur = .2; // hammer: a blow is meant to be sudden
    if (key !== this.key || jump) { const w = this.key ? 1 : 0; this.from = this.key; this.key = key; this.blendT = w ? 0 : 1; this.blendD = dur; this.T.forEach((q, i) => { this.off[i].copy(this.now[i]).multiply(tq[0].copy(q).invert()); if (jump && key === 'move' && /^(leg|knee|foot|toe)/.test(this.J[i].n)) this.off[i].identity(); if (this.off[i].w < 0) { const o = this.off[i]; o.set(-o.x, -o.y, -o.z, -o.w); } }); this.Poff.copy(this.Pnow).sub(this.P); this.Loff = V().copy(this.liftNow).sub(this.lift); }
    this.blendT = Math.min(1, this.blendT + dt / this.blendD); const w = 1 - ease(this.blendT);
    this.T.forEach((q, i) => { const n = this.now[i]; if (w > 0) n.identity().slerp(this.off[i], w).multiply(q); else n.copy(q); this.bones[i].quaternion.copy(n); });
    this.Pnow.copy(this.P).addScaledVector(this.Poff, w); this.liftNow.copy(this.lift); if (this.Loff) this.liftNow.addScaledVector(this.Loff, w);
    if (this.ground && this.S.thigh && /^(move|idle|crouch)/.test(key)) this.offThigh(); if (this.S.round && (w > 0 && w < 1 && this.planted || /^(think|idle|crouch|press|book)/.test(key) && !/mug/.test(key))) this.offBody();
    if (w > 0 && this.planted) { const T = this.T, P = this.P; this.T = this.now; this.P = this.Pnow; const lo = Math.min(...this.soles('L').map(p => p.y), ...this.soles('R').map(p => p.y)); this.T = T; this.P = P; if (lo < 0) this.Pnow.y -= lo; } // between two poses the feet never sink into the floor
    const p = this.bone('pelvis') || this.bone('body'); p.position.copy(this.pos[this.id.pelvis ?? this.id.body]).add(this.Pnow); this.bones[0].position.copy(this.liftNow);
  }
}
// curls that wrap the fingers around a round bar of radius r without sinking into it: each segment is laid tangent to the bar
const gripCache = new Map();
function gripFor(rig, r) {
  const key = rig.type + r.toFixed(3); if (gripCache.has(key)) return gripCache.get(key);
  const k = rig.k, c = rig.gripPoint(r), half = .0165 * k, L = [.062, .048, .040], f = [];
  for (let i = 0; i < 4; i++) { const fk = [.94, 1.04, 1, .84][i]; let y = -.158 * k, z = 0, prev = 0; const out = []; for (let j = 0; j < 3; j++) { const dy = c.y - y, dz = c.z - z, D = Math.hypot(dy, dz), R = r + half + .0015, to = Math.atan2(dz, -dy), w = R < D ? Math.asin(R / D) : PI / 2; let a = clamp(to - w, prev - .02, prev + 1.6); // angle from straight down (-y) toward the palm side (+z)
      if (j && a > 2.75) a = 2.75; out.push(Math.max(j ? 0 : -.2, a - prev)); prev = a; y -= L[j] * k * fk * Math.cos(a); z += L[j] * k * fk * Math.sin(a); } f.push(out); }
  // thumb: try the angles and keep the closest hold that stays outside the bar, the fingers and the palm
  const T = new THREE.Object3D(), A = new THREE.Object3D(), B = new THREE.Object3D(), jt = rig.J[rig.id.taL]; T.add(A); A.add(B); B.position.set(0, -.068 * k, 0); const base = Qn().fromArray(jt.q), pt = V(); let best = [9, [.2, 0, .4]];
  const pads = []; { const q = Qn(); for (let i = 0; i < 2; i++) { const p = V((-.054 + i * .036) * k * rig.big, -.158 * k, 0), fk = [.94, 1.04][i]; let a = 0; for (let j = 0; j < 3; j++) { a += f[i][j]; q.setFromAxisAngle(X1, -a); for (const h of [.3, .7, 1]) pads.push(V(0, -L[j] * k * fk * h, 0).applyQuaternion(q).add(p)); p.add(V(0, -L[j] * k * fk, 0).applyQuaternion(q)); } } }
  for (let a = -.5; a <= 1.3; a += .1) for (let o = -.9; o <= .9; o += .15) for (let b = 0; b <= 1.3; b += .13) {
    A.position.set(...jt.t); A.quaternion.copy(base).multiply(quat(-a, 0, o)); B.quaternion.copy(quat(-b)); T.updateMatrixWorld(true); let cost = 0, near = 9;
    for (const [node, len] of [[A, .068], [B, .056]]) for (const h of [.25, .55, .95]) { pt.set(0, -len * k * h, 0).applyMatrix4(node.matrixWorld); const d = Math.hypot(pt.y - c.y, pt.z - c.z) - r - .018 * k; if (d < 0) cost += -d * 60; if (node === B) near = Math.min(near, Math.abs(d)); for (const p of pads) { const e = p.distanceTo(pt) - .037 * k; if (e < 0) cost += -e * 40; } if (h > .3 && pt.z < .042 * k && pt.y < 0 && pt.x > -.09 * k) cost += (.042 * k - pt.z) * 40; }
    cost += near * 8 + Math.abs(b - .4) * .02 + Math.abs(a) * .01 + Math.abs(o) * .02; if (cost < best[0]) best = [cost, [a, o, b]];
  }
  const g = { f, t: best[1], cost: best[0] };
  if (r > .045) { // something as thick as a cup: the thumb comes round the side by the wrist and closes against the fingers, its pad on the surface
    const m = r + .018 * k, p0 = V(...jt.t), gap = p => Math.hypot(p.y - c.y, p.z - c.z) - m, d1 = V(), d2 = V(), p1 = V(), z = V(), p = V(); let bt = 9;
    for (let th = .4; th <= 2; th += .04) for (let sx = 0; sx <= .7; sx += .1) for (let b = 0; b <= 1.4; b += .05) {
      const w = Math.sqrt(1 - sx * sx); d1.set(sx, Math.cos(th) * w, Math.sin(th) * w); p1.copy(p0).addScaledVector(d1, .068 * k); z.set(0, c.y - p1.y, c.z - p1.z); z.addScaledVector(d1, -z.dot(d1)).normalize(); d2.copy(d1).multiplyScalar(Math.cos(b)).addScaledVector(z, Math.sin(b)); let cost = Math.abs(b - .5) * .02;
      for (const h of [.5, .75, 1]) cost += Math.max(0, -gap(p.copy(p0).addScaledVector(d1, .068 * k * h))) * 60; for (const h of [.3, .6, .9]) { const e = gap(p.copy(p1).addScaledVector(d2, .056 * k * h)); cost += Math.max(0, -e) * 60 + Math.abs(e) * 4; }
      p.copy(p1).addScaledVector(d2, .056 * k); cost += (Math.max(0, -.034 * k - p.x) + Math.max(0, p.x + .02 * k)) * 3; if (cost < bt) { bt = cost; const y = d1.clone().negate(); g.q = Qn().copy(basis(V().crossVectors(y, z), y, z.clone())); g.b = b; }
    }
  } else { // something thin, like a hammer: the thumb folds over the front and rests on the first two fingers
    const m = r + .018 * k, p0 = V(...jt.t), d1 = V(), d2 = V(), p1 = V(), z = V(), p = V(), bar = p => Math.hypot(p.y - c.y, p.z - c.z) - m, fin = p => { let e = 9; for (const q of pads) e = Math.min(e, q.distanceTo(p)); return e - .037 * k; }; let bt = 9;
    for (let th = .3; th <= 2.2; th += .06) for (let sx = -.2; sx <= .8; sx += .1) { const w = Math.sqrt(1 - sx * sx); d1.set(sx, -Math.cos(th) * w, Math.sin(th) * w); p1.copy(p0).addScaledVector(d1, .068 * k); let c1 = 0; for (const h of [.5, .75, 1]) { p.copy(p0).addScaledVector(d1, .068 * k * h); c1 += Math.max(0, -bar(p)) * 60 + Math.max(0, -fin(p)) * 60; } if (c1 > bt) continue;
      for (let g1 = 0; g1 < 8; g1++) { const u = g1 * PI / 4; z.set(Math.cos(u), Math.sin(u) * .7, -Math.abs(Math.sin(u))); z.addScaledVector(d1, -z.dot(d1)).normalize(); for (let b = .1; b <= 1.3; b += .1) { d2.copy(d1).multiplyScalar(Math.cos(b)).addScaledVector(z, Math.sin(b)); let cost = c1 + Math.abs(b - .6) * .02;
        for (const h of [.3, .6, .95]) { p.copy(p1).addScaledVector(d2, .056 * k * h); const e = fin(p), q = bar(p); cost += (Math.max(0, -e) + Math.max(0, -q)) * 60 + Math.min(Math.abs(e), Math.abs(q)) * (h > .5 ? 6 : 2); } cost += Math.max(0, -.040 * k - p.x) * 3; if (cost < bt) { bt = cost; const y = d1.clone().negate(); g.q = Qn().copy(basis(V().crossVectors(y, z), y, z.clone())); g.b = b; g.cost = cost; } } } }
  } gripCache.set(key, g); return g;
}

// ---------- what the robots do ----------
export const HAMMER_CYC = .65, HIT_AT = .85, HAMMER = { head: .40, half: .085, r: .021 }, CUP_R = .056, TUBE_R = .062; // sizes in metres (hammer: per unit of robot size)
const UP = V(0, 1, 0), DOWN = V(0, -1, 0), FWD = V(0, 0, 1), sgn = s => s === 'L' ? -1 : 1;
const nrm = (x, y, z) => V(x, y, z).normalize();
// how far to lean, sink and turn so the hands reach these wrist points without stretching; worked out once per action
function fit(r, key, pts, { lean = .75, sink = .34, base = 0, turn = 1 } = {}) {
  const near = r.fitP && r.fitP.length === pts.length && pts.every((p, i) => p.W.distanceTo(r.fitP[i]) < .03); if (r.fitKey === key && near) return r.fitV;
  const d = r.d, R = (d.upper + d.fore) * .93, saveP = r.P.clone(), T = r.T.map(q => q.clone()); let best = [1e9, 0, 0, 0];
  for (const yaw of pts.length > 1 || !turn ? [0] : [0, -.2 * sgn(pts[0].s), -.42 * sgn(pts[0].s), -.65 * sgn(pts[0].s)]) for (let p = base; p <= base + lean + .001; p += .06) for (let q = 0; q <= sink + .001; q += .05) {
    r.T.forEach((o, i) => o.copy(T[i])); r.P.copy(saveP); trunk(r, p, q, yaw); let c = (p - base) ** 2 * 1.2 + q * q * 2.4 + yaw * yaw * .25; for (const { s, W } of pts) { const D = r.fk('arm' + s).p.distanceTo(W); c += Math.max(0, D - R) * 60 + Math.max(0, R * .52 - D) * 8; } if (c < best[0]) best = [c, p, q, yaw];
  }
  r.T.forEach((o, i) => o.copy(T[i])); r.P.copy(saveP); r.fitKey = key; r.fitP = pts.map(p => p.W.clone()); return r.fitV = best.slice(1);
}
function trunk(r, p, q, yaw = 0) { r.P.y -= q * (r.d.thigh + r.d.shin); r.P.z -= Math.sin(p) * .26 * r.k + q * .10 * r.k; r.lean(p, yaw); r.add('neck', -p * .3, -yaw * .4); r.add('head', -p * .3, -yaw * .4); }
const shoulder = r => r.d.hipY + r.d.waist + r.d.chest + r.d.clavY + r.d.shY;
function stand(r, s) { r.sample([[CLIP.Idle, s.time / CLIP.Idle.dur, 1]]); r.P.y -= .006 * r.k; calmArms(r); r.relaxed('L', s.time); r.relaxed('R', s.time); }
function calmArms(r) { for (const j of ['armL', 'armR']) { const q = r.T[r.id[j]], e = new THREE.Euler().setFromQuaternion(q, 'ZYX'); q.setFromEuler(new THREE.Euler(e.x * .8, e.y * .6, (j === 'armL' ? -1 : 1) * Math.max(.105 * (r.type === 'repair' ? 3 : r.type === 'claude' ? 1.1 : 1.6), Math.abs(e.z) * .6), 'ZYX')); } }
const feet = (r, w, z, yaw) => r.stance(w, z, yaw);

const ACT = {
  type(r, s) { // both hands palm down over the keys; each finger rises and drops onto the surface, never through it
    const k = r.k, K = s.touch?.keys || V(0, shoulder(r) - .74 * k, .56 * k), t = s.at, up = Math.max(1 - ease((t - .08) / .24), 1 - ease((s.left ?? 1) / .24)) * (r.type === 'repair' ? .24 : r.type === 'tech' ? .18 : .14) * k; const aim = { L: null, R: null }; // hands arrive from above and leave upward
    for (const h of ['L', 'R']) { const m = sgn(h), c = []; for (let i = 0; i < 4; i++) { const up = Math.max(0, Math.sin(t * 19 + i * 1.9 + (m > 0 ? 2.4 : 0) + Math.sin(t * 5 + i) * 1.2)) ** 3 * .26; c.push([.34 - up, .52 - up * .3, .34]); } c.spread = .05; const flat = [.34, .52, .34]; r.fingers(h, flat); const tip = r.tip(h, 1); r.fingers(h, c); r.thumb(h, .12, .3 - .1 * Math.max(0, Math.sin(t * 7 + m)));
      const sx = m * (r.type === 'repair' ? .146 : .128) * k + Math.sin(t * 2.3 + m) * .022 * k; aim[h] = { at: V(K.x + sx, K.y + .002 + up, K.z + Math.sin(t * 3.1 + m * 2) * .014 * k), n: nrm(0, -1, -.24), f: nrm(-m * .16, -.24, 1), tip }; }
    const pts = ['L', 'R'].map(h => ({ s: h, W: wristAt(r, h, aim[h]) })), [p, q, y] = fit(r, 'type', pts, { base: .06, lean: .5, sink: .16 }); trunk(r, p, q, y); feet(r, 1.15, 0);
    for (const h of ['L', 'R']) { const a = aim[h]; r.hand(h, a.at, a.n, a.f, a.tip, V(sgn(h) * .75, -.7, -.35)); } s.pitch = .34; s.yawTo = K.x * .4;
  },
  press(r, s) { // one straight finger on the button, the rest folded
    const k = r.k, B = s.touch?.button || V(.16 * k, shoulder(r) - .45 * k, .66 * k), N = s.touch?.normal || nrm(0, .45, -1), h = B.x < -.12 ? 'L' : 'R', t = s.at, back = t < .24 ? 1.7 : t < .40 ? 1.7 - 1.7 * ease((t - .24) / .14) : ease((t - .45) / .2) * 1.6, m = sgn(h);
    r.fist(h, true); const tip = r.tip(h, 0).add(V(0, -.005 * k, -.002 * k)), f = V().copy(N).negate().add(V(0, N.y > .6 ? -.12 : -.05, 0)).normalize(), side = V().crossVectors(f, UP).normalize(), n = V().crossVectors(side, f).normalize().negate(); if (n.y > 0) n.negate();
    const far = Math.max(0, back - .4), at = V().copy(B).addScaledVector(N, .10 * k * (Math.min(back, .4) + far * .15) + .011).add(V(m * .02 * k * far, .085 * k * far, 0)), /* the last bit straight onto the button, before that from above */ a = { at, n, f, tip }, [p, q, y] = fit(r, 'press', [{ s: h, W: wristAt(r, h, { ...a, at: B }) }], { lean: .6 }); trunk(r, p, q, y); feet(r, 1.15, 0); r.hand(h, at, n, f, tip, r.type === 'repair' ? V(m, -.35, -.3) : V(m * .9, -.6, -.25)); lookAt(r, s, B);
  },
  scan(r, s) { // an open palm swept slowly in front of the drive
    const k = r.k, T = s.touch?.target || V(0, shoulder(r) - .5 * k, .8 * k), h = 'L', S = V(-r.d.hipX, shoulder(r), 0), n0 = V(T.x - S.x, T.y - S.y, Math.max(.25, T.z - S.z)).normalize(), t = s.at, gap = .02 + .035 * (1 - ease((t - .42) / .22));
    const n = nrm(n0.x * .3, n0.y * .83 - .5, .8), f = nrm(n0.x * .3, .72 + n0.y * .3, .62), at = V(T.x - .08 * k * r.b + Math.sin(t * 3.4) * .10 * k, T.y + Math.sin(t * 5.1) * .03 * k, T.z - .17 * k - gap); if ((s.left ?? 1) < .3) { const e = 1 - ease(s.left / .3); at.y += .24 * k * e; at.x -= .13 * k * e; at.z -= .04 * k * e; } /* the hand comes up over the knee before standing */ { const e = ease((.65 - T.y) / .2) * (1 - ease((t - .40) / .22)); at.x -= .10 * k * e; at.y += .10 * k * e; } r.open(h, .10);
    const a = { at, n, f, tip: V(0, -.10 * k, .03 * k) }, [p, q, y] = fit(r, 'scan', [{ s: h, W: wristAt(r, h, { ...a, at: V(T.x - .08 * k * r.b, T.y, T.z - .17 * k - .02) }) }], { lean: .8, sink: .4 }); trunk(r, p, q, y); feet(r, 1.15, 0); r.hand(h, at, n, f, a.tip, V(-1, -.35, 0)); if (y > .16) restHand(r, 'R', .07); lookAt(r, s, T);
  },
  hammer(r, s) { // the head travels a real arc and stops exactly on the work
    const k = r.k, T = s.touch?.target || V(.12 * k, .50 * k + .1, .78 * k), hi = ease((T.y - shoulder(r) + .25 * k) / (.5 * k)), n = nrm(0, 1 - hi, -hi - 1e-4), d = nrm(0, hi + 1e-4, 1 - hi), h = 'R'; r.grip('R', HAMMER.r * k); const gp = r.gripPoint(HAMMER.r * k);
    const G = V().copy(T).addScaledVector(n, HAMMER.half * k).addScaledVector(d, -HAMMER.head * k), Wrist = wristAt(r, h, { at: G, n: V().crossVectors(d, n), f: V().copy(n).negate(), tip: gp }), [p, q, y] = fit(r, 'hammer', [{ s: h, W: Wrist }], { lean: .85, sink: .42 });
    const u = (s.at % HAMMER_CYC) / HAMMER_CYC, u0 = s.at < HAMMER_CYC ? .24 : 0, w = u < .55 ? ease((u - u0) / (.55 - u0)) : u < HIT_AT ? 1 - ((u - .55) / (HIT_AT - .55)) ** 1.6 : 0, wind = s.at < .02 ? 0 : w; // 0 = on the work, 1 = wound up
    trunk(r, p * (1 - .55 * wind), q * (1 - .3 * wind), y - .34 * wind * -1 * .6); feet(r, 1.45, 0, .2); r.eul('clavR', 0, 0, .18 * wind); const S = r.fk('armR').p.clone();
    const wd = r.type === 'repair' ? 1.4 : 1, G1 = V(S.x + .17 * k * wd, S.y + .30 * k * wd, S.z + .17 * k * wd * wd), A = basisFrom(d, n), Bq = basisFrom(nrm(0, .62, -.78), nrm(0, -.78, -.62)), Q = Qn().slerpQuaternions(A, Bq, wind), at = swing(S, G, G1, wind).add(V((r.type === 'repair' ? .14 : .04) * k, 0, 0).multiplyScalar(Math.sin(PI * wind)));
    { const e = k * (1 - hi) * ease((.75 - T.y) / .3) * (1 - ease((s.at - .10) / .28)); at.x += .05 * e; at.y += .20 * e; at.z += .05 * e; } /* down to a low drawer: over the knee, not through it */ const dd = V(1, 0, 0).applyQuaternion(Q), nn = V(0, 1, 0).applyQuaternion(Q); r.hand(h, at, V().crossVectors(dd, nn), nn.negate(), gp, r.type === 'repair' ? V(1, -.12, -.15) : V(1, -.25, -.35)); restHand(r, 'L'); lookAt(r, s, T);
  },
  post(r, s) { // carries something to a point and lets go
    const k = r.k, P = s.touch?.point || V(-.18 * k, shoulder(r) - .2 * k, .72 * k), dir = s.touch?.dir || nrm(0, .35, 1), h = 'L', t = s.at, go = ease(t / .6), back = ease((t - 1) / .3), at = V().lerpVectors(V(-.24 * k, shoulder(r) - .38 * k, (.42 - .18 * back) * k), P, go * (1 - back)); if (t < .8) r.grip(h, TUBE_R); else r.open(h, .06);
    const Qa = tubeHand(dir), Q0 = tubeHand(UP), Q = Qn().slerpQuaternions(Q0, Qa, go), tipP = r.gripPoint(TUBE_R), th = V(1, 0, 0).applyQuaternion(Q), nn = V(0, 0, 1).applyQuaternion(Q), f = V(0, 1, 0).applyQuaternion(Q), a = { at: P, n: V(0, 0, 1).applyQuaternion(Qa), f: V(0, 1, 0).applyQuaternion(Qa), tip: tipP };
    const [p, q, y] = fit(r, 'post', [{ s: h, W: wristAt(r, h, a) }], { lean: .5 }); trunk(r, p * go, q * go, y * go); feet(r, 1.15, 0); r.hand(h, at, nn, f, tipP, r.type === 'claude' ? V(-.8, -.7, -.2) : V(-1, .3, -.2)); lookAt(r, s, P);
  },
  book(r, s) { // hooks a manual off the shelf by its spine
    const k = r.k, P = s.touch?.point || V(.30 * k * r.b, shoulder(r) - .1 * k, .7 * k), t = s.at, out = ease((t - .56) / .6) * .17 - ease((t - 1.3) / .22) * .17, h = 'R', off = Math.max(1 - ease((t - .28) / .26), 1 - ease((s.left ?? 1) / .30)), at = V(P.x + off * .10 * k, P.y + off * .09 * k, Math.max(Math.min(P.z - .009 * k, .52 * k), P.z - .009 * k - Math.max(0, out, off * .27 * k))); r.fingers(h, [[.25, .35, .3], [.44, .52, .42], [1.0, 1.2, .8], [1.1, 1.3, .9]]); r.thumb(h, .45, .35); const tip = r.tip(h, 0), n = nrm(-1, 0, .15), f = nrm(.12, .05, 1), a = { at: P, n, f, tip };
    const [p, q, y] = fit(r, 'book', [{ s: h, W: wristAt(r, h, a) }], { lean: .5 }); trunk(r, p, q, y); feet(r, 1.15, 0); r.hand(h, at, n, f, tip, V(1, -.25, .1)); lookAt(r, s, P);
  },
  mug(r, s) { // picks the cup up (or sets it down) by wrapping the hand around it
    const k = r.k, C = s.touch?.cup || V(.30 * k, shoulder(r) - .72 * k, .56 * k), t = s.at, on = ease(t / .27) * (1 - ease((t - .62) / .30)), rest = cupRest(r), at = V().lerpVectors(rest, C, on).add(V(0, .17 * (t < .42 ? ease(t / .08) * (1 - ease((t - .27) / .13)) : ease((t - .54) / .12) * (1 - ease((t - .74) / .20))), 0)) /* over the rim, then straight down round it */; r.closing('R', CUP_R, s.hold === 'mug' ? 1 : t < .42 ? ease((t - .10) / .16) : 1 - ease((t - .58) / .2));
    const a = { at: C, ...cupHand(r) }, [p, q, y] = fit(r, 'mug', [{ s: 'R', W: wristAt(r, 'R', a) }], { lean: .6 }); trunk(r, p * on, q * on, y * on); feet(r, 1.15, 0); readyArms(r, s, 1); r.closing('R', CUP_R, s.hold === 'mug' ? 1 : t < .42 ? ease((t - .10) / .16) : 1 - ease((t - .58) / .2)); r.hand('R', at, a.n, a.f, a.tip, V(.8, -.7, -.3)); lookAt(r, s, C);
  },
  tube(r, s) { // watch it fall, lift it out, twist the cap off, read what's inside
    const k = r.k, t = s.at, T = s.touch?.tray || V(-.45 * k, shoulder(r) - .55 * k, .55 * k), tip = r.gripPoint(TUBE_R), qL = tubeHand(UP), n = V(0, 0, 1).applyQuaternion(qL), f = V(0, 1, 0).applyQuaternion(qL), hold = V(-.10 * k, shoulder(r) - .46 * k, (.40 + .06 * r.b) * k);
    if (t < 1.42) { feet(r, 1.15, 0); s.pitch = -.42; s.yawTo = Math.atan2(T.x, Math.max(.2, T.z)); return; }
    if (t < 2.15) { const u = ease((t - 1.42) / .3); if (t > 1.90) r.grip('L', TUBE_R, ease((t - 1.95) / .14)); else { r.open('L', .05); r.thumb('L', -TA, .02, TO); } const [p, q, y] = fit(r, 'tube', [{ s: 'L', W: wristAt(r, 'L', { at: T, n, f, tip }) }], { lean: .6 }); trunk(r, p * u, q * u, y * u); feet(r, 1.15, 0); const A = 1 - ease((t - 1.66) / .18), B = 1 - ease((t - 1.80) / .12); r.hand('L', V(T.x, T.y + .03 * A, T.z).addScaledVector(n, -.07 * B).addScaledVector(f, -.30 * A), n, f, tip, /* up beside it with an open hand, then round it */ V(-.8, -.7, -.2)); lookAt(r, s, T); return; }
    feet(r, 1.15, 0);
    if (t < 2.80) { if (t < 2.62) r.grip('L', TUBE_R); else r.open('L', .05); r.grip('R', TUBE_R * .9); r.hand('L', V().copy(hold).addScaledVector(n, -.02 * ease((t - 2.60) / .08)), n, f, tip, V(-.8, -.7, -.1)); const tw = Math.sin((t - 2.15) * 16) * .28, m = nrm(-Math.cos(tw), 0, Math.sin(tw)), ff = nrm(Math.sin(tw), 0, Math.cos(tw)); const off = ease((t - 2.46) / .14); r.hand('R', V(hold.x, hold.y + .185 * k + .05, hold.z).addScaledVector(m, -.17 * off).addScaledVector(ff, .06 * off), m, ff, r.gripPoint(TUBE_R * .9), V(.9, -.4, -.1)); s.pitch = .42; s.yawTo = -.15; return; }
    readSheet(r, s);
  },
  stretch(r, s) { // both arms overhead, chest open, up onto the balls of the feet
    const k = r.k, u = Math.min(ease(s.at / .4), 1), S = shoulder(r); r.P.y -= .004 * k; r.lean(-.20 * u); feet(r, 1.25, 0); for (const h of ['L', 'R']) { const m = sgn(h); r.eul('clav' + h, 0, 0, m * .22 * u); r.open(h, .10); r.hand(h, V(m * .50 * k, S + (.66 + Math.sin(s.time * 2 + m) * .015) * k, -.02 * k), nrm(-m * .75, .1, .6), nrm(m * .22, 1, .05), V(0, -.08 * k, 0), V(m, -.15, -.1)); } s.pitch = -.3;
  },
  five(r, s) { // open palm at shoulder height, straight into the other one
    const k = r.k, t = s.at, H = s.touch?.palm || V(0, shoulder(r) + .06 * k, .66 * k), hit = t < .28 ? 1 : t < .45 ? 1 - ease((t - .28) / .17) : t < .62 ? 0 : ease((t - .62) / .35), at = V(H.x - .16 * k * hit, H.y + .10 * k * hit, H.z - .34 * k * hit), n = nrm(0, 0, 1), f = nrm(0, 1, .12); r.open('L', .11); const tip = V(0, -.11 * k, .036 * k);
    const [p, q, y] = fit(r, 'five', [{ s: 'L', W: wristAt(r, 'L', { at: H, n, f, tip }) }], { lean: .35, sink: .1 }); trunk(r, p * (1 - hit), q, y * (1 - hit)); feet(r, 1.2, 0); r.hand('L', at, n, f, tip, V(-.9, -.6, -.1)); s.yawTo = 0; s.pitch = 0;
  },
  cheer(r, s) { // hops with both arms up; the knees take the landing
    const k = r.k, u = (s.at * 1.15) % 1, air = u > .3 && u < .75 ? Math.sin((u - .3) / .45 * PI) : 0, dip = u <= .3 ? Math.sin(u / .3 * PI) : u >= .75 ? Math.sin((u - .75) / .25 * PI) * .7 : 0, S = shoulder(r); r.lift.y = air * .22 * k; r.P.y -= dip * .13 * k; r.lean(-.08 + dip * .22);
    const x = r.d.hipX * 1.35; for (const h of ['L', 'R']) { const m = sgn(h); r.foot(h, m * x, 0, m * .15, 0, air * .55); const up = 1 - dip * .35; r.open(h, .12); r.hand(h, V(m * (.62 + Math.sin(s.at * 9 + m) * .05) * k, S + .50 * k * up - r.lift.y * 0, .10 * k), nrm(-m * .2, .05, 1), nrm(m * .35, 1, .05), V(0, -.08 * k, 0), V(m, -.35, -.1)); } s.pitch = -.18;
  },
  think(r, s) { feet(r, 1.15, 0); chin(r, s); },
};
const wristAt = (r, h, a) => { const z = V().copy(a.n).normalize(), y = V().copy(a.f).addScaledVector(z, -a.f.dot(z)).normalize().negate(), x = V().crossVectors(y, z); return V().copy(a.tip).applyQuaternion(basis(x, y, z)).negate().add(a.at); };
const swing = (S, a, b, u) => { const p = V().copy(a).sub(S), q = V().copy(b).sub(S), l = mix(p.length(), q.length(), u); p.normalize(); q.normalize(); return p.applyQuaternion(Qn().slerp(Qn().setFromUnitVectors(p, q), u)).multiplyScalar(l).add(S); }; // from a to b on an arc round the shoulder S
const basisFrom = (d, n) => basis(V().copy(d), V().copy(n), V().crossVectors(d, n));
function tubeHand(dir, roll = 0) { // left hand around a bar pointing along dir, thumb end up: returns x = bar, y = finger direction, z = palm normal
  const x = V().copy(dir).normalize(), g = V(1, roll, .12), z = g.addScaledVector(x, -g.dot(x)).normalize(), y = V().crossVectors(z, x); return basis(x, y, z); }
const cupRest = r => V(.27 * r.k, shoulder(r) - .60 * r.k, .40 * r.k), cupHand = r => ({ n: nrm(-1, 0, .30), f: nrm(.30, 0, 1), tip: r.gripPoint(CUP_R) });
function restHand(r, h, out = 0) { const k = r.k, m = sgn(h), S = r.fk('arm' + h).p; r.fingers(h, [[.5, .7, .4], [.55, .75, .4], [.6, .75, .4], [.65, .8, .4]]); r.thumb(h, .3, .4); r.hand(h, V(S.x + m * (.06 * k + out), S.y - .60 * k + out, S.z + .30 * k), nrm(-m, .1, .1), nrm(-m * .1, -.45, 1), V(0, -.08 * k, 0), V(m * .5, -.6, -.7)); }
function lookAt(r, s, p) { const h = r.fk('head').p; s.yawTo = Math.atan2(p.x - h.x, Math.max(.15, p.z - h.z)); s.pitch = clamp(Math.atan2(h.y + .15 * r.k - p.y, Math.hypot(p.x - h.x, p.z - h.z)) - (s.leaned ?? 0), -.45, .6); }
const CHIN = { claude: [.048, .206], tech: [.028, .226], runner: [.042, .201], repair: [.038, .229] }; // where the first fingertip rests under each jaw: height and depth from the neck
function chin(r, s) { // one hand at the chin, the other on the hip (or the thigh when seated)
  const k = r.k, t = s.time; r.lean(.05); s.yawTo = .14 + Math.sin(t * .5) * .1; s.pitch = .06; s.roll = -.05 + Math.sin(t * .8) * .02; r.look(s.yawTo, s.pitch, 1, 99); r.add('head', 0, 0, s.roll); s.looked = true;
  const H = r.fk('head'), c = V(.055 * k, CHIN[r.type][0] * k, CHIN[r.type][1] * k).applyQuaternion(H.q).add(H.p); r.fingers('R', [[.28, .45, .35], [1.0, 1.35, .9], [1.1, 1.4, .9], [1.15, 1.4, .9]]); r.thumb('R', .05, .25, .1);
  const a = r.hand('R', V(c.x, c.y - .02 * k, c.z + .012 * k), nrm(-.45, .1, -.85), nrm(-.42, .88, .16), r.tip('R', 0), V(1, -.9, .45)); void a; if (!(s.rest && s.restK > .02)) onHip(r, 'L'); else onThigh(r, 'L');
}
function readSheet(r, s) { // a printed sheet held by its two edges
  const k = r.k, C = V(0, shoulder(r) - .36 * k, .50 * k), pn = nrm(0, .5, -.86), up = nrm(0, .86, .5); s.sheet = { C, pn, up }; r.lean(.04); for (const h of ['L', 'R']) { const m = sgn(h); r.fingers(h, [[.10, .12, .08], [.12, .14, .08], [.14, .16, .1], [.18, .18, .1]]); r.eul('ta' + h, -.62, 0, (h === 'L' ? 1 : -1) * .15); r.eul('tb' + h, -.12); const e = V().copy(C).addScaledVector(X1, m * (.155 + .07 * (1 - ease((s.left ?? 1) / .22))) * k) /* hands part as it lets go */.addScaledVector(up, -.02 * k); r.hand(h, e, pn, V(-m, 0, 0).addScaledVector(up, .28).normalize(), V(0, -.155 * k, .046 * k), V(m * .8, -.7, -.1)); } s.pitch = .40; s.yawTo = Math.sin(s.at * 3) * .06;
}
function seated(r, s) { // restK 0..1: sit down from standing; lying adds the second half of the move
  const k = r.k, d = r.d, R = s.rest, lie = R.kind === 'lie', K = s.restK, u = ease(lie ? K / .5 : K), v = lie ? ease((K - .5) / .5) : 0, seat = R.seat ?? .5, py = seat + .135 * k - d.hipY; r.sample([[CLIP.Idle, s.time / CLIP.Idle.dur, .35]]); const br = r.P.clone(); r.P.set(0, mix(0, py, u) + (br.y + .01) * .3 * (1 - v), 0);
  const thighs = Math.sqrt(Math.max(.01, d.thigh ** 2 - (seat + .135 * k - d.ankle - d.shin) ** 2)); let fz = mix(0, Math.min(d.thigh * .98, thighs) + .02 * k, u); const bow = Math.sin(PI * u) * (1 - v) * .55; r.lean(bow + (lie ? 0 : .02) * u); s.bow = bow / .55;
  calmArms(r); r.relaxed('L', s.time); r.relaxed('R', s.time);
  if (!lie) {
    const w = r.d.hipX * 1.12; r.foot('L', -w, fz, -.1); r.foot('R', w, fz + .04 * k * u, .1);
    if (s.thinking && !(R.table && u < .6) && (R.table || !R.top)) { const y = R.table?.y; if (y) deskLean(r, s, R, u); else { s.time2 = 0; chin(r, s); } return; }
    if (s.hold === 'mug') return; // the cup hand is placed afterwards
    if (R.table && u > .6) for (const h of ['L', 'R']) onTable(r, h, R.table, s, R.table.x ? R.table.x / k : .24); else if (R.top || R.table) { s.readyY = (R.top || R.table.y) + .20 + .05 * (1 - u) + .10 * ease((s.restK - .5) / .5); s.readyHi = u; readyArms(r, s, 1); s.readyHi = 0; } else if (u > .3) for (const h of ['L', 'R']) onThigh(r, h);
    return;
  }
  // lying: the trunk goes back, the legs come up onto the cushions
  const back = 1.36 * ease(v / .77); r.set('pelvis', quat(-back)); r.P.y = mix(py, seat + .155 * k - d.hipY, v); r.P.z = -.05 * k * v; const cv = ease(v / .5), tuck = .42 * Math.sin(PI * v); r.add('waist', .10 * v); r.add('chest', .06 * cv); r.add('neck', .20 * cv + tuck); // chin tucked on the way down and up, so the head meets the pillow from above
  const hop = Math.sin(PI * v) * .10 * k, vy = ease((v - .07) / .55), top = seat, w = r.d.hipX; const fy = mix(0, top, vy) + hop; { const zl = mix(fz, d.thigh + d.shin - .045 * k, v), zr = mix(fz, d.thigh * .92, v); legTo(r, 'L', V(-w * .95, mix(d.ankle, top + .19 * k, vy) + hop, zl), v * 1.15, V(-.12, 1, .4)); legTo(r, 'R', V(w * .95, fy + d.ankle, zr), 0, V(.10, 1, .35)); }
  if (u <= .3) { s.readyY = undefined; readyArms(r, s, 1); }
  if (u > .3 && v < .02) for (const h of ['L', 'R']) onThigh(r, h); else if (v >= .02 && v <= .93) for (const h of ['L', 'R']) { // hands off the legs and up in front of the chest while the legs swing onto the cushions
    const m = sgn(h), C = r.fk('chest'), q = C.q.clone(), p = C.p.clone(), in_ = h === 'L', at = V(m * (in_ ? .15 : .25) * k, .10 * k, .40 * k).applyQuaternion(q).add(p); r.relaxed(h, s.time, 1.2); r.hand(h, at, nrm(-m * .6, -.5, -.5).applyQuaternion(q), nrm(-m * (in_ ? .15 : .35), .45, .8).applyQuaternion(q), V(0, -.09 * k, .034 * k), V(m * (in_ ? .05 : .8), -.8, -.1).applyQuaternion(q)); }
  if (v <= .93) r.laidAt = null; else { s.laid = 1; r.laidAt ??= s.time; const C = r.fk('chest'), P = r.fk('waist'), belly = V(.02 * k, .035 * k, .168 * k).applyQuaternion(P.q).add(P.p); r.fingers('R', [[.12, .2, .14], [.12, .2, .14], [.14, .2, .14], [.16, .22, .14]]); r.thumb('R', -.05, .1); const nB = nrm(0, -1, 0), fB = nrm(-.85, 0, .35); r.hand('R', belly, nB, fB, V(0, -.09 * k, .034 * k), V(.33, -.93, .17)); /* the palm lies on the belly, the elbow on the cushion */ onThigh(r, 'L', 1, .24 * k * Math.max(1 - ease((s.time - r.laidAt - .12) / .75), ease((s.rising || 0) / .22))); }
  s.pitch = v > .5 ? .08 : 0; s.yawTo = 0;
}
function legTo(r, h, W, pitch, pole) { const d = r.d; r.limb('leg' + h, 'knee' + h, d.thigh, d.shin, W, pole, 1); r.aim('foot' + h, quat(-pitch)); r.eul('toe' + h, 0); }
function onThigh(r, h, lying, over = 0) { const k = r.k, m = sgn(h), L = r.fk('leg' + h), w = r.type === 'repair' ? 1.22 : r.type === 'runner' ? .86 : 1, p = V(m * .01 * k, -(lying ? mix(.70, .60, lying) : .70) * r.d.thigh, (.104 * w + .034) * k).applyQuaternion(L.q).add(L.p), n = V(0, 0, -1).applyQuaternion(L.q), f = V(-m * .22, -1, 0).applyQuaternion(L.q); if (over) p.addScaledVector(n, -over).x += m * over * (lying ? .40 : .5); r.fingers(h, [[.14, .22, .16], [.12, .22, .16], [.14, .22, .16], [.18, .25, .18]]); r.thumb(h, -.02, .12); r.hand(h, p, n, f, V(0, -.09 * k, .034 * k), lying ? V(m * .6, mix(.3, .8, Math.min(1, over / (.2 * k))), 0) : V(m * .9, -.35, -.5)); }
function onTable(r, h, T, s, x = .24, tap = 0) { const k = r.k, m = sgn(h); r.fingers(h, [0, 1, 2, 3].map(i => [.16 - (tap ? Math.max(0, Math.sin(s.time * 8 - i * .9)) * tap : 0), .28, .16])); r.thumb(h, -.02, .15); const arch = Math.max(0, ...[0, 1, 2, 3].map(i => r.tip(h, i).z - .034 * k)); r.hand(h, V(m * x * k, T.y + (T.x ? .030 : .004) + arch + (r.blendT < 1 && r.ground === false ? .045 * k * Math.sin(PI * r.blendT) : 0), T.z + .20 * k), nrm(0, -1, -.05), nrm(-m * (T.x ? .20 : .38), -.05, 1), V(0, -.10 * k, .034 * k), V(m, .42, -.35)); } // elbows out to the sides, level with the top
function deskLean(r, s, R, u) { r.lean(.16 * u); chinSeated(r, s, R); }
function chinSeated(r, s, R) { // elbow on the table, chin near the hand
  const k = r.k, t = s.time; s.yawTo = .10 + Math.sin(t * .5) * .08; s.pitch = .10; r.look(s.yawTo, s.pitch, 1, 99); s.looked = true; const H = r.fk('head'), c = V(.055 * k, CHIN[r.type][0] * k, CHIN[r.type][1] * k).applyQuaternion(H.q).add(H.p); r.fingers('R', [[.28, .45, .35], [1.0, 1.35, .9], [1.1, 1.4, .9], [1.15, 1.4, .9]]); r.thumb('R', .05, .25, .1); r.hand('R', V(c.x, c.y - .02 * k, c.z + .012 * k), nrm(-.45, .1, -.85), nrm(-.42, .88, .16), r.tip('R', 0), V(1, -.9, .5)); for (let y = -.8; y < .9 && r.fk('foreR').p.y < R.table.y + .125 * k; y += .12) r.hand('R', V(c.x, c.y - .02 * k, c.z + .012 * k), nrm(-.45, .1, -.85), nrm(-.42, .88, .16), r.tip('R', 0), V(1, y, .3)); onTable(r, 'L', R.table, s, R.table.x ? (R.table.x + .09) / k : .14);
}
function holdCup(r, s) { // the cup hand: at rest in front of the body, up to the face for a sip
  const k = r.k, e = s.sipK || 0, h = cupHand(r), H = r.fk('head'), mouth = V(.02 * k, .035 * k, .26 * k + CUP_R).applyQuaternion(H.q).add(H.p), R0 = s.rest && s.restK > .6 && s.rest.table ? V((s.rest.table.x ? .315 : .24) * k, s.rest.table.y + (s.rest.table.x ? .10 : .066), s.rest.table.z + .16 * k) : s.rest && s.restK > .3 ? V(.24 * k, shoulder(r) + r.P.y - .52 * k, .40 * k) : cupRest(r).add(V(0, r.P.y, 0));
  { const top = s.rest && !(s.restK > .6 && s.rest.table) && (s.rest.top || s.rest.table?.y); if (top) { R0.y = Math.max(R0.y, top + .16); R0.z += .20 * k * (s.bow || 0); } }
  const near = s.rest?.top && !s.rest.table ? ease((s.restK - .55) / .25) : 0; R0.y += .16 * k * near; R0.z += .14 * k * near; // the elbow comes up before the chair rolls in, not through the edge of the desk
  if (r.blendT < 1 && s.rest?.table && s.restK > .6) R0.y += .18 * k * Math.sin(PI * r.blendT); // over the edge of the desk, not through it
  const at = V().lerpVectors(R0, mouth, e).add(V(.05 * k, 0, .05 * k).multiplyScalar(Math.sin(PI * e))), tip = s.sipTilt || 0, n = nrm(mix(-1, -.75, e), 0, mix(.30, -.62, e)), f = nrm(mix(.30, -.62, e), 0, mix(1, .75, e)); r.grip('R', CUP_R);
  if (tip) { const q = Qn().setFromAxisAngle(X1, -tip * .55); n.applyQuaternion(q); f.applyQuaternion(q); } r.hand('R', at, n, f, h.tip, s.rest?.table && s.restK > .6 ? V(1, mix(.30, -.5, e), -.3) : s.moving ? V(1, -.5, -.12) : V(mix(.85, 1, near), mix(-.7, .2, near), mix(-.15, -.3, near)));
}

// one frame of a ground robot. s: { time, dt, speed, moving, crouch, act, at, touch, rest, restK, thinking, hold, sipK, sipTilt, sip, perk, look, idle, flinch, say }
export function poseBody(r, s) {
  const k = r.k, G = r.S.gait; r.placed = null; r.lift.set(0, 0, 0); s.pitch = 0; s.yawTo = s.lookYaw || 0; s.looked = false; s.laid = 0; let key;
  if (s.moving) { // walk and run, in step, timed so the planted foot stays where it is
    const v = s.speed, w = G.Walk, q = G.Run, go = (n, to, rate) => r[n] = r.key === 'move' && r[n] !== undefined ? r[n] + clamp(to - r[n], -rate * s.dt, rate * s.dt) : to, /* gait changes come on and go off gradually */ run = go('run', ease((v - w.speed * 1.25) / Math.max(.3, q.speed * .72 - w.speed * 1.25)), 4), len = mix(w.speed * w.dur, q.speed * q.dur, run) * (1 - .5 * (s.tight || 0)); r.ph = (((r.ph ?? 0) + (s.back ? -1 : 1) * Math.min(v / len, 3.2) * s.dt) % 1 + 1) % 1; // stepping back plays the walk in reverse
    const uw = r.ph + w.phase, uq = r.ph + q.phase, still = go('still', Math.max(.78 * (s.tight || 0), 1 - ease(v / (w.speed * .5))), 3), short = go('short', Math.max(still, 1 - ease((s.toGo ?? 9) / .5)), 5); r.sample([[CLIP.Walk, uw, 1], [CLIP.Run, uq, run / Math.max(1e-3, 1)]].filter(c => c[2] > 0).map((c, i) => i ? [c[0], c[1], run / Math.max(1e-3, 1 - run)] : c));
    if (short > .01) for (const n of ['legL', 'legR', 'kneeL', 'kneeR', 'footL', 'footR', 'armL', 'armR', 'foreL', 'foreR']) r.T[r.id[n]].slerp(tq[5].identity(), (n[0] === 'a' || n[1] === 'o' && n[2] === 'r' ? still : short) * .8);
    if (r.type === 'repair') r.lean(.03); const lo = Math.min(...['L', 'R'].flatMap(h => r.soles(h).map(p => p.y))), thr = run > .5 ? q.thr : 9; r.P.y -= Math.min(lo, thr); if (!s.keepArms) gaitArms(r); const fist = .5 + run * .7; for (const h of ['L', 'R']) { r.fingers(h, [[.45, .6, .35], [.5, .65, .35], [.55, .65, .35], [.6, .65, .35]].map(c => c.map(x => x * fist * 1.3))); r.thumb(h, .25 + run * .2, .35 + run * .2); } readyArms(r, s, s.tight);
    s.yawTo = s.lookYaw || 0; key = 'move'; if (s.hold === 'mug') holdCup(r, s);
  } else if (s.crouch) { const dip = 1 - .8 * (s.tight || 0); stand(r, s); r.P.y -= .10 * k * dip; r.lean(.16 * dip); feet(r, 1.15, 0); readyArms(r, s, Math.max(.6, s.tight || 0)); key = 'crouch'; }
  else if (s.act && ACT[s.act]) { stand(r, s); if (!['stretch', 'five', 'cheer', 'think', 'scan', 'hammer'].includes(s.act)) readyArms(r, s, s.tight); ACT[s.act](r, s); key = s.act + (s.act === 'tube' ? (s.at < 1.42 ? 0 : s.at < 2.15 ? 1 : s.at < 2.80 ? 2 : 3) : ''); if (s.hold === 'mug' && !['mug', 'hammer', 'press', 'type', 'tube'].includes(s.act)) holdCup(r, s); }
  else if (s.rest && s.restK > .02) {
    if (s.perk) { r.fitKey = ''; } seated(r, s); key = 'rest' + s.rest.kind + (s.thinking ? 't' : '') + (s.hold || '') + (s.rest.kind === 'lie' ? (s.restK > .52 ? 1 : 0) : s.restK > .6 ? 1 : 0) + (s.perk ? 'p' : '') + (s.laid || ''); if (s.hold === 'mug') { if (s.perk) r.lean(-.08); if (s.rest.table && s.restK > .6) onTable(r, 'L', s.rest.table, s, s.rest.table.x ? (s.rest.table.x + .115) / k : .22, s.sip ? .2 : 0); else if (s.rest.top || s.rest.table) { s.readyY = (s.rest.top || s.rest.table.y) + .14 + .10 * (1 - ease(s.restK)); s.readyHi = ease(s.restK); readyArms(r, s, 1); s.readyHi = 0; } else if (s.restK > .3) onThigh(r, 'L'); holdCup(r, s); }
    if (s.rest.kind === 'sit' && !s.thinking && !s.looked) s.yawTo = s.lookYaw ?? Math.sin(s.time * .5) * .3;
  } else if (s.thinking && s.hold !== 'mug') { stand(r, s); feet(r, 1.15, 0); chin(r, s); key = 'think'; }
  else {
    stand(r, s); key = 'idle' + (s.idle || '') + (s.hold || ''); const m = s.idle;
    if (m === 'stretch') ACT.stretch(r, { ...s, at: 9 }); else if (m === 'hips') { feet(r, 1.3, 0); for (const h of ['L', 'R']) onHip(r, h); } else if (m === 'shift') { const x = Math.sin(s.time * .8) * .055 * k; r.P.x += x; r.P.y -= .012 * k; r.add('pelvis', 0, 0, -x * .5); r.add('waist', 0, 0, x * .9 / k * .5); feet(r, 1.2, 0); } else feet(r, 1.15, 0);
    if (!m || m === 'shift') readyArms(r, s, s.tight); if (s.hold === 'mug') holdCup(r, s);
  }
  if (s.flinch > 0) { const e = Math.min(1, s.flinch * 2.2), u = (1.4 - s.flinch) / 1.4; r.lean(-.10 * e); const a = tq[0]; for (const j of ['neck', 'head']) { CLIP.No.at(.12 + u * .62, j, a); r.T[r.id[j]].slerp(tq[1].copy(r.T[r.id[j]]).multiply(a), e); } s.yawTo *= 1 - e; }
  if (s.nod > 0) { const a = tq[0], b = tq[1]; for (const j of ['neck', 'head']) { CLIP.Nod.at(1 - s.nod, j, a); CLIP.Nod.at(0, j, b); r.T[r.id[j]].multiply(b.invert().multiply(a)); } }
  if (s.carry && s.act !== 'post' && s.act !== 'tube') r.grip('L', TUBE_R);
  if (r.type === 'repair' && r.ba) s.yawTo *= clamp((-.56 - r.ba[0]) / .3, .1, 1); // no turning the head into the third arm while that still reaches forward
  if (!s.looked) r.look(s.yawTo, s.pitch, s.dt);
  const lying = s.rest && s.restK > .02 && s.rest.kind === 'lie'; if (/^(idle|think|stretch|tube3)/.test(key)) { const lo = Math.min(...['L', 'R'].flatMap(h => r.soles(h).map(p => p.y))); if (lo < .03) r.P.y -= lo; } // shoes on the floor: neither in it nor above it
  r.ground = !(s.rest && s.restK > .02); r.planted = !lying; r.commit(key, s.dt, s.moving ? .22 : key === 'idlestretch' ? .5 : .3); if (s.sheet) s.sheet.on = true;
}
// close to a bench or a rack: forearms up in front of the body, so the hands come down onto the work from above and never rise through it
function readyArms(r, s, w = 1) {
  if (!(w > .01)) return; const k = r.k, C = r.fk('chest').p.clone(), B = r.fk('pelvis').p.clone(), sh = (r.fk('armL').p.y + r.fk('armR').p.y) / 2, up = s.readyHi || 0, y = clamp((s.readyY ? s.readyY + (r.type === 'repair' ? .11 : 0) : 0) || sh - (s.moving ? .38 : .5) * k, sh - (r.type === 'repair' ? .46 : s.moving ? .43 : .52) * k, sh - (up ? .10 : s.readyY && !s.moving && r.type !== 'claude' ? .32 : .36) * k), wide = r.type === 'repair' ? 1.2 : 1, z = mix(B.z, C.z, clamp((y - B.y) / (C.y - B.y), 0, 1.4)) + (.34 + .08 * up + (r.type === 'repair' ? .065 : 0) + (s.rest && s.restK > 0 ? .075 * (s.bow || 0) : 0)) * k; // in front of the trunk, however it leans
  for (const h of ['L', 'R']) { const m = sgn(h), ids = ['arm', 'fore', 'hand'].map(n => r.id[n + h]), was = ids.map((i, n) => (tr[n] ||= Qn()).copy(r.T[i])); r.relaxed(h, s.time, 1.2); r.hand(h, V(m * (r.type === 'claude' ? .180 : .165) * wide * k, y + (r.from === 'type' && r.blendT < 1 ? .075 * k * Math.sin(PI * Math.min(1, r.blendT + .12)) : 0), z), nrm(-m * .75, -.6, 0), nrm(-m * .07, .10, 1), V(0, -.09 * k, .034 * k), up ? V(m, mix(-.8, .12, Math.min(1, up * 2)), -.35) : V(m * (r.type === 'claude' ? .34 : .55), -.8, -.6)); ids.forEach((i, n) => r.T[i].copy(was[n].slerp(r.T[i], ease(w)))); }
}
const tr = [], TA = .45, TO = .2;
function gaitArms(r) { for (const j of ['armL', 'armR']) { const q = r.T[r.id[j]], e = new THREE.Euler().setFromQuaternion(q, 'ZYX'); e.z = (j === 'armL' ? -1 : 1) * Math.max(r.type === 'repair' ? .17 : r.type === 'tech' ? .15 : .13, Math.abs(e.z) * .7); e.y *= .6; q.setFromEuler(e); } }
function onHip(r, h) { const k = r.k, m = sgn(h), P = r.fk('pelvis'), w = r.type === 'repair' ? 1.22 : r.type === 'runner' ? .84 : 1; r.fingers(h, [[.3, .5, .3], [.35, .5, .3], [.4, .5, .3], [.45, .5, .3]]); r.thumb(h, -.1, .1, .2); r.hand(h, V(m * (.175 * w + .080 + (w > 1 ? .025 : 0)) * k, (w > 1 ? .15 : .115) * k, .02 * k).applyQuaternion(P.q).add(P.p), nrm(-m, -.12, 0), nrm(-m * .05, -.35, 1), V(0, -.09 * k, .036 * k), V(m, -.1, -.6)); }

// ---------- the survey drone ----------
export function poseDrone(r, s) {
  r.reset(); r.P.set(0, 0, 0); r.lift.set(0, 0, 0); const t = s.time, T = s.touch?.target || s.touch?.button || s.touch?.keys || s.touch?.point || s.touch?.palm; let y = 1.62 + Math.sin(t * 2.2) * .04, key = 'fly', open = .25, L = null, R = null, yaw = 0, pitch = .12; const work = !s.moving && s.act && s.at >= 0;
  if (work || !(s.crowd < 1.75)) r.duck = 0; else if (s.crowd < 1.45) r.duck = .85; r.alt = (r.alt ?? 0) + (Math.max(r.duck || 0, s.moving && !s.tight ? 1 : s.moving ? 1 - s.tight : 0) - (r.alt ?? 0)) * Math.min(1, s.dt * 3.2); y += 1.15 * r.alt + .5 * Math.max(0, r.alt - .5) * 2 * (s.tall ?? 1); // it travels above everyone's heads and comes down where it's needed
  if (s.moving) { const w = Math.min(1, s.speed / 5); r.eul('body', .30 * w, 0, clamp(-(s.turn || 0) * .10, -.35, .35)); key = 'move'; L = V(-.225, -.375, .02 - .05 * w); R = V(.225, -.375, .02 - .05 * w); yaw = s.lookYaw || 0; }
  else if (work) {
    key = s.act; const at = s.at, D = T || (s.act === 'type' ? V(0, 1.02, .5) : s.act === 'hammer' ? V(.1, .55, .6) : V(0, 1.15, .6));
    if (['type', 'press', 'scan', 'hammer', 'post', 'book', 'five', 'mug'].includes(s.act)) {
      const up = s.act === 'hammer' ? .50 : s.act === 'five' ? .16 : .40, c = V(D.x, D.y + up, D.z - (s.act === 'scan' ? .36 : s.act === 'hammer' ? .33 : .30)); y = Math.max(.75, c.y) + Math.sin(t * 2.2) * .008 + 1.15 * r.alt; r.lift.x = clamp(c.x + (s.act === 'five' ? .26 : 0), -.35, .35); /* high five: beside its eye, not through it */ r.lift.z = clamp(c.z, -.3, .5); const o = V(D.x - r.lift.x, D.y - y, D.z - r.lift.z); pitch = .5;
      if (s.act === 'type') { o.y += .24 * (1 - ease((at - .1) / .35)); /* down onto the keys from above */ L = V(o.x - .10, o.y + .019 + Math.max(0, Math.sin(at * 20)) * .03, o.z); R = V(o.x + .10, o.y + .019 + Math.max(0, Math.sin(at * 20 + 2)) * .03, o.z); open = .06; }
      else if (s.act === 'hammer') { const u = (at % HAMMER_CYC) / HAMMER_CYC, w = u < .55 ? ease(u / .55) : u < HIT_AT ? 1 - ((u - .55) / (HIT_AT - .55)) ** 2 : 0; r.eul('body', .12 - .20 * w); s.swing = w; R = V(o.x, o.y + .0425 + .15 * w, o.z - .20 - .05 * w); open = -.02; } // a half-size hammer held level in the claw, its head .2 m out front
      else { const n = s.act === 'press' ? (at < .12 ? .07 : at < .34 ? .07 * (1 - ease((at - .12) / .16)) : at < .42 ? 0 : .06 * ease((at - .42) / .2)) : s.act === 'scan' ? .12 : s.act === 'five' ? (at < .28 ? .12 : at < .45 ? .12 * (1 - ease((at - .28) / .17)) : at < .62 ? 0 : .1) : .02; const N = s.act === 'press' && s.touch?.normal, p = N ? V(o.x, o.y, o.z).addScaledVector(N, Math.max(n, .01) + .028) : V(o.x + (s.act === 'scan' ? Math.sin(at * 3.4) * .07 : 0), o.y, o.z - n); if (s.act === 'post' || s.act === 'five') L = p; else R = p; open = s.act === 'press' ? -.04 : .12; }
    } else if (s.act === 'cheer') { y += Math.abs(Math.sin(at * 6)) * .28; r.eul('body', 0, 0, Math.sin(at * 9) * .22); L = V(-.36, -.14, .24); R = V(.36, -.14, .24); open = .5; }
    else if (s.act === 'stretch') { L = V(-.42, -.18, .08); R = V(.42, -.18, .08); open = .55; } else if (s.act === 'think') { R = V(.05, -.245, .335); yaw = Math.sin(t * .8) * .2; pitch = .05; }
  } else if (s.rest && s.restK > .02) { key = 'rest'; y = mix(y, (s.rest.table?.y ?? 1) + .56 + Math.sin(t * 1.6) * .02 + 1.05 * r.alt, s.restK); /* lifts out of the way of anyone squeezing past */ yaw = s.lookYaw ?? Math.sin(t * .6) * .4; pitch = .25; if (s.thinking) R = V(.05, -.245, .335); }
  else if (s.thinking) { R = V(.05, -.245, .335); yaw = Math.sin(t * .8) * .2; key = 'think'; } else { yaw = s.lookYaw ?? Math.sin(t * .8) * .6; }
  if (s.flinch > 0) { r.add('body', -.25 * Math.min(1, s.flinch), 0, Math.sin(s.flinch * 24) * .2 * Math.min(1, s.flinch)); yaw = Math.sin(s.flinch * 14) * .5; }
  L ||= V(-.19, -.42, .15 + Math.sin(t * 1.3) * .012); R ||= V(.19, -.42, .15 + Math.sin(t * 1.3 + 1) * .012); r.P.y = y;
  const o = r.fk('body'), G = { L, R }; for (const h of ['L', 'R']) { const p = V().copy(G[h]).add(V(r.lift.x * 0, y, 0)), grip = V(0, .075, 0), c = r.limb('arm' + h, 'fore' + h, .19, .19 + .07, p, V(sgn(h) * .8, -.2, -.9), -1); void c; for (let i = 0; i < 3; i++) r.eul(`c${i}${h}`, -open); }
  r.yaw += (clamp(yaw, -1, 1) - r.yaw) * Math.min(1, s.dt * 5); r.pitch += (clamp(pitch, -.5, .7) - r.pitch) * Math.min(1, s.dt * 5); r.add('head', r.pitch, r.yaw); const spin = (r.spin = (r.spin || 0) + s.dt * (32 + (s.speed || 0) * 3)); [1, -1, -1, 1].forEach((d, i) => r.eul('rot' + i, 0, spin * d + i)); void o;
  r.commit(key, s.dt, .35); [1, -1, -1, 1].forEach((d, i) => r.bone('rot' + i).quaternion.copy(r.T[r.id['rot' + i]]));
}
// the repair unit's third arm
export function poseBackArm(r, s) {
  const t = s.time, a = s.at || 0; let q = [-1.12, 1.80, 1.35], yaw = 0, grip = .5, lamp = 0; // folded behind the shoulder, claw looking over the head
  if (s.moving) { q = [-1.20, 1.95, 1.5]; } else if (s.act === 'hammer') { const u = (a % HAMMER_CYC) / HAMMER_CYC, kick = u > HIT_AT ? (1 - u) / (1 - HIT_AT) : 0; q = [-.25 + kick * .03, 1.25 + kick * .05, 1.35]; lamp = 1; }
  else if (s.act === 'type') { q = [-.28, 1.25, 1.25]; yaw = Math.sin(t * 1.4) * .2; lamp = 1; } else if (s.act === 'scan') { q = [-.25, 1.2, 1.2]; yaw = Math.sin(t * 2.6) * .45; lamp = 1; grip = .2; } else if (s.act === 'press') { q = [-.3, 1.3, 1.2]; lamp = .5; }
  else if (s.act === 'cheer' || s.act === 'five' || s.act === 'stretch') { q = [-.45, .5, .25]; yaw = Math.sin(t * 7) * .3; grip = .1; } else if (s.thinking) { q = [-.62, 1.6, 1.75 + Math.sin(t * 6) * .06]; } else yaw = Math.sin(t * .6) * .18;
  if (s.crowd < 1.75 && (s.moving || !s.act)) { q = [-.52, 1.25, 1.2]; yaw = 0; } // raised over its own head when somebody is close behind
  const w = Math.min(1, s.dt * 6), B = r.ba ||= [...q, 0, .5, 0]; [...q, yaw, grip, lamp].forEach((v, i) => B[i] += (v - B[i]) * w); r.bone('b0').rotation.set(B[0], 0, 0); r.bone('b1').rotation.set(B[1] + -.25 * Math.sin(PI * clamp((B[0] + 1.05) / .55, 0, 1)), 0, 0); r.bone('b2').rotation.set(B[2], B[3], 0, 'YXZ'); r.bone('cL').rotation.z = .32 - B[4] * .3; r.bone('cR').rotation.z = -.32 + B[4] * .3; r.cols[SLOT.lamp].set(0xfff1d0).multiplyScalar(.08 + B[5] * 2.6);
}
export { CLIP, SRC, SLOT, V, Qn, clamp, ease, mix, quat };
