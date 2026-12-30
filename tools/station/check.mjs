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
  if (!(name==='chat-size.js' || /^station(?:-[a-z]+)?\.(html|js)$/.test(name)) || !existsSync(join(root,name))) {
    res.writeHead(404).end()
    return
  }
  let src=readFileSync(join(root,name),'utf8')
  // Only the test page exposes the simulation. Sample every frame, including corridor crossings.
  if (name==='station.js') src+='\nwindow.stationTest={world,cam,ingest};'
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
  assert.equal(await page.title(),'(2) Vesper Station')
  assert.match(await rows.nth(3).textContent(),/Build work.*11 tokens.*\$2\.00/)
  assert.ok((await rows.nth(3).getAttribute('title')).includes(longTitle+'\n11 tokens · $2.00'))
  assert.match(await page.locator('#totals').textContent(),/11 tokens.*Claude only/)
  assert.equal(await page.locator('#processes small').textContent(),'1 failed')
  assert.equal(await strip.isVisible(),compact)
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
  await page.waitForFunction(()=>document.querySelector('#agentsBody .row .data > .sub').textContent==='Thinking')
  assert.equal((await order())[0],'ask')
  assert.ok(await rows.first().evaluate(el=>el===document.activeElement))
  await page.mouse.move(10,10)
  assert.equal((await order())[0],'ask')
  await page.locator('#fit').focus()
  await page.waitForFunction(()=>document.querySelector('#agentsBody .row').textContent.includes('Build fail'))
  assert.equal(await page.title(),'(1) Vesper Station')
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
    if (mode==='empty') await interactions(page,width<900)
    if (!mode) {
      if (width<900) await page.locator('#agents .tab').click()
      assert.match(await page.locator('#totals').textContent(),/20,437 tokens.*\$1\.37.*Claude only/)
      assert.equal(await page.locator('#agentsBody .row').filter({hasText:'Build star-chart'}).locator('.usage').innerText(),'6,842 tokens · $0.83')
      assert.equal(await page.locator('#agentsBody .row').filter({hasText:'Build orbital-ui'}).locator('.usage').innerText(),'9,316 tokens')
      assert.equal(await page.locator('#agentsBody .chatRow:visible').count(),3)
      assert.equal(await page.locator('#agentsBody .row').filter({hasText:'Build telemetry'}).locator('.chatRow').innerText(),'Clear now')
      assert.equal(await page.locator('#limitsBody .chatProject').textContent(),'orbital-ui')
      const helper=page.locator('#agentsBody .row').filter({hasText:'Indexer'})
      assert.equal(await helper.locator('.sessionMeta').isVisible(),false)
      assert.equal(await helper.locator('.chatRow').isVisible(),false)
      assert.equal(await helper.locator('.data > :visible').count(),2)
      await page.locator('#agentsBody button').filter({hasText:'Build orbital-ui'}).click()
      await page.waitForFunction(()=>!document.getElementById('stop').hidden)
      if (width<900) await page.locator('#code .tab').click()
      await page.locator('.expand').click()
      assert.match(await page.locator('dialog pre').innerText(),/const phi/)
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({state:'hidden'})
      if (width<900) await page.locator('#code .tab').click()
      await page.keyboard.press('Escape')
      await page.keyboard.press('0')
      await page.locator('#mini').click()
      await page.keyboard.press('f')
      assert.equal(await page.locator('#follow').getAttribute('aria-pressed'),'true')
    }
    assert.deepEqual(errors,[])
  } finally { await page.close() }
}
let browser
try {
  browser=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:'chrome'})
  for (const [width,height] of [[1400,900],[600,800]]) {
    for (const mode of ['','busy','empty']) await check(browser,width,height,mode)
  }
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
