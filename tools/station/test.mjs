// Offline contract and movement checks. Run with node tools/station/test.mjs.
import assert from 'node:assert/strict'
import { inspect } from 'node:util'
import {rooms,fixtures,route,walkable,vacancy,machines} from '../../public/station-map.js'
import {Station,Replay,needsUser,shouldAlert,chatAdvice,forecast,resetTime,iconState,
  quietAt,alertsFor,awaySummary,walkCrew,modelRank,agentRank,actionFor,
  chatLabel,gitLine,nextStop,beamSeconds,projectKey} from '../../public/station-state.js'
import {trims,actions,FPS} from '../../public/station-sprites.js'
import {privateNames} from '../../public/station-private.js'
import {ChatActivity} from '../../public/chat-size.js'
import {demo} from '../../public/station-demo.js'
import {fuel,frameMeter} from '../../public/station-light.js'

let samples=0
{
  const s='secret-session', ag='secret-helper', project='secret-project', projectId='secret-project-id'
  const session={k:'session',s,project,projectId,title:'secret-title',t:0,tool:'codex'}
  const helper={k:'agent',s,ag,label:'secret-label',t:1}
  const tool=(owner,cat)=>({k:'tool',s,ag:owner,cat,id:cat,t:2})
  const w=new Station()
  w.ingest(session,0)
  w.ingest(helper,1)
  const [main,peer]=w.crew.values()
  assert.equal(main.flight,beamSeconds)
  assert.equal(peer.flight,beamSeconds)
  assert.deepEqual([main.x,main.y],[main.session.pad.x,main.session.pad.y])
  assert.ok(rooms.hangar.spots.some(p=>p.x===peer.x && p.y===peer.y))
  const positions=[main.x,main.y,peer.x,peer.y]
  w.ingest(tool(null,'read'),2)
  w.ingest(tool(ag,'web'),2)
  w.tick(beamSeconds-1/60,880)
  assert.deepEqual([main.x,main.y,peer.x,peer.y],positions)
  for (let i=Math.round(beamSeconds*60)-1;i<168;i++) w.tick(1/60,i*1000/60)
  assert.ok([main,peer].every(a=>!a.flight && !a.path.length))

  const back=new Station()
  back.ingest({k:'batch',events:[session,helper]},1)
  assert.ok([...back.crew.values()].every(a=>!a.flight))
  back.ingest({...helper,ag:'replayed',r:1},2)
  assert.ok([...back.crew.values()].every(a=>!a.flight))
  const pad=back.sessions.get(s).pad
  back.ingest({k:'bg',s,id:'running',t:3},3)
  back.ingest({k:'gone',s,t:4},4)
  assert.deepEqual([back.sessions.size,back.crew.size,back.processes.size,back.numbers.size],[0,0,0,0])
  assert.equal(back.hit(pad.x,pad.y),undefined)
  assert.equal(back.view(projectId).departures.length,3)
  assert.equal(back.view('other').departures.length,0)
  assert.ok(back.departures.every(a=>a.flight===beamSeconds && a.beamOut))
  const names=privateNames(), safe=names.view(back)
  assert.equal(safe.view(projectKey(safe.departures[0].session)).departures.length,3)
  assert.doesNotMatch(inspect(safe.departures,{depth:null,getters:true}),/secret-/)
  back.ingest({...session,s:'next',projectId:'other'},5)
  const next=back.sessions.get('next')
  assert.equal(next.number,1)
  assert.ok(Math.hypot(next.pad.x-pad.x,next.pad.y-pad.y)>=16)
  back.ingest({...helper,s:'next'},5)
  const nextPeer=[...back.crew.values()].at(-1)
  assert.ok(back.departures.every(a=>Math.hypot(a.x-nextPeer.x,a.y-nextPeer.y)>=16))
  back.tick(beamSeconds/2,454)
  assert.equal(safe.departures[0].flight,beamSeconds/2)
  const revision=back.revision
  back.tick(beamSeconds/2,904)
  assert.equal(back.departures.length,0)
  assert.ok(back.revision>revision)

  for (const fraction of [0,.1,.5,.85,1]) {
    const partial=new Station()
    partial.ingest(session,0)
    partial.tick(beamSeconds*fraction,beamSeconds*fraction*1000)
    partial.ingest({k:'gone',s},beamSeconds*fraction*1000)
    if (fraction<=.25) assert.equal(partial.departures.length,0)
    else {
      assert.ok(Math.abs(partial.departures[0].flight/beamSeconds-fraction)<1e-12)
      partial.ingest({k:'batch',events:[]})
      assert.equal(partial.departures.length,0)
    }
  }

  w.ingest({k:'agentdone',s,ag,t:2800},2800)
  for (let i=1;!peer.beamOut && i<=168;i++) w.tick(1/60,2800+i*1000/60)
  assert.ok(peer.beamOut && peer.flight>0 && !peer.path.length)
  assert.ok(rooms.hangar.spots.some(p=>p.x===peer.x && p.y===peer.y))
  const remaining=peer.flight
  w.ingest({k:'gone',s},4600)
  assert.equal(w.departures.find(a=>a.ag===ag).flight,remaining)

  const events=[{...session,at:0},{...helper,at:100},{k:'gone',s,at:800}]
  const replay=new Replay({start:0,end:2000,events})
  assert.ok([...replay.station.crew.values()].every(a=>!a.flight))
  replay.speed=1
  replay.advance(900,900)
  assert.deepEqual(replay.station.departures.map(a=>Math.round(a.flight*1000)),[800,600])
  replay.advance(900,1800)
  assert.equal(replay.station.departures.length,0)
  replay.seek(800)
  assert.equal(replay.station.departures.length,0)
}
{
  const w=new Station(), session=s=>({k:'session',s,t:1,model:'Sonnet'})
  for (let s=1;s<=9;s++) w.ingest(session(s))
  assert.deepEqual([...w.sessions.values()].map(s=>s.number),[1,2,3,4,5,6,7,8,9])
  assert.deepEqual([...w.sessions.values()].map(s=>s.trim),[...trims,trims[0]])
  w.ingest({k:'agent',s:3,ag:'peer',t:2,r:1})
  const helper=[...w.crew.values()].at(-1)
  assert.equal(helper.session,w.sessions.get(3))
  assert.equal(agentRank(helper),2)
  w.ingest({k:'agent',s:3,ag:'peer',model:'haiku',t:3})
  assert.equal(agentRank(helper),1)
  w.ingest({k:'gone',s:2,t:4})
  w.ingest(session(10))
  assert.equal(w.sessions.get(10).number,2)
  const batch=[11,3,1,9].map(session)
  w.ingest({k:'batch',events:batch})
  const identities=world=>[...world.sessions.values()].map(s=>[s.number,s.trim])
  assert.deepEqual(identities(w),[[2,trims[1]],[3,trims[2]],[1,trims[0]],[9,trims[0]]])
  w.ingest(session(12))
  assert.equal(w.sessions.get(12).number,4)
  const events=batch.map((e,i)=>({...e,at:i+1}))
  const replay=new Replay({events,start:0,end:4},w.sessions)
  for (const time of [4,1,4]) {
    replay.seek(time)
    assert.deepEqual(identities(replay.station),identities(w).slice(0,time))
  }
  w.ingest({k:'batch',events:[]})
  w.ingest(session(13))
  assert.equal(w.sessions.get(13).number,1)
}
{
  for (const [rank,models] of [
    [3,['FABLE','claude-Opus-5-5','gpt-6.3-astra','GPT Astra','o3-pro']],
    [2,['Sonnet','GPT-6.2-SOL','gpt sol']],
    [1,['HAIKU','gpt-6-luna','gpt-mini','nano']],
    [0,[undefined,null,'','GPT','professional','proton','minify','opus2','gpt-solar','gpt-astral']]
  ]) for (const model of models) assert.equal(modelRank(model),rank,model)
  const w=new Station()
  w.ingest({k:'agent',ag:'peer',s:'work',t:0,r:1})
  const [main,peer]=w.crew.values()
  assert.equal(actionFor(main),'think')
  assert.equal(actionFor(peer),'think')
  for (const [a,width,height] of [[main,12,34],[peer,9,26]]) {
    assert.equal(w.hit(a.x+width,a.y-height),a)
    assert.notEqual(w.hit(a.x+width+1,a.y-height),a)
    assert.notEqual(w.hit(a.x,a.y-height-1),a)
  }
  for (const [cat,action] of Object.entries({read:'read',search:'search',edit:'forge',shell:'repair',web:'call',other:'call',agent:'signal'})) {
    w.ingest({k:'tool',cat,s:'work',id:cat,t:1,r:1})
    assert.equal(actionFor(main),action)
  }
  for (const [event,action] of [[{k:'ask'},'ask'],[{k:'end'},'wait'],[{k:'end',finished:true},'rest']]) {
    w.ingest({...event,s:'work',t:2})
    assert.equal(actionFor(main),'run')
    w.tick(3,3002)
    assert.equal(actionFor(main),action)
  }
}
{
  const run=(cmd,result={},replay=false)=>{
    const w=new Station(replay), fields={s:'work',ag:'runner',id:1}
    w.ingest({...fields,k:'tool',cat:'shell',cmd,t:0,r:1},0)
    w.ingest({...fields,k:'result',t:1,...result},1)
    const [main,helper]=w.crew.values()
    assert.equal(actionFor(main),'think')
    if (helper.path.length) assert.equal(actionFor(helper),'run')
    w.tick(3,3001)
    return {w,helper}
  }
  for (const cmd of ['npm test','node tools/station/test.mjs','git -C src commit -m "done"']) {
    const {w,helper}=run(cmd)
    assert.equal(actionFor(helper),'cheer')
    w.tick((2*actions.cheer.frames-1)/FPS,6251)
    assert.equal(actionFor(helper),'cheer')
    w.tick(1/FPS,6335)
    assert.equal(actionFor(helper),'think')
  }
  for (const args of [['npm test',{err:true}],['npm test',{pending:true}],['npm test',{r:1}],
    ['git commit',{},true],['git commit --dry-run'],['git merge main'],['tsc --noEmit'],['npm test || true'],['echo "npm test"']])
    assert.notEqual(actionFor(run(...args).helper),'cheer')
  const w=new Station()
  for (const s of ['a','b']) {
    w.ingest({k:'bg',s,id:1,t:0,cmd:'npm test'},0)
    w.ingest({k:'bgdone',s,id:1,status:'completed',t:1},1)
  }
  assert.deepEqual([...w.crew.values()].map(actionFor),['cheer','cheer'],'pulse cooldown is not shared by the crew')
}
for (const [i,motor] of machines.entries())
  assert.deepEqual(rooms.engine.spots[i],{x:motor.x-16,y:motor.y+4,dir:'right'})
