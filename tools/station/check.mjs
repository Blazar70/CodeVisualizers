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
  if (!/^station(?:-[a-z]+)?\.(html|js)$/.test(name) || !existsSync(join(root,name))) {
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
    if (!mode) {
      if (width<900) await page.locator('#agents .tab').click()
      await page.locator('#agentsBody button').nth(1).click()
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
