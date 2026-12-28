// Plays one scene in the page, 30 steps a second, and looks at every robot after every step.
import * as THREE from 'three';
import * as C from './contact.js';
const w = window.__iw, FPS = 30, deg = 180 / Math.PI, bots = () => [w.claude, ...w.workers.values()], up = () => bots().filter(b => b.size > .98), name = b => b.type + (b.key || b.id || '');
const doing = b => { const c = b.cur; return b.restK > 0 ? b.restFrom?.kind + (b.restFrom?.desk ? 'desk' : '') + (b.restK < 1 ? ' settling' : '') : c && c.t >= 0 && b.s.act ? b.s.act + (/hammer|scan/.test(b.s.act) ? '@' + (b.s.touch?.target?.y ?? 0).toFixed(1) : '') : b.s.moving ? b.inside ? 'move-in-seat' : 'walk' : 'stand ' + b.s.idle; };
const FURNITURE = / (sit|lie)\S*( settling)? \|.*\| (chair|sofa|bosschair|pillow)/; // a robot presses this far into a soft seat
let render, T = 0; const found = new Map(), run = new Map(), last = new Map();
const note = (b, what, size, unit, at, min = 0) => { // min: how many steps running before it counts
  const k = [b.type, doing(b), what].join(' | '); let o = found.get(k); if (!o) found.set(k, o = { k, size: 0, unit, n: 0, t: T, hot: 0, seen: -9, min }); o.hot = T - o.seen < 1.5 / FPS ? o.hot + 1 : 1; o.seen = T; if (o.hot >= min) { o.ok = true; o.n++; if (size > o.size) { o.size = size; o.t = T; o.at = at && at.map(x => +x.toFixed(2)); o.K = b.restK; } }
};

// poses that touch nothing but still look wrong
const SNAP = 40, P = (b, n) => new THREE.Vector3().setFromMatrixPosition(b.rig.bone(n).matrixWorld), JOINTS = ['pelvis', 'waist', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];
function looks(b, step) {
  const r = b.rig, id = r.id, old = last.get(b); if (id.armL === undefined) return;
  { const now = JOINTS.map(n => id[n] === undefined ? null : r.now[id[n]].clone()), turn = old ? now.map((q, i) => q ? 2 * Math.acos(Math.min(1, Math.abs(q.dot(old.now[i])))) * deg : 0) : []; if (!old || turn.some(a => a > .01) || T - old.T > .1) { const near = old && T - old.T < .1, hist = near ? [...old.hist, { T, turn, at: doing(b) }].slice(-3) : []; last.set(b, { T, now, hist });
      if (hist.length === 3) JOINTS.forEach((n, i) => { const [a, c, d] = hist.map(h => h.turn[i]); if (c > SNAP && c > 3 * Math.max(a, d)) note(b, n + ' snaps from one pose to another', c, 'deg', P(b, n).toArray()); }); } } // a quick swing speeds up and slows down; a snap is one step far bigger than those around it. The page may draw every second step while nothing happens
  for (const h of 'LR') { const g = r.reachLog?.[h]; if (g && r.blendT >= 1) { if (g.gap > .02) note(b, 'hand' + h + ' stops short of its target', g.gap * 1000, 'mm', P(b, 'hand' + h).toArray(), 6); if (g.bend > 1.9) note(b, 'hand' + h + ' asked to bend too far', g.bend * deg, 'deg', P(b, 'hand' + h).toArray(), 6); } }
  if (id.legL !== undefined && !b.p.hover) for (const h of 'LR') { const s = P(b, 'arm' + h), e = P(b, 'fore' + h), a = P(b, 'hand' + h); if (b.restK > 0 && b.restFrom?.kind === 'lie') continue; const lift = e.y - s.y; if (lift > .10 && a.y < e.y - .15 && !/hammer|scan|think|stretch|five|cheer|book|post|tube/.test(doing(b))) note(b, 'elbow' + h + ' held up above the shoulder', lift * 1000, 'mm', e.toArray(), 12); }
  if (r.S.shoe && !b.p.hover && !(b.restK > 0 && b.restFrom?.kind === 'lie')) { const T0 = r.T, P0 = r.P; r.T = r.now; r.P = r.Pnow; const lo = Math.min(...r.soles('L').map(p => p.y), ...r.soles('R').map(p => p.y)) + r.liftNow.y; r.T = T0; r.P = P0; if (lo < -.008) note(b, 'shoe in the floor', -lo * 1000, 'mm', null); if (lo > .05 && !/walk|cheer|sit/.test(doing(b))) note(b, 'both feet off the floor', lo * 1000, 'mm', null, 6); }
  if (b.restK >= 1 && step % 15 === 0 && (b.restT0 ??= T) < T - 2) { // settled: whatever should be resting on something is
    const items = C.around(b.R.position, C.moving(w)), lie = b.restFrom?.kind === 'lie'; for (const [n, max] of lie ? [['head', .03], ['pelvis', .06], ['chest', .08], ['foreR', .06], ['foreL', .06], ['footL', .06], ['footR', .06]] : [['pelvis', .08]]) { const g = C.gapUnder(b, n, items); if (g > max) note(b, n + ' rests on nothing', g * 1000, 'mm', P(b, n).toArray(), 0); }
  } if (b.restK < 1) b.restT0 = undefined;
}
// getting about: stuck, teleporting, spinning on the spot
function walk(b) {
  const p = b.R.position, L = run.get(b) || { x: p.x, z: p.z, y: b.R.rotation.y, ax: p.x, az: p.z, at: T }; run.set(b, L); const go = Math.hypot(p.x - L.x, p.z - L.z); if (go > .001 || T - (L.moved ?? T) > .1) { if (go > 10 * Math.min(.1, T - (L.moved ?? T) || 1 / FPS) && p.y > -3 && L.h > -3) note(b, 'jumps to another place', go * 1000, 'mm', p.toArray()); L.moved = T; }
  if (b.restK === 0 && (b.s.moving || (!b.arrived && b.tgt)) && Math.hypot(p.x - L.ax, p.z - L.az) <= .35) { if (T - L.at > 1.6) { note(b, 'stuck on the way', T - L.at, 's', p.toArray()); L.at = T; } } else { L.ax = p.x; L.az = p.z; L.at = T; } L.x = p.x; L.z = p.z; L.h = p.y;
}

