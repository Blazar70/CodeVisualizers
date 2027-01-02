import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { once, EventEmitter } from 'node:events';
import stationFeed from '../../station-feed.js';
import { Replay, Station } from '../../public/station-state.js';
import { execFileSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const line = o => JSON.stringify({ timestamp: new Date().toISOString(), ...o }) + '\n';
const assistant = (content, message = {}) => line({ type: 'assistant', cwd: '/work/mill', message: {
  model: 'claude-opus-5-5', content, ...message
} });
const tool = (id, name, input) => ({ type: 'tool_use', id, name, input });
const response = (type, data) => line({ type: 'response_item', payload: { type, ...data } });
const event = (type, data) => line({ type: 'event_msg', payload: { type, ...data } });
const item = (type, data) => event('item_completed', { item: { type, ...data } });

function localFeed(t) {
  let poll;
  t.mock.method(globalThis,'setInterval',(fn,ms)=>{ if (ms===400) poll=fn; });
  const feed = stationFeed({clip:x=>x, jobsDone:()=>[], jobStopped:()=>{}, usdOf:(_,u)=>u.output_tokens,
    describe:(name,input)=>({cat:name==='Bash'?'shell':'edit',file:input.file_path && path.basename(input.file_path)}),
    rel:(file,cwd)=>path.relative(cwd,file)});
  const events = [];
  const res = Object.assign(new EventEmitter(),{write(data){ events.push(JSON.parse(data.slice(6))); },writeHead(){}});
  t.after(()=>res.emit('close'));
  feed.connect({},res);
  return {feed,poll,events};
}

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
    // Windows can hold the folder for a moment. maxRetries does not cover that (Node 22).
    const started = Date.now();
    for (;;) {
      try { fs.rmSync(root, { recursive: true, force: true }); break; }
      catch (e) { if (e.code !== 'EBUSY' || Date.now() - started > 5000) throw e; }
      await delay(100);
    }
  });
  // Run a private copy so page route tests need no files from the Station UI.
  fs.mkdirSync(path.join(root, 'tools/vscode'), { recursive: true });
  for (const file of ['server.js', 'station-feed.js', 'chat-context.js', 'launcher.js', 'tools/vscode/package.json', 'tools/vscode/extension.js']) {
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
  async function connect(route = '/events/station') {
    const res = await fetch(base + route, { signal: AbortSignal.timeout(12000) });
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
    assert.ok(first.events.every(e => Number.isFinite(e.t) || e.k === 'git' && e.branch === null));
    return { events: first.events, next };
  }
  return { root, claude, codex, base, start, connect };
}

test('a frozen prefix, split message and live growth count once, including after reconnect', { timeout: 8000 }, async t => {
  const { root, claude } = await fixture(t);
  const main = path.join(claude, 'long.jsonl');
  const usage = (id, output_tokens) => assistant([], { id, usage: { output_tokens } });
  const tail = usage('split', 12);
  const crossing = usage('boundary', 3);
  fs.writeFileSync(main, usage('first', 7) + usage('split', 9) + crossing +
    'x'.repeat(2 ** 21 - tail.length - 1 - Math.floor(crossing.length / 2)) + '\n' + tail);
  t.mock.method(os, 'homedir', () => root);
  const open = fs.createReadStream;
  const gate = Promise.withResolvers();
  let reads = 0;
  t.mock.method(fs, 'createReadStream', (file, opts) => {
    reads++;
    const stream = open(file, opts);
    const chunks = stream[Symbol.asyncIterator]();
    stream[Symbol.asyncIterator] = async function* () { await gate.promise; yield* chunks; };
    return stream;
  });
  const feed = stationFeed({ clip: x => x, jobsDone: () => [], usdOf: (_, u) => u.output_tokens / 100 });
  const world = new Station(), state = () => world.sessions.get('long');
  const connect = () => {
    const res = new EventEmitter();
    res.writeHead = () => {};
    res.write = data => { world.ingest(JSON.parse(data.slice(6))); res.emit('update'); };
    t.after(() => res.emit('close'));
    feed.connect({}, res);
    return res;
  };
  const res = connect();
  assert.equal(state().partial, true);
  assert.equal(state().out, 12);
  fs.appendFileSync(main, usage('split', 15) + usage('live', 5));
  while (state().out !== 20) await once(res, 'update');
  gate.resolve();
  while (state().partial) await once(res, 'update');
  for (let i = 0; i < 2; i++) {
    assert.equal(state().out, 30);
    assert.ok(Math.abs(state().usd - .30) < 1e-8);
    assert.equal(state().partial, false);
    if (!i) connect();
  }
  assert.equal(reads, 1);
});

