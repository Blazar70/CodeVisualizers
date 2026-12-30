// Every sprite of the Station, drawn in code: retro 16-bit, two pixels per map unit.
// Forms are lit from the top left and shaded with short colour ramps that shift in hue.
// Robots are small rigs: an action returns a pose for a moment of its loop, robot() draws it.
const TAU=Math.PI*2, {sin,cos,abs,max,min,floor,round,hypot,sign,sqrt,PI}=Math
export const DPU=2, FPS=12
export const INK='#120c28'
const ramp=s=>s.split(' ').map(h=>'#'+h)
export const ramps={
  claude:ramp('56103c a02448 e04840 f88048 fcb470 fff0c0'), codex:ramp('141c68 1c4cac 2088d8 38c8ec 98f4e4 f4fff0'),
  steel:ramp('24264c 48507c 7480a8 a4b4cc d4e4ec ffffff'), dark:ramp('16143c 262858 3c4278 5a649c 8490c0 b8c8e8'),
  brown:ramp('381030 702838 a84838 d87840 f4ac5c fce8a0'), gold:ramp('681c20 b04c18 e88818 fcc430 fcec78 fffff0'),
  blue:ramp('18185c 2838a0 3068dc 48a4f8 90dcfc f0ffff'), green:ramp('0c3048 106858 18a058 58d858 b4f878 f8ffd0'),
  screen:ramp('0a0820 121038 1c1c54 2c3078 4850a4 7c88d0'), white:ramp('505890 8890b8 b8c0d8 dce4ec f8fcfc ffffff'),
  red:ramp('38082c 78103c b82040 f04848 fc9878 ffe8d0'), violet:ramp('28105c 54209c 8840d0 b878f4 dcb4fc fcf0ff'),
  pink:ramp('580c50 a01c70 e04898 fc84b8 fcc0d8 fff0f8'), lime:ramp('183c30 38703c 74a838 b4dc48 e4f88c fcffe0'),
  coal:ramp('080618 141430 24284c 3c4470 6870a0 a8b4d8')
}
// One trim per session. None is close to coral or cyan, the colours of Claude and Codex.
export const trims=['gold','violet','lime','white','pink','coal','green','red']
const S=ramps
const memo={}
const rgb=h=>memo[h]??=0xff000000|parseInt(h.slice(5,7),16)<<16|parseInt(h.slice(3,5),16)<<8|parseInt(h.slice(1,3),16)
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
let G=2, W, H, ax, ay, B, lit, mirror=false
export const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})

// ---- drawing. Coordinates are art units: scale k turns them into map units.
export function begin(w,h,x,y,k=1) {
  G=DPU*k; W=round(w*G); H=round(h*G); ax=x; ay=y
  B=new Uint32Array(W*H); lit=[]
}
export function finish(outline=true) {
  if (outline) {
    const add=[], ink=rgb(INK)
    for (let i=0;i<W*H;i++) if (!B[i] && (i%W && B[i-1] || (i+1)%W && B[i+1] || B[i-W] || B[i+W])) add.push(i)
    for (const i of add) B[i]=ink
  }
  const image=canvas(W,H), k=G/DPU, m=mirror
  if (m) for (let j=0;j<H;j++) B.subarray(j*W,j*W+W).reverse()
  image.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(B.buffer),W,H),0,0)
  return {image,x:m?W/DPU-ax*k:ax*k,y:ay*k,w:W/DPU,h:H/DPU,glows:lit.map(([x,y,r,c,a])=>[(m?-x:x)*k,y*k,r*k,c,a])}
}
export const put=(i,j,k)=>{ if (i>=0 && j>=0 && i<W && j<H) B[j*W+i]=rgb(k) }
export const glow=(x,y,r,k,a)=>lit.push([x,y,r,k,a])
const pow=(a,p)=>a<0?-((-a)**p):a**p
export function form(inside,x,y,w,h,r,{p=1.9,b=0,cyl,flat,dith=.1,clip,edge=true}={}) {
  const e=1/G, j1=min(H-1,floor((y+h+ay)*G)), i0=max(0,floor((x+ax)*G)), i1=min(W-1,floor((x+w+ax)*G))
  for (let j=max(0,floor((y+ay)*G));j<=j1;j++) for (let i=i0;i<=i1;i++) {
    const X=(i+.5)/G-ax, Y=(j+.5)/G-ay
    if (!inside(X,Y) || clip && !clip(X,Y)) continue
    let q=flat
    if (q==null) {
      const l=.5-.36*pow((X-x)/w*2-1,p)-(cyl?0:.42*pow((Y-y)/h*2-1,p))+b+(bayer[(i&3)+(j&3)*4]/16-.5)*dith
      q=max(1,min(4,1+floor(l*4)))
    }
    if (edge && (!inside(X,Y+e) || !inside(X+e,Y))) q=flat!=null?max(0,flat-1):0
    B[j*W+i]=rgb(r[q])
  }
}
export const inBox=(x,y,w,h,r)=>(X,Y)=>{
  if (X<x||Y<y||X>x+w||Y>y+h) return false
  const a=max(x+r-X,X-x-w+r,0), b=max(y+r-Y,Y-y-h+r,0)
  return !a || !b || a*a+b*b<=r*r
}
export const box=(x,y,w,h,r,k,o)=>form(inBox(x,y,w,h,r),x,y,w,h,k,o)
export const oval=(x,y,a,b,k,o)=>form((X,Y)=>((X-x)/a)**2+((Y-y)/b)**2<=1,x-a,y-b,a*2,b*2,k,{p:1.1,...o})
export function poly(pts,k,o) {
  const xs=pts.map(a=>a[0]), ys=pts.map(a=>a[1]), x=min(...xs), y=min(...ys)
  form((X,Y)=>{
    let c=false
    for (let i=0,j=pts.length-1;i<pts.length;j=i++) {
      const [a,b]=pts[i], [d,e]=pts[j]
      if (b>Y!==e>Y && X<(d-a)*(Y-b)/(e-b)+a) c=!c
    }
    return c
  },x,y,max(...xs)-x,max(...ys)-y,k,o)
}
export function limb(x,y,X,Y,r,k,o) {
  const dx=X-x, dy=Y-y, L=dx*dx+dy*dy||1
  form((a,b)=>{ const t=max(0,min(1,((a-x)*dx+(b-y)*dy)/L)); return hypot(a-x-dx*t,b-y-dy*t)<=r },
    min(x,X)-r,min(y,Y)-r,abs(dx)+2*r,abs(dy)+2*r,k,{p:1.3,...o})
}
// A box turned around its own centre.
export function slab(x,y,w,h,a,k,o) {
  const c=cos(a), s=sin(a), at=(u,v)=>[x+u*c-v*s,y+u*s+v*c]
  poly([at(-w/2,-h/2),at(w/2,-h/2),at(w/2,h/2),at(-w/2,h/2)],k,o)
}
export function fill(x,y,w,h,k) {
  const a=round((x+ax)*G), b=round((y+ay)*G), c=max(1,round(w*G)), d=max(1,round(h*G))
  for (let j=0;j<d;j++) for (let i=0;i<c;i++) put(a+i,b+j,k)
}
export function line(k,...p) {
  for (let n=1;n<p.length;n++) {
    const [x,y]=p[n-1], [X,Y]=p[n], m=Math.ceil(max(abs(X-x),abs(Y-y))*G)||1
    for (let i=0;i<=m;i++) put(floor((x+(X-x)*i/m+ax)*G),floor((y+(Y-y)*i/m+ay)*G),k)
  }
}
const digits=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001',
  '111100111001111','111100111101111','111001010010010','111101111101111','111101111001111']
