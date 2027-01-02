import { W, H, rooms, fixtures } from './station-map.js'
import { elapsed, name, actionFor, agentRank, beamSeconds } from './station-state.js'
import { canvas, lighting, paint, space, fuel, shadow } from './station-light.js'
import { crewSprite, FPS, still, ramps, INK } from './station-sprites.js'
import { propSprite, loop, reactorSprite, gaugeSprite, gaugePoint, gaugeCount, sweepSprite, gaugeRamp, padSprite, beamSprite, beamFrames } from './station-props.js'
import { paintDeck } from './station-deck.js'
export { paint }

const round=Math.round, snap=n=>round(n*2)/2
function rng(seed) {
  return () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}

function broom(ctx,a,m,x,y) {
  // Claude's antenna light follows the head through every pose. Codex has two ear tips.
  const tip=m.glows.find(g=>g[3]===ramps[a.session.trim][3] && g[1]<-20)
  const X=snap(x+(tip?.[0] ?? 7)), Y=snap(y+(tip?.[1] ?? (a.finished?-26:-31)))
  const rect=(u,v,w,h,k)=>{
    ctx.fillStyle=k
    ctx.fillRect(X+u,Y+v,w,h)
  }
  for (let i=0;i<8;i++) rect(i,-i-1,2,3,INK)
  for (let i=0;i<8;i++) rect(i+.5,-i,1,1.5,ramps.brown[4])
  for (let i=0;i<5;i++) rect(-3+i*.5,i-1,4,2,INK)
  for (let i=0;i<4;i++) rect(-2.5+i*.5,i,3,1,ramps.gold[i%2?3:4])
  rect(0,0,2,1.5,ramps.red[3])
}

// The art modules cache by appearance and frame. Give the next poses priority
// over filling the fixture loops. Drop stale predictions when a new draw arrives.
function idleWarmer() {
  const queue=[]
  function add(type,look) {
    for (let i=0;i<loop(type);i++) queue.push(()=>propSprite(type,i,look))
  }
  for (const state of ['on','slow','bad']) add('motor',{state})
  for (const type of new Set(fixtures.map(f=>f.type)))
    if (!['motor','berth','crate','reactor'].includes(type)) add(type)
  for (const tone of ['claude','codex']) add('ship',{fly:true,tone})
  for (const tone of ['claude','codex']) for (const helper of [false,true])
    for (let i=0;i<=beamFrames;i++) queue.push(()=>beamSprite(tone,helper,i))
  let i=0, upcoming=[], scheduled=false
  function warm(deadline) {
    const start=performance.now()
    while ((upcoming.length || i<queue.length) && deadline.timeRemaining()>3 && performance.now()-start<3) {
      const make=upcoming.shift() || queue[i++]
      make()
    }
    scheduled=false
    schedule(upcoming)
  }
  function schedule(next) {
    upcoming=next
    if (!scheduled && (upcoming.length || i<queue.length) && globalThis.requestIdleCallback) {
      scheduled=true
      requestIdleCallback(warm)
    }
  }
  return schedule
}

function drawBeam(ctx,m,x,y,tick) {
  const {beam,tone}=m, {formed,radius,spread}=beam, k=ramps[tone]
  const X=x+m.x, Y=y+m.y, bx=X-beam.x, by=Y-beam.y
  ctx.drawImage(beam.image,bx,by,beam.w,beam.h)
  if (formed===1) ctx.drawImage(m.image,x,y,m.w,m.h)
  else if (formed>0) {
    const cut=snap((m.y+2)*(1-formed))
    const row=round((cut+1)*2)
    function strip(i,j,w,h) {
      ctx.drawImage(m.image,i,j,w,h,x+i/2,y+j/2,w/2,h/2)
    }
    if (row<m.image.height) strip(0,row,m.image.width,m.image.height-row)
    for (let j=Math.max(0,row-6);j<row;j++) {
      for (let i=0;i<m.image.width;i+=2) {
        if ((i/2*5+j*3)%7<j-row+7) strip(i,j,Math.min(2,m.image.width-i),1)
      }
    }
    ctx.globalAlpha=.85
    ctx.fillStyle=k[5]
    ctx.fillRect(X-radius,Y+(cut-m.y),radius*2,.5)
    ctx.globalAlpha=1
  }
  ctx.drawImage(beam.front,bx,by,beam.w,beam.h)
  for (let i=0;i<6;i++) {
    const u=((tick+i*7)%24+24)%24/24
    ctx.globalAlpha=spread*Math.min(1,u*6,(1-u)*5)
    ctx.fillStyle=k[i%3+3]
    const size=i%2?.5:1
    ctx.fillRect(X+snap(((i*13%17)/8-1)*radius),Y-snap(u*beam.y*.8),size,size)
  }
  ctx.globalAlpha=1
}

