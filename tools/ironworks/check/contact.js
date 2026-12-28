// Finds parts that sink into each other. Runs inside the page (see driver.js).
// A solid is any set of closed surfaces: a point is inside when the signed surface crossings along a ray don't cancel out.
// Most of the time goes on proving that things do NOT touch, so points sit in a tree of balls and every solid has a coarse grid of the cells that can hold any of it.
import * as THREE from 'three';
const LEAF = 12, V3 = THREE.Vector3;

export class Solid {
  constructor(tris, cell = .03) { // tris: 9 numbers a triangle
    this.t = tris; this.n = tris.length / 9; this.box = new THREE.Box3(); const v = new V3(); for (let i = 0; i < tris.length; i += 3) this.box.expandByPoint(v.fromArray(tris, i));
    const s = this.box.getSize(new V3()), big = Math.max(s.x, s.y, s.z); this.c = Math.max(cell, big / 200); this.b = [0, 1, 2].map(() => new Map());
    for (let i = 0; i < this.n; i++) for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, w = (a + 2) % 3, o = i * 9, U = [tris[o + u], tris[o + 3 + u], tris[o + 6 + u]], W = [tris[o + w], tris[o + 3 + w], tris[o + 6 + w]]; for (let x = Math.floor(Math.min(...U) / this.c); x <= Math.floor(Math.max(...U) / this.c); x++) for (let y = Math.floor(Math.min(...W) / this.c); y <= Math.floor(Math.max(...W) / this.c); y++) { const k = x * 100003 + y; let l = this.b[a].get(k); if (!l) this.b[a].set(k, l = []); l.push(i); } }
    this.grid(s, Math.max(.012, big / 40));
  }
  grid(s, g) { // which cells hold surface or inside; S = running sums, so "is anything in this block of cells" is one lookup
    const m = this.box.min, nx = Math.floor(s.x / g) + 1, ny = Math.floor(s.y / g) + 1, nz = Math.floor(s.z / g) + 1, N = nx * ny * nz, F = new Uint8Array(N), t = this.t, lo = [m.x, m.y, m.z], dim = [nx, ny, nz], e = 1e-5;
    for (let i = 0; i < t.length; i += 9) { const r = []; for (let a = 0; a < 3; a++) { const p = t[i + a], q = t[i + 3 + a], w = t[i + 6 + a]; r.push(Math.max(0, Math.floor((Math.min(p, q, w) - e - lo[a]) / g)), Math.min(dim[a] - 1, Math.floor((Math.max(p, q, w) + e - lo[a]) / g))); } for (let x = r[0]; x <= r[1]; x++) for (let y = r[2]; y <= r[3]; y++) for (let z = r[4]; z <= r[5]; z++) F[(x * ny + y) * nz + z] = 1; }
    const seen = new Uint8Array(N); // the empty regions left over are each wholly in or out: try some points of each
    for (let i0 = 0; i0 < N; i0++) { if (F[i0] || seen[i0]) continue; const L = [i0]; seen[i0] = 1; for (let k = 0; k < L.length; k++) { const i = L[k], z = i % nz, y = Math.floor(i / nz) % ny, x = Math.floor(i / nz / ny); for (const [ok, j] of [[x > 0, i - ny * nz], [x < nx - 1, i + ny * nz], [y > 0, i - nz], [y < ny - 1, i + nz], [z > 0, i - 1], [z < nz - 1, i + 1]]) if (ok && !F[j] && !seen[j]) { seen[j] = 1; L.push(j); } }
      const step = Math.max(1, Math.floor(L.length / 60)); let inside = false; for (let k = 0; k < L.length && !inside; k += step) { const i = L[k]; inside = this.slow([lo[0] + (Math.floor(i / nz / ny) + .5) * g, lo[1] + (Math.floor(i / nz) % ny + .5) * g, lo[2] + (i % nz + .5) * g]) > 0; } if (inside) for (const i of L) seen[i] = 2; }
    for (let i = 0; i < N; i++) if (seen[i] === 2) F[i] = 1;
    const Y = nz + 1, X = (ny + 1) * Y, S = new Int32Array((nx + 1) * X); for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { let row = 0; for (let z = 0; z < nz; z++) { row += F[(x * ny + y) * nz + z]; const o = (x + 1) * X + (y + 1) * Y + z + 1; S[o] = row + S[o - X] + S[o - Y] - S[o - X - Y]; } }
    Object.assign(this, { g, nx, ny, nz, F, S, X, Y });
  }
  near(x, y, z, r) { // could anything lie within r of here?
    const m = this.box.min, g = this.g, x0 = Math.max(0, Math.floor((x - r - m.x) / g)), x1 = Math.min(this.nx, Math.floor((x + r - m.x) / g) + 1), y0 = Math.max(0, Math.floor((y - r - m.y) / g)), y1 = Math.min(this.ny, Math.floor((y + r - m.y) / g) + 1), z0 = Math.max(0, Math.floor((z - r - m.z) / g)), z1 = Math.min(this.nz, Math.floor((z + r - m.z) / g) + 1); if (x0 >= x1 || y0 >= y1 || z0 >= z1) return false;
    const S = this.S, A = x1 * this.X, B = x0 * this.X, C = y1 * this.Y, D = y0 * this.Y; return S[A + C + z1] - S[B + C + z1] - S[A + D + z1] - S[A + C + z0] + S[B + D + z1] + S[B + C + z0] + S[A + D + z0] - S[B + D + z0] > 0;
  }
  ray(px, py, pz, a, out) { // crossings along axis a: winding, nearest ahead, nearest behind
    const p = a === 0 ? px : a === 1 ? py : pz, pu = (a === 0 ? py : a === 1 ? pz : px) + 1.7e-6, pw = (a === 0 ? pz : a === 1 ? px : py) + 2.3e-6, u = (a + 1) % 3, w = (a + 2) % 3, l = this.b[a].get(Math.floor(pu / this.c) * 100003 + Math.floor(pw / this.c)); let wn = 0, f = 1e9, b = 1e9; const t = this.t;
    if (l) for (let q = 0; q < l.length; q++) { const o = l[q] * 9, x0 = t[o + u] - pu, y0 = t[o + w] - pw, x1 = t[o + 3 + u] - pu, y1 = t[o + 3 + w] - pw, x2 = t[o + 6 + u] - pu, y2 = t[o + 6 + w] - pw, c0 = x1 * y2 - x2 * y1, c1 = x2 * y0 - x0 * y2, c2 = x0 * y1 - x1 * y0; if (!((c0 >= 0 && c1 >= 0 && c2 >= 0) || (c0 <= 0 && c1 <= 0 && c2 <= 0))) continue; const s = c0 + c1 + c2; if (!s) continue; const h = (c0 * t[o + a] + c1 * t[o + 3 + a] + c2 * t[o + 6 + a]) / s - p; if (h > 0) { wn += Math.sign(s); f = Math.min(f, h); } else b = Math.min(b, -h); }
    out[0] = wn; out[1] = f; out[2] = b;
  }
  slow([x, y, z]) { let d = 1e9, votes = 0; for (let a = 0; a < 3; a++) { this.ray(x, y, z, a, R3); if (R3[0] > 0) votes++; d = Math.min(d, R3[1], R3[2]); } return votes >= 2 ? d : 0; }
  depth(x, y, z) { // how far inside a point is, 0 when outside
    const m = this.box.min, M = this.box.max; if (x < m.x || x > M.x || y < m.y || y > M.y || z < m.z || z > M.z) return 0; const g = this.g; if (!this.F[(Math.floor((x - m.x) / g) * this.ny + Math.floor((y - m.y) / g)) * this.nz + Math.floor((z - m.z) / g)]) return 0;
    let d = 1e9, votes = 0; for (let a = 0; a < 3; a++) { this.ray(x, y, z, a, R3); if (R3[0] > 0) votes++; d = Math.min(d, R3[1], R3[2]); if (votes + 2 - a < 2) return 0; } return d;
  }
}
const R3 = [0, 0, 0];
export class Points { // points in a tree of balls. Node: centre, radius, first point, end, next node when this ball is out of reach
  constructor(list) {
    const n = list.length / 3, id = Array.from({ length: n }, (_, i) => i), P = this.p = new Float32Array(list.length), N = []; let o = 0;
    const go = ids => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of ids) for (let a = 0; a < 3; a++) { const x = list[i * 3 + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; } const c = lo.map((x, a) => (x + hi[a]) / 2); let r = 0; for (const i of ids) r = Math.max(r, Math.hypot(list[i * 3] - c[0], list[i * 3 + 1] - c[1], list[i * 3 + 2] - c[2])); const node = [...c, r, -1, -1, 0]; N.push(node);
      if (ids.length <= LEAF) { node[4] = o; for (const i of ids) { P[o * 3] = list[i * 3]; P[o * 3 + 1] = list[i * 3 + 1]; P[o * 3 + 2] = list[i * 3 + 2]; o++; } node[5] = o; } else { const s = hi.map((x, a) => x - lo[a]), a = s.indexOf(Math.max(...s)); ids.sort((i, j) => list[i * 3 + a] - list[j * 3 + a]); const h = ids.length >> 1; go(ids.slice(0, h)); go(ids.slice(h)); } node[6] = N.length; };
    if (n) go(id); this.n = N.length; this.b = new Float32Array(N.length * 4); this.i = new Int32Array(N.length * 3); N.forEach((q, k) => { this.b.set(q.slice(0, 4), k * 4); this.i.set(q.slice(4), k * 3); });
  }
}
const W = [0, 0, 0]; // where the deepest point is, in the points' own space
function sink(P, M, solid) { // how deep the points, moved by M, get into the solid
  const e = M.elements, s = Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])) * 1.0001; let d = 0;
  for (let k = 0; k < P.n;) {
    const b = k * 4, x = P.b[b], y = P.b[b + 1], z = P.b[b + 2]; if (!solid.near(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], P.b[b + 3] * s + 1e-5)) { k = P.i[k * 3 + 2]; continue; }
    const a = P.i[k * 3], end = P.i[k * 3 + 1]; if (a >= 0) for (let i = a * 3; i < end * 3; i += 3) { const x = P.p[i], y = P.p[i + 1], z = P.p[i + 2], q = solid.depth(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); if (q > d) { d = q; W[0] = x; W[1] = y; W[2] = z; } } k++;
  } return d;
}
const hashOf = a => { let h = 2166136261; const f = new Float32Array(a), i = new Int32Array(f.buffer); for (let k = 0; k < i.length; k++) h = Math.imul(h ^ i[k], 16777619); return h | 0; };

