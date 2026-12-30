// Offline contract and movement checks. Run with node tools/station/test.mjs.
import assert from 'node:assert/strict'
import {rooms,fixtures,route,walkable,vacancy,machines} from '../../public/station-map.js'
import {Station,Replay,needsUser,shouldAlert,chatAdvice} from '../../public/station-state.js'
import {ChatActivity} from '../../public/chat-size.js'
import {demo} from '../../public/station-demo.js'
import {fuel,frameMeter} from '../../public/station-light.js'

let samples=0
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
