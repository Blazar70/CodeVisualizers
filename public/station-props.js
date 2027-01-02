// Machines and furniture. The origin is the middle of a fixture's footprint, as in station-map.js.
import { ramps as S, INK, begin, finish, form, inBox, box, oval, poly, limb, slab, fill, line, glow, key, wave, cached, steam, canvas, DPU, FPS } from './station-sprites.js'
import { beamSeconds } from './station-state.js'
const TAU=Math.PI*2, {sin,cos,abs,min,max,floor,hypot,atan2}=Math

function hazard(x,y,w,h=3) {
  form(inBox(x,y,w,h,0),x,y,w,h,S.coal,{flat:1})
  for (let i=0;i<w-1;i+=4.4) poly([[x+i,y+h],[x+i+h*.7,y],[min(x+w,x+i+h*.7+2.2),y],[min(x+w,x+i+2.2),y+h]],S.gold,{flat:3,edge:false,clip:inBox(x,y,w,h,0)})
}
function flame(x,y,w,h,t) {
  const at=(u,v)=>{
    const e=sin(u*Math.PI), z=e*(.66+.2*sin(u*11+t*TAU)+.16*sin(u*23-t*TAU*2))
    return v<z ? v/z+(1-e)*.45 : 9
  }
  for (const [limit,k] of [[2,S.red[3]],[.78,S.gold[2]],[.55,S.gold[4]],[.28,S.gold[5]]])
    form((X,Y)=>at((X-x)/w,(y-Y)/h)<limit,x,y-h,w,h,[k,k,k,k,k,k],{flat:3,edge:false})
}
const plume=t=>{
  for (let i=0;i<7;i++) {
    const u=(t+i/7)%1
    if (u<.86) oval(sin(i*4+u*4)*3,-18-15*u,1.6+u*3.2,1.4+u*2.8,u<.18?S.red:S.dark,{b:.12+(i%2)*.14})
  }
}
const draw={
  rack:{k:.92,frames:24,draw(t,{v=0}) {
    const f=floor(t*24)
    box(-17.5,-25,35,34,1.4,S.dark,{b:.1})
    box(-17.5,-30,35,6.6,1.6,S.steel)
    for (let i=0;i<5;i++) fill(-13.4+i*5.6,-28.2,3.6,1,S.dark[0])
    for (let j=0;j<3;j++) {
      const y=-22+j*8
      box(-15.4,y,30.8,7.2,.8,S.screen)
      for (let i=0;i<6;i++) {
        const x=-14.4+i*4.9, on=(i*3+j*5+v*4+(f>>2))%9
        box(x,y+.9,4.2,5.3,.5,S.blue,{b:on<3?.14:-.08,p:3})
        fill(x+.9,y+1.9,2.3,.8,on<2?'#ffffff':S.blue[4])
        fill(x+.9,y+4.1,.8,.8,(on+f)%4?S.green[4]:S.gold[4])
      }
    }
    box(-15.4,2.6,30.8,4,.6,S.dark)
    for (let i=0;i<9;i++) fill(-13.6+i*3.2,3.8,1.8,1.6,S.dark[0])
    glow(0,-9,24,S.blue[3],.3)
  }},
  anvil:{k:.95,frames:12,draw(t) {
    box(-25,-9,50,18,1.4,S.brown)
    for (const x of [-9,6]) fill(x,-7,.6,9,S.brown[1])
    hazard(-24.4,4,48.8)
    box(-23.8,-34,7,28,1.2,S.steel,{cyl:1})
    for (const y of [-34,-23,-11]) box(-25,y,9.4,2.8,.8,S.steel)
    box(-15,-29,24,29.5,3,S.steel,{b:-.1})
    box(-16,-30.4,26,5,1.6,S.red)
    for (const x of [-13,6.4]) for (const y of [-22.6,-2.6]) fill(x,y,1.1,1.1,S.steel[5])
    form((X,Y)=>((X+3)/8.4)**2+((min(Y,-11)+11)/9)**2<=1,-11.4,-20,16.8,19,S.red,{flat:0})
    flame(-10.6,-1.6,15.2,15.5,t)
    for (let i=0;i<4;i++) fill(-10+i*4.4,-3.4,1,2.4,S.dark[0])
    fill(-11.4,-3.8,16.8,.9,S.dark[3])
    poly([[10.4,-15],[25,-15],[23.4,-11.6],[20.6,-10.6],[21.8,-6.4],[12.6,-6.4],[14,-10.6],[10.8,-12]],S.steel)
    fill(13,-16.2,8,1.4,S.gold[4])
    fill(14.4,-16.2,4.6,.7,'#ffffff')
    glow(17,-16,9,'#ffb040',.5)
    glow(-3,-9,25+sin(t*TAU)*1.5,'#ff8030',.6)
  }},
  motor:{k:.76,frames:10,draw(t,{state='idle'}) {
    const bad=state==='bad', on=state==='on'||state==='slow', a0=on?t*TAU/5:.35
    box(-13.4,-18,26.8,27,2.2,S.dark,{b:.12})
    for (const [x,y] of [[-11.8,-16.6],[10.2,-16.6],[-11.8,5.4],[10.2,5.4]]) { fill(x,y,1.6,1.6,S.steel[4]); fill(x+.8,y+.8,.8,.8,S.dark[0]) }
    oval(0,-5.4,11.2,11.2,S.steel)
    oval(0,-5.4,9.4,9.4,bad?S.red:S.screen,{flat:bad?0:1})
    form((X,Y)=>{
      const d=hypot(X,Y+5.4), q=((atan2(Y+5.4,X)-a0+d*.06)%(TAU/5)+TAU)%(TAU/5)
      return d<8.6 && d>2 && q<.74
    },-9,-14.4,18,18,bad?S.red:on?S.gold:S.steel,{p:1,b:on?.04:-.12})
    if (on) form((X,Y)=>{ // a light arc sells the speed
      const d=hypot(X,Y+5.4), q=((atan2(Y+5.4,X)-a0*5)%TAU+TAU)%TAU
      return d<8.4 && d>7.5 && q<1.3
    },-9,-14.4,18,18,S.gold,{flat:5,edge:false})
    oval(0,-5.4,2.9,2.9,S.steel)
    const k=bad?S.red[3]:state==='slow'?S.gold[2]:on?S.gold[3]:S.dark[3]
    box(-6.4,5.2,12.8,2.8,.8,S.screen)
    fill(-5.4,6,10.8,1.2,k)
    if (on) { fill(-5.4+t*8,6,2.8,1.2,S.gold[5]); glow(0,6,11,k,.4) }
    if (bad) { plume(t); glow(0,-5,18,k,.5) }
  }},
  scope:{k:.98,frames:24,draw(t) {
    box(-24,-5,48,14,1.2,S.steel,{b:-.12})
    box(-25,-8,50,4.2,1,S.steel)
    for (const x of [-21,11]) { box(x,-1.6,10,8,.6,S.dark,{b:.08}); fill(x+3.4,1.4,3.2,.9,S.steel[4]) }
    for (const s of [-1,1]) {
      const x=s*11.6
      box(x-2,-10.4,4,3.4,.4,S.steel)
      box(x-10.6,-24,21.2,14.6,1.8,S.dark,{b:.16})
      box(x-8.8,-22.2,17.6,10.6,1,S.screen,{b:.1})
      if (s<0) {
        for (let i=1;i<4;i++) fill(x-8,-22.4+i*2.7,16,.5,S.screen[3])
        const p=[]
        for (let i=0;i<=16;i+=.5) p.push([x-8+i,-17+sin(i*.95+t*TAU)*4*sin(i*.33+1)])
        line(S.green[4],...p)
      } else for (let i=0;i<4;i++) fill(x-7.4,-20.8+i*2.2,[9,6,12,7,4,10][(i+floor(t*6))%6],.9,(i+floor(t*6))%3?S.blue[4]:S.gold[4])
      fill(x-7.6,-21.4,4,.5,S.screen[5])
      glow(x,-17,13,s<0?S.green[3]:S.blue[3],.35)
    }
    box(-8,-8.6,16,3.2,.6,S.dark,{b:.1})
    for (let i=0;i<7;i++) for (let j=0;j<2;j++) fill(-6.8+i*2,-7.9+j*1.3,1.1,.7,(i*2+j*3+floor(t*24))%11?S.blue[3]:S.blue[5])
    box(18,-11,3.6,3.8,.6,S.red)
  }},
  dish:{k:1,frames:48,draw(t) {
    const a=wave(t), u=(t*3)%1
    box(-13,9,26,8,1.6,S.steel)
    for (let i=0;i<4;i++) fill(-9+i*5,12,2.8,1,i===floor(t*12)%4?S.green[4]:S.dark[2])
    poly([[-3,11],[3,11],[2,-2],[-2,-2]],S.steel)
    limb(-8,11,-1,0,.8,S.dark,{b:.2}); limb(8,11,1,0,.8,S.dark,{b:.2})
    const X=a*2.4
    oval(X,-6,18,14,S.steel)
    oval(X+a*1.4,-7,15.6,11.6,S.dark,{b:.05})
    for (const r of [.38,.7]) form((x,y)=>abs(hypot((x-X-a*1.4)/15.6,(y+7)/11.6)-r)<.045,X-16,-19,32,24,S.dark,{flat:4,edge:false})
    for (let i=0;i<8;i++) line(S.dark[3],[X+a*1.4,-7],[X+a*1.4+15*cos(i*TAU/8),-7+11*sin(i*TAU/8)])
    const fx=X+a*7, fy=-21
    for (const [x,y] of [[-10,-13],[10,-13],[0,3]]) line(S.steel[4],[X+x,y],[fx,fy])
    oval(fx,fy,2.6,2.4,S.red,{b:u<.3?.35:0})
    glow(fx,fy,u<.3?11:5,S.red[3],.6)
    if (u>.1 && u<.8) form((x,y)=>abs(hypot((x-fx),(y-fy)*1.2)-u*13)<.5 && y<fy-abs(x-fx)*.6,fx-14,fy-13,28,14,S.green,{flat:u<.45?4:3,edge:false})
  }},
  tank:{k:.72,frames:24,draw(t,{small}) {
    const r=small?S.green:S.green
    box(-12.4,3,24.8,8,2,S.steel,{cyl:1}); fill(-10.6,8,21.2,1,S.dark[0])
    box(-10,-23,20,27,2,r,{cyl:1,b:-.02})
    for (let i=0;i<9;i++) {
      const u=(t+i*.31)%1, x=sin(i*2.7)*7+sin(u*9+i)*.8, d=.7+(i%3)*.5
      oval(x,2-u*20,d,d,r,{b:.4,edge:false})
    }
    fill(-10,-20+sin(t*TAU)*.5,20,.9,r[5]); form(inBox(-10,-23,20,3,0),-10,-23,20,3,S.screen,{flat:2,edge:false})
    fill(-7.6,-20,1.4,21,'#ffffff'); fill(-5.6,-18,.7,11,r[5]); fill(7.6,-18,.8,18,r[4])
    box(-12,-29,24,7,2.4,S.steel,{cyl:1}); box(-5,-32,10,4,1.2,S.steel,{cyl:1})
    box(-3.4,4.8,6.8,2.6,.5,S.screen); fill(-2.4,5.5,2+floor(t*4)%3*1.4,1.1,r[4])
    glow(0,-9,21,r[3],.45)
  }},
  coil:{k:.8,frames:16,draw(t) {
    box(-13,2,26,8,1.6,S.dark,{b:.12}); hazard(-11,6,22,2.4)
    for (const x of [-7,7]) {
      box(x-3,-16,6,19,1,S.steel,{cyl:1})
      for (let i=0;i<5;i++) box(x-4.6,-13+i*3.2,9.2,2.2,1,S.brown,{cyl:1,b:.1})
      oval(x,-18.6,4.2,3.6,S.steel)
    }
    const f=floor(t*16)
    if (f%8<5) {
      const p=[]
      for (let i=0;i<=6;i++) p.push([-4+i*8/6,-19.4+(i%6?((f*7+i*5)%5-2)*1.3:0)])
      line(S.blue[4],...p.map(([x,y])=>[x,y+.6])); line('#ffffff',...p)
      glow(0,-19,14,S.blue[4],.8)
    } else glow(0,-19,6,S.blue[3],.3)
  }},
  crate:{k:.78,frames:1,draw(t,{v=0}) {
    const k=v%2?S.blue:S.brown
    box(-15,-15,30,9,1.4,k,{b:.16}); box(-15,-7,30,19,1.4,k)
    for (const x of [-7,0,7]) fill(x,-5.6,.7,15.6,k[1])
    for (const y of [-7.4,8.6]) box(-15.6,y,31.2,3.4,.8,S.steel)
    for (const x of [-10.4,10.4]) { box(x-1.8,-15.4,3.6,27.4,.5,S.steel); fill(x-.6,1.4,1.4,1.4,S.dark[0]) }
    box(-5,-3,10,7.4,.8,S.white,{p:5})
    if (v%2) { oval(0,.8,2.4,2.4,S.blue) } else poly([[0,-2],[3,2.8],[-3,2.8]],S.red)
  }},
  bar:{k:1,frames:24,draw(t) {
    // Back shelf with bottles, then the counter.
    box(-23,-22,46,18,1.4,S.brown,{b:-.2})
    box(-21,-20,42,13,.6,S.screen)
    for (const [i,k] of [S.green,S.gold,S.blue,S.pink,S.red,S.lime,S.violet,S.gold,S.blue].entries()) {
      const x=-18+i*4.5
      box(x-1.3,-14.6,2.8,6.6,.8,k); fill(x-.5,-17,1.2,2.6,k[3]); fill(x-.7,-13.4,.7,3.4,'#ffffff')
    }
    const on=floor(t*24)!==9 && floor(t*24)!==11
    box(-9,-28,18,6.4,1.2,S.coal); // a neon cup
    const k=on?S.pink[3]:S.pink[1]
    line(k,[-6,-26.4],[-5,-23.4],[-2,-23.4],[-1,-26.4],[-6,-26.4]); line(k,[1,-23.6],[1,-26.4],[3.4,-26.4]); line(k,[5.4,-23.6],[5.4,-26.4])
    if (on) glow(0,-25,13,S.pink[3],.6)
    box(-24,-6,48,14.5,1.2,S.brown); box(-25,-8,50,4,1.2,S.gold,{b:-.1})
    for (let i=0;i<5;i++) box(-21+i*8.8,-1.6,7,7.4,.6,S.brown,{b:.1})
    box(13,-12.6,4,4.8,.8,S.white); steam(15,-13.6,t*2%1)
    glow(0,-13,20,S.gold[3],.25)
  }},
  jukebox:{k:.92,frames:16,draw(t) {
    form((X,Y)=>Y<12 && Y>-24 && abs(X)<=12 && (Y>-12 || (X/12)**2+((Y+12)/12)**2<=1),-12,-24,24,36,S.violet)
    form((X,Y)=>Y<10 && abs(X)<=9.6 && (Y>-12 || (X/9.6)**2+((Y+12)/9.6)**2<=1),-9.6,-21.6,19.2,31.6,S.gold,{b:.05})
    box(-7.6,-14,15.2,9.4,1.2,S.screen)
    oval(0,-9.4,4,4,S.coal); oval(0,-9.4,1.4,1.4,S.pink)
    const a=t*TAU; line(S.coal[4],[cos(a)*2,-9.4+sin(a)*2],[cos(a)*3.4,-9.4+sin(a)*3.4])
    box(-7.6,-2.6,15.2,11,1,S.coal)
    for (let i=0;i<5;i++) {
      const h=2+abs(sin(t*TAU*(1+i%2)+i*1.9))*6
      fill(-6.4+i*2.7,7.2-h,2,h,[S.pink,S.gold,S.lime,S.blue,S.violet][i][3]); fill(-6.4+i*2.7,7.2-h,2,.7,'#ffffff')
    }
    for (const s of [-1,1]) for (let i=0;i<4;i++) fill(s*10.7-.6,-10+i*4.6,1.3,2.6,(i+floor(t*8))%4===0?'#ffffff':S.pink[3])
    // notes drift up
    for (let i=0;i<2;i++) {
      const u=(t+i*.5)%1, x=(i?9:-9)+sin(u*7)*2, y=-24-u*12
      if (u<.85) { oval(x,y,1.4,1.1,S.pink,{flat:4}); line(S.pink[4],[x+1.2,y],[x+1.2,y-4.4],[x+3,y-3.4]) }
    }
    glow(0,-6,24,S.pink[3],.45)
  }},
  cards:{k:1,frames:1,draw() {
    const oct=(d,dy=0)=>[[-22-d,-16-d+dy],[22+d,-16-d+dy],[32+d,-7+dy],[32+d,7+dy],[22+d,16+d+dy],[-22-d,16+d+dy],[-32-d,7+dy],[-32-d,-7+dy]]
    poly(oct(2,4),S.brown,{b:-.25}); poly(oct(2),S.brown); poly(oct(-1.4),S.gold,{flat:1}); poly(oct(-2.4),S.green,{p:4,b:-.08})
    form((X,Y)=>abs(hypot(X/22,Y/9.6)-1)<.05,-24,-11,48,22,S.green,{flat:4,edge:false})
    for (const [x,y,a,k] of [[-17,-6,-.2,S.red],[-12,-6.6,.05,S.coal],[10,6,.15,S.red],[15,5.6,-.15,S.coal],[-3.4,1,0,S.red],[2.4,1,0,S.coal]]) {
      slab(x,y,5,7,a,S.white,{p:5}); fill(x-1.2,y-1.6,1.6,1.6,k[k===S.red?3:1])
    }
    for (const [x,y,k,n] of [[-22,6,S.red,3],[-18,8,S.blue,2],[20,-7,S.gold,3],[24,-4,S.violet,2],[0,-9,S.gold,2]])
      for (let i=0;i<n;i++) { oval(x,y-i*1.3,2.5,1.7,k); fill(x-.4,y-i*1.3-.6,.9,.7,'#ffffff') }
    glow(0,0,34,'#ffd9a0',.3)
  }},
  stool:{k:1,frames:1,draw() {
    limb(0,3,0,7,1.2,S.steel); oval(0,7.4,4.4,1.7,S.steel,{b:-.1}); oval(0,2.6,6.4,3.6,S.red,{b:-.2}); oval(0,1.2,6.4,3.3,S.red,{b:.05})
  }},
  ship:{k:1.06,frames:6,draw(t,{tone='violet',fly}) {
    const k=S[tone]
    if (fly) for (const s of [-1,1]) {
      const h=9+((floor(t*6)*5+(s>0?2:0))%4)*2.4
      poly([[s*15-3.4,19],[s*15+3.4,19],[s*15,19+h]],S.red,{flat:3,edge:false}); poly([[s*15-2.2,19],[s*15+2.2,19],[s*15,19+h*.66]],S.gold,{flat:4,edge:false})
      glow(s*15,22,16,'#ff9040',.8)
    }
    for (const s of [-1,1]) {
      poly([[s*7,-9],[s*27,9],[s*27,16],[s*7,14]],S.steel,{b:-s*.08})
      poly([[s*18,2],[s*27,9.6],[s*27,16],[s*18,15]],k,{b:-s*.08})
      box(s*15-4,-4,8,23,2.4,S.steel,{cyl:1}); box(s*15-4.4,3,8.8,3.4,.6,k); fill(s*15-3,18,6,1.4,fly?'#ffffff':S.dark[1])
      fill(s*26-.6,8.6,1.4,1.4,s<0?S.red[3]:S.green[3])
    }
    form((X,Y)=>abs(X)<(Y<-8?9.4*Math.sqrt(max(0,1-((Y+8)/17)**2)):9.4-(Y+8)*.09) && Y<19,-9.4,-25,18.8,44,S.white)
    form((X,Y)=>(X/5.4)**2+((Y+11)/8.4)**2<=1,-5.4,-19.4,10.8,16.8,S.blue,{b:-.05})
    fill(-2.8,-16,1.4,6,'#ffffff')
    box(-7.8,1,15.6,3.6,.6,k); fill(-1,7,2,8,S.white[1]); box(-4.6,14,9.2,5.4,1.2,S.dark,{b:.15})
    for (let i=0;i<3;i++) fill(-3+i*2.4,15.6,1.2,2.4,S.dark[0])
  }}
}
export const loop=type=>draw[type].frames
export function propSprite(type,frame=0,look={}) {
  const {k,frames,draw:paint}=draw[type], f=((floor(frame)%frames)+frames)%frames
  return cached(['p',type,f,...Object.values(look)].join(),()=>{
    begin(76,84,38,52,k)
    paint(f/frames,look)
    return finish()
  })
}
// Fuel gauge on the Core's floor: forty segments, clockwise from the top.
export const gaugeRamp={'#64ff96':'green','#ffbe47':'gold','#ff564e':'red'}
const GAUGE=.7
export const gaugeCount=used=>max(0,min(40,floor(used/2.5)))
export const gaugePoint=i=>{ const a=(i+.6)/40*TAU-Math.PI/2; return [cos(a)*38.6*GAUGE,sin(a)*30.9*GAUGE] }
export function gaugeSprite(used,tone='steel') {
  const n=gaugeCount(used)
  return cached(['gauge',n,tone].join(),()=>{
    begin(108,88,54,44,GAUGE)
    const k=S[tone], ring=(a,b,r,o)=>form((X,Y)=>{ const d=hypot(X/a,Y/(a*.8)); return d<=1 && d>b },-a,-a*.8,2*a,1.6*a,r,o)
    ring(50,.88,S.steel); ring(45,.985,S.coal,{flat:0})
    ring(44.4,.74,S.coal,{flat:1})
    for (const on of [true,false]) form((X,Y)=>{
      const d=hypot(X/43,Y/34.4); if (d>.99 || d<.8) return false
      const a=((atan2(Y/.8,X)+Math.PI/2+TAU)%TAU)/TAU*40
      return a<n===on && a%1>.2
    },-43,-34.4,86,69,on?k:S.dark,on?{p:3,b:.12,edge:false}:{flat:2,edge:false})
    ring(33.4,0,S.dark,{p:4,b:-.14})
    // Grille plates under the reactor, lit from below.
    for (let i=0;i<12;i++) {
      const a=i*TAU/12, c=cos(a), s=sin(a)
      line(k[1],[c*20,s*16],[c*31,s*24.8])
      fill(c*29-1,s*23.2-.7,2,1.5,k[3])
    }
    ring(32,.955,k,{flat:2,edge:false}); ring(25,.93,k,{flat:3,edge:false})
    for (const [x,y,r] of [[0,16,20],[-22,0,20],[22,0,20],[0,-12,18]]) glow(x,y,r,k[3],.34)
    return finish()
  })
}
// A bright point that runs along the filled part of the gauge.
export function sweepSprite(tone) {
  return cached('sweep'+tone,()=>{
    begin(12,10,6,5)
    oval(0,0,2.6,2,S[tone],{flat:4,edge:false}); fill(-1,-.5,2,1,'#ffffff')
    glow(0,0,9,S[tone][4],.7)
    return finish(false)
  })
}
// The reactor: an orb of plasma held between three claws, a ring turning round it.
export const REACTOR_FRAMES=24
export function reactorSprite(tone='steel',frame=0) {
  const f=((floor(frame)%REACTOR_FRAMES)+REACTOR_FRAMES)%REACTOR_FRAMES, t=f/REACTOR_FRAMES
  return cached(['reactor',tone,f].join(),()=>{
    begin(64,68,32,54)
    const k=tone==='steel'?[S.dark[0],...S.dark.slice(0,5)]:S[tone], y=-25+wave(t)*1.1, R=11+wave(t,2)*.35
    oval(0,1.6,19,10.4,S.dark,{b:-.1}); oval(0,0,18.4,10,S.steel,{b:-.04}); oval(0,-1.6,14.6,7.8,S.dark)
    oval(0,-3,12.4,6.4,S.steel,{b:.04}); oval(0,-3.8,9.4,4.6,k,{flat:2}); oval(0,-3.8,6.4,3,k,{flat:4,edge:false}); oval(0,-3.8,3.4,1.5,k,{flat:5,edge:false})
    for (let i=0;i<8;i++) { const a=i*TAU/8+.4; fill(cos(a)*16.4-.7,sin(a)*8.6-.6,1.5,1.2,(i+floor(t*16))%4===0?'#ffffff':k[3]) }
    // Light rising from the base to the orb.
    form((X,Y)=>abs(X)<2.2+abs(Y+14)*.24+wave(t,3,Y*.09)*.6,-7,y+R-1,14,-5-(y+R-1),k,{flat:3,edge:false,clip:(X,Y)=>((X*2|0)+(Y*2|0))%2===0})
    form((X,Y)=>abs(X)<1+wave(t,3,Y*.12)*.4,-3,y+R-1,6,-4-(y+R-1),k,{flat:5,edge:false})
    // The rear claw stands behind the orb.
    limb(0,-7,0,-12,1.5,S.steel,{b:-.2})
    const orbit=(front,rx,ry,tilt,at,n)=>{
      for (let i=0;i<72;i++) {
        const a=i/72*TAU; if ((sin(a)>0)!==front) continue
        const u=cos(a)*rx, v=sin(a)*ry, X=u*cos(tilt)-v*sin(tilt), Y=u*sin(tilt)+v*cos(tilt)
        fill(X-.6,y+Y-.6,1.5,1.5,front?S.steel[1]:S.dark[2])
      }
      for (let i=0;i<n;i++) {
        const a=(i/n+t*at)*TAU; if ((sin(a)>0)!==front) continue
        const u=cos(a)*rx, v=sin(a)*ry, X=u*cos(tilt)-v*sin(tilt), Y=u*sin(tilt)+v*cos(tilt)
        oval(X,y+Y,1.9,1.7,k,{flat:4}); fill(X-.5,y+Y-.7,1,1,'#ffffff')
      }
    }
    orbit(false,16.6,4.8,-.32,1,2)
    oval(0,y,R+1.6,R+1.6,k,{flat:2,edge:false}); oval(0,y,R,R,k,{b:.1,edge:false})
    // Plasma bands drift across the orb, brightest in the middle.
    form((X,Y)=>{
      const d=hypot(X,Y-y)/R; if (d>.94) return false
      return sin((Y-y)*.62+sin(X*.34+t*TAU)*1.7+X*.12)>.62
    },-R,y-R,R*2,R*2,k,{flat:4,edge:false})
    oval(-.6,y-.6,R*.56,R*.54,k,{flat:4,edge:false}); oval(-.6,y-.8,R*.36,R*.34,k,{flat:5,edge:false}); if (tone!=='steel') oval(-.6,y-.8,R*.2,R*.19,['#ffffff','#ffffff','#ffffff','#ffffff','#ffffff','#ffffff'],{flat:3,edge:false})
    fill(-6.4,y-7,2.4,1.2,'#ffffff'); fill(-7.6,y-5.4,1.2,2,'#ffffff')
    orbit(true,16.6,4.8,-.32,1,2)
    for (const s of [-1,1]) {
      limb(s*14,-2,s*20,-13,2.5,S.steel,{b:-s*.08}); limb(s*20,-13,s*20.4,-29,2.2,S.steel,{b:-s*.08}); limb(s*20.4,-29,s*13.6,-39,1.8,S.steel,{b:-s*.08})
      oval(s*20,-13,3,3,S.dark,{b:.12}); fill(s*20-.8,-13.8,1.6,1.6,k[4])
      box(s*20.3-2.6,-25,5.2,3,.6,S.gold)
      oval(s*13,-39.6,2.4,2.4,k,{flat:4}); fill(s*13-.6,-40.4,1.2,1.2,'#ffffff')
      // A spark jumps from the tip now and then, left and right in turn.
      const m=(f+(s>0?12:0))%24
      if (m<4) {
        const j=m%2?1.6:-1.6
        line(m%2?'#ffffff':k[5],[s*12.4,-38.6],[s*10+j,-36.4],[s*10.4-j,y-R+1],[s*6,y-R+3])
        glow(s*11,-36,12,k[4],.7)
      }
    }
    for (let i=0;i<6;i++) { // motes
      const u=(t+i/6)%1, X=sin(i*2.4+u*3)*(9+i%3*3)
      if (u<.9) fill(X,-8-38*u,u<.6?1.4:.8,u<.6?1.4:.8,k[u<.5?5:4])
    }
    glow(0,y,40,k[3],.6+wave(t)*.07); glow(0,y,15,k[4],.3); glow(0,-3,20,k[3],.4)
    return finish()
  })
}
export function padSprite(tone,lit,frame=0) {
  const f=((floor(frame)%12)+12)%12
  return cached(['pad',tone,lit,f].join(),()=>{
    begin(50,40,25,28)
    const k=S[tone], disc=(a,r,o,dy=0)=>oval(0,dy,a,a*.58,r,o)
    disc(20,S.steel,{b:-.05},1.4); disc(20,S.steel); disc(16.6,S.coal,{flat:1}); disc(15.4,k,{flat:lit?3:1}); disc(13.4,S.dark,{b:-.1})
    for (let i=0;i<8;i++) { const a=i*TAU/8+.4; fill(cos(a)*18.2-.7,sin(a)*10.6-.5,1.5,1.2,lit&&(i+f)%4===0?'#ffffff':k[lit?4:2]) }
    if (lit) {
      form((X,Y)=>abs(hypot(X/12,Y/7)-(.35+f/12*.6))<.06,-12,-7,24,14,k,{flat:f>8?2:3,edge:false})
      glow(0,-2,24,k[3],.5)
    }
    return finish()
  })
}

