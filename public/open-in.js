// Both settings panels read the server preference again when opened in another world.
export async function showOpenIn(root) {
  if (root.getAttribute('aria-busy') === 'true') return
  root.innerHTML = `<div role="group" aria-label="Open in">
    <button type="button" value="vscode">VS Code tab</button>
    <button type="button" value="browser">Browser</button>
  </div><small role="status"></small>`
  const buttons = root.querySelectorAll('button'), status = root.querySelector('small')
  async function request(open) {
    root.setAttribute('aria-busy','true')
    for (const button of buttons) button.disabled = true
    try {
      const res = await fetch('/api/open', open ? {
        method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({open})
      } : {cache:'no-store'})
      if (!res.ok) throw Error()
      const choice = await res.json()
      for (const button of buttons) button.setAttribute('aria-pressed',button.value === choice.open)
      status.textContent = open ? 'Saved for the next start.' : 'Applies to all worlds on the next start.'
    } catch {
      status.textContent = open ? 'Could not save. Try again.' : 'Could not load your choice.'
    } finally {
      root.setAttribute('aria-busy','false')
      for (const button of buttons) button.disabled = false
    }
  }
  for (const button of buttons) button.onclick = () => request(button.value)
  await request()
}