for (const spot of rooms.forge.spots)
  assert.ok(fixtures.some(f=>f.type==='anvil' && f.y+16===spot.y && Math.abs(f.x-spot.x)<=20))
{
  const w=new Station(), a={k:'session',s:'a',project:'app',projectId:'one',chat:'chat',t:1}
  const b={...a,s:'b',chat:'project'}, c={...a,s:'c',projectId:'two',chat:undefined}
  const git={k:'git',project:'one',branch:'main',files:3,ahead:2,t:5}
  w.ingest({k:'batch',events:[git,a,b,c,{k:'agent',s:'a',ag:'helper',t:2}]})
  assert.equal(w.sessions.size,3)
  const helper=w.orderedCrew()[1]
  assert.equal(chatLabel(helper.session,w),'Open chat in VS Code')
  assert.equal(chatLabel(b,w),'Open project in VS Code')
  assert.equal(chatLabel(c,w),'')
  assert.equal(gitLine(w.view('one').git.get('one')),'main · 3 unsaved · 2 to push')
  assert.equal(gitLine(git,true),'main · 3 changed or new files not committed · 2 commits to push')
  assert.equal(gitLine({...git,files:0,ahead:0}),'main · all saved')
  assert.equal(gitLine({...git,files:0}),'main · 2 to push')
  assert.equal(gitLine({...git,ahead:0}),'main · 3 unsaved')
  assert.equal(gitLine({...git,ahead:null}),'main · 3 unsaved · not on a remote')
  assert.equal(w.view('two').git.size,0)
  w.ingest({k:'batch',events:[a,b,c,{...git,t:4,files:99}]})
  assert.equal(w.git.get('one').files,3)
  w.ingest({k:'gone',s:'a'})
  assert.equal(chatLabel(helper.session,w),'')
  assert.equal(w.git.size,1)
  w.ingest({...git,branch:null})
  assert.equal(gitLine(w.git.get('one')),'')
  w.ingest(git)
  w.ingest({k:'gone',s:'b'})
  assert.equal(w.git.size,0)
  const r=new Replay({start:0,end:5,events:[{...git,at:0},{...a,at:1},{k:'gone',s:'a',at:4}]})
  r.seek(5)
  assert.equal(r.station.git.size,0)
  r.seek(1)
  assert.equal(r.station.git.get('one').files,3)
}
{
  const w=new Station()
  let stop=nextStop(w,0,0)
  assert.equal(stop.room,undefined)
  for (const [i,cat] of ['edit','read','shell','read'].entries()) {
    w.ingest({k:'tool',s:String(i),cat,id:i,t:10,r:1})
  }
  assert.equal(nextStop(w,10,11999,stop),stop)
  for (const [i,room] of [rooms.archive,rooms.forge,rooms.engine,undefined].entries()) {
    stop=nextStop(w,10,(i+1)*12000,stop)
    assert.equal(stop.room,room)
  }
  w.ingest({k:'ask',s:'0',t:11})
  const held=nextStop(w,11,48001,stop)
  assert.equal(held.room,rooms.lounge)
  assert.ok(held.urgent)
  assert.equal(nextStop(w,11,90000,held),held)
  assert.equal(nextStop(w.view('1'),11,48001,stop),stop)
  w.ingest({k:'think',s:'0',t:12})
  assert.equal(nextStop(w,12,90001,held).room,undefined)
  w.ingest({k:'end',s:'1',t:13})
  assert.ok(nextStop(w,13,90002,stop).urgent)
  w.ingest({k:'end',s:'1',t:14,finished:true})
  assert.ok(!nextStop(w,14,90003,stop).urgent)
  assert.equal(nextStop(new Station(),14,90004,held).room,undefined)
}
{
  const names=privateNames(), w=new Station(), events=[]
  let now=1000000
  const next=demo('busy','42',e=>events.push({...e,at:now}),now)
  for (let i=0;i<12;i++) { now+=3200; next() }
  const secret='UnlistedSecret', s=secret+'Session', ag=secret+'Agent', id=secret+'Call'
  const fields={s,ag,id,project:secret+'Project',projectId:secret+'Id',title:secret+'Title',
    label:secret+'Label',text:secret+'Text',cmd:secret+'Command',name:secret+'Name',model:secret+'Model',
    tool:secret+'Tool',chat:secret+'Chat',file:secret+'File',fileId:secret+'FileId',branch:secret+'Branch',
    status:secret+'Status',cat:secret+'Category',who:secret+'Provider',unknown:{more:secret},
    lines:[{c:secret+'Mark',x:secret+'Code',extra:secret}],five:{used:35,resets:secret,extra:secret}}
  const types='session agent prompt say think tool code result bg bgdone end ask usage cost context git limits agentdone gone future'
  for (const k of types.split(' ')) {
    const e={...fields,k,t:++now,at:now}
    if (k==='git') e.project=fields.projectId
    if (k==='agentdone' || k==='gone') e.s+=k
    events.push(e)
  }
  events.push({k:'limits',who:'claude',t:++now,at:now,five:fields.five})
  events.push({k:'batch',events:[...events[0].events,{...fields,k:'session',t:now}],extra:secret,at:++now})
  // Inspect map keys, sets, retained failures, hidden edits and cyclic references too.
  function inspect(value,seen=new Set()) {
    if (typeof value==='string') assert.doesNotMatch(value,/UnlistedSecret|star-chart|orbital-ui|telemetry|src\/|const phi|npm test|Approve the test run/)
    if (!value || typeof value!=='object' || seen.has(value)) return
    seen.add(value)
    for (const item of value instanceof Map || value instanceof Set ? value : Object.entries(value)) {
      if (Array.isArray(item)) { inspect(item[0],seen); inspect(item[1],seen) }
      else inspect(item,seen)
    }
  }
  for (const e of events) {
    const outcome=w.ingest(e,e.at), safe=names.view(w)
    inspect(safe)
    if (outcome) inspect(safe.alerts(e,outcome,{failure:true,long:true,low:true},e.at))
    assert.equal(safe.crew.size,w.crew.size)
    assert.equal(safe.processes.size,w.processes.size)
    assert.equal(safe.failures.length,w.failures.length)
  }
  const safe=names.view(w), a=safe.sessions.get(names.alias('a'))
  assert.equal(a.tool,'claude')
  assert.equal(a.model,'Opus')
  assert.equal(a.out,6842)
  for (const [id,agent] of w.crew) {
    const copy=safe.crew.get(names.agentId(id))
    assert.equal(actionFor(copy),actionFor(agent),'hidden names keep the real animation')
    assert.deepEqual([copy.session.number,copy.session.trim,copy.cheer],[agent.session.number,agent.session.trim,agent.cheer])
  }
  for (const [i,model] of ['Fable 5.2','claude-fable-5-2','claude-opus-5-6','gpt-6.3-astra'].entries()) {
    const known=new Station()
    known.ingest({k:'session',s:'m'+i,model,t:1})
    assert.equal([...names.view(known).sessions.values()][0].model,model)
  }
  assert.equal(safe.view(a.projectId).git.get(a.projectId).files,3)
  assert.equal(safe.orderedCrew().find(h=>h.label==='Indexer').session,a)
  assert.equal(names.original(a.projectId),'star-chart')
  const replay=new Replay({start:events[0].at,end:now,events})
  for (const at of [now,events[0].at,now-1]) {
    replay.seek(at)
    const copy=names.view(replay.station)
    inspect(copy)
    assert.equal(copy.sessions.get(a.s).project,a.project)
  }
}
{
  const m=60000, now=Date.UTC(2026,11,30,12), reset=now+120*m
  const point=(age,used,resets=reset)=>({t:now-age*m,used,resets})
  const iso=new Date(reset).toISOString()
  for (const value of [reset,reset/1000,iso]) assert.equal(resetTime(value),reset)
  const rise=[point(10,40,iso),point(0,50,reset/1000)]
  assert.deepEqual(forecast(rise,now),{state:'out',at:now+50*m})
  assert.equal(forecast([point(10,35),point(0,40)],now).state,'lasts','reset exactly at 100%')
  assert.equal(forecast(rise,now+30*m).state,'out')
  for (const list of [[],[point(0,10)],[point(9,0),point(0,10)],[point(10,10),point(0,10)],
    [point(60,0),point(9,30),point(0,20)],[point(61,1),point(0,25)],
    [point(10,0,reset+1),point(0,20)],[point(10,0),point(0,10,'bad')],
    [point(10,0,now),point(0,10,now)]]) assert.equal(forecast(list,now).state,'early')
  assert.equal(forecast(rise,now+30*m+1).state,'early')
  const week=now+3*1440*m
  assert.equal(forecast([point(1440,20,week),point(0,21,week)],now).state,'lasts')
  assert.equal(forecast([point(1441,20,week),point(0,21,week)],now).state,'early')
  assert.equal(forecast([point(120,20),point(0,21)],now,'week').state,'lasts')
  assert.equal(forecast([point(55,0),point(20,90),point(10,4),point(0,5)],now).state,'lasts')
  const w=new Station(), events=[]
  demo('busy','42',e=>{events.push({...e,at:now});w.ingest(e,now)},now)
  assert.deepEqual([...w.limits.values()].flatMap(e=>[e.five.used,e.week.used]),[38,63,21,44])
  const states=world=>Object.entries(world.limitHistory).map(([id,h])=>forecast(h.samples,now,id.split('-')[1]).state)
  assert.deepEqual(states(w),['out','lasts','early','early'])
  const r=new Replay({start:now-1,end:now,events})
  r.seek(now)
  assert.deepEqual(states(r.station),states(w))
  assert.notEqual(r.station.limitHistory,w.limitHistory)
  r.seek(now-1)
  assert.deepEqual(states(r.station),[])
}
{
  const w=new Station(), m=60000, now=Date.UTC(2026,11,30,12), resets=now+60*m
  const limit=(t,used,reset=resets)=>({k:'limits',who:'claude',t,five:{used,resets:reset}})
  const send=(world,e,options={low:true})=>alertsFor(e,world.ingest(e,e.t),options,e.t)
  assert.deepEqual(send(w,limit(now,88)),[])
  assert.deepEqual(send(w,limit(now+1,89)),[])
  const [alert]=send(w,limit(now+2,90))
  assert.equal(alert.id,'claude-five')
  const h=w.limitHistory[alert.id]
  assert.equal(h.samples.length,1)
  assert.equal(h.samples[0].used,90)
  h.warned=alert.resets
  const restored=new Station()
  restored.limitHistory=JSON.parse(JSON.stringify(w.limitHistory))
  restored.ingest({k:'batch',events:[limit(now+3,90)]},now+3)
  assert.deepEqual(send(restored,limit(now+11*m,99)),[])
  const next=resets+5*60*m
  assert.deepEqual(send(restored,limit(resets,10,next)),[])
  assert.equal(send(restored,limit(resets+10*m,20,next))[0].resets,next,'forecast alone warns')
  assert.deepEqual(send(restored,limit(resets+11*m,21,next),{}),[])
  assert.deepEqual(send(restored,{...limit(resets+12*m,95,next),r:1}),[])
  assert.deepEqual(send(restored,limit(resets+13*m,2,next)),[])
  assert.equal(restored.limitHistory[alert.id].samples.length,1)
  for (let i=0;i<=1500;i++) {
    const t=now+i*m, part={used:10,resets:now+3000*m}
    w.ingest({k:'limits',who:'codex',t,five:part,week:part,r:1},t)
  }
  assert.equal(w.limitHistory['codex-week'].samples.length,1441)
  assert.equal(w.limitHistory['codex-five'].samples.length,61)
  assert.equal(h.samples.length,1)
}
{
  const time=(h,m=0)=>+new Date(2026,11,30,h,m)
  for (const [h,m,muted] of [[21,59,false],[22,0,true],[0,0,true],[7,59,true],[8,0,false]])
    assert.equal(quietAt({quiet:true},time(h,m)),muted)
  const daytime={quiet:true,from:'10:00',to:'16:00'}
  assert.ok(quietAt(daytime,time(10)) && !quietAt(daytime,time(16)))
  const w=new Station(), now=time(12), all={failure:true,long:true,low:true}
  const send=(e,options=all)=>alertsFor(e,w.ingest(e,now),options,now)
  const ask={k:'ask',s:'a',text:'Approve?',t:now}
  assert.equal(iconState(w),'green')
  assert.equal(send({k:'end',s:'wait',t:now},{}).length,1)
  assert.equal(iconState(w),'amber')
  const run=(cmd,ms,err=false,options=all,fields={})=>{
    w.ingest({k:'tool',cat:'shell',s:'b',id:1,cmd,t:now-ms},now-ms)
    return send({k:'result',s:'b',id:1,t:now,err,...fields},options)
  }
  assert.deepEqual(run('node worker.js',9999,true),[])
  assert.equal(run('npm test',10,true)[0].body,'npm test failed')
  assert.equal(iconState(w),'red')
  assert.equal(iconState(w.view('wait')),'amber')
  assert.equal(send(ask,{})[0].body,'Needs you · Approve?')
  assert.equal(iconState(w),'amber')
  assert.equal(iconState(w.view('b')),'red')
  for (const options of [{needs:false},{replay:true},{project:'other'},daytime]) assert.deepEqual(send(ask,options),[])
  assert.deepEqual(send({...ask,r:1}),[])
  assert.deepEqual(send({k:'batch',events:[ask]}),[])
  assert.deepEqual(run('npm test',10,true,{}),[])
  assert.deepEqual(run('npm test',10,true,all,{r:1}),[])
  assert.deepEqual(run('npm test',120000,false,{}),[])
  assert.deepEqual(run('npm test',119999),[])
  assert.deepEqual(run('npm test',120000,false,all,{pending:true}),[])
  assert.deepEqual(run('npm test',120000,true,{long:true}),[])
  assert.equal(run('npm test',120000)[0].body,'npm test finished')
  for (const cmd of ['npm run dev','tsc --watch','node server.js','npm start','vite serve'])
    assert.deepEqual(run(cmd,150000),[])
  w.ingest({k:'bg',s:'b',id:2,cmd:'npm run build',t:now-150000})
  assert.equal(send({k:'bgdone',s:'b',id:2,t:now,status:'completed'})[0].body,'npm run build finished')
  const replay=new Replay({start:0,end:2,events:[{...ask,at:1},{k:'end',s:'b',t:2,at:2}]})
  replay.speed=1
  replay.advance(2,2)
  assert.equal(iconState(replay.station),'neutral')
  assert.deepEqual(replay.station.log,[])
  assert.equal(awaySummary(replay.station,0,600000),undefined)
}
{
  const w=new Station(), to=24*60000
  let t=100
  const send=(k,fields={})=>w.ingest({k,t:++t,s:'work',...fields},t)
  assert.equal(awaySummary(w,0,to),undefined)
  send('ask')
  assert.equal(awaySummary(w,0,599999),undefined)
  assert.equal(awaySummary(w,0,600000).groups[0].title,'Needs you')
  send('think')
  send('end',{ag:'helper',finished:true})
  send('end',{r:1,finished:true})
  assert.equal(awaySummary(w,0,to),undefined)
  for (const cmd of ['git commit','git merge topic','git commit --dry-run','echo "git commit"','npm test']) {
    const id=t
    send('tool',{id,cat:'shell',cmd})
    send('result',{id,err:cmd==='npm test'})
  }
  const failed=w.failures[0]
  for (let i=0;i<7;i++) send('end',{s:String(i),finished:true})
  send('end',{s:'6',finished:true})
  send('batch',{events:[{k:'end',s:'waiting',t},{k:'session',s:'work',t}]})
  const summary=awaySummary(w,0,to)
  assert.equal(summary.minutes,24)
  assert.deepEqual(summary.groups.map(g=>g.title),['Needs you','Failed','Committed','Finished'])
  const [needs,failure,commits,ends]=summary.groups
  assert.equal(needs.rows.length,1)
  assert.equal(failure.rows[0].processId,failed.id)
  assert.equal(commits.rows[0].count,2)
  assert.equal(ends.rows.length,4)
  assert.equal(ends.rows[0].count,2)
  assert.equal(ends.more,3)
  assert.ok(!w.crew.has(ends.rows[0].id))
  assert.equal(ends.rows[0].name,'Claude')
  assert.deepEqual(awaySummary(w.view('work'),0,to).groups.map(g=>g.title),['Failed','Committed'])
  assert.equal(awaySummary(w.view('work'),1000,to),undefined)
  for (let i=0;i<205;i++) send('end',{finished:true})
  assert.equal(w.log.length,200)
  assert.equal(w.log.at(-1).at,t-199)
}
{
  const w=new Station()
  assert.equal(walkCrew(w,null,1),undefined)
  for (const s of ['one','two','three']) w.ingest({k:'session',s,t:0})
  w.ingest({k:'ask',s:'two',t:1})
  const [first,second,last]=w.orderedCrew()
  const start=walkCrew(w,null,1)
  assert.equal(start.id,first.id)
  assert.equal(walkCrew(w,null,-1).id,last.id)
  assert.equal(walkCrew(w,start,1).id,second.id)
  assert.equal(walkCrew(w,walkCrew(w,start,-1),1).id,first.id)
  assert.equal(walkCrew(w.view('three'),null,1).id,last.id)
  w.ingest({k:'gone',s:'two',t:2})
  assert.equal(walkCrew(w,start,0).id,second.id)
}
{
  const events=[{k:'session',s:'one',project:'start',at:10,t:0},
    {k:'usage',s:'one',out:3,at:20,t:1},
    ...[1000,8000,16000].flatMap(at=>[
      {k:'tool',cat:'shell',cmd:'git commit',s:'one',id:at,t:at,at},
      {k:'result',s:'one',id:at,t:at,at}
    ])]
  const r=new Replay({start:10,end:17000,events})
  assert.equal(r.station.sessions.get('one').out,undefined)
  r.seek(20)
  assert.equal(r.station.sessions.get('one').out,3)
  r.speed=16
  r.advance(100,100)
  assert.equal(r.station.launch,1000)
  r.advance(500,600)
  assert.equal(r.station.launch,1000)
  r.advance(600,5600)
  assert.equal(r.station.launch,16000)
  assert.equal(r.speed,0)
  r.seek(8000)
  assert.equal(r.station.launch,-Infinity)
  assert.equal(r.station.finished.length,2)
}
{
  const w=new Station()
  const edit=(s,ag,fileId,t)=>w.ingest({k:'code',s,ag,fileId,t,file:'same.js',r:1},t)
  edit('one',null,'a',0)
  edit('two',null,'b',1)
  edit('one',null,'a',2)
  assert.equal(w.clashUntil,-Infinity)
  edit('one','helper','a',600002)
  assert.equal(w.edits()[2].clash.ag,'helper')
  assert.equal(w.edits()[3].clash.ag,null)
  assert.equal(w.clashUntil,1200002)
  edit('two',null,'a',1200003)
  assert.ok(!w.edits().at(-1).clash)
  w.tick(0,1800004)
  assert.equal(w.writers.size,0)
}
{
  const w=new Station()
  const run=(cmd,ms)=>{
    w.ingest({k:'bg',s:'work',id:1,cmd,t:0,r:1})
    w.ingest({k:'bgdone',s:'work',id:1,t:ms,status:'completed',r:1})
  }
  const p={command:'npm test',t:0}
  assert.ok(!w.slow(p,999999))
  for (const ms of [10000,50000]) run('cd src && npm   test',ms)
  assert.ok(!w.slow(p,999999))
  run('npm test',60000)
  assert.ok(!w.slow(p,150000) && w.slow(p,150001))
  run('npm test',200000)
  assert.ok(!w.slow(p,165000) && w.slow(p,165001))
  for (let i=0;i<20;i++) run('npm test',1000)
  assert.equal(w.durations.get(p.command).length,20)
  assert.ok(!w.slow(p,120000) && w.slow(p,120001))
  for (const command of ['npm run dev','vite serve','tsc --watch','npm start','node server.js']) {
    for (let i=0;i<3;i++) run(command,1000)
    assert.ok(!w.slow({command,t:0},999999))
  }
}
{
  const w=new Station()
  for (let t=21;t>=0;t--) w.ingest({k:'code',s:'one',file:'a',t,r:1})
  const [a]=w.crew.values()
  w.ingest({k:'code',s:'two',file:'b',t:15,r:1})
  assert.equal(w.edits(a.id).length,20)
  assert.equal(w.edits()[0].edit.t,2)
  assert.deepEqual(w.edits().slice(13,16).map(x=>x.edit.file),['a','b','a'])
}
{
  const w=new Station()
  w.ingest({k:'batch',events:[
    ...['A','B','B'].map((project,s)=>({k:'session',s,project,t:0})),
    {k:'ask',s:2,ag:'help',t:1},{k:'bg',s:0,id:1,t:2}
  ]})
  assert.deepEqual(w.orderedCrew().map(a=>a.ag || a.session.s),[2,'help',1,0])
  assert.equal(w.view('B').crew.size,3)
  assert.equal(w.view('B').machines.length,0)
  assert.equal(w.view('A').sessions.size,1)
  assert.equal(w.activity().ag,'help')
  w.ingest({k:'ask',s:0,t:3})
  assert.equal(w.activity('A').ag,'help')
}
{
  // Only edits that went through can clash, whichever order code and result arrive in.
  const code=(s,id)=>({k:'code',s,id,fileId:'f',file:'f.js',added:1,removed:0,lines:[],t:1})
  const result=(s,id,err)=>({k:'result',s,id,err,t:1})
  for (const [events,clashes] of [
    [[code('a',1),result('a',1),code('b',1),result('b',1)],true],
    [[result('a',1),code('a',1),result('b',1),code('b',1)],true],
    [[code('a',1),result('a',1),code('b',1)],false],
    [[code('a',1),result('a',1),code('b',1),result('b',1,true)],false],
    [[code('a',1),result('a',1),result('b',1,true),code('b',1)],false]
  ]) {
    const w=new Station()
    for (const e of events) w.ingest(e,2)
    assert.equal(w.clashUntil>2,clashes)
  }
}
{
  // Seeking forward continues; going back rebuilds. Both match a fresh replay.
  const events=Array.from({length:40},(_,i)=>({k:'tool',s:'s'+i%3,cat:'read',id:i,file:i+'.js',at:i,t:i}))
  const history={start:0,end:39,events}, moved=new Replay(history)
  const tasks=r=>[...r.station.crew.values()].map(a=>a.task)
  for (const time of [10,30,30,5,39]) {
    const before=moved.station, back=time<moved.time
    moved.seek(time)
    assert.equal(moved.station!==before,back)
    const fresh=new Replay(history)
    fresh.seek(time)
    assert.deepEqual(tasks(moved),tasks(fresh))
  }
}
{
  const w=new Station()
  for (const [s,projectId] of [['a','one'],['b','two'],['c','one'],['d','three']]) {
    w.ingest({k:'session',s,projectId,project:'app',t:0})
  }
  assert.deepEqual([...w.projects()],[['one','app'],['two','app 2'],['three','app 3']])
  assert.deepEqual(w.orderedCrew().map(a=>a.session.s),['a','c','b','d'])
  assert.deepEqual([...w.view('two').sessions.keys()],['b'])
  w.ingest({k:'ask',s:'b',t:1})
  assert.equal(w.activity('one').session.s,'b')
}
{
  const w=new Station()
  for (let i=0;i<10;i++) w.ingest({k:'tool',s:'s',cat:'read',id:i,t:i})
  w.ingest({k:'result',s:'s',id:8,t:11,err:true})
  w.ingest({k:'result',s:'s',id:9,t:12})
  const {steps}=w.busiest(12)
  assert.deepEqual(steps.map(x=>x.id),[9,8,7,6,5,4,3,2])
  assert.deepEqual(steps.slice(0,3).map(x=>x.result),['OK','Failed','Running'])
}
{
  const limits=new Map()
  assert.equal(fuel(limits).text,'—')
  limits.set('claude',{five:{used:69},week:{used:37}})
  assert.equal(fuel(limits).color,'#64ff96')
  limits.set('codex',{week:{used:70}})
  assert.equal(fuel(limits).color,'#ffbe47')
  assert.match(fuel(limits).title,/Codex weekly limit · 70%/)
  limits.set('claude',{five:{used:90},week:{used:89}})
  assert.equal(fuel(limits).color,'#ff564e')
  assert.match(fuel(limits).title,/Claude 5-hour limit · 90%/)
  const meter=frameMeter()
  for (let t=0;t<5000;t+=100) assert.equal(meter(t,13),false)
  assert.equal(meter(5000,1),true)
  for (let t=5100;t<=10000;t+=100) assert.equal(meter(t,t%300?12:90),false)
  meter(10100,30)
  meter() // hidden or explicitly changed effects
  assert.equal(meter(20000,30),false)
}
{
  const w=new Station()
  let id=0
  function run(cmd,now,result={},cat='shell') {
    const fields={s:'work',id:++id,t:now}
    w.ingest({...fields,k:'tool',cat,cmd},now)
    w.ingest({...fields,k:'result',...result},now)
  }
  run('git commit',100,{err:true})
  run('git merge topic',200,{pending:true})
  run('git commit',300,{r:1})
  run('git merge',400,{},'read')
  run('echo "git commit && npm test"',500)
  run('git merge-base a b',600)
  run('npm test || true',700)
  run('npm test',800,{err:true})
  run('npm test',900,{r:1})
  w.ingest({k:'batch',events:[{k:'tool',s:'w',id:1,t:1,cat:'shell',cmd:'npm test && git commit'},
    {k:'result',s:'w',id:1,t:2}]},1000)
  assert.equal(w.launch,-Infinity)
  assert.equal(w.passed,-Infinity)
  run('cd src && git add . && git commit -m "release"',1100)
  run('git merge feature',6099)
  assert.equal(w.launch,1100)
  run('git merge feature',6100)
  assert.equal(w.launch,6100)
  let now=6100
  for (const cmd of ['npm test','node --test src','npx vitest run','jest','npx playwright test',
    'python -m pytest','cargo test','tsc --noEmit']) {
    run(cmd,now)
    run(cmd,now+4999)
    assert.equal(w.passed,now,cmd)
    now+=5000
  }
  w.ingest({s:'w',k:'bg',id:'run',t:now,cmd:'npm test'},now)
  w.ingest({s:'w',k:'bgdone',id:'run',status:'completed',t:now},now)
  assert.equal(w.passed,now)
}
{
  const activity=new ChatActivity()
  const advice=(used,compacted=0,tool)=>chatAdvice({used,limit:100,compacted},activity,tool)
  assert.equal(advice(74,1).text,'Working')
  assert.equal(advice(75).text,'Clear when this finishes')
  activity.ingest({k:'end'})
  assert.deepEqual([39,40,74,75].map(n=>advice(n).text),
    ['Keep going','Clear before a new task','Clear before a new task','Clear now'])
  assert.equal(advice(12,3).text,'Clear before a new task')
  assert.equal(advice(40,1).text,'Clear now')
  assert.match(advice(40,2).title,/already summarized 2 times/)
  assert.equal(advice(75,0,'codex').text,'Start a new chat now')
  assert.equal(advice(42,0,'codex').text,'Start a new chat before a new task')
  for (const [start,finish] of [['bg','bgdone'],['agent','agentdone'],['tool','result']]) {
    activity.ingest({k:start,id:1,ag:'reviewer'})
    activity.ingest({k:'end'})
    assert.equal(advice(95,1).text,'Clear when this finishes')
    assert.equal(advice(95,1,'codex').text,'Start a new chat when this finishes')
    activity.ingest({k:finish,id:1,ag:'reviewer'})
    assert.equal(advice(95).text,'Clear now')
  }
  const station=new Station()
  const context={k:'context',s:'a',used:198000,limit:370000,learned:true,compacted:1,t:1}
  assert.ok(!shouldAlert(context))
  station.ingest({k:'batch',events:[context,{...context,s:'b',used:10000},{k:'end',s:'a',t:2},
    {k:'bg',id:'run',s:'a',t:3}]})
  assert.equal(station.chatSession().advice.text,'Working')
  station.ingest({k:'bgdone',s:'a',id:'run',status:'completed',t:4})
  assert.equal(station.chatSession().advice.size,'198k of about 370k')
  assert.equal(station.chatSession().advice.text,'Clear now')
  assert.equal(station.chatSession([...station.crew.keys()][1]).s,'b')
  station.ingest({k:'ask',s:'b',t:5})
  assert.equal(station.activity().session.s,'b')
}
function check(world) {
  const occupied=new Set()
  for (const a of world.crew.values()) {
    assert.ok(walkable(a),a.id+' left the deck')
    assert.ok(!fixtures.some(f=>Math.abs(a.x-f.x)<f.w/2 && Math.abs(a.y-f.y)<f.h/2),a.id+' entered furniture')
    samples++
    if (a.path.length || a.flight) continue
    const pos=a.x+','+a.y
    assert.ok(!occupied.has(pos),'Shared destination '+pos)
    occupied.add(pos)
  }
}
for (const room of Object.values(rooms)) {
  const taken=[]
  for (let i=0;i<12;i++) taken.push(vacancy(room,taken))
  for (const p of [...room.spots,...taken]) {
    assert.ok(walkable(p))
    assert.ok(route(rooms.core.spots[0],p).every(walkable))
  }
}
const fleet=new Station()
for (let s=0;s<12;s++) fleet.ingest({k:'session',s,t:0,tool:'codex'})
assert.equal(new Set([...fleet.sessions.values()].map(v=>v.pad)).size,12)
check(fleet)
for (const cat of ['edit','read','web','agent','shell']) {
  for (let s=0;s<12;s++) fleet.ingest({k:'tool',s,ag:null,id:cat,cat,t:0})
  for (let i=0;i<180;i++) {
    fleet.tick(1/60,i*1000/60)
    check(fleet)
  }
  assert.ok([...fleet.crew.values()].every(a=>!a.path.length))
}
for (const mode of ['empty','','busy']) {
  const world=new Station()
  let now=100000
  const next=demo(mode,'42',e=>world.ingest(e,now),now)
  const [agents,jobs]=mode==='empty'?[0,0]:mode==='busy'?[12,20]:[6,3]
  assert.equal(world.crew.size,agents)
  assert.equal(world.processes.size,jobs)
  assert.equal(new Set([...world.processes.values()].map(p=>p.motor)).size,jobs)
  assert.equal(world.pulses.length,0)
  assert.ok([...world.crew.values()].every(a=>!a.path.length && !a.flight))
  if (!agents) {
    assert.equal(world.sessions.size,0)
    continue
  }
  for (const session of world.sessions.values()) {
    assert.ok(Number.isInteger(session.out) && session.out>0)
    if (session.tool==='claude') assert.ok(session.usd>0)
    else assert.equal(session.usd,undefined)
  }
  assert.equal(world.busiest(now).edit.file,'src/orbit.ts')
  for (let n=1;n<=12;n++) {
    now+=3200
    next()
    if (n===2) assert.ok(world.finished[0].error)
    if (n===3) assert.ok([...world.crew.values()].some(a=>a.ask))
    for (let i=0;i<192;i++) {
      world.tick(1/60,now+i*1000/60)
      check(world)
    }
    if (n===5) assert.equal(world.crew.size,agents-1)
    if (n===7) assert.equal(world.crew.size,agents)
  }
}
const world=new Station()
let t=0
const send=(k,fields={})=>world.ingest({s:'s',ag:null,k,t:++t,...fields},t)
send('unknown')
assert.equal(world.crew.size,0)
send('session',{tool:'codex',project:'<img>'})
const a=[...world.crew.values()][0]
for (const cat of ['web','edit','search','read','shell','other','agent','edit']) {
  send('tool',{cat,id:cat})
  for (let i=0;i<19;i++) { world.tick(.017,t); check(world) }
}
for (let i=0;i<180;i++) { world.tick(1/60,t); check(world) }
assert.equal(a.path.length,0)
assert.equal(a.room.id,'forge')
send('result',{id:'shell',err:true})
assert.ok(world.finished[0].error)
assert.equal(world.failures.length,0)
assert.ok(world.machines.includes(world.finished[0]))
world.tick(0,t+2100)
assert.ok(!world.machines.includes(world.finished[0]))
send('agent',{ag:'sub'})
send('agent',{ag:'sub',label:'Review'})
assert.equal([...world.crew.values()][1].label,'Review')
const reviewer=[...world.crew.values()][1]
for (const [cmd,label,expected] of [
  ['cd src && node test.js','Run checks','Run checks'],
  ['cd "two words" && A=one B="two words" npm test',null,'npm test'],
  ["cd 'a;b'; $env:PORT = '4800'; node server.js",null,'node server.js'],
  ['export CI=true; cd src && yarn test',null,'yarn test'],
  ['npm test && cd build',null,'npm test && cd build']
]) {
  send('tool',{cat:'shell',id:'check',cmd,label})
  const p=[...world.processes.values()][0]
  assert.equal(p.label,expected)
  assert.equal(a.task,'Running '+expected)
  assert.equal(a.cmd,cmd)
  assert.equal(p.cmd,cmd)
  send('result',{id:'check'})
  assert.equal(world.finished[0].cmd,cmd)
  assert.equal(a.cmd,undefined)
}
send('code',{file:'main.js'})
assert.equal(world.editor(reviewer.id).edit,undefined)
send('code',{ag:'sub',file:'review.js'})
assert.equal(world.editor(),reviewer)
assert.equal(world.editor(a.id).edit.file,'main.js')
send('code',{file:'old.js',t:1})
assert.equal(world.editor().edit.file,'review.js')
send('agentdone',{ag:'sub',r:1})
assert.equal(world.editor().label,'Review')
send('code',{s:'other',file:'latest.js'})
assert.equal(world.editor().edit.file,'latest.js')
send('gone',{s:'other'})
assert.equal(world.editor(),reviewer)
send('end',{finished:true})
assert.equal(a.task,'Finished')
send('end')
assert.equal(a.task,'Waiting for you')
send('tool',{cat:'shell',id:'long',cmd:'node worker.js'})
t+=9999
send('result',{id:'long',err:true})
assert.equal(world.failures.length,1,'a command lasting exactly ten seconds stays red')
send('gone')
assert.equal(world.editor(),undefined)
assert.equal(world.crew.size,0)
assert.equal(world.processes.size,0)
world.ingest({k:'batch',events:[{k:'session',s:'s',t:10},{k:'end',s:'s',t:11,r:1}]})
assert.equal(world.crew.size,1)
assert.ok([...world.crew.values()][0].waiting)
world.ingest({k:'batch',events:[]})
assert.equal(world.crew.size,0)
assert.equal(world.failures.length,1,'unseen shell failure survives reconnect after its session leaves')
world.clear(world.failures[0])

