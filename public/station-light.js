import { W,H,rooms,fixtures,links } from './station-map.js'
import { needsUser } from './station-state.js'

const round=Math.round, all=Object.values(rooms)
export const paint = a => a.session.tool === 'codex' ? '#52eaff' : '#ff896e'
export function fuel(limits) {
  let used=-1, title='No usage data'
  for (const [who,limit] of limits) for (const period of ['five','week']) {
    const value=limit[period]?.used
    if (!Number.isFinite(value) || value<=used) continue
    used=value
    title=(who==='claude'?'Claude':'Codex')+' '+(period==='five'?'5-hour':'weekly')+' limit'
  }
  const color=used<0?'#94b8ca':used>=90?'#ff564e':used>=70?'#ffbe47':'#64ff96'
  const text=used<0?'—':Math.floor(used)+'%'
  return {used,color,text,title:used<0?title:title+' · '+text+' used'}
}

// Sample frame work, excluding time spent waiting for the next animation frame.
export function frameMeter() {
  let since, samples=[]
  return (stamp,work)=>{
    if (stamp==null) { since=undefined; samples=[]; return false }
    since ??= stamp
    samples.push(work)
    if (stamp-since<5000) return false
    samples.sort((a,b)=>a-b)
    const mid=samples.length>>1, median=(samples[mid]+samples[(samples.length-1)>>1])/2
    samples=[]
    since=stamp
    return median>12
  }
}

export function canvas(w,h) {
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  return c
}
const pools=new Map()
function pool(ctx,x,y,r,k,alpha,ry=r) {
  if (!pools.has(k)) {
    const img=canvas(96,96), g=img.getContext('2d')
    const halo=g.createRadialGradient(48,48,0,48,48,48)
    for (const [d,a] of [[0,'ff'],[.22,'bc'],[.55,'49'],[1,'00']]) halo.addColorStop(d,k+a)
    g.fillStyle=halo
    g.fillRect(0,0,96,96)
    pools.set(k,img)
  }
  ctx.globalAlpha=alpha
  ctx.drawImage(pools.get(k),round(x-r),round(y-ry),2*r,2*ry)
  ctx.globalAlpha=1
}
// Two cached planes behind the station. Stars wrap at the edges of a tile.
export function space(rand) {
  const stars=canvas(1024,896), sky=stars.getContext('2d')
  for (let i=0;i<650;i++) {
    const x=round(rand()*1024), y=round(rand()*896), a=rand()
    sky.fillStyle=a>.9?'#d6dcff':a>.65?'#696789':'#30334c'
    sky.fillRect(x,y,a>.93?2:1,1)
    if (a>.985) { sky.fillRect(x,y-1,1,3); pool(sky,x,y,6,'#70eaff',.3) }
  }
  const mist=canvas(384,256), m=mist.getContext('2d')
  m.globalCompositeOperation='lighter'
  for (let i=0;i<52;i++) {
    const x=rand()*312+36, y=192-x*.36+rand()*46
    pool(m,x,y,40+rand()*42,i%2?'#482460':'#154376',.14,15+rand()*44)
  }
  const planet=canvas(168,168), p=planet.getContext('2d')
  pool(p,84,84,84,'#548ce7',.47)
  for (let y=-62;y<=62;y++) {
    const d=round(Math.sqrt(62*62-y*y))
    p.fillStyle='#10142c'
    p.fillRect(84-d,84+y,2*d+1,1)
    const arc=round(d*(.23-.15*y/62))
    for (const [f,k] of [[1,'#222f50'],[.66,'#304e71'],[.26,'#5585a4'],[.08,'#9bc9dd']]) {
      p.fillStyle=k
      p.fillRect(84-d,84+y,round(arc*f)+1,1)
    }
  }
  return (ctx,ox,oy,t,low)=>{
    const {width:w,height:h}=ctx.canvas
    ctx.fillStyle='#060916'
    ctx.fillRect(0,0,w,h)
    if (!low) {
      ctx.drawImage(mist,round(-w*.15+ox*.045+30*Math.sin(t/31000)),round(-h*.15+oy*.045),round(w*1.3),round(h*1.3))
    }
    const x0=round((ox*.08+(low?0:t*.0005))%1024), y0=round(oy*.08%896)
    for (let x=x0>0?x0-1024:x0;x<w;x+=1024) for (let y=y0>0?y0-896:y0;y<h;y+=896)
      ctx.drawImage(stars,x,y)
    if (!low) ctx.drawImage(planet,round(w*.83+ox*.14+12*Math.sin(t/49000)),round(h*.81+oy*.14))
  }
}
const inside=(r,x,y)=>x>=r.x && x<r.x+r.w && y>=r.y && y<r.y+r.h
const strong=fixtures.filter(f=>!['motor','crate','cards'].includes(f.type))
const core={x:336,y:234}, lamps=[...strong,core]
for (const r of all) for (const dx of [16,r.w-16]) for (const dy of [20,r.h-10])
  lamps.push({x:r.x+dx,y:r.y+dy})

