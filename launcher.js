const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const run = require('node:util').promisify(execFile);
const { localUrl } = require('./tools/vscode');
const manifest = require('./tools/vscode/package.json');
const extension = manifest.publisher + '.' + manifest.name;
const windows = process.platform === 'win32';
const uuid = id => typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
const localPath = file => typeof file === 'string' && !file.includes('\0') &&
  (windows ? /^[a-z]:[\\/][^:]*$/i.test(file) : file.startsWith('/') && !/^[\\/]{2}/.test(file));
const config = path.join(os.homedir(), '.claude-orbit.json');
const valid = value => value === 'vscode' || value === 'browser';

function readConfig(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch (e) {
    if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e;
  }
  return {};
}
function saved(file = config) {
  const { open } = readConfig(file);
  return valid(open) ? open : null;
}
function save(open, file = config) {
  const data = { ...readConfig(file), open };
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, file);
}

async function ask() {
  const rl = require('node:readline/promises').createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question('Open visualizers in [1] Browser (default) or [2] VS Code tab? ');
    return /^(2|v|vscode|vs code)$/i.test(answer.trim()) ? 'vscode' : 'browser';
  } finally { rl.close(); }
}
async function choose(args, { stdin = process.stdin, stdout = process.stdout, file = config, question = ask } = {}) {
  if (args.includes('--no-open')) return 'none';
  const flag = args.find(a => a.startsWith('--open='))?.slice(7);
  if (valid(flag) || flag === 'none') return flag;
  const choice = saved(file);
  if (choice) return choice;
  if (!stdin.isTTY || !stdout.isTTY) return 'browser';
  const open = await question();
  try { save(open, file); } catch { console.warn('[ironworks] Could not save the opening preference.'); }
  return open;
}

// Windows ships code.cmd. Only fixed CLI arguments go through cmd, never a URL or a user path.
function code(args, cwd) {
  return windows ? run('cmd.exe', ['/d', '/c', 'code', ...args], { cwd, windowsHide: true })
    : run('code', args, { cwd });
}
async function installed() {
  const { stdout } = await code(['--list-extensions']);
  return stdout.toLowerCase().split(/\r?\n/).includes(extension);
}
function launch(url) {
  if (windows) return run('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true });
  return run(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
}
// Every separator and special character is encoded, and no shell sees the result.
function fileUrl(file) {
  if (!localPath(file)) return;
  const parts = (windows ? file.replace(/\\/g, '/') : file.slice(1)).split('/');
  return 'vscode://file/' + parts.map((p, i) => windows && !i ? p : encodeURIComponent(p)).join('/');
}
async function openFile(file, open = launch) {
  const url = fileUrl(file);
  if (!url) throw Error('Unsupported path');
  await open(url);
}
async function openChat({ tool, id, cwd, chat }, open = launch, wait = delay) {
  const folder = fileUrl(cwd);
  if (!folder || !['claude', 'codex'].includes(tool) || !['chat', 'project'].includes(chat) ||
      (chat === 'chat' && !uuid(id))) throw Error('Unsupported chat');
  await open(folder.endsWith('/') ? folder : folder + '/');
  if (chat === 'project') return;
  await wait(2000);
  await open(tool === 'claude' ? 'vscode://anthropic.claude-code/open?session=' + id : 'vscode://openai.chatgpt/local/' + id);
}
async function openPage(args, port, { check = installed, open = launch, warn = console.warn } = {}) {
  const mode = await choose(args).catch(() => 'browser');
  if (mode === 'none') return;
  const world = ['station', 'grimm', 'kitchen'].find(w => args.includes('--' + w)) || 'ironworks';
  const url = localUrl(port, world);
  if (!url) return;
  if (mode === 'vscode') {
    try {
      if (await check()) {
        await open(`vscode://${extension}/open?port=${port}&world=${world}`);
        return;
      }
    } catch {} // missing CLI or URI handler
    warn('[ironworks] VS Code or CodeVisualizers unavailable. Run node server.js --install-vscode. Opening browser.');
  }
  try { await open(url); } catch { warn('[ironworks] Open ' + url + ' in your browser.'); }
}

// The CLI installs a local VSIX (a ZIP archive), not an unpacked directory.
async function install(cli = code) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'codevisualizers-'));
  try {
    fs.mkdirSync(path.join(cwd, 'extension'));
    for (const file of ['package.json', 'extension.js']) {
      fs.copyFileSync(path.join(__dirname, 'tools/vscode', file), path.join(cwd, 'extension', file));
    }
    fs.writeFileSync(path.join(cwd, 'extension.vsixmanifest'), `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata><Identity Language="en-US" Id="${manifest.name}" Version="${manifest.version}" Publisher="${manifest.publisher}"/>
    <DisplayName>${manifest.displayName}</DisplayName><Description>Open local visualizers</Description>
    <Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="${manifest.engines.vscode}"/></Properties></Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/><Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/></Assets>
</PackageManifest>`);
    fs.writeFileSync(path.join(cwd, '[Content_Types].xml'), `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json"/><Default Extension="js" ContentType="text/javascript"/>
  <Default Extension="vsixmanifest" ContentType="text/xml"/></Types>`);
    const files = ['extension.vsixmanifest', '[Content_Types].xml', 'extension'];
    const options = { cwd, windowsHide: true, stdio: 'inherit' };
    const archive = windows
      ? spawn(path.join(process.env.SystemRoot, 'System32/tar.exe'), ['-c', '--format', 'zip', '-f', 'visualizers.vsix', ...files], options)
      : spawn('zip', ['-qr', 'visualizers.vsix', ...files], options);
    const [status] = await once(archive, 'exit');
    if (status !== 0) throw Error('Could not package the extension.');
    const { stdout } = await cli(['--install-extension', 'visualizers.vsix'], cwd);
    console.log(stdout.trim());
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

module.exports = { choose, openPage, openFile, openChat, localPath, uuid, saved, save, valid, install };