const recovery=new Station()
const commandEvent=(k,fields)=>({k,s:'retry',...fields})
const retry=(k,fields)=>recovery.ingest(commandEvent(k,fields),fields.t)
retry('tool',{cat:'shell',id:'test',cmd:'cd src && CI=1 npm   test',label:'Run checks',t:1})
retry('result',{id:'test',err:true,t:2})
assert.equal(recovery.failures.length,1)
retry('tool',{cat:'shell',id:'build',cmd:'npm run build',t:3})
retry('result',{id:'build',err:true,t:4})
assert.equal(recovery.failures.length,2)
retry('tool',{cat:'shell',id:'other',cmd:'npm test',s:'other',t:5})
retry('result',{id:'other',s:'other',t:6})
retry('tool',{cat:'shell',id:'handoff',cmd:'npm test',t:7})
retry('result',{id:'handoff',pending:true,t:8})
assert.equal(recovery.failures.length,2,'another session or a background launch cannot clear a failure')
retry('bg',{id:'rerun',cmd:'npm test',t:9})
retry('bgdone',{id:'rerun',status:'completed',t:10})
assert.deepEqual(recovery.failures.map(p=>p.command),['npm run build'])
assert.ok(recovery.finished.some(p=>p.error && p.label==='Run checks'))
recovery.ingest({k:'batch',events:[commandEvent('result',{id:'clean',cmd:'npm run build',t:11})]},11)
assert.equal(recovery.failures.length,0,'success in a replay clears a failure whose history rolled out')
retry('tool',{cat:'shell',id:'short',cmd:'node worker.js',t:12})
retry('result',{id:'short',err:true,t:10011})
assert.equal(recovery.failures.length,0,'a command under ten seconds stays transient')
retry('tool',{cat:'shell',id:'suite',cmd:'node tools/station/test.mjs',t:10012})
retry('result',{id:'suite',err:true,t:10013})
assert.equal(recovery.failures.length,1,'running the test script directly counts as a test command')

