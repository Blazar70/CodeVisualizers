// Where robots can walk, and how they get around each other. The map is measured from the furniture itself: every triangle between shin and head height
// blocks the floor under it, so a moved desk never needs a second list of coordinates. Units are metres, x and z.
const C = .10;
export class Nav {
  constructor(x0, z0, x1, z1) { this.x0 = x0; this.z0 = z0; this.w = Math.round((x1 - x0) / C); this.h = Math.round((z1 - z0) / C); const n = this.w * this.h; this.b = new Uint8Array(n); this.d = new Float32Array(n); this.g = new Float32Array(n); this.from = new Int32Array(n); this.st = new Uint32Array(n); this.run = 0; this.heap = new Int32Array(n); this.key = new Float32Array(n); }
  i(x, z) { const a = Math.min(this.w - 1, Math.max(0, Math.floor((x - this.x0) / C))), b = Math.min(this.h - 1, Math.max(0, Math.floor((z - this.z0) / C))); return b * this.w + a; }
  rect(x0, z0, x1, z1) { for (let z = z0 + C / 2; z < z1 + C / 2; z += C) for (let x = x0 + C / 2; x < x1 + C / 2; x += C) this.b[this.i(Math.min(x, x1), Math.min(z, z1))] = 1; }
  mesh(m, lo = .14, hi = 1.95) { // every triangle of a mesh that stands in world space
    const p = m.geometry.attributes.position.array, I = m.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (Math.max(p[a + 1], p[b + 1], p[c + 1]) < lo || Math.min(p[a + 1], p[b + 1], p[c + 1]) > hi) continue;
      const L = Math.max(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), Math.hypot(p[b] - p[c], p[b + 1] - p[c + 1], p[b + 2] - p[c + 2]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])), n = Math.min(400, Math.max(1, Math.ceil(L / .07)));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, q = v / n, r = 1 - s - q, y = p[a + 1] * r + p[b + 1] * s + p[c + 1] * q; if (y > lo && y < hi) this.b[this.i(p[a] * r + p[b] * s + p[c] * q, p[a + 2] * r + p[b + 2] * s + p[c + 2] * q)] = 1; } }
  }
  ready() { // distance from every cell to the nearest obstacle (exact, two passes)
    const { w, h, b, d } = this, INF = 1e6, f = new Float32Array(Math.max(w, h)), v = new Int32Array(f.length), z = new Float32Array(f.length + 1);
    const line = (n, get, put) => { let k = 0; for (let q = 0; q < n; q++) f[q] = get(q); v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; put(q, (q - v[k]) ** 2 + f[v[k]]); } };
    for (let x = 0; x < w; x++) { b[x] = b[(h - 1) * w + x] = 1; } for (let y = 0; y < h; y++) b[y * w] = b[y * w + w - 1] = 1;
    const t = new Float32Array(w * h); for (let x = 0; x < w; x++) line(h, q => b[q * w + x] ? 0 : INF, (q, r) => { t[q * w + x] = r; }); for (let y = 0; y < h; y++) line(w, q => t[y * w + q], (q, r) => { d[y * w + q] = Math.sqrt(r) * C; });
  }
  room(x, z) { // clearance here, smooth between cells
    const u = (x - this.x0) / C - .5, v = (z - this.z0) / C - .5, a = Math.min(this.w - 2, Math.max(0, Math.floor(u))), b = Math.min(this.h - 2, Math.max(0, Math.floor(v))), s = Math.min(1, Math.max(0, u - a)), t = Math.min(1, Math.max(0, v - b)), i = b * this.w + a, d = this.d; return (d[i] * (1 - s) + d[i + 1] * s) * (1 - t) + (d[i + this.w] * (1 - s) + d[i + this.w + 1] * s) * t; }
  away(x, z) { const e = .12, a = this.room(x + e, z) - this.room(x - e, z), b = this.room(x, z + e) - this.room(x, z - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; } // the direction that leads off the nearest obstacle
  clear(ax, az, bx, bz, r) { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / .12); for (let i = 1; i < n; i++) { const t = i / n; if (this.room(ax + (bx - ax) * t, az + (bz - az) * t) < r) return false; } return true; }
  /** Shortest comfortable way from a to b for a body of radius r. crowd: [{x, z, r}] robots standing in the way. Returns the corners in between. */
  path(a, b, r, crowd = []) {
    const { w, h, d, g, from, st, heap, key } = this, S = this.i(a.x, a.z), T = this.i(b.x, b.z), run = ++this.run, tx = T % w, tz = (T / w) | 0, want = r + .28; let n = 0, best = S, bh = 1e9;
    const H = i => { const x = Math.abs(i % w - tx), z = Math.abs(((i / w) | 0) - tz); return (Math.max(x, z) + .414 * Math.min(x, z)); };
    const push = (i, k) => { let c = n++; while (c > 0) { const p = (c - 1) >> 1; if (key[p] <= k) break; heap[c] = heap[p]; key[c] = key[p]; c = p; } heap[c] = i; key[c] = k; };
    const pop = () => { const o = heap[0], i = heap[--n], k = key[n]; let c = 0; for (;;) { let q = c * 2 + 1; if (q >= n) break; if (q + 1 < n && key[q + 1] < key[q]) q++; if (key[q] >= k) break; heap[c] = heap[q]; key[c] = key[q]; c = q; } heap[c] = i; key[c] = k; return o; };
    const busy = crowd.map(c => ({ x: (c.x - this.x0) / C, z: (c.z - this.z0) / C, r: (c.r + r) / C }));
    if (n >= heap.length) return []; g[S] = 0; st[S] = run * 2; from[S] = -1; push(S, H(S)); let done = false, guard = 0;
    while (n && guard++ < 90000) { const i = pop(); if (st[i] === run * 2 + 1) continue; st[i] = run * 2 + 1; if (i === T) { done = true; break; } const hh = H(i); if (hh < bh) { bh = hh; best = i; } const x = i % w, z = (i / w) | 0;
      for (let q = 0; q < 8; q++) { const ox = q < 3 ? -1 : q > 4 ? 1 : 0, oz = [-1, 0, 1, -1, 1, -1, 0, 1][q], X = x + ox, Z = z + oz; if (X < 1 || Z < 1 || X > w - 2 || Z > h - 2) continue; const j = Z * w + X, D = d[j]; if (st[j] === run * 2 + 1 || D < .13 && H(j) > 5 && Math.hypot(X - S % w, Z - ((S / w) | 0)) > 6) continue;
        let c = 1; if (D < r) c += 14 + 60 * (r - D) / r; else if (D < want) c += 1.6 * (want - D) / .28; for (const o of busy) { const e = Math.hypot(X - o.x, Z - o.z); if (e < o.r) c += 26 * (1 - e / o.r) + 4; }
        const G = g[i] + (ox && oz ? 1.414 : 1) * c; if (st[j] === run * 2 && g[j] <= G) continue; g[j] = G; st[j] = run * 2; from[j] = i; if (n < heap.length - 1) push(j, G + H(j)); } }
    let i = done ? T : best; const P = []; while (i >= 0) { P.push({ x: this.x0 + (i % w + .5) * C, z: this.z0 + (((i / w) | 0) + .5) * C }); i = from[i]; } P.reverse(); if (!P.length) return []; P[0] = { x: a.x, z: a.z }; if (done) P[P.length - 1] = { x: b.x, z: b.z };
    const out = []; let s = 0; const ok = (p, q) => { const rr = Math.min(r + (r > .59 ? .20 : .12), Math.max(.12, Math.min(this.room(p.x, p.z), this.room(q.x, q.z)) - .02)); if (!this.clear(p.x, p.z, q.x, q.z, rr)) return false; for (const c of crowd) { const lx = q.x - p.x, lz = q.z - p.z, t = Math.min(1, Math.max(0, ((c.x - p.x) * lx + (c.z - p.z) * lz) / (lx * lx + lz * lz || 1))); if (Math.hypot(p.x + lx * t - c.x, p.z + lz * t - c.z) < (c.r + r) * .9 && Math.hypot(p.x - c.x, p.z - c.z) > (c.r + r) * .9) return false; } return true; };
    while (s < P.length - 1) { let e = Math.min(P.length - 1, s + 220); while (e > s + 1 && !ok(P[s], P[e])) e -= e - s > 24 ? 6 : 1; if (e < P.length - 1) out.push(P[e]); s = e; } // pull the string tight
    return out;
  }
  /** The best step for a robot that wants to move with velocity (vx, vz): looks 1.6 s ahead at everyone else and leaves room. me/others: {x, z, vx, vz, r, still}. */
  steer(me, vx, vz, others) {
    const v = Math.hypot(vx, vz); if (v < .05) return [vx, vz]; const base = Math.atan2(vx, vz), near = others.filter(o => Math.hypot(o.x - me.x, o.z - me.z) < 4.2 + o.r), a0 = this.room(me.x, me.z), hard = Math.min(me.fit, a0); if (!near.length) return [vx, vz];
    let bc = 1e9, bx = vx, bz = vz;
    for (const sp of [1, .62, .28, 0]) for (let k = 0; k < (sp ? 15 : 1); k++) { const da = (k & 1 ? 1 : -1) * Math.ceil(k / 2) * .24, A = base + da, X = Math.sin(A) * v * sp, Z = Math.cos(A) * v * sp; let cost = Math.abs(da) * .85 + (1 - sp) * 1.25 + (da > 0 ? .05 : 0) + (me.side && Math.sign(da) === -me.side ? .16 : 0); // a small habit of keeping right, so two head-on robots pick different sides
      if (sp) { let bad = false; for (const t of [.12, .3, .55]) if (this.room(me.x + X * t, me.z + Z * t) < hard - .03) { bad = true; cost += 6 / (t * 6 + .4); break; } }
      for (const o of near) { const f = o.still ? 1 : .5, px = o.x - me.x, pz = o.z - me.z, wx = X - (o.vx * .5 + (o.still ? 0 : 0) + o.vx * .5), wz = Z - o.vz, R = me.r + o.r + (o.still ? .05 : .12), c2 = px * px + pz * pz - R * R, b = px * wx + pz * wz, q = wx * wx + wz * wz; void f;
        if (c2 < 0) { cost += b > 0 ? 7 + b * 3 : 0; continue; } const D = b * b - q * c2; if (b <= 0 || D <= 0) continue; const t = (b - Math.sqrt(D)) / q; if (t < 1.8) cost += 2.6 * (1.8 - t) / (t + .22); }
      if (cost < bc) { bc = cost; bx = X; bz = Z; me.pick = da; } }
    me.side = Math.abs(me.pick) > .1 ? Math.sign(me.pick) : 0; return [bx, bz];
  }
}