const shorten = (text,n) => text.length>n ? text.slice(0,n-1)+'…' : text
function speech(message) {
  const text=message.trim().replace(/\s+/g,' ')
  if (text.length<=28) return text
  const split=text.lastIndexOf(' ',28)
  const at=split>12 ? split : 28
  return text.slice(0,at)+'\n'+shorten(text.slice(at).trim(),28)
}
function label(ctx,x,y,text,k,size=12,taken,kind) {
  ctx.font = 'bold '+size+'px Consolas, monospace'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  const lines=text.split('\n')
  const w=Math.ceil(Math.max(...lines.map(line=>ctx.measureText(line).width)))+14
  const h=(size+2)*lines.length+6
  if (kind==='focus') {
    x=Math.max(w/2,Math.min(ctx.canvas.width-w/2,x))
    y=Math.max(h/2,Math.min(ctx.canvas.height-h/2,y))
  } else if (kind==='speech') {
    x=Math.max(w/2,Math.min(ctx.canvas.width-w/2,x))
    y-=h/2
    // Move upward past obstacles in order, so we never cross back into a room label.
    taken.sort((a,b)=>b.y-a.y)
  }
  if (kind && kind!=='focus') for (const b of taken) {
    if (Math.abs(x-b.x)>=(w+b.w)/2+2 || Math.abs(y-b.y)>=(h+b.h)/2+2) continue
    if (kind==='name') return
    y=b.y-(h+b.h)/2-3
  }
  taken?.push({x,y,w,h})
  ctx.fillStyle = '#09141ef5'
  ctx.fillRect(round(x-w/2),round(y-h/2),w,h)
  ctx.fillStyle = k
  ctx.fillRect(round(x-w/2),round(y-h/2),3,h)
  lines.forEach((line,i)=>ctx.fillText(line,round(x)+1,round(y-h/2)+size/2+5+i*(size+2)))
}

// Rasterize the tubes at screen resolution. Only rebuild a sign when its
// lettering, hue or zoom tier changes, never blur the final text layer.
function sign(ctx,state,x,y,size,text,low,taken) {
  const k=state.lights.k, key=[text,k,size,low].join('/')
  if (state.sign?.key!==key) {
    const font='bold '+size+'px Consolas, monospace'
    ctx.font=font
    const half=Math.ceil(ctx.measureText(text).width/2)+12
    const face=canvas(half*2,24), f=face.getContext('2d')
    f.fillStyle='#050b18'
    f.fillRect(0,0,half*2,24)
    f.fillStyle=k
    f.globalAlpha=.46
    for (const end of [2,2*half-4]) f.fillRect(end,5,2,14)
    f.font=font
    f.textAlign='center'
    f.textBaseline='middle'
    f.globalAlpha=.86
    f.fillStyle=k==='#ff564e'?'#ffab9e':k
    f.fillText(text,half,13)
    const tubes=canvas(half*2+20,44), g=tubes.getContext('2d')
    g.font=font
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillStyle=g.shadowColor=k
    if (!low) g.shadowBlur=6
    for (const end of [12,2*half+6]) {
      g.fillRect(end,15,2,14)
      for (const dy of [13,29]) g.fillRect(end===12?end+2:end-9,dy,9,2)
    }
    g.fillText(text,half+10,23)
    g.shadowBlur=0
    g.fillStyle='#fff'
    g.globalAlpha=.35
    g.fillText(text,half+10,23)
    state.sign={key,half,face,tubes}
  }
  const {half,face,tubes}=state.sign
  taken.push({x,y,w:half*2,h:24})
  ctx.drawImage(face,x-half,y-12)
  ctx.globalAlpha=state.tube
  ctx.drawImage(tubes,x-half-10,y-22)
  ctx.globalAlpha=1
}

