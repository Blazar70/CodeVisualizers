import { W, H, rooms, fixtures, links } from './station-map.js'
import { elapsed, name } from './station-state.js'
import { canvas, lighting, paint, space } from './station-light.js'
export { paint }

const ink = '#080e1b', iron = '#303b4a', steel = '#697b8f', light = '#a3b9bf'
const amber = '#ffb04a', ice = '#70eaff', lime = '#7bff91'
const round = Math.round, sin = Math.sin, cos = Math.cos
function rng(seed) {
  return () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}
let c
const box = (x,y,w,h,color) => {
  c.fillStyle = color
  c.fillRect(round(x),round(y),w,h)
}
function line(x,y,X,Y,color,w=1) {
  const n = Math.max(1,Math.abs(X-x),Math.abs(Y-y))
  for (let i=0;i<=n;i++) box(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,color)
}
function oval(x,y,rx,ry,color) {
  for (let j=-ry;j<=ry;j++) {
    const d = round(rx*Math.sqrt(1-(j*j)/((ry+.3)**2)))
    box(x-d,y+j,d*2+1,1,color)
  }
}
function rim(x,y,w,h,fill,edge=steel,border=ink) {
  box(x-1,y-1,w+2,h+3,border)
  box(x,y,w,h,fill)
  box(x,y,w,1,edge)
  box(x,y,1,h-1,edge)
  box(x+1,y+h-1,w-1,1,'#00000060')
  box(x+w-1,y+1,1,h-1,'#00000050')
}
function lamp(x,y,color,w=4) {
  box(x-1,y-1,w+2,4,ink)
  box(x,y,w,2,color)
  box(x+1,y,w-2,1,'#fffedc')
}
function pipe(x,y,len,vertical,metal=steel) {
  const rect = (a,b,w,h,col) => vertical ? box(x+b,y+a,h,w,col) : box(x+a,y+b,w,h,col)
  rect(0,0,len,5,ink)
  rect(0,1,len,3,metal)
  rect(0,1,len,1,'#ffffff55')
  rect(0,3,len,1,'#05041988')
  for (let i=5;i<len-3;i+=17) {
    rect(i,-1,4,7,ink)
    rect(i+1,-1,2,6,metal)
    rect(i+1,0,2,1,light)
  }
}
function vent(x,y,w,h) {
  rim(x,y,w,h,ink,steel)
  for (let i=2;i<w-1;i+=3) box(x+i,y+1,1,h-2,iron)
}
function hazard(x,y,w) {
  box(x,y,w,4,ink)
  for (let i=1;i<w-3;i+=6) line(x+i,y+3,x+i+3,y,'#dc9440',2)
}
function bridge(l) {
  const {x,y,length:n,vertical:v} = l
  const rect = (a,b,w,h,col) => v ? box(x+b,y+a,h,w,col) : box(x+a,y+b,w,h,col)
  rect(-7,-17,n+14,37,ink)
  rect(-5,-10,n+10,20,iron)
  for (let i=0;i<n;i+=5) {
    rect(i,-9,4,18,'#46556a')
    rect(i,-5,4,10,'#293447')
    rect(i,-8,1,16,'#7a859755')
  }
  for (const side of [-1,1]) {
    const d = side*14-2
    pipe(x+(v?d:-4),y+(v?-4:d),n+8,v)
    rect(-4,side*10,n+8,2,side>0?'#e28a4d':'#52b6d2')
    rect(-4,side*16,n+8,1,side>0?'#b76f97':'#9f8add')
    for (let i=5;i<n;i+=15) {
      rect(i-1,side*13-1,3,2,'#fff1da')
    }
    for (let i=2;i<n;i+=13) rect(i,side*7,3,1,side>0?'#ffc678':'#90ffe2')
  }
}
function detail(r) {
  const {id,x,y,w,h,color:k} = r
  const cx=x+w/2, cy=y+h/2
  const trace = (x,y,X,Y,k) => {
    line(x-1,y-1,X-1,Y-1,ink,4)
    line(x,y,X,Y,k,2)
    line(x,y,X,Y,'#fffede47')
  }
  if (id==='core') {
    for (const s of [-1,1]) {
      for (const j of [0,6]) {
        const a = cx+s*(22+j), b = cx+s*(49+j)
        trace(a,y+27,a,y+48,steel)
        trace(a,y+48,b,y+70,'#3b8c78')
        trace(b,y+70,b,y+109,steel)
        trace(b,y+109,cx+s*(38+j),y+122,'#3b8c78')
        trace(cx+s*(38+j),y+122,cx+s*(38+j),y+132,steel)
      }
      pipe(cx+s*77,y+49,50,true)
      lamp(cx+s*77-1,y+94,k,7)
      vent(cx+s*24-8,y+108,16,11)
    }
    for (let i=0;i<40;i++) {
      const a=i*Math.PI/20
      const px=cx+round(38*cos(a)), py=cy+round(31*sin(a))
      box(px-2,py-2,5,5,ink)
      box(px-1,py-1,3,3,steel)
    }
  }
  if (id==='hangar') {
    for (const s of [-1,1]) {
      pipe(cx+s*40,y+23,h-36,true)
      for (let j=30;j<h-14;j+=14) lamp(cx+s*31-2,y+j,k,4)
    }
    for (let j=25;j<h-16;j+=7) box(cx-26,y+j,52,1,'#1e2638')
    hazard(cx-26,y+92,52)
  }
  if (id==='archive' || id==='comms') {
    for (const f of fixtures.filter(f=>f.room===r)) {
      pipe(f.x-6,f.y-19,24,true,'#627185')
      pipe(f.x+2,f.y-19,24,true,'#94705c')
    }
    for (let j=30;j<h-16;j+=7) {
      for (const s of [-1,1]) box(cx+s*(id==='archive'?23:13),y+j,1,4,'#82d7ea80')
    }
  }
  if (id==='forge') {
    for (const dx of [14,72,99,157]) pipe(x+dx,y+25,98,true,'#ae6c46')
    for (const dy of [30,82]) {
      pipe(x+18,y+dy,140,false,'#b7774f')
      lamp(x+85,y+dy+1,amber,7)
    }
  }
  if (id==='engine') {
    for (const dx of [16,48,80,112,144,176]) pipe(x+dx-2,y+26,h-40,true,'#845f46')
    for (const dy of [44,76,108,140]) pipe(x+14,y+dy,w-28,false)
  }
  if (id==='lounge') {
    for (let i=0;i<7;i++) {
      oval(cx,cy+8,66-i,42-i,['#191622','#ad6643','#e99c58','#642e31','#a95336','#53262d','#53262d'][i])
    }
    for (const s of [-1,1]) {
      for (let j=0;j<3;j++) lamp(cx+s*80-3,y+61+j*17,k,6)
      pipe(cx+s*74,y+102,20,true,'#965338')
      vent(cx+s*63-7,y+107,14,11)
    }
  }
  for (const dx of [11,w-20]) {
    for (const dy of [9,h-17]) {
      rim(x+dx,y+dy,9,8,iron)
      box(x+dx+2,y+dy+2,5,4,ink)
      lamp(x+dx+2,y+dy+3,k,5)
    }
  }
}
function hull(r,rand) {
  const {x,y,w,h,color:k} = r
  // A stepped pressure hull, then an inset deck and a tall service wall.
  for (const [d,col] of [[-7,'#111626'],[-5,'#344258'],[-4,ink],[-2,steel],[0,iron],[3,ink],[6,'#475568'],[8,ink]]) {
    const cut = 8
    box(x+d+cut,y+d,w-2*d-cut*2,h-2*d,col)
    box(x+d,y+d+cut,w-2*d,h-2*d-cut*2,col)
    for (let j=1;j<cut;j++) {
      box(x+d+cut-j,y+d+j,w-2*d-cut*2+j*2,1,col)
      box(x+d+cut-j,y+h-d-j-1,w-2*d-cut*2+j*2,1,col)
    }
  }
  for (let j=y+10;j<y+h-10;j+=16) for (let i=x+10;i<x+w-10;i+=16) {
    const a = Math.min(16,x+w-10-i), b = Math.min(16,y+h-10-j)
    box(i,j,a,b,'#1c2635')
    box(i,j,a-1,b-1,'#414954')
    box(i,j,a-1,1,'#bcd4df33')
    box(i+1,j+1,a-2,b-2,['#00031022','#10142323','#f9fdee06','#00000000'][Math.floor(rand()*4)])
    for (let t=0;t<6;t++) box(i+rand()*(a-2),j+rand()*(b-2),1,1,rand()<.5?'#c1e0f325':'#05051144')
    if (b>12 && a>12) {
      box(i+1,j+2,1,1,ink)
      box(i+13,j+12,1,1,ink)
      if (rand()<.12) vent(i+3,j+4,9,7)
      else if (rand()<.3) box(i+4,j+12,7,1,'#02051c40')
    }
  }
  for (const side of [x+2,x+w-9]) {
    pipe(side,y+10,h-20,true)
    for (let j=y+16;j<y+h-18;j+=24) {
      rim(side-1,j,8,13,iron)
      box(side+1,j+2,4,7,ink)
      box(side+2,j+3,2,5,k)
    }
  }
  pipe(x+8,y+1,w-16,false)
  pipe(x+8,y+h-7,w-16,false,'#857367')
  box(x+10,y+7,w-20,14,ink)
  box(x+10,y+21,w-20,5,'#05092377')
  for (let i=x+11; i<x+w-18; i+=16) {
    rim(i,y+7,13,12,iron)
    if (rand()<.52) {
      box(i+2,y+2+8,9,6,ink)
      for (let t=0;t<5;t++) box(i+3+rand()*6,y+11+rand()*3,2,1,k)
    } else vent(i+2,y+9,9,8)
    if ((i-x-11)%48===0) {
      lamp(i+1,y+19,k,10)
      lamp(i+2,y+h-9,k,7)
    }
    box(i,y+h-3,2,1,light)
  }
  for (const d of r.doors) {
    const {x:X,y:Y,vertical:v} = d
    const rect = (a,b,w,h,col) => v ? box(X+b,Y+a,h,w,col) : box(X+a,Y+b,w,h,col)
    const depth = v && Y===y ? 24 : 12
    const start = (v?Y===y:X===x)? -6 : -depth
    rect(start,-11,depth+6,22,'#263345')
    for (let i=0;i<depth+6;i+=4) rect(start+i,-11,2,22,'#46566a')
    for (const b of [-13,11]) {
      rect(start,b,depth+6,3,ink)
      rect(start+1,b,depth+4,1,k)
      rect(-2,b-1,5,5,steel)
      rect(-1,b,3,2,'#ecfff8')
    }
  }
}
function dish(x,y,k) {
  pipe(x-2,y-1,14,true)
  rim(x-10,y+8,21,5,steel)
  oval(x,y-6,19,15,ink)
  oval(x,y-7,17,14,'#adc5cf')
  oval(x,y-8,15,12,'#405972')
  oval(x,y-8,12,10,'#243c53')
  for (let i=0;i<8;i++) line(x,y-8,x+round(15*cos(i*.785)),y-8+round(12*sin(i*.785)),steel)
  oval(x,y-8,6,5,light)
  line(x,y-8,x+8,y-20,ink,3)
  line(x,y-8,x+8,y-20,'#f8fad0')
  lamp(x+7,y-20,k)
}
function fixture(f) {
  const {x,y,w,h,type,room:{color:k}} = f, left=x-w/2
  if (type==='berth') return
  box(left-2,y-h/2,w+5,h+4,'#04071080')
  if (type==='dish') return dish(x,y,k)
  if (type==='cards') {
    for (const p of rooms.lounge.spots) {
      rim(p.x-7,p.y-4,14,10,'#602f33','#dc875e')
      box(p.x-5,p.y+2,10,2,'#ad523f')
    }
    for (const [s,col] of [[4,ink],[2,'#b67742'],[0,'#73412c'],[-2,'#181e25'],[-4,'#318760'],[-6,'#17533f']]) {
      box(x-22,y-16-s,44,32+s*2,col)
      box(x-32-s,y-7,64+s*2,14,col)
      for (let i=0;i<10+s;i++) {
        box(x-22-i,y-16-s+i,44+i*2,1,col)
        box(x-22-i,y+15+s-i,44+i*2,1,col)
      }
    }
    for (const i of [-17,-11,8,14]) {
      box(x+i,y-4,5,7,'#fff2d2')
      box(x+i+1,y-3,2,2,i>0?ink:'#ed454c')
    }
    for (let i=0;i<9;i++) oval(x-5+(i%3)*4,y-6+Math.floor(i/3)*5,1,1,[amber,'#ff726d',ice][i%3])
    return
  }
  if (type==='motor') {
    rim(x-10,y-11,20,18,iron)
    pipe(x-11,y+4,22,false)
    oval(x,y-4,9,8,ink)
    oval(x,y-4,7,7,steel)
    oval(x,y-4,6,6,'#131e2a')
    for (let i=0;i<5;i++) line(x,y-4,x+round(cos(i*1.257)*5),y-4+round(sin(i*1.257)*5),'#34465a',2)
    oval(x,y-4,2,2,steel)
    return
  }
  if (type==='tank' || type==='coil') {
    const r=w/2
    rim(x-r,y-14,w,23,'#1c2c3d')
    box(x-r+3,y-15,w-6,22,k+'80')
    box(x-r+5,y-16,2,22,'#cdffe6')
    for (const j of [-16,-10,2,6]) {
      rim(x-r-1,y+j,w+2,3,iron,light)
      if(j===-10) lamp(x-2,y+j,k)
    }
    return
  }
  if (type==='crate') {
    rim(x-12,y-14,24,24,'#584942','#be945c')
    rim(x-9,y-11,18,16,'#302f3a')
    for (const t of [-1,1]) line(x-8,y-3-7*t,x+7,y-3+7*t,'#927256',2)
    hazard(x-9,y+6,18)
    box(x-4,y-5,7,4,'#e3cc93')
    return
  }
  rim(left,y-12,w,20,iron)
  vent(left+2,y+3,w-4,4)
  if (type==='rack') {
    for (const j of [-19,-11,-3]) {
      rim(left,y+j,w,7,ink)
      for (let i=3;i<w-3;i+=4) {
        box(left+i,y+j+1,3,5,'#356595')
        box(left+i,y+j+2,2,3,(i+j)%3?k:'#baddff')
      }
    }
  } else if (type==='anvil') {
    rim(left+1,y-10,w-2,12,'#754235','#da9560')
    rim(x-10,y-17,20,16,ink,'#c36b47')
    box(x-7,y-14,14,9,'#db4523')
    box(x-5,y-11,10,6,'#ffb632')
    box(x-3,y-9,6,4,'#fff4a0')
    pipe(left+2,y-16,16,true)
    hazard(x-16,y+2,32)
    lamp(x+13,y-6,amber,6)
  } else if (type==='scope') {
    for (const dx of [-12,12]) {
      rim(x+dx-10,y-17,20,14,'#073241')
      for (let i=-8;i<8;i++) box(x+dx+i,y-10+sin(i*.8)*3,1,2,k)
      lamp(x+dx-3,y,k,6)
    }
  } else if (type==='bar') {
    rim(left,y-11,w,12,'#904b33','#e7ab6c')
    for (let i=0;i<6;i++) {
      const col = [lime,amber,ice][i%3]
      box(left+4+i*6,y-15,2,8,col)
      box(left+3+i*6,y-12,4,6,col)
      box(left+3+i*6,y-10,4,2,'#fffddd')
    }
  } else {
    rim(x-10,y-20,20,24,'#863749','#ff9458')
    oval(x,y-13,7,7,ink)
    oval(x,y-13,5,5,'#ff5888')
    oval(x,y-13,2,2,amber)
    lamp(x-6,y-3,k,12)
  }
}