/** What a camera can see past: the same furniture as small cubes, floor to roof. */
const S = .14;
export class Sight {
  constructor(x0, z0, x1, z1, top) { this.x0 = x0; this.z0 = z0; this.w = Math.ceil((x1 - x0) / S); this.d = Math.ceil((z1 - z0) / S); this.h = Math.ceil(top / S); this.b = new Uint8Array(this.w * this.d * this.h); }
  put(x, y, z) { const a = Math.floor((x - this.x0) / S), b = Math.floor((z - this.z0) / S), c = Math.floor(y / S); if (a >= 0 && b >= 0 && c >= 0 && a < this.w && b < this.d && c < this.h) this.b[(c * this.d + b) * this.w + a] = 1; }
  at(x, y, z) { const a = Math.floor((x - this.x0) / S), b = Math.floor((z - this.z0) / S), c = Math.floor(y / S); return a >= 0 && b >= 0 && c >= 0 && a < this.w && b < this.d && c < this.h ? this.b[(c * this.d + b) * this.w + a] : 0; }
  box(x0, y0, z0, x1, y1, z1) { for (let y = y0 + S / 2; y < y1; y += S) for (let z = z0; z < z1; z += S) for (let x = x0; x < x1; x += S) this.put(x, y, z); }
  mesh(m) { // see-through glass does not count
    if (m.material.transparent) return; const p = m.geometry.attributes.position.array, I = m.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (Math.max(p[a + 1], p[b + 1], p[c + 1]) < .3) continue;
      const L = Math.max(Math.abs(p[a] - p[b]), Math.abs(p[a + 1] - p[b + 1]), Math.abs(p[a + 2] - p[b + 2]), Math.abs(p[b] - p[c]), Math.abs(p[b + 1] - p[c + 1]), Math.abs(p[b + 2] - p[c + 2]), Math.abs(p[c] - p[a]), Math.abs(p[c + 1] - p[a + 1]), Math.abs(p[c + 2] - p[a + 2])); if (L < S * .5) { this.put(p[a], p[a + 1], p[a + 2]); continue; } const n = Math.min(400, Math.ceil(L / (S * .8)));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, q = v / n, r = 1 - s - q; this.put(p[a] * r + p[b] * s + p[c] * q, p[a + 1] * r + p[b + 1] * s + p[c + 1] * q, p[a + 2] * r + p[b + 2] * s + p[c + 2] * q); } }
  }
  /** Is the way from a to b open, leaving out the first `skip` metres? near: [{x, y, z, r}] things that move. */
  open(ax, ay, az, bx, by, bz, skip, near = []) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz), n = Math.ceil(L / (S * .7)); if (L < .01) return true;
    for (let i = Math.ceil(skip / L * n); i <= n; i++) { const t = i / n; if (this.at(ax + dx * t, ay + dy * t, az + dz * t)) return false; }
    for (const o of near) { const t = Math.min(1, Math.max(skip / L, ((o.x - ax) * dx + (o.y - ay) * dy + (o.z - az) * dz) / (L * L))); if (Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y, az + dz * t - o.z) < o.r) return false; }
    return true;
  }
  /** How much stands right in front of a camera at a that looks at b: 0 to 1. */
  clutter(ax, ay, az, bx, by, bz, reach = 1.8) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1, fx = dx / L, fy = dy / L, fz = dz / L, l = Math.hypot(fx, fz) || 1, rx = -fz / l, rz = fx / l, ux = -fy * fx / l, uy = l, uz = -fy * fz / l; let n = 0;
    for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) { const u = i * .2, v = j * .21, X = fx + rx * u + ux * v, Y = fy + uy * v, Z = fz + rz * u + uz * v; for (let s = 0; s < reach; s += S) if (this.at(ax + X * s, ay + Y * s, az + Z * s)) { n++; break; } }
    return n / 45;
  }
}