// which joints may overlap by design: neighbours in the skeleton, and parts that are built into each other
const allowed = (J, a, b) => { const up = (i, n) => { while (n-- && i >= 0) i = J[i].p; return i; }; if (up(a, 1) === b || up(b, 1) === a) return true; const A = J[a].n, B = J[b].n, side = A.at(-1) === B.at(-1); if (up(a, 1) === up(b, 1) && !/leg|arm|c[LR]$/.test(A)) return true; const set = [A, B].map(n => n.replace(/[LR]$/, '')).sort().join(); return side && ['fore,palm', 'arm,chest', 'palm,tb'].includes(set) || ['chest,head', 'pelvis,waist', 'chest,pelvis'].includes(set) || /eye|tip/.test(A + B); };
export function robotSolids(rig) { // one solid per joint, in that joint's own space, from the packed model
  if (rig.S.touch) return rig.S.touch; const n = rig.J.length, tri = Array.from({ length: n }, () => []), W = [], S = rig.S;
  S.joints.forEach(j => { const m = new THREE.Matrix4().compose(new V3(...j.t), j.q ? new THREE.Quaternion().fromArray(j.q) : new THREE.Quaternion(), new V3(1, 1, 1)); W.push(j.p < 0 ? m : W[j.p].clone().multiply(m)); }); const inv = W.map(m => m.clone().invert()), v = new V3();
  for (const g of [S.body, S.visor, S.lit]) { const P = g.attributes.position, J = g.attributes.skinIndex, I = g.index; for (let i = 0; i < I.count; i += 3) { const j = J.getX(I.getX(i)); for (let c = 0; c < 3; c++) { v.fromBufferAttribute(P, I.getX(i + c)).applyMatrix4(inv[j]); tri[j].push(v.x, v.y, v.z); } } }
  const out = tri.map(t => { if (!t.length) return null; const seen = new Set(), pts = []; let r = 0; for (let i = 0; i < t.length; i += 3) { const k = [t[i], t[i + 1], t[i + 2]].map(x => Math.round(x * 125)).join(); if (!seen.has(k)) { seen.add(k); pts.push(t[i], t[i + 1], t[i + 2]); r = Math.max(r, Math.hypot(t[i], t[i + 1], t[i + 2])); } } return { s: new Solid(new Float32Array(t), .012), p: new Points(pts), r }; });
  out.hash = hashOf(tri.flat()); out.pairs = []; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b && out[a] && out[b] && !allowed(rig.J, a, b)) out.pairs.push([a, b]); return S.touch = out;
}

