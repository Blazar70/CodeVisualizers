export function demo(mode, seed, send, now = Date.now()) {
  const events = []
  const add = (k,s,fields,age = 0) => events.push({k,s,...fields,t:now-age*1000,r:1})
  if (mode === 'empty') return send({k:'batch',events})
  const busy = mode === 'busy'
  let random = 17
  for (const ch of seed || 'vesper') random = (Math.imul(31,random)+ch.charCodeAt(0)) >>> 0
  const pick = list => list[(random = (Math.imul(1664525,random)+1013904223)>>>0) % list.length]
  const people = []
  for (const [s,tool,project,out,usd] of [
    ['a','claude','star-chart',6842,0.83], ['b','codex','orbital-ui',9316], ['c','claude','telemetry',4279,0.54]
  ]) {
    add('session',s,{tool,project,chat:s==='c'?'project':'chat',title:'Build '+project,model:tool === 'claude' ? 'Opus' : 'GPT'},240)
    const [branch,files,ahead]={a:['main',3,2],b:['orbit',0,0],c:['sensors',3,null]}[s]
    add('git',s,{project,branch,files,ahead})
    add('usage',s,{out})
    if (usd!=null) add('cost',s,{usd})
    people.push({s,ag:null})
  }
  const roles = ['Indexer','Test runner','Research','Reviewer','Compiler','Scout','Formatter','Lint','Docs']
  const size = (used,limit=160000,learned=false,compacted=0) => ({used,limit,learned,compacted})
  add('context','a',size(59000))
  add('context','b',size(218000,258000,true))
  add('context','c',size(198000,370000,true,1))
  for (let i=0; i<(busy?9:3); i++) {
    const who = {s:busy?'abc'[i%3]:'aba'[i],ag:'worker-'+i}
    people.push(who)
    add('agent',who.s,{...who,label:roles[i]},150-i)
  }
  for (const who of ['claude','codex']) {
    const first = who === 'claude'
    const five=now+(first?7200:11400)*1000, week=now+(first?3:5)*86400000
    if (first) add('limits',null,{who,five:{used:20,resets:five},week:{used:62.9,resets:week}},1200)
    add('limits',null,{who,five:{used:first?38:21,resets:five},week:{used:first?63:44,resets:week}})
  }
  const commands = ['npm run dev','tsc --watch','node sync.mjs','vite preview','vitest --watch','npm run docs',
    'node worker.js','npm run lint','node sample.mjs','npm run build','cargo test','node api.js','npm run check',
    'npm run types','node index.js','node cache.js','npm run serve','node preview.js','node stream.js','node queue.js']
  const diff = (who,id) => ({...who,id,file:'src/orbit.ts',added:5,removed:2,
    lines:[' export function orbit(t: number) {','-  const r = 40','-  return [r, t]','+  const r = radius(t)',
      '+  const phi = t * speed','+  const x = r * Math.cos(phi)','+  const y = r * Math.sin(phi)','+  return [x, y]',' }'].map(l=>({c:l[0],x:l.slice(1)}))})
  add('bg','b',{id:'old',label:'npm run lint',agent:false},111)
  add('bgdone','b',{id:'old',status:'completed'},82)
  for (let i=0; i<(busy?19:2); i++) add('bg','abc'[i%3],{id:i,label:commands[i],agent:i===2},128-i*5)
  add('think','a',{},16)
  for (const [i,age] of [38,24,9].entries()) {
    add('tool','b',{ag:null,cat:'edit',id:'patch'+i,file:'src/orbit.ts'},age)
    add('code','b',diff(people[1],'patch'+i),age)
  }
  add('end','c',{},43)
  add('tool','a',{...people[3],cat:'search',id:'src',label:'star catalog'},19)
  add('tool','b',{...people[4],cat:'shell',id:'test',cmd:'npm test'},12)
  add('tool',people[5].s,{...people[5],cat:'web',id:'docs',label:'API docs'},23)
  for (let i=6;i<people.length;i++) add('tool',people[i].s,{...people[i],cat:['read','edit','agent'][i%3],id:'x'+i,file:'src/map.ts'},18)
  send({k:'batch',events})
  let n = 0
  const files = ['src/chart.ts','src/scale.ts','test/orbit.ts','README.md']
  return () => {
    const t = now + (++n)*3200
    const emit = (k,who,fields) => send({k,...who,...fields,t})
    if (!busy && n%4===0) emit('context',people[2],[size(142000),size(36000),size(91000)][n/4%3])
    switch (n%12) {
      case 1: emit('tool',people[3],{id:n,cat:'read',file:pick(files)}); break
      case 2: emit('result',people[4],{id:'test',err:true}); break
      case 3: emit('ask',people[0],{text:'Approve the test run'}); break
      case 4: emit('think',people[1]); break
      case 5: emit('agentdone',people[5],{status:'completed'}); break
      case 6: emit('tool',people[4],{id:'test',cat:'shell',cmd:'npm test'}); break
      case 7: emit('agent',people[5],{label:'Research'}); break
      case 8:
        emit('prompt',people[0],{text:'Continue'})
        if (n===8) emit('think',people[2])
        break
      case 9: emit('tool',people[5],{id:n,cat:'web',label:'API docs'}); break
      case 10: emit('tool',people[1],{id:n,cat:'edit',file:'src/orbit.ts'}); emit('code',people[1],diff(people[1],n)); break
      case 11: emit('tool',people[3],{id:n,cat:'agent',label:'Catalog scan'}); break
      case 0: emit('tool',people[3],{id:n,cat:'search',label:'star catalog'}); break
    }
  }
}
