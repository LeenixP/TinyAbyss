import * as T from 'three'
import { Masonry, tint, type XYZ } from '../engine/scene/masonry'

const bark = 0x683f31, timber = 0xa8683b, pine = 0xd59352, band = 0x42505a
const cream = 0xffdfa0, slate = 0x869194, ochre = 0xeeb546
const tau = Math.PI * 2

/** 端点是梁端或柱脚中心，可复用到屋架、风帆支杆和路牌。 */
export function beam(m: Masonry, from: XYZ, to: XYZ, w: number, col: number, n = 4) {
  const a = new T.Vector3(...from), b = new T.Vector3(...to)
  const axis = b.clone().sub(a).normalize()
  const s = Math.abs(axis.y) > .99 ? new T.Vector3(0,0,1) : new T.Vector3(0,1,0)
  s.cross(axis).normalize().multiplyScalar(w * .5)
  const t = new T.Vector3().crossVectors(s, axis)
  const ring = (p: T.Vector3) => Array.from({length:n}, (_,i): XYZ => {
    const u = (i + .5) * tau / n
    return p.clone().addScaledVector(s, Math.cos(u)).addScaledVector(t, Math.sin(u)).toArray()
  })
  m.loft([ring(a),ring(b)], col, [.95,1.12])
}

/** 旗杆与三角旗：杆顶高度 h，旗面朝 +X 展开。 */
export function banner(m: Masonry, x: number, y: number, z: number, h: number, col: number) {
  m.cylinder(x,y+h*.5,z,.05,.035,h,5,bark)
  m.quad([x,y+h,z],[x+.62,y+h-.08,z-.1],[x+.62,y+h-.62,z-.1],[x,y+h-.56,z],col)
  m.tri([x+.62,y+h-.08,z-.1],[x+.98,y+h-.32,z-.05],[x+.62,y+h-.62,z-.1],col,.85)
  m.tri([x+.1,y+h-.2,z],[x+.3,y+h-.32,z-.06],[x+.1,y+h-.44,z],cream)
}

function pennant(m: Masonry, x: number, y: number, z: number, h: number, col: number) {
  m.cylinder(x,y+h*.5,z,.069,.044,h,6,bark)
  m.rock(x,y+h,z,.17,.24,.17,ochre,[0,0,0],true)
  const swatch = (d: number, s: number, color: number) => {
    const p = y+h-d
    m.quad([x,p,z],[x+.47,p-.05,z-.16],[x+.47,p-.05-s,z-.16],[x,p-s,z],color)
    m.tri([x+.47,p-.05,z-.16],[x+.96,p+.04-s*.5,z-.035],[x+.47,p-.05-s,z-.16],color,.88)
  }
  swatch(.09,.52,col)
  m.tri([x+.11,y+h-.23,z],[x+.35,y+h-.37,z-.09],[x+.11,y+h-.51,z],cream)
}

/** 手工拼搭三段瓦顶。正面为 +Z，g 表示透光的玻璃和灯罩。 */
export function roof(m: Masonry, x: number, y: number, z: number, w: number, d: number, rise: number, col: number) {
  const point = (i: number, j: number, h: number): XYZ => [x+i*w*.5,y+rise*(1-Math.abs(j))+h,z+j*d*.5]
  const tiles = Math.ceil(w/.58)
  for(const side of [-1,1]) {
    const p: XYZ = [x+side*w*.46,y-.15,z]
    m.tri([p[0],y-.15,z+d*.4],[p[0],y+rise,z],[p[0],y-.15,z-d*.4],cream)
    const rows = Math.ceil(d*.94)
    for(let i=0;i<rows;i++){
      const a=i/rows*side, b=(i+1)/rows*side
      for(let j=0;j<tiles;j++){
        const l=j*2/tiles-1, r=(j+1)*2/tiles-1
        const shade=m.vary(col,.21)
        m.quad(point(l,a,0),point(r,a,0),point(r,b,.065),point(l,b,.065),shade)
        m.quad(point(l,b,.065),point(r,b,.065),point(r,b,-.024),point(l,b,-.024),shade,.68)
        m.quad(point(l,a,.005),point(l+.015,a,.005),point(l+.015,b,.068),point(l,b,.068),shade,.61)
      }
    }
    m.block(x,y-.105,z+side*(d*.5-.08),w+.02,.165,.17,bark,.019)
    for(const end of [-1,1])
      beam(m,point(end,0,0),point(end,side,-.02),.26,bark)
  }
  m.block(x,y+rise+.04,z,w+.16,.18,.23,tint(col,.72),.045)
}

