// Run with node tools/station/check.mjs. Uses an installed Playwright, never downloads a browser.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {existsSync,readFileSync,mkdirSync,readdirSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {execFileSync} from 'node:child_process'

const here=dirname(fileURLToPath(import.meta.url)), out=join(here,'out')
const root=join(here,'../../public')
mkdirSync(out,{recursive:true})
function playwright() {
  const require=createRequire(import.meta.url)
  const dirs=[join(process.env.APPDATA || homedir(),'npm/node_modules')]
  try { dirs.push(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim()) } catch {}
  const cache=join(process.env.LOCALAPPDATA || homedir(),process.env.LOCALAPPDATA?'npm-cache':'.npm','_npx')
  if (existsSync(cache)) for (const dir of readdirSync(cache)) dirs.push(join(cache,dir,'node_modules'))
  for (const name of ['playwright',...dirs.flatMap(d=>[join(d,'playwright'),join(d,'@playwright/cli/node_modules/playwright')])]) {
    try { return require(name) } catch {}
  }
  throw Error('No local, global or npx-cached Playwright found')
}
const {chromium}=playwright()
const server=createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)
  if (name==='api/open') return res.end(JSON.stringify({open:'browser'}))
  if (!(['chat-size.js','open-in.js'].includes(name) || /^station(?:-[a-z]+)?\.(html|js)$/.test(name)) || !existsSync(join(root,name))) {
    res.writeHead(404).end()
    return
  }
  let src=readFileSync(join(root,name),'utf8')
  // Only the test page exposes the simulation. Sample every frame, including corridor crossings.
  if (name==='station.js') {
    src=src.replace('const work=performance.now()-start',
      'const work=performance.now()-start; stationTest.samples?.push({work,stamp,low})')
    src+='\nwindow.stationTest={get world(){return world},cam,ingest};'
  }
  res.setHeader('Content-Type',(name.endsWith('.js')?'text/javascript':'text/html')+'; charset=utf-8')
  res.end(src)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
