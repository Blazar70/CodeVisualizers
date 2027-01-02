import { Station, projectKey, chatAdvice, resetTime, alertsFor } from './station-state.js'

const roles=/^(?:agent|helper|worker|review|reviewer|explorer|planner|coder|tester|indexer|test runner|research|researcher|compiler|scout|formatter|lint|docs)$/i
const models=/^(?:(?:claude[- ])?(?:fable|opus|sonnet|haiku)|gpt|o[134]|codex)(?:[-. ](?:\d+|codex|mini|nano|pro|sonnet|opus|haiku|astra|sol|luna|terra|high|medium|low|xhigh|fast|latest))*(?:\[1m\])?$/i
const number=n=>Number.isFinite(n)?n:undefined
const part=p=>p && {used:number(p.used),resets:resetTime(p.resets)}
const model=m=>typeof m==='string' && models.test(m) ? m : undefined
const role=s=>typeof s==='string' && roles.test(s) ? s : undefined

// One display boundary for the map, panels, notifications and replay. Keep the
// simulation intact: command classification, failures and timings stay real.
export function privateNames() {
  const aliases=new Map(), originals=new Map(), edits=new WeakMap(), jobs=new WeakMap()
  function alias(value,prefix='Item ') {
    if (value==null) return value
    const key=JSON.stringify([prefix,value])
    if (!aliases.has(key)) {
      let label
      do {
        const n=crypto.getRandomValues(new Uint32Array(1))[0]
        label=prefix+n.toString(36).padStart(7,'0').slice(0,5)
      } while (originals.has(label))
      aliases.set(key,label)
      originals.set(label,value)
    }
    return aliases.get(key)
  }
  const original=id=>id==null?id:originals.get(id)
  const agentId=(id,hide=true)=>id && JSON.stringify(JSON.parse(id).map(v=>hide?alias(v):original(v)))
  const project=value=>alias(value,'Nova ')
  const helper=value=>role(value) || alias(value,'Helper ')
  const command=value=>value && alias(value,'Run job ')
  function task(text='',other='Message ') {
    if (['Thinking','Arriving','Departing','Finished','Waiting for you'].includes(text)) return text
    const verb=/^(Needs you ·|Reading|Searching|Editing|Running|Delegating|Browsing|Calling|Failed|Exited|Completed) (.*)$/s.exec(text)
    if (!verb) return alias(text,other)
    const [,action,detail]=verb
    const prefix=['Reading','Editing'].includes(action)?'module-':action==='Needs you ·'?'Review request ':'Job '
    return action+' '+alias(detail,prefix)
  }
  function edit(e) {
    if (!edits.has(e)) edits.set(e,{
      file:alias(e.file,'module-'),open:e.open===true,t:number(e.t),
      added:number(e.added),removed:number(e.removed),
      lines:(e.lines || []).map(l=>({c:['+','-'].includes(l.c)?l.c:' ',x:alias(l.x,'// Sample ')}))
    })
    return edits.get(e)
  }
  function view(source) {
    const copy=new Station(source.replay), sessions=new Map(), agents=new Map()
    copy.revision=source.revision
    copy.launch=source.launch
    copy.passed=source.passed
    copy.launchTone=source.launchTone==='codex'?'codex':'claude'
    function session(s) {
      if (!sessions.has(s)) {
        const tool=s.tool==='codex'?'codex':'claude', c=s.context
        const advice=c && chatAdvice({used:number(c.used),limit:number(c.limit),
          compacted:number(c.compacted),learned:c.learned===true},s.activity,tool)
        sessions.set(s,{s:alias(s.s),projectId:alias(projectKey(s)),project:project(s.project),
          chat:['chat','project'].includes(s.chat)?s.chat:undefined,tool,model:model(s.model),number:number(s.number),trim:s.trim,
          title:s.title && alias(s.title,'Review build '),out:number(s.out),usd:number(s.usd),partial:!!s.partial,
          pad:{x:number(s.pad.x),y:number(s.pad.y)},clashUntil:number(s.clashUntil),advice,edits:new Map()})
      }
      return sessions.get(s)
    }
    function agent(a) {
      if (!agents.has(a)) agents.set(a,{
        id:agentId(a.id),session:session(a.session),ag:alias(a.ag),label:helper(a.label || a.ag),
        model:model(a.model),task:task(a.task),cmd:command(a.cmd),message:alias(a.message,'Message '),
        action:a.action && {t:number(a.action.t),order:a.action.order,text:task(a.action.text)},
        steps:a.steps.map(step=>({text:task(step.text,'Job '),result:step.result,t:number(step.t)})),
        room:a.room,calls:a.calls.filter(Number.isFinite),since:number(a.since),waiting:a.waiting,finished:a.finished,ask:a.ask,
        cat:['search','agent'].includes(a.cat)?a.cat:null,leaving:a.leaving,speechUntil:a.speechUntil,
        departedAt:number(a.departedAt),
        // Animation continues between revisions, including during paused replay.
        get x(){return a.x},get y(){return a.y},get dir(){return a.dir},
        get path(){return a.path},get step(){return a.step},get flight(){return a.flight},
        get beamOut(){return a.beamOut},get cheer(){return a.cheer}
      })
      return agents.get(a)
    }
    function entry(row) {
      return {agent:agent(row.agent),edit:edit(row.edit),order:row.order,clash:row.clash && agent(row.clash)}
    }
    function process(p) {
      const safe={id:alias(p.id),s:alias(p.s),agent:agent(p.agent),cmd:command(p.cmd),
        label:alias(p.label,'Job '),t:number(p.t),end:number(p.end),error:p.error,unseen:p.unseen,smoke:p.smoke,motor:p.motor}
      jobs.set(safe,p)
      return safe
    }
    for (const s of source.sessions.values()) {
      const safe=session(s)
      copy.sessions.set(safe.s,safe)
      for (const [owner,rows] of s.edits) safe.edits.set(agentId(owner),rows.map(entry))
    }
    for (const a of source.crew.values()) copy.crew.set(agentId(a.id),agent(a))
    copy.departures=source.departures.map(agent)
    for (const [id,p] of source.processes) copy.processes.set(alias(id),process(p))
    copy.finished=source.finished.map(process)
    copy.slow=(p,now)=>source.slow(jobs.get(p),now)
    copy.clear=p=>source.clear(jobs.get(p))
    copy.alerts=(e,outcome,options,at)=>{
      const notices=alertsFor(e,outcome,{...options,project:original(options.project)},at)
      return notices.filter(n=>n.agent || ['claude','codex'].includes(n.who)).map(n=>{
        if (!n.agent) return {id:n.id,who:n.who,period:n.period,resets:n.resets}
        const a=agent(n.agent),p=outcome.process
        return {agent:a,body:p ? alias(p.label,'Job ')+(p.unseen?' failed':' finished') : a.task}
      })
    }
    for (const [id,g] of source.git) copy.git.set(alias(id),{
      branch:alias(g.branch,'branch-'),files:number(g.files),ahead:number(g.ahead) ?? null
    })
    for (const who of ['claude','codex']) {
      const l=source.limits.get(who)
      if (l) copy.limits.set(who,{five:part(l.five),week:part(l.week)})
      for (const period of ['five','week']) {
        const id=who+'-'+period,h=source.limitHistory[id]
        if (h) copy.limitHistory[id]={samples:h.samples.map(p=>({t:number(p.t),...part(p)}))}
      }
    }
    copy.log=source.log.map(row=>({title:row.title,at:row.at,id:agentId(row.id),
      name:['Claude','Codex'].includes(row.name)?row.name:helper(row.name),
      project:alias(row.project),label:project(row.label),processId:alias(row.processId)}))
    copy.pulses=source.pulses.map(({agent:a,link,color,start})=>({agent:agent(a),link,color,start}))
    return copy
  }
  return {view,alias,original,agentId}
}