export function renderer(screen) {
  const ctx=screen.getContext('2d',{alpha:false}), deck=paintDeck()
  const background=space(rng(172)), light=lighting(deck)
  // Agents and pads go by id: hiding names replaces their objects on every update.
  const poses=new Map(), last=new Map()
  const box=(x,y,w,h,k)=>{
    ctx.fillStyle=k
    ctx.fillRect(round(x),round(y),w,h)
  }
  let first=true
  const warm=idleWarmer()
  return (world,cam,now,reduce,follow,hover,selected,fitScale,low=false) => {
    const {width:w,height:h}=screen, z=cam.z, t=reduce?0:now%3600000
    const ox=round(w/2-cam.x*z), oy=round(h/2-cam.y*z)
    const visible=(x,y,r=40)=> x*z+ox>=-r*z && x*z+ox<=w+r*z && y*z+oy>=-r*z && y*z+oy<=h+r*z
    const crew=[...world.crew.values()].sort((a,b)=>a.y-b.y)
    const jobs=world.machines, motors=new Map(jobs.map(p=>[p.motor,p]))
    const gauge=fuel(world.limits), tick=Math.floor(t*FPS/1000)
    const sprites=[], robots=[], upcoming=[]
    const visibleRobot=(x,y,beam)=>visible(x,y,55) || beam && visible(x,y-45,45)
    let spent=0, pending=false
    function place(owner,x,y,make,agent,beam=false) {
      if (!visibleRobot(x,y,beam)) return
      let m=last.get(owner)
      // A single rasterization cannot be split. Leave 1.5 ms for the last one.
      if (first || spent<2.5) {
        const start=performance.now()
        m=make()
        spent+=performance.now()-start
        last.set(owner,m)
      } else {
        pending=true
        if (!beam && m?.beam) m=m.body
        else if (beam && !m?.beam) m=undefined
      }
      if (m) sprites.push({m,x:snap(x-m.x),y:snap(y-m.y),agent})
    }
    for (const [i,f] of fixtures.entries()) {
      const {type,x,y}=f, n=reduce?0:tick+i*7
      if (type==='reactor') continue // drawn among the robots
      if (type==='berth') {
        const u=reduce?1:(now-world.launch)/1800
        if (u>=1) place(f,x,y,()=>propSprite('ship'))
        else if (u<.7) place(f,x,y-220*u*u,()=>propSprite('ship',n,{fly:true,tone:world.launchTone}))
      } else if (type==='motor') {
        const p=motors.get(f)
        const state=!p?'idle':p.error?'bad':world.slow(p,now)?'slow':'on'
        place(f,x,y,()=>propSprite(type,p?n:0,{state}))
      } else if (type==='crate') {
        place(f,x,y,()=>propSprite(type,0,{v:i%2}))
      } else {
        if (type==='cards') for (const p of rooms.lounge.spots)
          place(p,p.x,p.y-1,()=>propSprite('stool'))
        place(f,x,y,()=>propSprite(type,n))
      }
    }
    const {x:cx,y:cy}=rooms.core.reactor, tone=gaugeRamp[gauge.color] || 'steel'
    place('gauge',cx,cy,()=>gaugeSprite(gauge.used,tone))
    if (!reduce && gaugeCount(gauge.used)>1) {
      const [x,y]=gaugePoint(tick/2%gaugeCount(gauge.used)|0)
      place('sweep',cx+x,cy+y,()=>sweepSprite(tone))
    }
    for (const s of world.sessions.values()) {
      const {x,y}=s.pad, lit=crew.some(a=>a.x===x && a.y===y && (reduce || !a.flight))
      place('pad:'+s.s,x,y,()=>padSprite(s.trim,lit,lit?tick:0))
    }
    // The reactor is tall: robots behind it come first, robots in front after.
    let standing=false
    function reactor() {
      standing=true
      place(rooms.core,cx,cy,()=>reactorSprite(tone,tick))
      if (!reduce && visible(cx,cy)) upcoming.push(()=>reactorSprite(tone,tick+1))
    }
    const actors=reduce || !world.departures.length ? crew : crew.concat(world.departures).sort((a,b)=>a.y-b.y)
    const drawn=new Set()
    for (const a of actors) {
      if (!standing && a.y>cy) reactor()
      const departed=a.departedAt!=null, beam=!reduce && a.flight>0
      if (!visibleRobot(a.x,a.y,beam) || reduce && a.beamOut) continue
      const owner=departed?'departure:'+a.departedAt+':'+a.id:a.id
      drawn.add(owner)
      let pose=poses.get(owner)
      if (!pose) {
        let hash=0
        for (const ch of a.id) hash=(31*hash+ch.charCodeAt(0))>>>0
        const prior=departed ? poses.get(a.id) : undefined
        pose={offset:(hash%37)/10,priorAction:prior?.action,priorFrame:prior?.frame}
        poses.set(owner,pose)
      }
      const action=reduce && a.flight && a.path.length ? 'think' : actionFor(a)
      if (action!==pose.action || now<pose.start || beam && !a.beamOut) {
        pose.start=now
        pose.action=action
      }
      if (!beam) robots.push(a)
      const {tool,trim,number}=a.session
      const frame=departed && pose.priorAction===action ? pose.priorFrame :
        reduce?still[action]:action==='run'?a.step/4.5:action==='cheer'?a.cheer*FPS:
        a.beamOut ? pose.offset :
        (now-pose.start)*FPS/1000+pose.offset
      pose.frame=frame
      const helper=a.ag!=null, tone=tool==='codex'?'codex':'claude'
      const look={kind:helper?'helper':tone,tone,trim,num:number,rank:agentRank(a)}
      const robot=()=>crewSprite(look,action,frame,a.dir)
      if (beam) {
        const p=a.flight/beamSeconds, f=round((a.beamOut?p:1-p)*beamFrames)
        place(owner,a.x,a.y,()=>{
          const body=robot(), effect=beamSprite(tone,helper,f)
          return {...body,body,beam:effect,tone,glows:effect.formed===1?effect.glows.concat(body.glows):effect.glows}
        },a,true)
      } else {
        place(owner,a.x,a.y,robot,a)
        if (!reduce) upcoming.push(()=>crewSprite(look,action,frame+1,a.dir))
      }
    }
    if (!standing) reactor()
    if (poses.size>2*crew.length+20) {
      for (const id of poses.keys()) if (!world.crew.has(id) && !drawn.has(id)) { poses.delete(id); last.delete(id) }
      for (const key of last.keys()) if (typeof key==='string' && !['gauge','sweep'].includes(key) && !poses.has(key)) last.delete(key)
    }
    warm(upcoming)
    first=false
    ctx.imageSmoothingEnabled=false
    background(ctx,ox,oy,t,low)
    ctx.save()
    ctx.translate(ox,oy)
    ctx.scale(z,z)
    ctx.imageSmoothingEnabled=z<2
    if (z<2) ctx.imageSmoothingQuality='medium'
    ctx.drawImage(deck,0,0,W,H)
    const frame=light.prepare(ctx,world,crew,jobs,now,low,reduce,sprites,gauge)
    if (now<world.clashUntil) {
      const {x,y,w}=rooms.forge
      ctx.shadowColor='#ff5d32'
      ctx.shadowBlur=14
      box(x+w/2-9,y+14,18,2,'#ff5935')
      ctx.shadowBlur=0
    }
    for (const {x,y,color} of frame.pulses) {
      box(x-2,y-2,5,5,color)
      box(x-1,y-1,3,3,'#fffddf')
    }
    for (const {m,x,y,agent} of sprites) {
      if (agent) shadow(ctx,agent,!m.beam && agent.id===follow,m.beam?.formed)
      if (m.beam) { drawBeam(ctx,m,x,y,tick); continue }
      ctx.drawImage(m.image,x,y,m.w,m.h)
      if (agent && agent.ag==null && agent.session.advice?.level===2) broom(ctx,agent,m,x+m.x,y+m.y)
    }
    light.finish(ctx,frame,t,low,reduce)
    ctx.restore()
    const taken=[]
    for (const state of frame.states) {
      const r=state.r
      const x=round(ox+z*(r.x+r.w/2)), y=round(oy+z*(r.y+2))
      if (x<-80 || x>w+80 || y<-15 || y>h+15) continue
      sign(ctx,state,x,y,z>2?16:14,r.name.toUpperCase()+(r===rooms.core?' '+gauge.text:''),low,taken)
    }
    for (const p of jobs) {
      if (!visible(p.motor.x,p.motor.y,55)) continue
      const count = Math.floor((z*32-2)/7.3)
      const x=round(ox+p.motor.x*z), y=round(oy+(p.motor.y-4)*z)
      const color=p.error?'#ffa18a':'#ffe2ae'
      if (count<5) {
        if (p===(hover?.motor ? hover : selected)) label(ctx,x,y-18,shorten(p.label,24),color)
        continue
      }
      const str=shorten(p.label,count)
      const time=elapsed((p.end??now)-p.t).replace('m ',':').replace(/(\d+:\d+)s/,'$1')
      ctx.font='bold 12px Consolas, monospace'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      for (const [s,dy,k] of [[str,-1,color],[time,1,p.error?color:'#c0ffab']]) {
        const py=y+dy*round(16*z-7)
        box(x-Math.floor(15*z),py-6,Math.floor(30*z),13,'#07121cef')
        ctx.fillStyle=k
        ctx.fillText(s,x,py+1)
      }
    }
    for (const a of robots) {
      const x=ox+a.x*z, y=oy+(a.y-34)*z
      if (a.ask) label(ctx,x,y,'NEEDS YOU','#ffca65',12,taken)
      if (now<a.speechUntil) label(ctx,x,y-4,speech(a.message),'#e3f5ed',12,taken,'speech')
    }
    // Someone repairing a motor stands in front of its readout, and someone who
    // needs the user in front of the Lounge sign.
    ctx.imageSmoothingEnabled=z<2
    for (const {m,x,y,agent} of sprites) if (!m.beam && (agent?.room===rooms.engine || agent?.ask))
      ctx.drawImage(m.image,ox+x*z,oy+y*z,m.w*z,m.h*z)
    const priority=a=>a===hover || a.id===follow
    for (const a of robots.sort((a,b)=>priority(b)-priority(a))) {
      if (!priority(a) && z<2.2*fitScale) continue
      const text=a.ag==null ? a.session.project : name(a)
      label(ctx,ox+a.x*z,oy+a.y*z+14,shorten(text,24),paint(a),12,taken,a===hover?'focus':'name')
    }
    return pending
  }
}
