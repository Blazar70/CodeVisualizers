import { W, H, rooms, links } from './station-map.js'
import { Station, Replay, elapsed, name, needsUser, projectKey, resetTime, forecast, iconState,
  alertsFor, quietAt, awayAfter, awaySummary, walkCrew, agentRank, chatLabel, gitLine, nextStop } from './station-state.js'
import { privateNames } from './station-private.js'
import { renderer, paint } from './station-art.js'
import { ramps } from './station-sprites.js'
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
const isDemo=params.has('demo')
const names=privateNames()
let hidden=params.get('private')==='1', tour
function refreshView() {
  const source=replay?.station || live
  station=hidden?names.view(source):source
  world=station.view(project)
  if (hidden && reading) reading=world.edits(follow).find(row=>row.edit===reading.edit) || reading
}
if (!isDemo) {
  try {
    const saved=JSON.parse(localStorage.getItem('station-limits'))
    for (const [id,h] of Object.entries(saved || {})) {
      if (/^(claude|codex)-(five|week)$/.test(id) && Array.isArray(h?.samples) &&
          h.samples.every(p=>Number.isFinite(p?.t) && Number.isFinite(p.used))) live.limitHistory[id]=h
    }
  } catch {}
}
const cam = {x:W/2,y:H/2,z:1}
const panels = {}, dialog = document.querySelector('dialog')
let follow, drag, pointer, hover, overReactor, selected, fitScale, lastEdit, demoNext, feed, retry, ready=false
let dirty=true, lastRevision=-1, lastSecond=-1, cursor, away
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
compact.onchange=()=>{
  if (!tour) Object.values(panels).forEach(p=>openPanel(p,!compact.matches && !layout[p.section.id].closed))
}
const monitor=new ResizeObserver(dividers)
for (const p of Object.values(panels)) monitor.observe(p.section)