test('a Codex total before the tail is recovered and later counts are cumulative', async t => {
  const { codex, start, connect } = await fixture(t);
  const file = path.join(codex, 'long.jsonl');
  const usage = output_tokens => event('token_count', { info: { total_token_usage: { output_tokens } } });
  fs.writeFileSync(file, usage(7) + usage(21) + 'x'.repeat(2 ** 21) + '\n');
  await start();
  const { events, next } = await connect();
  assert.ok(events.some(e => e.k === 'session' && e.partial));
  assert.equal((await next()).out, 21);
  assert.equal((await next()).partial, false);
  fs.appendFileSync(file, usage(24));
  assert.equal((await next()).out, 3);
  assert.equal((await connect()).events.find(e => e.k === 'usage').out, 24);
});

test('a failed prefix stays partial and the next queued file still completes', { timeout: 8000 }, async t => {
  const { root, claude } = await fixture(t);
  const padding = 'x'.repeat(2 ** 21) + '\n';
  const usage = assistant([], {id:'m',usage:{output_tokens:8}});
  const good = path.join(claude,'good.jsonl');
  fs.writeFileSync(good, usage + padding + line({type:'cost-state',totalCostUSD:2}));
  const earlier = new Date(Date.now()-5000);
  fs.utimesSync(good, earlier, earlier);
  fs.writeFileSync(path.join(claude,'bad.jsonl'),padding + usage);
  t.mock.method(os,'homedir',()=>root);
  const open = fs.createReadStream;
  const order = [];
  t.mock.method(fs,'createReadStream',(file,opts)=>{
    order.push(path.basename(file));
    if (file !== good) throw new Error('unreadable');
    return open(file,opts);
  });
  const feed = stationFeed({clip:x=>x,jobsDone:()=>[],usdOf:()=>1});
  const world = new Station(), res = new EventEmitter();
  res.writeHead = () => {};
  res.write = data => { world.ingest(JSON.parse(data.slice(6))); res.emit('update'); };
  t.after(()=>res.emit('close'));
  feed.connect({},res);
  while (world.sessions.get('good').partial) await once(res,'update');
  assert.deepEqual(order,['bad.jsonl','good.jsonl']);
  assert.equal(world.sessions.get('bad').partial,true);
  assert.equal(world.sessions.get('bad').out,8);
  assert.equal(world.sessions.get('good').out,8);
  assert.equal(world.sessions.get('good').usd,2);
});

const inputs = (input_tokens, model = 'claude-opus-5-5') => assistant([], { model,
  usage: { input_tokens, cache_read_input_tokens: 24, cache_creation_input_tokens: 12 } });
const summary = (trigger, preTokens, postTokens) => line({ type: 'system', compactMetadata: { trigger, preTokens, postTokens } });
const contexts = events => events.filter(e => e.k === 'context').sort((a,b) => a.s.localeCompare(b.s));

test('main chat uses the latest input, learns from auto summaries and pins one value per session', async t => {
  const { claude, start, connect } = await fixture(t);
  const file = id => path.join(claude, id + '.jsonl');
  fs.writeFileSync(file('a'), inputs(130000) + inputs(63000) +
    inputs(19, '<synthetic>') + assistant([], { usage: { input_tokens: 0 } }) +
    line({ ...JSON.parse(inputs(500000)), isSidechain: true, agentId:'side' }));
  fs.writeFileSync(file('b'), inputs(170000));
  fs.writeFileSync(file('c'), inputs(500000, 'another-model'));
  await start();
  const { events, next } = await connect();
  const values = events => contexts(events).map(e => [e.s, e.used, e.limit, e.learned, e.compacted]);
  assert.deepEqual(values(events), [
    ['a',63036,160000,false,0], ['b',170036,370000,false,0], ['c',500036,800000,false,0]
  ]);
  fs.appendFileSync(file('b'), summary('auto', 344000, 15000));
  const updates = [await next(),await next()];
  assert.deepEqual(values(updates), [['a',63036,344000,true,0], ['b',15000,344000,true,1]]);
  fs.appendFileSync(file('a'), summary('manual', 115000, 20000));
  assert.deepEqual(values([await next()]), [['a',20000,344000,true,1]]);
  fs.appendFileSync(file('a'), summary('auto', 329000, 55000));
  assert.deepEqual(values([await next()]), [['a',55000,329000,true,2]]);
  assert.deepEqual(values((await connect()).events), [
    ['a',55000,329000,true,2], ['b',15000,344000,true,1], ['c',500036,800000,false,0]
  ]);
});

