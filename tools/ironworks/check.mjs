// Checks the robots: does anything sink into anything, hang in the air, or jump about?   node check.mjs --help
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { SCENES, stage, WHO, ACTS } from './check/scenes.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out'), args = process.argv.slice(2), opt = n => { const i = args.indexOf('--' + n); if (i < 0) return undefined; const v = args[i + 1]; const has = v !== undefined && !v.startsWith('--'); args.splice(i, has ? 2 : 1); return has ? v : true; };
if (opt('help')) { console.log(`node check.mjs                    every scene
node check.mjs nap busy1          only these: ${Object.keys(SCENES).join(', ')}
node check.mjs --fresh            look at every moment again, also those found fine before
node check.mjs --known            also list the problems already known (check/known.json)
node check.mjs --accept           take everything found now as known
node check.mjs --jobs 4           how many scenes at once
node check.mjs --pages folder     test another copy of public/
node check.mjs strip nap 3 9      pictures of Claude from second 3 to 9 of a scene, to out/strip.jpg
node check.mjs strip type repair  pictures of one action by one robot   (actions: ${ACTS.join(', ')}; robots: ${WHO.join(', ')})
node check.mjs trace busy1 tech handR 44 45      how far one joint turned, step by step
                                  also, for strip: --who tech  --n 10  --out file.jpg`); process.exit(); }
const find = () => { const q = createRequire(import.meta.url), g = () => execSync('npm root -g').toString().trim(); for (const f of [() => q('playwright'), () => q(g() + '/playwright'), () => q(g() + '/@playwright/cli/node_modules/playwright')]) try { return f(); } catch {} console.error('Needs Playwright and Chrome:  npm i -g playwright'); process.exit(2); };
const PUB = path.resolve(opt('pages') || path.join(HERE, '../../public')), { chromium } = find(); fs.mkdirSync(path.join(OUT, 'cdn'), { recursive: true });