export const beamFrames=Math.round(beamSeconds*FPS)
export function beamSprite(tone,helper,frame) {
  return cached(['beam',tone,helper,frame].join(),()=>{
    const p=frame/beamFrames, k=S[tone], height=helper?70:90
    const spread=min(1,p*4,(1-p)*4), ring=min(1,p*6,(1-p)*5)
    const radius=Math.round((1+spread*(helper?8:11))*2)/2, x=21, y=height, w=x*2, h=y+10
    function layer(front) {
      const image=canvas(w*DPU,h*DPU), ctx=image.getContext('2d')
      ctx.scale(DPU,DPU)
      ctx.translate(x,y)
      const rect=(x,y,w,h,color,alpha)=>{
        ctx.globalAlpha=alpha
        ctx.fillStyle=color
        ctx.fillRect(x,y,w,h)
      }
      const edge=-height*max(0,1-p*4)
      for (let dy=-height;dy<edge;dy+=2) {
        const fade=((dy+height)/height)**.65
        if (front) {
          rect(-radius,dy,1,2,k[4],fade*spread*.42)
          rect(radius-1,dy,1,2,k[4],fade*spread*.42)
          rect(-radius+1,dy,max(1,radius*2-2),2,k[3],fade*spread*.09)
        } else {
          rect(-radius,dy,radius*2,2,k[3],fade*spread*.22)
          rect(-radius*.55,dy,radius*1.1,2,k[4],fade*spread*.39)
          rect(-.5,dy,1,2,k[5],fade*min(1,p*12,(1-p)*10)*.78)
        }
      }
      if (!front && ring) {
        const rx=(helper?10:13)+max(0,p-.75)*22, ry=rx*.29
        for (let j=-8;j<=8;j+=.5) for (let i=-20;i<=20;i+=.5) {
          const d=hypot(i/rx,j/ry)
          if (abs(d-1)<.14) rect(i,j,.5,.5,d<1.04?k[5]:k[3],ring*.74)
        }
      }
      return image
    }
    const glows=ring ? [[0,0,helper?19:25,k[3],ring*.8],[0,-height*.28,16,k[4],spread*.28]] : []
    return {image:layer(false),front:layer(true),x,y,w,h,glows,formed:max(0,min(1,(p-.25)*2)),radius,spread}
  })
}
