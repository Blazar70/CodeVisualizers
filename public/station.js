import { W, H, rooms, links } from './station-map.js'
import { Station, elapsed, name, needsUser, shouldAlert } from './station-state.js'
import { renderer, paint } from './station-art.js'
import { frameMeter, fuel } from './station-light.js'
import { demo } from './station-demo.js'
import { chatBlock } from './chat-size.js'

const $ = id => document.getElementById(id)
const world = new Station(), screen = $('world'), draw = renderer(screen)
const compact = matchMedia('(max-width:899px)'), reduced = matchMedia('(prefers-reduced-motion: reduce)')
const params = new URLSearchParams(location.search)
const cam = {x:W/2,y:H/2,z:1}
const panels = {}, dialog = document.querySelector('dialog')
let follow, drag, pointer, hover, overReactor, selected, fitScale, lastEdit, demoNext, feed, retry, ready=false
let dirty=true, lastRevision=-1, lastSecond=-1
function node(tag,parent,cls,text) {
  const el=document.createElement(tag)
  if (cls) el.className=cls
  if (text!=null) el.textContent=text
  parent.append(el)
  return el
}
function icon(button,path) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg')
  const p=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 20 20')
  svg.setAttribute('aria-hidden','true')
  p.setAttribute('d',path)
  svg.append(p)
  button.append(svg)
}
function openPanel(panel,open) {
  if (compact.matches && open) for (const other of Object.values(panels)) if (other!==panel) openPanel(other,false)
  panel.section.classList.toggle('open',open)
  panel.tab.setAttribute('aria-expanded',open)
}
for (const [title,path] of [
  ['Agents','M3 6h14v10H3zM10 2v4M6 10h2m4 0h2M6 13h8'],
  ['Processes','M1 10h4l3-7 4 14 3-7h4'],
  ['Code','m6 5-5 5 5 5m8-10 5 5-5 5M12 2l-4 16'],
  ['Limits','M2 4h16v4H2zM2 12h16v4H2zM6 4v4m6 4v4']
]) {
  const id=title.toLowerCase(), section=node('section',document.querySelector('aside'))
  section.id=id
  const heading=node('div',section,'heading'), tab=node('button',heading,'tab')
  icon(tab,path)
  node('span',tab,null,title)
  const count=node('small',tab), body=node('div',section,'content')
  body.id=id+'Body'
  tab.setAttribute('aria-controls',body.id)
  const panel=panels[id]={section,tab,count,body}
  tab.onclick=()=>openPanel(panel,!section.classList.contains('open'))
  if (id==='code') {
    const button=node('button',heading,'expand')
    button.setAttribute('aria-label','Expand code')
    icon(button,'M11 3h6v6m0-6-6 6M3 11v6h6m-6 0 6-6')
    button.onclick=()=>{ dialog.append(body); dialog.showModal() }
    dialog.querySelector('button').onclick=()=>dialog.close()
    dialog.onclose=()=>section.append(body)
  }
  openPanel(panel,!compact.matches)
}
compact.onchange=()=>Object.values(panels).forEach(p=>openPanel(p,!compact.matches))