const LIB = {}; let GEO, still = null;
function lib(name) {
  if (LIB[name] !== undefined) return LIB[name]; const t = [], pts = [], seen = new Set(), v = new V3(), box = new THREE.Box3();
  for (const [mn, g] of GEO[name]) { if (mn === 'glass' && name !== 'halfwall') continue; const P = g.attributes.position, I = g.index; for (let i = 0; i < I.count; i++) { v.fromBufferAttribute(P, I.getX(i)); t.push(v.x, v.y, v.z); box.expandByPoint(v); const k = [v.x, v.y, v.z].map(x => Math.round(x * 100)).join(); if (!seen.has(k)) { seen.add(k); pts.push(v.x, v.y, v.z); } } }
  if (!t.length) return LIB[name] = null; return LIB[name] = { s: null, t, pts, p: null, box, c: box.getCenter(new V3()), r: box.getSize(new V3()).length() / 2, hash: hashOf(t) };
}
const ready = L => { if (!L.s) { L.s = new Solid(new Float32Array(L.t), .02); L.p = new Points(L.pts); L.t = L.pts = null; } return L; }; // built the first time a robot comes near one
const SKIP = /^(kick|sign|lamp|truss|tray|rail|cctv|parapet|mast|pipes|vent|ac|fan|watertank|car|carlo|ship|pdrone|flange|tubecap|tree\w*|hedge|parasol|bulb)$/;
const item = (name, M) => { const L = lib(name); if (!L) return null; const sc = new V3().setFromMatrixScale(M); return { name, M, I: M.clone().invert(), L, c: L.c.clone().applyMatrix4(M), r: L.r * Math.max(sc.x, sc.y, sc.z), k: (sc.x + sc.y + sc.z) / 3 }; };
const made = new Map(); // moving things: made again only when they have moved
function again(key, name, M) { const o = made.get(key), e = M.elements; if (o && o.name === name) { const f = o.M.elements; let same = true; for (let i = 0; i < 16; i++) if (e[i] !== f[i]) { same = false; break; } if (same) return o; } const it = item(name, M.clone()); if (it) made.set(key, it); return it; }
const tM = new THREE.Matrix4();
export function moving(w) { // chairs, drives, racks, crates, mugs, doors
  const out = [], q = o => { if (!o.visible || o.userData.isBot) return; if (o.list) { const nm = o.name.slice(0, -1); if (!SKIP.test(nm)) for (let i = 0; i < o.parts[0].count; i++) { tM.fromArray(o.list.array, i * 16).premultiply(o.matrixWorld); if (tM.elements[13] > -20) { const it = again(o.uuid + i, nm, tM); if (it) out.push(it); } } return; } if (GEO[o.name] && o.isGroup && !SKIP.test(o.name)) { const it = again(o.uuid, o.name, o.matrixWorld); if (it) out.push(it); } for (const c of o.children) q(c); };
  q(w.scene); return out;
}
export function setup(w, placed) { GEO = w.OF.GEO; still = placed.filter(([n]) => !SKIP.test(n)).map(([n, m]) => item(n, m)).filter(Boolean); return still.length; }
export const around = (o, mov, reach = 1.7) => { const out = []; for (const l of [still, mov]) for (const x of l) if (Math.hypot(x.c.x - o.x, x.c.y - o.y - 1, x.c.z - o.z) < x.r + reach) out.push(x); return out; };

