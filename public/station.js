import { W, H, rooms, links } from './station-map.js'
import { Station, Replay, elapsed, name, needsUser, projectKey, shouldAlert } from './station-state.js'
import { renderer, paint } from './station-art.js'
import { frameMeter, fuel } from './station-light.js'
import { demo } from './station-demo.js'
import { chatBlock } from './chat-size.js'

const $ = id => document.getElementById(id)
const live = new Station(), screen = $('world'), draw = renderer(screen)
let station=live, world=station, project
let replay, connection
const nowAt=()=>replay?.time ?? Date.now()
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
let layout={}
try { layout=JSON.parse(localStorage.getItem('station-panels')) || {} } catch {}
function saveLayout() {
  try { localStorage.setItem('station-panels',JSON.stringify(layout)) } catch {}
}
function openPanel(panel,open) {
  if (compact.matches && open) for (const other of Object.values(panels)) if (other!==panel) openPanel(other,false)
  panel.section.classList.toggle('open',open)
  panel.tab.setAttribute('aria-expanded',open)
  if (!compact.matches) {
    layout[panel.section.id].closed=!open
    saveLayout()
    dividers()
  }
}
function dividers() {
  let next
  for (const panel of Object.values(panels).reverse()) {
    const {section,grip}=panel
    const open=section.classList.contains('open')
    panel.next=next
    grip.hidden=!open || !next
    if (!grip.hidden) {
      grip.setAttribute('aria-valuenow',section.offsetHeight)
      grip.setAttribute('aria-valuemax',section.offsetHeight+next.offsetHeight-90)
    }
    if (open) next=section
  }
}
function divider(panel,title) {
  const {section}=panel
  const grip=panel.grip=node('div',section.parentElement,'divider')
  grip.tabIndex=0
  grip.setAttribute('role','separator')
  grip.setAttribute('aria-label','Resize '+title)
  grip.setAttribute('aria-controls',section.id)
  grip.setAttribute('aria-valuemin',90)
  let start
  function resizeBy(delta) {
    const next=panel.next
    const change=Math.max(90-section.offsetHeight,Math.min(delta,next.offsetHeight-90))
    for (const [el,size] of [[section,section.offsetHeight+change],[next,next.offsetHeight-change]]) {
      layout[el.id].height=size
      el.style.setProperty('--size',size+'px')
    }
    dividers()
    saveLayout()
  }
  grip.onpointerdown=e=>{
    if (e.button!==0) return
    grip.setPointerCapture(e.pointerId)
    start=e.clientY-section.offsetHeight
  }
  grip.onpointermove=e=>{
    if (grip.hasPointerCapture(e.pointerId)) resizeBy(e.clientY-start-section.offsetHeight)
  }
  grip.onkeydown=e=>{
    if (e.key!=='ArrowUp' && e.key!=='ArrowDown') return
    e.preventDefault()
    resizeBy(e.key==='ArrowUp'?-12:12)
  }
  grip.ondblclick=()=>{
    for (const el of [section,panel.next]) {
      delete layout[el.id].height
      el.style.removeProperty('--size')
    }
    dividers()
    saveLayout()
  }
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
  layout[id] ??= {}
  if (layout[id].height>=90) section.style.setProperty('--size',layout[id].height+'px')
  divider(panel,title)
  openPanel(panel,!compact.matches && !layout[id].closed)
}
compact.onchange=()=>Object.values(panels).forEach(p=>openPanel(p,!compact.matches && !layout[p.section.id].closed))
const monitor=new ResizeObserver(dividers)
for (const p of Object.values(panels)) monitor.observe(p.section)