test('a summary before the tail adjusts the limit without replacing newer usage', async t => {
  const { claude, start, connect } = await fixture(t);
  fs.writeFileSync(path.join(claude,'large.jsonl'), inputs(160000) + summary('auto', 164000, 4000) +
    'x'.repeat(2 ** 21) + '\n' + inputs(79000));
  await start();
  const client = await connect();
  let e;
  do { e = await client.next(); } while (e.k !== 'context');
  assert.deepEqual([e.used,e.limit,e.compacted,e.learned], [79036,164000,1,true]);
  assert.deepEqual(contexts((await connect()).events), [e]);
});

test('Codex reports its last input and actual window, excluding exec and helper runs', async t => {
  const { codex, start, connect } = await fixture(t);
  for (const [id,source,input_tokens] of [['parent','cli',93211], ['exec','exec',200], ['child',{subagent:'review'},77]]) {
    fs.writeFileSync(path.join(codex, id+'.jsonl'), line({ type:'session_meta', payload:{id,source,session_id:'parent'} }) +
      event('token_count',{ info:{total_token_usage:{input_tokens:888888}, last_token_usage:{input_tokens}, model_context_window:258400} }));
  }
  await start();
  const out = contexts((await connect()).events);
  assert.deepEqual(out.map(e => [e.s,e.used,e.limit,e.learned,e.compacted]), [['parent',93211,258400,true,0]]);
});

test('the worlds switch live context on follow and reconnect to the selected chat', async t => {
  const { claude, base, start, connect } = await fixture(t);
  const one = path.join(claude,'one.jsonl'), two = path.join(claude,'two.jsonl');
  fs.writeFileSync(two, inputs(55000));
  fs.utimesSync(two, new Date(0), new Date(0));
  fs.writeFileSync(one, inputs(99999) + summary('auto', 181000, 7000));
  await start();
  const { events, next } = await connect('/events');
  assert.deepEqual(contexts(events).map(e => [e.s,e.used,e.compacted]), [['one',7000,1]]);
  const follow = await fetch(base+'/api/follow', { method:'POST', body:JSON.stringify({id:'two'}) });
  assert.equal(follow.status,200);
  async function nextContext() {
    let e;
    do { e = await next(); } while (e.k!=='context');
    return e;
  }
  const switched = await nextContext();
  assert.deepEqual([switched.s,switched.used,switched.limit,switched.learned,switched.compacted], ['two',55036,181000,true,0]);
  fs.appendFileSync(two,inputs(70000));
  const live = await nextContext();
  assert.equal(live.used,70036);
  assert.deepEqual(contexts((await connect('/events')).events), [live]);
  assert.deepEqual(contexts(await (await fetch(base+'/api/replay?id=two')).json()), []);
});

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

test('Codex exec runs finish without waiting, even beyond the tail window or after a question', async t => {
  const { codex, start, connect } = await fixture(t);
  for (const payload of [{ id:'cli', source:'cli' }, { id:'desktop', originator:'codex_desktop' },
    { id:'batch', originator:'codex_exec' }, { id:'long', source:'exec' }]) {
    fs.writeFileSync(path.join(codex, payload.id + '.jsonl'), line({ type:'session_meta', payload }) +
      (payload.id === 'long' ? 'x'.repeat(2 * 1024 * 1024) + '\n' : '') +
      item('AgentMessage', { content: 'Shall I go on?' }) + event('task_complete'));
  }
  await start();
  const { events } = await connect();
  const ends = events.filter(e => e.k === 'end');
  assert.equal(ends.length, 4);
  assert.deepEqual(ends.filter(e => e.finished).map(e => e.s).sort(), ['batch','long']);
});

test('a finished turn waits for the user only when its last message ends with a question', async t => {
  const { claude, codex, start, connect } = await fixture(t);
  const say = text => assistant([{ type: 'text', text }], { stop_reason: 'end_turn' });
  const texts = { done: 'Pushed. Want more? Say so.', ask: 'Ready.\n\n**Shall I push it?**', arabic: 'هل أكمل؟' };
  for (const [id, text] of Object.entries(texts)) {
    fs.writeFileSync(path.join(claude, id + '.jsonl'), say(text));
    fs.writeFileSync(path.join(codex, 'cx-' + id + '.jsonl'), line({ type: 'session_meta', payload: { id: 'cx-' + id, source: 'cli' } }) +
      item('AgentMessage', { content: text }) + event('task_complete'));
  }
  fs.writeFileSync(path.join(claude, 'later.jsonl'), assistant([{ type: 'text', text: 'Which file?' }, tool('r', 'Read', { file_path: 'a.js' })]) +
    assistant([], { stop_reason: 'end_turn' }));
  fs.writeFileSync(path.join(codex, 'stopped.jsonl'), line({ type: 'session_meta', payload: { id: 'stopped', source: 'cli' } }) +
    item('AgentMessage', { content: 'Which one?' }) + event('turn_aborted'));
  await start();
  const { events } = await connect();
  const ends = events.filter(e => e.k === 'end');
  assert.equal(ends.length, 8);
  assert.deepEqual(ends.filter(e => !e.finished).map(e => e.s).sort(), ['arabic', 'ask', 'cx-arabic', 'cx-ask']);
});

