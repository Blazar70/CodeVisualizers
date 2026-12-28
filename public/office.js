// The Ironworks furniture, machines and city hardware: modelled in Sculta (models/iw-office.glb). This file gives each named material its real surface
// and hands out copies: prop(name) for one, props(name, places) for many in a single draw.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------- tileable textures ----------
const h2 = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, px, py) { const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, m = (v, n) => ((v % n) + n) % n, x0 = m(xi, px), y0 = m(yi, py), x1 = (x0 + 1) % px, y1 = (y0 + 1) % py, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), p = h2(x0, y0), q = h2(x1, y0), r = h2(x0, y1), s = h2(x1, y1); return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v; }
function fbm(u, v, fx, fy, o = 4) { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(u * fx, v * fy, fx, fy); n += a; fx *= 2; fy *= 2; a *= .5; } return s / n; }
export function surface(n, fn, bump = 2) { // fn(u, v) -> { h: height, r: roughness factor, c: [r, g, b] factor }
  const H = new Float32Array(n * n), A = new Uint8Array(n * n * 4), R = new Uint8Array(n * n * 4), N = new Uint8Array(n * n * 4), B = v => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = fn(x / n, y / n), i = y * n + x, j = i * 4; H[i] = o.h || 0; const c = o.c || [1, 1, 1]; A[j] = B(c[0]); A[j + 1] = B(c[1]); A[j + 2] = B(c[2]); R[j] = R[j + 1] = R[j + 2] = B(o.r ?? 1); A[j + 3] = R[j + 3] = N[j + 3] = 255; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const g = (a, b) => H[((b + n) % n) * n + (a + n) % n], nx = (g(x - 1, y) - g(x + 1, y)) * bump, ny = (g(x, y - 1) - g(x, y + 1)) * bump, l = Math.hypot(nx, ny, 1), j = (y * n + x) * 4; N[j] = (nx / l * .5 + .5) * 255; N[j + 1] = (ny / l * .5 + .5) * 255; N[j + 2] = (1 / l * .5 + .5) * 255; }
  const mk = (d, s) => { const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (s) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(A, true), roughnessMap: mk(R), normalMap: mk(N) };
}
const TEX = {
  wood: surface(512, (u, v) => { const w = fbm(u, v, 2, 14, 4), g = Math.sin((v * 26 + w * 5.2) * 6.2832) * .5 + .5, f = fbm(u, v, 6, 220, 2), c = .74 + .20 * g * .55 + (f - .5) * .34; return { h: f * .5 + g * .12, r: .80 + (f - .5) * .4, c: [c, c * .985, c * .96] }; }, 1.1),
  weave: surface(256, (u, v) => { const S = 40, a = Math.sin(u * S * 6.2832), b = Math.sin(v * S * 6.2832), k = (Math.floor(u * S * 2) + Math.floor(v * S * 2)) % 2, h = k ? Math.abs(a) : Math.abs(b), n = fbm(u, v, 24, 24, 3), c = .74 + h * .16 + (n - .5) * .30; return { h: h * .9 + n * .3, r: 1, c: [c, c, c] }; }, 2.2),
  leather: surface(512, (u, v) => { const S = 34; let d1 = 9, d2 = 9; const x = u * S, y = v * S, i = Math.floor(x), j = Math.floor(y); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = (i + a + S) % S, q = (j + b + S) % S, d = Math.hypot(i + a + h2(p, q) - x, j + b + h2(q + 77, p) - y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } const e = Math.min(1, (d2 - d1) * 3.2), n = fbm(u, v, 6, 6, 3), c = .72 + e * .14 + (n - .5) * .3; return { h: e * .8, r: .92 - e * .16 + n * .1, c: [c, c, c] }; }, 1.6),
  brushed: surface(256, (u, v) => { const n = noise(u * 4, v * 256, 4, 256) * .6 + noise(u * 9, v * 128, 9, 128) * .4, c = .93 + (n - .5) * .07; return { h: n * .3, r: .84 + n * .16, c: [c, c, c] }; }, .55),
  coat: surface(256, (u, v) => { const n = fbm(u, v, 48, 48, 2), b = fbm(u, v, 3, 3, 3), c = .90 + (b - .5) * .16; return { h: n * .5, r: .78 + (n - .5) * .3 + (b - .5) * .3, c: [c, c, c] }; }, .5),
  stone: surface(512, (u, v) => { const n = fbm(u, v, 5, 5, 5), k = Math.abs(fbm(u, v, 3, 4, 4) - .5) < .010 ? .955 : 1, s = noise(u * 160, v * 160, 160, 160), c = (.86 + (n - .5) * .2 + (s > .82 ? -.10 : 0)) * k; return { h: 0, r: .7 + (n - .5) * .4, c: [c, c * .995, c * .98] }; }, .5),
  leaf: surface(128, (u, v) => { const n = fbm(u, v, 8, 8, 3), c = .72 + (n - .5) * .7; return { h: n * .6, r: .8 + (n - .5) * .5, c: [c * .95, c, c * .9] }; }, 1.4),
};
// name: [colour, metalness, roughness, texture, tiles per metre, extra]
const DEF = {
  shell: [0xd9d2c5, .02, .55, 'coat', 1.4], shell2: [0x565c66, .15, .62, 'coat', 1.4], frame: [0x23262c, .55, .62, 'coat', 1.6], metal: [0xa7adb5, .95, .42, 'brushed', 1.5], rubber: [0x17181b, 0, .92, 'coat', 3], dark: [0x15171b, .2, .8, 'coat', 2],
  linen: [0xe9dfca, 0, 1, 'weave', 3.2], accent: [0xb9542f, .05, .5, 'coat', 1.6], wood: [0xa9743f, 0, .62, 'wood', .55], woodd: [0x5d3a24, 0, .52, 'wood', .55], leather: [0x5a2f1b, 0, .62, 'leather', 2.4], fabric: [0x4d5a68, 0, 1, 'weave', 3.2], cloth: [0xb0623f, 0, 1, 'weave', 3.2], stone: [0xe3ddd2, 0, .42, 'stone', .7], white: [0xe4e1da, 0, .5, 'coat', 1.6],
  leaf: [0x2c5e2f, 0, .62, 'leaf', 2], leaf2: [0x6b8f38, 0, .62, 'leaf', 2], soil: [0x20150e, 0, 1, 'leaf', 6], brass: [0xc79a52, .95, .32, 'coat', 1.5], copper: [0xc4744a, .95, .34, 'coat', 1.5], card: [0xb08a5c, 0, .95, 'coat', 2], paint: [0xa8392b, .1, .5, 'coat', 1.5], yellow: [0xe0a51f, .05, .55, 'coat', 1.6], red: [0xb8231f, .05, .4, 'coat', 1.6], paper: [0xe9e4d6, 0, .95, null, 1], water: [0x55788f, 0, .42, 'coat', 2], land: [0xb7a36c, 0, .85, 'coat', 3], key: [0x33373f, 0, .7, null, 1], hull: [0x3b424d, .6, .45, 'coat', .3],
};
export const PBR = {};
for (const k in DEF) { const [color, metalness, roughness, t, tiles] = DEF[k], T = t && TEX[t]; PBR[k] = new THREE.MeshStandardMaterial({ color, metalness, roughness: T ? Math.min(1, roughness * 1.18) : roughness, ...(T || {}) }); PBR[k].userData.tiles = tiles; if (T) PBR[k].normalScale.setScalar({ weave: .9, leather: .8, wood: .35, brushed: .25, coat: .25, stone: .15, leaf: .6 }[t]); }
PBR.visor = new THREE.MeshPhysicalMaterial({ color: 0x06080c, roughness: .08, metalness: .2, clearcoat: 1, clearcoatRoughness: .03 });
PBR.glass = new THREE.MeshPhysicalMaterial({ color: 0xbfe0ee, transparent: true, opacity: .20, roughness: .05, depthWrite: false, side: THREE.DoubleSide });
const lit = (c, k) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); m.userData.lit = true; return m; };
PBR.glow = lit(0x46d6ff, 1.35); PBR.light = lit(0xffe3bd, 1.7); PBR.lampred = lit(0xff2a2a, 2.4); PBR.eye = lit(0x46d6ff, 2); PBR.core = lit(0xff8a5c, 1.8); PBR.screen = lit(0x0a121c, 1);
export const glowMat = lit; // a fresh light colour, for parts that change at run time