export function windowPane(m: Masonry, g: Masonry, x: number, y: number, z: number) {
  m.block(x,y,z,.66,.7,.11,bark,.015)
  g.block(x,y,z+.059,.53,.58,.025,0xffc159,0)
  m.block(x,y,z+.085,.045,.58,.05,timber,0)
  m.block(x,y+.085,z+.085,.56,.05,.05,timber,0)
  m.block(x,y-.36,z+.06,.76,.1,.22,timber,.02)
}

export function cottage(m: Masonry, g: Masonry, x: number, y: number, z: number, level: number) {
  const upgraded = level >= 2
  const wall = upgraded ? 2.05 : 1.61, eaves = y+wall
  const face = z+1.04, front=x+.25
  m.block(x,y-.1,z,3.21,.65,2.32,0x65564d,.07)
  m.block(x,y+wall*.5,z,3,wall,2.05,cream,.04)
  for(const s of [-1,1]){
    m.block(x,y+.16,z+s*1.04,3.1,.34,.18,slate,.03)
    for(const a of [-1,1]){
      m.block(x+s*1.47,y+wall*.5,z+a*1.01,.17,wall+.04,.2,bark,.024)
      m.block(x+s*1.48,y+.19,z+a, .33,.49,.35,slate,.045)
    }
    m.block(x,eaves-.18,z+s*1.04,3.24,.2,.18,bark,.02)
    m.block(x+s*1.5,eaves-.18,z,.18,.2,2.24,bark,.024)
    m.block(x+s*1.51,y+.84,z,.1,.77,1.06,bark,.024)
    g.block(x+s*1.57,y+.84,z,.025,.62,.92,0xffb544,0)
    m.block(x+s*1.59,y+.84,z,.05,.69,.06,timber,0)
  }
  // 门、窗、花箱、门前三阶。
  m.block(front,y+.69,face,.97,1.4,.18,bark,.04)
  for(let i=-2;i<=2;i++)m.block(front+i*.156,y+.65,face+.101,.146,1.13,.045,m.vary(0x306770,.1),0)
  for(const s of [-1,1])m.block(front,y+.68+s*.37,face+.13,.76,.08,.055,band,0)
  m.rock(front+.24,y+.63,face+.19,.15,.17,.13,ochre)
  windowPane(m,g,x-.89,y+.91,face+.03)
  m.block(x-.89,y+.51,face+.135,.84,.22,.32,timber,.04)
  for(let i=0;i<6;i++){
    const u=x-1.18+i*.11
    m.rock(u,y+.64,face+.25,.24,.23,.21,0x497838,[0,i,0],true)
    m.rock(u,y+.73+.03*(i%2),face+.29,.14,.14,.15,i%3?0xf45239:cream)
  }
  for(let i=0;i<3;i++)
    m.block(front,y+.01-i*.06,face+.23+i*.16,1.07+i*.1,.32,.32,m.vary(slate,.11),.032)
  roof(m,x,eaves,z,3.53,2.76,1.03,upgraded ? 0x2b8790 : 0xdd5430)
  // 独立山墙及阁楼窗。
  const peak=eaves+.9
  m.block(front,eaves+.13,z+.84,1.02,.69,.83,cream,.01)
  m.tri([front-.55,eaves+.46,face+.22],[front,peak,face+.22],[front+.55,eaves+.46,face+.22],cream)
  for(const s of [-1,1]){
    m.quad([front,peak,z+.1],[front,peak,face+.39],[front+s*.68,eaves+.38,face+.39],[front+s*.68,eaves+.38,z+.1],0x84392b)
    beam(m,[front,peak,face+.39],[front+s*.68,eaves+.38,face+.39],.2,timber)
  }
  windowPane(m,g,front,eaves+.16,face+.24)
  // 门侧风灯与瓦檐托架。
  const lantern=x+1.11
  m.block(lantern,y+1.29,face+.12,.078,.072,.35,timber,.012)
  g.block(lantern,y+1.03,face+.21,.18,.31,.16,0xffca55,0)
  for(const s of [-1,1]) {
    m.block(lantern,y+1.03+s*.167,face+.21,.25,.073,.24,band,.017)
    for(let i=0;i<3;i++)m.block(x+s*1.51,eaves-.09,z-.91+i*.86,.49,.14,.14,timber,.023)
  }
  for(let i=0;i<4;i++)m.block(x-.94,eaves+.8+i*.18,z-.42,.42,.184,.44,m.vary(0x9d6041),.025)
  m.block(x-.94,eaves+1.45,z-.42,.54,.16,.56,band,.026)
  m.block(x-.94,eaves+1.54,z-.42,.37,.046,.4,0x2b2323,0)
  if(upgraded){
    // 将料箱收进前檐，给药台留出侧院。
    const u=x+1.19,v=z+1.31
    m.block(u,y+.09,v,.69,.35,.46,0x79634c,.037)
    for(const s of [-1,1]){
      m.block(u+s*.165,y+.44,v,.325,.39,.44,timber,.027)
      m.block(u+s*.165,y+.44,v,.083,.407,.466,ochre,0)
    }
  }
  if(level >= 3){
    // 加固后在右边增加带风向旗的瞭望塔，层级从俯视也可辨认。
    const u=x+1.18,v=z-.57
    for(let i=0;i<9;i++)m.cylinder(u,y+.18+.34*i,v,.66,.66,.334,8,m.vary(slate,.12))
    m.cylinder(u,y+3.22,v,.68,.84,.26,8,timber)
    g.cylinder(u,y+3.58,v,.57,.57,.57,8,0xffcc6f)
    for(let i=0;i<6;i++)m.block(u+.58*Math.sin(i*tau/6),y+3.58,v+.58*Math.cos(i*tau/6),.11,.62,.11,bark,0)
    m.cylinder(u,y+4.39,v,.96,.12,1.1,8,0x187180)
    m.cylinder(u,y+3.91,v,1,.87,.15,8,ochre)
    pennant(m,u,y+4.85,v,1.01,0xe94a31)
  }
}

