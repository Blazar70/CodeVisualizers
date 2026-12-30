import { rooms, links, route, vacancy, machines } from './station-map.js'
import { ChatActivity, chatAdvice } from './chat-size.js'
export { chatAdvice }

const jobs = {
  read: ['archive','Reading','#67c7ff'], search: ['archive','Searching','#bb96ff'],
  edit: ['forge','Editing','#ff924e'], shell: ['engine','Running','#ffe476'],
  agent: ['hangar','Delegating','#dd99ff'], web: ['comms','Browsing','#48ffdb'],
  other: ['comms','Calling','#98f4ff']
}
const key = (...parts) => JSON.stringify(parts)
const recent = 15*60_000
export const name = a => a.label || (a.ag==null ? (a.session.tool==='codex'?'Codex':'Claude') : a.ag)
export const needsUser = a => a.ask || (a.waiting && !a.finished)
export const shouldAlert = e => !e.r && (e.k==='ask' || (e.k==='end' && !e.finished))
const failed = status => /error|fail|cancel|abort|kill|reject|timeout/i.test(status)
const kinds = new Set('session agent agentdone prompt say think tool code result bg bgdone end ask gone usage cost context limits'.split(' '))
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
// A successful shell result only vouches for the final command and its && prerequisites.
function celebrate(world,command,now) {
  const tail=command.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g,'_').split(/\|\||[;|]/).at(-1)
  for (const part of tail.split('&&')) {
    const cmd=stripSetup(part)
    if (/^git (?:-C \S+ )?(?:commit|merge)(?: |$)/i.test(cmd) &&
        !/ --(?:dry-run|abort|quit|help)(?: |$)/.test(cmd) && now-world.launch>=5000) world.launch=now
    if (/^(?:npm (?:run )?test|cargo test|node (?:-\S+ )*--test|(?:(?:npx|python3? -m|pnpm exec) )?(?:vitest|jest|playwright test|pytest|tsc))(?: |$)/i.test(cmd) &&
        now-world.passed>=5000) world.passed=now
  }
}
export const elapsed = ms => {
  const sec = Math.max(0,Math.floor(ms / 1000))
  return sec < 60 ? sec+'s' : Math.floor(sec / 60)+'m '+String(sec % 60).padStart(2,'0')+'s'
}