test('a chat left empty by /clear appears only after its first message', async t => {
  const { claude, start, connect } = await fixture(t);
  const file = path.join(claude, 'fresh.jsonl');
  const cleared = line({ type: 'custom-title', customTitle: 'Mill' }) +
    line({ type: 'user', message: { content: '<command-name>/clear</command-name>' } });
  fs.writeFileSync(file, cleared);
  fs.writeFileSync(path.join(claude, 'work.jsonl'), cleared + assistant([{ type: 'text', text: 'Done.' }]));
  await start();
  const { events, next } = await connect();
  assert.deepEqual(events.filter(e => e.k === 'session').map(e => e.s), ['work']);
  fs.appendFileSync(file, line({ type: 'user', origin: { kind: 'human' }, message: { content: 'Hello' } }));
  let e;
  do e = await next(); while (e.s !== 'fresh' || e.k !== 'prompt');
  assert.equal(e.text, 'Hello');
});

test('/clear removes the old chat at once, and it returns only when reopened', async t => {
  const { claude, start, connect } = await fixture(t);
  const old = path.join(claude, 'old.jsonl');
  const talk = text => line({ type: 'user', origin: { kind: 'human' }, message: { content: text } });
  fs.writeFileSync(old, talk('First') + assistant([{ type: 'text', text: 'Done.' }]));
  await start();
  const { events, next } = await connect();
  assert.deepEqual(events.filter(e => e.k === 'session').map(e => e.s), ['old']);
  fs.writeFileSync(path.join(claude, 'new.jsonl'),
    JSON.stringify({ type: 'derived-from', v: 1, sessionId: 'new', sessions: [{ type: 'claude_code_session', id: 'old', via: 'clear' }] }) + '\n' +
    line({ type: 'user', message: { content: '<command-name>/clear</command-name>' } }));
  fs.appendFileSync(old, JSON.stringify({ type: 'cost-state' }) + '\n');
  let e;
  do e = await next(); while (e.k !== 'gone');
  assert.equal(e.s, 'old');
  fs.appendFileSync(old, talk('Back again'));
  const later = new Date(Date.now() + 20_000);
  fs.utimesSync(old, later, later);
  do e = await next(); while (e.k !== 'session');
  assert.equal(e.s, 'old');
});

test('a job stopped on purpose ends without a notice, and a refused stop leaves it running', async t => {
  const { claude, start, connect } = await fixture(t);
  const answer = (id, content, is_error) => line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error }] } });
  const stop = id => JSON.stringify({ message: 'Successfully stopped task: ' + id + ' (node server.js)', task_id: id });
  fs.writeFileSync(path.join(claude, 'jobs.jsonl'), ['one', 'two'].map(id => assistant([tool('s' + id, 'Bash', { command: 'node server.js' })]) +
    answer('s' + id, 'Command running in background with ID: ' + id)).join('') +
    assistant([tool('k1', 'TaskStop', { task_id: 'one' }), tool('k2', 'TaskStop', { task_id: 'two' })]) +
    answer('k1', stop('one')) + answer('k2', stop('two'), true));
  await start();
  const { events } = await connect();
  assert.deepEqual(events.filter(e => e.k === 'bgdone').map(e => [e.id, e.status]), [['one', 'stopped']]);
});

test('rewind starts on connect, caps observations and expires them after an hour', async t => {
  const { root } = await fixture(t);
  t.mock.method(os, 'homedir', () => root);
  let now = 10000000;
  t.mock.method(Date,'now',()=>now);
  const feed = stationFeed({clip:x=>x});
  const res = Object.assign(new EventEmitter(),{write(){},writeHead(){}});
  t.after(()=>res.emit('close'));
  feed.limits({five:{used:1}});
  assert.deepEqual(feed.history().events,[]);
  feed.connect({},res);
  assert.equal(feed.history().start,now);
  for (let i=0;i<=20000;i++) { now++; feed.ask('one','step '+i); }
  const {start,events} = feed.history();
  assert.equal(events.length,20002);
  assert.equal(start,10000002);
  assert.deepEqual(events.slice(0,3).map(e=>[e.k,e.text,e.at]),[
    ['limits',undefined,start],['ask','step 0',start],['ask','step 1',start]
  ]);
  now+=3600001;
  const expired = feed.history();
  assert.equal(expired.start,now-3600000);
  assert.deepEqual(expired.events.map(e=>[e.k,e.text,e.at,e.r]),[
    ['limits',undefined,expired.start,1],['ask','step 20000',expired.start,1]
  ]);
});