const owner = a => name(a)+' · '+a.session.project
const tokens = n => (n || 0).toLocaleString('en-US')+' tokens'
const cost = usd => !usd ? 'Cost unknown' : usd<.005 ? '<$0.01' : '$'+usd.toFixed(2)
for (const event of ['pointerleave','focusout']) panels.agents.body.addEventListener(event,()=>{lastSecond=-1})
function agents(now) {
  const {body}=panels.agents
  const old=new Map([...body.children].map(el=>[el.dataset.id,el]))
  const sort=!body.matches(':hover, :focus-within'), failed=world.failedOwners
  let i=0
  for (const a of world.orderedCrew(failed)) {
    let row=old.get(a.id)
    if (!row) {
      row=node('button',body,'row')
      row.dataset.id=a.id
      node('i',row,'dot')
      const data=node('div',row,'data')
      node('span',data)
      const meta=node('div',data,'sessionMeta')
      node('span',meta,'sessionTitle')
      node('span',meta,'sub usage')
      const status=node('div',data,'agentStatus')
      node('span',status,'sub')
      const chat=node('div',status,'chatRow')
      node('i',node('div',chat,'chatTrack'))
      node('span',chat)
      node('time',row)
      row.onclick=()=>track(a.id)
    }
    old.delete(a.id)
    if (sort && body.children[i]!==row) body.insertBefore(row,body.children[i])
    i++
    const [dot,data,time]=row.children
    dot.style.color=paint(a)
    const s=a.session, [ident,meta,status]=data.children, [title,usage]=meta.children
    const [task,chat]=status.children
    const advice=a.ag==null && s.advice
    chat.hidden=!advice
    if (advice) {
      chat.dataset.level=advice.level
      chat.firstChild.firstChild.style.width=Math.min(100,advice.fill*100)+'%'
      chat.lastChild.textContent=advice.level ? advice.text : ''
      chat.title=advice.text+' · '+advice.title
      chat.setAttribute('aria-label',chat.title)
    }
    meta.hidden=a.ag!=null
    ident.textContent=owner(a)
    title.textContent=a.ag==null ? s.title || '' : ''
    task.textContent=(failed.has(a.id) && !a.ask?'Failed · ':'')+a.task
    task.classList.toggle('hot',a.ask || failed.has(a.id))
    usage.textContent=a.ag==null ? tokens(s.out)+(s.tool==='claude'?' · '+cost(s.usd):'')+(s.partial?' since opened':'') : ''
    time.textContent=elapsed(now-a.since)
    row.title=[ident.textContent+' — '+task.textContent,title.textContent,usage.textContent,advice && chat.title,a.cmd].filter(Boolean).join('\n')
    row.setAttribute('aria-pressed',a.id===follow)
  }
  for (const el of old.values()) el.remove()
  if (!world.crew.size) node('p',body,'muted','No agents on board')
}
function selectProcess(p) {
  selected=p
  world.clear(p)
  openPanel(panels.processes,true)
  processes(Date.now())
  panels.processes.body.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  dirty=true
}
function processes(now) {
  const {body,count}=panels.processes, failures=world.failures.length
  count.textContent=failures ? failures+' failed' : world.processes.size
  count.classList.toggle('bad',!!failures)
  const jobs=[...world.processes.values(),...world.finished]
  selected=selected && jobs.find(p=>p.id===selected.id)
  const old=new Map([...body.children].map(el=>[el.dataset.id,el]))
  for (const [i,p] of jobs.entries()) {
    let group=old.get(p.id)
    if (!group) {
      group=node('div',body,'job')
      group.dataset.id=p.id
      const row=node('button',group,'row')
      node('span',row)
      const data=node('div',row,'data')
      node('span',data)
      node('span',data,'sub')
      node('time',row)
      node('button',group,'clear','Clear')
    }
    old.delete(p.id)
    if (body.children[i]!==group && !body.matches(':focus-within')) body.insertBefore(group,body.children[i])
    const [row,clear]=group.children, [status,data,time]=row.children
    const show=selected===p
    status.className='status '+(p.error?'bad':'good')
    status.textContent=p.end==null ? (show?'Running':'●') : p.error?'Failed':'OK'
    data.firstChild.textContent=show ? p.cmd || p.label : p.label
    data.lastChild.textContent=show ? owner(p.agent) : ''
    time.textContent=elapsed((p.end??now)-p.t)
    row.title=p.cmd || p.label
    row.setAttribute('aria-pressed',show)
    row.onclick=()=>selectProcess(p)
    clear.hidden=!p.unseen
    clear.setAttribute('aria-label','Clear failure '+p.label)
    clear.onclick=()=>{world.clear(p);row.focus()}
  }
  for (const el of old.values()) el.remove()
  if (!body.childElementCount) node('p',body,'muted','No processes')
}
function activity() {
  const item=world.activity(), strip=$('activity')
  strip.disabled=!item
  strip.classList.toggle('bad',!!item && (item.unseen || needsUser(item)))
  if (!item) strip.textContent='No activity'
  else if (item.unseen) strip.textContent=owner(item.agent)+' · Failed '+item.label
  else if (!item.ask && item.ag==null && item.session.advice?.level===2) strip.textContent='🧹 '+item.session.advice.text+' · '+owner(item)
  else strip.textContent=owner(item)+' · '+(needsUser(item) ? item.task : item.action?.text || item.task)
  strip.onclick=()=>item.unseen ? selectProcess(item) : track(item.id)
}
function showEdit(a) {
  const {body}=panels.code, edit=a?.edit
  if (lastEdit===edit && body.childElementCount && edit) return
  lastEdit=edit
  body.replaceChildren()
  if (!edit) return node('p',body,'muted',a?'No edits yet from '+name(a):'Waiting for an edit')
  node('div',body,'foot',name(a)+' · '+a.session.project)
  const file=node('div',body,'file')
  node('span',file,null,edit.file).title=edit.file
  node('b',file,null,'+'+edit.added)
  node('b',file,'bad','−'+edit.removed)
  const code=node('pre',body)
  for (const line of edit.lines) node('div',code,line.c==='+'?'add':line.c==='-'?'del':'',line.c+' '+line.x)
  body.scrollTop=body.scrollLeft=0
}
function limits() {
  const {body}=panels.limits
  screen.setAttribute('aria-description','Reactor · '+fuel(world.limits).title)
  body.replaceChildren()
  const s=world.chatSession(follow)
  if (s) chatBlock(node('div',body,'chatBlock'),s.project || s.s,s.advice)
  for (const who of ['claude','codex']) {
    const limit=world.limits.get(who)
    const head=node('div',body,'foot',who==='claude'?'Claude':'Codex')
    if (!limit) { node('span',head,null,'No usage data'); continue }
    node('span',head,null,'Resets')
    for (const [period,title] of [['five','5h'],['week','Week']]) {
      const part=limit[period], row=node('div',body,'meter')
      node('span',row,'period',title)
      const fill=node('div',node('div',row,'track'))
      fill.style.width=Math.min(100,Math.max(0,part?.used||0))+'%'
      if (part?.used>=90) fill.style.background='#ff9376'
      node('span',row,null,part ? Math.round(part.used)+'%' : '—')
      const value=part?.resets, date=new Date(typeof value==='number' && value<1e11 ? value*1000 : value)
      const valid=value && Number.isFinite(+date)
      const text=valid ? date.toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'}) : '—'
      node('span',row,'reset',text).title=valid?date.toLocaleString():'Unknown reset time'
    }
  }
}
function update(now) {
  if (follow && !world.crew.has(follow)) track()
  $('quiet').hidden=world.crew.size>0 || !ready
  $('crewCount').textContent=panels.agents.count.textContent=world.crew.size
  $('jobCount').textContent=world.processes.size
  let out=0, usd=0, partial=false, partialCost=false
  for (const s of world.sessions.values()) {
    out+=s.out || 0
    partial ||= s.partial
    if (s.tool==='claude') {
      usd+=s.usd || 0
      partialCost ||= s.partial
    }
  }
  $('tokens').textContent=tokens(out)+(partial?' since opened':'')
  $('cost').textContent=cost(usd)+(partialCost?' since opened':'')+' · Claude only'
  agents(now)
  processes(now)
  if (compact.matches) activity()
  showEdit(world.editor(follow))
  if (lastRevision!==world.revision) limits()
  lastRevision=world.revision
  lastSecond=Math.floor(now/1000)
}
function clamp() {
  cam.x=Math.min(W,Math.max(0,cam.x))
  cam.y=Math.min(H,Math.max(0,cam.y))
  cam.z=Math.min(6,Math.max(fitScale,cam.z))
  $('zoom').textContent=Math.round(cam.z*100/fitScale)+'%'
  dirty=true
}
function track(id) {
  follow=id
  lastRevision=-1
  const a=world.crew.get(id)
  $('stop').hidden=!a
  $('follow').setAttribute('aria-pressed',!!a)
  if (a) {
    $('stop').textContent='Following '+name(a)+'  ×'
    cam.z=Math.max(cam.z,2.65)
    if (compact.matches) for (const p of Object.values(panels)) openPanel(p,false)
    clamp()
  }
  lastSecond=-1
}
function fit() {
  track()
  Object.assign(cam,{x:W/2,y:H/2,z:fitScale})
  clamp()
}
function resize() {
  const {clientWidth:w,clientHeight:h}=screen.parentElement
  screen.width=w
  screen.height=h
  fitScale=Math.min((w-16)/W,(h-16)/H)
  if (!follow) {
    fit()
    if (compact.matches) cam.z=Math.max(cam.z,Math.min(1.65,h/H))
  }
  clamp()
}
function zoom(by,x=screen.width/2,y=screen.height/2) {
  const z=cam.z
  cam.z*=by
  clamp()
  if (!follow) {
    cam.x+=(x-screen.width/2)*(1/z-1/cam.z)
    cam.y+=(y-screen.height/2)*(1/z-1/cam.z)
    clamp()
  }
}
window.addEventListener('resize',resize)
resize()
$('fit').onclick=fit
$('plus').onclick=()=>zoom(1.25)
$('minus').onclick=()=>zoom(.8)
$('follow').onclick=()=>track(follow ? null : world.busiest(Date.now())?.id)
$('stop').onclick=()=>track()
const meter=frameMeter()
let low=false, switched=false
try {
  low=localStorage.getItem('station-effects')==='low'
  switched=localStorage.getItem('station-auto-low')==='true'
} catch {}
function effects(value,auto=false) {
  low=value==='low'
  switched ||= auto
  for (const button of $('effects').querySelectorAll('button'))
    button.setAttribute('aria-pressed',button.value===value)
  $('autoLow').hidden=!(switched && low)
  meter()
  dirty=true
}
function saveEffects(value,auto=false) {
  effects(value,auto)
  try {
    localStorage.setItem('station-effects',value)
    if (auto) localStorage.setItem('station-auto-low','true')
  } catch {}
}
effects(low?'low':'full')
for (const button of $('effects').querySelectorAll('button')) button.onclick=()=>saveEffects(button.value)
reduced.onchange=()=>{dirty=true;meter()}
$('settings').ontoggle=async e=>{
  if (e.newState!=='open') return
  try { await (await import('/open-in.js')).showOpenIn($('openIn')) }
  catch { $('openIn').textContent='Settings unavailable.' }
}
window.addEventListener('keydown',e=>{
  if (dialog.open || $('settings').matches(':popover-open') || e.metaKey || e.ctrlKey || e.altKey) return
  switch (e.key.toLowerCase()) {
    case 'f': track(world.busiest(Date.now())?.id); break
    case 'escape': track(); break
    case '0': fit(); break
    case '+': case '=': zoom(1.25); break
    case '-': zoom(.8); break
    default: return
  }
  e.preventDefault()
})
screen.onwheel=e=>{
  e.preventDefault()
  zoom(e.deltaY<0?1.15:1/1.15,e.offsetX,e.offsetY)
}
screen.onpointerdown=e=>{
  if (e.button!==0 || drag) return
  screen.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y}
}
screen.onlostpointercapture=()=>{drag=null}
function hit(x,y) {
  return world.hit((x-Math.round(screen.width/2-cam.x*cam.z))/cam.z,
    (y-Math.round(screen.height/2-cam.y*cam.z))/cam.z)
}
function updateHover(refresh=false) {
  const target=pointer && !drag?.moved && hit(pointer.x,pointer.y)
  const dx=pointer && pointer.x-Math.round(screen.width/2-cam.x*cam.z)-336*cam.z
  const dy=pointer && pointer.y-Math.round(screen.height/2-cam.y*cam.z)-240*cam.z
  const reactor=pointer && !drag?.moved && (Math.hypot(dx,dy)<42*cam.z || Math.abs(dx)<52 && Math.abs(dy+70*cam.z)<12)
  if (!refresh && hover===target && reactor===overReactor) return
  overReactor=reactor
  if (hover!==target) dirty=true
  hover=target
  screen.style.cursor=hover?'pointer':''
  screen.title=reactor ? 'Reactor · '+fuel(world.limits).title+(hover?' · '+owner(hover):'') :
    hover?.motor ? (hover.cmd || hover.label)+' · '+elapsed((hover.end??Date.now())-hover.t) : hover ? owner(hover) : ''
}
screen.onpointerleave=()=>{pointer=null;updateHover()}
screen.onpointermove=e=>{
  if (e.pointerType!=='touch') pointer={x:e.offsetX,y:e.offsetY}
  if (!drag || drag.id!==e.pointerId) return
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y
  if (!drag.moved && Math.hypot(dx,dy)<=4) return
  if (!drag.moved) track()
  drag.moved=true
  cam.x=drag.cx-dx/cam.z
  cam.y=drag.cy-dy/cam.z
  clamp()
}
screen.onpointerup=e=>{
  if (!drag || drag.id!==e.pointerId || drag.moved || Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4) return
  const item=hit(e.offsetX,e.offsetY)
  if (item?.motor) selectProcess(item)
  else track(item?.id)
}
const radar=$('radar'), mini=radar.getContext('2d')
$('mini').onclick=e=>{
  const b=radar.getBoundingClientRect()
  if (!e.detail) return fit()
  track()
  cam.x=(e.clientX-b.left)/b.width*W
  cam.y=(e.clientY-b.top)/b.height*H
  cam.z=Math.max(2,cam.z)
  clamp()
}
function minimap() {
  mini.setTransform(radar.width/W,0,0,radar.height/H,0,0)
  mini.clearRect(0,0,W,H)
  mini.fillStyle='#9dceba'
  for (const l of links) mini.fillRect(l.x-6,l.y-6,l.vertical?12:l.length+12,l.vertical?l.length+12:12)
  for (const r of Object.values(rooms)) {
    mini.fillStyle=r.color+'77'
    mini.fillRect(r.x,r.y,r.w,r.h)
    mini.strokeStyle=r.color
    mini.lineWidth=4
    mini.strokeRect(r.x,r.y,r.w,r.h)
  }
  for (const a of world.crew.values()) {
    mini.fillStyle=paint(a)
    mini.strokeStyle='#06101a'
    mini.beginPath()
    mini.arc(a.x,a.y,12,0,Math.PI*2)
    mini.fill()
    mini.stroke()
  }
  const w=screen.width/cam.z,h=screen.height/cam.z
  mini.strokeStyle='#dcffe4'
  mini.lineWidth=5
  mini.strokeRect(cam.x-w/2,cam.y-h/2,w,h)
}
function signal(text,kind) {
  $('signal').textContent=text
  $('signal').dataset.kind=kind
}
let audio
function wake() {
  audio ??= new AudioContext()
  audio.resume()
}
function chime() {
  if (!audio || !enabled('chime')) return
  for (const [i,hz] of [523,784].entries()) {
    const osc=audio.createOscillator(), gain=audio.createGain(), at=audio.currentTime+i*.16
    osc.frequency.value=hz
    gain.gain.setValueAtTime(.0001,at)
    gain.gain.exponentialRampToValueAtTime(.12,at+.02)
    gain.gain.exponentialRampToValueAtTime(.0001,at+.4)
    osc.connect(gain).connect(audio.destination)
    osc.start(at)
    osc.stop(at+.42)
  }
}
const enabled=id=>$(id).getAttribute('aria-checked')==='true'
for (const id of ['alerts','chime']) {
  const button=$(id), key='station-'+id
  button.disabled=!(id==='alerts'?'Notification' in window:'AudioContext' in window)
  if (button.disabled) continue
  try { button.setAttribute('aria-checked',localStorage.getItem(key)==='true') } catch {}
  button.onclick=async()=>{
    const on=!enabled(id)
    if (on && id==='alerts' && Notification.permission!=='granted') {
      if (await Notification.requestPermission()!=='granted') return alert('Desktop alerts are blocked in browser settings.')
    }
    button.setAttribute('aria-checked',on)
    try { localStorage.setItem(key,on) } catch {}
    if (on && id==='chime') { wake(); chime() }
  }
}
if (enabled('chime')) for (const type of ['pointerdown','keydown']) addEventListener(type,wake,{once:true})
function ingest(e) {
  world.ingest(e)
  ready=true
  // Frames pause in hidden tabs. Attention signals must still update immediately.
  const count=[...world.crew.values()].filter(needsUser).length
  const title=(count?'('+count+') ':'')+'Vesper Station'
  if (document.title!==title) document.title=title
  if (!shouldAlert(e)) return
  chime()
  if (enabled('alerts') && Notification.permission==='granted') {
    const a=world.crew.get(JSON.stringify([e.s,e.ag??null]))
    try { new Notification(owner(a),{body:a.task,tag:a.id}) } catch {} // Some mobile browsers only support service worker notifications.
  }
}
function connect() {
  feed=new EventSource('/events/station')
  feed.onopen=()=>signal('Live','live')
  feed.onmessage=e=>ingest(JSON.parse(e.data))
  feed.onerror=()=>{
    signal('Disconnected · retrying','error')
    if (feed.readyState===EventSource.CLOSED) retry=setTimeout(connect,3000)
  }
}
if (params.has('demo')) {
  signal('Demo','demo')
  demoNext=demo(params.get('demo'),params.get('seed'),ingest)
} else connect()

