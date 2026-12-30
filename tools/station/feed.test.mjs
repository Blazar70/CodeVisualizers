import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const line = o => JSON.stringify({ timestamp: new Date().toISOString(), ...o }) + '\n';
const assistant = (content, message = {}) => line({ type: 'assistant', cwd: '/work/mill', message: {
  model: 'claude-opus-5-5', content, ...message
} });
const tool = (id, name, input) => ({ type: 'tool_use', id, name, input });
const response = (type, data) => line({ type: 'response_item', payload: { type, ...data } });
const event = (type, data) => line({ type: 'event_msg', payload: { type, ...data } });
const item = (type, data) => event('item_completed', { item: { type, ...data } });

async function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'station-test-'));
  let child;
  const streams = [];
  t.after(async () => {
    if (child && child.exitCode == null && child.signalCode == null) {
      child.kill();
      await once(child, 'exit');
    }
    await Promise.allSettled(streams.map(stream => stream.cancel()));
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  });
  // Run a private copy so page route tests need no files from the Station UI.
  fs.mkdirSync(path.join(root, 'tools/vscode'), { recursive: true });
  for (const file of ['server.js', 'station-feed.js', 'launcher.js', 'tools/vscode/package.json', 'tools/vscode/extension.js']) {
    fs.copyFileSync(new URL('../../' + file, import.meta.url), path.join(root, file));
  }
  const claude = path.join(root, '.claude/projects/mill');
  const codex = path.join(root, '.codex/sessions/2026/12/29');
  const pages = path.join(root, 'public');
  for (const dir of [claude, codex, pages]) fs.mkdirSync(dir, { recursive: true });
  for (const file of ['station.html', 'station.js', 'station-map.js']) fs.writeFileSync(path.join(pages, file), file);
  const reserve = http.createServer().listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const base = 'http://127.0.0.1:' + port;
  async function start() {
    child = spawn(process.execPath, ['server.js', '--no-open', '--no-live-usage', '--station'], {
      cwd: root, windowsHide: true, stdio: 'ignore',
      env: { ...process.env, PORT: String(port), HOME: root, USERPROFILE: root }
    });
    for (let n = 0; n < 100; n++) {
      try { if ((await fetch(base + '/station')).ok) return; } catch {}
      await delay(30);
    }
    assert.fail('test server did not start');
  }
  async function connect() {
    const res = await fetch(base + '/events/station', { signal: AbortSignal.timeout(12000) });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/event-stream/);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    streams.push(reader);
    let pending = '';
    async function next() {
      while (!pending.includes('\n\n')) {
        const { value, done } = await reader.read();
        assert.ok(!done);
        pending += value;
      }
      const [s, ...rest] = pending.split('\n\n');
      pending = rest.join('\n\n');
      return JSON.parse(s.slice(6));
    }
    const first = await next();
    assert.equal(first.k, 'batch');
    assert.ok(first.events.every(e => Number.isFinite(e.t)));
    return { events: first.events, next };
  }
  return { root, claude, codex, base, start, connect };
}

test('opening preference keeps unknown keys, rejects foreign writes and only returns the choice', async t => {
  const { root, base, start } = await fixture(t);
  const file = path.join(root, '.claude-orbit.json');
  fs.writeFileSync(file, '{"other":42}');
  await start();
  const url = base + '/api/open';
  const post = (open, origin = base) => fetch(url, { method: 'POST', headers: { origin }, body: JSON.stringify({ open }) });
  assert.deepEqual(await (await fetch(url)).json(), { open: null });
  const status = await new Promise((resolve, reject) => {
    http.request(url, { method: 'POST', headers: { Host: 'other.test' } }, res => {
      resolve(res.statusCode); res.resume();
    }).on('error', reject).end('{"open":"browser"}');
  });
  assert.equal(status, 403);
  assert.equal((await post('browser', 'https://other.test')).status, 403);
  assert.equal((await post('none')).status, 400);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), { other: 42 });
  assert.equal((await post('vscode')).status, 200);
  assert.deepEqual(await (await fetch(url)).json(), { open: 'vscode' });
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), { other: 42, open: 'vscode' });
});