let projectNames=new Map()
const projectName = s => projectNames.get(projectKey(s)) ?? (s.project || 'Untitled')
const owner = a => name(a)+' · '+projectName(a.session)
function filterCaption() {
  $('filter').textContent=project==null?'All projects ▾':'Only '+(projectNames.get(project) || 'Untitled')+' ▾'
}
function filter(value) {
  reading=null
  project=value
  world=station.view(project)
  projectNames=station.projects()
  filterCaption()
  $('filter').classList.toggle('filtered',project!=null)
  $('projects').hidePopover()
  lastRevision=-1
  fit()
  updateTitle()
}
$('projects').onbeforetoggle=e=>{
  if (e.newState!=='open') return
  $('projects').replaceChildren()
  for (const [value,label] of [[undefined,'All projects'],...station.projects()]) {
    const button=node('button',$('projects'),null,label)
    button.setAttribute('aria-pressed',value===project)
    button.onclick=()=>filter(value)
  }
}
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
      chat.lastChild.textContent=advice.level ? (s.tool==='codex'?'New chat':'Clear')+(advice.level===2?' now':' soon') : ''
      chat.title=advice.text+' · '+advice.title
      chat.setAttribute('aria-label',chat.title)
    }
    meta.hidden=a.ag!=null
    row.classList.toggle('nested',a.ag!=null)
    ident.textContent=a.ag==null ? projectName(s)+' · '+name(a) : '↳ '+name(a)
    title.textContent=a.ag==null ? s.title || '' : ''
    task.textContent=(failed.has(a.id) && !a.ask?'Failed · ':'')+a.task
    task.classList.toggle('hot',a.ask || failed.has(a.id))
    usage.textContent=a.ag==null ? tokens(s.out)+(s.tool==='claude'?' · '+cost(s.usd):'')+(s.partial?' since opened':'') : ''
    time.textContent=elapsed(now-a.since)
    row.title=[ident.textContent+' — '+task.textContent,title.textContent,usage.textContent,advice && chat.title,a.cmd].filter(Boolean).join('\n')
    row.setAttribute('aria-pressed',a.id===follow)
  }
  for (const el of old.values()) el.remove()
  let previous
  for (const row of body.children) {
    const current=projectKey(world.crew.get(row.dataset.id).session)
    row.classList.toggle('groupStart',current!==previous)
    previous=current
  }
  if (!world.crew.size) node('p',body,'muted','No agents on board')
}
function agentCard(a) {
  const card=$('card')
  card.hidden=!a
  if (!a) return
  const s=a.session, body=$('details')
  $('agentName').textContent=owner(a)
  body.replaceChildren()
  node('div',body,'model',a.model || (a.ag!=null && s.model?'Session · ':'')+(s.model || 'Model unknown'))
  node('div',body,null,s.title || 'Untitled session')
  node('div',body,'sub','Session · '+tokens(s.out)+' · '+cost(s.usd)+(s.partial?' since opened':''))
  if (s.advice) chatBlock(node('div',body,'chatBlock'),projectName(s),s.advice)
  else node('div',body,'sub','Chat size unknown')
  node('h3',body,null,'Recent steps')
  if (!a.steps.length) node('div',body,'sub','No steps yet')
  for (const step of a.steps) {
    const row=node('div',body,'step')
    node('span',row,null,step.text).title=step.text
    node('b',row,step.result==='Failed'?'bad':'',step.result)
  }
  const helpers=[...world.crew.values()].filter(h=>h.session===s && h.ag!=null && !h.leaving)
  node('h3',body,null,'Helpers · '+helpers.length)
  for (const h of helpers) node('button',body,'helper',name(h)).onclick=()=>track(h.id)
}
$('closeCard').onclick=()=>track()
function selectProcess(p) {
  selected=p
  station.clear(p)
  openPanel(panels.processes,true)
  processes(nowAt())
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
    if (world.slow(p,now)) {
      status.className='status slow'
      status.textContent='Unusually long'
    }
    data.firstChild.textContent=show ? p.cmd || p.label : p.label
    data.lastChild.textContent=show ? owner(p.agent) : ''
    time.textContent=elapsed((p.end??now)-p.t)
    row.title=p.cmd || p.label
    row.setAttribute('aria-pressed',show)
    row.onclick=()=>selectProcess(p)
    clear.hidden=!p.unseen
    clear.setAttribute('aria-label','Clear failure '+p.label)
    clear.onclick=()=>{station.clear(p);row.focus()}
  }
  for (const el of old.values()) el.remove()
  if (!body.childElementCount) node('p',body,'muted','No processes')
}
function activity() {
  const urgent=project!=null && station.activity(project), strip=$('activity')
  const item=urgent && (urgent.unseen || needsUser(urgent) || urgent.session.advice?.level===2) ? urgent : world.activity()
  strip.classList.toggle('outside',!!item && project!=null && projectKey((item.agent || item).session)!==project)
  strip.disabled=!item
  strip.classList.toggle('bad',!!item && (item.unseen || needsUser(item)))
  if (!item) strip.textContent='No activity'
  else if (item.unseen) strip.textContent=owner(item.agent)+' · Failed '+item.label
  else if (!item.ask && item.ag==null && item.session.advice?.level===2) strip.textContent='🧹 '+item.session.advice.text+' · '+owner(item)
  else strip.textContent=owner(item)+' · '+(needsUser(item) ? item.task : item.action?.text || item.task)
  strip.onclick=()=>{
    if (strip.classList.contains('outside')) filter()
    if (item.unseen) selectProcess(item)
    else track(item.id)
  }
}
let reading, shownFor
function showEdit() {
  const {body}=panels.code
  const edits=world.edits(follow), current=reading || edits.at(-1)
  const a=current?.agent || world.crew.get(follow), edit=current?.edit
  // Keep the displayed content even when it rolls out of the last twenty.
  const index=edits.indexOf(current)
  const navigate=()=>{
    $('clash').hidden=!current.clash
    if (current.clash) $('clash').textContent='Same file · '+owner(a)+' + '+owner(current.clash)
    $('position').textContent=index<0?'Older edit':(index+1)+' of '+edits.length
    $('back').disabled=index<=0
    $('forward').disabled=index>=edits.length-1
    $('newest').disabled=!reading
    $('back').onclick=()=>{reading=edits[index-1];showEdit()}
    $('forward').onclick=()=>{reading=edits[index+1];showEdit()}
    $('newest').onclick=()=>{reading=null;showEdit()}
  }
  if (lastEdit===edit && shownFor===follow && edit) return navigate()
  const focused=body.contains(document.activeElement) ? document.activeElement.id : ''
  lastEdit=edit
  shownFor=follow
  body.replaceChildren()
  if (!edit) return node('p',body,'muted',a?'No edits yet from '+name(a):'Waiting for an edit')
  const nav=node('div',body,'history')
  for (const [id,label,text] of [['back','Previous edit','‹'],['position'],['forward','Next edit','›'],['author'],['newest','Newest edit','Newest']]) {
    const el=node(label?'button':'span',nav,null,text)
    el.id=id
    if (label) el.setAttribute('aria-label',label)
  }
  node('div',body,'clash').id='clash'
  navigate()
  $('author').textContent=$('author').title=owner(a)
  if (follow) {
    const any=node('button',nav,'any','Any agent')
    any.onclick=()=>track()
    nav.insertBefore(any,$('newest'))
  }
  const file=node('div',body,'file')
  const title=node(edit.open?'button':'span',file,'name',edit.file)
  title.title=edit.file+(edit.open?' · Open in VS Code':'')
  if (edit.open) title.onclick=async()=>{
    title.disabled=true
    const res=await fetch('/api/station/open',{method:'POST',body:JSON.stringify({id:edit.fileId})}).catch(()=>{})
    title.disabled=false
    if (!res?.ok) title.textContent='Could not open this file'
  }
  node('b',file,null,'+'+edit.added)
  node('b',file,'bad','−'+edit.removed)
  const code=node('pre',body)
  for (const line of edit.lines) node('div',code,line.c==='+'?'add':line.c==='-'?'del':'',line.c+' '+line.x)
  body.scrollTop=body.scrollLeft=0
  if (focused) $(focused)?.focus({preventScroll:true})
}
function limits() {
  const {body}=panels.limits
  screen.setAttribute('aria-description','Reactor · '+fuel(world.limits).title)
  body.replaceChildren()
  const s=world.chatSession(follow)
  if (s) chatBlock(node('div',body,'chatBlock'),projectName(s),s.advice)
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
  if (lastRevision!==world.revision) {
    projectNames=station.projects()
    filterCaption()
  }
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
  activity()
  showEdit()
  if (lastRevision!==world.revision) {
    limits()
    agentCard(world.crew.get(follow))
  }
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
  if (id!==follow) reading=null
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
$('follow').onclick=()=>track(follow ? null : world.busiest(nowAt())?.id)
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
    case 'f': track(world.busiest(nowAt())?.id); break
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
    hover?.motor ? (hover.cmd || hover.label)+' · '+elapsed((hover.end??nowAt())-hover.t) : hover ? owner(hover) : ''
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
  connection=[text,kind]
  $('signal').textContent=replay?'Replay':text
  $('signal').dataset.kind=replay?'replay':kind
}
const demoLog={start:Date.now(),events:[]}
const speeds=$('timeline').querySelectorAll('button[value]')
function speed(value) {
  replay.speed=value
  $('pause').disabled=!value
  for (const button of speeds) button.setAttribute('aria-pressed',+button.value===value)
}
function clock() {
  $('scrub').value=replay.time
  $('clock').textContent=new Date(replay.time).toLocaleTimeString('en-GB')
  $('scrub').setAttribute('aria-valuetext',$('clock').textContent)
}
function switchView() {
  station=replay?.station || live
  world=station.view(project)
  reading=selected=null
  lastRevision=-1
  if (connection) signal(...connection)
  $('timeline').hidden=!replay
  $('rewind').setAttribute('aria-expanded',!!replay)
  updateTitle()
  if (replay) clock()
}
function goLive() {
  replay=null
  switchView()
}
$('rewind').onclick=async()=>{
  if (replay) return goLive()
  $('rewind').disabled=true
  try {
    const history=params.has('demo') ? {...demoLog,events:demoLog.events.slice(),end:Date.now()} :
      await (await fetch('/events/station/history')).json()
    replay=new Replay(history)
    replay.seek(replay.end) // start from what was on screen, then step back
    $('scrub').min=history.start
    $('scrub').max=history.end
    $('range').textContent=elapsed(history.end-history.start)+' available'
    speed(0)
    switchView()
  } catch {
    signal('History unavailable','error')
  } finally { $('rewind').disabled=false }
}
let seekTo, seekFrame
$('scrub').oninput=()=>{
  speed(0)
  seekTo=+$('scrub').value
  seekFrame ??= requestAnimationFrame(()=>{
    seekFrame=null
    if (!replay) return
    replay.seek(seekTo)
    switchView()
  })
}
for (const button of speeds) button.onclick=()=>{
  if (replay.time===replay.end) { replay.seek(replay.start); switchView() }
  speed(+button.value)
}
$('pause').onclick=()=>speed(0)
$('goLive').onclick=goLive
let audio
function wake() {
  audio ??= new AudioContext()
  audio.resume()
}
function chime() {
  if (replay || !audio || !enabled('chime')) return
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
function updateTitle() {
  const count=[...world.crew.values()].filter(needsUser).length
  const title=(replay?'Replay · ':count?'('+count+') ':'')+'The Station'
  if (document.title!==title) document.title=title
}
function ingest(e) {
  if (params.has('demo')) {
    const at=Date.now()
    demoLog.events.push({...e,at})
    while (demoLog.events[0].at<at-3600000 || demoLog.events.length>20000) demoLog.events.shift()
    demoLog.start=Math.max(demoLog.start,at-3600000)
  }
  if (replay) { live.ingest(e); return } // keeps up quietly behind the replay
  station.ingest(e)
  world=station.view(project)
  ready=true
  // Frames pause in hidden tabs. Attention signals must still update immediately.
  updateTitle()
  if (!shouldAlert(e)) return
  chime()
  if (enabled('alerts') && Notification.permission==='granted') {
    const a=station.crew.get(JSON.stringify([e.s,e.ag??null]))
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
  let now=Date.now(), dt=previous==null ? 0 : Math.max(0,(stamp-previous)/1000)
  previous=stamp
  if (demoNext && (demoTime+=dt)>=3.2) { demoTime%=3.2; demoNext() }
  if (replay) {
    live.tick(dt,now)
    const playing=replay.speed
    dt=replay.advance(dt*1000,now)
    if (playing && !replay.speed) speed(0)
    if (Math.floor(nowAt()/1000)!==lastSecond || !replay.speed && playing) clock()
    else if (playing) $('scrub').value=replay.time
    now=replay.time
  }
  station.tick(dt,now)
  if (project!=null && (lastRevision!==station.revision || world.pulses.length)) world=station.view(project)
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