function number(n,x,y,k) {
  const text=String(n), size=text.length>1?1:2, w=text.length*4*size-size
  const X=round((x+ax)*G-w/2), Y=round((y+ay)*G-5*size/2)
  const center=round((x+ax)*G), at=i=>mirror?2*center-i:i // stays readable once the sprite is turned round
  for (const [t,ch] of [...text].entries()) for (let i=0;i<15;i++) if (digits[ch][i]==='1')
    for (let u=0;u<size;u++) for (let v=0;v<size;v++) put(at(X+t*4*size+i%3*size+u),Y+floor(i/3)*size+v,k)
}

// ---- timing. Keys are [time, value]; values ease in and out unless a key says 'in', 'out' or 'snap'.
const eases={io:u=>u*u*(3-2*u),in:u=>u*u*u,out:u=>1-(1-u)**3,lin:u=>u,snap:u=>u<1?0:1}
export function key(t,...list) {
  let i=list.findIndex(k=>k[0]>t)
  if (i<0) return list.at(-1)[1]
  if (!i) return list[0][1]
  const [a,x]=list[i-1], [b,y,ease='io']=list[i], u=eases[ease]((t-a)/(b-a))
  return Array.isArray(x) ? x.map((v,n)=>v+(y[n]-v)*u) : x+(y-x)*u
}
export const wave=(t,n=1,at=0)=>sin(TAU*(t*n+at))
const during=(t,a,b)=>t>=a && t<b
const span=(t,a,b)=>max(0,min(1,(t-a)/(b-a)))