test('rewind folds session state and only operations open at the boundary', async t => {
  const { root, claude, codex } = await fixture(t);
  t.mock.method(os,'homedir',()=>root);
  let now = Date.now();
  t.mock.method(Date,'now',()=>now);
  const { feed, poll } = localFeed(t);
  const main = path.join(claude,'one.jsonl'), other = path.join(claude,'gone.jsonl');
  const job = path.join(codex,'running.jsonl');
  const call = id => tool(id,'Bash',{command:'node worker.js'});
  const usage = (id,output_tokens) => assistant([], {id,usage:{output_tokens,input_tokens:63000}});
  const result = (tool_use_id,content) => line({type:'user',message:{content:[{type:'tool_result',tool_use_id,content}]}});
  const shell = id => response('function_call',{name:'exec_command',call_id:id,arguments:'{"cmd":"node worker.js"}'});
  const complete = id => response('function_call_output',{call_id:id});
  fs.writeFileSync(main,usage('first',7)+assistant([call('bg'),call('done')])+result('bg','Command running in background with ID: worker')+result('done','OK')+
    line({type:'assistant',isSidechain:true,agentId:'helper',message:{content:[call('side')]}}));
  fs.writeFileSync(other,assistant([]));
  fs.writeFileSync(job,shell('running')+shell('closed')+complete('closed'));
  poll();
  now+=1000;
  fs.appendFileSync(main,usage('second',11));
  fs.utimesSync(other,new Date(0),new Date(0));
  poll();
  feed.ask('one','Review?');
  feed.limits({five:{used:40}});
  now+=3599500;
  fs.appendFileSync(main,usage('third',5));
  fs.appendFileSync(job,complete('running'));
  poll();
  now+=1000;
  const history = feed.history();
  const boundary = history.events.filter(e=>e.at===history.start);
  assert.ok(boundary.every(e=>e.r===1));
  assert.deepEqual(boundary.filter(e=>['tool','bg','agent'].includes(e.k)).map(e=>e.id ?? e.ag).sort(),['helper','running','side','worker']);
  assert.ok(!history.events.some(e=>e.s==='gone'));
  const replay = new Replay(history);
  const session = replay.station.sessions.get('one');
  assert.equal(session.project,'mill');
  assert.equal(session.out,18);
  assert.equal(session.usd,18);
  assert.equal(session.context.used,63000);
  assert.equal(replay.station.limits.get('claude').five.used,40);
  assert.equal(replay.station.activity().task,'Needs you · Review?');
  assert.ok(replay.station.crew.has(JSON.stringify(['one','helper'])));
  assert.equal(replay.station.processes.size,3);
  replay.seek(history.end);
  assert.equal(replay.station.sessions.get('one').out,23);
  assert.equal(replay.station.processes.size,2);
});

test('project ids group the same cwd across tools and distinguish matching folder names', async t => {
  async function read() {
    const { claude, codex, start, connect } = await fixture(t);
    fs.writeFileSync(path.join(claude,'one.jsonl'),line({type:'assistant',cwd:'/client-a/app'}));
    for (const [id,cwd] of [['two','/client-b/app'],['three','/client-a/app']]) {
      fs.writeFileSync(path.join(codex,id+'.jsonl'),line({type:'session_meta',payload:{id,cwd}}));
    }
    await start();
    const {events} = await connect();
    assert.doesNotMatch(JSON.stringify(events),/client-[ab]/);
    const sessions = Object.fromEntries(events.filter(e=>e.k==='session').map(e=>[e.s,e]));
    assert.deepEqual(Object.values(sessions).map(e=>e.project),['app','app','app']);
    assert.match(sessions.one.projectId,/^[a-f0-9]{64}$/);
    assert.equal(sessions.one.projectId,sessions.three.projectId);
    assert.notEqual(sessions.one.projectId,sessions.two.projectId);
    return sessions.one.projectId;
  }
  assert.notEqual(await read(),await read());
});