test('Station keeps descriptions separate from full masked commands, including background jobs', async t => {
  const { claude, codex, start, connect } = await fixture(t);
  const command = 'cd "' + 'long path '.repeat(25) + '" && MODE=test node test.js';
  fs.writeFileSync(path.join(claude, 'shell.jsonl'), assistant([
    tool('named', 'Bash', { description: 'Run checks', command }),
    tool('plain', 'Bash', { command })
  ]) + line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'named',
    content: 'Command running in background with ID: job' }] } }));
  fs.writeFileSync(path.join(codex, 'run.jsonl'), response('function_call', {
    name: 'exec_command', call_id: 'run', arguments: JSON.stringify({ cmd: command })
  }));
  await start();
  const { events } = await connect();
  for (const id of ['named','job','plain','run']) {
    const e = events.find(e => e.id === id && (e.k === 'tool' || e.k === 'bg'));
    assert.equal(e.cmd, command);
    assert.equal(e.label, ['named','job'].includes(id) ? 'Run checks' : '');
  }
});

test('only Codex exec runs finish without waiting, even beyond the tail window', async t => {
  const { codex, start, connect } = await fixture(t);
  for (const payload of [{ id:'cli', source:'cli' }, { id:'desktop', originator:'codex_desktop' },
    { id:'batch', originator:'codex_exec' }, { id:'long', source:'exec' }]) {
    fs.writeFileSync(path.join(codex, payload.id + '.jsonl'), line({ type:'session_meta', payload }) +
      (payload.id === 'long' ? 'x'.repeat(2 * 1024 * 1024) + '\n' : '') + event('task_complete'));
  }
  await start();
  const { events } = await connect();
  const ends = events.filter(e => e.k === 'end');
  assert.equal(ends.length, 4);
  assert.deepEqual(ends.filter(e => e.finished).map(e => e.s).sort(), ['batch','long']);
});

