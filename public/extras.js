// Shared tools for all three scenes: alerts, budget, usage forecast, session picker, replay, wallpaper mode. No model calls.
import { ChatActivity, chatAdvice, chatBlock } from './chat-size.js';

(() => {
  const params = new URLSearchParams(location.search), replayId = params.get('replay'), demo = params.has('demo');
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('extras-' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('extras-' + k, JSON.stringify(v)); } catch {} } };
  const css = document.createElement('style');
  const accent = location.pathname.startsWith('/grimm') ? '#d8d2c4' : location.pathname.startsWith('/kitchen') ? '#f0b04a' : '#ff8a5c';
  css.textContent = `#xt{--a:${accent};position:fixed;z-index:9;right:0;top:46%;transform:translateY(-50%);display:flex;align-items:center;font:12px/1.4 ui-monospace,Consolas,monospace;color:#eceaf2}
  #xt *{box-sizing:border-box}#xt [hidden]{display:none!important}#xt button,#xt select,#xt input{font:inherit;color:inherit}#xt button{cursor:pointer}#xt :focus-visible{outline:2px solid var(--a);outline-offset:2px}
  #xtTab{writing-mode:vertical-rl;letter-spacing:.14em;font-size:11px!important;padding:14px 6px;background:rgba(14,13,20,.9);border:1px solid rgba(255,255,255,.16);border-right:0;border-radius:6px 0 0 6px;transition:background-color .15s,color .15s}#xtTab:hover,#xtTab[aria-expanded=true]{background:var(--a);color:#14121a}
  #xtBody{width:276px;max-width:calc(100vw - 48px);max-height:88vh;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--a) #211f2b;background:rgba(14,13,20,.96);border:1px solid rgba(255,255,255,.16);border-right:0;border-radius:8px 0 0 8px;padding:4px 16px 12px;box-shadow:0 12px 40px rgba(0,0,0,.45)}
  #xtBrief{display:inline-block;position:relative;margin-inline-start:12px;padding-block-end:6px;letter-spacing:normal;white-space:nowrap}
  #xtBrief:after{content:'';position:absolute;inset:auto auto 0 0;width:3px;height:100%;background:linear-gradient(var(--a) var(--fill),#46424e var(--fill));border-radius:3px}
  #xtTab:is(:hover,[aria-expanded=true]) #xtBrief:after{background:linear-gradient(#14121a var(--fill),#14121a44 var(--fill))}
  #xtChat .chatProject{overflow-wrap:anywhere}#xtChat .chatTrack{height:5px;background:#353240;border-radius:3px;overflow:hidden}
  #xtChat i{display:block;height:100%;background:var(--a)}#xtChat strong{color:var(--a)}#xtChat .chatNote{font-size:11px;color:#c2bfcc}
  body:has(#xtBrief:not([hidden])) :is(#rcol, #tr, #legend){right:44px}
  @media(max-width:900px){body:has(#xtBrief:not([hidden])) #tl{max-width:calc(100vw - 58px)}}
  @media(min-width:1280px){
    #xt:has(#xtTab[aria-expanded=true]){right:calc(50vw - 160px);top:50%}
    #xtBody{max-height:calc(100vh - 276px);border-right:1px solid #ffffff29;border-radius:8px}
  }
  @media(max-width:899px){
    #xt:has(#xtTab[aria-expanded=true]){top:var(--tools-top);left:12px;right:auto;transform:none;align-items:flex-start}
    #xtBody{max-height:var(--tools-height);max-width:var(--tools-width);border-right:1px solid #ffffff29;border-radius:8px}
  }
  #xtBody section{padding:12px 0;display:grid;gap:9px}#xtBody section+section{border-top:1px solid rgba(255,255,255,.1)}#xtBody h2{margin:0;font:inherit;font-size:11px;color:var(--a)}
  .xtRow{display:flex;gap:10px;align-items:center;justify-content:space-between;min-height:24px}.xtRow small,#xtFc,#xtCost{color:#aaa6b8;font-size:11px}.xtRow small{display:block}#xtBody a{color:var(--a);text-underline-offset:3px}
  #xtBody select,#xtBody input{background:#211f2b;border:1px solid rgba(255,255,255,.2);border-radius:4px;padding:5px 7px}#xtBody select{width:100%}#xtBody input{width:78px;text-align:right}
  .xtSw{flex:none;position:relative;width:36px;height:20px;padding:0;border:0;border-radius:10px;background:#474354;transition:background-color .15s}.xtSw::after{content:'';position:absolute;left:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .15s}.xtSw[aria-checked=true]{background:var(--a)}.xtSw[aria-checked=true]::after{transform:translateX(16px);background:#14121a}
  .xtMeter{height:5px;border-radius:3px;background:#2b2836;overflow:hidden}.xtMeter i{display:block;height:100%;width:0;background:var(--a);transition:width .3s}.xtMeter.over i{background:#ff4d5e}
  .xtBtn{background:#211f2b;border:1px solid rgba(255,255,255,.2);border-radius:4px;padding:5px 10px}.xtBtn:hover{background:#302d3d}.xtBtn kbd{font:inherit;color:var(--a)}
  #xtTip{position:fixed;z-index:9;left:50%;bottom:28px;transform:translateX(-50%);background:rgba(14,13,20,.92);color:#eceaf2;border-radius:6px;padding:8px 14px;font:12px ui-monospace,Consolas,monospace;pointer-events:none;transition:opacity .5s}
  #xtOpen button{background:#211f2b;border:1px solid #514d60;border-radius:4px;padding:5px 9px}#xtOpen button:hover{border-color:var(--a)}#xtOpen button[aria-pressed=true]{background:var(--a);color:#14121a}#xtOpen small{display:block;margin-top:5px;color:#aaa6b8}
  @media (prefers-reduced-motion:reduce){#xt *,#xt *::after,#xtTip{transition:none!important}}
  #xtReplay{position:fixed;z-index:9;left:50%;top:14px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;background:rgba(12,12,14,.93);border:1px solid #444;padding:5px 9px;font:12px ui-monospace,Consolas,monospace;color:#eee}#xtReplay button{font:inherit;color:#eee;background:#1b1b1e;border:1px solid #555;padding:2px 7px;cursor:pointer}#xtReplay button[aria-pressed=true]{background:#c8623c}#xtBar{width:150px;height:6px;background:#333}#xtBar i{display:block;height:100%;width:0;background:#e8a84a}
  body.kiosk .hud,body.kiosk #tl,body.kiosk #tr,body.kiosk #xt{display:none!important}`;
  document.head.append(css);
  const el = document.createElement('div'); el.id = 'xt';
  const toggle = (id, text, hint) => `<div class="xtRow"><span id="${id}L">${text}<small>${hint}</small></span><button id="${id}" class="xtSw" type="button" role="switch" aria-checked="false" aria-labelledby="${id}L"></button></div>`;
  el.innerHTML = `<button id="xtTab" type="button" aria-expanded="false" aria-controls="xtBody">TOOLS<span id="xtBrief" hidden></span></button><div id="xtBody" role="region" aria-label="Tools" hidden>
    <section id="xtChat" hidden></section>
    <section><h2>Session</h2><select id="xtSess" aria-label="Session to follow"><option value="">Newest session (automatic)</option></select>
      <a href="/casebook" target="_blank" rel="noopener">Past sessions and replays</a></section>
    <section><h2>Open in</h2><div id="xtOpen"></div></section>
    <section><h2>Alerts</h2>${toggle('xtAlert', 'Desktop alerts', 'when Claude finishes or gets stuck')}${toggle('xtChime', 'Chime', 'a sound with each alert')}</section>
    <section><h2>Spending</h2><div class="xtRow"><label for="xtBudget">Budget per session, $</label><input id="xtBudget" type="number" min="0" step="0.5" placeholder="none"></div>
      <div id="xtBudM" class="xtMeter" hidden><i></i></div><div id="xtCost">No cost reported yet</div></section>
    <section><h2>5-hour limit</h2><div id="xtUseM" class="xtMeter" hidden><i></i></div><div id="xtFc" role="status">Waiting for usage data</div></section>
    <section><div class="xtRow"><span>Wallpaper mode</span><button id="xtHide" class="xtBtn" type="button">Hide panels <kbd>H</kbd></button></div></section></div>`;
  document.body.append(el);
  const $ = s => document.querySelector(s), S = { alert: store.get('alert', false), chime: store.get('chime', false), budget: store.get('budget', 0) };
  // On small screens the ticket can grow, and Ironworks puts its stats
  // beside the feed. Fit the open drawer into the space between the cards.
  function fitTools() {
    if ($('#xtBody').hidden || innerWidth >= 900) return;
    const top = Math.ceil($('#tl').getBoundingClientRect().bottom) + 10;
    const bottom = ($('#feed') || $('#now')).getBoundingClientRect().top - 10;
    const right = $('#tr').getBoundingClientRect().left || innerWidth;
    el.style.setProperty('--tools-top', top + 'px');
    el.style.setProperty('--tools-height', Math.max(120, bottom - top) + 'px');
    el.style.setProperty('--tools-width', Math.min(innerWidth - 64, Math.max(180, right - 64)) + 'px');
  }
  const cards = new ResizeObserver(fitTools);
  for (const card of document.querySelectorAll('#tl,#tr,#feed,#now')) cards.observe(card);
  addEventListener('resize', fitTools);
  const show = on => {
    $('#xtBody').hidden = !on; $('#xtTab').setAttribute('aria-expanded', String(on));
    if (on) {
      fitTools();
      loadSessions();
      import('/open-in.js').then(m => m.showOpenIn($('#xtOpen'))).catch(() => { $('#xtOpen').textContent = 'Settings unavailable.'; });
    }
  };
  $('#xtTab').onclick = () => show($('#xtBody').hidden);
  addEventListener('pointerdown', e => { if (!$('#xtBody').hidden && !el.contains(e.target)) show(false); });
  el.addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName)) e.stopPropagation(); /* typing a number here must not switch cameras */ if (e.key === 'Escape' && !$('#xtBody').hidden) { e.stopPropagation(); show(false); $('#xtTab').focus(); } });
  const meter = (id, part) => { const m = $(id); m.hidden = part == null; if (part != null) { m.firstElementChild.style.width = Math.min(100, part * 100) + '%'; m.classList.toggle('over', part >= 1); } };
  let cost = null; const money = () => { meter('#xtBudM', S.budget && cost != null ? cost / S.budget : null); $('#xtCost').textContent = cost == null ? 'No cost reported yet' : `$${cost.toFixed(2)} spent` + (S.budget ? cost >= S.budget ? `, $${(cost - S.budget).toFixed(2)} over` : `, $${(S.budget - cost).toFixed(2)} left` : ''); };
  const paint = () => { for (const [id, on] of [['#xtAlert', S.alert], ['#xtChime', S.chime]]) $(id).setAttribute('aria-checked', String(on)); }; paint();
  $('#xtBudget').value = S.budget || '';
  $('#xtBudget').onchange = e => { S.budget = Math.max(0, +e.target.value || 0); store.set('budget', S.budget); budgetHit = false; money(); };
  $('#xtAlert').onclick = async () => { if (!S.alert && 'Notification' in window && Notification.permission !== 'granted') { if (await Notification.requestPermission() !== 'granted') return alert('Desktop alerts are blocked for this page in the browser settings.'); } S.alert = !S.alert; store.set('alert', S.alert); paint(); };
  let ac; const wake = () => { ac ??= new AudioContext(); ac.resume(); };
  $('#xtChime').onclick = () => { S.chime = !S.chime; store.set('chime', S.chime); paint(); if (S.chime) { wake(); chime(); } };
  if (S.chime) for (const t of ['pointerdown', 'keydown']) addEventListener(t, wake, { once: true }); // browsers allow sound only after the first click or key, also when the chime was left on last time
  function chime() { if (!S.chime || !ac) return; [523, 784].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .16; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .4); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .42); }); }
  function shout(title, body) { chime(); if (S.alert && 'Notification' in window && Notification.permission === 'granted') new Notification(title, { body: String(body || '').slice(0, 120), icon: location.pathname.startsWith('/grimm') ? '/grimm.ico' : '/favicon.ico', tag: title }); }
  let tip; function kiosk() {
    const on = document.body.classList.toggle('kiosk'); tip?.remove(); if (!on) return; show(false);
    const t = tip = document.createElement('div'); t.id = 'xtTip'; t.textContent = 'Press H to bring the panels back'; document.body.append(t); setTimeout(() => { t.style.opacity = 0; }, 2500); setTimeout(() => t.remove(), 3100);
  }
  $('#xtHide').onclick = kiosk;
  addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey) kiosk(); });
  if (params.has('kiosk')) document.body.classList.add('kiosk');

  // ---- session picker
  async function loadSessions() {
    try {
      const d = await (await fetch('/api/sessions')).json(), sel = $('#xtSess'); sel.length = 1;
      d.rows.slice(0, 15).forEach(r => { const o = document.createElement('option'); o.value = r.id; o.textContent = `${r.project || '?'}: ${(r.title || r.id).slice(0, 40)}`; sel.append(o); });
      if (d.followed) sel.value = d.followed;
    } catch {}
  }
  $('#xtSess').onchange = e => fetch('/api/follow', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: e.target.value || null }) });

  // ---- how long the 5-hour window will last at this pace
  function forecast(samples, now) {
    const last = samples[samples.length - 1]; if (!last) return null;
    const first = samples.find(s => last.t - s.t >= 10 * 60e3 && s.resets === last.resets); if (!first || last.used <= first.used) return { used: last.used };
    const perMs = (last.used - first.used) / (last.t - first.t); return { used: last.used, out: now + (100 - last.used) / perMs, resets: last.resets ? Date.parse(last.resets) : null };
  }
  { const t0 = Date.parse('2026-01-01T00:00:00Z'), f = forecast([{ t: t0, used: 10, resets: 'r' }, { t: t0 + 20 * 60e3, used: 20, resets: 'r' }], t0 + 20 * 60e3); console.assert(Math.abs(f.out - (t0 + 180 * 60e3)) < 1000, 'forecast'); }
  let samples = store.get('samples', []);
  function onLimits(ev) {
    if (!ev.five) return;
    const t = Date.now(); if (samples.length && samples[samples.length - 1].resets !== ev.five.resets) samples = [];
    if (!samples.length || t - samples[samples.length - 1].t > 50000) { samples.push({ t, used: ev.five.used, resets: ev.five.resets }); samples = samples.slice(-400); store.set('samples', samples); }
    const f = forecast(samples, t), hm = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (!f) return; meter('#xtUseM', f.used / 100); const u = `${Math.round(f.used)}% used`;
    $('#xtFc').textContent = !f.out ? `${u}, too early for a forecast` : f.resets && f.out > f.resets ? `${u}. At this pace it lasts past the ${hm(f.resets)} reset` : `${u}. At this pace it runs out about ${hm(f.out)}`;
  }

  // ---- watching the live session
  let activity = new ChatActivity(), context, project;
  function updateChat(ev) {
    if (ev.k === 'reset' || ev.k === 'batch') {
      activity = new ChatActivity();
      context = project = null;
    }
    for (const e of ev.k === 'batch' ? ev.events : [ev]) {
      if (e.k === 'context') context = e;
      if (e.k === 'project') project = e.name;
      activity.ingest(e);
    }
    const advice = context ? chatAdvice(context, activity) : {
      text: 'Waiting for usage', title: 'Waiting for chat size', percent: '—', size: 'No usage data', fill: 0, level: 0
    };
    const brief = $('#xtBrief');
    brief.hidden = false;
    brief.textContent = advice.percent + ' · ' + advice.text;
    brief.style.setProperty('--fill', Math.min(100, advice.fill * 100) + '%');
    brief.title = advice.title;
    chatBlock($('#xtChat'), project || context?.s || '', advice);
  }
  if (!params.has('replay')) updateChat({ k: 'batch', events: demo ? [
    { k: 'project', name: 'star-chart' }, { k: 'context', used: 196000, limit: 370000, learned: true }, { k: 'end' }
  ] : [] });
  let budgetHit = false; const base = document.title, running = new Map(); let warned = new Set(), bg = 0, title = '';
  const setTab = s => { document.title = s ? `${s} · ${base}` : base; };
  function onEvent(ev) {
    updateChat(ev);
    if (ev.k === 'cost') { cost = ev.usd; money(); } else if (ev.k === 'reset') { cost = null; money(); }
    if (ev.k === 'limits') return onLimits(ev);
    if (ev.k === 'batch') { for (const e of ev.events) { if (e.k === 'title') title = e.text; if (e.k === 'cost') { cost = e.usd; money(); } if (e.k === 'cost' && S.budget && e.usd >= S.budget) budgetHit = true; } return; }
    if (ev.k === 'reset') { running.clear(); warned.clear(); bg = 0; budgetHit = false; return; }
    if (ev.r) { if (ev.k === 'title') title = ev.text; return; }
    if (ev.k === 'title') title = ev.text;
    if (ev.k === 'cost' && S.budget && ev.usd >= S.budget && !budgetHit) { budgetHit = true; shout(`Budget reached: $${ev.usd.toFixed(2)}`, title); }
    if (ev.k === 'tool' && !ev.ag) { running.set(ev.id, ev); setTab('● ' + (ev.label || ev.cat).slice(0, 28)); }
    if (ev.k === 'result') running.delete(ev.id);
    if (ev.k === 'bg') bg++;
    if (ev.k === 'bgdone') { bg = Math.max(0, bg - 1); shout(ev.status === 'failed' ? 'Background job failed' : 'Background job finished', title); }
    if (ev.k === 'prompt') { setTab('● on it'); warned.clear(); }
    if (ev.k === 'end') { running.clear(); setTab(bg ? '… waiting on a job' : '✓ done'); if (!bg) shout('Claude finished', title); }
  }
  setInterval(() => { for (const [id, e] of running) if (Date.now() - e.t > 3 * 60e3 && !warned.has(id)) { warned.add(id); shout('Still running after 3 minutes', e.label); } }, 15000);
  if (!params.has('replay') && !demo) { const es = new EventSource('/events'); es.onmessage = m => { try { onEvent(JSON.parse(m.data)); } catch {} }; }

  // ---- replay any past session, fed straight into the scene
  if (replayId) {
    const bar = document.createElement('div'); bar.id = 'xtReplay'; bar.innerHTML = `<span>REPLAY</span><div id="xtBar"><i></i></div><span id="xtPos"></span><button id="xtPause" type="button">pause</button>${[2, 8, 30].map(s => `<button type="button" data-s="${s}" aria-pressed="${s === 8}">${s}×</button>`).join('')}<a href="${location.pathname}" style="color:#e8a84a">live</a>`; document.body.append(bar);
    let speed = 8, paused = false, i = 0, evs = [];
    bar.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { speed = +b.dataset.s; bar.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }; });
    $('#xtPause').onclick = () => { paused = !paused; $('#xtPause').textContent = paused ? 'play' : 'pause'; };
    const step = () => {
      if (paused) return setTimeout(step, 200);
      if (i >= evs.length) { $('#xtPos').textContent = 'finished'; return; }
      const e = evs[i++], next = evs[i]; window.__feed({ ...e, t: Date.now() });
      $('#xtBar i').style.width = (i / evs.length * 100) + '%'; $('#xtPos').textContent = `${i} / ${evs.length}`;
      setTimeout(step, next ? Math.max(30, Math.min(2500, (next.t - e.t) / speed)) : 0); // long silences are cut short, nobody wants to watch a coffee break
    };
    fetch('/api/replay?id=' + encodeURIComponent(replayId)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => { evs = d; const wait = () => window.__feed ? (window.__feed({ k: 'reset', session: replayId, t: Date.now() }), step()) : setTimeout(wait, 100); wait(); }).catch(() => { $('#xtPos').textContent = 'session not found'; });
  }
})();