test('opaque file identities agree across tools, differ by worktree and change each run', async t => {
  async function read() {
    const { claude, codex, start, connect } = await fixture(t);
    fs.writeFileSync(path.join(claude,'one.jsonl'), assistant([
      tool('one','Edit',{file_path:'/work/mill/a.js',new_string:'x'})
    ]));
    for (const project of ['mill','other']) {
      fs.writeFileSync(path.join(codex,project+'.jsonl'),
        line({type:'session_meta',payload:{id:project,cwd:'/work/'+project}}) +
        item('FileChange',{id:project,changes:{'a.js':{content:'x'}}}));
    }
    await start();
    const { events } = await connect();
    assert.doesNotMatch(JSON.stringify(events),/\/work\//);
    const ids = Object.fromEntries(events.filter(e=>e.k==='code').map(e=>[e.id,e.fileId]));
    assert.match(ids.one,/^[a-f0-9]{64}$/);
    assert.equal(ids.one,ids.mill);
    assert.notEqual(ids.one,ids.other);
    return ids.one;
  }
  assert.notEqual(await read(),await read());
});

test('Git reports changes once per project, pins only the latest status and runs no configured helpers', async t => {
  const { root, claude } = await fixture(t);
  const cwd = path.join(root, 'project'), upstream = path.join(root, 'upstream.git');
  fs.mkdirSync(cwd);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgSign=false', ...args], {
    cwd, windowsHide: true, stdio: 'ignore', env: { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0' }
  });
  git('init', '-b', 'main');
  const tracked = path.join(cwd, 'private.txt');
  fs.writeFileSync(tracked, 'before\n');
  fs.writeFileSync(path.join(cwd, '.gitattributes'), '*.txt filter=custom\n');
  git('add', '.');
  git('commit', '-m', 'initial');
  t.mock.method(os, 'homedir', () => root);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { feed, poll, events } = localFeed(t);
  const transcripts = ['first', 'second'].map(id => path.join(claude, id + '.jsonl'));
  for (const file of transcripts) fs.writeFileSync(file, line({ type: 'assistant', cwd }));
  const statuses = list => list.filter(e => e.k === 'git');
  async function check(branch, files, ahead) {
    const before = statuses(events).length;
    now += 15000;
    await Promise.all([poll(), poll()]);
    const updates = statuses(events);
    assert.equal(updates.length, before + 1);
    const project = events.find(e => e.k === 'session' && e.projectId).projectId;
    const expected = { k: 'git', project, branch };
    if (branch !== null) Object.assign(expected, { files, ahead, t: now });
    assert.deepEqual(updates.at(-1), expected);
    const history = feed.history();
    assert.deepEqual(statuses(history.events), [{ ...expected, r: 1, at: history.start }]);
    return expected;
  }
  await check('main', 0, null);
  now += 15000;
  await poll();
  assert.equal(statuses(events).length, 1);
  git('init', '--bare', '-b', 'main', upstream);
  for (const dir of ['objects', 'refs']) fs.cpSync(path.join(cwd, '.git', dir), path.join(upstream, dir), { recursive: true });
  git('remote', 'add', 'origin', upstream);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('branch', '--set-upstream-to=origin/main');
  await check('main', 0, 0);
  git('commit', '--allow-empty', '-m', 'local');
  await check('main', 0, 1);
  for (const key of ['core.fsmonitor', 'filter.custom.clean', 'filter.custom.process', 'diff.external']) {
    git('config', key, 'echo called > helper-ran');
  }
  git('config', 'filter.custom.required', 'true');
  fs.writeFileSync(tracked, 'edited\n');
  await poll();
  assert.equal(statuses(events).length, 3);
  await check('main', 1, 1);
  assert.ok(!fs.existsSync(path.join(cwd, 'helper-ran')));
  fs.mkdirSync(path.join(cwd, 'nested'));
  for (const file of ['a', 'b']) fs.writeFileSync(path.join(cwd, 'nested', file), '');
  const current = await check('main', 3, 1);
  const late = Object.assign(new EventEmitter(), { writeHead() {}, write(data) {
    assert.deepEqual(statuses(JSON.parse(data.slice(6)).events), [current]);
  } });
  feed.connect({}, late);
  late.emit('close');
  assert.ok(!JSON.stringify([events, feed.history()]).includes(path.basename(root)));
  assert.doesNotMatch(JSON.stringify(events), /private\.txt|nested|upstream\.git/);
  git('branch', '-m', 'ghp_private/' + 'x'.repeat(90));
  await check('[masked]/' + 'x'.repeat(71), 3, 1);
  git('update-ref', '--no-deref', 'HEAD', 'HEAD');
  await check('detached', 3, null);
  const savedPath = process.env.PATH;
  try {
    process.env.PATH = root;
    await check(null);
  } finally { process.env.PATH = savedPath; }
  await check('detached', 3, null);
  fs.renameSync(path.join(cwd, '.git'), path.join(root, 'former.git'));
  await check(null);
  for (const [i, file] of transcripts.entries()) {
    fs.utimesSync(file, new Date(0), new Date(0));
    await poll();
    assert.equal(feed.chat(i ? 'second' : 'first'), undefined);
    assert.equal(statuses(feed.history().events).length, 1 - i);
  }
});