const GEO = {};
export async function loadOffice(base = '/models/') {
  const g = await new GLTFLoader().loadAsync(base + 'iw-office.glb');
  for (const o of g.scene.children) GEO[o.name] = (o.isMesh ? [o] : o.children).map(m => { const geo = m.geometry; for (const k of ['position', 'normal']) { const a = geo.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } geo.setAttribute(k, new THREE.BufferAttribute(f, 3)); } boxUV(geo, PBR[m.material.name]?.userData.tiles ?? 1); return [m.material.name, geo]; });
}
export function boxUV(geo, s) { const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)), P = [p.getX(i), p.getY(i), p.getZ(i)], [a, b] = x >= y && x >= z ? [P[1], P[2]] : y >= z ? [P[0], P[2]] : [P[0], P[1]]; uv[i * 2] = a * s; uv[i * 2 + 1] = b * s; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; }
const matOf = (name, over) => over?.[name] ?? PBR[name] ?? PBR.shell2;
const dress = (m, mat) => { const plain = mat.userData.lit || mat.transparent; m.castShadow = !plain; m.receiveShadow = !plain; if (plain) m.userData.noAO = true; return m; };
// plain solids: a Sculta base shape stretched to size. The box keeps its rounded edges at radius r however long it gets
const shape = (n, fn, nf) => { const g = GEO[n][0][1].clone(), p = g.attributes.position, q = g.attributes.normal, a = [0, 0, 0]; for (let i = 0; i < p.count; i++) { a[0] = p.getX(i); a[1] = p.getY(i); a[2] = p.getZ(i); if (nf) { const b = nf(a, [q.getX(i), q.getY(i), q.getZ(i)]), l = Math.hypot(...b) || 1; q.setXYZ(i, b[0] / l, b[1] / l, b[2] / l); } p.setXYZ(i, ...fn(a)); } g.boundingSphere = g.boundingBox = null; return g; };
export const solid = {
  box(w, h, d, r = 0) { if (r < .0004) return shape('u_hard', ([x, y, z]) => [x * w, y * h, z * d]); r = Math.min(r, w / 2.1, h / 2.1, d / 2.1); const f = (v, L) => Math.sign(v) * (L / 2 - r + (Math.abs(v) - .25) * 4 * r); return shape('u_box', ([x, y, z]) => [f(x, w), f(y, h), f(z, d)]); },
  cyl(rt, rb, h, seg = 20) { const k = (rb - rt) / h; return shape(seg > 12 ? 'u_cyl' : 'u_rod', ([x, y, z]) => { const r = rb + (rt - rb) * (y + .5); return [x * r, y * h, z * r]; }, (_, n) => Math.abs(n[1]) > .9 ? n : [n[0], k, n[2]]); },
  ball: (r, fine = true) => shape(fine ? 'u_ball' : 'u_ball_lo', ([x, y, z]) => [x * r, y * r, z * r]),
  ring: (R, r) => shape('u_ring', ([x, y, z]) => { const l = Math.hypot(x, y) || 1, k = (R + (l - 1) * 10 * r) / l; return [x * k, y * k, z * 10 * r]; }),
  tube(r, h) { const g = this.cyl(r, r, h, 48), n = g.attributes.normal, I = g.index.array, o = []; for (let i = 0; i < I.length; i += 3) if (Math.abs(n.getY(I[i])) < .5 || Math.abs(n.getY(I[i + 1])) < .5) o.push(I[i], I[i + 1], I[i + 2]); g.setIndex(o); return g; }, // open at both ends
  sheet(w, h, t = .002) { const g = this.box(w, h, t), p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / w + .5; uv[i * 2 + 1] = p.getY(i) / h + .5; p.setZ(i, p.getZ(i) - t / 2); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }, // glass, screens, paper, carpets: a real thin slab with its face at z = 0
  cable(curve, r) { const N = 24, F = curve.computeFrenetFrames(N), P = Array.from({ length: N + 1 }, (_, i) => curve.getPointAt(i / N)), at = y => Math.max(0, Math.min(N, Math.round((y + .5) * N))); return shape('u_cable', ([x, y, z]) => { const i = at(y), o = P[i], n = F.normals[i], b = F.binormals[i]; return [o.x + (n.x * x + b.x * z) * r, o.y + (n.y * x + b.y * z) * r, o.z + (n.z * x + b.z * z) * r]; }, ([, y], q) => { const i = at(y), n = F.normals[i], b = F.binormals[i], t = F.tangents[i]; return [n.x * q[0] + b.x * q[2] - t.x * q[1], n.y * q[0] + b.y * q[2] - t.y * q[1], n.z * q[0] + b.z * q[2] - t.z * q[1]]; }); }, // bent along a curve
  flat: (a, b, t = .002) => shape('u_flat', ([x, y, z]) => { const l = Math.hypot(x, z) || 1, k = (a + (l - .9) * 10 * (b - a)) / l; return [x * k, -z * k, (y - .05) * 20 * t]; }, (_, n) => [n[0], -n[2], n[1]]), // a flat ring facing z
  of: n => GEO[n][0][1],
  outer(n) { const g = GEO[n][0][1].clone(), p = g.attributes.position, q = g.attributes.normal, I = g.index.array, o = []; for (let i = 0; i < I.length; i += 3) { let d = 0; for (let k = 0; k < 3; k++) { const v = I[i + k]; d += p.getX(v) * q.getX(v) + p.getY(v) * q.getY(v) + p.getZ(v) * q.getZ(v); } if (d > 0) o.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(o); return g; }, // only the outside of a hollow shape
};
export const hasProp = n => !!GEO[n];
export const propNames = () => Object.keys(GEO);
export function prop(name, over) { // one copy; over = { material name: another material }
  const g = new THREE.Group(); g.name = name; if (!GEO[name]) throw new Error('no model called ' + name);
  for (const [mn, geo] of GEO[name]) { const mat = matOf(mn, over); g.add(dress(new THREE.Mesh(geo, mat), mat)); } return g;
}
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
export function pose(x = 0, y = 0, z = 0, yaw = 0, sc = 1, pitch = 0, roll = 0) { Array.isArray(sc) ? _s.set(...sc) : _s.setScalar(sc); return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _s); }
export function props(name, n, over) { // many copies that can move: one draw per material, one shared list of places
  const g = new THREE.Group(); g.name = name + 's'; const list = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); list.setUsage(THREE.DynamicDrawUsage); g.list = list;
  g.parts = GEO[name].map(([mn, geo]) => { const mat = matOf(mn, over), m = dress(new THREE.InstancedMesh(geo, mat, n), mat); m.instanceMatrix = list; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); m.userData.keep = true; m.name = mn; g.add(m); return m; });
  g.put = (i, x) => { x.toArray(list.array, i * 16); list.needsUpdate = true; }; for (let i = 0; i < n; i++) g.put(i, pose(0, -500, 0));
  g.count = c => { for (const m of g.parts) m.count = c; }; return g;
}
// things that never move: everything with the same material is joined into one mesh
export function batch() {
  const by = new Map(), mv = new THREE.Vector3(), N = new THREE.Matrix3(); let seed = 1;
  const addGeo = (geo, mat, m) => { if (!by.has(mat)) by.set(mat, []); by.get(mat).push([geo, m]); };
  return { addGeo,
    add(name, m, over) { if (!GEO[name]) throw new Error('no model called ' + name); for (const [mn, geo] of GEO[name]) addGeo(geo, matOf(mn, over), m); },
    flush(parent) {
      let tris = 0; for (const [mat, list] of by) {
        let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
        const P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let o = 0, oi = 0;
        for (const [g, m] of list) {
          const a = g.attributes, c = a.position.count, flip = m.determinant() < 0; N.getNormalMatrix(m); seed = (seed * 16807) % 2147483647; const own = mat.userData.flat, du = own ? 0 : (seed % 97) / 97, dv = own ? 0 : (seed % 89) / 89; // a different patch of grain on every copy, but a screen shows its own picture
          for (let i = 0; i < c; i++) { const v = o + i; mv.fromBufferAttribute(a.position, i).applyMatrix4(m); P[v * 3] = mv.x; P[v * 3 + 1] = mv.y; P[v * 3 + 2] = mv.z; mv.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize(); Nn[v * 3] = mv.x; Nn[v * 3 + 1] = mv.y; Nn[v * 3 + 2] = mv.z; if (a.uv) { U[v * 2] = a.uv.getX(i) + du; U[v * 2 + 1] = a.uv.getY(i) + dv; } }
          const n = g.index ? g.index.count : c; for (let i = 0; i < n; i += 3) { const q = k => (g.index ? g.index.getX(k) : k) + o; I[oi + i] = q(i); I[oi + i + 1] = q(flip ? i + 2 : i + 1); I[oi + i + 2] = q(flip ? i + 1 : i + 2); } o += c; oi += n;
        }
        const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2)); G.setIndex(new THREE.BufferAttribute(I, 1));
        const x = dress(new THREE.Mesh(G, mat), mat); x.matrixAutoUpdate = false; x.userData.keep = true; parent.add(x); tris += ni / 3;
      } by.clear(); return tris;
    } };
}
export { GEO };
