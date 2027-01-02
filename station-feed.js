// Local Station SSE feed. The older single-session parser owns none of this state.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomBytes, createHmac } = require('node:crypto');
const run = require('node:util').promisify(require('node:child_process').execFile);
const { localPath, uuid } = require('./launcher');
const ChatContext = require('./chat-context');

const QUIET = 15 * 60_000, MAX = 24, HISTORY = 1500, WINDOW = 2 * 1024 * 1024;
const str = x => typeof x === 'string' ? x : '';
const array = x => Array.isArray(x) ? x : [];
const envFile = x => /(?:^|[\\/\s"'=])\.env\b/i.test(x);
const mask = x => str(x)
  .replace(/\b(?:sk-[\w-]+|ghp_[\w-]+|AKIA[A-Z0-9]+)/gi, '[masked]')
  .replace(/\b(Bearer\s+)[^\s"',;]+/gi, '$1[masked]')
  .replace(/\b(password["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[masked]')
  .replace(/\b(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s]+@/gi, '$1[masked]@');
// A finished turn waits for the user only when its last message ends with a question.
const asks = x => /[?\u061f][\s"'*_\x60)\]\u201d\u2019]*$/.test(str(x));
const safe = x => envFile(str(x)) ? '[.env hidden]' : mask(x);
// /clear starts a new chat file before anyone writes in it. That is not an agent yet.
function justCleared(file) {
  try {
    if (fs.statSync(file).size > 65536) return false;
    const text = fs.readFileSync(file, 'utf8');
    return text.includes('<command-name>/clear</command-name>') && !/"type":"assistant"|"kind":"human"/.test(text);
  } catch { return false; }
}
// The new file also names the chats that /clear ended. Returns their IDs and when.
function endedBy(file) {
  try {
    const fd = fs.openSync(file, 'r'), head = Buffer.alloc(65536);
    try { fs.readSync(fd, head, 0, head.length, 0); } finally { fs.closeSync(fd); }
    const text = head.toString('utf8');
    const row = JSON.parse(text.split('\n').find(l => l.startsWith('{"type":"derived-from"')));
    const t = Date.parse(text.match(/"timestamp":"([^"]+)"/)[1]);
    return { t, ids: array(row.sessions).filter(x => x?.via === 'clear').map(x => x.id) };
  } catch {}
}
const within = (dir, file) => {
  const way = path.relative(dir, file);
  return !!way && way !== '..' && !way.startsWith('..' + path.sep) && !path.isAbsolute(way);
};
const project = cwd => path.basename(cwd.replace(/\\/g, '/'));
const frame = ev => 'data: ' + JSON.stringify(ev) + '\n\n';

function directory(cwd) {
  if (!localPath(cwd)) return;
  try {
    const real = fs.realpathSync.native(cwd);
    if (localPath(real) && fs.statSync(real).isDirectory()) return real;
  } catch {}
}

async function gitStatus(cwd, signal) {
  // A parent Git process can redirect repository discovery or just the config query.
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^GIT_/i.test(key)) delete env[key];
  Object.assign(env, { GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '' });
  const args = ['--no-optional-locks', '--no-pager', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
    '-c', 'status.submoduleSummary=false', '-c', 'diff.external=', '-C', cwd];
  const git = async (...command) => (await run('git', [...args, ...command], {
    env, signal, windowsHide: true, timeout: 5000, maxBuffer: 2 * 1024 * 1024
  })).stdout;
  // Status can clean tracked files through arbitrary named drivers. Include inherited
  // settings, inspect names only and never pass an ambiguous key back to Git.
  const keys = await git('config', '--includes', '--null', '--name-only', '--list');
  for (const key of new Set(keys.split('\0'))) {
    if (!/^(?:filter\..*\.(?:clean|process|smudge|required)|diff\..*\.(?:command|textconv))$/is.test(key)) continue;
    if (!/^[\w.-]+$/.test(key)) throw Error('Unsupported Git driver');
    args.push('-c', key + (key.endsWith('.required') ? '=false' : '='));
  }
  const output = await git('status', '--porcelain=v2', '--branch', '--ignore-submodules=all', '--untracked-files=all', '--ahead-behind');
  let branch = 'detached', files = 0, ahead = null;
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('# branch.head ')) {
      const name = line.slice(14);
      if (name && name !== '(detached)') branch = safe(name).slice(0, 80);
    } else if (line.startsWith('# branch.ab ')) ahead = parseInt(line.slice(12), 10);
    else if (/^[12u?] /.test(line)) files++;
  }
  return { branch, files, ahead };
}

function files(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
}
function discover(root, depth, tool, result) {
  for (const entry of files(root)) {
    const file = path.join(root, entry.name);
    if (depth && entry.isDirectory()) {
      discover(file, depth - 1, tool, result);
    } else if (!depth && entry.isFile() && entry.name.endsWith('.jsonl')) {
      try {
        const { size, mtimeMs } = fs.statSync(file);
        const base = entry.name.slice(0, -6);
        const id = tool === 'codex' ? base.match(/[\da-f-]{36}$/i)?.[0] || base : base;
        result.push({ file, tool, id, size, mtime: mtimeMs });
      } catch {} // the directory can change mid-scan
    }
  }
}

// Keep incomplete UTF-8 as bytes. Never parse the first fragment of a window.
function readTail(f, cursor, visit) {
  if (f.size < cursor.offset) Object.assign(cursor, { offset: undefined, rem: null });
  if (cursor.offset === f.size) return;
  let fd;
  try {
    fd = fs.openSync(f.file, 'r');
    if (cursor.offset == null) {
      cursor.offset = Math.max(0, f.size - WINDOW);
      cursor.skip = cursor.offset > 0;
      cursor.prefix = cursor.offset;
      // Even when the tail starts mid-run, the first record identifies exec and subagents.
      if (cursor.skip && f.tool === 'codex') {
        const head = Buffer.allocUnsafe(WINDOW);
        const n = fs.readSync(fd, head, 0, head.length, 0);
        const end = head.subarray(0, n).indexOf(10);
        if (end > 0) {
          try {
            const meta = JSON.parse(head.toString('utf8', 0, end));
            if (meta.type === 'session_meta') visit(meta);
          } catch {} // still read the tail
        }
      }
    }
    while (cursor.offset < f.size) {
      const buf = Buffer.allocUnsafe(Math.min(WINDOW, f.size - cursor.offset));
      const n = fs.readSync(fd, buf, 0, buf.length, cursor.offset);
      if (!n) { cursor.failed = true; break; }
      cursor.offset += n;
      const chunk = buf.subarray(0, n);
      const data = cursor.rem?.length ? Buffer.concat([cursor.rem, chunk]) : chunk;
      let start = 0, end;
      while ((end = data.indexOf(10, start)) >= 0) {
        // The scan owns the entire first, possibly split record.
        if (cursor.skip && cursor.prefix) cursor.prefix = cursor.offset - data.length + end + 1;
        if (!cursor.skip && end > start) {
          try {
            const line = data.toString('utf8', start, end);
            if (!line.slice(0, 40).includes('"type":"api-request')) visit(JSON.parse(line));
          } catch {} // malformed or unsupported record
        }
        cursor.skip = false;
        start = end + 1;
      }
      if (data.length - start > WINDOW) cursor.skip = true;
      cursor.rem = cursor.skip ? null : Buffer.from(data.subarray(start));
    }
  } catch { cursor.failed = true; } finally { if (fd != null) fs.closeSync(fd); }
}

// Freeze the range before starting. Appends belong exclusively to readTail.
async function readPrefix(file, end, visit) {
  const stream = fs.createReadStream(file, { end: end - 1, highWaterMark: 64 * 1024, encoding: 'utf8' });
  let rem = '', skipping = false;
  for await (const chunk of stream) {
    const lines = chunk.split('\n');
    if (skipping && lines.length === 1) continue;
    lines[0] = skipping ? '' : rem + lines[0];
    rem = lines.pop();
    // Discard oversized non-usage lines (images, tool output) as they pass.
    // shortcut: usage records above 4 MiB leave totals partial. Use a streaming
    // JSON parser if individual assistant records routinely grow that large.
    skipping = rem.length > WINDOW && !/"(?:assistant|cost-state|event_msg|system)"/.test(rem.slice(0, 4096));
    if (skipping) rem = '';
    if (rem.length > 2 * WINDOW) throw new Error('Oversized usage record');
    for (const line of lines) {
      if (!line.trimStart().startsWith('{') || line.slice(0, 40).includes('"type":"api-request')) continue;
      let record;
      try { record = JSON.parse(line); } catch { continue; }
      visit(record);
    }
  }
  if (stream.bytesRead !== end) throw new Error('Short transcript read');
}

function editLines(change) {
  let added = 0, removed = 0;
  const lines = [];
  function push(c, x) {
    if (c === '+') added++;
    if (c === '-') removed++;
    if (lines.length < 60) lines.push({ c, x: mask(x).slice(0, 200) });
  }
  function block(c, raw) {
    if (str(raw)) for (const x of raw.replace(/\r?\n$/, '').split(/\r?\n/)) push(c, x);
  }
  if (str(change.unified_diff)) {
    let hunk = false;
    for (const line of change.unified_diff.split(/\r?\n/)) {
      if (line.startsWith('@@')) hunk = true;
      else if (!hunk && /^(---|\+\+\+) /.test(line)) continue;
      else if (/^[+ -]/.test(line)) push(line[0], line.slice(1));
    }
  } else {
    for (const part of array(change.edits).length ? change.edits : [change]) {
      block('-', part?.old_string);
      block('+', part?.new_string);
      block(part?.type === 'delete' ? '-' : '+', part?.content);
    }
  }
  return { added, removed, lines };
}

// Desktop Codex can wrap several commands in one JS call. Extract only
// literal tool arguments. Never run the wrapper or display its source.
function commandsOf(name, args, input) {
  const raw = args?.cmd ?? args?.command;
  if (raw) return [str(array(raw).at(-1)) || str(raw)];
  if (name !== 'exec') return [input];
  const commands = [];
  const literal = /\btools\.exec_command\s*\(\s*\{[^{}]*?\b(?:cmd|command)["']?\s*:\s*(["'\x60])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const m of input.matchAll(literal)) commands.push(m[2].replace(/\\(["'\\])/g, '$1'));
  return commands.length ? commands : [''];
}

module.exports = function stationFeed({ describe, clip, jobsDone, jobStopped, usdOf, rel }) {
  const salt = randomBytes(32);
  const sessions = new Map(), cursors = new Map(), clients = new Set(), limits = new Map();
  const projects = new Map();
  let checking;
  const files = new Map(); // opaque id -> followed editors and their paths. Stays in this process.
  const claudeRoot = path.join(os.homedir(), '.claude', 'projects');
  const codexRoot = path.join(os.homedir(), '.codex', 'sessions');
  const clears = new Map(), ended = new Map();
  const short = (x, n = 120) => clip(safe(x), n);
  let history = [], timer, scans = Promise.resolve();
  // Index by observation time. Transcript timestamps can predate the first viewer.
  let started;
  const rewind = [];
  const base = new Map(), baseLimits = new Map(), baseOpen = new Map();
  function forget(id, ag) {
    for (const [key, e] of baseOpen) {
      if (e.s === id && (ag == null || e.ag === ag && e.k !== 'bg')) baseOpen.delete(key);
    }
  }
  function fold(e) {
    const { k, s, ag, id } = e;
    if (k === 'limits') { baseLimits.set(e.who, e); return; }
    if (k === 'gone') { base.delete(s); forget(s); return; }
    if (!base.has(s)) {
      if (k !== 'session' && k !== 'ask') return;
      // shortcut: keep the newest untracked requests if they outnumber sessions.
      // Track a separate request queue if the hook starts reporting many unknown chats.
      if (base.size >= 2 * MAX) {
        const oldest = [...base].find(([, state]) => !state.session)?.[0] ?? base.keys().next().value;
        base.delete(oldest);
        forget(oldest);
      }
      base.set(s, {});
    }
    const state = base.get(s);
    if (k === 'usage') state.usage = { ...e, out: (state.usage?.out || 0) + e.out };
    if (k === 'session' || k === 'cost' || k === 'context') state[k] = e;
    if (ag == null) {
      if (k === 'end' || k === 'ask') state.attention = e;
      if (['prompt', 'think', 'tool'].includes(k) || k === 'say' && state.attention?.k === 'end') delete state.attention;
    }
    if (k === 'agentdone') { forget(s, ag); return; }
    const kind = k === 'result' ? 'tool' : k === 'bgdone' ? 'bg' : k;
    if (kind !== 'tool' && kind !== 'bg' && kind !== 'agent') return;
    const key = JSON.stringify([s, kind, kind === 'bg' ? null : ag ?? null, id]);
    baseOpen.delete(key);
    if (k !== kind) return;
    baseOpen.set(key, e);
    // shortcut: cap pinned starts at the reconnect history limit. Raise the cap
    // if more concurrent operations are expected.
    if (baseOpen.size > HISTORY) baseOpen.delete(baseOpen.keys().next().value);
  }
  function trim(now) {
    let drop = Math.max(0, rewind.length - 20000);
    if (drop) started = rewind[drop].at;
    while (rewind[drop]?.at < now - 3600000) drop++;
    if (drop) for (const e of rewind.splice(0, drop)) fold(e);
  }

  function broadcast(e) {
    if (!clients.size) return;
    const data = frame(e);
    for (const res of clients) res.write(data);
  }
  function publish(e) {
    if (started != null) {
      const at = Date.now();
      rewind.push({ ...e, at });
      trim(at);
    }
    broadcast(e);
    if (!['gone', 'session', 'limits', 'cost', 'usage', 'context', 'ask'].includes(e.k)) {
      history.push(e);
      if (history.length > HISTORY) history.shift();
    }
  }
  // Git is a current snapshot only. Never append it to activity or rewind.
  const gitEvents = () => [...projects.values()].map(p => p.event).filter(Boolean);
  async function checkGit() {
    if (!clients.size || checking) return;
    checking = new AbortController();
    const { signal } = checking;
    try {
      for (const [project, p] of projects) {
        if (signal.aborted) break;
        if (p.next > Date.now()) continue;
        p.next = Date.now() + 15000;
        const cwd = directory(p.cwd);
        if (!cwd && !p.event) continue;
        let status = { branch: null };
        try { if (cwd) status = await gitStatus(cwd, signal); }
        catch (e) { if (e.killed) continue; } // too slow this time: keep the last answer. Otherwise no Git, or no longer a repository
        if (signal.aborted || projects.get(project) !== p) continue;
        const prev = p.event;
        if (prev && prev.branch === status.branch && prev.files === status.files && prev.ahead === status.ahead) continue;
        p.event = { k: 'git', project, ...status };
        if (status.branch !== null) p.event.t = Date.now();
        broadcast(p.event);
      }
    } finally { checking = null; }
  }
  function setLimits(who, five, week, t) {
    const prev = limits.get(who);
    if ((!five && !week) || prev?.t > t) return;
    const e = { k: 'limits', who, five, week, t };
    limits.set(who, e);
    publish(e);
  }

  // Pin state independently of the activity log. A long-running operation can
  // predate the entire log, and must appear exactly once in the initial batch.
  function batch() {
    const heads = [], live = [...limits.values(), ...gitEvents()];
    for (const s of sessions.values()) {
      heads.push(s.info);
      live.push(...s.agents.values(), ...s.jobs.values(), ...s.tools.values());
      // A batch starts from zero. Send one delta for the full observed session.
      if (s.usage) live.push(s.usage);
      if (s.cost) live.push(s.cost);
      if (s.context) live.push(s.context);
      if (s.end) live.push(s.end);
    }
    const pinned = new Set(live);
    const room = Math.max(0, HISTORY - heads.length - live.length);
    const recent = room ? history.filter(e => !pinned.has(e)).slice(-room) : [];
    const current = ({ r, ...e }) => e;
    return [...heads.map(current), ...recent.map(e => ({ ...e, r: 1 })), ...live.map(current)].slice(0, HISTORY);
  }

  function session(id, tool, mtime) {
    const s = {
      id, mtime, cwd: '', tools: new Map(), agents: new Map(), jobs: new Map(),
      messages: new Map(), spent: 0, priced: 0, out: 0, runs: new Map(), pending: 0, chat: new ChatContext(),
      info: { k: 'session', s: id, tool, project: '', title: '', model: '', t: mtime }
    };
    sessions.set(id, s);
    publish(s.info);
    return s;
  }

  // The tail, background reader and live poll all advance the same high-water
  // marks. A repeated message contributes only the increase, in any order.
  function account(s, o, ag, prefix) {
    if (s.info.tool === 'codex') {
      if (o.type !== 'event_msg' || o.payload?.type !== 'token_count') return;
      const total = o.payload.info?.total_token_usage?.output_tokens;
      if (!Number.isFinite(total) || total < 0) return;
      const run = runFor(s, ag);
      s.out += Math.max(0, total - (run.out || 0));
      run.out = Math.max(total, run.out || 0);
      return;
    }
    if (!ag && o.type === 'cost-state' && Number.isFinite(o.totalCostUSD)) {
      if (prefix) prefix.extra = Math.max(prefix.extra, o.totalCostUSD - prefix.priced);
      else {
        s.spent = Math.max(s.spent, o.totalCostUSD);
        s.checkpoint = true;
      }
    }
    const m = o.message;
    if (o.type !== 'assistant' || !str(m?.id) || !m.usage) return;
    const prev = s.messages.get(m.id) || { out: 0, usd: 0 };
    const out = m.usage.output_tokens, usd = usdOf(m.model, m.usage);
    if (prefix && Number.isFinite(usd) && usd > (prev.before || 0)) {
      prefix.priced += usd - (prev.before || 0);
      prev.before = usd;
    }
    if (Number.isFinite(out) && out > prev.out) {
      s.out += out - prev.out;
      prev.out = out;
    }
    if (Number.isFinite(usd) && usd > prev.usd) {
      const delta = usd - prev.usd;
      s.priced += delta;
      // A total in the tail already includes the older messages.
      s.spent = Math.max(s.priced, s.spent + (prefix && s.checkpoint ? 0 : delta));
      prev.usd = usd;
    }
    s.messages.set(m.id, prev);
  }
  function runFor(s, ag) {
    if (!s.runs.has(ag)) s.runs.set(ag, { calls: new Map() });
    return s.runs.get(ag);
  }
  function totals(s, t, replay) {
    const base = { s: s.id, t, ...(replay ? { r: 1 } : {}) };
    const out = s.out - (s.usage?.out || 0);
    if (out) {
      s.usage = { ...base, k: 'usage', out: s.out };
      publish({ ...s.usage, out });
    }
    if (s.spent > (s.cost?.usd || 0)) publish(s.cost = { ...base, k: 'cost', usd: s.spent });
  }
  function partial(s, value) {
    if (!!s.info.partial !== value) publish(s.info = { ...s.info, partial: value });
  }
  function contexts() {
    for (const s of sessions.values()) {
      if (s.exec) continue;
      const event = s.chat.event(s.id);
      if (event && event !== s.context) publish(s.context = event);
    }
  }
  function scan(s, file, end, ag) {
    const known = s.info.tool === 'codex' && s.runs.get(ag)?.out != null;
    if (known && (ag || s.exec || s.chat.used)) return;
    if (!known) { s.pending++; partial(s, true); }
    scans = scans.then(async () => {
      if (sessions.get(s.id) !== s) return;
      const prefix = { priced: 0, extra: 0 };
      const older = new ChatContext();
      try {
        await readPrefix(file, end, o => {
          account(s, o, ag, prefix);
          if (!ag && !s.exec) older.read(o, typeof o.timestamp === 'number' ? o.timestamp : Date.parse(o.timestamp) || 0);
        });
        if (!s.checkpoint) s.spent += prefix.extra;
        s.chat.prepend(older);
      } catch { if (!known) s.failed = true; }
      if (sessions.get(s.id) !== s) return;
      totals(s, Date.now(), true);
      if (!known && !--s.pending && !s.failed) partial(s, false);
      contexts();
    });
  }

  function handle(s, o, ag, t, replay) {
    if (!ag && !s.exec) s.chat.read(o, t);
    const send = (k, fields) => {
      const e = { k, s: s.id, t, ...fields };
      if (replay) e.r = 1;
      if (k === 'end') s.end = e;
      if (!ag && ['prompt', 'think', 'say', 'tool'].includes(k)) s.end = null;
      if (!ag && (k === 'prompt' || k === 'tool')) s.asks = false;
      if (k === 'bg') e.ag = ag;
      if (k === 'bg') s.jobs.set(e.id, e);
      if (k === 'agent') s.agents.set(e.ag, e);
      publish(e);
      return e;
    };
    function info(cwd, title, model) {
      const prev = s.info;
      let projectId = prev.projectId;
      if (str(cwd) && s.cwd !== cwd) {
        s.cwd = cwd;
        const normalized = path.normalize(cwd).replace(/[\\/]+$/, '');
        const key = path === path.win32 ? normalized.toLowerCase() : normalized;
        projectId = createHmac('sha256', salt).update('project\0').update(key).digest('hex');
      }
      const chat = localPath(s.cwd) ? uuid(s.id) && !s.exec ? 'chat' : 'project' : undefined;
      const next = { project: mask(project(s.cwd)), projectId, chat, title: short(title, 140) || prev.title, model: short(model, 80) || prev.model };
      if (Object.keys(next).some(k => next[k] !== prev[k])) s.info = send('session', { tool: prev.tool, partial: prev.partial, ...next });
    }
    function agent(id, label, model) {
      const old = s.agents.get(id);
      const next = { ag: id, label: label || old?.label || id, model: short(model, 80) || old?.model };
      if (!old || old.label !== next.label || old.model !== next.model) send('agent', next);
    }
    function finishAgent(id, status) {
      for (const e of s.tools.values()) {
        if (e.ag === id) result(e.id, status !== 'completed', id, status === 'completed');
      }
      if (s.agents.delete(id)) send('agentdone', { ag: id, status });
      if (s.jobs.get(id)?.agent) finishJob(id, status);
    }
    function finishJob(id, status) {
      const job = s.jobs.get(id);
      if (!s.jobs.delete(id)) return;
      send('bgdone', { id, status, cmd: job.cmd });
      if (s.agents.has(id)) finishAgent(id, status);
    }
    function fileName(x) {
      if (!str(x)) return null;
      return mask(/^(?:[a-z]:|[\\/])/i.test(x) ? rel(x, s.cwd) : x.replace(/\\/g, '/'));
    }
    function tool(id, name, cat, label, file = null, cmd = null) {
      // A completion can refine an earlier shell start to a read or search.
      // Keep the corrected version under the same ID in replay.
      const key = (ag || '') + ':' + id;
      const previous = s.tools.get(key);
      if (previous) {
        const index = history.indexOf(previous);
        if (index >= 0) history.splice(index, 1);
      }
      const e = send('tool', { ag, id, name: mask(name), cat, label: short(label, 90), file, cmd: safe(cmd) || null });
      s.tools.set(key, e);
      return e;
    }
    function result(id, err, owner = ag, pending = false) {
      const key = (owner || '') + ':' + id;
      const start = s.tools.get(key);
      s.tools.delete(key);
      send('result', { ag: owner, id, err: !!err, ...(pending ? { pending } : { cmd: start?.cmd }) });
      return start;
    }
    function code(id, raw, change) {
      if (!str(raw) || envFile(raw) || envFile(str(change.move_path))) return;
      const file = fileName(raw);
      if (!file) return;
      const edit = editLines(change);
      if (!edit.lines.length) return;
      const cwd = runFor(s, ag).cwd || s.cwd;
      // Never derive identity from the shortened display path.
      let fileId, open;
      if (path.isAbsolute(raw) || path.isAbsolute(cwd)) {
        const absolute = path.resolve(cwd, raw);
        const key = path === path.win32 ? absolute.toLowerCase() : absolute;
        fileId = createHmac('sha256', salt).update(key).digest('hex');
        // Never network shares: even looking one up contacts the other computer.
        if (path.isAbsolute(cwd) && !/^[\\/]{2}/.test(absolute) && within(cwd, absolute)) {
          open = true;
          const owners = files.get(fileId) || new Map();
          owners.set(s, { file: absolute, cwd });
          files.delete(fileId);
          files.set(fileId, owners);
          if (files.size > 2000) files.delete(files.keys().next().value);
        }
      }
      send('code', { ag, id, file, fileId, open, ...edit });
    }
    function finishTurn(status) {
      if (ag) return finishAgent(ag, status);
      for (const e of s.tools.values()) if (!e.ag) result(e.id, status !== 'completed', ag, status === 'completed');
      send('end', s.exec || status !== 'completed' || !s.asks ? { finished: true } : {});
    }

    if (s.info.tool === 'claude') {
      const m = o.message || {}, content = m.content;
      if (ag && str(o.cwd)) runFor(s, ag).cwd = o.cwd;
      if (!ag) info(o.cwd, o.aiTitle || o.customTitle, o.type === 'assistant' ? m.model : null);
      account(s, o, ag);
      totals(s, t, replay);
      if (ag && (o.type === 'assistant' || o.type === 'user')) agent(ag, null, m.model);
      if (o.type === 'assistant') {
        for (const b of array(content)) {
          if (b?.type === 'thinking') send('think', { ag });
          if (!ag && b?.type === 'text' && str(b.text).trim()) s.asks = asks(b.text);
          if (b?.type === 'text' && str(b.text).trim()) send('say', { ag, text: short(b.text).replace(/[*_\x60#>|]+/g, '') });
          if (b?.type !== 'tool_use' || !str(b.id) || !str(b.name)) continue;
          const input = b.input || {};
          // Redact before describe clips a credential in the middle.
          const d = describe(b.name, { ...input, command: safe(input.command), description: safe(input.description),
            url: safe(input.url), query: safe(input.query), pattern: safe(input.pattern) }, s.cwd);
          const file = mask(d.file) || null;
          if (d.cat === 'shell') tool(b.id, b.name, d.cat, input.description, file, input.command);
          else tool(b.id, b.name, d.cat, d.label, file, d.cmd);
          if (d.cat === 'edit') code(b.id, input.file_path || input.notebook_path, input);
        }
        if (m.stop_reason === 'end_turn') finishTurn('completed');
      }
      if (o.type === 'user') {
        for (const b of array(content)) {
          if (b?.type !== 'tool_result' || !str(b.tool_use_id)) continue;
          const text = str(b.content) || str(b.content?.[0]?.text);
          const job = /^Command running in background with ID: ([\w-]+)|^Async agent launched[\s\S]*?agentId: ([\w-]+)/.exec(text);
          const start = result(b.tool_use_id, b.is_error, ag, !!job);
          const label = start?.label || 'background job';
          const stopped = !b.is_error && jobStopped(text);
          if (stopped) finishJob(stopped, 'stopped');
          if (job) {
            if (job[2]) agent(job[2], label);
            send('bg', { id: job[1] || job[2], agent: !!job[2], label: start?.cmd ? start.label : label, cmd: start?.cmd });
          } else if (start?.cat === 'agent' && str(o.toolUseResult?.agentId)) {
            const id = o.toolUseResult.agentId;
            agent(id, label);
            finishAgent(id, b.is_error ? 'failed' : 'completed');
          }
        }
        if (!ag && o.origin?.kind === 'human') {
          const texts = typeof content === 'string' ? [content] : array(content).filter(b => b?.type === 'text').map(b => b.text);
          const text = texts.find(x => str(x).trim() && !x.trim().startsWith('<'));
          if (text) send('prompt', { text: short(text, 140) });
        }
      }
      const notice = o.type === 'queue-operation' && o.operation === 'enqueue' ? o.content :
        o.origin?.kind === 'task-notification' ? str(content) || content?.[0]?.text : null;
      for (const job of jobsDone(notice)) finishJob(job.id, job.status);
      return;
    }

    const b = o.payload;
    if (!b) return;
    const type = b.type;
    if (o.type === 'session_meta' || o.type === 'turn_context') {
      if (ag && str(b.cwd)) runFor(s, ag).cwd = b.cwd;
      if (!ag && o.type === 'session_meta') {
        s.exec = [b.originator, b.source].some(value => /^(?:codex[ _-])?exec$/i.test(str(value)));
      }
      if (!ag) info(b.cwd, null, b.model);
      else if (o.type === 'session_meta') {
        const sub = b.source?.subagent;
        agent(ag, short(str(sub) || sub?.thread_spawn?.agent_nickname, 50), b.model);
      } else if (b.model) agent(ag, null, b.model);
      return;
    }
    const calls = runFor(s, ag).calls;
    if (o.type === 'response_item') {
      const id = str(b.call_id) || str(b.id);
      if (!id) return;
      if (type === 'custom_tool_call' || type === 'function_call') {
        const name = str(b.name) || 'exec';
        let args = b.arguments;
        if (typeof args === 'string') {
          try { args = JSON.parse(args); } catch { args = {}; }
        }
        if (name === 'wait' && args?.cell_id != null) {
          for (const call of calls.values()) if (call.cell === String(args.cell_id)) call.parent = id;
          return;
        }
        if (ag) agent(ag);
        const input = str(b.input);
        const commands = commandsOf(name, args, input);
        for (const [index, cmd] of commands.entries()) {
          const key = index ? id + ':' + index : id;
          const cat = /apply_patch/.test(name) || (!cmd && /tools\.apply_patch\b/.test(input)) ? 'edit' :
            /agent/.test(name) ? 'agent' : /web/.test(name) ? 'web' : /exec|shell|command/.test(name) ? 'shell' : 'other';
          const e = tool(key, name, cat, cat === 'shell' && cmd ? args?.description : cat === 'edit' ? 'apply_patch' : name,
            null, cat === 'shell' ? cmd : null);
          // Dynamic JS can launch more commands after the first one finishes.
          // Keep this wrapper open until its own output arrives.
          const wrapper = name === 'exec' && !cmd && cat === 'shell';
          calls.set(key, { parent: id, e, process: args?.session_id, wrapper });
        }
      } else if (type === 'custom_tool_call_output' || type === 'function_call_output') {
        const output = str(b.output);
        const cell = /Script running with cell ID (\w+)/.exec(output)?.[1];
        const process = /(?:Process running with session ID |"session_id"\s*:\s*"?)(\d+)/i.exec(output)?.[1];
        for (const [key, call] of calls) {
          if (call.parent !== id) continue;
          if (cell) { call.cell = cell; continue; }
          const err = /(?:Process exited with code |"exit_code"\s*:\s*)-?[1-9]/.test(output);
          if (process && !s.jobs.has(process)) send('bg', { id: process, label: call.e.label, cmd: call.e.cmd, agent: false });
          if (!process && call.process != null) finishJob(String(call.process), err ? 'failed' : 'completed');
          result(key, err, ag, !!process);
          calls.delete(key);
        }
      }
      return;
    }
    if (o.type !== 'event_msg') return;
    if (type === 'task_started') {
      if (ag) agent(ag);
      send('think', { ag });
    }
    if (type === 'task_complete' || type === 'turn_aborted') {
      calls.clear();
      finishTurn(type === 'task_complete' ? 'completed' : 'aborted');
    }
    if (type === 'token_count') {
      account(s, o, ag);
      totals(s, t, replay);
      const window = w => Number.isFinite(w?.used_percent) ? {
        used: w.used_percent, resets: Number.isFinite(w.resets_at) ? w.resets_at : str(w.resets_at) || null
      } : null;
      const rate = b.rate_limits;
      if (rate) setLimits('codex', window(rate.primary), window(rate.secondary), t);
    }
    const item = b.item;
    if (type !== 'item_completed' || !item) return;
    if (ag) agent(ag);
    if (item.type === 'UserMessage' || item.type === 'AgentMessage') {
      const text = str(item.content) || array(item.content).map(x => str(x?.text)).filter(Boolean).join(' ');
      if (!text) return;
      if (item.type === 'AgentMessage' && !ag) s.asks = asks(text);
      if (item.type === 'AgentMessage') send('say', { ag, text: short(text) });
      else if (!ag) {
        const prompt = short(text, 140);
        if (!s.info.title) info(null, prompt);
        send('prompt', { text: prompt });
      }
    }
    if (item.type === 'Reasoning') send('think', { ag });
    const edit = item.type === 'FileChange';
    if (!edit && item.type !== 'CommandExecution') return;
    if (!ag && item.cwd) info(item.cwd);
    if (ag && str(item.cwd)) runFor(s, ag).cwd = item.cwd;
    const parsed = array(item.parsed_cmd);
    const cmd = str(item.command) || str(array(item.command).at(-1)) || str(parsed[0]?.cmd);
    const readOnly = parsed.length && parsed.every(p => /^(read|search|list_files)$/.test(p?.type));
    const cat = edit ? 'edit' : readOnly ? parsed.some(p => p.type === 'search') ? 'search' : 'read' : 'shell';
    const pending = [...calls.values()].filter(c => !c.wrapper);
    // Most CommandExecution IDs here differ from the enclosing exec ID.
    const command = safe(cmd) || null;
    const call = calls.get(item.id) || pending.find(c => command && c.e.cmd === command) ||
      pending.find(c => c.e.cat === (edit ? 'edit' : 'shell'));
    const id = call?.e.id || str(item.id) || str(b.call_id);
    if (!id) return;
    const changes = edit && item.changes && typeof item.changes === 'object' ? Object.entries(item.changes) : [];
    const file = fileName(edit ? changes[0]?.[0] : parsed[0]?.path);
    const name = edit ? 'apply_patch' : 'exec_command';
    const label = cat === 'shell' ? call?.e.label || item.description : edit ? name : cmd || name;
    if (!call || call.e.cat !== cat || call.e.file !== file || (!edit && call.e.cmd !== command)) {
      tool(id, name, cat, label, file, cmd);
    }
    calls.delete(id);
    if (edit) for (const [file, change] of changes) if (change) code(id, file, change);
    const process = item.process_id == null ? '' : String(item.process_id);
    const running = process && /^(running|in_progress)$/.test(item.status);
    const err = /failed|aborted|declined|cancelled/.test(item.status) || (Number.isFinite(item.exit_code) && item.exit_code !== 0);
    if (running) {
      send('bg', { id: process, label: short(label, 90), cmd: command, agent: false });
    } else if (process) finishJob(process, err ? 'failed' : str(item.status) || 'completed');
    result(id, err, ag, !!running);
  }

  function poll() {
    const cutoff = Date.now() - QUIET;
    const all = [];
    discover(claudeRoot, 1, 'claude', all);
    discover(codexRoot, 3, 'codex', all);
    for (const f of all) {
      if (f.tool !== 'claude' || f.mtime < cutoff) continue;
      let c = clears.get(f.file);
      if (!c?.ended && c?.size !== f.size && !(c?.size > 65536)) clears.set(f.file, c = { size: f.size, ended: endedBy(f.file) });
      for (const id of c.ended?.ids || []) ended.set(id, Math.max(c.ended.t, ended.get(id) || 0));
    }
    const active = new Set(), rows = [], prefixes = [];
    function collect(f, owner, agentId) {
      let cursor = cursors.get(f.file);
      if (!cursor) {
        cursor = { id: owner, ag: agentId };
        cursors.set(f.file, cursor);
      }
      const replay = !clients.size;
      const records = [];
      readTail(f, cursor, o => {
        if (!o || typeof o !== 'object') return;
        if (f.tool === 'codex' && o.type === 'session_meta') {
          const meta = o.payload, sub = meta?.source?.subagent;
          const parent = str(sub?.thread_spawn?.parent_thread_id) || (sub && str(meta.session_id));
          const id = str(meta?.id) || f.id;
          cursor.id = parent || id;
          if (parent && parent !== id) cursor.ag = id;
        }
        const time = typeof o.timestamp === 'number' ? o.timestamp : Date.parse(o.timestamp);
        const t = Number.isFinite(time) ? time : cursor.time || f.mtime;
        cursor.time = t;
        records.push({ o, ag: cursor.ag || (o.isSidechain && str(o.agentId)) || null, t, replay });
      });
      const id = cursor.id;
      const s = sessions.get(id) || session(id, f.tool, f.mtime);
      if (cursor.failed) { s.failed = true; partial(s, true); }
      if (cursor.prefix) {
        prefixes.push([s, f.file, cursor.skip ? cursor.offset : cursor.prefix, cursor.ag]);
        cursor.prefix = 0;
      }
      s.mtime = active.has(id) ? Math.max(s.mtime, f.mtime) : f.mtime;
      active.add(id);
      for (const record of records) rows.push({ s, ...record });
    }
    for (const f of all.sort((a, b) => b.mtime - a.mtime)) {
      const id = cursors.get(f.file)?.id || f.id;
      const prev = sessions.get(id);
      if (f.mtime < cutoff && !prev) continue;
      if (!prev && f.tool === 'claude' && justCleared(f.file)) continue;
      // Closing notes land just after /clear. Anything later means the chat was reopened.
      if (f.mtime <= ended.get(id) + 10_000) continue;
      if (active.size >= MAX && !active.has(id)) continue;
      collect(f, id, null);
      if (f.tool === 'claude') {
        const subs = [];
        discover(path.join(f.file.slice(0, -6), 'subagents'), 0, 'claude', subs);
        for (const sub of subs) collect(sub, id, sub.id.replace(/^agent-/, ''));
      }
    }
    rows.sort((a, b) => a.t - b.t);
    for (const { s, o, ag, t, replay } of rows) {
      try { handle(s, o, ag, t, replay); } catch {} // a bad field must not stall other sessions
    }
    for (const args of prefixes) scan(...args);
    contexts();
    for (const [id, s] of sessions) {
      if (active.has(id) && (s.mtime >= cutoff || s.tools.size || s.jobs.size || s.agents.size)) continue;
      sessions.delete(id);
      for (const [fileId, owners] of files) {
        owners.delete(s);
        if (!owners.size) files.delete(fileId);
      }
      for (const [file, cursor] of cursors) if (cursor.id === id) cursors.delete(file);
      history = history.filter(e => e.s !== id);
      publish({ k: 'gone', s: id, t: Date.now() });
    }
    const followed = new Set();
    for (const { cwd, info } of sessions.values()) {
      if (!info.chat) continue;
      followed.add(info.projectId);
      if (!projects.has(info.projectId)) projects.set(info.projectId, { cwd, next: 0 });
    }
    for (const id of projects.keys()) if (!followed.has(id)) projects.delete(id);
    return checkGit();
  }

  return {
    chat(id) {
      if (!str(id)) return;
      const s = sessions.get(id);
      if (!s?.info.chat) return;
      const cwd = directory(s.cwd);
      if (cwd) return { tool: s.info.tool, id: s.id, cwd, chat: s.info.chat };
    },
    // Resolve links at the moment of opening: a file may have been replaced since the edit.
    file(id) {
      for (const [s, known] of files.get(str(id)) || []) {
        if (sessions.get(s.id) !== s) continue;
        try {
          const file = fs.realpathSync.native(known.file);
          if (within(fs.realpathSync.native(known.cwd), file) && !envFile(file) && fs.statSync(file).isFile()) return file;
        } catch {}
      }
    },
    history() {
      const end = Date.now();
      trim(end);
      const start = Math.max(started ?? end, end - 3600000);
      const states = [...base.values()];
      const pinned = [...baseLimits.values(), ...gitEvents(), ...states.flatMap(s => [s.session, s.usage, s.cost, s.context]),
        ...baseOpen.values(), ...states.map(s => s.attention)];
      const events = pinned.filter(Boolean).map(e => ({ ...e, at: start, r: 1 }));
      return { start, end, events: events.concat(rewind) };
    },
    connect(req, res) {
      if (!timer) {
        poll();
        timer = setInterval(poll, 400);
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      const events = batch();
      if (started == null) {
        started = Date.now();
        for (const e of events) rewind.push({ ...e, at: started, r: 1 });
      }
      res.write(frame({ k: 'batch', events }));
      clients.add(res);
      checkGit();
      const keepAlive = setInterval(() => res.write(': ka\n\n'), 15000);
      res.on('close', () => {
        clearInterval(keepAlive);
        clients.delete(res);
        if (!clients.size) {
          clearInterval(timer);
          timer = null;
          checking?.abort();
          for (const p of projects.values()) p.next = 0;
        }
      });
    },
    ask(id, message) {
      if (clients.size && str(id)) publish({ k: 'ask', s: id, text: short(message, 90), t: Date.now() });
    },
    limits({ five, week, at }) {
      setLimits('claude', five, week, at || Date.now());
    }
  };
};