test('both formats, live completions, masking, hook and local routes', async t => {
  const { claude, codex, base, start, connect } = await fixture(t);
  const main = path.join(claude, 'one.jsonl'), sub = path.join(claude, 'one/subagents/agent-helper.jsonl');
  const run = path.join(codex, 'rollout-test.jsonl');
  fs.mkdirSync(path.dirname(sub), { recursive: true });
  const secrets = 'sk-private ghp_private AKIA1234567890 Bearer private password=private postgres://user:private@db';
  fs.writeFileSync(main, line({ type: 'user', origin: { kind: 'human' }, message: { content: 'Build it' } }) +
    assistant([tool('e', 'Edit', { file_path: '/work/mill/a.js', old_string: 'before', new_string: secrets }),
      tool('env', 'Write', { file_path: '/work/mill/.env.local', content: 'hidden value' }),
      tool('j', 'Bash', { command: secrets, description: secrets })], { id: 'm', usage: { output_tokens: 7 } }) +
    line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'j',
      content: 'Command running in background with ID: job1' }] } }));
  fs.writeFileSync(sub, assistant([{ type: 'thinking' }]));
  const half = Buffer.from(item('AgentMessage', { content: [{ type: 'Text', text: 'ready 🌍' }] }));
  const split = half.indexOf('🌍') + 1;
  fs.writeFileSync(run, line({ type: 'session_meta', payload: { id: 'two', cwd: '/work/orbit', source: 'exec' } }) +
    line({ type: 'turn_context', payload: { model: 'test-model' } }) + event('task_started') +
    item('UserMessage', { content: [{ type: 'text', text: 'Find it' }] }) +
    event('token_count', { info: { total_token_usage: { output_tokens: 9 } },
      rate_limits: { primary: { used_percent: 12, resets_at: 123 }, secondary: { used_percent: 30 } } }) +
    item('FileChange', { id: 'diff', changes: {
      'b.js': { type: 'update', unified_diff: '@@ -1,2 +1,2 @@\n keep\n-a\n+b\n' },
      '.env': { type: 'add', content: 'hidden value' },
      'c.js': { type: 'add', content: ('x'.repeat(205) + '\n').repeat(70) }
    } }) +
    response('custom_tool_call', { name: 'exec', call_id: 'start', input: 'await tools.exec_command({cmd:"rg word"})' }));
  fs.appendFileSync(run, half.subarray(0, split));
  await start();
  const status = await new Promise((resolve, reject) => {
    http.get(base + '/events/station', { headers: { Host: 'foreign.test' } }, r => {
      resolve(r.statusCode); r.destroy();
    }).on('error', reject);
  });
  assert.equal(status, 403);
  for (const route of ['station', 'station.js', 'station-map.js']) {
    assert.equal(await (await fetch(base + '/' + route + '?v=1')).text(), route === 'station' ? 'station.html' : route);
  }
  const { events, next } = await connect();
  assert.doesNotMatch(JSON.stringify(events), /private|AKIA123|hidden value/);
  assert.deepEqual(events.filter(e => e.k === 'session').map(e => e.project).sort(), ['mill', 'orbit']);
  assert.ok(events.some(e => e.k === 'usage' && e.s === 'one' && e.out === 7));
  assert.ok(events.some(e => e.k === 'cost' && e.usd > 0));
  assert.ok(events.some(e => e.k === 'limits' && e.who === 'codex' && e.five.used === 12 && e.week.used === 30));
  assert.ok(events.some(e => e.k === 'think' && e.ag === 'helper' && e.r === 1));
  assert.ok(events.some(e => e.k === 'bg' && e.id === 'job1' && !e.agent));
  assert.ok(events.some(e => e.k === 'result' && e.id === 'j' && e.pending));
  assert.ok(events.some(e => e.k === 'tool' && e.s === 'two' && e.id === 'start' && e.cmd === 'rg word'));
  assert.ok(!events.some(e => e.k === 'say' || e.k === 'result' && e.id === 'start'));
  const edits = events.filter(e => e.k === 'code');
  assert.equal(edits.length, 3);
  assert.deepEqual(edits.find(e => e.file === 'b.js').lines.map(l => l.c), [' ', '-', '+']);
  assert.equal(edits.find(e => e.file === 'a.js').removed, 1);
  const large = edits.find(e => e.file === 'c.js');
  assert.equal(large.added, 70);
  assert.equal(large.lines.length, 60);
  assert.equal(large.lines[0].x.length, 200);
  await fetch(base + '/api/hook', { method: 'POST', body: JSON.stringify({
    notification_type: 'permission_prompt', session_id: 'one', message: 'Approve?'
  }) });
  assert.equal((await next()).k, 'ask');
  fs.appendFileSync(run, half.subarray(split));
  fs.appendFileSync(run, '{broken\nnull\n' + item('CommandExecution', {
    id: 'other', command: ['pwsh', '-Command', 'rg word'], status: 'completed', exit_code: 0,
    parsed_cmd: [{ type: 'search' }]
  }) + response('custom_tool_call_output', { call_id: 'start' }) +
    response('function_call', { name: 'exec_command', call_id: 'read', arguments: '{"cmd":"cat abc"}' }) +
    item('CommandExecution', { id: 'read', command: 'cat abc', parsed_cmd: [{ type: 'read', path: 'abc' }], exit_code: 1 }) +
    event('task_complete'));
  fs.appendFileSync(sub, assistant([], { stop_reason: 'end_turn' }));
  fs.appendFileSync(main, line({ type: 'queue-operation', operation: 'enqueue',
    content: '<task-notification><task-id>job1</task-id><status>failed</status></task-notification>' }));
  const live = [];
  for (const k of ['agentdone', 'bgdone', 'end']) while (!live.some(e => e.k === k)) live.push(await next());
  assert.ok(live.every(e => !e.r));
  assert.ok(live.some(e => e.k === 'end' && e.s === 'two' && e.finished));
  assert.ok(live.some(e => e.text === 'ready 🌍'));
  assert.equal(live.filter(e => e.k === 'result' && e.id === 'start').length, 1);
  assert.ok(live.some(e => e.id === 'start' && e.cat === 'search'));
  assert.ok(live.some(e => e.id === 'read' && e.cat === 'read'));
  assert.ok(live.some(e => e.id === 'read' && e.err));
  assert.ok(live.some(e => e.k === 'bgdone' && e.id === 'job1' && e.status === 'failed' && e.cmd));
});