async function interactions(page,compact) {
  // Use the empty demo so timed actions cannot change the target during a click.
  await page.keyboard.press('0')
  const longTitle='Build work with a deliberately long title for the agent row'
  await page.evaluate(longTitle=>{
    const t=Date.now()-5000
    stationTest.ingest({k:'batch',events:[
      ...['done','work','wait','fail','ask'].map(s=>({k:'session',s,project:s,title:s==='work'?longTitle:'Build '+s,t})),
      ...['done','work','wait','fail','ask'].map(project=>({k:'git',project,branch:'main',files:3,ahead:2,t})),
      {k:'end',s:'done',finished:true,t},{k:'end',s:'wait',t},{k:'ask',s:'ask',text:'Approve?',t},
      {k:'bg',s:'fail',id:'job',cmd:'cd src && npm test',t},
      {k:'bgdone',s:'fail',id:'job',status:'failed',t:t+1000},
      {k:'bg',s:'work',id:'run',cmd:'cd src && node dev.js',t},
      {k:'usage',s:'work',out:7,t},{k:'usage',s:'work',out:4,t},{k:'cost',s:'work',usd:2,t}
    ]})
  },longTitle)
  const rows=page.locator('#agentsBody .row'), strip=page.locator('#activity')
  const order=()=>rows.evaluateAll(list=>list.map(el=>JSON.parse(el.dataset.id)[0]))
  await rows.nth(4).waitFor({state:'attached'})
  assert.deepEqual(await order(),['ask','fail','wait','work','done'])
  assert.equal(await page.title(),'(2) The Station')
  assert.match(await rows.nth(3).textContent(),/Build work.*11 tokens.*\$2\.00/)
  assert.ok((await rows.nth(3).getAttribute('title')).includes(longTitle+'\n11 tokens · $2.00'))
  assert.match(await page.locator('#totals').textContent(),/11 tokens.*Claude only/)
  assert.equal(await page.locator('#processes small').textContent(),'1 failed')
  assert.equal(await strip.isVisible(),compact)
  await page.locator('#filter').click()
  await page.locator('#projects button',{hasText:'work'}).click()
  await page.locator('#activity.outside').waitFor()
  assert.match(await strip.innerText(),/Needs you/)
  assert.deepEqual(await order(),['work'])
  assert.equal(await page.locator('#crewCount').textContent(),'1')
  assert.equal(await page.locator('#jobCount').textContent(),'1')
  await page.locator('#filter').click()
  await page.locator('#projects button').first().click()
  await rows.nth(4).waitFor({state:'attached'})
  if (compact) {
    assert.match(await strip.innerText(),/Needs you/)
    await strip.click()
    await page.waitForFunction(()=>document.querySelector('#agentsBody [aria-pressed=true]')?.textContent.includes('Build ask'))
    await page.keyboard.press('0')
    await page.locator('#agents .tab').click()
  }
  const main=await rows.nth(3).evaluate(row=>{
    const meta=row.querySelector('.sessionMeta'), [title,usage]=meta.children
    const lineHeight=parseFloat(getComputedStyle(title).lineHeight)
    return {height:meta.offsetHeight,lineHeight,ellipsized:title.scrollWidth>title.clientWidth &&
      getComputedStyle(title).textOverflow==='ellipsis',sameLine:title.offsetTop===usage.offsetTop}
  })
  assert.ok(main.sameLine && main.height<=Math.ceil(main.lineHeight))
  if (!compact) {
    assert.ok(main.ellipsized)
    const panel=await page.locator('#agentsBody').boundingBox(), fourth=await rows.nth(3).boundingBox()
    assert.ok(fourth.y+fourth.height<=panel.y+panel.height)
  }
  await rows.first().hover()
  await rows.first().focus()
  await page.evaluate(()=>stationTest.ingest({k:'prompt',s:'ask',t:Date.now()}))
  await page.waitForFunction(()=>document.querySelector('#agentsBody .row .agentStatus > .sub').textContent==='Thinking')
  assert.equal((await order())[0],'ask')
  assert.ok(await rows.first().evaluate(el=>el===document.activeElement))
  await page.mouse.move(10,10)
  assert.equal((await order())[0],'ask')
  await page.locator('#fit').focus()
  await page.waitForFunction(()=>document.querySelector('#agentsBody .row').textContent.includes('Build fail'))
  assert.equal(await page.title(),'(1) The Station')
  if (compact) await page.locator('#agents .tab').click()

  const point=target=>page.evaluate(target=>{
    const {cam,world}=stationTest, rect=document.getElementById('world').getBoundingClientRect()
    const robot=[...world.crew.values()].find(a=>a.session.s==='work')
    const p=target==='robot' ? robot : world.machines.find(job=>job.label===target).motor
    return [rect.left+rect.width/2+(p.x-cam.x)*cam.z,rect.top+rect.height/2+(p.y-cam.y-(p===robot?12:4))*cam.z]
  },target)
  const [x,y]=await point('robot')
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+8,y)
  await page.mouse.up()
  assert.equal(await page.locator('#follow').getAttribute('aria-pressed'),'false')
  await page.keyboard.press('0')
  await page.mouse.click(x,y)
  await page.waitForFunction(()=>document.querySelector('#agentsBody [aria-pressed=true]')?.textContent.includes('Build work'))
  await page.keyboard.press('0')
  await page.mouse.click(...await point('node dev.js'))
  const detail=page.locator('#processesBody .row[aria-pressed=true]')
  await detail.waitFor()
  assert.match(await detail.textContent(),/Running.*cd src && node dev.js.*Claude · work.*s$/)
  if (compact) {
    assert.match(await strip.innerText(),/Failed npm test/)
    await strip.click()
  } else await page.mouse.click(...await point('npm test'))
  assert.match(await detail.textContent(),/Failed.*cd src && npm test.*Claude · fail.*1s/)
  assert.equal(await page.evaluate(()=>stationTest.world.failures.length),0)
  assert.equal(await page.locator('#processes small').textContent(),'1')
  await page.locator('#processesBody .row').first().focus()
  await page.keyboard.press('Enter')
  assert.match(await detail.textContent(),/Running/)
  // The same row closes again, and reopens.
  await page.keyboard.press('Enter')
  assert.equal(await detail.count(),0)
  await page.keyboard.press('Enter')
  assert.match(await detail.textContent(),/Running/)
  await page.evaluate(()=>{
    const t=Date.now()-150000, cmd='node sync.js'
    for (let id=0;id<4;id++) {
      stationTest.ingest({k:'bg',s:'work',id,cmd,t})
      if (id<3) stationTest.ingest({k:'bgdone',s:'work',id,t:t+1000,status:'completed'})
    }
  })
  await page.getByText('Unusually long').waitFor()
  await page.evaluate(()=>{
    const t=Date.now()
    for (const ag of [null,'peer']) stationTest.ingest({k:'code',s:'work',ag,t,fileId:'shared',open:true,file:'app.js',added:1,removed:0,lines:[]})
  })
  await page.waitForFunction(()=>document.querySelector('#clash')?.textContent.includes('peer'))
  assert.match(await page.locator('#clash').textContent(),/(?=.*Claude)(?=.*peer)/)
  // Compact pages show one panel at a time.
  if (compact) await page.locator('#code .tab').click()
  // Answer inside the page: a real 404 would count as a page error.
  await page.evaluate(()=>{
    const real=window.fetch
    window.fetch=(url,options)=>{
      if (url!=='/api/station/open') return real(url,options)
      window.sent=options
      return Promise.resolve(new Response('',{status:404}))
    }
  })
  await page.locator('.file button.name').click()
  await page.getByText('Could not open this file').waitFor()
  assert.deepEqual(await page.evaluate(()=>[sent.method,JSON.parse(sent.body)]),['POST',{id:'shared'}])
  if (compact) await page.locator('#code .tab').click()
  await page.locator('#rewind').click()
  await page.locator('#timeline').waitFor()
  assert.match(await page.title(),/Replay/)
  await page.locator('#scrub').press('End')
  await page.evaluate(()=>stationTest.ingest({k:'ask',s:'queued',text:'Queued request',t:Date.now()}))
  assert.ok(!await page.evaluate(()=>stationTest.world.sessions.has('queued')))
  for (const rate of [1,4,16]) await page.locator('#timeline [value="'+rate+'"]').click()
  await page.locator('#goLive').click()
  assert.ok(await page.evaluate(()=>stationTest.world.sessions.has('queued')))
  assert.doesNotMatch(await page.title(),/Replay/)
}
async function pageFeatures(page) {
  await page.goto(origin+'/station.html?demo=empty')
  await page.locator('[popovertarget=settings]').click()
  const choices=page.locator('#when button, #quietHours')
  const values=()=>choices.evaluateAll(list=>list.map(b=>b.getAttribute('aria-checked')))
  assert.deepEqual(await values(),['true','false','false','false','false'])
  for (const button of await choices.all()) await button.click()
  await page.locator('#from').fill('20:30')
  await page.reload()
  await page.waitForFunction(()=>!!window.stationTest)
  assert.deepEqual(await values(),['false','true','true','true','true'])
  assert.equal(await page.locator('#from').inputValue(),'20:30')
  assert.equal(await page.locator('#to').inputValue(),'08:00')
  const icon=()=>page.locator('link[rel=icon]').getAttribute('href')
  const calm=await icon()
  assert.match(calm,/^data:image\/png/)
  await page.evaluate(()=>stationTest.ingest({k:'ask',s:'review',t:Date.now(),text:'Approve?'}))
  assert.notEqual(await icon(),calm)
  await page.locator('#world').press('ArrowRight')
  assert.match(await page.locator('#announcement').textContent(),/Claude, review, Needs you/)
  await page.keyboard.press('Enter')
  await page.locator('#card').waitFor()
  assert.match(await page.locator('#agentName').textContent(),/review/)
  await page.keyboard.press('Escape')
  await page.locator('#card').waitFor({state:'hidden'})
  await page.goto(origin+'/station.html?demo=busy&seed=42&away=1')
  await page.locator('#away').waitFor()
  assert.match(await page.locator('#away').innerText(),/While you were away · 24 min[\s\S]*Needs you/)
  await page.waitForSelector('.forecast.out',{state:'attached'})
  assert.match(await page.locator('#limitsBody').textContent(),/Runs out about .*before the reset.*Lasts until the reset/)
  await page.locator('#awayBody button').first().click()
  await page.locator('#card').waitFor()
  assert.match(await page.locator('#agentName').textContent(),/telemetry/)
  assert.equal(await page.locator('#away').isVisible(),false)
  assert.ok(await page.locator('#openChat').isDisabled())
  assert.match(await page.locator('#agentsBody').textContent(),/main · 3 unsaved · 2 to push/)
  await page.keyboard.press('b')
  await page.locator('#broadcast').waitFor()
  assert.equal(await page.locator('header').isVisible(),false)
  await page.keyboard.press('b')
  await page.locator('#card').waitFor()
  assert.equal(await page.locator('#follow').getAttribute('aria-pressed'),'true')
  await page.locator('#filter').click()
  await page.keyboard.press('Escape')
  await page.locator('[popovertarget=settings]').click()
  await page.locator('#private').click()
  await page.locator('#privateMark').waitFor()
  const noNames=async()=>assert.doesNotMatch(await page.locator('body').innerHTML(),/star-chart|orbital-ui|telemetry|src\/orbit|const phi/)
  await noNames()
  await page.keyboard.press('Escape')
  await page.locator('#rewind').click()
  await page.locator('#timeline').waitFor()
  await noNames()
  await page.locator('[popovertarget=settings]').click()
  await page.locator('#private').click()
  assert.match(await page.locator('body').innerHTML(),/telemetry/)

  // Fake the live feed and launcher. A helper must send its parent's session.
  await page.addInitScript(()=>{window.EventSource=class { close(){} }})
  await page.route('**/api/station/chat',route=>route.fulfill({json:{ok:true}}))
  await page.goto(origin+'/station.html')
  await page.evaluate(()=>{
    const s='parent',t=Date.now()
    stationTest.ingest({k:'batch',events:[{k:'session',s,chat:'chat',t},{k:'agent',s,ag:'helper',t}]})
  })
  if (page.viewportSize().width<900) await page.locator('#agents .tab').click()
  await page.locator('#agentsBody .nested').click()
  const sent=page.waitForRequest('**/api/station/chat')
  await page.getByRole('button',{name:'Open chat in VS Code'}).click()
  const request=await sent
  assert.equal(request.method(),'POST')
  assert.deepEqual(request.postDataJSON(),{s:'parent'})
}
async function lights(page) {
  const grip=page.getByRole('separator',{name:'Resize Agents'}), agents=page.locator('#agents')
  const height=async()=>Math.round((await agents.boundingBox()).height)
  const initial=await height()
  await grip.press('ArrowUp')
  assert.equal(await height(),initial-12)
  const box=await grip.boundingBox()
  await page.mouse.move(box.x+20,box.y+3)
  await page.mouse.down()
  await page.mouse.move(box.x+20,box.y-17)
  await page.mouse.up()
  assert.equal(await height(),initial-32)
  await page.locator('#code .tab').click()
  await page.reload()
  await grip.waitFor()
  assert.equal(await height(),initial-32)
  assert.equal(await page.locator('#code .tab').getAttribute('aria-expanded'),'false')
  await grip.dblclick()
  assert.equal(await agents.evaluate(el=>el.style.getPropertyValue('--size')),'')
  await page.locator('#code .tab').click()
  for (const level of ['full','low']) {
    await page.locator('[popovertarget=settings]').click()
    assert.deepEqual(await page.locator('#settings nav a').evaluateAll(links=>links.map(a=>a.pathname)),['/','/grimm','/kitchen'])
    assert.equal(await page.locator('#settings > a[href="/casebook"]').count(),1)
    await page.locator('#effects button[value='+level+']').click()
    await page.keyboard.press('Escape')
    await page.reload()
    await page.waitForSelector('#effects button[value='+level+'][aria-pressed=true]',{state:'attached'})
    await page.waitForFunction(()=>window.stationTest && document.querySelector('#agentsBody p'))
    const [empty,occupied]=await page.evaluate(async()=>{
      const {cam,ingest}=stationTest, canvas=document.querySelector('#world')
      // The very same patch of Archive floor, away from the first rack and the robot.
      function brightness() {
        const x=Math.round(canvas.width/2-cam.x*cam.z)+Math.round(87*cam.z)
        const y=Math.round(canvas.height/2-cam.y*cam.z)+Math.round(123*cam.z)
        const data=canvas.getContext('2d').getImageData(x,y,Math.round(86*cam.z),Math.round(20*cam.z)).data
        let sum=0
        for (let i=0;i<data.length;i+=4) sum+=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
        return sum*4/data.length
      }
      const empty=brightness()
      ingest({k:'batch',events:[{k:'tool',s:'read',cat:'read',id:'read',t:Date.now()}]})
      await new Promise(resolve=>setTimeout(resolve,1250))
      return [empty,brightness()]
    })
    assert.ok(occupied>empty*1.15,level+' Archive luminance '+empty+' → '+occupied)
  }
}
async function check(browser,width,height,mode) {
  const page=await browser.newPage({viewport:{width,height},colorScheme:'dark'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('console',m=>{if (m.type()==='error') errors.push(m.text())})
  try {
    await page.goto(origin+'/station.html?demo='+mode+'&seed=42')
    assert.deepEqual(errors,[])
    await page.waitForFunction(()=>window.stationTest && document.querySelector('#agentsBody').childElementCount,null,{timeout:5000})
    const counts=await page.evaluate(()=>[stationTest.world.crew.size,stationTest.world.processes.size])
    assert.deepEqual(counts,mode==='busy'?[12,20]:mode==='empty'?[0,0]:[6,3])
    await page.screenshot({path:join(out,(mode||'demo')+'-'+width+'.png')})
    if (mode==='busy' && width===1400) {
      const rows=await page.locator('#agentsBody').evaluate(body=>{
        const bounds=body.getBoundingClientRect()
        return [...body.querySelectorAll('.row')].filter(el=>{
          const rect=el.getBoundingClientRect()
          return rect.top>=bounds.top && rect.bottom<=bounds.bottom+.5
        }).length
      })
      assert.ok(rows>=4,'Only '+rows+' whole agent rows')
      const point=await page.evaluate(()=>{
        const {cam}=stationTest, b=document.querySelector('#world').getBoundingClientRect()
        return [b.left+b.width/2+(336-cam.x)*cam.z,b.top+b.height/2+(170-cam.y)*cam.z]
      })
      await page.mouse.move(...point)
      await page.waitForFunction(()=>document.querySelector('#world').title.includes('Claude weekly limit · 63%'))
    }
    const sample=await page.evaluate(async mode=>{
      const {world,ingest}=stationTest
      const {walkable,fixtures}=await import('/station-map.js')
      const times=[],start=performance.now()
      let prev, sent=false
      do {
        const t=await new Promise(requestAnimationFrame)
        if (prev!==undefined) times.push(t-prev)
        prev=t
        if (mode!=='empty' && !sent) {
          ingest({k:'tool',s:'b',ag:null,cat:'read',file:'test.ts',t:Date.now(),id:'check'})
          sent=true
        }
        const occupied=new Set()
        for (const a of world.crew.values()) {
          if (!walkable(a) || fixtures.some(f=>Math.abs(a.x-f.x)<f.w/2 && Math.abs(a.y-f.y)<f.h/2))
            throw Error(a.id+' collided at '+a.x+', '+a.y)
          if (a.path.length || a.flight) continue
          const pos=a.x+','+a.y
          if (occupied.has(pos)) throw Error('Shared spot '+pos)
          occupied.add(pos)
        }
      } while (performance.now()-start < (mode==='empty'?800:3100))
      if (mode!=='empty' && [...world.crew.values()].find(a=>a.session.s==='b' && !a.ag).path.length)
        throw Error('Still walking after three seconds')
      times.sort((a,b)=>a-b)
      return [times.length,...[.5,.95].map(q=>times[Math.floor(q*times.length)]?.toFixed(1))]
    },mode)
    assert.ok(sample[0]>0)
    console.log(width+'×'+height,mode||'demo',sample[0]+' frames, median '+sample[1]+' ms, p95 '+sample[2]+' ms')
    if (mode==='empty') {
      await interactions(page,width<900)
      if (width===1400) await lights(page)
      await pageFeatures(page)
    }
    if (!mode) {
      if (width<900) await page.locator('#agents .tab').click()
      assert.match(await page.locator('#totals').textContent(),/20,437 tokens.*\$1\.37.*Claude only/)
      assert.equal(await page.locator('#agentsBody .row').filter({hasText:'Build star-chart'}).locator('.usage').innerText(),'6,842 tokens · $0.83')
      assert.equal(await page.locator('#agentsBody .row').filter({hasText:'Build orbital-ui'}).locator('.usage').innerText(),'9,316 tokens')
      assert.equal(await page.locator('#agentsBody .chatRow:visible').count(),3)
      const bar=page.locator('#agentsBody .row').filter({hasText:'Build star-chart'}).locator('.chatRow')
      assert.equal(await bar.innerText(),'')
      const codex=page.locator('#agentsBody .row').filter({hasText:'Build orbital-ui'})
      assert.equal(await codex.locator('.chatRow').innerText(),'New chat soon')
      assert.match(await codex.locator('.chatRow').getAttribute('title'),/Start a new chat when this finishes/)
      assert.ok(await codex.locator('.agentStatus').evaluate(el=>el.firstChild.offsetWidth>=el.clientWidth/2-.5))
      assert.match(await bar.getAttribute('title'),/Working/)
      assert.equal(await page.locator('#limitsBody .chatNote').isVisible(),false)
      assert.equal(await page.locator('#agentsBody .row').filter({hasText:'Build telemetry'}).locator('.chatRow').innerText(),'Clear now')
      assert.equal(await page.locator('#limitsBody .chatProject').textContent(),'orbital-ui')
      const helper=page.locator('#agentsBody .row').filter({hasText:'Indexer'})
      assert.equal(await helper.locator('.sessionMeta').isVisible(),false)
      assert.equal(await helper.locator('.chatRow').isVisible(),false)
      assert.equal(await helper.locator('.data > :visible').count(),2)
      if (width===1400) {
        await page.locator('#agentsBody button').filter({hasText:'Build telemetry'}).click()
        await page.locator('#limitsBody .chatNote').waitFor({state:'visible'})
      }
      await page.locator('#agentsBody button').filter({hasText:'Build orbital-ui'}).click()
      await page.waitForFunction(()=>!document.getElementById('stop').hidden)
      await page.locator('#card').waitFor()
      await page.waitForFunction(()=>document.querySelector('#details').textContent.includes('Build orbital-ui'),null,{timeout:5000})
      assert.match(await page.locator('#details').textContent(),/GPT.*Build orbital-ui.*9,316 tokens.*Start a new chat when this finishes.*Editing.*Test runner/)
      if (width<900) await page.locator('#code .tab').click()
      await page.locator('.expand').click()
      assert.match(await page.locator('dialog pre').innerText(),/const phi/)
      await page.locator('#back').click()
      const pinned=await page.locator('#position').innerText()
      await page.evaluate(()=>stationTest.ingest({k:'code',s:'b',file:'fresh.js',lines:[],added:1,removed:0,t:Date.now()+60000}))
      await page.waitForFunction(pos=>document.querySelector('#position').innerText!==pos,pinned)
      assert.match(await page.locator('dialog pre').innerText(),/const phi/)
      await page.locator('#forward').click()
      await page.locator('#newest').click()
      assert.match(await page.locator('dialog .file').innerText(),/fresh.js/)
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({state:'hidden'})
      if (width<900) await page.locator('#code .tab').click()
      await page.keyboard.press('Escape')
      await page.locator('#card').waitFor({state:'hidden'})
      await page.keyboard.press('0')
      await page.locator('#mini').click()
      await page.keyboard.press('f')
      assert.equal(await page.locator('#follow').getAttribute('aria-pressed'),'true')
    }
    assert.deepEqual(errors,[])
  } finally { await page.close() }
}
async function measure(browser,level) {
  const page=await browser.newPage({viewport:{width:1400,height:900},colorScheme:'dark'})
  try {
    await page.addInitScript(value=>localStorage.setItem('station-effects',value),level)
    await page.goto(origin+'/station.html?demo=busy&seed=42')
    await page.waitForFunction(()=>window.stationTest && document.querySelector('#agentsBody .row'))
    const frames=await page.evaluate(async()=>{
      await new Promise(resolve=>setTimeout(resolve,500))
      stationTest.samples=[]
      stationTest.ingest({k:'tool',s:'b',cat:'read',id:'walk',t:Date.now()})
      await new Promise(resolve=>setTimeout(resolve,5500))
      return stationTest.samples
    })
    assert.ok(frames.length>20,'Missing frame work samples')
    assert.ok(frames.every(f=>f.low===(level==='low')),'Effect level changed during measurement')
    const work=frames.map(f=>f.work).sort((a,b)=>a-b)
    const median=(work[work.length>>1]+work[(work.length-1)>>1])/2
    console.log('Busy 1400×900 '+level+': '+work.length+' draws, work median '+median.toFixed(2)+' ms, p95 '+work[Math.floor(work.length*.95)].toFixed(2)+' ms')
    assert.ok(median<6,level+' median frame work '+median+' ms')
  } finally { await page.close() }
}
let browser
try {
  browser=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:'chrome'})
  const queue=[[1400,900],[600,800]].flatMap(size=>['empty','','busy'].map(mode=>[...size,mode]))
  await Promise.all(Array.from({length:3},async()=>{
    while (queue.length) await check(browser,...queue.shift())
  }))
  for (const level of ['full','low']) await measure(browser,level)
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
