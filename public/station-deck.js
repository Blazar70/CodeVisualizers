// The parts that never move: hulls, bridges, the outside, and a floor and wall of its own for every room.
import { W, H, rooms, links } from './station-map.js'
import { ramps as S, INK, begin, finish, form, inBox, box, oval, poly, limb, fill, line } from './station-sprites.js'
const {sin,cos,abs,max,min,floor,hypot,atan2,PI}=Math
const random=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
const mix=s=>s.split(' ').map(h=>'#'+h)
const tones={
  archive:{floor:mix('141448 1e2466 2a3480 384898 4c64b4 7898d8'),wall:mix('16123c 241c5c 382c7c 5040a0 7060c8 a8a0f0')},
  hangar:{floor:mix('1c183c 2c2856 3c3a6c 504e84 6a68a0 9896c8'),wall:mix('201840 34285c 4c3c7c 68549c 8c74c0 c0acec')},
  comms:{floor:mix('0c2844 123c5c 1a5470 266c84 3c8c9c 74c4c8'),wall:mix('0e2040 163458 204c70 2c6888 4490a8 88d0d8')},
  core:{floor:mix('10203c 183050 224464 305a78 447690 78acbc'),wall:mix('14203c 203454 30506c 446c84 6090a4 a0ccd4')},
  forge:{floor:mix('28102c 401c38 5c2c40 784048 98584c c88860'),wall:mix('2c0c2c 501c38 7c2c3c a84840 d0704c f0a870')},
  engine:{floor:mix('241c34 3c3044 585050 746c58 949064 c8c488'),wall:mix('28183c 443048 645050 887458 b09c60 e0d088')},
  lounge:{floor:mix('30103c 542048 803850 a85450 cc7c58 f0b078'),wall:mix('2c1044 4c1c58 742c68 a04474 cc6c80 f0a898')}
}
const hazard=(x,y,w,h=4)=>{
  const inside=inBox(x,y,w,h,0)
  form(inside,x,y,w,h,S.coal,{flat:1})
  for (let i=-h;i<w;i+=h*2) poly([[x+i,y+h],[x+i+h,y],[x+i+h*2,y],[x+i+h,y+h]],S.gold,{flat:3,edge:false,clip:inside})
}
function vent(x,y,w,h) {
  box(x,y,w,h,1,S.dark,{b:-.1})
  for (let i=2;i<h-1;i+=2.5) fill(x+1.6,y+i,w-3.2,1,S.dark[0])
}
function pipe(x,y,n,vertical,k=S.steel,r=2.4) {
  if (vertical) box(x-r,y,r*2,n,1,k,{cyl:1})
  else form(inBox(x,y-r,n,r*2,1),x,y-r,n,r*2,k,{p:1.3})
  for (let i=6;i<n-4;i+=26) vertical ? box(x-r-1,y+i,r*2+2,4,1,k,{cyl:1,b:.08}) : box(x+i,y-r-1,4,r*2+2,1,k,{b:.08})
}
const stain=(x,y,a,b,k,o)=>oval(x,y,a,b,k,{flat:1,edge:false,...o})
const tile=(r,n,paint,m=n)=>{ for (let j=0,y=r.y+26;y<r.y+r.h-9;y+=m,j++) for (let i=0,x=r.x+10;x<r.x+r.w-10;x+=n,i++) paint(x,y,min(n,r.x+r.w-10-x),min(m,r.y+r.h-9-y),i,j) }