let projectNames=new Map()
const projectName = s => projectNames.get(projectKey(s)) ?? (s.project || 'Untitled')
const owner = a => name(a)+' · '+projectName(a.session)
const modelSize=a=>['','Small model','Medium model','Large model'][agentRank(a)]
const badgeFill=s=>ramps[s.trim][3]
const badgeInk=s=>s.trim==='coal'?'#ffffff':'#071115'
function badge(el,a) {
  el.className=a.ag==null?'badge':'badge small'
  el.textContent=a.session.number
  el.style.backgroundColor=badgeFill(a.session)
  el.style.color=badgeInk(a.session)
  el.style.setProperty('--tool',paint(a))
  el.setAttribute('aria-hidden','true')
}
function filterCaption() {
  $('filter').textContent=project==null?'All projects ▾':'Only '+(projectNames.get(project) || 'Untitled')+' ▾'
}
function filter(value) {
  reading=null
  choose()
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
      node('span',row)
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
      node('span',data,'git')
      node('time',row)
      row.onclick=()=>track(a.id)
    }
    old.delete(a.id)
    if (sort && body.children[i]!==row) body.insertBefore(row,body.children[i])
    i++
    const [dot,data,time]=row.children
    badge(dot,a)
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
    const identity='Agent '+s.number+' · '+ident.textContent
    row.title=[identity+' · '+task.textContent,modelSize(a),title.textContent,usage.textContent,advice && chat.title,a.cmd,
      gitLine(world.git.get(projectKey(s)),true)].filter(Boolean).join('\n')
    row.setAttribute('aria-label',row.title.replaceAll('\n',', ')+', '+time.textContent)
    row.setAttribute('aria-pressed',a.id===follow)
  }
  for (const el of old.values()) el.remove()
  const shown=new Set()
  for (const row of body.children) {
    const a=world.crew.get(row.dataset.id), id=projectKey(a.session)
    const git=row.querySelector('.git'), line=gitLine(world.git.get(id))
    row.classList.toggle('groupStart',!shown.has(id))
    git.textContent=shown.has(id)?'':line
    git.hidden=!line || a.ag!=null && shown.has(id)
    row.classList.toggle('repo',!git.hidden)
    shown.add(id)
  }
  if (!world.crew.size) node('p',body,'muted','No agents on board')
}
const opening=new Map()
function chatButton() {
  const button=$('openChat'), s=world.crew.get(follow)?.session
  const target=hidden && s ? {s:names.original(s.s),chat:s.chat} : s
  const label=chatLabel(target,live)
  button.hidden=!label
  if (button.hidden) return
  const state=opening.get(target.s)
  button.disabled=hidden || isDemo || state?.pending
  button.title=hidden?'Names hidden':isDemo?'VS Code is unavailable in the demo':''
  button.textContent=state && !state.pending?'Could not open VS Code':label
  button.onclick=async()=>{
    if (hidden || isDemo || !live.sessions.get(target.s)?.chat || opening.get(target.s)?.pending) return
    const request={pending:true}
    opening.set(target.s,request)
    chatButton()
    const res=await fetch('/api/station/chat',{method:'POST',body:JSON.stringify({s:target.s})}).catch(()=>{})
    if (res?.ok) opening.delete(target.s)
    else {
      request.pending=false
      setTimeout(()=>{
        if (opening.get(target.s)===request) opening.delete(target.s)
        chatButton()
      },4000)
    }
    chatButton()
  }
}
function agentCard(a) {
  const card=$('card')
  card.hidden=!a
  chatButton()
  if (!a) return
  const s=a.session, body=$('details')
  const heading=$('agentName')
  heading.replaceChildren()
  badge(node('span',heading),a)
  heading.append(owner(a))
  heading.setAttribute('aria-label','Agent '+s.number+' · '+owner(a))
  body.replaceChildren()
  const model=a.model || (a.ag!=null && s.model?'Session · ':'')+(s.model || 'Model unknown')
  node('div',body,'model',[model,modelSize(a)].filter(Boolean).join(' · '))
  node('div',body,null,s.title || 'Untitled session')
  const line=gitLine(world.git.get(projectKey(s)),true)
  if (line) node('div',body,'sub',line)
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
let lastInput=Date.now()
function closeAway() {
  if ($('away').contains(document.activeElement)) screen.focus()
  $('away').hidden=true
  away=null
}
$('closeAway').onclick=closeAway
function showAway() {
  const summary=awaySummary(world,away.from,away.to)
  if (!summary) return closeAway()
  const body=$('awayBody'), focus=document.activeElement?.dataset.entry
  const content=document.createDocumentFragment()
  $('awayTitle').textContent='While you were away · '+summary.minutes+' min'
  for (const {title,rows,more} of summary.groups) {
    node('h3',content,null,title)
    for (const row of rows) {
      const a=world.crew.get(row.id), present=a && !a.leaving
      const label=present ? owner(a) : row.name+' · '+row.label
      const line=node(present?'button':'span',content,null,label+(row.count>1?' × '+row.count:''))
      if (!present) continue
      line.dataset.entry=title+row.id
      line.onclick=()=>{
        const p=row.processId && world.finished.find(p=>p.id===row.processId)
        closeAway()
        if (p) selectProcess(p)
        else track(row.id)
      }
    }
    if (more) node('span',content,null,'and '+more+' more')
  }
  body.replaceChildren(content)
  if (focus) ([...body.querySelectorAll('button')].find(b=>b.dataset.entry===focus) || $('closeAway')).focus({preventScroll:true})
  $('away').hidden=false
}
function returned(from=lastInput) {
  if (document.hidden || tour) return
  lastInput=Date.now()
  if (replay || lastInput-from<awayAfter) return
  away={from,to:lastInput}
  showAway()
  if (away && compact.matches && !dialog.open) for (const p of Object.values(panels)) openPanel(p,false)
}
for (const type of ['pointerdown','pointermove','keydown','wheel']) {
  window.addEventListener(type,()=>returned(),{passive:true,capture:true})
}
document.addEventListener('visibilitychange',()=>returned())
function clearProcess(p) {
  if (!p.unseen) return
  station.clear(p)
  refreshView()
  updateTitle()
}
function selectProcess(p) {
  selected=p
  clearProcess(p)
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
    row.onclick=()=>{
      if (selected?.id!==p.id) return selectProcess(p)
      selected=null
      clearProcess(p)
      processes(nowAt())
      dirty=true
    }
    clear.hidden=!p.unseen
    clear.setAttribute('aria-label','Clear failure '+p.label)
    clear.onclick=()=>{clearProcess(p);row.focus()}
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
  title.title=edit.file+(edit.open && !hidden?' · Open in VS Code':'')
  if (edit.open) title.disabled=hidden
  if (edit.open) title.onclick=async()=>{
    if (hidden) return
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
function limits(now) {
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
      const valid=resetTime(part?.resets), date=new Date(valid)
      const text=valid ? date.toLocaleString('en-GB',{weekday:'short',hour:'2-digit',minute:'2-digit'}) : '—'
      node('span',row,'reset',text).title=valid?date.toLocaleString():'Unknown reset time'
      const history=world.limitHistory[who+'-'+period]
      if (!part || !history) continue
      const {state,at}=forecast(history.samples,now,period)
      if (state==='early') continue
      const time=new Date(at).toLocaleString('en-GB',{weekday:period==='week'?'short':undefined,hour:'2-digit',minute:'2-digit'})
      node('div',body,'forecast '+state,state==='out'?'Runs out about '+time+', before the reset':'Lasts until the reset')
    }
  }
}
function update(now) {
  if (follow && (!world.crew.has(follow) || cursor && world.crew.get(follow).leaving)) track(undefined,true)
  if (lastRevision!==world.revision) {
    projectNames=station.projects()
    filterCaption()
    if (cursor) choose(walkCrew(world,cursor,0))
    if (away) showAway()
  }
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
  if (lastRevision!==world.revision || Math.floor(lastSecond/60)!==Math.floor(now/60000)) limits(now)
  if (lastRevision!==world.revision) agentCard(world.crew.get(follow))
  lastRevision=world.revision
  lastSecond=Math.floor(now/1000)
}
function privacy(on) {
  hidden=on
  if (on) {
    for (const notice of visibleAlerts.values()) notice.close()
    visibleAlerts.clear()
  }
  $('private').setAttribute('aria-checked',on)
  $('privateMark').hidden=!on
  const convert=on?names.alias:names.original
  project=convert(project)
  follow=names.agentId(follow,on)
  if (cursor) cursor={id:names.agentId(cursor.id,on),order:cursor.order.map(id=>names.agentId(id,on))}
  refreshView()
  if (selected) selected=[...world.processes.values(),...world.finished].find(p=>p.id===convert(selected.id))
  if (reading) reading=world.edits(follow).find(row=>row.order===reading.order)
  // Closed popovers and cards retain their DOM. Drop stale text and attributes
  // before repainting, even if replay is paused or the tab has no animation.
  for (const id of ['projects','agentName','details','awayBody','announcement','attention','stop']) $(id).replaceChildren()
  const a=world.crew.get(follow)
  if (a) $('stop').textContent='Following '+name(a)+'  ×'
  lastRevision=-1
  const now=nowAt()
  update(now)
  updateHover(true)
  updateTitle()
  draw(world,cam,now,reduced.matches,follow,world.crew.get(cursor?.id) || hover,selected,fitScale,low)
  minimap()
}
$('private').onclick=()=>privacy(!hidden)
function clamp() {
  cam.x=Math.min(W,Math.max(0,cam.x))
  cam.y=Math.min(H,Math.max(0,cam.y))
  cam.z=Math.min(6,Math.max(fitScale,cam.z))
  $('zoom').textContent=Math.round(cam.z*100/fitScale)+'%'
  dirty=true
}
function track(id,keepCursor=false) {
  if (!keepCursor && cursor && cursor.id!==id) choose()
  if (id!==follow) reading=null
  follow=id
  lastRevision=-1
  const a=world.crew.get(id)
  $('stop').hidden=!a
  $('follow').setAttribute('aria-pressed',!!a)
  if (a) {
    if (compact.matches) closeAway()
    $('stop').textContent='Following '+name(a)+'  ×'
    cam.z=Math.max(cam.z,2.65)
    if (compact.matches) for (const p of Object.values(panels)) openPanel(p,false)
    clamp()
  }
  lastSecond=-1
}
function choose(next) {
  const changed=cursor?.id!==next?.id
  cursor=next
  const a=world.crew.get(next?.id)
  const text=a ? [name(a),projectName(a.session),a.task].join(', ') : ''
  if (changed || $('announcement').textContent!==text) $('announcement').textContent=text
  if (!changed) return
  dirty=true
  if (!a) return
  const x=screen.width/2+(a.x-cam.x)*cam.z, y=screen.height/2+(a.y-cam.y)*cam.z
  if (x<0 || x>screen.width || y<0 || y>screen.height) {
    cam.x=a.x
    cam.y=a.y-8
    clamp()
  }
}
function fit() {
  track()
  Object.assign(cam,{x:W/2,y:H/2,z:fitScale})
  clamp()
}
function resize(restore=false) {
  const {clientWidth:w,clientHeight:h}=screen.parentElement
  if (!restore && screen.width===w && screen.height===h && fitScale) return
  screen.width=w
  screen.height=h
  fitScale=Math.min((w-16)/W,(h-16)/H)
  if (tour) { tour.target=null; dirty=true; return }
  if (!restore && !follow) {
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
window.addEventListener('resize',()=>resize())
resize()
function showPointer() {
  document.body.classList.remove('idle')
  clearTimeout(tour.timer)
  tour.timer=setTimeout(()=>document.body.classList.add('idle'),3000)
}
function bigScreen(fullscreen) {
  if (tour) return
  tour={focus:document.activeElement,cam:{},fullscreen:fullscreen && !document.fullscreenElement}
  pointer=drag=null
  updateHover(true)
  document.body.classList.add('big')
  screen.focus({preventScroll:true})
  resize(true)
  tour.cam={x:W/2,y:H/2,z:fitScale}
  showPointer()
  if (tour.fullscreen) {
    const current=tour
    document.documentElement.requestFullscreen?.().then(()=>{
      if (!tour && document.fullscreenElement) return document.exitFullscreen()
      if (tour===current) resize(true)
    }).catch(()=>{})
  }
}
function leaveBig() {
  if (!tour) return
  const {focus,timer,fullscreen}=tour
  if (fullscreen && document.fullscreenElement) {
    tour.fullscreen=false
    document.exitFullscreen().then(leaveBig,leaveBig)
    return
  }
  clearTimeout(timer)
  tour=null
  lastInput=Date.now()
  document.body.classList.remove('big','idle')
  $('attention').textContent=''
  focus.focus({preventScroll:true})
  resize(true)
}
$('big').onclick=()=>bigScreen(true)
document.addEventListener('fullscreenchange',()=>{
  if (!document.fullscreenElement) leaveBig()
})
document.addEventListener('click',e=>{
  if (!tour) return
  e.stopPropagation()
  e.preventDefault()
  leaveBig()
},true)
function visit(stamp,now,change) {
  const stop=nextStop(world,now,stamp,tour.stop), {room,urgent}=stop
  if (change || stop!==tour.stop || !tour.target) {
    const date=new Date(now)
    $('bigTime').textContent=(replay?'Replay · ':'')+date.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    const usage=who=>{
      const l=world.limits.get(who)
      const percent=p=>p ? Math.round(p.used)+'%' : 'n/a'
      return '5h '+percent(l?.five)+' · Week '+percent(l?.week)
    }
    $('bigStats').textContent=world.crew.size+' agents · '+world.processes.size+' processes\nClaude  '+usage('claude')+'\nCodex   '+usage('codex')
    $('attention').hidden=!urgent
    $('attention').textContent=urgent?'Needs you · '+projectName(world.crew.get(urgent).session):''
    tour.stop=stop
  }
  if (!tour.target || room!==tour.room) {
    tour.room=room
    tour.from={...tour.cam}
    tour.start=stamp
    tour.target=room ? {x:room.x+room.w/2,y:room.y+room.h/2,
      z:Math.min(screen.width/(room.w+80),screen.height/(room.h+120))} : {x:W/2,y:H/2,z:fitScale}
  }
  const u=reduced.matches ? 1 : Math.min(1,(stamp-tour.start)/1200)
  const ease=u*u*(3-2*u)
  for (const k of ['x','y','z']) {
    const value=u===1?tour.target[k]:tour.from[k]+(tour.target[k]-tour.from[k])*ease
    if (value!==tour.cam[k]) dirty=true
    tour.cam[k]=value
  }
}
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
  if (tour) {
    if (!e.repeat && (e.key==='Escape' || e.key.toLowerCase()==='b')) leaveBig()
    e.preventDefault()
    return
  }
  if (dialog.open || document.querySelector(':popover-open') || e.metaKey || e.ctrlKey || e.altKey) return
  if (document.activeElement===screen || document.activeElement===document.body) {
    const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key]
    if (step) {
      screen.focus({preventScroll:true})
      const next=walkCrew(world,cursor,step)
      if (follow) track()
      choose(next)
      e.preventDefault()
      return
    }
    if (e.key==='Enter' && cursor) {
      track(cursor.id)
      e.preventDefault()
      return
    }
  }
  switch (e.key.toLowerCase()) {
    case 'b': if (!e.repeat) bigScreen(true); break
    case 'f': track(world.busiest(nowAt())?.id); break
    case 'escape': if (away) closeAway(); else track(); break
    case '0': fit(); break
    case '+': case '=': zoom(1.25); break
    case '-': zoom(.8); break
    default: return
  }
  e.preventDefault()
})
screen.onwheel=e=>{
  e.preventDefault()
  if (tour) return
  zoom(e.deltaY<0?1.15:1/1.15,e.offsetX,e.offsetY)
}
screen.onpointerdown=e=>{
  if (tour || e.button!==0 || drag) return
  choose()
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
  if (tour) return showPointer()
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
  const w=screen.width/cam.z,h=screen.height/cam.z
  mini.strokeStyle='#dcffe4'
  mini.lineWidth=5
  mini.strokeRect(cam.x-w/2,cam.y-h/2,w,h)
  mini.resetTransform()
  mini.textAlign='center'
  mini.textBaseline='middle'
  for (const a of world.crew.values()) {
    const s=a.session, size=a.ag==null?24:18
    const x=Math.round(a.x*radar.width/W)-size/2, y=Math.round(a.y*radar.height/H)-size/2
    mini.fillStyle='#06101a'
    mini.fillRect(x-5,y-1,size+6,size+2)
    mini.fillStyle=paint(a)
    mini.fillRect(x-4,y,3,size)
    mini.fillStyle=badgeFill(s)
    mini.fillRect(x,y,size,size)
    mini.fillStyle=badgeInk(s)
    mini.font='bold '+(size-3)+'px Consolas,monospace'
    mini.fillText(s.number,x+size/2,y+size/2+1,size-1)
  }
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
  closeAway()
  choose()
  lastInput=Date.now()
  refreshView()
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
    const history=isDemo ? {...demoLog,events:demoLog.events.slice(),end:Date.now()} :
      await (await fetch('/events/station/history')).json()
    replay=new Replay(history,live.sessions)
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
  if (replay || !audio || !enabled('chime') || quietAt(alertOptions(),Date.now())) return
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
function alertOptions() {
  return {needs:enabled('needs'),failure:enabled('failure'),low:enabled('low'),long:enabled('long'),
    quiet:enabled('quietHours'),from:$('from').value || '22:00',to:$('to').value || '08:00',project,replay:!!replay}
}
for (const id of ['from','to']) {
  const input=$(id), key='station-'+id
  try { input.value=localStorage.getItem(key) || input.defaultValue } catch {}
  input.onchange=()=>{
    if (!input.value) input.value=input.defaultValue
    try { localStorage.setItem(key,input.value) } catch {}
  }
}
for (const id of ['alerts','chime','needs','failure','low','long','quietHours']) {
  const button=$(id), key='station-'+id
  button.disabled=id==='alerts' && !('Notification' in window) || id==='chime' && !('AudioContext' in window)
  if (button.disabled) continue
  try {
    const saved=localStorage.getItem(key)
    if (saved!=null) button.setAttribute('aria-checked',saved==='true')
  } catch {}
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
let lastIcon
function planet(state) {
  if (state===lastIcon) return
  lastIcon=state
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=32
  const c=canvas.getContext('2d'), ink='#071115'
  c.fillStyle={green:'#8bf9b4',amber:'#ffbf50',red:'#ff6259',neutral:'#a3beb7'}[state]
  c.strokeStyle=ink
  c.lineWidth=2
  c.beginPath()
  c.arc(15,16,11,0,2*Math.PI)
  c.fill()
  c.stroke()
  c.beginPath()
  c.ellipse(15,16,15,4,-.45,0,2*Math.PI)
  c.lineWidth=5
  c.stroke()
  c.strokeStyle=c.fillStyle
  c.lineWidth=2
  c.stroke()
  c.strokeStyle=ink
  c.beginPath()
  if (state==='amber') {
    c.moveTo(23,15)
    c.lineTo(31,30)
    c.lineTo(15,30)
    c.closePath()
    c.fill()
    c.stroke()
  } else if (state==='red') {
    c.rect(17,17,14,14)
    c.fill()
    c.stroke()
    c.beginPath()
    c.moveTo(21,21)
    c.lineTo(27,27)
    c.moveTo(21,27)
    c.lineTo(27,21)
    c.stroke()
  }
  document.querySelector('link[rel=icon]').href=canvas.toDataURL()
}
function updateTitle() {
  const count=[...world.crew.values()].filter(needsUser).length
  const title=(replay?'Replay · ':count?'('+count+') ':'')+'The Station'
  if (document.title!==title) document.title=title
  planet(iconState(world))
}
const visibleAlerts=new Map()
function notify(notices) {
  if (!notices.length || !enabled('alerts') && !enabled('chime')) return
  chime()
  for (const {agent,body,id,who,period,resets} of notices) {
    if (id) live.limitHistory[id].warned=resets
    if (!enabled('alerts') || Notification.permission!=='granted') continue
    const title=agent ? owner(agent) : who==='claude'?'Claude':'Codex'
    const text=body || (period==='five'?'5-hour':'Weekly')+' limit is running low'
    try {
      const tag=id || agent.id, notice=new Notification(title,{body:text,tag})
      if (!hidden && agent) {
        visibleAlerts.set(tag,notice)
        notice.onclose=()=>{if (visibleAlerts.get(tag)===notice) visibleAlerts.delete(tag)}
      }
    } catch {} // Some mobile browsers only support service worker notifications.
  }
}
function ingest(e) {
  const at=Date.now()
  if (isDemo) {
    demoLog.events.push({...e,at})
    while (demoLog.events[0].at<at-3600000 || demoLog.events.length>20000) demoLog.events.shift()
    demoLog.start=Math.max(demoLog.start,at-3600000)
  }
  const outcome=live.ingest(e,at)
  if (replay) { chatButton(); return } // keeps up quietly behind the replay
  refreshView()
  ready=true
  // Frames pause in hidden tabs. Attention signals must still update immediately.
  updateTitle()
  if (outcome) notify((station.alerts || alertsFor)(e,outcome,alertOptions(),at))
  if (!isDemo && (e.k==='limits' || e.k==='batch')) {
    try { localStorage.setItem('station-limits',JSON.stringify(live.limitHistory)) } catch {}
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
$('private').setAttribute('aria-checked',hidden)
$('privateMark').hidden=!hidden
refreshView()
updateTitle()
if (isDemo) {
  signal('Demo','demo')
  demoNext=demo(params.get('demo'),params.get('seed'),ingest)
  if (params.get('away')==='1') returned(Date.now()-24*60000)
} else connect()
if (params.get('big')==='1') bigScreen(false)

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
    replay.advance(dt*1000,now)
    if (playing && !replay.speed) speed(0)
    if (Math.floor(nowAt()/1000)!==lastSecond || !replay.speed && playing) clock()
    else if (playing) $('scrub').value=replay.time
    now=replay.time
  } else live.tick(dt,now)
  const source=replay?.station || live
  if (hidden && (source.revision!==station.revision || source.pulses.length!==station.pulses.length)) refreshView()
  if (project!=null && (lastRevision!==station.revision || world.pulses.length)) world=station.view(project)
  const change=lastRevision!==world.revision || lastSecond!==Math.floor(now/1000)
  if (change) update(now)
  const a=world.crew.get(follow)
  if (tour) visit(stamp,now,change)
  else if (a) { cam.x=a.x; cam.y=a.y-8 }
  if (pointer) updateHover(change)
  active=world.departures.length>0 || [...world.crew.values()].some(a=>a.path.length || a.flight) ||
    !reduced.matches && (world.pulses.length>0 || now-world.launch<1800)
  if (dirty || change || active || !reduced.matches) {
    const pending=tour ? draw(world,tour.cam,now,reduced.matches,null,null,null,fitScale,low) :
      draw(world,cam,now,reduced.matches,follow,world.crew.get(cursor?.id) || hover,selected,fitScale,low)
    if (!tour && (dirty || change || active && stamp-lastMap>90)) { minimap(); lastMap=stamp }
    dirty=(pending || active) && reduced.matches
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