let frameId, previous, demoTime=0, lastMap=0, active=false
function frame(stamp) {
  if (document.hidden) return
  frameId=requestAnimationFrame(frame)
  if (!active && previous!=null && stamp-previous<33.2) return
  const start=performance.now()
  const now=Date.now(), dt=previous==null ? 0 : Math.max(0,(stamp-previous)/1000)
  previous=stamp
  if (demoNext && (demoTime+=dt)>=3.2) { demoTime%=3.2; demoNext() }
  world.tick(dt,now)
  const change=lastRevision!==world.revision || lastSecond!==Math.floor(now/1000)
  if (change) update(now)
  const a=world.crew.get(follow)
  if (a) { cam.x=a.x; cam.y=a.y-8 }
  if (pointer) updateHover(change)
  active=[...world.crew.values()].some(a=>a.path.length || a.flight) ||
    !reduced.matches && (world.pulses.length>0 || now-world.launch<1800)
  if (dirty || change || active || !reduced.matches) {
    draw(world,cam,now,reduced.matches,follow,hover,selected,fitScale,low)
    if (dirty || change || active && stamp-lastMap>90) { minimap(); lastMap=stamp }
    dirty=active && reduced.matches
    const work=performance.now()-start
    if (!low && !switched && meter(stamp,work)) saveEffects('low',true)
  }
}
function resume() {
  cancelAnimationFrame(frameId)
  previous=null
  meter()
  if (!document.hidden) { dirty=true; frameId=requestAnimationFrame(frame) }
}
document.addEventListener('visibilitychange',resume)
window.addEventListener('pagehide',()=>{feed?.close(); clearTimeout(retry); cancelAnimationFrame(frameId)})
window.addEventListener('pageshow',e=>{if(e.persisted){ if(feed) connect(); resume() }})
resume()
