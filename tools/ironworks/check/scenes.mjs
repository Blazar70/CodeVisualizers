// What the robots are put through. Times are in seconds; an event is what the server would send, or a line of page script.
const tool = (cat, x) => ({ k: 'tool', cat, label: cat, ...x });
export const WHO = ['claude', 'drone', 'repair', 'runner', 'tech'], ACTS = ['type', 'hammer', 'scan', 'press', 'post', 'mug', 'stretch', 'five', 'cheer', 'think', 'walk'];
const HOLD = 3.4; // seconds each action is played for
export const stage = (who, act) => ({ events: [[.05, `rehearse('${act}', '${who}')`]], end: HOLD });
const random = seed => { // a busy session made up from a number: the same number gives the same session
  let s = seed * 7919 % 2147483647; const R = () => (s = s * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)], uni = (a, b) => a + (b - a) * R(), E = [], crew = []; let t = 1;
  while (t < 70) { E.push([t, { k: 'prompt', text: 'job' }]); t += uni(.5, 2.5); if (R() < .3) E.push([t, { k: 'bg', id: 'j' + E.length, label: 'npm run build' }]);
    for (let n = 2 + Math.floor(R() * 11); n--;) { let cat = pick(['shell', 'search', 'web', 'other', 'read', 'edit', 'agent']); const x = {}; if (cat === 'agent' && crew.length < 4) { x.spawn = true; crew.push('abcd'[crew.length]); } else { if (cat === 'agent') cat = 'shell'; if (crew.length && R() < .5) x.ag = pick(crew); } if (/read|edit/.test(cat)) x.file = `web/${pick([...'abcdefgh'])}.ts`; if (cat === 'shell') x.cmd = pick(['npm test', 'git commit -m x', 'git push', 'ls']); if (cat === 'other' && R() < .5) x.skill = 's' + E.length; E.push([t, tool(cat, x)]); t += pick([.2, .5, 1.5, 4]) * uni(.6, 1.4); }
    E.push([t, { k: 'end' }]); t += pick([1, 4, 12, 18]); }
  return { events: E, end: Math.round(t + 10) };
};
export const SCENES = {
  nap: { about: 'lies down on the sofa, sleeps, gets up', js: '__iw.claude.R.position.set(-8, 0, 20.2)', events: [[.01, '__iw.claude.rest = null'], [16, { k: 'prompt', text: 'hi' }], [16, tool('edit', { file: 'web/app/page.tsx' })]], end: 30 },
  work: { about: 'one of every kind of job, then rest', events: [[.1, { k: 'prompt', text: 'make the login page bilingual' }], [9, tool('shell', { cmd: 'npm test' })], [13, tool('search')], [17, tool('web')], [21, tool('other')], [25, tool('agent', { spawn: true })], [30, tool('shell', { cmd: 'git commit -m x' })], [36, tool('other', { skill: 'fishing' })], [41, { k: 'ask', text: 'ok?' }], [46, tool('shell', { cmd: 'git push' })], [53, { k: 'end' }]], end: 90 },
  mug: { about: 'coffee while a background job runs', events: [[1, { k: 'prompt', text: 'x' }], [3, { k: 'end' }], [22, { k: 'prompt', text: 'next' }], [23, { k: 'bg', id: 'j1', label: 'npm run build' }], [25, { k: 'end' }]], end: 50 },
  book: { about: 'takes skills off the shelf', events: Array.from({ length: 9 }, (_, i) => [.1 + i * 4, tool('other', { skill: 's' + i })]), end: 42 },
};
// every action by every robot, five at a time on the rehearsal floor
for (let g = 0; g < 4; g++) { const E = []; let t = .05; for (let r = g; r < ACTS.length; r += 4) { WHO.forEach((who, i) => E.push([t, `rehearse('${ACTS[(r + i * 2) % ACTS.length]}', '${who}')`])); t += HOLD; } SCENES['stage' + (g + 1)] = { about: 'every action by every robot, part ' + (g + 1), events: E, end: +t.toFixed(2) }; }
for (const s of [1, 2, 3, 4]) SCENES['busy' + s] = { about: 'a made-up busy session with colleagues', ...random(s) };
