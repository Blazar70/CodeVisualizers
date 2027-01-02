import { rooms, links, route, vacancy, machines } from './station-map.js'
import { ChatActivity, chatAdvice } from './chat-size.js'
export { chatAdvice }
export const beamSeconds = .9

// Keep state independent of the renderer. The sprite palette order is checked in test.mjs.
const trims=['gold','violet','lime','white','pink','coal','green','red']
export function modelRank(model) {
  if (/\b(?:haiku|luna|mini|nano)\b/i.test(model)) return 1
  if (/\b(?:fable|opus|pro|gpt\b.*\bastra)\b/i.test(model)) return 3
  if (/\b(?:sonnet|gpt\b.*\bsol)\b/i.test(model)) return 2
  return 0
}
export const agentRank=a=>modelRank(a.model || a.session.model)
export function actionFor(a) {
  if (a.path.length) return 'run'
  if (a.ask) return 'ask'
  if (a.cheer!=null) return 'cheer'
  if (a.finished) return 'rest'
  if (a.waiting) return 'wait'
  switch (a.room.id) {
    case 'archive': return a.cat==='search'?'search':'read'
    case 'forge': return 'forge'
    case 'engine': return 'repair'
    case 'comms': return 'call'
    case 'hangar': return a.cat==='agent'?'signal':'think'
    default: return 'think'
  }
}