const v = new V3(), m = new THREE.Matrix4(), tI = new THREE.Matrix4(); let h1 = 0, h2 = 0;
const mix = x => { const i = Math.round(x * 1e4) | 0; h1 = Math.imul(h1 ^ i, 16777619); h2 = Math.imul((h2 << 13 | h2 >>> 19) ^ i, 1540483477); };
const mixM = M => { const e = M.elements; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) mix(e[c * 4 + r]); };
export const stats = { frames: 0, skipped: 0 };
export function check(w, bots, clean, limit = .006) { // [[robot number, part, what it touches, depth in mm, where], ...]; clean = the situations already found free of contact
  w.scene.updateMatrixWorld(); const out = [], mov = moving(w), B = bots.map(b => { const S = robotSolids(b.rig); return { S, P: b.rig.bones.map((o, i) => S[i] && { n: b.rig.J[i].n, M: o.matrixWorld, I: null, S: S[i], c: new V3().setFromMatrixPosition(o.matrixWorld) }) }; }), inv = p => p.I ||= p.M.clone().invert();
  bots.forEach((b, i) => {
    const o = b.R.position, items = around(o, mov), mates = []; for (let j = i + 1; j < bots.length; j++) if (bots[j].R.position.distanceTo(o) <= 2.4) mates.push(j); stats.frames++;
    h1 = B[i].S.hash; h2 = 97; for (const p of B[i].P) if (p) mixM(p.M); for (const x of items) { mix(x.L.hash / 1e4); mixM(x.M); } for (const j of mates) { mix(B[j].S.hash / 1e4); for (const p of B[j].P) if (p) mixM(p.M); }
    const key = (h1 >>> 0) * 2097152 + (h2 >>> 11); if (clean.has(key)) { stats.skipped++; return; } const n0 = out.length;
    for (const x of items) for (const p of B[i].P) {
      if (!p) continue; v.copy(p.c).applyMatrix4(x.I); if (x.L.box.distanceToPoint(v) > p.S.r / x.k) continue; ready(x.L);
      const d1 = sink(p.S.p, m.multiplyMatrices(x.I, p.M), x.L.s) * x.k, a = d1 > limit ? v.fromArray(W).applyMatrix4(p.M).toArray() : null, d2 = sink(x.L.p, m.multiplyMatrices(inv(p), x.M), p.S.s), d = Math.max(d1, d2);
      if (d > limit) out.push([i, p.n, x.name, d * 1000, d1 >= d2 ? a : v.fromArray(W).applyMatrix4(x.M).toArray()]);
    }
    for (const j of mates) for (const p of B[i].P) for (const q of B[j].P) { if (!p || !q || p.c.distanceTo(q.c) > p.S.r + q.S.r) continue; const k = Math.max(sink(p.S.p, m.multiplyMatrices(inv(q), p.M), q.S.s), sink(q.S.p, m.multiplyMatrices(inv(p), q.M), p.S.s)); if (k > limit) out.push([i, p.n, bots[j].type + '.' + q.n, k * 1000, p.c.toArray()]); }
    const P = B[i].P; for (const [a, c] of B[i].S.pairs) { const p = P[a], q = P[c]; if (p.c.distanceTo(q.c) > p.S.r + q.S.r) continue; const d = sink(p.S.p, m.multiplyMatrices(inv(q), p.M), q.S.s); if (d > limit) out.push([i, p.n, 'self.' + q.n, d * 1000, null]); }
    if (out.length === n0) clean.add(key);
  }); return out;
}
// how far a part hangs above whatever is under it (furniture or the robot's own body); more than reach counts as nothing there
export function gapUnder(b, joint, items, reach = .30) {
  const S = robotSolids(b.rig), id = b.rig.id[joint], M = b.rig.bones[id].matrixWorld, P = S[id]?.p; if (!P) return 0; const pts = []; for (let i = 0; i < P.p.length; i += 3) { v.set(P.p[i], P.p[i + 1], P.p[i + 2]).applyMatrix4(M); pts.push([v.x, v.y, v.z]); } pts.sort((a, b) => a[1] - b[1]); const low = pts.slice(0, Math.max(6, pts.length >> 3)), under = [...items.map(x => [x.I, ready(x.L).s]), ...S.flatMap((s, j) => s && j !== id && !allowed(b.rig.J, id, j) ? [[tI.copy(b.rig.bones[j].matrixWorld).invert().clone(), s.s]] : [])];
  for (let d = -.004; d <= reach; d += .008) for (const [I, s] of under) for (let k = 0; k < low.length; k += 2) { v.set(low[k][0], low[k][1] - d, low[k][2]).applyMatrix4(I); if (s.depth(v.x, v.y, v.z) > 0) return Math.max(0, d); } return reach;
}
