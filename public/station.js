import { W, H, rooms, links } from './station-map.js'
import { Station, elapsed } from './station-state.js'
import { renderer, paint } from './station-art.js'
import { demo } from './station-demo.js'

const $ = id => document.getElementById(id)
const world = new Station(), screen = $('world'), draw = renderer(screen)
const compact = matchMedia('(max-width:899px)'), reduced = matchMedia('(prefers-reduced-motion: reduce)')
const params = new URLSearchParams(location.search)
const cam = {x:W/2,y:H/2,z:1}
const panels = {}, dialog = document.querySelector('dialog')
let follow, drag, fitScale, lastEdit, demoNext, feed, retry, ready=false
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

const name = a => a.label || (a.ag==null ? (a.session.tool==='codex'?'Codex':'Claude') : a.ag)
function agents(now) {
  const {body}=panels.agents
  const old=new Map([...body.children].map(el=>[el.dataset.id,el]))
  for (const a of world.crew.values()) {
    let row=old.get(a.id)
    if (!row) {
      row=node('button',body,'row')
      row.dataset.id=a.id
      node('i',row,'dot')
      const data=node('div',row,'data')
      node('span',data)
      node('span',data,'sub')
      node('time',row)
      row.onclick=()=>track(a.id)
    }
    old.delete(a.id)
    const [dot,data,time]=row.children
    dot.style.color=paint(a)
    data.firstChild.textContent=name(a)+' · '+a.session.project
    data.lastChild.textContent=a.task
    data.lastChild.classList.toggle('hot',!!a.ask)
    time.textContent=elapsed(now-a.since)
    row.title=data.firstChild.textContent+' — '+a.task+(a.cmd?'\n'+a.cmd:'')
    row.setAttribute('aria-pressed',a.id===follow)
  }
  for (const el of old.values()) el.remove()
  if (!world.crew.size) node('p',body,'muted','No agents on board')
}
function processes(now) {
  const {body}=panels.processes, scroll=body.scrollTop
  body.replaceChildren()
  for (const p of [...world.processes.values(),...world.finished]) {
    const row=node('div',body,'row')
    const mark=p.end ? (p.error?'Failed':'OK') : '●'
    node('span',row,'status '+(p.error?'bad':'good'),mark)
    const data=node('div',row,'data')
    node('span',data,null,p.label)
    row.title=p.cmd || p.label
    node('time',row,null,elapsed((p.end??now)-p.t))
  }
  if (!body.childElementCount) node('p',body,'muted','No processes')
  body.scrollTop=scroll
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
  body.replaceChildren()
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
  $('jobCount').textContent=panels.processes.count.textContent=world.processes.size
  agents(now)
  processes(now)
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
  const a=world.crew.get(id)
  $('stop').hidden=!a
  $('follow').setAttribute('aria-pressed',!!a)
  if (a) {
    $('stop').textContent='Following '+name(a)+'  ×'
    cam.z=Math.max(cam.z,2.65)
    if (compact.matches) openPanel(panels.agents,false)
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
  if (e.button!==0) return
  screen.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y}
  track()
}
screen.onlostpointercapture=()=>{drag=null}
screen.onpointermove=e=>{
  if (drag) {
    cam.x=drag.cx-(e.clientX-drag.x)/cam.z
    cam.y=drag.cy-(e.clientY-drag.y)/cam.z
    clamp()
  } else {
    const x=cam.x+(e.offsetX-screen.width/2)/cam.z, y=cam.y+(e.offsetY-screen.height/2)/cam.z
    const job=[...world.processes.values()].find(p=>p.motor && Math.abs(x-p.motor.x)<16 && Math.abs(y-p.motor.y+4)<16)
    screen.title=job?(job.cmd || job.label)+' · '+elapsed(Date.now()-job.t):''
  }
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
function ingest(e) {world.ingest(e); ready=true}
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

let frameId, previous, demoTime=0, lastMap=0
function frame(stamp) {
  const now=Date.now(), dt=previous==null ? 0 : Math.max(0,(stamp-previous)/1000)
  previous=stamp
  if (demoNext && (demoTime+=dt)>=3.2) { demoTime%=3.2; demoNext() }
  world.tick(dt,now)
  const change=lastRevision!==world.revision || lastSecond!==Math.floor(now/1000)
  if (change) update(now)
  const a=world.crew.get(follow)
  if (a) { cam.x=a.x; cam.y=a.y-8 }
  const moving=[...world.crew.values()].some(a=>a.path.length || a.flight)
  if (dirty || change || moving || !reduced.matches && world.crew.size) {
    draw(world,cam,now,reduced.matches,follow)
    if (dirty || change || stamp-lastMap>90) { minimap(); lastMap=stamp }
    dirty=moving
  }
  frameId=requestAnimationFrame(frame)
}
function resume() {
  cancelAnimationFrame(frameId)
  previous=null
  if (!document.hidden) { dirty=true; frameId=requestAnimationFrame(frame) }
}
document.addEventListener('visibilitychange',resume)
window.addEventListener('pagehide',()=>{feed?.close(); clearTimeout(retry); cancelAnimationFrame(frameId)})
window.addEventListener('pageshow',e=>{if(e.persisted){ if(feed) connect(); resume() }})
resume()