const jobs = {
  read: ['archive','Reading','#67c7ff'], search: ['archive','Searching','#bb96ff'],
  edit: ['forge','Editing','#ff924e'], shell: ['engine','Running','#ffe476'],
  agent: ['hangar','Delegating','#dd99ff'], web: ['comms','Browsing','#48ffdb'],
  other: ['comms','Calling','#98f4ff']
}
const key = (...parts) => JSON.stringify(parts)
const recent = 15*60_000
const clashWindow = 10*60_000
const byTime = (a,b)=>a.edit.t-b.edit.t || a.order-b.order
export const name = a => a.label || (a.ag==null ? (a.session.tool==='codex'?'Codex':'Claude') : a.ag)
export const projectKey = s => s.projectId ?? s.project
export const needsUser = a => a.ask || (a.waiting && !a.finished)
export function chatLabel(session,live) {
  if (!session?.chat || !live.sessions.has(session.s)) return ''
  const kind=live.sessions.get(session.s).chat
  return kind==='chat'?'Open chat in VS Code':kind==='project'?'Open project in VS Code':''
}
export function gitLine(g,full=false) {
  if (!g?.branch) return ''
  const {branch,files,ahead}=g
  const parts=[branch]
  if (files) parts.push(files+(full ? (files===1?' changed or new file':' changed or new files')+' not committed' : ' unsaved'))
  if (ahead==null) parts.push('not on a remote')
  else if (ahead) parts.push(ahead+(full ? ahead===1?' commit':' commits' : '')+' to push')
  else if (!files) parts.push('all saved')
  return parts.join(' · ')
}
// The tour uses wall time even when replay is paused. Activity uses station time.
export function nextStop(world,now,stamp,previous) {
  const crew=[...world.crew.values()].filter(a=>!a.leaving)
  const urgent=crew.find(a=>a.id===previous?.urgent && needsUser(a)) ||
    crew.find(a=>a.ask) || crew.find(needsUser)
  if (urgent) return previous?.urgent===urgent.id ? previous : {urgent:urgent.id,room:urgent.room}
  const overview=()=>({visited:[],until:stamp+12000})
  if (!previous || previous.urgent || !crew.length && previous.room) return overview()
  if (stamp<previous.until) return previous
  if (previous.visited.length===3) return overview()
  const scores=new Map()
  for (const a of crew) {
    const score=1+a.calls.filter(t=>now-t<60000).length
    scores.set(a.room,(scores.get(a.room) || 0)+score)
  }
  const busy=[...scores.keys()].sort((a,b)=>scores.get(b)-scores.get(a))
  const room=busy.find(r=>!previous.visited.includes(r)) || busy.find(r=>r!==previous.room) || busy[0]
  return room ? {room,visited:[...previous.visited,room],until:stamp+12000} : overview()
}
export const shouldAlert = e => !e.r && (e.k==='ask' || (e.k==='end' && !e.finished))
const minute=60_000, lookback={five:60*minute,week:1440*minute}
export const awayAfter=10*minute
export function resetTime(value) {
  if (!value) return null
  const ms=typeof value==='string' && !Number.isFinite(+value) ? Date.parse(value) :
    +value<1e11 ? +value*1000 : +value
  return Number.isFinite(ms) ? ms : null
}
export function forecast(samples,now,period=samples.at(-1)?.period) {
  const last=samples.at(-1), early={state:'early',at:null}
  const reset=resetTime(last?.resets)
  if (!reset || reset<=now || now-last.t>30*minute || last.t>now) return early
  // A weekly window can also have less than five hours left. The meters always pass their period.
  const since=now-lookback[period ?? (reset-now>5*60*minute?'week':'five')]
  let first=last
  for (let i=samples.length-2;i>=0;i--) {
    const p=samples[i]
    if (p.t<since || resetTime(p.resets)!==reset || p.used>first.used) break
    first=p
  }
  const span=last.t-first.t, rise=last.used-first.used
  if (!(span>=10*minute && rise>0)) return early
  const at=last.t+Math.max(0,100-last.used)*span/rise
  return {state:at<reset?'out':'lasts',at}
}
export function iconState(world) {
  if (world.replay) return 'neutral'
  const crew=[...world.crew.values()]
  if (crew.some(a=>a.ask)) return 'amber'
  if (world.failures.length) return 'red'
  return crew.some(needsUser)?'amber':'green'
}
const ongoing=cmd=>/\b(?:dev|serve|watch|start|server)\b/i.test(cmd)
export function quietAt({quiet,from='22:00',to='08:00'},now) {
  if (!quiet) return false
  const date=new Date(now)
  const time=[date.getHours(),date.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
  return from>to ? time>=from || time<to : time>=from && time<to
}
export function alertsFor(e,outcome,options,now) {
  if (e.r || e.k==='batch' || options.replay || quietAt(options,now)) return []
  const {agent,process:p,low}=outcome || {}
  if (low) return options.low ? low : []
  if (!agent || options.project!=null && projectKey(agent.session)!==options.project) return []
  if (shouldAlert(e) && options.needs!==false) return [{agent,body:agent.task}]
  if (p?.unseen && options.failure) return [{agent,body:p.label+' failed'}]
  if (options.long && p?.command && !p.error && p.end-p.t>=2*minute && !ongoing(p.command) &&
      (e.k==='result' || e.status==='completed')) return [{agent,body:p.label+' finished'}]
  return []
}
export function walkCrew(world,previous,delta) {
  const order=world.orderedCrew().filter(a=>!a.leaving).map(a=>a.id)
  if (!order.length) return
  let index=order.indexOf(previous?.id)
  if (index<0 && previous) {
    const old=previous.order, i=old.indexOf(previous.id)
    const next=old.slice(i+1).concat(old.slice(0,i)).find(id=>order.includes(id))
    index=next ? order.indexOf(next) : 0
  }
  if (index<0 && delta<0) index=0
  return {id:order[(index+delta+order.length)%order.length],order}
}
export function awaySummary(world,from,to) {
  const minutes=Math.floor((to-from)/minute)
  if (world.replay || to-from<awayAfter) return
  const groups=[]
  for (const title of ['Needs you','Failed','Committed','Finished']) {
    const rows=new Map()
    if (title==='Needs you') {
      for (const a of world.orderedCrew()) if (needsUser(a)) rows.set(a.id,{id:a.id,count:1})
    } else for (const entry of world.log) {
      if (entry.at<from || entry.at>to || entry.title!==title) continue
      if (world.project!=null && entry.project!==world.project) continue
      const row=rows.get(entry.id)
      if (row) row.count++
      else rows.set(entry.id,{...entry,count:1})
    }
    if (rows.size) groups.push({title,rows:[...rows.values()].slice(0,4),more:Math.max(0,rows.size-4)})
  }
  if (groups.length) return {minutes,groups}
}
const failed = status => /error|fail|cancel|abort|kill|reject|timeout/i.test(status)
const kinds = new Set('session agent agentdone prompt say think tool code result bg bgdone end ask gone usage cost context limits git'.split(' '))
function stripSetup(command) {
  let text = command.trim()
  // Skip setup only at the start. Keep separators inside quoted paths and values.
  const cd = /^cd\s+(?:"[^"]*"|'[^']*'|[^"';&])*(?:&&|;)\s*/i
  const assign = /^(?:(?:export|set)\s+)?(?:\$(?:env:)?)?[a-z_]\w*\s*=\s*(?:"[^"]*"|'[^']*'|[^"'\s;&])*(?:\s*(?:&&|;)\s*|\s+)/i
  for (;;) {
    const next = text.replace(cd,'').replace(assign,'')
    if (text === next || !next) return text || command
    text = next
  }
}
function shellLabel(e) {
  return e.label && e.label !== e.cmd ? e.label : stripSetup(e.cmd || e.name || 'Background job')
}
const normalize = cmd => cmd && stripSetup(cmd).replace(/"(?:\\.|[^"\\])*"|'[^']*'|\s+/g,m=>/^\s/.test(m)?' ':m)
const checkCommands = [
  /^(?:npm|pnpm|yarn|bun|cargo|go|dotnet|mvn|gradlew|make) (?:run )?(?:test|build)\b/i,
  /^node (?:[^ ]+ )*(?:--test\b|(?:[^ ]*[\\/])?(?:test|build)\.[cm]?js\b)/i,
  /^(?:npx |bunx |pnpm exec )?(?:pytest|vitest|jest|ctest|tsc|playwright test|vite build)\b/i,
  /^python(?:3)? -m (?:pytest|unittest|build)\b/i
]
function isCheck(cmd) {
  return (cmd || '').replace(/"(?:\\.|[^"\\])*"|'[^']*'/g,'_').split(/&&|[;|]/).some(part=>
    checkCommands.some(pattern=>pattern.test(part.trim())))
}
// Two 20-frame loops at 12 fps. Count only time on the ground after the walk back.
const cheerSeconds=2*20/12
const testRuns=[
  /^(?:npm|pnpm|yarn|bun|cargo|go|dotnet|mvn|gradlew|make) (?:run )?test(?: |$)/i,
  /^node (?:-\S+ )*(?:--test|(?:\S*[\\/])?test\.[cm]?js)(?: |$)/i,
  /^(?:(?:npx|python3? -m|pnpm exec) )?(?:vitest|jest|playwright test|pytest|unittest)(?: |$)/i
]
// A successful shell result only vouches for the final command and its && prerequisites.
function celebrate(world,agent,command,now) {
  const tail=command.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g,'_').split(/\|\||[;|]/).at(-1)
  for (const part of tail.split('&&')) {
    const cmd=stripSetup(part)
    const git=/^git (?:-C \S+ )?(commit|merge)(?: |$)/i.exec(cmd)
    const test=testRuns.some(pattern=>pattern.test(cmd))
    if (git && !/ --(?:dry-run|abort|quit|help)(?: |$)/.test(cmd)) {
      world.remember('Committed',agent,now)
      if (now-world.launch>=5000) {
        world.launch=now
        world.launchTone=agent.session.tool
      }
      if (!world.replay && git[1].toLowerCase()==='commit') agent.cheer=0
    }
    if ((test || /^(?:(?:npx|pnpm exec) )?tsc(?: |$)/i.test(cmd)) && now-world.passed>=5000) world.passed=now
    if (test && !world.replay) agent.cheer=0
  }
}
export const elapsed = ms => {
  const sec = Math.max(0,Math.floor(ms / 1000))
  return sec < 60 ? sec+'s' : Math.floor(sec / 60)+'m '+String(sec % 60).padStart(2,'0')+'s'
}