// ---- the rig
const size={claude:{top:-17.5,bw:13.5,hw:22,hh:17},codex:{top:-17.5,bw:13.5,hw:20.5,hh:17},helper:{top:-12.5,bw:11.5,hw:17,hh:13.5}}
function elbow(x,y,X,Y,out,len) {
  const dx=X-x, dy=Y-y, d=max(.1,min(len*2-.1,hypot(dx,dy))), h=sqrt(len*len-d*d/4), n=hypot(dx,dy)||1
  return [(x+X)/2+out*dy/n*h,(y+Y)/2-out*dx/n*h]
}
function robot(kind,p,{trim='gold',num,rank=0}={}) {
  const {top,bw,hw,hh}=size[kind], k=S[kind==='helper'?p.tone||'claude':kind], T=S[trim]
  const cx=kind==='codex', hp=kind==='helper', {view='front',head=view,y=0,x=0,hx=0,hy=0,ant=0,eyes='open',look=[0,0]}=p
  const side=view==='side', back=view==='back', sq=p.sq||0, by=y+sq, tall=top+by, w=(side?bw-2.5:bw)+sq*.7
  for (const f of p.under||[]) f()
  const feet=p.feet||[[-4.1,0],[4.1,0]]
  for (const [n,[fx,lift]] of feet.entries()) {
    const far=side && n===0, hip=side?x*.3:(n?3.2:-3.2)*(hp?.85:1)+x*.5, fy=-lift
    limb(hip,-8.6+by*.8,fx,fy-3.4,1.6,S.steel,{b:far?-.3:-.05})
    const toe=side?1:0
    box(fx-3.4+toe,fy-4.4,7,4.4,2.1,k,{b:far?-.25:0})
    fill(fx-2.6+toe,fy-.9,5.6,.9,S.dark[0])
  }
  const arm=(n,front)=>{
    const s=n?1:-1, X=(side?(n?-.6:1.8):s*(w/2+1.1))+x, Y=tall+3.2, [HX,HY]=p.hands?.[n] || (side?[X+.6,Y+8]:[s*(w/2+2.6)+x,Y+8])
    let hx=HX, hy=HY
    const d=hypot(hx-X,hy-Y)
    const len=hy<Y-6?7.4:5.2 // raised arms telescope past the head
    if (d>len*2) { hx=X+(hx-X)*len*2/d; hy=Y+(hy-Y)*len*2/d }
    const [ex,ey]=elbow(X,Y,hx,hy,side?(p.bend??1):s*(p.bend??1)*(hy<Y-4?-1:1),len), far=side && !front, o={b:far?-.25:0}
    limb(X,Y,ex,ey,1.5,S.steel,{b:far?-.35:-.1})
    limb(ex,ey,hx,hy,1.8,S.white,o)
    oval(X,Y,2.7,2.7,T,o)
    const hold=p.tools?.[n]
    if (hold) hold(hx,hy)
    oval(hx,hy,2.6,2.6,S.white,o)
  }
  // Arms reaching over the furniture in front of a robot seen from behind go below the body.
  if (side) arm(0,false)
  else if (back) { arm(0); arm(1) }
  if (p.tail) for (const [n,[a,b]] of p.tail.entries()) oval(x+a,tall+1.2+b,2-n*.35,1.6-n*.25,T,{b:-.1})
  box(-w/2+1.4+x*.6,-9.4+by*.85,w-2.8,2.8,1,S.dark)
  box(-w/2+x,tall,w,-top-7.6-sq*.4,3.4,k)
  if (back) {
    box(-4.8+x,tall+2,9.6,7.4,1.4,S.dark,{b:.12})
    if (num!=null) number(num,x,tall+5.6,T[4])
  } else if (!side && num!=null) {
    box(-4.2+x,tall+2.2,8.4,7.2,1.6,S.screen,{flat:1})
    number(num,x,tall+5.8,T[4])
  } else if (side && num!=null) number(num,x+2.6,tall+5.8,T[4])
  // Scarf, then head.
  box(-w/2+1+x,tall-.6,w-2,2.8,1.3,T)
  if (side && p.raised) arm(1,true)
  const HX=x*1.35+hx, top2=tall-hh+1.4+hy, turn=head==='side', hback=head==='back'
  const r=hp?6:cx?(turn?4:2.8):7, inner=inBox(-hw/2+HX,top2,hw,hh,r), base=HX+(turn?-3:cx||hp?0:4.6)
  if (cx) {
    for (const s of turn?[-1]:[-1,1]) {
      const X=HX+s*hw/2
      poly([[X-s*5,top2+3],[X-s*.4+ant*.5,top2-5.4],[X+s*1.1,top2+5]],k,{b:-s*.1})
      fill(X-s*.7+ant*.5-.5,top2-5.2,1.3,1.4,T[4])
    }
  } else {
    limb(base,top2+.6,base+ant,top2-4.4,.5,S.steel)
    oval(base+ant*1.25,top2-5.4,1.9,1.9,T,{b:p.beep?.35:0})
    glow(base+ant*1.25,top2-5.4,p.beep?8:5,T[3],p.beep?.7:.35)
    if (!turn) for (const s of [-1,1]) {
      box(HX+s*(hw/2+.6)-1.7,top2+hh*.36,3.4,6.4,1.2,S.steel)
      if (!hp) fill(HX+s*(hw/2+.6)-.5,top2+hh*.36+1.8,1,2.8,T[3])
    }
  }
  box(-hw/2+HX,top2,hw,hh,r,k)
  fill(HX-hw/2+(cx?2.6:4.4),top2+1.6,4.4,1.1,k[5])
  fill(HX-hw/2+(cx?1.8:3),top2+2.7,1.3,1.4,k[5])
  // Rank: one to three bars on the forehead, seen from every side.
  for (let i=0;i<rank;i++) {
    const X=HX+(turn?1.6:0)+(i-(rank-1)/2)*2.6
    fill(X-.95,top2+1,2,3,INK)
    fill(X-.55,top2+1.4,1.2,2.2,i%2?S.gold[4]:S.gold[4])
  }
  if (hback) {
    box(HX-5.4,top2+6,10.8,4.8,1,S.dark)
    for (let i=0;i<4;i++) fill(HX-4+i*2.4,top2+7.2,1,2.4,S.dark[4])
  } else face(kind,HX+(turn?4.4:0),top2,hw,hh,inner,eyes,look,turn)
  if (p.behind) for (const f of p.behind) f()
  if (side) { if (!p.raised) arm(1,true) }
  else if (!back) { arm(0); arm(1) }
  for (const f of p.over||[]) f()
}
function face(kind,vx,top2,hw,hh,inner,eyes,[lx,ly],turn) {
  const eye='#f4ffff', low=S.blue[4], dot=(x,y,w,h,k)=>{ if (inner(x,y) && inner(x+w-.5,y+h-.5)) fill(x,y,w,h,k) }
  if (kind==='helper') {
    const y=top2+hh-6.8
    oval(vx,y,5,4.7,S.steel,{clip:inner})
    oval(vx,y,3.9,3.7,S.screen,{clip:inner,b:-.1})
    if (eyes==='open' || eyes==='wide' || eyes==='focus') {
      const r=eyes==='wide'?2.9:eyes==='focus'?1.8:2.3
      oval(vx+lx*1.2,y+ly*1.1,r,r,S.blue,{b:.22,clip:inner})
      fill(vx+lx*1.2-1.2,y+ly*1.1-1.3,1.2,1.2,'#ffffff')
    } else if (eyes==='happy') for (const [a,b] of [[-2.4,.6],[-1.2,-.7],[0,-1],[1.2,-.7],[2.2,.6]]) fill(vx+a-.5,y+b,1.2,1.2,low)
    else fill(vx-2.3,y+(eyes==='sleep'?1:0),4.6,.8,low)
    glow(vx,y,7,S.blue[3],.3)
    return
  }
  const cx=kind==='codex', vw=hw-4.2, vh=cx?8.6:9.4, vy=top2+hh-vh-2.6
  if (cx) poly([[vx-vw/2,vy],[vx+vw/2,vy],[vx+vw/2-1.4,vy+vh-1.6],[vx+2,vy+vh],[vx-2,vy+vh],[vx-vw/2+1.4,vy+vh-1.6]],S.screen,{clip:inner,b:-.08})
  else box(vx-vw/2,vy,vw,vh,3.6,S.screen,{clip:inner,b:-.08})
  dot(vx-vw/2+2,vy+1,3.4,.6,S.screen[5])
  const tall=cx?3:5, h={open:tall,wide:tall+1.4,focus:cx?2.2:3.2,blink:.8,sleep:.8}[eyes]
  for (const s of [-1,1]) {
    const X=vx+s*(cx?4.2:3.6)+lx*1.7+(turn?.6:0), Y=vy+vh/2+ly*1.4-(cx?.4:0), w=cx?4.4:2.9
    if (eyes==='happy') {
      dot(X-2.2,Y+.4,1.3,1.4,eye); dot(X-1,Y-1,2,1.3,eye); dot(X+.9,Y+.4,1.3,1.4,eye)
      continue
    }
    const at=Y-h/2+(eyes==='sleep'?1.6:0)
    if (cx && h>1) for (let i=0;i<4;i++) dot(X-w/2+i*1.1,at+(s<0?i:3-i)*.2,1.2,h,eye)
    else dot(X-w/2,at,w,h,eye)
    if (h>2) dot(X-w/2,at+h-1.1,w,1.1,low)
  }
  glow(vx,vy+vh/2,9,S.blue[4],.2)
}