export class Station {
  sessions = new Map()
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
  orderedCrew(owners=this.failedOwners) {
    const rank = a => a.ask ? 0 : owners.has(a.id) ? 1 : a.finished ? 4 : a.waiting ? 2 : 3
    return [...this.crew.values()].sort((a,b)=>rank(a)-rank(b))
  }
  activity() {
    const agents = [...this.crew.values()].sort((a,b)=>(b.action?.t ?? 0)-(a.action?.t ?? 0) || (b.action?.order || 0)-(a.action?.order || 0))
    const ask = agents.find(a=>a.ask)
    if (ask) return ask
    return this.failures[0] || agents.find(a=>a.ag==null && a.session.advice?.level===2) || agents.find(needsUser) || agents[0]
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
      if (Math.abs(x-a.x)<=(main?12:9) && y>=a.y-(main?32:25) && y<=a.y+2) top=a
    }
    return top || this.machines.find(p=>Math.abs(x-p.motor.x)<16 && Math.abs(y-p.motor.y+4)<16)
  }
  editor(follow) {
    if (follow) return this.crew.get(follow)
    let latest
    for (const {editor} of this.sessions.values()) {
      if (editor && (!latest || editor.edit.t > latest.edit.t ||
          (editor.edit.t === latest.edit.t && editor.editOrder > latest.editOrder))) latest = editor
    }
    return latest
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
    const taken = [...this.crew.values()].filter(b => b !== a).map(b => b.target)
    if (id === 'core') for (const session of this.sessions.values()) {
      if (a.ag != null || a.session !== session) taken.push(session.pad)
    }
    const target = vacancy(room, taken, preferred)
    Object.assign(a, { room, task, cmd:e.cmd, since: e.t, target, job:e.k==='tool'?e.id:null, waiting: e.k === 'end', ask: e.k === 'ask' })
    a.finished = a.waiting && !!e.finished
    if (e.r || a.x == null) {
      Object.assign(a, target, { path: [] })
    } else {
      a.path = route(a, target)
      // Include the shuttle animation in the travel budget.
      const transfer = e.k === 'agentdone' ? .55 : (a.flight || 0)
      a.speed = Math.max(102, a.path.length * 4 / (2.8-transfer))
    }
  }
  member(s, ag, e) {
    const id = key(s,ag ?? null)
    if (this.crew.has(id)) return this.crew.get(id)
    const session = this.sessions.get(s)
    const a = { id, session, ag, calls: [], dir: 'down', step: 0 }
    if (ag == null) {
      this.destination(a,'core','Thinking',e,[session.pad])
    } else {
      this.destination(a,'hangar','Arriving',e)
      if (!e.r) a.flight = .55
    }
    this.crew.set(id,a)
    return a
  }
  ingest(e, now = Date.now()) {
    if (e.k === 'batch') {
      // A reconnect replaces the entire snapshot, including jobs gone while offline.
      const prior = this.failures
      for (const [id,t] of this.seen) if (now-t>recent) this.seen.delete(id)
      Object.assign(this,new Station(),{seen:this.seen,revision:this.revision+1,launch:this.launch,passed:this.passed})
      for (const event of e.events) this.ingest({...event,r:1},now)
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
    if (e.k === 'limits') { this.limits.set(e.who,e); return }
    if (e.k === 'gone') {
      this.sessions.delete(s)
      for (const [id,a] of this.crew) if (a.session.s === s) this.crew.delete(id)
      for (const [id,p] of this.processes) if (p.s === s) this.processes.delete(id)
      this.assignMachines()
      return
    }
    if (!this.sessions.has(s)) {
      const taken = [...this.sessions.values()].map(v => v.pad)
      const pad = vacancy(rooms.core, taken.concat([...this.crew.values()].map(a=>a.target)))
      this.sessions.set(s,{ s, pad, project: s, tool: 'claude', successes: new Map(), activity:new ChatActivity() })
      this.member(s,null,e)
    }
    const session = this.sessions.get(s)
    if (e.k === 'session') Object.assign(session,e)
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
        if (!e.r && p && (e.k==='result' || e.status==='completed')) celebrate(this,command,now)
        successes.set(command,Math.max(t,successes.get(command) ?? -Infinity))
        for (const f of this.failures) if (f.s===s && f.command===command && t>=f.end) this.clear(f)
      }
      if (p) {
        this.processes.delete(procId)
        if (!e.pending) {
          p.end = t
          p.error = error
          p.smoke = error && !e.r ? now+2100 : 0
          p.unseen = error && (e.k==='bgdone' || t-p.t>=10_000 || isCheck(command)) &&
            (!e.r || now-t<=recent) && !this.seen.has(p.id) && !(successes.get(command)>t)
          this.record(p.agent,t,(p.unseen?'Failed ':error?'Exited ':'Completed ')+p.label)
          if (!p.unseen && !p.smoke) p.motor = null
          this.finished.unshift(p)
          this.trimFinished()
        }
        this.assignMachines()
      }
      const a=this.crew.get(key(s,ag??null))
      if (e.k==='result' && a && a.job!=null && a.job===e.id) {
        this.destination(a,'core','Thinking',e,ag==null ? [session.pad] : undefined)
      }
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
        this.record(p.agent,t,'Running '+p.label)
        return
      }
    }
    if (e.k === 'agentdone') {
      const a = this.crew.get(key(s,ag))
      if (!a) return
      if (e.r) this.crew.delete(a.id)
      else {
        this.destination(a,'hangar','Departing',e)
        a.leaving = true
        a.flight = 0
      }
      return
    }
    const a = this.member(s,ag,e)
    if (a.leaving) return
    switch (e.k) {
      case 'agent': if (e.label) a.label = e.label; break
      case 'prompt': case 'think':
        this.destination(a,'core','Thinking',e,ag == null ? [session.pad] : undefined)
        break
      case 'ask':
        this.destination(a,'lounge','Needs you · '+e.text,e,[{x:rooms.lounge.x+96,y:rooms.lounge.y+24,dir:'down'}])
        break
      case 'end': this.destination(a,'lounge',e.finished?'Finished':'Waiting for you',e); break
      case 'say':
        a.message = e.text
        a.speechUntil = e.r ? 0 : now+6000
        break
      case 'code':
        if (!a.edit || t >= a.edit.t) {
          a.edit = e
          a.editOrder = this.revision
          // Keep the author's edit visible even after their shuttle departs.
          if (!session.editor || t >= session.editor.edit.t) session.editor = a
        }
        break
      case 'tool': {
        const [room,verb,color] = Object.hasOwn(jobs,e.cat) ? jobs[e.cat] : jobs.other
        const detail = e.cat==='shell' ? shellLabel(e) : e.file || e.label || e.cmd || e.name || ''
        a.calls = a.calls.filter(time => t-time < 60000)
        a.calls.push(t)
        this.destination(a,room,verb+' '+detail,e,motor && [rooms.engine.spots[machines.indexOf(motor)]])
        if (!e.r) this.pulses.push({link:links.find(l => [l.a,l.b].includes(room) && [l.a,l.b].includes('core')),color,start:now})
        break
      }
    }
    if (e.k!=='agent') this.record(a,t,e.k==='say' ? e.text : a.task)
  }
  trimFinished() {
    this.finished.sort((a,b)=>b.end-a.end)
    let slots = Math.max(0,20-this.failures.length)
    this.finished = this.finished.filter((p,i)=>p.unseen || (i<5 && slots-- > 0)).slice(0,20)
  }
  tick(dt,now) {
    this.pulses = this.pulses.filter(p => now-p.start < 880)
    for (const p of this.finished) if (!p.unseen && p.motor && now>=p.smoke) {
      p.motor = null
      this.revision++
    }
    for (const a of this.crew.values()) {
      if (a.flight > 0) {
        a.flight = Math.max(0,a.flight-dt)
        if (a.leaving && !a.flight) { this.crew.delete(a.id); this.revision++ }
        continue
      }
      let budget = a.speed * dt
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
        if (a.leaving) a.flight = .55
      }
    }
  }
}
