const worlds = ['ironworks', 'grimm', 'kitchen', 'casebook', 'station'];

function localUrl(port, world) {
  if (!/^\d+$/.test(port) || +port < 1 || +port > 65535 || !worlds.includes(world)) return;
  return `http://localhost:${+port}/${world === 'ironworks' ? '' : world}`;
}

function activate(context, { commands, window } = require('vscode')) {
  async function open(port, world) {
    const url = localUrl(port, world);
    if (!url) return;
    try {
      await commands.executeCommand('workbench.action.browser.open', { url, reuseUrlFilter: url });
    } catch {
      await commands.executeCommand('simpleBrowser.show', url);
    }
  }
  context.subscriptions.push(window.registerUriHandler({
    handleUri(uri) {
      const query = new URLSearchParams(uri.query);
      if (uri.path !== '/open' || uri.fragment || [...query].length !== 2) return;
      return open(query.get('port'), query.get('world'));
    }
  }), commands.registerCommand('codevisualizers.open', async () => {
    const picked = await window.showQuickPick(worlds.map(world => ({
      label: world === 'station' ? 'The Station' : world[0].toUpperCase() + world.slice(1), world
    })), { placeHolder: 'Open a visualizer' });
    if (picked) await open(4747, picked.world);
  }));
}

module.exports = { activate, localUrl };