export function camp(m: Masonry, x: number, y: number, z: number, lit: boolean) {
  const col=lit?0xb33927:0x746658
  m.block(x,y+.03,z,2.73,.18,2.05,0x4c3333,.03)
  for(const s of [-1,1]){
    const top=y+(lit?2.25:.46)
    m.quad([x+s*1.34,y-.16,z+1.15],[x+s*.06,top,z+.88],[x+s*.06,top,z-.89],[x+s*1.34,y-.16,z-1.15],col)
    m.tri([x+s*1.34,y-.16,z+1.15],[x+s*.06,top,z+.88],[x+s*.72,y,z+1.1],tint(col,.86))
    m.tri([x+s*1.34,y-.16,z-1.15],[x+s*.06,top,z-.88],[x,y-.2,z-1.1],0x352936)
    if(lit){
      // 缝合线沿帐篷斜面，画出山狼氏族图腾。
      const p=(u:number,v:number):XYZ=>[x+s*(.094+1.28*u),top-2.41*u,z+v]
      m.quad(p(.28,.086),p(.28,-.086),p(.61,-.07),p(.75,.09),cream)
      for(const a of [-1,1]){
        m.tri(p(.35,a*.09),p(.19,a*.53),p(.45,a*.4),cream)
        m.tri(p(.45,a*.4),p(.61,a*.07),p(.64,a*.46),cream)
        beam(m,p(.012,a*.74),p(.95,a*.9),.039,ochre)
      }
    }
    for(const i of [-1,1])beam(m,[x+s*1.49,y-.18,z+i],[x-s*.19,top+.28,z+i],.18,bark,6)
    for(let i=0;i<5;i++){
      const u=x+s*1.49,v=z-.84+i*.4,h=lit?.6+m.random()*.5:.26
      m.cylinder(u,y+h*.5-.18,v,.135,.135,h+.4,5,timber)
      m.cylinder(u,y+h+.18,v,.135,.015,.34,5,pine)
    }
  }
  if(lit){
    pennant(m,x-1.32,y,z-.1,3.46,0x7a2345)
    m.block(x,y+2.26,z,.17,.12,2.02,bark,.02)
    m.rock(x,y+1.89,z+1.07,.52,.47,.36,cream)
    for(const s of [-1,1])m.rock(x+s*.08,y+1.93,z+1.21,.11,.14,.082,0x271e27)
    for(let j=0;j<3;j++)m.block(x-.09+j*.09,y+1.72,z+1.12,.07,.16,.14,cream,0)
  }
}