test('only followed local chats open, with a fresh folder check and a local POST', async t => {
  const { root, claude, codex, base, start, connect } = await fixture(t);
  const cwd = path.join(root, 'my project'), opened = path.join(root, 'opened');
  fs.mkdirSync(cwd);
  fs.appendFileSync(path.join(root, 'launcher.js'), `
module.exports.openChat = async target => {
  if (target.tool === 'codex') throw Error(target.cwd);
  fs.writeFileSync(path.join(__dirname, 'opened'), JSON.stringify(target));
};`);
  const one = '11111111-1111-1111-1111-111111111111', two = one.replace('1', '2'), exec = one.replace('1', '3');
  const transcript = path.join(claude, one + '.jsonl');
  fs.writeFileSync(transcript, line({ type: 'assistant' }));
  for (const [id, folder] of [['share', '\\\\host.invalid\\share'], ['network', '//host.invalid/share'], ['rel', 'work'], ['other', cwd]]) {
    fs.writeFileSync(path.join(claude, id + '.jsonl'), line({ type: 'assistant', cwd: folder }));
  }
  for (const id of [two, exec]) fs.writeFileSync(path.join(codex, id + '.jsonl'),
    line({ type: 'session_meta', payload: { id, cwd, source: id === exec ? 'exec' : 'cli' } }));
  await start();
  const url = base + '/api/station/chat';
  const post = (s, headers = { origin: base }) => fetch(url, { method: 'POST', headers, body: JSON.stringify({ s, cwd: root }) });
  assert.equal((await post(two)).status, 404);
  const { events, next } = await connect();
  const info = Object.fromEntries(events.filter(e => e.k === 'session').map(e => [e.s, e]));
  assert.equal(info[two].chat, 'chat');
  assert.equal(info[exec].chat, 'project');
  assert.equal(info.other.chat, 'project');
  for (const id of [one, 'share', 'network', 'rel']) assert.ok(!('chat' in info[id]));
  fs.appendFileSync(transcript, line({ type: 'assistant', cwd }));
  let update;
  do { update = await next(); } while (update.k !== 'session');
  assert.equal(update.s, one);
  assert.equal(update.chat, 'chat');
  assert.ok(!JSON.stringify([events, update]).includes(path.basename(root)));
  for (const headers of [{}, { origin: 'null' }, { origin: 'http://evil.example' }, { origin: base.slice(7) }]) {
    assert.equal((await post(one, headers)).status, 403);
  }
  const foreign = await new Promise((resolve, reject) => {
    http.request(url, { method: 'POST', headers: { host: 'evil.example', origin: base } }, res => {
      res.resume(); resolve(res.statusCode);
    }).on('error', reject).end(JSON.stringify({ s: one }));
  });
  assert.equal(foreign, 403);
  assert.equal((await fetch(url, { method: 'POST', headers: { origin: base }, body: '{' })).status, 400);
  assert.equal((await post('x'.repeat(2001))).status, 413);
  for (const id of ['unknown', 'share', 'network', 'rel', cwd, null, [one], {}]) assert.equal((await post(id)).status, 404);
  const failed = await post(two);
  assert.equal(failed.status, 500);
  assert.ok(!(await failed.text()).includes(path.basename(root)));
  assert.ok(!fs.existsSync(opened));
  assert.deepEqual(await (await post(one)).json(), { ok: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(opened)), { tool: 'claude', id: one, cwd: fs.realpathSync.native(cwd), chat: 'chat' });
  fs.rmdirSync(cwd);
  fs.writeFileSync(cwd, 'now a file');
  assert.equal((await post(one)).status, 404);
});