function exterior(rand) {
  // Folded photovoltaic wings on the sunward side.
  for (const [x,y,n] of [[48,21,6],[495,22,5],[517,447,4],[109,418,4]]) {
    pipe(x-14,y+11,n*22+32,false,'#665749')
    pipe(x+23,y-9,54,true)
    for (let i=0;i<n;i++) {
      rim(x+i*22,y,20,27,'#18223f','#576588')
      for (let j=0;j<3;j++) for (let m=0;m<4;m++) {
        const u=x+i*22+j*6+1, v=y+m*6+2
        box(u,v,5,5,'#2f3b67')
        box(u,v,1,5,'#4d5484')
        box(u+1,v,4,1,'#434e7a')
      }
      box(x+i*22,y+13,20,1,'#807c90')
    }
    lamp(x-9,y+12,'#fd8371')
  }
  for (const [x,y,s] of [[292,143,-1],[382,330,1],[47,235,1],[640,235,-1],[173,42,1]]) {
    pipe(x-31,y,67,false)
    pipe(x+s*23,y-13,29,true,'#947965')
    for (let i=0;i<8;i++) {
      const u=x-29+round(rand()*54), len=7+round(rand()*15)
      box(u,y-len,1,len,'#8d8e92')
      box(u-1,y-len,3,2,i%2?amber:light)
    }
    rim(x-16,y-5,33,13,iron)
    vent(x-13,y-3,16,8)
    lamp(x+6,y,amber,6)
    oval(x+s*13,y-6,11,7,ink)
    oval(x+s*13,y-7,10,6,light)
    oval(x+s*13,y-8,9,5,'#53596a')
    for (let j=-1;j<2;j++) line(x+s*13+j*7,y-7,x+s*15,y-15,'#c6bcaa')
  }
  for (const r of Object.values(rooms)) {
    const {x,y,w,h} = r
    for (const side of [-1,1]) {
      const px = side<0 ? x-14 : x+w+7
      pipe(px,y+22,h-40,true,'#344358')
      for (let i=30;i<h-23;i+=29) {
        rim(px-1,y+i,9,14,'#1d283a','#405269')
        box(px+1,y+i+2,5,8,ink)
        box(px+2,y+i+3,1,6,steel)
      }
    }
    for (let i=0;i<7;i++) {
      const px = x+16+Math.floor(rand()*(w-32))
      const len = 8+Math.floor(rand()*19)
      const py = y+h+len
      box(px,y+h,2,len,iron)
      box(px+1,y+h,1,len,steel)
      box(px-2,py-6,6,3,iron)
      box(px,py,2,1,amber)
    }
  }
  for (const x of [213,453]) {
    pipe(x-4,62,360,true,'#344050')
    pipe(x+9,88,302,true,'#584d4a')
    for (let i=73;i<416;i+=14) {
      line(x,i,x+8,i+12,'#3b4655',2)
      line(x+8,i,x,i+12,'#242e3f',2)
      box(x-6,i,22,2,'#495464')
    }
    for (const y of [95,239,372]) {
      pipe(x-21,y,49,false)
      rim(x-6,y-8,17,19,iron)
      vent(x-4,y-5,13,10)
      lamp(x,y+6,amber)
    }
  }
  for (const x of [206,469]) {
    for (const y of [113,328]) {
      pipe(x-4,y,43,true,'#86573f')
      rim(x-5,y+3,12,34,iron)
      for (const dx of [0,5]) {
        box(x-4+dx,y+6,4,28,'#828091')
        box(x-3+dx,y+6,1,28,'#e0b78e')
        for (const j of [9,15,29]) box(x-4+dx,y+j,4,3,'#81402d')
      }
      lamp(x-1,y+36,'#fc666b')
    }
  }
}
function ship(x,y,k) {
  oval(x,y+6,29,15,'#071125aa')
  for (const side of [-1,1]) {
    for (let i=0;i<17;i++) {
      const px = x+side*(8+i)
      box(px,y-10+i,side*3,25-i,ink)
      box(px,y-8+i,side*2,20-i,'#8498af')
    }
    const px=x+side*18
    rim(px-4,y-5,9,22,steel,light)
    rim(px-3,y-7,7,12,'#b7c8d3')
    box(px-3,y+6,7,4,'#d15e48')
    lamp(px-3,y+17,k,7)
  }
  for (const [rx,ry,col] of [[11,23,ink],[10,22,'#6a819c'],[8,21,'#cad5d4'],[6,16,'#edf5e6']]) oval(x,y-3,rx,ry,col)
  oval(x,y-9,7,10,iron)
  oval(x,y-10,5,8,'#14789f')
  box(x-3,y-15,2,7,'#86ebff')
  box(x-8,y+6,17,4,'#da664a')
  rim(x-6,y+12,13,6,steel)
  lamp(x-4,y+18,k,9)
}
function reactor({used,color}) {
  // Clockwise segments stay visible even when a robot stands on the central pad.
  for (let i=0;i<40;i++) {
    const a=i*Math.PI/20-Math.PI/2, x=336+round(38*cos(a)), y=240+round(31*sin(a))
    box(x-1,y-1,3,3,i*2.5<used?color:'#39485a')
    if (i*2.5<used) box(x-1,y-1,2,1,'#ffffde')
  }
}
function pedestal(x,y,k,lit,compact) {
  if (compact) {
    oval(x,y,15,9,ink)
    oval(x,y,14,8,k)
    oval(x,y,12,7,iron)
    return
  }
  for (const [r,col] of [[22,ink],[20,steel],[19,iron],[16,k],[15,ink],[12,iron]]) oval(x,y,r,round(r*.6),col)
  for (let i=0;i<12;i++) {
    const angle = i*Math.PI/6
    box(x+18*cos(angle)-1,y+11*sin(angle)-1,3,2,i%3?k:light)
  }
  if (lit) {
    for (const side of [-1,1]) {
      rim(x+side*18-2,y-19,5,20,iron)
      box(x+side*18-1,y-17,3,13,k)
      lamp(x+side*18-2,y-22,k,5)
    }
    for (const dx of [-14,-10,9,13]) box(x+dx,y-26,2,26,k+'54')
    box(x-13,y-32,27,32,k+'16')
    oval(x,y-1,10,5,k+'77')
  }
}
function robot(a,t,selected) {
  const x=round(a.x), y=round(a.y), k=paint(a), main=a.ag==null
  const moving = a.path.length>0, stride=moving?Math.floor(a.step/4)%4:0
  const id=a.room.id, seated=!moving && a.waiting, back=a.dir==='up'
  const side = a.dir==='left'?-1:a.dir==='right'?1:0
  const d = main?3:0, pulse=sin(t/140)>0?2:0
  const b = y-9-d+(seated?4:0)-(stride%2)
  const head = b-8-d
  oval(x,y+1,9+d,3,'#04071299')
  if (selected) {
    oval(x,y,12+d,5,'#c3ffb4')
    oval(x,y,10+d,4,iron)
  }
  for (const s of [-1,1]) {
    const foot = x+s*(3+round(d/2)), lift = seated ? 3 : stride === (s>0?1:3)?3:0
    box(foot-2,b+2,5,8,ink)
    rim(foot-2,y-4-lift,5,4,steel,light)
    box(foot-2,y-3-lift,4,1,k)
  }
  rim(x-5-d,b-4,11+2*d,9+d,iron,light)
  box(x-4-d,b-3,9+2*d,5+d,k)
  box(x-3,b-2,7,4,ink)
  box(x-1,b-1,3,2,back?amber:'#ecfffd')
  for (const s of [-1,1]) {
    const reach = moving ? (stride===(s>0?3:1)?3:0) :
      ({core:0,archive:4,engine:2,comms:3,forge:5,hangar:1,lounge:3}[id]||0)+(s>0?pulse:0)
    const ax = x+s*(7+d)
    rim(ax-2,b-3-reach,5,6,k,'#fff3cf')
    box(ax-2,b+2-reach,5,3,ink)
    box(ax-1,b+2-reach,3,2,light)
  }
  rim(x-6-d,head-5,13+2*d,11+d,k,'#fff6e0')
  if (main) {
    for (const s of [-1,1]) {
      rim(x+10*s-1,head-2,3,6,steel,light)
      box(x+10*s,head,1,3,k)
      box(x+8*s-1,b-2,3,3,'#fbf6cf')
    }
    box(x-5,head-7,11,2,ink)
    box(x-4,head-7,9,2,k)
    box(x-2,head-7,3,3,'#fff6d9')
  }
  box(x-4-d,head-6,9+d*2,2,'#ffeacf')
  box(x-4-d,head-4,4,2,'#ffffffaa')
  if (!back) {
    const l = x-5-d+side*3
    box(l,head-2,11+2*d-Math.abs(side)*2,6,ink)
    for (const s of [-1,1]) box(x+s*3+side*3,head-1,2,3,'#d9ffff')
  } else {
    box(x-4,head-1,9,3,'#253040')
    box(x-2,head,5,1,k)
  }
  box(x+5,head-10,1,5,light)
  box(x+4,head-11,3,2,main?'#ffffb5':k)
  if (main && a.session.advice?.level===2) {
    // A little straw broom beside the antenna.
    line(x+12,head-5,x+19,head-15,ink,3)
    line(x+13,head-5,x+20,head-15,'#f8d296',1)
    for (let i=0;i<7;i++) line(x+13,head-6,x+7+i,head-2+round(i/2),i%2?amber:'#ffe795',2)
    line(x+11,head-6,x+14,head-4,'#d95c42',2)
  }
  if (!moving && !a.ask) {
    if (id==='forge') {
      line(x+9,b-3,x+12,head-3-pulse,amber,2)
      box(x+9,head-5-pulse,8,4,light)
      const f=t%800/800
      if (f<.72) for (let i=0;i<7;i++)
        box(x+10+sin(i*13)*f*23,b-9-f*(23+i*3)+30*f*f,2,2,i%2?amber:'#fff69e')
    } else if (id==='archive' || id==='comms') {
      rim(x-13,b-9,7,10,'#0f4563')
      box(x-12,b-8,5,6,id==='archive'?ice:lime)
      box(x-11,b-7+pulse,4,1,steel)
    } else if (id==='engine') {
      line(x+8,b-2,x+13,b-12,light,2)
      box(x+11,b-13,6,3,steel)
    } else if (seated) {
      box(x+6,b-3,5,7,'#fffad2')
      box(x+7,b-2,2,2,'#fd604f')
    } else if (id==='hangar') box(x+9,b-10,2,9,amber)
  }
}
function motor(p,t,now,rotor,slow) {
  const {x,y} = p.motor
  if (p.error) {
    oval(x,y-4,7,7,'#ce302d')
    lamp(x-3,y+5,'#ff6653',6)
    if (now>=p.smoke) return
    for (let i=0;i<6;i++) {
      const f = (t/1000+i/6)%1
      oval(x+sin(i*4+f*4)*5,y-4-24*f,2+round(f*3),3,'#f4514588')
    }
    return
  }
  c.drawImage(rotor,x-9,y-12)
  if (slow) lamp(x-3,y+5,'#ffad35',10+round(3*sin(t/480)))
}
function spin(t) {
  const x=9,y=12
  c.clearRect(0,0,18,22)
  for (let i=0;i<4;i++) {
    const angle = t/220 + i*Math.PI/2
    line(x-1,y-5,x+round(cos(angle)*5)-1,y-5+round(sin(angle)*5),amber,2)
  }
  lamp(x-3,y+5,rooms.engine.color,6)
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
  const ctx = screen.getContext('2d',{alpha:false}), rand = rng(444)
  const deck = canvas(W,H), equipment=canvas(W,H)
  const background=space(rng(172))
  c=deck.getContext('2d')
  exterior(rand)
  links.forEach(bridge)
  for (const r of Object.values(rooms)) { hull(r,rand); detail(r) }
  // Both floor reflections and cast shadows must stop behind the equipment.
  c=equipment.getContext('2d')
  fixtures.forEach(fixture)
  const light=lighting(deck)
  const rotor=canvas(18,22), shuttles=new Map(), poses=new WeakMap()
  // Reuse pixel sprites at deck resolution. Only the current pose of each robot
  // is retained, so finished helpers and their sprites can be collected together.
  function drawRobot(a,t,selected) {
    if (a.room===rooms.forge && !a.path.length) return robot(a,t,selected)
    const key=[a.dir,a.room.id,a.waiting,a.path.length?Math.floor(a.step/4)%4:-1,
      sin(t/140)>0,selected,a.session.advice?.level,paint(a)].join('/')
    let pose=poses.get(a)
    if (pose?.key!==key) {
      const image=pose?.image || canvas(48,48)
      c=image.getContext('2d')
      c.clearRect(0,0,48,48)
      robot({...a,x:24,y:40},t,selected)
      c=ctx
      pose={image,key}
      poses.set(a,pose)
    }
    ctx.drawImage(pose.image,round(a.x)-24,round(a.y)-40)
  }
  return (world,cam,now,reduce,follow,hover,selected,fitScale,low=false) => {
    const {width:w,height:h} = screen, z=cam.z, t=reduce?0:now%3600000
    const ox=round(w/2-cam.x*z), oy=round(h/2-cam.y*z)
    const visible=(x,y,r=40)=> x*z+ox>=-r*z && x*z+ox<=w+r*z && y*z+oy>=-r*z && y*z+oy<=h+r*z
    c=ctx
    ctx.imageSmoothingEnabled=false
    background(ctx,ox,oy,t,low)
    ctx.save()
    ctx.translate(ox,oy)
    ctx.scale(z,z)
    const left=Math.max(0,Math.floor(-ox/z)), top=Math.max(0,Math.floor(-oy/z))
    const sw=Math.min(W-left,Math.ceil(w/z)+2), sh=Math.min(H-top,Math.ceil(h/z)+2)
    if (sw>0 && sh>0) ctx.drawImage(deck,left,top,sw,sh,left,top,sw,sh)
    const crew=[...world.crew.values()]
    const flights=crew.filter(a=>a.flight), ships=[]
    if (!flights.length) {
      const u=reduce?1:(now-world.launch)/1800
      // Ascend, clear the hull, then restore the docked shuttle.
      if (u<.7 || u>=1) ships.push({x:336,y:62-(u<1?round(220*u*u):0),k:rooms.hangar.color})
    }
    for (const a of flights) {
      const progress=a.leaving ? 1-a.flight/.55 : a.flight/.55
      ships.push({x:round(a.x),y:round(a.y)-23-round(progress*118),k:paint(a)})
    }
    const jobs=world.machines
    const frame=light.prepare(ctx,world,crew,jobs,now,low,reduce,ships)
    if (sw>0 && sh>0) ctx.drawImage(equipment,left,top,sw,sh,left,top,sw,sh)
    for (const {x,y,k} of ships) if (visible(x,y)) {
      if (!shuttles.has(k)) {
        const sprite=canvas(64,56)
        c=sprite.getContext('2d')
        ship(32,28,k)
        shuttles.set(k,sprite)
        c=ctx
      }
      ctx.drawImage(shuttles.get(k),x-32,y-28)
    }
    const {gauge}=frame
    reactor(gauge)
    if (now<world.clashUntil) {
      const {x,y,w}=rooms.forge
      c.shadowColor='#ff5d32'
      c.shadowBlur=14
      lamp(x+w/2-9,y+14,'#ff5935',18)
      c.shadowBlur=0
    }
    for (const {pad:{x,y}} of world.sessions.values()) {
      if (visible(x,y)) pedestal(x,y,gauge.color,crew.some(a=>a.x===x&&a.y===y),world.sessions.size>3)
    }
    for (const {x,y,color} of frame.pulses) {
      box(x-2,y-2,5,5,color)
      box(x-1,y-1,3,3,'#fffddf')
    }
    if (jobs.length) {
      c=rotor.getContext('2d')
      spin(t)
      c=ctx
      for (const p of jobs) if (visible(p.motor.x,p.motor.y,55)) motor(p,t,now,rotor,world.slow(p,now))
    }
    for (const a of crew.sort((a,b)=>a.y-b.y)) if (!a.flight && visible(a.x,a.y)) drawRobot(a,t,a.id===follow)
    light.finish(ctx,frame,jobs,ships,t,low,reduce)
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
    const robots=crew.filter(a=>!a.flight && visible(a.x,a.y))
    for (const a of robots) {
      const x=ox+a.x*z, y=oy+(a.y-34)*z
      if (a.ask) label(ctx,x,y,'NEEDS YOU','#ffca65',12,taken)
      if (now<a.speechUntil) label(ctx,x,y-4,speech(a.message),'#e3f5ed',12,taken,'speech')
    }
    const priority=a=>a===hover || a.id===follow
    for (const a of robots.sort((a,b)=>priority(b)-priority(a))) {
      if (!priority(a) && z<2.2*fitScale) continue
      const text=a.ag==null ? a.session.project : name(a)
      label(ctx,ox+a.x*z,oy+a.y*z+14,shorten(text,24),paint(a),12,taken,a===hover?'focus':'name')
    }
  }
}