export function ruins(m: Masonry, g: Masonry, x: number, y: number, z: number) {
  for(let i=0;i<12;i++){
    const a=i*tau/12
    m.block(x+1.14*Math.sin(a),y-.08,z+.74+1.14*Math.cos(a),.54,.26,.62,m.vary(0x798885),.04,a,1)
  }
  for(const s of [-1,1]){
    const u=x+s*1.08
    for(let i=0;i<5;i++){
      const w=(i===0||i===4)?1.04:.74
      m.block(u,y+.2+i*.46,z,w,.45,w,m.vary(0x9db6b3),.048,0,.6)
    }
    m.block(u,y+1.14,z+.37,.39,1.12,.07,0x465262,.02)
    for(let i=0;i<3;i++)g.rock(u,y+.82+.32*i,z+.42,.21,.31,.09,0x7effe9,[0,0,0],true)
    for(let i=0;i<5;i++){
      const a=i*.276,b=a+.268
      const p=(r:number,t:number,d:number):XYZ=>[x+s*Math.cos(t)*r,y+2.3+Math.sin(t)*r,z+d]
      const c=m.vary(0xa3aeaa)
      m.quad(p(.74,a,.39),p(.74,b,.39),p(1.43,b,.39),p(1.43,a,.39),c)
      m.quad(p(1.43,a,.39),p(1.43,b,.39),p(1.43,b,-.39),p(1.43,a,-.39),c)
      m.quad(p(.74,a,.39),p(.74,b,.39),p(.74,b,-.39),p(.74,a,-.39),tint(c,.62))
      m.quad(p(.74,b,.39),p(1.43,b,.39),p(1.43,b,-.39),p(.74,b,-.39),c)
    }
    for(let i=0;i<10;i++)m.rock(u+m.random()*.73-.37,y+2.37-m.random()*.65,z+.44,.26,.52,.23,m.vary(0x668647),[.1,.3,i*.08],true)
  }
  g.rock(x,y+3.4,z,.62,1.19,.7,0x49fcfc,[0,1,0],true)
}

/** 设施被毁后的残骸：焦黑的碎块与断木，散落在原占地范围内。 */
export function rubble(m: Masonry, radius: number, count = 12) {
  for (let i=0;i<count;i++){
    const a=m.random()*tau, d=Math.sqrt(m.random())*radius
    const x=Math.cos(a)*d, z=Math.sin(a)*d
    if(i%3===0)beam(m,[x-.35,.1,z-.1],[x+.35,.14,z+.12],.16,m.vary(0x4a3a36,.2),5)
    else m.rock(x,.12,z,.42+m.random()*.3,.3,.4+m.random()*.3,m.vary(i%2?0x5a4a48:0x6e625c,.22),[m.random()*.6,m.random()*3,m.random()*.5])
  }
  for(let i=0;i<5;i++){const a=i*tau/5+.4; m.rock(Math.cos(a)*radius*.7,.2,Math.sin(a)*radius*.7,.3,.34,.3,0x2a2226,[0,a,0],true)}
}
/** 修缮用的脚手架：四根立杆、横档与斜撑，围住半宽 hx、半深 hz 的建筑。 */
export function scaffold(m: Masonry, hx: number, hz: number, h = 1.9) {
  const timber=0xd9a35a
  for(const s of [-1,1])for(const t of [-1,1])m.cylinder(s*(hx+.14),h*.5,t*(hz+.14),.045,.045,h+.2,5,timber)
  for(const y of [.55,1.25,h-.05]){
    for(const t of [-1,1])beam(m,[-(hx+.14),y,t*(hz+.14)],[hx+.14,y,t*(hz+.14)],.07,timber,4)
    for(const s of [-1,1])beam(m,[s*(hx+.14),y,-(hz+.14)],[s*(hx+.14),y,hz+.14],.07,timber,4)
  }
  beam(m,[-(hx+.14),.1,hz+.14],[hx+.14,h-.1,hz+.14],.06,timber,4)
  for(let i=0;i<4;i++)m.block(-hx+.1,.25+i*.4,hz+.16,.5,.05,.1,timber,0)
}