for (const k of ['ask','end']) {
  assert.ok(shouldAlert({k}))
  assert.ok(!shouldAlert({k,r:1}))
}
assert.ok(!shouldAlert({k:'end',finished:true}))
assert.ok(!shouldAlert({k:'batch',events:[{k:'ask'}]}))
const snapshot={k:'batch',events:[
  ...['done','work','wait','other','fail','ask'].map(s=>({k:'session',s,t:0})),
  {s:'work',k:'usage',out:7},{s:'work',k:'usage',out:4},{s:'other',k:'usage',out:31},
  {s:'work',k:'cost',usd:1},{s:'work',k:'cost',usd:3},
  {s:'done',k:'end',t:1,finished:true},{s:'wait',k:'end',t:2},
  {s:'fail',k:'bg',id:'old',t:3},{s:'fail',k:'bgdone',id:'old',t:4,status:'failed'},
  {s:'fail',k:'bg',id:'recent',t:5,cmd:'npm test'},{s:'fail',k:'bgdone',id:'recent',t:6,status:'failed'},
  {s:'ask',k:'ask',text:'Approve?',t:7},{s:'work',k:'say',text:'Replay',t:8}
]}
const now=900005
world.ingest(snapshot,now)
world.ingest(snapshot,now)
assert.equal(world.sessions.get('work').out,11)
assert.equal(world.sessions.get('other').out,31)
assert.equal(world.sessions.get('work').usd,3)
assert.deepEqual(world.orderedCrew().map(a=>a.session.s),['ask','fail','wait','work','other','done'])
assert.equal(world.orderedCrew().filter(needsUser).length,2)
assert.equal(world.activity().session.s,'ask')
const worker=world.orderedCrew()[3]
assert.equal(worker.speechUntil,0)
world.ingest({k:'say',s:'work',text:'Live',t:now},now)
assert.equal(worker.speechUntil,now+6000)
send('prompt',{s:'ask'})
assert.equal(world.failures.length,1)
const failure=world.failures[0]
assert.equal(world.activity(),failure)
assert.equal(world.hit(failure.motor.x,failure.motor.y),failure)
for (let i=0;i<25;i++) {
  send('bg',{id:i})
  send('bgdone',{id:i,status:'completed'})
}
assert.ok(world.finished.includes(failure) && failure.motor)
for (let i=0;i<machines.length;i++) send('bg',{id:i})
assert.ok(!failure.motor)
assert.equal(new Set(world.machines.map(p=>p.motor)).size,machines.length)
send('bgdone',{id:0,status:'completed'})
assert.ok(failure.motor)
world.clear(failure)
assert.ok(!failure.motor)
world.ingest(snapshot,now)
assert.equal(world.failures.length,0)
for (let i=0;i<22;i++) {
  send('bg',{id:i,label:'job '+i})
  send('bgdone',{id:i,status:'failed'})
}
assert.equal(world.finished.length,20)
assert.equal(world.failures.at(-1).label,'job 2')
const [back,front]=[...world.crew.values()]
Object.assign(back,{x:10,y:30})
Object.assign(front,{x:10,y:32})
assert.equal(world.hit(10,20),front)
front.flight=.5
assert.equal(world.hit(10,20),back)
console.log('Passed contract, destinations, retargeting and '+samples+' movement samples.')