test('only files edited inside a followed project open, by opaque id and from this page', async t => {
  const { root, claude, base, start, connect } = await fixture(t);
  // Record instead of starting VS Code.
  fs.appendFileSync(path.join(root, 'launcher.js'), `\nmodule.exports.openFile = async f => fs.appendFileSync(path.join(__dirname, 'opened'), f + '\\n');\n`);
  const cwd = path.join(root, 'work'), outside = path.join(root, 'secret');
  for (const dir of [cwd, outside]) fs.mkdirSync(dir);
  const names = { ok: path.join(cwd, 'a b.js'), gone: path.join(cwd, 'gone.js'), out: path.join(outside, 'x.js'),
    link: path.join(cwd, 'linked/x.js'), env: path.join(cwd, 'linked/.env') };
  fs.writeFileSync(names.ok, 'x');
  fs.writeFileSync(names.out, 'x');
  fs.symlinkSync(outside, path.join(cwd, 'linked'), 'junction');
  fs.writeFileSync(path.join(claude, 'open.jsonl'), 'null\n7\n' + line({ type: 'assistant', cwd: '\\\\host.invalid\\share', message: {
    model: 'claude-opus-5-5', content: [tool('share', 'Edit', { file_path: '\\\\host.invalid\\share\\x.js', old_string: 'a', new_string: 'b' })] } }) + line({ type: 'assistant', cwd, message: { model: 'claude-opus-5-5',
    content: Object.entries(names).map(([id, file_path]) => tool(id, 'Edit', { file_path, old_string: 'a', new_string: 'b' })) } }));
  await start();
  const { events } = await connect();
  const edit = Object.fromEntries(events.filter(e => e.k === 'code').map(e => [e.id, e]));
  assert.equal(edit.ok.open, true);
  assert.equal(edit.out.open, undefined);
  assert.equal(edit.env, undefined);
  assert.equal(edit.share.open, undefined);
  for (const route of ['/events', '/events/station', '/events/station/history']) {
    const status = await new Promise((resolve, reject) => http.get(base + route, { headers: { host: 'evil.example' } }, res => { res.destroy(); resolve(res.statusCode); }).on('error', reject));
    assert.equal(status, 403, route);
  }
  assert.ok(!JSON.stringify(events).includes(JSON.stringify(root).slice(1, -1)));
  const post = (id, headers = { origin: base }) => fetch(base + '/api/station/open', { method: 'POST', headers, body: JSON.stringify({ id }) }).then(r => r.status);
  assert.equal(await post(edit.ok.fileId, {}), 403);
  assert.equal(await post(edit.ok.fileId, { origin: 'http://evil.example' }), 403);
  assert.equal(await post(edit.ok.fileId, { origin: 'null' }), 403);
  for (const id of [edit.gone.fileId, edit.out.fileId, edit.link.fileId, names.ok, '', null, {}]) assert.equal(await post(id), 404);
  assert.ok(!fs.existsSync(path.join(root, 'opened')));
  assert.equal(await post(edit.ok.fileId), 200);
  assert.equal(fs.readFileSync(path.join(root, 'opened'), 'utf8').trim(), fs.realpathSync.native(names.ok));
});

test('a shared file stays openable until its last editing session leaves', async t => {
  const {root,claude} = await fixture(t);
  t.mock.method(os,'homedir',()=>root);
  const {feed,poll,events} = localFeed(t);
  const file = path.join(root,'shared.js');
  fs.writeFileSync(file,'x');
  const write = id => {
    const transcript = path.join(claude,id+'.jsonl');
    fs.writeFileSync(transcript,line({type:'assistant',cwd:root,message:{content:[
      tool(id,'Edit',{file_path:file,new_string:'x'})
    ],stop_reason:'end_turn'}}));
    poll();
    return transcript;
  };
  const first = write('first'), second = write('second');
  const edits = events.filter(e=>e.k==='code');
  assert.deepEqual(edits.map(e=>e.s),['first','second']);
  const fileId = edits[0].fileId;
  assert.equal(edits[1].fileId,fileId);
  const expired = new Date(0);
  fs.utimesSync(second,expired,expired);
  poll();
  assert.equal(events.at(-1).k,'gone');
  assert.equal(events.at(-1).s,'second');
  assert.equal(feed.file(fileId),fs.realpathSync.native(file));
  fs.utimesSync(first,expired,expired);
  poll();
  assert.equal(feed.file(fileId),undefined);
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
  const url = base+'/events/station/history';
  assert.equal(await new Promise((resolve,reject)=>http.get(url,{headers:{Host:'foreign.test'}},r=>{
    resolve(r.statusCode); r.resume();
  }).on('error',reject)),403);
  assert.equal((await fetch(url,{method:'POST'})).status,405);
  const history = await (await fetch(url)).json();
  assert.doesNotMatch(JSON.stringify(history), /private|AKIA123|hidden value/);
  assert.equal(history.events.length,events.length);
  assert.ok(history.events.every(e=>e.at>=history.start && e.at<=history.end));
  assert.deepEqual(events.filter(e => e.k === 'session').map(e => e.project).sort(), ['mill', 'orbit']);
  assert.ok(events.some(e => e.k === 'usage' && e.s === 'one' && e.out === 7));
  assert.ok(events.some(e => e.k === 'cost' && e.usd > 0));
  assert.ok(events.some(e => e.k === 'limits' && e.who === 'codex' && e.five.used === 12 && e.week.used === 30));
  assert.ok(events.some(e => e.k === 'think' && e.ag === 'helper' && e.r === 1));
  assert.ok(events.some(e => e.k === 'agent' && e.ag === 'helper' && e.model === 'claude-opus-5-5'));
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