export function bridge(m: Masonry, g: Masonry, x: number, z: number) {
  for(let i=-7;i<=7;i++){
    m.block(x+i*.348,.365,z,.337,.19,2.46+m.random()*.1,m.vary(0xbe8454,.17),.023)
    for(const s of [-1,1])m.cylinder(x+i*.348,.462,z+s*.95,.04,.04,.016,5,band)
  }
  for(const s of [-1,1]){
    m.block(x,.19,z+s*.87,5.41,.32,.26,bark,.02)
    m.block(x,.94,z+s*1.24,5.26,.105,.106,timber,.012)
    for(let i=-2;i<=2;i++){
      const a=x+i*1.23,b=z+s*1.24
      m.block(a,.36,b,.21,1.55,.21,bark,.025)
      m.block(a,1.1,b,.28,.14,.28,pine,.02)
      if(Math.abs(i)===2){
        g.block(a,1.35,b,.21,.37,.21,0xffce69,0)
        m.cylinder(a,1.61,b,.27,.08,.19,4,band)
      }
    }
  }
}

/** 外层遗迹的残柱庭：残柱环、背后拱门、符文晶光与倒柱，整体落在地标原有的通行圆盘内。 */
export function ancientCourt(m: Masonry, g: Masonry, x: number, y: number, z: number) {
  m.cylinder(x,y-.02,z,1.55,1.6,.14,10,0x6f7d7b)
  const tall=[1.5,.7,2.1,.4,1.8,.9,2.3,.5]
  for(let i=0;i<8;i++){
    const a=i*tau/8+tau/16,u=x+1.22*Math.sin(a),v=z+1.22*Math.cos(a),n=Math.floor(tall[i]/.38)
    m.block(u,y+.08,v,.5,.2,.5,m.vary(0x798885),.04,a,1)
    for(let k=0;k<n;k++)m.block(u,y+.32+k*.38,v,.36,.37,.36,m.vary(0x9db6b3),.045,a,.6)
    if(tall[i]>1.4)m.block(u,y+.16+n*.38,v,.46,.1,.46,0xa9b9b4,.03,a)
  }
  for(const s of [-1,1]){
    for(let k=0;k<5;k++)m.block(x+s*.62,y+.2+k*.42,z-.95,.34,.41,.34,m.vary(0x9db6b3),.045,0,.6)
    g.rock(x+s*.62,y+1.2,z-.76,.12,.3,.06,0x7effe9,[0,0,0],true)
  }
  for(let i=0;i<5;i++){
    const a=Math.PI*(i+.5)/5
    m.block(x+Math.cos(a)*.62,y+2.28+Math.sin(a)*.5,z-.95,.44,.3,.34,m.vary(0xa3aeaa),.04,0,.5)
  }
  g.rock(x,y+2.86,z-.95,.2,.3,.12,0x49fcfc,[0,0,0],true)
  m.block(x+.5,y+.16,z+.5,1.0,.3,.34,0x9db6b3,.05,.6,.6)
  for(let i=0;i<6;i++)m.rock(x+(m.random()-.5)*2.2,y+.08,z+(m.random()-.5)*1.9,.3,.2,.28,m.vary(0x8a9894),[.2,m.random()*3,.1],true)
}