// the page as it is in public/, with a way in for the driver added on the way out
const HOOK = 'window.__iw = { view3d, nav, scene, camera, renderer, claude, workers, COUCH, CHAIRS, OF, THREE, setCam };', TYPE = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary' };
const page = n => { let s = fs.readFileSync(path.join(PUB, n), 'utf8'); if (n === 'index.html') { const i = s.lastIndexOf('window.__feed = ingest;'); if (i < 0) throw Error('index.html: no place for the test hook'); s = s.slice(0, i) + HOOK + '\n' + s.slice(i); } if (n === 'office.js') { const a = 'add(name, m, over) {'; if (!s.includes(a)) throw Error('office.js: no place for the test hook'); s = s.replace(a, a + ' (window.__placed ||= []).push([name, m.clone()]);'); } return s; };
const server = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = u === '/' ? 'index.html' : u.slice(1), at = f.startsWith('check/') ? path.join(HERE, f) : path.join(PUB, f), dir = f.startsWith('check/') ? path.join(HERE, 'check') : PUB; if (!at.startsWith(dir + path.sep) || !fs.existsSync(at) || !TYPE[path.extname(at)]) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(at)] }); r.end(/^(index\.html|office\.js)$/.test(f) ? page(f) : fs.readFileSync(at)); });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const URL0 = `http://127.0.0.1:${server.address().port}/`, T0 = Date.now(), sec = t => ((Date.now() - t) / 1000).toFixed(0) + ' s';
const cdn = async route => { const u = route.request().url(), f = path.join(OUT, 'cdn', crypto.createHash('sha1').update(u).digest('hex') + '.js'); if (!fs.existsSync(f)) { const a = await fetch(u); if (!a.ok) return route.abort(); const tmp = f + '.' + crypto.randomUUID(); fs.writeFileSync(tmp, Buffer.from(await a.arrayBuffer())); fs.renameSync(tmp, f); } return route.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }); }; // three.js, kept after the first time
async function open(browser, draw) {
  const c = await browser.newContext({ viewport: { width: 900, height: 600 } }), p = await c.newPage(), bad = []; p.on('pageerror', e => bad.push(e.stack.slice(0, 400))); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); await p.route(/^https:\/\/unpkg\.com\//, cdn); if (draw) await p.addInitScript('window.__DRAW = 1'); await p.addInitScript({ path: path.join(HERE, 'check/boot.js') });
  await p.goto(URL0 + '?replay', { waitUntil: 'commit' }); try { await p.waitForFunction('window.rehearse && window.__iw', null, { timeout: 60000, polling: 100 }); } catch { throw Error('the page did not start. ' + (bad[0] || '')); } return { p, c, bad };
}
let code = 0;
if (args[0] === 'trace') {
  const [, a, who, joint, from, to] = args, sc = SCENES[a]; if (!sc || !(+to > +from)) { console.error('trace what? See --help'); process.exit(2); } const br = await chromium.launch({ channel: 'chrome' }), { p } = await open(br);
  console.log(await p.evaluate(async ([sc, o]) => (await import('/check/driver.js')).trace(sc, o), [sc, { who, joint, from: +from, to: +to }])); await br.close();
} else
if (args[0] === 'strip') {
  const n = +(opt('n') || 8), file = path.resolve(opt('out') || path.join(OUT, 'strip.jpg')); let who = opt('who') || 'claude', [, a, b, c] = args, sc = SCENES[a], from = +b, to = +c; if (!sc && ACTS.includes(a)) { who = b || who; sc = stage(who, a); from = .1; to = 3.2; } if (!sc || !(to > from)) { console.error('strip what? See --help'); process.exit(2); }
  const br = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] }), { p } = await open(br, true); const url = await p.evaluate(async ([sc, o]) => (await import('/check/driver.js')).strip(sc, o), [sc, { who, from, to, n }]); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log(file, sec(T0)); await br.close();
} else {
  const fresh = opt('fresh'), dump = opt('dump'), accept = opt('accept'), showKnown = opt('known'), times = opt('times'), jobs = +(opt('jobs') || Math.max(2, Math.min(6, Math.floor(os.cpus().length / 2)))), list = args.length ? args : Object.keys(SCENES), wrong = list.filter(n => !SCENES[n]); if (wrong.length) { console.error('no scene called ' + wrong.join(', ')); process.exit(2); }
  const cache = n => path.join(OUT, 'clean', n + '.bin'), ver = crypto.createHash('sha1').update(fs.readFileSync(path.join(HERE, 'check/contact.js'))).digest('hex').slice(0, 8); fs.mkdirSync(path.join(OUT, 'clean'), { recursive: true }); // moments already found free of contact; a moment is everything within reach: the robot's pose, the furniture, the other robots
  const load = n => { if (fresh || !fs.existsSync(cache(n))) return []; const b = fs.readFileSync(cache(n)); return b.subarray(0, 8).toString() === ver ? Array.from(new Float64Array(b.buffer.slice(b.byteOffset + 8, b.byteOffset + b.length))) : []; }, save = (n, a) => fs.writeFileSync(cache(n), Buffer.concat([Buffer.from(ver), Buffer.from(new Float64Array(a).buffer)]));
  const br = await chromium.launch({ channel: 'chrome' }), todo = list.slice().sort((a, b) => SCENES[b].end - SCENES[a].end), all = {};
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async () => { while (todo.length) { const n = todo.shift(), t = Date.now(); try { const { p, c, bad } = await open(br), t1 = Date.now(), r = await p.evaluate(async ([sc, k]) => (await import('/check/driver.js')).play(sc, k), [SCENES[n], load(n)]); all[n] = r; save(n, r.clean); if (bad.length) r.error = bad[0]; await c.close(); r.time = `${sec(t)}, loading ${((t1 - t) / 1000).toFixed(0)}`; } catch (e) { all[n] = { list: [], error: e.message.slice(0, 500) }; } } }));
  await br.close(); let frames = 0, skipped = 0; const by = new Map(); if (dump) fs.writeFileSync(dump, JSON.stringify(all, (k, v) => k === 'clean' ? undefined : v));
  for (const n of list) { const r = all[n]; frames += r.frames || 0; skipped += r.skipped || 0; if (r.error || !r.frames) { code = 1; console.log(`${n} FAILED: ${r.error || 'no robots seen'}`); } else if (times) console.log(n, r.time);
    for (const o of r.list) { const [who, doing, a, b] = o.k.split(' | '), key = [who, doing.replace(/@.*/, ''), b ? 'touches ' + b.replace(/(self\.\w+?|[\w]+\.\w+?)[LR]$/, '$1') : a.replace(/^\S+[LR] |^(head|neck|chest|waist|pelvis) /, '')].join(' | '), part = b ? a : a.split(' ')[0], g = by.get(key) || { key, size: 0, unit: o.unit, parts: new Set(), n: 0 }; by.set(key, g); if (b || /[LR]$|^(head|neck|chest|waist|pelvis)$/.test(part)) g.parts.add(part); g.n += o.n; if (o.size > g.size) Object.assign(g, { size: o.size, o, scene: n }); } }
  // known.json: what was already wrong and has been accepted for now. Only something new, or clearly worse, counts as a failure
  const KF = path.join(HERE, 'check/known.json'), known = fs.existsSync(KF) ? JSON.parse(fs.readFileSync(KF, 'utf8')) : {}, isNew = g => !(g.key in known) || g.size > known[g.key] * 1.25 + 2, G = [...by.values()].sort((a, b) => b.size - a.size), fail = accept ? [] : G.filter(isNew), old = G.filter(g => !fail.includes(g));
  const show = g => console.log(`  ${g.size.toFixed(g.unit === 's' ? 1 : 0).padStart(4)} ${g.unit.padEnd(3)} ${g.key}${g.parts.size ? ' (' + [...g.parts].slice(0, 6).join(' ') + ')' : ''}  x${g.n}, worst in ${g.scene} at ${g.o.t.toFixed(2)} s${g.o.K ? ', rest ' + g.o.K.toFixed(2) : ''}${g.o.at ? ' [' + g.o.at + ']' : ''}`);
  if (accept) { if (list.length < Object.keys(SCENES).length) { console.error('--accept needs every scene: leave the names out'); process.exit(2); } if (!code) fs.writeFileSync(KF, JSON.stringify(Object.fromEntries(G.map(g => [g.key, +g.size.toFixed(1)]).sort()), null, 1) + '\n'); }
  if (fail.length) { console.log('NEW:'); fail.forEach(show); code = 1; } if (old.length && (accept || showKnown)) { console.log('known:'); old.forEach(show); }
  console.log(`${code ? fail.length + ' new' : 'nothing new'}, ${old.length} known · ${frames} robot poses in ${list.length} scene${list.length > 1 ? 's' : ''}, ${skipped} of them unchanged since found free of contact · ${sec(T0)}`);
}
server.close(); process.exit(code);