test('late clients recover open tools, jobs, agents and session token totals beyond the history cap', async t => {
  const { claude, codex, start, connect } = await fixture(t);
  const main = path.join(claude, 'one.jsonl');
  fs.writeFileSync(main, assistant([tool('launch', 'Agent', { description: 'review' })]) +
    line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'launch',
      content: 'Async agent launched\nagentId: a1' }] } }) +
    assistant([tool('long', 'Bash', { command: 'sleep 600' })], { id:'m1', usage:{ output_tokens:7 } }) +
    assistant([], { id:'m2', usage:{ output_tokens:11 } }));
  const run = path.join(codex, 'two.jsonl');
  const usage = output_tokens => event('token_count', { info:{ total_token_usage:{ output_tokens } } });
  fs.writeFileSync(run, item('AgentMessage', { content: 'outside initial window' }) +
    'x'.repeat(2 * 1024 * 1024) + '\n' + item('Reasoning') + usage(9));
  await start();
  const first = await connect();
  assert.ok(!first.events.some(e => e.text === 'outside initial window'));
  assert.ok(first.events.some(e => e.k === 'think' && e.s === 'two'));
  fs.appendFileSync(run, usage(14) + item('Reasoning').repeat(1510) + usage(17) + event('turn_aborted'));
  const delta = await first.next();
  assert.equal(delta.k, 'usage');
  assert.equal(delta.out, 5);
  while ((await first.next()).k !== 'end') {}
  const { events } = await connect();
  assert.equal(events.length, 1500);
  // Each batch starts from zero. One pinned usage per session replaces all
  // deltas, including those still inside the last 1500 events.
  assert.deepEqual(events.filter(e => e.k === 'usage').map(e => [e.s,e.out]).sort(), [['one',18],['two',17]]);
  assert.ok(events.some(e => e.k === 'agent' && e.ag === 'a1' && e.label === 'review'));
  assert.ok(events.some(e => e.k === 'bg' && e.id === 'a1' && e.agent));
  assert.equal(events.filter(e => e.k === 'tool' && e.id === 'long').length, 1);
  assert.ok(events.some(e => e.k === 'think' && e.r === 1));
});

test('only the newest 24 sessions are followed and a quiet running command stays visible', async t => {
  const { codex, start, connect } = await fixture(t);
  const now = Date.now(), old = new Date(now - 16 * 60_000);
  const file = n => path.join(codex, n + '.jsonl');
  for (let n = 0; n < 25; n++) {
    fs.writeFileSync(file(n), n === 0 ?
      response('function_call', { name: 'exec_command', call_id: 'pending', arguments: '{"cmd":"sleep 2000"}' }) :
      event('task_complete'));
    const modified = new Date(now - n * 1000);
    fs.utimesSync(file(n), modified, modified);
  }
  await start();
  const { events, next } = await connect();
  assert.equal(events.filter(e => e.k === 'session').length, 24);
  assert.ok(!events.some(e => e.s === '24'));
  for (const n of [0, 1, 24]) fs.utimesSync(file(n), old, old);
  const gone = await next();
  assert.equal(gone.k, 'gone');
  assert.equal(gone.s, '1');
  const late = await connect();
  assert.ok(late.events.some(e => e.id === 'pending' && !e.r));
  assert.ok(!late.events.some(e => e.s === '1'));
  fs.appendFileSync(file(0), event('turn_aborted'));
  assert.equal((await next()).err, true);
  assert.equal((await next()).k, 'end');
});

test('Codex review runs belong to the parent and close only their own tools', async t => {
  const { codex, start, connect } = await fixture(t);
  const call = response('function_call', { name: 'exec_command', call_id: 'same', arguments: '{"cmd":"sleep 2"}' });
  fs.writeFileSync(path.join(codex, 'parent.jsonl'), event('task_started') + call);
  fs.writeFileSync(path.join(codex, 'child.jsonl'), line({ type: 'session_meta', payload: {
    id: 'child', session_id: 'parent', source: { subagent: 'review' }
  } }) + event('task_started') + call + event('task_complete'));
  await start();
  const { events } = await connect();
  assert.ok(events.every(e => e.s === 'parent'));
  assert.ok(events.some(e => e.k === 'agent' && e.label === 'review' && e.r === 1));
  assert.ok(events.some(e => e.k === 'agentdone' && e.ag === 'child'));
  assert.ok(events.some(e => e.k === 'tool' && !e.r && e.ag === null && e.id === 'same'));
  assert.ok(!events.some(e => e.k === 'end'));
});

test('a dynamic Codex wrapper stays open across child command completions', async t => {
  const { codex, start, connect } = await fixture(t);
  const run = path.join(codex, 'parallel.jsonl');
  fs.writeFileSync(run, response('custom_tool_call', { name: 'exec', call_id: 'wrapper',
    input: 'await Promise.all(commands.map(run))' }) +
    item('CommandExecution', { id: 'first', command: 'echo one', exit_code: 0 }));
  await start();
  const { events, next } = await connect();
  assert.ok(events.some(e => e.k === 'result' && e.id === 'first'));
  assert.ok(events.some(e => e.k === 'tool' && e.id === 'wrapper' && !e.r));
  fs.appendFileSync(run, response('custom_tool_call_output', { call_id: 'wrapper' }));
  const done = await next();
  assert.equal(done.k, 'result');
  assert.equal(done.id, 'wrapper');
});