// ---- things robots hold
const hammer=a=>(x,y)=>{ // a: 0 points right, negative is up
  const c=cos(a), s=sin(a)
  limb(x-c*2,y-s*2,x+c*9,y+s*9,.9,S.brown)
  slab(x+c*9.4,y+s*9.4,4.8,8,a,S.steel)
}
const wrench=a=>(x,y)=>{
  const c=cos(a), s=sin(a), X=x+c*8, Y=y+s*8
  limb(x-c,y-s,X,Y,1.1,S.steel)
  oval(X,Y,2.7,2.7,S.steel,{b:.1})
  slab(X+c*1.7,Y+s*1.7,2.6,1.7,a,S.dark,{flat:0,edge:false})
}
const drive=(on=1)=>(x,y)=>{
  box(x-3.4,y-5.6,6.8,6.4,.8,S.blue)
  fill(x-2.2,y-4.4,4.4,1,'#ffffff')
  fill(x-2.2,y-2.6,1,1,S.green[4])
  glow(x,y-3,7*on,S.blue[3],.6)
}
const mug=(tilt=0)=>(x,y)=>{
  slab(x,y-2.4,4.8,5.2,tilt,S.white)
  fill(x-1,y-3.2,2,1.6,S.red[3])
}
const baton=(a,k)=>(x,y)=>{
  const X=x+cos(a)*8, Y=y+sin(a)*8
  limb(x,y,X,Y,1.3,S[k],{b:.3})
  line('#ffffff',[x+cos(a)*3,y+sin(a)*3],[X,Y])
  glow(X,Y,9,S[k][3],.7)
}
export function steam(x,y,t,k=S.white) {
  for (let i=0;i<3;i++) {
    const u=(t+i/3)%1
    fill(x+sin(u*5+i*2)*1.4-.5,y-u*8,u<.6?1.4:.8,u<.6?1.4:.8,k[u<.4?4:u<.75?3:2])
  }
}
// Sparks leave a point, slow down, fall and bounce once.
export function sparks(x,y,u,n=11) {
  if (u<=0 || u>=1) return
  for (let i=0;i<n;i++) {
    const a=-PI*(.08+.84*((i*7)%n)/(n-1)), v=10+(i*5)%9, life=.6+(i%4)*.12
    if (u>life) continue
    let Y=y+sin(a)*v*u*1.5+30*u*u
    const floorY=y+8, X=x+cos(a)*v*u*1.35
    if (Y>floorY) Y=floorY-(Y-floorY)*.45
    const q=u/life, k=q<.3?S.gold[5]:q<.55?S.gold[4]:q<.8?S.gold[2]:S.red[2], d=q<.5?1.4:.8
    fill(X,Y,d,d,k)
  }
}