const feed = e => { if (typeof e === 'string') return (0, eval)(e); __feed({ ...e, t: Date.now(), id: e.id || 's' + Math.round(T * 100) + Math.random() }); };
function step(events) { while (events.length && events[0][0] <= T) feed(events.shift()[1]); for (const b of bots()) if (b.rig.reachLog) b.rig.reachLog = {}; __step(1 / FPS); for (const b of bots()) b.R.userData.isBot = true; T += 1 / FPS; }
const settle = () => { render = w.view3d.render.bind(w.view3d); w.view3d.render = () => {}; __restart(); for (let i = 0; i < 30; i++) __step(1 / FPS); };

// the rehearsal stage (far below the floor) puts a robot straight from one set into the next; until its old pose has faded out there, it is nowhere it could ever be
const cut = b => { const p = b.R.position, was = b.wasAt ||= p.clone(), far = Math.hypot(p.x - was.x, p.z - was.z) > .8; was.copy(p); if (far && p.y < -3) b.cut = true; else if (b.rig.blendT >= 1) b.cut = false; return b.cut; };

export async function play(sc, known) { // returns what it found, and the situations free of contact for next time
  settle(); C.setup(w, window.__placed); const clean = new Set(known), events = sc.events.slice().sort((a, b) => a[0] - b[0]), n = Math.round(sc.end * FPS); if (sc.js) (0, eval)(sc.js);
  for (let i = 0; i < n; i++) { step(events); const B = up().filter(b => !cut(b)); for (const b of B) { walk(b); }
    for (const [k, part, other, d, at] of C.check(w, B, clean)) note(B[k], part + ' | ' + other, d, 'mm', at); for (const b of B) looks(b, i); if (i % 30 === 29) await 0; }
  const list = [...found.values()].filter(o => o.ok && (!FURNITURE.test(' ' + o.k) || o.size > 35)); return { list, clean: [...clean], ...C.stats };
}