export function resource(m: Masonry, g: Masonry, kind: string, x: number, y: number, z: number, ready: boolean) {
  if(kind==='ruin'){
    m.block(x,y+.17,z,1.08,.45,.66,0x995334,.03)
    m.block(x,y+.4,z,1.12,.07,.67,ochre,0)
    m.block(x,y+.57,z-(ready?0:.34),1.08,ready?.31:.55,ready?.64:.25,0xd26934,.049)
    m.block(x,y+.45,z+.34,.2,.19,.06,ochre,0)
    for(const s of [-1,1])m.block(x+s*.36,y+.2,z,.09,.51,.7,ochre,.012)
    if(ready)g.block(x,y+.47,z+.38,.08,.09,.04,cream,0)
  } else if(kind==='ore'){
    m.rock(x,y+.05,z,1.21,.64,.97,0x4a5365)
    for(let j=0;j<6;j++){
      const a=tau*j/6
      m.rock(x+.61*Math.cos(a),y+.08,z+.53*Math.sin(a),.57,.51,.48,m.vary(0x6d727b),[.14,a,.39],true)
    }
    if(ready)for(let i=-1;i<=1;i++){
      const h=i===0?1.52:1
      m.rock(x+i*.32,y+.32,z+i*.16,.59,h,.57,i?0x28a9d5:0x6cf5ff,[.12,i,-i*.43],true)
      g.rock(x+i*.39,y+.44,z+i*.16,.36,h*.51,.36,0x38e3f4,[.12,i,-i*.43],true)
    }
  } else if(kind==='wood'){
    m.cylinder(x,y+.06,z,.357,.231,.46,8,bark)
    m.cylinder(x,y+.301,z,.218,.21,.024,8,pine)
    for(let i=0;i<5;i++){
      const a=i*tau/5
      m.rock(x+.388*Math.cos(a),y+.057,z+.393*Math.sin(a),.24,.069,.121,i%2?pine:timber,[0,a,.13],true)
    }
  } else if(kind==='herb'){
    for(let i=0;i<10;i++){
      const a=i*tau/10
      m.rock(x+.25*Math.sin(a),y+.14,z+.25*Math.cos(a),.31,ready?.73:.28,.32,m.vary(0x4f8b3e),[.74*Math.cos(a),0,-.74*Math.sin(a)],true)
      if(ready&&i%2) m.rock(x+.27*Math.sin(a),y+.47+m.random()*.17,z+.27*Math.cos(a),.29,.34,.29,i%4===1?0xff5846:0xffcb57)
    }
    if(ready)for(let i=0;i<5;i++){
      const a=tau*i/5,u=x+.52*Math.sin(a),v=z+.52*Math.cos(a)
      m.rock(u,y+.11,v,.35,.39,.36,m.vary(0x6d9639),[.18,a,0],true)
      m.rock(u,y+.24,v,.22,.18,.2,m.vary(0xffcf47),[.24,a,.1])
    }
  }
}

/** 树干底部为砍伐支点，树冠受每记斧击带动。树桩单独留在采集点。 */
export function coppice(seed:number){
  const m=new Masonry(seed),leaves=[0x92bb34,0xd97721,0x5aac53][seed%3]
  m.cylinder(0,.643,0,.225,.137,1.328,7,0xe5c58d)
  for(let j=0;j<5;j++){
    const s=j%2?-1:1
    m.rock(s*.083,.182+j*.197,.131,.214,.091,.149,bark,[0,s*.551,.062],true)
    const a=j*2.4,x=.402*Math.cos(a),z=.402*Math.sin(a),y=1.203+.127*j
    beam(m,[0,y-.459,0],[x,y,z],.164,0xd59a5d,6)
    m.rock(x,y,z,.829,.943,.91,m.vary(leaves,.26),[a,.35*j,.662])
  }
  m.rock(0,1.847,0,1.115,1.191,1.163,tint(leaves,1.48),[.129,.62,.48])
  return m.mesh()
}