const floors={
  // Cold blue tiles with lit data lanes between the shelves.
  archive(r,k,q) {
    tile(r,16,(x,y,w,h,i,j)=>box(x,y,w,h,0,k,{p:7,b:((i+j)%2?-.08:.05)+(q()-.5)*.05}))
    for (const x of [64,112]) {
      fill(r.x+x-3,r.y+30,6,r.h-44,k[0]); fill(r.x+x-1.5,r.y+30,1,r.h-44,S.blue[2]); fill(r.x+x+.5,r.y+30,1,r.h-44,S.blue[3])
      for (let y=36;y<r.h-18;y+=12) { fill(r.x+x-2.5,r.y+y,5,2,S.blue[4]); fill(r.x+x-1,r.y+y,2,2,'#ffffff') }
    }
    for (const y of [79,136]) { fill(r.x+16,r.y+y,r.w-32,1,S.blue[2]); for (let x=20;x<r.w-20;x+=16) fill(r.x+x,r.y+y-.5,3,2,S.blue[3]) }
  },
  // Launch deck: long plates, a marked berth, runway lamps.
  hangar(r,k,q) {
    tile(r,24,(x,y,w,h)=>{ box(x,y,w,h,0,k,{p:7,b:(q()-.5)*.14}); for (const a of [2,w-3]) fill(x+a,y+2,1,1,k[0]) },20)
    const x=r.x+96, y=r.y+60
    form((X,Y)=>abs(max(abs(X-x)/38,abs(Y-y)/31)-1)<.035,x-40,y-33,80,66,S.gold,{flat:3,edge:false})
    for (const s of [-1,1]) { hazard(x+(s<0?-38:22),y+28,16); for (let i=0;i<4;i++) { oval(x+s*46,y-22+i*15,2.6,2.2,S.dark); fill(x+s*46-1,y-23+i*15,2,1.6,S.violet[4]) } }
    for (const [a,b] of [[-14,-4],[4,-4]]) fill(x+a,y+36,10,2,S.white[2])
    stain(r.x+44,r.y+96,12,3.4,k); stain(r.x+150,r.y+58,8,2.6,k)
  },
  // Teal carpet squares with rings that spread from each dish.
  comms(r,k,q) {
    tile(r,16,(x,y,w,h,i,j)=>{
      box(x,y,w,h,0,k,{p:7,b:-.06+(q()-.5)*.04,edge:false})
      for (let n=0;n<10;n++) fill(x+floor(q()*15),y+floor(q()*15),1,.5,k[q()<.5?1:3])
      if ((i+j)%2) for (let n=2;n<14;n+=3) fill(x+n,y+1,.5,h-2,k[1]); else for (let n=2;n<14;n+=3) fill(x+1,y+n,w-2,.5,k[1])
    })
    for (const dx of [48,144]) for (const d of [30,42]) form((X,Y)=>abs(hypot(X-r.x-dx,(Y-r.y-58)*1.25)-d)<.7,r.x+dx-d-1,r.y+28,d*2+2,60,k,{flat:4,edge:false,clip:(X,Y)=>Y>r.y+28 && abs(X-r.x-dx)<44})
    box(r.x+91,r.y+58,10,r.h-72,1,S.dark,{b:-.15})
    for (let y=62;y<r.h-18;y+=5) { fill(r.x+92.5,r.y+y,7,1.5,INK); fill(r.x+94+(y%3),r.y+y,2,1,[S.green,S.blue,S.gold][y%3][3]) }
  },
  // A round platform for the reactor, with a power line coming in from every door.
  core(r,k,q) {
    const cx=r.x+96, cy=r.y+72, d=(X,Y)=>hypot(X-cx,(Y-cy)*1.25), inside=(X,Y)=>Y>r.y+26 && Y<r.y+r.h-9 && X>r.x+10 && X<r.x+r.w-10
    tile(r,16,(x,y,w,h,i,j)=>{ box(x,y,w,h,0,k,{p:7,b:((i+j)%2?-.12:-.04)+(q()-.5)*.05}); fill(x+w/2-.5,y+h/2-.5,1,1,k[0]) })
    const disc=(a,o)=>form((X,Y)=>d(X,Y)<a,cx-a,cy-a,a*2,a*2,k,{edge:false,clip:inside,...o})
    disc(77,{flat:0}); disc(76,{flat:4}); disc(74.6,{flat:1})
    for (let i=0;i<20;i++) form((X,Y)=>{
      const n=d(X,Y); if (n>73 || n<38) return false
      const a=((atan2((Y-cy)*1.25,X-cx)/PI*10+20.5)%20); return floor(a)===i && a%1>.035
    },cx-74,cy-60,148,120,k,{p:8,b:(i%2?.1:0)+(q()-.5)*.04,edge:false,clip:inside})
    for (const n of [54,64]) form((X,Y)=>abs(d(X,Y)-n)<.55,cx-n-1,cy-n,n*2+2,n*2,k,{flat:1,edge:false,clip:inside})
    const wire=(...p)=>{
      for (const [w,c] of [[3.2,INK],[2.4,S.dark[1]],[.8,S.green[2]]]) for (let i=1;i<p.length;i++) limb(...p[i-1],...p[i],w,[c,c,c,c,c,c],{flat:3,edge:false})
      for (let i=1;i<p.length;i++) { const [a,b]=p[i-1], [X,Y]=p[i], n=hypot(X-a,Y-b); for (let u=4;u<n;u+=9) fill(a+(X-a)*u/n-1,b+(Y-b)*u/n-1,2,2,S.green[4]) }
    }
    for (const s of [-1,1]) { wire([cx+s*86,r.y+28],[cx+s*70,r.y+28],[cx+s*34,r.y+54]); wire([cx+s*86,r.y+116],[cx+s*72,r.y+116],[cx+s*32,r.y+92]) }
    for (let i=0;i<20;i++) { const a=(i+.5)*PI/10, X=cx+cos(a)*70, Y=cy+sin(a)*70/1.25; if (inside(X,Y-3) && inside(X,Y+3)) { oval(X,Y,2.2,1.7,S.dark); fill(X-1,Y-.7,2,1.4,i%2?S.green[4]:S.green[3]) } }
  },
  // Scorched brick with embers in the cracks and soot around the hearths.
  forge(r,k,q) {
    for (let j=0,y=r.y+26;y<r.y+r.h-9;y+=8,j++) for (let x=r.x+10-(j%2)*8;x<r.x+r.w-10;x+=16) {
      const a=max(x,r.x+10), w=min(x+16,r.x+r.w-10)-a, h=min(8,r.y+r.h-9-y)
      if (w>1) box(a,y,w,h,.5,k,{p:6,b:(q()-.5)*.3})
      if (q()<.1 && w>12) line(S.red[3],[a+2,y+h-.6],[a+5+q()*4,y+h-.6])
    }
    for (const y of [48,100]) for (const x of [44,132]) {
      form((X,Y)=>hypot((X-r.x-x)/38,(Y-r.y-y-10)/18)+sin(X*.7)*.06<1,r.x+x-38,r.y+y-8,76,36,k,{flat:1,edge:false,clip:(X,Y)=>(floor(X*2)+floor(Y*2))%2===0})
      for (let i=0;i<9;i++) fill(r.x+x-20+q()*44,r.y+y+12+q()*12,1,1,S.gold[2+floor(q()*2)])
    }
    box(r.x+82,r.y+28,12,r.h-42,1,S.dark,{b:-.1})
    for (let y=31;y<r.h-17;y+=4) { fill(r.x+83.5,r.y+y,9,2,S.red[0]); fill(r.x+84.5+(y%8),r.y+y+.5,3,1,S.red[2]) }
  },
  // Open grating: pipes and warm light run underneath.
  engine(r,k,q) {
    form(inBox(r.x+10,r.y+26,r.w-20,r.h-35,0),r.x+10,r.y+26,r.w-20,r.h-35,S.coal,{flat:1})
    for (let y=34;y<r.h-14;y+=16) pipe(r.x+11,r.y+y,r.w-22,false,y%32===2?S.brown:S.dark,2.2)
    for (let i=0;i<26;i++) { const x=r.x+16+q()*(r.w-34), y=r.y+30+q()*(r.h-46); fill(x,y,2,1.4,S.gold[q()<.5?2:3]) }
    for (let y=r.y+26;y<r.y+r.h-9;y+=.5) for (let x=r.x+10;x<r.x+r.w-10;x+=.5) {
      const a=(x+y)%6, b=((x-y)%6+6)%6
      if (a<1.1 || b<1.1) fill(x,y,.5,.5,k[a<.5||b<.5?3:2])
    }
    for (const y of [27,59,91,123,155]) { box(r.x+10,r.y+y,r.w-20,5,.5,k,{b:.02}); for (let x=16;x<r.w-14;x+=16) fill(r.x+x,r.y+y+1.6,1.4,1.4,k[0]) }
    hazard(r.x+10,r.y+r.h-13,r.w-20)
  },
  // Warm planks and a round rug under the card table.
  lounge(r,k,q) {
    for (let j=0,y=r.y+26;y<r.y+r.h-9;y+=6,j++) {
      let x=r.x+10
      while (x<r.x+r.w-10) {
        const w=min(22+floor(q()*22),r.x+r.w-10-x), h=min(6,r.y+r.h-9-y)
        box(x,y,w,h,0,k,{p:7,b:(q()-.5)*.24}); if (w>14) { line(k[1],[x+3,y+2.5],[x+w-6,y+2.5+q()]); fill(x+1,y+2,.7,.7,k[0]) }
        x+=w
      }
    }
    const x=r.x+96, y=r.y+76, clip=(X,Y)=>Y>r.y+27 && Y<r.y+r.h-11, ring=(a,t,o)=>form((X,Y)=>hypot((X-x)/a,(Y-y)/(a*.66))<=1,x-a,y-a*.66,a*2,a*1.32,t,{clip,p:4,...o})
    ring(68,S.gold,{b:-.15}); ring(65.6,S.violet,{b:-.2}); ring(58,S.pink,{b:-.24}); ring(55.6,S.violet,{b:-.28}); ring(43,S.gold,{b:-.15,flat:2}); ring(41.6,S.red,{b:-.3})
    for (let i=0;i<28;i++) { const a=i*PI/14; const X=x+cos(a)*61.6, Y=y+sin(a)*61.6*.66; if (clip(0,Y-2)&&clip(0,Y+2)) poly([[X,Y-1.7],[X+2,Y],[X,Y+1.7],[X-2,Y]],S.gold,{flat:4,edge:false}) }
  }
}
// The tall wall at the back, y+6 to y+26. The room's sign hangs in the middle.
const walls={
  archive(x,y,w,k,q) { for (let i=0;i<w;i+=16) { box(x+i,y,16,18,.6,k,{b:-.1}); fill(x+i+1.5,y+2,13,13,INK); for (const [n,b] of [0,7].entries()) for (let j=0;j<6;j++) { const h=4+floor(q()*2), t=[S.blue,S.violet,S.codex,S.gold,S.red,S.white][floor(q()*6)]; if (q()>.12) { fill(x+i+2+j*2,y+2+b+6-h,1.5,h,t[2]); fill(x+i+2+j*2,y+3+b+6-h,1.5,.6,t[4]) } } } },
  hangar(x,y,w,k) { for (let i=0;i<w;i+=6) box(x+i,y,6,18,.4,k,{p:3,b:-.05}); hazard(x,y+14,w); for (const i of [14,46,w-62,w-30]) { box(x+i,y+2,16,9,2,S.steel); box(x+i+1.6,y+3.4,12.8,6.2,1.2,S.screen,{flat:0}); for (let n=0;n<5;n++) fill(x+i+3+n*2.3,y+4.4+(n*3)%4,.8,.8,n%2?'#ffffff':S.violet[4]) } },
  comms(x,y,w,k,q) { box(x,y,w,18,.6,k,{b:-.12}); for (let i=3;i<w-18;i+=22) { box(x+i,y+2,19,13,1.4,S.dark,{b:.05}); box(x+i+1.6,y+3.6,15.8,9.8,.8,S.screen); const m=(i/22|0)%3; if (m===0) { const p=[]; for (let n=0;n<14;n+=.5) p.push([x+i+2.4+n,y+8.4+sin(n*1.1)*3]); line(S.green[3],...p) } else if (m===1) { for (let n=0;n<9;n++) fill(x+i+3+q()*12,y+5+q()*7,2.4,1.2,S.codex[2+floor(q()*2)]) } else for (let n=0;n<6;n++) { const h=2+q()*6; fill(x+i+3+n*2.3,y+12.4-h,1.6,h,S.green[n%2?3:2]) } } },
  core(x,y,w,k) { box(x,y,w,18,.6,k,{b:-.1}); for (let i=0;i<w;i+=24) { box(x+i+1,y+1.4,22,14,1.6,k,{b:.02}); fill(x+i+4,y+4,16,8.6,k[0]); for (let n=0;n<4;n++) { box(x+i+5+n*3.8,y+4.6,2.6,7.4,1,S.green,{cyl:1,b:-.05}) } } },
  forge(x,y,w,k,q) { for (let j=0;j<4;j++) for (let i=-(j%2)*6;i<w;i+=12) { const a=max(0,i), n=min(i+12,w)-a; if (n>1) box(x+a,y+j*4.6,n,4.6,.4,k,{p:5,b:(q()-.5)*.26-.1}) }
    for (const i of [10,w-52]) { box(x+i,y+2,42,2.2,.5,S.steel); for (let n=0;n<5;n++) { const X=x+i+4+n*8.4; line(S.steel[4],[X,y+4],[X,y+7]); if (n%3===0) { limb(X,y+7,X,y+13,.7,S.brown); box(X-2.6,y+11,5.2,3.4,.6,S.steel) } else if (n%3===1) { limb(X,y+7,X,y+12,.8,S.steel); oval(X,y+13,1.9,1.7,S.steel) } else { line(S.steel[3],[X-1,y+7],[X-1.6,y+14]); line(S.steel[3],[X+1,y+7],[X+1.6,y+14]) } } } },
  engine(x,y,w,k) { box(x,y,w,18,.6,k,{b:-.22}); pipe(x,y+4,w,false,S.steel,2); pipe(x,y+13.4,w,false,S.brown,2.2); for (let i=10;i<w-24;i+=30) { oval(x+i+4,y+8.6,5.4,5.4,S.steel); oval(x+i+4,y+8.6,4.2,4.2,S.white,{b:.1}); const a=-2.4+(i%7)*.4; line(S.red[2],[x+i+4,y+8.6],[x+i+4+cos(a)*3,y+8.6+sin(a)*3]); fill(x+i+18,y+7,3,3,i%60===10?S.green[3]:S.gold[3]) } },
  lounge(x,y,w,k) { for (let i=0;i<w;i+=8) box(x+i,y+7,8,11,.4,S.brown,{p:3,b:-.12}); box(x,y,w,8,.4,k,{b:-.08}); box(x,y+6.4,w,2,.4,S.gold,{b:-.2})
    for (const [i,t] of [[12,S.blue],[w-38,S.violet]]) { box(x+i,y+1,26,14,1.4,S.gold,{b:-.1}); const inside=inBox(x+i+2,y+3,22,10,.6); form(inside,x+i+2,y+3,22,10,S.screen,{flat:0}); for (let n=0;n<8;n++) fill(x+i+3+(n*7)%20,y+3.6+(n*5)%8,.7,.7,'#ffffff'); oval(x+i+18,y+13,7,7,t,{clip:inside}) }
    for (let i=0;i<w;i+=7) { const d=sin((i%42)/42*PI)*3; fill(x+i,y+1.6+d,1.6,1.8,[S.gold,S.pink,S.lime,S.blue][(i/7|0)%4][4]) } }
}
function hull(r,q) {
  const {x,y,w,h}=r, k=tones[r.id], trim={archive:S.blue,hangar:S.violet,comms:S.codex,core:S.green,forge:S.gold,engine:S.gold,lounge:S.pink}[r.id]
  box(x-7,y-7,w+14,h+15,9,S.dark,{p:9,b:-.12})
  box(x-5,y-5,w+10,h+10,8,S.steel,{p:9,b:-.05})
  box(x-2,y-2,w+4,h+4,6,S.dark,{p:9})
  // Rivets and lamps on the outer ring.
  for (let i=x+8;i<x+w-6;i+=16) { fill(i,y-4,1.4,1.4,S.steel[1]); fill(i,y+h+1.6,1.4,1.4,S.steel[1]) }
  for (let j=y+10;j<y+h-6;j+=16) { fill(x-4,j,1.4,1.4,S.steel[1]); fill(x+w+2.6,j,1.4,1.4,S.steel[1]) }
  floors[r.id](r,k.floor,q)
  // Side walls, seen edge-on, with the room's light set into them.
  for (const s of [0,1]) {
    const X=s?x+w-10:x
    box(X,y+2,10,h-4,1.6,k.wall,{cyl:1,b:s?-.12:.04})
    for (let j=y+30;j<y+h-16;j+=24) { box(X+2.2,j,5.6,13,1.4,S.dark,{b:-.05}); fill(X+3.8,j+2,2.4,9,trim[3]); fill(X+3.8,j+2,.9,9,trim[5]) }
  }
  box(x,y,w,7,1.6,k.wall,{b:.12})
  walls[r.id](x+8,y+7,w-16,k.wall,q)
  fill(x+8,y+25,w-16,1,INK)
  for (let i=0;i<4;i++) for (let X=x+10;X<x+w-10;X+=.5) if ((X*2+i*3)%(i+2)===0) fill(X,y+26+i*.5,.5,.5,INK)
  box(x,y+h-9,w,9,1.6,k.wall,{b:-.04})
  fill(x+10,y+h-9,w-20,.7,k.wall[5])
  for (let i=x+20;i<x+w-24;i+=24) { box(i,y+h-6.4,12,3.6,1,S.dark,{b:-.1}); fill(i+1.6,y+h-5.2,8.8,1.4,trim[3]) }
}
function doors(r) {
  for (const {x,y,vertical:v} of r.doors) {
    const start=v ? (y===r.y?-6:-12) : (x===r.x?-6:-12), n=v&&y===r.y?32:18
    const at=(a,b,w,h,...rest)=>v?box(x+b,y+a,h,w,...rest):box(x+a,y+b,w,h,...rest)
    at(start,-11,n,22,0,S.dark,{p:8,b:-.05})
    for (let i=1;i<n-1;i+=3) v?fill(x-9,y+start+i,18,1,S.dark[1]):fill(x+start+i,y-9,1,18,S.dark[1])
    for (const s of [-1,1]) { at(start,s<0?-14:11,n,3,.8,S.steel,{b:.05}); for (let i=3;i<n-2;i+=6) v?fill(x+s*12.5-.7,y+start+i,1.6,2.4,S.gold[4]):fill(x+start+i,y+s*12.5-.7,2.4,1.6,S.gold[4]) }
  }
}
function bridge({x,y,length:n,vertical:v}) {
  const at=(a,b,w,h,r,k,o)=>v?box(x+b,y+a,h,w,r,k,o):box(x+a,y+b,w,h,r,k,o), dot=(a,b,w,h,k)=>v?fill(x+b,y+a,h,w,k):fill(x+a,y+b,w,h,k)
  at(-8,-17,n+16,35,3,S.dark,{p:7,b:-.12}); at(-6,-10,n+12,20,0,S.dark,{p:9,b:.02})
  for (let i=-4;i<n+4;i+=8) { at(i,-9,7.4,18,.6,S.steel,{p:7,b:-.18}); dot(i+3,-5,1.4,10,S.steel[1]) }
  for (const s of [-1,1]) {
    v?pipe(x+s*13,y-8,n+16,true,S.steel,2.2):pipe(x-8,y+s*13,n+16,false,S.steel,2.2)
    for (let i=2;i<n;i+=9) { dot(i,s*9.4-.8,4,1.6,INK); dot(i+.5,s*9.4-.4,3,.8,s<0?S.codex[3]:S.gold[3]) }
  }
}
function solar(x,y,n) {
  pipe(x-14,y+13.5,n*22+30,false,S.steel,1.8)
  for (let i=0;i<n;i++) {
    box(x+i*22,y,20,27,1,S.steel,{b:-.05})
    for (let a=0;a<3;a++) for (let b=0;b<4;b++) box(x+i*22+1.4+a*5.8,y+1.4+b*6.2,5.4,5.6,0,S.blue,{p:2,b:-.12+((a+b+i)%3)*.05})
    line(S.blue[4],[x+i*22+3,y+10],[x+i*22+9,y+2.4])
  }
  oval(x-10,y+13.5,4.4,4.4,S.steel); fill(x-11,y+12.4,2,2,S.red[3])
}
function truss(x,y,n,vertical) {
  const p=(a,b)=>vertical?[x+b,y+a]:[x+a,y+b]
  for (let i=0;i<n;i+=12) { limb(...p(i,-5),...p(min(n,i+12),5),.7,S.dark,{b:.1}); limb(...p(i,5),...p(min(n,i+12),-5),.7,S.dark,{b:0}) }
  for (const s of [-6,6]) vertical?box(x+s-1.4,y,2.8,n,.8,S.steel,{cyl:1,b:-.12}):box(x,y+s-1.4,n,2.8,.8,S.steel,{b:-.12})
}
function mast(x,y,s) {
  box(x-15,y-5,30,13,2,S.steel,{b:-.05}); vent(x-12,y-3,12,9); fill(x+3,y-2,7,1.6,S.gold[3]); fill(x+3,y+2,4,1.4,S.green[3])
  for (const [dx,h] of [[-12,20],[-7,28],[4,15]]) { limb(x+dx,y-5,x+dx,y-5-h,.6,S.steel); oval(x+dx,y-6-h,1.5,1.5,S.red) ; if (h>18) for (const j of [6,11]) line(S.steel[3],[x+dx-3,y-5-j],[x+dx+3,y-5-j]) }
  oval(x+s*13,y-9,9.4,7.4,S.steel); oval(x+s*13.6,y-9.4,7.4,5.6,S.dark,{b:.1}); line(S.steel[5],[x+s*13,y-9],[x+s*16,y-16]); oval(x+s*16,y-16.4,1.3,1.3,S.gold)
}
function canister(x,y) {
  box(x-9,y,18,36,2,S.dark,{b:.06})
  for (const dx of [-4.2,4.2]) { box(x+dx-3.4,y+2,6.8,30,3,S.white,{cyl:1}); fill(x+dx-3,y+8,6,3,S.red[3]); fill(x+dx-3,y+24,6,1.6,S.steel[2]) }
}
export function paintDeck() {
  begin(W,H,0,0)
  const q=random(444)
  truss(208,70,350,true); truss(460,70,350,true); truss(200,140,50); truss(430,140,60); truss(200,346,50); truss(430,346,60)
  for (const a of [[48,22,6],[506,22,5],[510,450,5],[62,424,5]]) solar(...a)
  for (const a of [[176,44,1],[466,52,-1],[212,470,-1],[462,474,1]]) mast(...a)
  for (const a of [[222,196],[450,196],[222,306],[452,316]]) canister(...a)
  links.forEach(bridge)
  for (const r of Object.values(rooms)) hull(r,q)
  for (const r of Object.values(rooms)) doors(r)
  return finish().image
}