// ---- actions: frames in the loop, then a pose for t from 0 to 1
const blinkAt=(t,...at)=>at.some(a=>t>=a && t<a+.045)
const gait=p=>p<.5 ? [6-24*p,0] : [-6+24*(p-.5)*1,sin(PI*(p-.5)*2)*5.2]
export const actions={
  // One loop covers 36 map units, so the planted foot hardly slides at running speed.
  run:{frames:8,pose(t,o) {
    const hop=-abs(sin(TAU*t+.5))*2.1, late=-abs(sin(TAU*(t-.07)+.5)), sw=wave(t)
    if (o.dir==='side') {
      const a=gait(t%1), b=gait((t+.5)%1)
      return {view:'side',y:hop+.8,x:1.6,hx:.7,hy:-late*.7-.5,ant:-2.2+late*1.4,feet:[[b[0],b[1]],[a[0],a[1]]],
        hands:[[2.2+sw*6.4,-9.6+hop-abs(sw)*1.6],[1-sw*6.4,-9.6+hop-abs(sw)*1.6]],bend:-1,eyes:'open',look:[.4,0],
        tail:[[-5.4,.2],[-7.6,wave(t,1,.1)*.8],[-9.6,wave(t,1,-.08)*1.7],[-11.3,wave(t,1,-.24)*2.2]]}
    }
    const back=o.dir==='up', l=max(0,sw), r=max(0,-sw)
    return {view:back?'back':'front',y:hop+.6,x:sw*.9,hy:-late*.7-.5,ant:-sw*1.5,feet:[[-3.6+sw*.5,l*5],[3.6+sw*.5,r*5]],
      hands:[[-9.6+sw*.8,-9.6+hop-r*4.4],[9.6+sw*.8,-9.6+hop-l*4.4]],
      tail:back?[[1,2],[2+sw,4.2],[2.6+sw*2,6.2]]:undefined}
  }},
  think:{frames:48,pose(t) {
    const br=wave(t,2)*.45, up=key(t,[0,0],[.12,0],[.2,1],[.62,1],[.7,0],[1,0])
    const gaze=key(t,[.16,[0,0]],[.22,[-1,-1]],[.38,[-1,-1]],[.42,[1,-1]],[.6,[1,-1]],[.66,[0,0]])
    const nod=key(t,[.7,0],[.75,1.4],[.8,0],[.84,1],[.89,0])
    return {y:br*.5,hy:br*.35+nod*.8,x:up*-.4,hx:gaze[0]*.8,ant:wave(t,2,.2)*.7-gaze[0]*.6,look:gaze,
      eyes:during(t,.7,.9)?'happy':blinkAt(t,.06,.4,.95)?'blink':'open',beep:during(t,.7,.9),
      hands:[[key(t,[0,-9.4],[.12,-9.4],[.2,-1],[.62,-1],[.7,-9.4]),-7.6+br-up*1.6],
        [key(t,[0,9.4],[.12,9.4],[.2,3.4],[.62,3.4],[.7,9.4],[.76,10.6],[.86,10.6],[.94,9.4]),
         key(t,[0,-7],[.12,-7],[.2,-15.4],[.62,-15.4+wave(t,9)*.5],[.7,-9],[.76,-24],[.86,-24],[.94,-7])+br]],
      over:[()=>{ // three dots build up, then pop into an idea
        const n=floor(span(t,.24,.6)*4)
        if (t<.66) for (let i=0;i<n;i++) { oval(14+i*3.8,-34-i*2.2,1.7,1.7,S.white) }
      }]}
  }},
  read:{frames:60,pose(t) {
    const out=during(t,.2,.86), turn=during(t,.17,.2)||during(t,.86,.89), page=(t-.22)/.64*3%1
    const reach=key(t,[0,0],[.06,1],[.1,1],[.17,.2],[.89,.2],[.95,1],[.98,1],[1,0])
    const pull=during(t,.09,.96)
    if (!out) return {view:turn?'side':'back',y:-reach*.8,x:turn?.6:reach*.7,hy:-reach*.5,ant:wave(t,3)*.6,
      hands:turn?[[7,-12],[7.4,-13]]:[[-8.6,-9],[7+reach*7.4,-10-reach*17]],bend:1,
      tools:pull && !(t>.95)?[null,drive()]:undefined,eyes:'open'}
    const row=page<.86?(page/.86*3)%1:0, flip=key(page,[0,1],[.12,0],[.86,0],[1,1]), br=wave(t,3)*.35, end=during(t,.76,.86)
    return {view:'front',y:br,hy:.9+br*.4-(end?.8:0),ant:wave(t,3,.2)*.6,look:end?[0,0]:[row*2-1,.7],
      eyes:end?'happy':blinkAt(t,.42,.63)?'blink':'open',beep:end,
      hands:[[-6.4,-9.4+br],[6.4,-9.4+br-flip*.8]],
      behind:[()=>{
        box(-7.2,-15+br,14.4,9.2,1.2,S.steel)
        box(-6,-13.8+br,12,6.8,.5,S.blue,{flat:1})
        const shift=floor((t-.22)/.64*3)*2
        for (let i=0;i<4;i++) if (flip<.5) fill(-5,-13+i*1.5+br,[8,5.4,9,6.4,7.4,4.6][(i+shift)%6],.7,S.blue[i===floor(page*4)?5:3])
        glow(0,-11,11,S.blue[3],.55)
      }]}
  }},
  search:{frames:60,pose(t) {
    const found=during(t,.7,.94)
    if (found) {
      const u=span(t,.7,.94), hop=u<.46?-sin(PI*u/.46)*3:wave(u,1.5)*.4
      return {view:'front',y:hop,eyes:'happy',ant:-hop*.4,beep:true,feet:[[-4.1,max(0,-hop*.8-.4)],[4.1,max(0,-hop*.8-.4)]],
        hands:[[-9.6,-8+hop],[9,-24+hop+key(u,[0,8],[.3,0])]],tools:[null,drive(1.3)],
        over:[()=>{ for (let i=0;i<4;i++) { const a=i*PI/2+.4, d=7+u*4; if (u<.7) fill(9+cos(a)*d,-28+hop+sin(a)*d*.8,1.3,1.3,S.gold[4]) } }]}
    }
    const go=key(t,[0,0],[.08,-1],[.22,-1],[.3,1],[.44,1],[.5,-.4],[.6,-.4],[.66,1],[1,0]), up=key(t,[0,0],[.08,1],[.66,1],[.7,.4],[.94,.2],[1,0])
    return {view:'back',x:go*1.4,hx:go*1.4,hy:-up*.4,ant:-go*1.2,feet:[[-4.1,0],[4.1,during(t,.24,.3)?1:0]],
      hands:[[-9+go,-8.6],[4+go*7,-12-up*12]],tools:[null,(x,y)=>{
        limb(x,y,x+1.6,y-3.6,1,S.steel)
        oval(x+2.4,y-6.6,4,4,S.steel)
        oval(x+2.4,y-6.6,2.9,2.9,S.blue,{b:.25})
        glow(x+2.4,y-7,12,S.blue[4],.75)
      }]}
  }},
  // Slow wind-up, fast blow, a held impact, then the rebound.
  forge:{frames:20,pose(t) {
    const a=key(t,[0,-.35],[.12,-.2],[.4,-1.75,'out'],[.5,-2],[.58,.12,'in'],[.68,.12],[.8,-.55,'out'],[1,-.35])
    const X=key(t,[0,8.4],[.4,-3],[.5,-4.4],[.58,9.6,'in'],[.68,9.6],[.8,8.6],[1,8.4]), Y=key(t,[0,-11],[.4,-27],[.5,-28],[.58,-9.4,'in'],[.68,-9.4],[.8,-13],[1,-11])
    const lean=key(t,[0,.6],[.4,-1.6],[.5,-1.9],[.58,2.6,'in'],[.68,2.4],[.85,.6]), hit=during(t,.56,.7)
    return {view:'side',x:lean,y:key(t,[0,0],[.45,-1.1],[.56,.8,'in'],[.7,.4],[.85,0]),sq:key(t,[.5,0],[.58,1.5,'in'],[.72,0]),
      hx:lean*.25,hy:key(t,[.5,-.4],[.6,1.1,'in'],[.75,0]),ant:key(t,[0,0],[.45,1.8],[.6,-2.8,'in'],[.72,1.8],[.84,-.9],[1,0]),
      raised:during(t,.19,.55),eyes:hit?'blink':'focus',look:[.6,.5],feet:[[-4.6,0],[3.8,key(t,[.3,0],[.45,1.8],[.56,0,'in'])]],
      hands:[[7,-9.4+key(t,[.5,0],[.58,.8],[.8,0])],[X,Y]],bend:t>.2&&t<.55?-1:1,
      tools:[(x,y)=>{ // the glowing work, held in place
        limb(x,y,x+6.4,y+1,.7,S.steel)
      },hammer(a)],
      over:[()=>{
        fill(12.4,-8.6,7,1.7,S.gold[t>.56&&t<.8?5:3]); fill(13.4,-8.6,4,.8,'#ffffff')
        glow(16,-8,hit?20:9,'#ff9d32',hit?1:.55)
        if (during(t,.56,.64)) for (const [dx,dy] of [[0,-5],[-5,-3.4],[5,-3.4],[-7,0],[7,0]]) line(S.gold[5],[16+dx*.5,-9+dy*.5],[16+dx,-9+dy])
        if (during(t,.55,.63)) for (const [d,k] of [[21,S.white[4]],[19.8,S.blue[4]],[18.6,S.blue[3]]]) { // the streak of the blow
          const p=[]
          for (let i=0;i<=12;i++) { const q=-1.5+i*.12; p.push([cos(q)*d,-12+sin(q)*d*1.15]) }
          line(k,...p.slice(d>20?0:d>19?3:6))
        }
        sparks(16,-9,span(t,.57,1.05))
      }]}
  }},
  repair:{frames:60,pose(t) {
    // Three hard pulls, a look, a wiped brow.
    const pulling=t<.6, u=(t/.2)%1, a=pulling?key(u,[0,-1.05],[.16,-1.05],[.62,.2,'out'],[.7,.2],[1,-1.05]):.2
    const effort=pulling?key(u,[0,0],[.16,.2],[.62,1,'out'],[.7,1],[1,0]):0
    const rest=key(t,[.6,0],[.66,1],[.94,1],[1,0]), wipe=during(t,.7,.84)
    const hand=pulling?[13.6-cos(a)*8,-13-sin(a)*8]:wipe?[6+wave(t,14)*1.8,-27]:[key(t,[.6,6],[.7,6],[.84,6],[.9,3],[1,9.6]),key(t,[.6,-14.6],[.68,-22],[.84,-24],[.92,-8],[1,-6])]
    return {view:'side',head:during(t,.68,.92)?'front':'side',x:key(t,[.6,1.2],[.66,-.6],[.94,-.6],[1,1.2])+effort*-1.5,y:effort*.9,sq:effort*.5,
      hy:effort*.5-(wipe?.4:0),ant:key(u,[0,.4],[.4,-1],[.7,1.2],[1,.4])*(pulling?1:.3),eyes:pulling?(u>.2&&u<.66?'focus':'open'):during(t,.84,.92)?'happy':wipe?'blink':'open',
      look:pulling?[.7,.3]:[0,0],feet:[[-4.8,0],[4,0]],
      hands:[pulling?[10,-7]:[3+rest*-1,-6],hand],bend:-1,tools:pulling?[null,wrench(a)]:[wrench(-.9),null],
      over:[()=>{
        if (pulling && u>.6 && u<.8) for (const [x,y] of [[17,-18],[19.4,-14],[17.6,-10]]) fill(x+(u-.6)*8,y,1.6,.9,S.gold[4])
        if (wipe) for (let i=0;i<2;i++) { const v=(t*9+i*.5)%1; fill(-9-v*4,-29+v*7,1.2,1.8,S.blue[4]) }
      }]}
  }},
  call:{frames:60,pose(t) {
    const typing=t<.52||t>=.96, tick=floor(t*60)%4
    if (typing) return {view:'back',y:wave(t,6)*.25,hx:key(t,[0,0],[.1,-1.4],[.24,-1.4],[.3,1.4],[.44,1.4],[.5,0]),ant:wave(t,5)*.8,
      hands:[[-8.4+(tick&1),-13-(tick<2?1.6:0)],[8.4-(tick&1),-13-(tick<2?0:1.6)]],
      over:[()=>{ if (tick===0) glow(0,-24,16,S.green[3],.4) }]}
    if (during(t,.52,.55)||during(t,.93,.96)) return {view:'side',hands:[[6,-11],[6,-12]]}
    const u=span(t,.55,.93), talk=wave(t,9)*.5
    return {view:'front',hy:max(0,talk)*.7,ant:talk*.8,beep:true,eyes:u>.8?'happy':blinkAt(t,.66,.8)?'blink':'open',look:[key(u,[0,0],[.2,.8],[.5,.8],[.6,-.4],[.8,0]),-.2],
      hands:[[key(u,[0,-9],[.15,-10.6],[.5,-12],[.75,-10]),-13+wave(t,7)*2.2],[14,-23.4+talk*.3]],
      over:[()=>{
        for (let i=0;i<3;i++) { // rings leave the antenna
          const v=(t*7+i/3)%1, r=3+v*9
          for (let n=-3;n<=3;n++) { const a=-PI/2+n*.24; if (v<.8) fill(4.6+cos(a)*r*1.1,-39+sin(a)*r,1,1,S.green[v<.4?4:3]) }
        }
      }]}
  }},
  signal:{frames:32,pose(t) {
    const s=(1-cos(TAU*t*2))/2, a=key(s,[0,-.1],[1,-1.95]), x=key(s,[0,14],[1,15]), y=key(s,[0,-13],[1,-30])
    return {view:'back',y:-s*1.2,hy:-s*.4,ant:wave(t,2,.3)*1.2,hands:[[-x,y],[x,y]],tools:[baton(PI-a,'red'),baton(a,'red')],
      feet:[[-4.4,0],[4.4,0]]}
  }},
  wait:{frames:72,pose(t) {
    const sip=key(t,[.1,0],[.17,1],[.27,1],[.34,0]), br=wave(t,3)*.4, tap=during(t,.42,.72)?max(0,wave(t,14))*1.8:0
    const gaze=key(t,[.36,[0,0]],[.42,[1,0]],[.54,[1,0]],[.6,[-1,0]],[.7,[-1,0]],[.76,[0,0]])
    return {y:br*.6,hy:br*.4-sip*.8,hx:gaze[0]*.9,ant:wave(t,3,.2)*.6-gaze[0]*.5,look:gaze,eyes:sip>.7?'blink':blinkAt(t,.05,.5,.8,.86)?'blink':'open',
      feet:[[-4.1,0],[4.1,tap]],hands:[[-9.6,-7.4+br],[7.6-sip*3.6,-11-sip*7.4]],tools:[null,mug(sip*-.5)],
      over:[()=>{ if (sip<.4) steam(7.6-sip*3.6,-18-sip*7,t*4%1) }]}
  }},
  rest:{frames:72,pose(t) {
    const br=wave(t,2), nod=key(t,[0,1],[.7,2.4],[.76,.4,'out'],[.84,.6],[1,1])
    return {y:3.4+br*.45,sq:.6,hy:nod+br*.3,hx:.8,x:.5,ant:1.4+nod*.5,eyes:during(t,.75,.8)?'focus':'sleep',feet:[[-5,0],[5,0]],
      hands:[[-3.4,-5.6+br*.4],[3.8,-5.2+br*.4]],
      over:[()=>{
        for (let i=0;i<3;i++) {
          const u=(t*2+i/3)%1, x=12+u*7+wave(u,1.4)*1.4, y=-24-u*17, d=1.6+u*2.2, k=S.blue[u>.8?3:5]
          line(k,[x,y],[x+d,y],[x,y+d],[x+d,y+d])
        }
      }]}
  }},
  ask:{frames:24,pose(t) {
    // Crouch, leap, land; both arms wave all the way.
    const y=key(t,[0,0],[.14,2.4],[.24,-1,'in'],[.42,-6.6,'out'],[.6,0,'in'],[.7,2],[.84,0]), air=max(0,-y), w=wave(t,3)*3
    return {y,sq:key(t,[0,0],[.14,1.2],[.26,-.8],[.55,0],[.68,1.3],[.84,0]),hy:key(t,[.2,.4],[.4,-.8],[.66,1.2],[.84,0]),ant:key(t,[.14,0],[.3,-1.6],[.5,1.4],[.7,-1.4],[.9,0]),
      eyes:'wide',beep:during(t,.2,.7),feet:[[-4.3,air],[4.3,air]],hands:[[-15-w*.8,-30+y*.9],[15+w*.8,-30+y*.9]]}
  }},
  cheer:{frames:20,pose(t) {
    const y=key(t,[0,0],[.16,2.6],[.42,-9,'out'],[.66,0,'in'],[.76,2.2],[.92,0]), air=max(0,-y), up=key(t,[.1,0],[.3,1],[.8,1],[1,0])
    return {y,sq:key(t,[.16,1.2],[.3,-.8],[.6,0],[.74,1.3],[.92,0]),ant:key(t,[.2,0],[.4,-1.4],[.66,1.6],[.8,-1],[1,0]),eyes:'happy',beep:true,
      feet:[[-4.3-air*.2,air],[4.3+air*.2,air]],hands:[[-9.6-up*5,-8-up*23+y*.9],[9.6+up*5,-8-up*23+y*.9]]}
  }}
}