export class Replay {
  lastLaunch = -Infinity
  speed = 0
  constructor({start,end,events},sessions=new Map()) {
    Object.assign(this,{start,end,events})
    this.preferred=new Map([...sessions].map(([s,v])=>[s,v.number]))
    this.seek(start)
  }
  seek(time) {
    // Forward continues from here. Only going back replays from the start.
    if (!(time>=this.time)) {
      this.station=new Station(true,this.preferred)
      this.index=0
    }
    this.time=time
    while (this.events[this.index]?.at<=time) {
      this.station.ingest({...this.events[this.index++],r:1},time)
    }
  }
  advance(ms,wallTime) {
    const before=this.time
    let simulated=before
    this.time=Math.min(this.end,before+ms*this.speed)
    while (this.events[this.index]?.at<=this.time) {
      const e=this.events[this.index++], {launch,launchTone}=this.station
      this.station.tick((e.at-simulated)/1000,e.at)
      simulated=e.at
      this.station.ingest(e,e.at)
      if (launch!==this.station.launch) {
        if (wallTime-this.lastLaunch<5000) Object.assign(this.station,{launch,launchTone})
        else this.lastLaunch=wallTime
      }
    }
    this.station.tick((this.time-simulated)/1000,this.time)
    if (this.time===this.end) this.speed=0
    return (this.time-before)/1000
  }
}