function floor(ctx,a,r,full,jobs) {
  const x=round(a.x), y=round(a.y)
  let dx=0,dy=0, nearest=Infinity
  function consider(p) {
    const u=x-p.x, v=y-p.y+6, d=u*u+v*v
    if (d && d<nearest) { nearest=d; dx=u; dy=v }
  }
  lamps.forEach(consider)
  for (const p of jobs) consider(p.motor)
  const scale=9/Math.sqrt(nearest)
  pool(ctx,x+dx*scale,y+dy*scale,16,'#010414',.94,6)
  if (!full || !r || x<r.x+16 || x>r.x+r.w-16 || y<r.y+21) return
  const depth=Math.min(20,r.y+r.h-10-y)
  if (depth<4) return
  ctx.fillStyle=paint(a)
  for (let i=0;i<depth-2;i+=3) {
    ctx.globalAlpha=.24*(1-i/depth)
    ctx.fillRect(x-6+i%2,y+2+i,12,2)
  }
  ctx.globalAlpha=1
}

// Quarter-size light maps. Cache each room's lamps separately so a fade only
// changes the mix. The bright pass holds emitters only, never a copy of the scene.
function layer() {
  const ctx=canvas(W/4,H/4).getContext('2d')
  ctx.scale(.25,.25)
  return ctx
}
function roomLights(r,k) {
  const map=layer(), bright=layer(), {x,y,w,h}=r, cx=x+w/2
  map.globalCompositeOperation=bright.globalCompositeOperation='lighter'
  function source(x,y,radius,power,width=6,height=3) {
    pool(map,x,y,radius,k,power)
    bright.fillStyle=k
    bright.fillRect(x-width/2,y-height/2,width,height)
  }
  pool(map,cx,y+h*.54,w*.69,k,.36,h*.72)
  pool(map,cx,y+h*.54,w*.69,'#d6e3ff',.22,h*.72)
  source(cx,y+4,64,.65,r.name.length*6+16,5)
  for (let i=x+16;i<x+w-13;i+=48) {
    source(i,y+20,34,.67,11)
    source(i,y+h-9,27,.52,8)
  }
  for (const side of [x+5,x+w-6]) {
    for (let j=y+21;j<y+h-13;j+=24) source(side,j,22,.48,3,6)
  }
  for (const f of strong) if (f.room===r) {
    const forge=f.type==='anvil', screen=f.type==='scope'||f.type==='rack'
    source(f.x,f.y-9,forge?47:37,forge?1.5:1,screen?32:12,forge?9:5)
  }
  if (r===rooms.core) {
    pool(map,core.x,core.y,86,k,1.25)
    for (const side of [-1,1]) source(core.x+side*36,240,26,.65,6,17)
  }
  if (r===rooms.lounge) for (const dx of [-80,80]) source(cx+dx,y+78,49,1,4,38)
  if (r===rooms.hangar) for (const dx of [-31,31]) source(cx+dx,y+61,49,1,4,60)
  return {map:map.canvas,bright:bright.canvas,k}
}
export function lighting(deck) {
  const base=layer(), map=layer(), bright=layer(), glow=layer()
  const states=all.map(r=>({r,level:0,entered:-Infinity,lights:null}))
  let previous, cacheKey
  const mask=layer()
  mask.drawImage(deck,0,0)
  function prepare(ctx,world,crew,jobs,now,low,reduce,ships) {
    const gauge=fuel(world.limits), full=!low, animate=full && !reduce
    const dt=Math.min(1,Math.max(0,(now-previous)/1000))
    const initial=previous==null
    previous=now
    const present=new Set(), location=new Map()
    for (const a of crew) if (!a.flight) {
      const r=all.find(r=>inside(r,a.x,a.y))
      location.set(a,r)
      if (r) present.add(r)
    }
    if (jobs.length) present.add(rooms.engine)
    const attention=crew.some(needsUser)
    let key=[low,gauge.color,attention,...jobs.map(p=>p.motor.x+','+p.motor.y+','+p.error)].join(':')
    for (const s of states) {
      const busy=present.has(s.r), k=s.r===rooms.core?gauge.color:s.r.color
      if (busy && !s.busy && !initial && animate && now-s.entered>1000) s.entered=now
      s.busy=busy
      const step=initial || !animate ? 1 : dt
      s.level=busy ? Math.min(1,s.level+step) : Math.max(0,s.level-step)
      s.tube=animate && now-s.entered<280 ? (now-s.entered<115?1:.16) : s.level
      if (s.lights?.k!==k) s.lights=roomLights(s.r,k)
      key+='|'+round(s.level*32)
    }
    // Settled robots stay in the cached mix while other robots cross the deck.
    if (full) for (const a of location.keys()) if (!a.path.length)
      key+='|'+a.x+','+a.y+paint(a)
    function robotLight(layer,a) {
      pool(layer,a.x,a.y-12,42,paint(a),1)
      pool(layer,a.x,a.y-18,28,'#ffefdc',.72)
    }
    const changed=key!==cacheKey
    if (changed) {
      cacheKey=key
      base.globalCompositeOperation='source-over'
      base.fillStyle='#475370'
      base.fillRect(0,0,W,H)
      base.globalCompositeOperation='lighter'
      bright.clearRect(0,0,W,H)
      bright.globalCompositeOperation='lighter'
      for (const {lights,level} of states) {
        base.globalAlpha=.26+.74*level
        base.drawImage(lights.map,0,0,W,H)
        if (full) {
          bright.globalAlpha=.22+.78*level
          bright.drawImage(lights.bright,0,0,W,H)
        }
      }
      base.globalAlpha=bright.globalAlpha=1
      for (const l of links) pool(base,l.x+(l.vertical?0:l.length/2),l.y+(l.vertical?l.length/2:0),43,'#94cce9',.46)
      for (const {motor:{x,y},error} of jobs) {
        const k=error?'#ff2217':rooms.engine.color
        pool(base,x,y-4,error?54:24,k,error?1:.88)
        if (full) pool(bright,x,y-4,error?32:12,k,error?.48:.55)
      }
      if (attention) pool(base,336,379,55,'#ffad21',1)
      if (full) {
        for (const a of location.keys()) if (!a.path.length) robotLight(base,a)
        glow.clearRect(0,0,W,H)
        glow.filter='blur(1.6px)'
        glow.drawImage(bright.canvas,0,0,W,H)
        glow.filter='none'
      }
    }
    if (full || changed) {
      map.globalCompositeOperation='source-over'
      map.drawImage(base.canvas,0,0,W,H)
      map.globalCompositeOperation='lighter'
    }
    if (full) for (const {r,lights,level} of states) {
      ctx.fillStyle=lights.k
      for (let x=r.x+16;x<r.x+r.w-13;x+=48) {
        ctx.globalAlpha=.07+level*.12
        ctx.fillRect(x-3,r.y+24,6,13)
        ctx.fillRect(x-2,r.y+37,2,7)
      }
      ctx.globalAlpha=1
    }
    const highlights=[]
    function emit(x,y,r,k,power) {
      if (full) {
        pool(map,x,y,r,k,power)
        highlights.push([x,y,r*.64,k,power*.45])
      }
    }
    for (const [a,r] of location) {
      floor(ctx,a,r,full,jobs)
      if (full && a.path.length) robotLight(map,a)
      if (!a.path.length && a.room===rooms.forge && !a.ask)
        emit(a.x+10,a.y-20,36,'#ff9d32',animate?.3+.7*(1-now%800/800)**4:.42)
    }
    for (const {x,y,k} of ships) for (const d of [-18,18]) emit(x+d,y+18,28,k,1)
    const pulses=[]
    if (!reduce) for (const {link:l,color,start} of world.pulses) {
      if (!l) continue
      const u=(now-start)/880, d=round((l.a==='core'?u:1-u)*l.length)
      const x=l.x+(l.vertical?10:d), y=l.y+(l.vertical?d:10)
      emit(x,y,39,color,1)
      pulses.push({x,y,color})
    }
    const green=reduce?0:Math.max(0,1-(now-world.passed)/720)
    if (green) emit(576,340,130,'#39ff87',green)
    const beacon=attention ? 336+(animate?round(70*Math.sin(now/860)):0) : null
    if (beacon) emit(beacon,395,51,'#ffb422',.92)
    if (full || changed) {
      map.globalCompositeOperation='destination-in'
      map.drawImage(mask.canvas,0,0,W,H)
    }
    return {gauge,states,pulses,green,highlights,beacon}
  }
  function finish(ctx,frame,jobs,ships,t,low,reduce) {
    ctx.save()
    ctx.imageSmoothingEnabled=true
    ctx.globalCompositeOperation='multiply'
    ctx.drawImage(map.canvas,0,0,W,H)
    ctx.globalCompositeOperation='lighter'
    if (frame.beacon) {
      ctx.fillStyle='#ffb22d'
      ctx.fillRect(331,368,10,3)
      if (!low) {
        ctx.fillStyle='#ffb22d21'
        for (let i=0;i<32;i++) {
          const x=336+round((frame.beacon-336)*i/32), half=3+(i>>2)
          ctx.fillRect(x-half,371+i,half*2,1)
        }
      }
    }
    if (!low) {
      ctx.drawImage(glow.canvas,0,0,W,H)
      for (const args of frame.highlights) pool(ctx,...args)
      for (const x of [300,372]) pool(ctx,x,240,24,frame.gauge.color,.5,2)
      for (const {x,y,k} of ships) for (const d of [-18,18]) pool(ctx,x+d,y+18,24,k,.6,2)
      if (!reduce) {
        for (let i=0;i<5;i++) {
          const f=(t/3700+i*.2)%1
          pool(ctx,495+40*i+5*Math.sin(6*f),399-78*f,10,'#a2c7d9',.15*Math.sin(f*Math.PI),20)
        }
        for (const {r,level} of states) {
          if (!level) continue
          for (let i=0;i<9;i++) {
            ctx.fillStyle='#fff7cb66'
            ctx.fillRect(r.x+round(19+i*16+Math.sin(i+t/2400)*5),r.y+25+round((i*27+t/180)%42),1,1)
          }
        }
        const dx=round(t/170%65)
        ctx.fillStyle='#d1fcff48'
        if (dx<10) for (const f of strong) if (f.type==='tank'||f.type==='coil')
          ctx.fillRect(f.x-5+dx,f.y-7,2,8)
      }
    }
    for (const {motor:{x,y},error} of jobs) if (error) pool(ctx,x,y-4,48,'#ff2417',.32)
    if (frame.green) pool(ctx,576,330,130,'#34ff86',frame.green*.4)
    ctx.restore()
  }
  return {prepare,finish}
}
