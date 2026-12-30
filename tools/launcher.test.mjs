import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import launcher from '../launcher.js';
import extension from './vscode/extension.js';

test('no-open, explicit flag, saved choice, interactive question, browser', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-launch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, '.claude-orbit.json');
  let asked = 0;
  const tty = { isTTY: true };
  const opts = { file, stdin: tty, stdout: tty, question: () => { asked++; return 'vscode'; } };
  for (const pipe of [{ stdin: {} }, { stdout: {} }]) {
    assert.equal(await launcher.choose([], { ...opts, ...pipe }), 'browser');
    assert.ok(!fs.existsSync(file));
  }
  for (const bad of ['{broken','null','[]','{"open":"none"}']) {
    fs.writeFileSync(file, bad);
    assert.equal(launcher.saved(file), null);
  }
  fs.writeFileSync(file, '{broken');
  assert.equal(await launcher.choose(['--open=none'], opts), 'none');
  assert.equal(await launcher.choose(['--open=browser'], opts), 'browser');
  assert.equal(asked, 0);
  assert.equal(await launcher.choose([], opts), 'vscode');
  assert.equal(await launcher.choose([], opts), 'vscode');
  assert.equal(await launcher.choose([], { ...opts, stdin: {} }), 'vscode');
  assert.equal(await launcher.choose(['--open=browser'], opts), 'browser');
  assert.equal(await launcher.choose(['--no-open','--open=vscode'], opts), 'none');
  assert.equal(launcher.saved(file), 'vscode');
  assert.equal(asked, 1);
});

test('VS Code and browser target the same four local worlds', async () => {
  for (const world of ['ironworks','station','grimm','kitchen']) {
    const opened = [];
    const hooks = { check: () => true, open: url => opened.push(url) };
    const args = world === 'ironworks' ? [] : ['--' + world];
    await launcher.openPage([...args,'--open=vscode'], 5178, hooks);
    await launcher.openPage([...args,'--open=browser'], 5178, hooks);
    await launcher.openPage([...args,'--no-open'], 5178, hooks);
    assert.deepEqual(opened, [
      'vscode://blazar70.codevisualizers/open?port=5178&world=' + world,
      'http://localhost:5178/' + (world === 'ironworks' ? '' : world)
    ]);
  }
});

test('a file opens through an encoded VS Code address', async () => {
  const win = process.platform === 'win32', opened = [], open = url => opened.push(url);
  await launcher.openFile(win ? 'C:\\my work\\a&b "%PATH%", #1.js'.replaceAll('"', "'") : '/my work/a&b.js', open);
  assert.deepEqual(opened, [win ? "vscode://file/C:/my%20work/a%26b%20'%25PATH%25'%2C%20%231.js" : 'vscode://file/my%20work/a%26b.js']);
  for (const bad of win ? ['\\\\host\\share\\a.js', 'C:\\a.js:stream', 'a.js'] : ['a.js']) await assert.rejects(launcher.openFile(bad, open));
  assert.equal(opened.length, 1);
});

test('openChat opens the encoded folder first, then the matching extension after a pause', async () => {
  const win = process.platform === 'win32', id = '12345678-90ab-cdef-1234-567890abcdef';
  const cwd = win ? 'C:\\my work\\a&b#1' : '/my work/a&b#1';
  const folder = 'vscode://file/' + (win ? 'C:/' : '') + 'my%20work/a%26b%231/';
  const calls = [], open = url => calls.push(url), wait = ms => calls.push(ms);
  for (const [tool, url] of [['claude', 'vscode://anthropic.claude-code/open?session='], ['codex', 'vscode://openai.chatgpt/local/']]) {
    await launcher.openChat({ tool, id, cwd, chat: 'chat' }, open, wait);
    assert.deepEqual(calls.splice(0), [folder, 2000, url + id]);
  }
  await launcher.openChat({ tool: 'codex', id: 'exec', cwd: cwd + path.sep, chat: 'project' }, open, wait);
  assert.deepEqual(calls.splice(0), [folder]);
  const good = { tool: 'claude', id, cwd, chat: 'chat' };
  for (const bad of ['', id + '&x=y', id + '\n', id.replace('-', 'a'), 'a'.repeat(36), [id], null]) {
    await assert.rejects(launcher.openChat({ ...good, id: bad }, open, wait));
  }
  for (const bad of [{ tool: 'other' }, { chat: 'other' }, { cwd: 'relative' }, { cwd: '//host/share' }, { cwd: '\\\\host\\share' }]) {
    await assert.rejects(launcher.openChat({ ...good, ...bad }, open, wait));
  }
  assert.deepEqual(calls, []);
});

test('missing CLI, extension or URI handler warns once and opens browser', async () => {
  for (const check of [() => { throw Error('ENOENT'); }, () => false, () => true]) {
    const warnings = [], opened = [];
    await launcher.openPage(['--station','--open=vscode'], 5178, {
      check, warn: message => warnings.push(message),
      open(url) {
        if (url.startsWith('vscode:')) throw Error('no handler');
        opened.push(url);
      }
    });
    assert.deepEqual(opened, ['http://localhost:5178/station']);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /node server\.js --install-vscode/);
  }
});

test('URI and palette accept only a local world, reuse a tab and fall back to Simple Browser', async () => {
  let handler, picker, fail = false;
  const calls = [];
  extension.activate({ subscriptions: [] }, {
    window: {
      registerUriHandler(value) { handler = value; },
      showQuickPick(items) {
        assert.equal(items.find(item => item.world === 'station').label, 'The Station');
        return items.find(item => item.world === 'grimm');
      }
    },
    commands: {
      registerCommand(id, fn) { assert.equal(id, 'codevisualizers.open'); picker = fn; },
      executeCommand(id, arg) {
        calls.push([id, arg]);
        if (fail && id !== 'simpleBrowser.show') throw Error('missing');
      }
    }
  });
  const handle = (query, path = '/open') => handler.handleUri({ path, query });
  for (const port of ['0','65536','-1','12.5','1e3','0x20','', ' 22','2%0A','8;echo']) {
    await handle('port=' + port + '&world=station');
  }
  for (const world of ['','../station','http://example.org','__proto__','kitchen&url=http://example.org','grimm&world=station']) {
    await handle('port=5178&world=' + world);
  }
  await handle('port=5178&world=station', '/other');
  await handle('url=http://example.org&world=station');
  assert.equal(calls.length, 0);
  await handle('port=1&world=station');
  const url = 'http://localhost:1/station';
  assert.deepEqual(calls.pop(), ['workbench.action.browser.open', { url, reuseUrlFilter: url }]);
  fail = true;
  await handle('port=65535&world=ironworks');
  assert.deepEqual(calls.pop(), ['simpleBrowser.show','http://localhost:65535/']);
  await picker();
  assert.deepEqual(calls.pop(), ['simpleBrowser.show','http://localhost:4747/grimm']);
});

test('explicit installation hands the CLI a temporary local extension archive', async () => {
  let archive;
  await launcher.install((args, cwd) => {
    assert.deepEqual(args, ['--install-extension', 'visualizers.vsix']);
    archive = path.join(cwd, args[1]);
    const zip = fs.readFileSync(archive);
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    for (const file of ['extension/package.json','extension/extension.js','extension.vsixmanifest','[Content_Types].xml']) {
      assert.ok(zip.includes(file), file);
    }
    return { stdout: 'Local archive checked' };
  });
  assert.ok(archive && !fs.existsSync(archive));
});