export class Station {
  departures=[]
  constructor(replay=false,preferred=new Map()) {
    this.replay=replay
    this.preferred=preferred
  }
  numbers=new Map()
  numberFor(s) {
    if (this.numbers.has(s)) return this.numbers.get(s)
    const used=new Set(this.numbers.values())
    let number=this.preferred.get(s)
    if (!number || used.has(number)) {
      number=1
      while (used.has(number)) number++
    }
    this.numbers.set(s,number)
    return number
  }
  log=[]
  remember(title,a,at,processId) {
    if (this.replay) return
    this.log.unshift({title,at,id:a.id,name:name(a),project:projectKey(a.session),label:a.session.project,processId})
    if (this.log.length>200) this.log.pop()
  }
  limitHistory={}
  readLimits(e,now) {
    const {who,t}=e, low=[]
    if (this.limits.get(who)?.t>t) return
    this.limits.set(who,e)
    for (const period of ['five','week']) {
      const part=e[period]
      if (!Number.isFinite(part?.used) || !Number.isFinite(t)) continue
      const id=who+'-'+period, resets=resetTime(part.resets), used=part.used
      const history=this.limitHistory[id] ??= {samples:[]}
      const samples=history.samples, last=samples.at(-1)
      if (last?.t>t) continue
      const same=last && last.resets===resets && used>=last.used
      if (!same) {
        samples.length=0
        if (!resets) delete history.warned
      } else if (Math.floor(t/minute)===Math.floor(last.t/minute)) samples.pop()
      samples.push({t,used,resets})
      while (samples[0].t<t-lookback[period]) samples.shift()
      if (this.replay || e.r || resets!=null && resets<=now || history.warned===resets) continue
      const crossed=same && last.used<90 && used>=90
      if (crossed || forecast(samples,now,period).state==='out') low.push({id,who,period,resets})
    }
    return {low}
  }
  writers = new Map()
  get clashUntil() {
    return Math.max(-Infinity,...[...this.sessions.values()].map(s=>s.clashUntil ?? -Infinity))
  }
  // An edit counts for the same-file warning once its tool call has succeeded.
  // The result can arrive before or after the edit itself.
  settleEdit(session,id,ok,now) {
    for (const entry of session.unsettled.get(id) || []) if (ok) this.noteEdit(entry,now)
    session.unsettled.delete(id)
    session.settled.set(id,ok)
    if (session.settled.size>50) session.settled.delete(session.settled.keys().next().value)
  }
  noteEdit(entry,now) {
    const {edit:{fileId,t},agent}=entry
    if (!fileId || now-t>clashWindow) return
    const writers=this.writers.get(fileId) || new Map()
    for (const previous of writers.values()) {
      if (previous.agent.id===agent.id || Math.abs(t-previous.edit.t)>clashWindow) continue
      entry.clash=previous.agent
      previous.clash=agent
      for (const s of [agent.session,previous.agent.session]) {
        s.clashUntil=Math.max(s.clashUntil || 0,Math.max(t,previous.edit.t)+clashWindow)
      }
    }
    if (!(writers.get(agent.id)?.edit.t>t)) writers.set(agent.id,entry)
    this.writers.set(fileId,writers)
  }
  durations = new Map()
  slow(p,now) {
    const samples=this.durations.get(p.command)
    return p.end==null && !!samples && now-p.t>samples.threshold
  }
  sample(p) {
    if (!p.command || ongoing(p.command) || p.end<p.t) return
    const samples=this.durations.get(p.command) || []
    samples.push(p.end-p.t)
    if (samples.length>20) samples.shift()
    if (samples.length>=3) {
      const times=[...samples].sort((a,b)=>a-b), mid=times.length>>1
      const median=(times[mid]+times[(times.length-1)>>1])/2
      samples.threshold=Math.max(120000,3*median)
    }
    this.durations.set(p.command,samples)
  }
  sessions = new Map()
  git = new Map()
  pruneGit(id) {
    if (this.git.has(id) && ![...this.sessions.values()].some(s=>projectKey(s)===id)) this.git.delete(id)
  }
  crew = new Map()
  processes = new Map()
  finished = []
  limits = new Map()
  pulses = []
  launch = -Infinity
  passed = -Infinity
  revision = 0
  seen = new Map()
  get failures() { return this.finished.filter(p=>p.unseen) }
  get machines() { return [...this.processes.values(),...this.finished].filter(p=>p.motor) }
  assignMachines() {
    // Keep existing positions unless a running job needs a failed job's slot.
    const jobs = [...this.processes.values(),...this.failures]
    for (const p of jobs.slice(machines.length)) p.motor = null
    const free = machines.filter(m=>!jobs.some(p=>p.motor===m))
    for (const p of jobs) p.motor ??= free.shift()
    for (const p of this.finished) if (!p.unseen && !free.includes(p.motor)) p.motor = null
  }
  clear(p) {
    if (!p.unseen) return
    this.seen.set(p.id,p.end)
    p.unseen = false
    p.motor = null
    this.assignMachines()
    this.revision++
  }
  get failedOwners() {
    return new Set(this.failures.map(p=>this.crew.has(p.agent.id) ? p.agent.id : key(p.s,null)))
  }
  projects() {
    const labels=new Map(), counts=new Map()
    for (const s of this.sessions.values()) {
      const id=projectKey(s), label=s.project || 'Untitled'
      if (labels.has(id)) continue
      const count=(counts.get(label) || 0)+1
      counts.set(label,count)
      labels.set(id,count===1 ? label : label+' '+count)
    }
    return labels
  }
  orderedCrew(owners=this.failedOwners) {
    const rank = a => a.ask ? 0 : owners.has(a.id) ? 1 : a.finished ? 4 : a.waiting ? 2 : 3
    // Visit urgent crews first. Map insertion order then ranks whole projects and sessions.
    const projects=new Map()
    for (const a of [...this.crew.values()].sort((a,b)=>rank(a)-rank(b))) {
      const project=projectKey(a.session)
      if (!projects.has(project)) projects.set(project,new Map())
      const group=projects.get(project)
      if (!group.has(a.session)) group.set(a.session,[])
      const members=group.get(a.session)
      if (a.ag==null) members.unshift(a)
      else members.push(a)
    }
    return [...projects.values()].flatMap(group=>[...group.values()].flat())
  }
  view(project) {
    if (project==null) return this
    const matches=a=>projectKey(a.session)===project
    const job=p=>matches(p.agent)
    const subset=(map,test)=>new Map([...map].filter(([,v])=>test(v)))
    return Object.assign(Object.create(this),{
      sessions:subset(this.sessions,s=>projectKey(s)===project),crew:subset(this.crew,matches),
      git:this.git.has(project) ? new Map([[project,this.git.get(project)]]) : new Map(),
      processes:subset(this.processes,job),finished:this.finished.filter(job),
      pulses:this.pulses.filter(p=>matches(p.agent)),departures:this.departures.filter(matches),project
    })
  }
  activity(exclude) {
    const eligible=a=>exclude==null || projectKey(a.session)!==exclude
    const agents = [...this.crew.values()].filter(eligible).sort((a,b)=>(b.action?.t ?? 0)-(a.action?.t ?? 0) || (b.action?.order || 0)-(a.action?.order || 0))
    const ask = agents.find(a=>a.ask)
    if (ask) return ask
    return this.failures.find(p=>eligible(p.agent)) || agents.find(a=>a.ag==null && a.session.advice?.level===2) || agents.find(needsUser) || agents[0]
  }
  chatSession(follow) {
    const followed = this.crew.get(follow)?.session
    if (followed?.advice) return followed
    let fullest
    for (const s of this.sessions.values()) {
      if (s.advice && (!fullest || s.advice.fill>fullest.advice.fill)) fullest=s
    }
    return fullest
  }
  record(a,t,text) {
    if (!a.action || t>=a.action.t) a.action={t,text,order:this.revision}
  }
  hit(x,y) {
    // Robots are painted back to front by y, breaking ties in insertion order.
    let top
    for (const a of this.crew.values()) {
      if (a.flight || (top && top.y>a.y)) continue
      const main = a.ag==null
      if (Math.abs(x-a.x)<=(main?12:9) && y>=a.y-(main?34:26) && y<=a.y+2) top=a
    }
    return top || this.machines.find(p=>Math.abs(x-p.motor.x)<16 && Math.abs(y-p.motor.y+4)<16)
  }
  edits(follow) {
    if (follow) return this.crew.get(follow)?.session.edits.get(follow) || []
    return [...this.sessions.values()].flatMap(s=>[...s.edits.values()].flat()).sort(byTime)
  }
  editor(follow) {
    return follow ? this.crew.get(follow) : this.edits().at(-1)?.agent
  }
  busiest(now) {
    let best, score = -1
    for (const a of this.crew.values()) {
      if (a.leaving) continue
      const n = a.calls.filter(t => now-t < 60000).length + (a.waiting ? 0 : 1)
      if (n > score || (n === score && a.since > best.since)) { best = a; score = n }
    }
    return best
  }
  destination(a, id, task, e, preferred) {
    const room = rooms[id]
    const taken = this.occupied(a)
    if (id === 'core') for (const session of this.sessions.values()) {
      if (a.ag != null || a.session !== session) taken.push(session.pad)
    }
    const target = vacancy(room, taken, preferred)
    Object.assign(a, { room, task, cmd:e.cmd, since: e.t, target, job:e.k==='tool'?e.id:null, waiting: e.k === 'end', ask: e.k === 'ask' })
    a.cat = e.k==='tool' ? e.cat : null
    a.finished = a.waiting && !!e.finished
    if (e.r || a.x == null) {
      Object.assign(a, target, { path: [] })
    } else {
      a.path = route(a, target)
      // Include both beams if a helper finishes before it has arrived.
      const transfer = (a.flight || 0) + (e.k === 'agentdone' ? beamSeconds : 0)
      a.speed = Math.max(102, a.path.length * 4 / (2.8-transfer))
    }
  }
  occupied(except) {
    const taken=[...this.departures]
    for (const a of this.crew.values()) if (a!==except) {
      taken.push(a.target)
      if (a.flight) taken.push(a)
    }
    return taken
  }
  member(s, ag, e) {
    const id = key(s,ag ?? null)
    if (this.crew.has(id)) return this.crew.get(id)
    const session = this.sessions.get(s)
    const a = { id, session, ag, calls: [], steps: [], dir: 'down', step: 0 }
    if (ag == null) {
      this.destination(a,'core','Thinking',e,[session.pad])
    } else {
      this.destination(a,'hangar','Arriving',e)
    }
    if (!e.r) a.flight = beamSeconds
    this.crew.set(id,a)
    return a
  }
  ingest(e, now = Date.now()) {
    if (e.k === 'batch') {
      // A reconnect replaces the entire snapshot, including jobs gone while offline.
      const prior = this.failures
      for (const [id,t] of this.seen) if (now-t>recent) this.seen.delete(id)
      // Reserve surviving identities before a new arrival can take one earlier in the batch.
      const present=new Set()
      for (const event of e.events) {
        if (event.k==='gone') present.delete(event.s)
        else if (kinds.has(event.k) && event.k!=='limits') present.add(event.s)
      }
      const numbers=new Map([...this.numbers].filter(([s])=>present.has(s)))
      Object.assign(this,new Station(this.replay,this.preferred),{numbers,seen:this.seen,revision:this.revision+1,launch:this.launch,launchTone:this.launchTone,passed:this.passed,
        log:this.log,limitHistory:this.limitHistory,git:this.git})
      for (const event of e.events) this.ingest({...event,r:1},now)
      for (const id of this.git.keys()) this.pruneGit(id)
      // History may have rolled past an unacknowledged failure while offline.
      for (const p of prior) if (!this.failures.some(f=>f.id===p.id) &&
          !(this.sessions.get(p.s)?.successes.get(p.command)>p.end)) {
        p.motor = null
        this.finished = this.finished.filter(f=>f.id!==p.id)
        this.finished.push(p)
      }
      this.trimFinished()
      this.assignMachines()
      return
    }
    if (!kinds.has(e.k)) return
    this.revision++
    const {s,ag,t} = e
    if (e.k === 'limits') return this.readLimits(e,now)
    if (e.k === 'git') {
      if (!e.branch) this.git.delete(e.project)
      else if (!(this.git.get(e.project)?.t>t)) this.git.set(e.project,e)
      return
    }
    if (e.k === 'gone') {
      const session=this.sessions.get(s)
      this.sessions.delete(s)
      this.numbers.delete(s)
      if (session) this.pruneGit(projectKey(session))
      for (const [id,a] of this.crew) if (a.session.s === s) {
        this.crew.delete(id)
        if (e.r) continue
        const flight=a.beamOut ? a.flight : beamSeconds-(a.flight || 0)
        if (a.beamOut || flight>beamSeconds*.25) this.departures.push({...a,flight,beamOut:true,departedAt:now})
      }
      for (const [id,p] of this.processes) if (p.s === s) this.processes.delete(id)
      this.assignMachines()
      return
    }
    if (!this.sessions.has(s)) {
      const taken = [...this.sessions.values()].map(v => v.pad)
      const pad = vacancy(rooms.core, taken.concat(this.occupied()))
      const number=this.numberFor(s), trim=trims[(number-1)%trims.length]
      this.sessions.set(s,{ s, pad, number, trim, project: s, tool: 'claude', edits:new Map(), unsettled:new Map(), settled:new Map(), successes: new Map(), activity:new ChatActivity() })
      this.member(s,null,e)
    }
    const session = this.sessions.get(s)
    if (e.k === 'session') {
      const previous=projectKey(session)
      Object.assign(session,e)
      if (previous!==projectKey(session)) this.pruneGit(previous)
    }
    if (e.k === 'context' && ag==null) session.context=e
    session.activity.ingest(e)
    if (session.context) session.advice=chatAdvice(session.context, session.activity, session.tool)
    if (e.k === 'session' || e.k === 'context') return
    if (e.k === 'usage') { session.out = (session.out || 0) + e.out; return }
    if (e.k === 'cost') { session.usd = e.usd; return }
    const procId = e.k.startsWith('bg') ? key(s,'bg',e.id) : key(s,'shell',ag??null,e.id)
    if (e.k === 'bgdone' || e.k === 'result') {
      const p = this.processes.get(procId)
      const error = !!e.err || failed(e.status)
      const command = p?.command || normalize(e.cmd)
      const successes = session.successes
      if (!error && !e.pending && command) {
        if (!e.r && p && (e.k==='result' || e.status==='completed')) celebrate(this,p.agent,command,now)
        successes.set(command,Math.max(t,successes.get(command) ?? -Infinity))
        for (const f of this.failures) if (f.s===s && f.command===command && t>=f.end) this.clear(f)
      }
      if (p) {
        this.processes.delete(procId)
        if (!e.pending) {
          p.end = t
          this.sample(p)
          p.error = error
          p.smoke = error && !e.r ? now+2100 : 0
          p.unseen = error && (e.k==='bgdone' || t-p.t>=10_000 || isCheck(command)) &&
            (!e.r || now-t<=recent) && !this.seen.has(p.id) && !(successes.get(command)>t)
          if (!e.r && p.unseen) this.remember('Failed',p.agent,now,p.id)
          this.record(p.agent,t,(p.unseen?'Failed ':error?'Exited ':'Completed ')+p.label)
          if (!p.unseen && !p.smoke) p.motor = null
          this.finished.unshift(p)
          this.trimFinished()
        }
        this.assignMachines()
      }
      if (e.k==='result' && !e.pending) this.settleEdit(session,key(ag??null,e.id),!error,now)
      const a=this.crew.get(key(s,ag??null))
      const step=(p?.agent || a)?.steps.find(x=>x.id===e.id && x.bg===(e.k==='bgdone'))
      if (step) step.result=error?'Failed':e.pending?'Background':'OK'
      if (e.k==='result' && a && a.job!=null && a.job===e.id) {
        this.destination(a,'core','Thinking',e,ag==null ? [session.pad] : undefined)
      }
      if (p && !e.pending) return {agent:p.agent,process:p}
      return
    }
    if (e.k==='tool' && e.cat!=='shell' && this.processes.delete(procId)) this.assignMachines()
    let motor
    if (e.k === 'bg' || (e.k === 'tool' && e.cat === 'shell')) {
      const p = { id:key(procId,t), s, t, agent:this.member(s,ag,e), motor:this.processes.get(procId)?.motor,
        label:shellLabel(e), cmd:e.cmd, command:normalize(e.cmd) }
      this.processes.set(procId,p)
      this.assignMachines()
      motor = p.motor
      if (e.k === 'bg') {
        this.step(p.agent,e,p.label)
        this.record(p.agent,t,'Running '+p.label)
        return
      }
    }
    if (e.k === 'agentdone') {
      const a = this.crew.get(key(s,ag))
      if (!a) return
      if (e.r) this.crew.delete(a.id)
      else if (!a.leaving) {
        this.destination(a,'hangar','Departing',e)
        a.leaving = true
      }
      return
    }
    const a = this.member(s,ag,e)
    if (a.leaving) return
    switch (e.k) {
      case 'agent':
        if (e.label) a.label=e.label
        if (e.model) a.model=e.model
        break
      case 'prompt': case 'think':
        this.destination(a,'core','Thinking',e,ag == null ? [session.pad] : undefined)
        break
      case 'ask':
        this.destination(a,'lounge','Needs you · '+e.text,e,[{x:rooms.lounge.x+96,y:rooms.lounge.y+24,dir:'down'}])
        break
      case 'end':
        this.destination(a,'lounge',e.finished?'Finished':'Waiting for you',e)
        if (!e.r && ag==null) this.remember('Finished',a,now)
        break
      case 'say':
        a.message = e.text
        a.speechUntil = e.r ? 0 : now+6000
        break
      case 'code': {
        const edits=session.edits.get(a.id) || []
        const entry={agent:a,edit:e,order:this.revision}
        const call=key(ag??null,e.id)
        if (e.id==null || session.settled.get(call)) this.noteEdit(entry,now)
        else if (!session.settled.has(call)) session.unsettled.set(call,[...session.unsettled.get(call) || [],entry])
        edits.push(entry)
        edits.sort(byTime)
        if (edits.length>20) edits.shift()
        session.edits.set(a.id,edits)
        a.edit=edits.at(-1).edit
        break
      }
      case 'tool': {
        const [room,verb,color] = Object.hasOwn(jobs,e.cat) ? jobs[e.cat] : jobs.other
        const detail = e.cat==='shell' ? shellLabel(e) : e.file || e.label || e.cmd || e.name || ''
        a.calls = a.calls.filter(time => t-time < 60000)
        a.calls.push(t)
        this.step(a,e,verb+' '+detail)
        this.destination(a,room,verb+' '+detail,e,motor && [rooms.engine.spots[machines.indexOf(motor)]])
        if (!e.r) this.pulses.push({agent:a,link:links.find(l => [l.a,l.b].includes(room) && [l.a,l.b].includes('core')),color,start:now})
        break
      }
    }
    if (e.k!=='agent') this.record(a,t,e.k==='say' ? e.text : a.task)
    if (shouldAlert(e)) return {agent:a}
  }
  step(a,e,text) {
    const bg=e.k==='bg'
    a.steps=a.steps.filter(x=>x.id!==e.id || x.bg!==bg)
    a.steps.unshift({id:e.id,bg,text,result:'Running',t:e.t})
    a.steps.sort((x,y)=>y.t-x.t)
    a.steps.length=Math.min(8,a.steps.length)
  }
  trimFinished() {
    this.finished.sort((a,b)=>b.end-a.end)
    let slots = Math.max(0,20-this.failures.length)
    this.finished = this.finished.filter((p,i)=>p.unseen || (i<5 && slots-- > 0)).slice(0,20)
  }
  tick(dt,now) {
    if (this.writers.size && this.cleanAt!==Math.floor(now/1000)) {
      this.cleanAt=Math.floor(now/1000)
      for (const [file,writers] of this.writers) {
        for (const [id,x] of writers) if (now-x.edit.t>clashWindow) writers.delete(id)
        if (!writers.size) this.writers.delete(file)
      }
    }
    this.pulses = this.pulses.filter(p => now-p.start < 880)
    if (this.departures.length) {
      const count=this.departures.length
      this.departures=this.departures.filter(a=>(a.flight=Math.max(0,a.flight-dt))>0)
      if (this.departures.length!==count) this.revision++
    }
    for (const p of this.finished) if (!p.unseen && p.motor && now>=p.smoke) {
      p.motor = null
      this.revision++
    }
    for (const a of this.crew.values()) {
      let time=dt
      if (a.flight > 0) {
        time=Math.max(0,dt-a.flight)
        a.flight = Math.max(0,a.flight-dt)
        if (a.beamOut) {
          if (!a.flight) { this.crew.delete(a.id); this.revision++ }
          continue
        }
        if (a.flight) continue
      }
      if (a.cheer!=null && !a.path.length) {
        a.cheer+=time
        if (a.cheer>=cheerSeconds) a.cheer=null
      }
      let budget = a.speed * time
      while (budget > 0 && a.path.length) {
        const p = a.path[0], dx = p.x-a.x, dy = p.y-a.y
        const distance = Math.abs(dx)+Math.abs(dy)
        if (distance) a.dir = dx ? (dx>0?'right':'left') : (dy>0?'down':'up')
        const step = Math.min(budget,distance)
        a.step += step
        budget -= step
        if (step === distance) { a.x=p.x; a.y=p.y; a.path.shift() }
        else { a.x += Math.sign(dx)*step; a.y += Math.sign(dy)*step }
      }
      if (!a.path.length) {
        a.dir = a.target.dir
        if (a.leaving) {
          const remaining=a.speed ? budget/a.speed : time
          a.beamOut=true
          a.flight=Math.max(0,beamSeconds-remaining)
          if (!a.flight) { this.crew.delete(a.id); this.revision++ }
        }
      }
    }
  }
}
