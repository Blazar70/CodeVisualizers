import { rooms, links, route, vacancy, machines } from './station-map.js'

const jobs = {
  read: ['archive','Reading','#67c7ff'], search: ['archive','Searching','#bb96ff'],
  edit: ['forge','Editing','#ff924e'], shell: ['engine','Running','#ffe476'],
  agent: ['hangar','Delegating','#dd99ff'], web: ['comms','Browsing','#48ffdb'],
  other: ['comms','Calling','#98f4ff']
}
const key = (...parts) => JSON.stringify(parts)
const failed = status => /error|fail|cancel|abort|kill|reject|timeout/i.test(status)
const kinds = new Set('session agent agentdone prompt say think tool code result bg bgdone end ask gone usage cost limits'.split(' '))
function shellLabel(e) {
  if (e.label && e.label !== e.cmd) return e.label
  const command = e.cmd || e.name || 'Background job'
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
  revision = 0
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
      const rev = this.revision
      Object.assign(this,new Station())
      this.revision = rev + 1
      for (const event of e.events) this.ingest({...event,r:1},now)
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
      return
    }
    if (!this.sessions.has(s)) {
      const taken = [...this.sessions.values()].map(v => v.pad)
      const pad = vacancy(rooms.core, taken.concat([...this.crew.values()].map(a=>a.target)))
      this.sessions.set(s,{ s, pad, project: s, tool: 'claude' })
      this.member(s,null,e)
    }
    const session = this.sessions.get(s)
    if (e.k === 'session') { Object.assign(session,e); return }
    if (e.k === 'usage') { session.out = e.out; return }
    if (e.k === 'cost') { session.usd = e.usd; return }
    const procId = e.k.startsWith('bg') ? key(s,'bg',e.id) : key(s,'shell',ag??null,e.id)
    if (e.k === 'bgdone' || e.k === 'result') {
      const p = this.processes.get(procId)
      if (p) {
        this.processes.delete(procId)
        this.finished.unshift({...p, end:t, error:!!e.err || failed(e.status), smoke:e.r ? 0 : now+2100})
        this.finished.length = Math.min(5,this.finished.length)
      }
      const a=this.crew.get(key(s,ag??null))
      if (e.k==='result' && a && a.job!=null && a.job===e.id) {
        this.destination(a,'core','Thinking',e,ag==null ? [session.pad] : undefined)
      }
      return
    }
    let motor
    if (e.k === 'bg' || (e.k === 'tool' && e.cat === 'shell')) {
      const used = new Set([...this.processes.values()].map(p => p.motor))
      motor = this.processes.get(procId)?.motor ?? machines.find(m => !used.has(m))
      this.processes.set(procId, { s, t, motor, label:shellLabel(e), cmd:e.cmd })
      if (e.k === 'bg') return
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
      case 'say': a.message = e.text; break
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
  }
  tick(dt,now) {
    this.pulses = this.pulses.filter(p => now-p.start < 880)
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