// one joint, step by step: how far it turned, and what the robot was doing
export function trace(sc, { who, joint, from, to }) {
  settle(); C.setup(w, window.__placed); const events = sc.events.slice().sort((a, b) => a[0] - b[0]), out = [], old = new Map(); if (sc.js) (0, eval)(sc.js);
  while (T < to) { step(events); if (T < from) continue; for (const b of bots()) { if (b.type !== who || b.rig.id[joint] === undefined) continue; const q = old.get(b), r = b.rig, n = r.now[r.id[joint]].clone(), p = b.R.position; out.push(`${T.toFixed(3)}  ${(q ? 2 * Math.acos(Math.min(1, Math.abs(n.dot(q)))) * deg : 0).toFixed(0).padStart(4)} deg  ${doing(b)}  key ${r.key}  fade ${r.blendT.toFixed(2)}  at ${(b.s.at ?? 0).toFixed(3)} left ${(b.s.left ?? 0).toFixed(2)}  rest ${b.restK.toFixed(2)}  speed ${(b.s.speed || 0).toFixed(1)} tight ${(b.s.tight || 0).toFixed(2)}  [${p.x.toFixed(2)}, ${p.z.toFixed(2)}]`); old.set(b, n); } }
  return out.join('\n');
}

// a strip of pictures: rows are views, columns are moments
export function strip(sc, { who, from, to, n = 8, w: W = 420, h: H = 420 }) {
  settle(); C.setup(w, window.__placed); w.setCam('free'); const events = sc.events.slice().sort((a, b) => a[0] - b[0]); if (sc.js) (0, eval)(sc.js); const cv = document.createElement('canvas'), g = cv.getContext('2d'), cam = w.camera, views = [], when = Array.from({ length: n }, (_, i) => from + (to - from) * i / Math.max(1, n - 1)); cv.width = W * n; cv.height = (H + 22) * 2; g.font = '15px sans-serif';
  w.renderer.setPixelRatio(1); w.renderer.setSize(W, H, false); w.view3d.setSize?.(W, H); cam.aspect = W / H; cam.fov = 40; cam.updateProjectionMatrix();
  for (let i = 0; i < n; i++) {
    while (T < when[i]) step(events); const b = bots().find(b => b.type === who); if (!b) continue; const R = b.R, lying = b.restFrom?.kind === 'lie' || b.rest?.kind === 'lie', c = lying ? new THREE.Vector3(0, .7, 0) : new THREE.Vector3(0, 1, .2), at = v => { R.updateMatrixWorld(true); return v.clone().applyMatrix4(R.matrixWorld); }, t = at(c), dist = lying ? 2.9 : 2.7;
    if (!views.length || views.far.distanceTo(t) > .8) { const items = C.around(R.position, C.moving(w), 3).filter(x => x.r < 2.5), open = a => { const o = new THREE.Vector3(Math.sin(a) * dist, lying ? 1.3 : .75, Math.cos(a) * dist).add(t); let hit = 0; for (let k = .2; k < 1; k += .03) { const q = t.clone().lerp(o, k); for (const x of items) if (x.L.box.containsPoint(q.clone().applyMatrix4(x.I))) hit++; } return [hit, o]; }, yaw = R.rotation.y; // the two clearest directions, front ones first
      const all = [.7, -.7, 1.4, -1.4, 0, 2.3, -2.3, 3.1].map(a => ({ a, o: open(yaw + a) })).sort((x, y) => x.o[0] - y.o[0]); views.length = 0; views.push(all[0], all.slice(1).find(x => Math.abs(x.a - all[0].a) > .9) || all[1]); views.off = views.map(x => x.o[1].clone().sub(t)); views.far = t.clone(); }
    views.off.forEach((o, k) => { cam.position.copy(t).add(o); cam.lookAt(t); cam.updateMatrixWorld(); w.renderer.shadowMap.needsUpdate = true; w.scene.updateMatrixWorld(); render(1 / FPS); render(1 / FPS); g.drawImage(w.renderer.domElement, i * W, k * (H + 22) + 22, W, H); g.fillStyle = '#111'; g.fillRect(i * W, k * (H + 22), W, 22); g.fillStyle = '#fff'; g.fillText(`${T.toFixed(2)} s  ${doing(b)}${b.restK ? ' ' + b.restK.toFixed(2) : ''}`, i * W + 6, k * (H + 22) + 16); });
  } return cv.toDataURL('image/jpeg', .88);
}