// ---- sprites are drawn once per look and frame. The least recently used go first.
const store=new Map()
export function cached(id,make) {
  let s=store.get(id)
  if (s) store.delete(id)
  else {
    s=make()
    if (store.size>=1400) store.delete(store.keys().next().value)
  }
  store.set(id,s)
  return s
}
// look: {kind, tone, trim, num, rank}. frame counts up at FPS, or by distance for 'run' (one per 4.5 map units).
// The origin is the point between the feet. Left-facing sprites come back already turned round.
export function crewSprite(look,action,frame,dir='down') {
  const {frames,pose}=actions[action], f=((floor(frame)%frames)+frames)%frames
  const left=dir==='left', way=action!=='run'?'':left||dir==='right'?'side':dir
  return cached(['r',look.kind,look.tone,look.trim,look.num,look.rank,action,way,left,f].join(),()=>{
    begin(64,62,30,51,look.kind==='helper'?.76:.8)
    mirror=left
    robot(look.kind,{tone:look.tone,...pose(f/frames,{dir:way,kind:look.kind})},look)
    try { return finish() } finally { mirror=false }
  })
}
// The frame that tells the most, for people who prefer no motion.
export const still={run:0,think:16,read:22,search:45,forge:9,repair:7,call:44,signal:8,wait:4,rest:30,ask:9,cheer:8}
