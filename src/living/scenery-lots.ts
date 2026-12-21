import { Group } from 'three'
import { Masonry, tint, type XYZ } from '../engine/scene/masonry'
import { beam, roof, windowPane } from './scenery-kit'
import type { Kind } from './village-types'

const sides=[-1,1],tau=Math.PI*2
const dark=0x60392c,honey=0xd69046,wood=0x996039,iron=0x40425a,slate=0x8c8c97
const lime=0xffe0a6,brass=0xffb834,blue=0x22617b

// 所有建筑在自己的地基上组装，面向 +Z。短柱与台阶埋进坡地。
function pegs(m:Masonry){
  for(const s of sides){
    for(const t of sides){
      m.cylinder(s*1.09,.065,t*.92,.08,.064,.86,5,wood)
      m.cylinder(s*1.09,.419,t*.92,.095,.095,.106,5,brass)
    }
    beam(m,[s*1.09,.36,-.92],[s*1.09,.36,.92],.042,lime)
    beam(m,[-1.09,.36,s*.92],[1.09,.36,s*.92],.042,lime)
  }
}

function sill(m:Masonry,high:boolean){
  m.block(0,-.128,0,2.27,.566,1.93,high?slate:dark,.05)
  for(let j=-3;j<=3;j++)m.block(0,.172,j*.266,2.25,.082,.255,m.vary(honey,.22),.013)
  for(const s of sides){
    for(const a of sides)m.block(s,0,a*.821,.354,.449,.344,m.vary(slate),.033)
    m.block(s*1.061,.165,0,.149,.128,1.94,dark,0)
  }
}

function truss(m:Masonry,eaves:number,x:number,z:number){
  for(const s of sides){
    for(const a of sides){
      m.block(s*x,(eaves+.2)*.5,a*z,.167,eaves-.16,.157,dark,.02)
      beam(m,[s*x,eaves-.55,a*z],[s*(x-.39),eaves-.105,a*z],.16,honey)
    }
    m.block(0,eaves-.1,s*z,2*x+.35,.15,.212,wood,.012)
    m.block(s*x,eaves-.091,0,.169,.195,2*z+.38,wood,.012)
  }
}

function cabin(m:Masonry,g:Masonry,high:boolean,stage:number){
  const eaves=high?2.05:1.62,ridge=eaves+(high?1.1:.85),face=.882
  truss(m,eaves,1,.85)
  for(const a of sides){
    for(const b of sides)beam(m,[a*1.19,eaves-.054,b*face],[0,ridge,b*face],.186,dark)
  }
  beam(m,[0,ridge,-1.13],[0,ridge,1.13],.203,honey)
  if(stage<3)return

  // 侧壁由横木或整排石块组成，山墙的菱花窗对着门廊。
  const rows=high?5:4
  for(let i=0;i<rows;i++){
    const rise=(eaves-.315)/rows
    m.block(0,.205+(i+.5)*rise,0,1.995,rise-.008,1.685,
      m.vary(high?(i<2?slate:lime):0xc2793f,.115),.015)
  }
  for(const a of sides){
    m.tri([-1.076,eaves-.145,a*.86],[1.076,eaves-.145,a*.86],[0,ridge,a*.86],lime)
    m.block(a,eaves-.13,0,.148,.138,1.816,dark,.01)
    m.block(a*1.014,.841,0,.084,.777,.843,dark,.019)
    g.block(a*1.061,.854,0,.032,.599,.689,0xffbb47,0)
    m.block(a*1.086,.863,0,.041,.655,.063,wood,0)
    m.block(a*1.086,.918,0,.052,.052,.696,wood,0)
  }
  m.block(-.39,.833,face,.792,1.313,.16,dark,.027)
  for(let j=-1;j<=1;j++)m.block(-.39+j*.203,.787,face+.092,.194,1.095,.048,m.vary(blue),0)
  for(const a of sides)m.block(-.39,.787+a*.373,face+.13,.612,.093,.065,iron,0)
  m.rock(-.21,.81,face+.181,.138,.137,.117,brass)
  windowPane(m,g,.472,.931,face)
  m.block(-.39,.03,1.099,.941,.226,.39,slate,.029)
  if(stage<4)return
  // 左右坡瓦片错缝，瓦口保留阴影。从高机位仍能认出木屋。
  const tile=high?0x266795:0xc74529
  for(const s of sides){
    const corner=(i:number,j:number,h:number):XYZ=>[s*i*.428,ridge+(eaves-ridge)*i*.351+h,j*.43]
    for(let i=0;i<3;i++)for(let j=-2.5;j<2.5;j++){
      const c=m.vary(tile,.24),a=corner(i,j,0),b=corner(i,j+1,0)
      const l=corner(i+1,j,.081),r=corner(i+1,j+1,.081)
      m.quad(a,b,r,l,c)
      m.quad(l,r,corner(i+1,j+1,-.035),corner(i+1,j,-.035),c,.63)
      m.quad(a,l,corner(i+1,j+.034,.082),corner(i,j+.034,.007),c,.69)
    }
    beam(m,corner(0,2.5,0),corner(3,2.5,.021),.178,honey)
    beam(m,[1.24*s,eaves-.052,-1.13],[1.24*s,eaves-.052,1.13],.169,dark)
    beam(m,[0,eaves+.027,.878],[s*.406,eaves+.427,.878],.111,dark)
  }
  g.rock(0,eaves+.319,.93,.347,.417,.154,0xffc745,[0,0,0],true)
  m.block(0,ridge+.054,0,.201,.121,2.39,tint(tile,.69),.023)
  m.block(.478,.529,1.018,.764,.161,.242,wood)
  for(let i=0;i<5;i++){
    m.rock(.212+i*.134,.683,1.097,.19,.28,.181,0x689738,[0,i,.326],true)
    m.rock(.212+i*.134,.756,1.121,.149,.126,.154,i%2?lime:0xff5932)
  }
  for(let j=0;j<4;j++)m.block(-.667,ridge-.38+j*.189,-.466,.373,.191,.348,m.vary(0x984739),.02)
  m.block(-.667,ridge+.317,-.466,.462,.128,.447,iron)
  if(high){
    // 门楣挑篷和双铜灯。
    for(const s of sides){
      m.block(-.39+s*.519,1.534,1.076,.109,.087,.49,dark,0)
      g.block(-.39+s*.519,1.364,1.173,.168,.248,.174,0xffcf61,0)
    }
    m.quad([-1.05,1.82,.92],[.28,1.82,.92],[.28,1.63,1.374],[-1.05,1.63,1.374],blue)
    m.block(-.385,1.617,1.374,1.38,.086,.083,brass,0)
  }
}

function rack(m:Masonry,g:Masonry,high:boolean,stage:number){
  const eaves=high?1.891:1.36
  truss(m,eaves,1,.817)
  if(stage<3)return
  for(const s of sides){
    beam(m,[s*.999,.257,-.722],[s*.999,eaves-.165,.722],.194,honey)
    beam(m,[s*.999,.257,.722],[s*.999,eaves-.165,-.722],.194,honey)
    beam(m,[s*.94,.263,-.769],[-s*.94,eaves-.193,-.769],.192,wood)
  }
  m.block(0,.255,0,1.786,.09,1.668,dark,0)
  if(high){
    m.block(0,1.021,0,1.981,.119,1.696,dark,.02)
    for(let j=-3;j<=3;j++){
      m.block(j*.261,.882,-.81,.254,1.544,.125,m.vary(wood),0)
      m.block(1,1.329,j*.224,.148,.535,.212,m.vary(wood),0)
    }
  }
  if(stage<4)return
  if(high)roof(m,0,eaves,0,2.483,2.152,.926,0x699337)
  else {
    for(let i=-3;i<=3;i++){
      const x=i*.362
      m.quad([x-.182,1.91,-1.029],[x+.182,1.91,-1.029],[x+.182,1.344,1],[x-.182,1.344,1],m.vary(0xd49a48,.19))
      m.block(x,1.311,1,.365,.11,.069,wood,0)
    }
    for(const s of sides)beam(m,[s,1.121,-.817],[s,1.836,-.817],.163,wood)
  }
  m.block(0,eaves-.116,.981,.724,.462,.12,blue,.032)
  for(const s of sides){
    beam(m,[0,eaves-.247,1.061],[s*.234,eaves+.012,1.061],.068,lime)
    g.rock(.128*s,eaves-.069,1.064,.147,.199,.074,0xffcd57,[0,0,-s*.65],true)
  }
}

function bench(m:Masonry,g:Masonry,high:boolean,stage:number){
  for(const s of sides){
    for(const a of sides)m.block(s*.745,.489,.405+a*.282,.193,.607,.186,dark,.01)
    m.block(s*.866,high?1.014:.758,-.652,.153,high?1.675:1.16,.166,wood,.014)
  }
  beam(m,[-.966,1.211,-.647],[.966,1.211,-.647],.237,dark)
  if(stage<3)return
  for(let j=-1;j<=1;j++)m.block(0,.84,.409+j*.288,2.08,.149,.281,m.vary(honey),.018)
  m.block(0,.364,.401,1.574,.126,.374,wood,.014)
  m.block(0,.719,-.642,1.575,.79,.114,dark,.025)
  if(stage<4)return
  for(const i of [-1,0,1]){
    const x=i*.442
    m.cylinder(x,1.062,-.503,.047,.043,.541,6,honey)
    m.block(x,1.269,-.49,i?.258:.331,.164,.127,i?iron:slate,.016)
  }
  m.block(.335,.949,.441,1.026,.086,.271,lime,.017,.181)
  for(const a of sides) m.block(-.579,1.01,.394+a*.112,.264,.223,.098,iron,.017)
  // 齿轮是木工坊的醒目标志，背后是条纹遮棚。
  if(high){
    for(let i=-3;i<=3;i++){
      const x=i*.345,l=x-.1725,r=x+.1725,c=i%2?blue:lime
      m.quad([l,1.975,-.865],[r,1.975,-.865],[r,1.82,.187],[l,1.82,.187],c)
      m.tri([l,1.82,.187],[r,1.82,.187],[x,1.616,.207],c)
    }
    beam(m,[1,.728,.38],[1.36,.728,.38],.132,iron)
    for(let j=0;j<10;j++){
      const a=j*tau/10
      const p=(r:number,b:number):XYZ=>[1.097,.734+r*Math.sin(b),.38+r*Math.cos(b)]
      m.quad(p(.24,a),p(.24,a+tau/10),p(.453,a+tau/10),p(.453,a),iron)
      beam(m,p(.355,a),p(.524,a),.156,honey)
      if(!(j%2))beam(m,p(0,a),p(.298,a),.103,brass)
    }
    g.rock(-.91,1.469,-.435,.268,.341,.292,0xffcf61)
  }
}

function field(m:Masonry,high:boolean,stage:number){
  m.block(0,-.157,0,2.374,.576,2.016,0x673f31,.066)
  if(stage<2)return
  for(const s of sides){
    for(const a of sides)m.cylinder(s*1.121,.177,a*.938,.092,.078,.764,5,wood)
    m.block(s*1.13,.217,0,.102,.24,1.889,high?slate:honey,.016)
    m.block(0,.204,s*.947,2.316,.199,.085,high?slate:honey,.016)
  }
  if(stage<3)return
  for(let i=-1;i<=1;i++){
    const y=high?.181-i*.098:.125
    m.block(0,y,i*.595,2.117,.239,.528,m.vary(0x96572e),.074)
    m.block(0,y+.102,i*.595+.281,2.137,.097,.063,high?slate:honey,.009)
  }
  if(stage<4)return
  // 稻草人戴有修补痕迹的草帽，蓝围巾随风飘起。
  const x=-.898,z=-.814
  m.cylinder(x,.739,z,.07,.05,1.717,6,wood)
  beam(m,[x-.403,1.246,z],[x+.436,1.348,z],.099,dark)
  m.rock(x,1.135,z,.537,.641,.364,0x467d8b)
  m.rock(x,1.529,z,.466,.494,.411,0xffc061)
  for(const s of sides)m.rock(x+.084*s,1.533,z+.182,.049,.091,.043,dark)
  m.cylinder(x,1.728,z,.411,.328,.091,8,honey)
  m.cylinder(x,1.841,z,.231,.099,.185,8,brass)
  m.cylinder(x,1.351,z,.242,.223,.116,8,0xe74324)
  m.tri([x,1.382,z+.193],[x+.586,1.438,z+.086],[x,1.287,z+.193],0xf3542b)
  if(high){
    m.cylinder(.922,.62,-.832,.218,.218,.719,8,dark)
    m.cylinder(.922,.983,-.832,.197,.197,.023,8,0x58cee8)
    for(const a of sides)m.cylinder(.922,.62+a*.249,-.832,.224,.225,.069,8,slate)
  }
}

function sanctuary(m:Masonry,g:Masonry,stage:number){
  m.cylinder(0,.211,0,.922,.81,.126,8,slate)
  m.cylinder(0,.391,0,.688,.551,.265,8,blue)
  if(stage<2)return
  for(const s of sides){
    beam(m,[s*.435,.362,0],[s*.766,1.282,0],.299,iron,6)
    beam(m,[s*.766,1.282,0],[s*.573,2.056,0],.248,brass,6)
    if(stage>2){
      m.cylinder(s*.794,.422,.666,.172,.169,.411,6,lime)
      g.rock(s*.794,.733,.666,.192,.31,.143,0xffbb49,[0,0,0],true)
    }
  }
  if(stage<3)return
  m.cylinder(0,.524,0,.441,.524,.163,8,brass)
  if(stage<4)return
  for(let i=0;i<8;i++){
    const a=tau*i/8,r=i%2?.406:.718
    beam(m,[0,1.483,-.126],[r*Math.sin(a),1.483+r*Math.cos(a),-.126],.113,brass)
  }
  g.rock(0,1.482,.13,.883,1.289,.992,0x9fffee,[0,.4,.16],true)
}

function marketStall(m:Masonry,g:Masonry,stage:number){
  truss(m,1.8,.94,.69)
  if(stage<3)return
  m.block(0,.48,.39,2,.55,.63,wood,.02)
  m.block(0,.77,.39,2.17,.12,.74,honey,.02)
  for(let j=-2;j<=2;j++){
    const x=j*.392
    m.cylinder(x,.93,.45,.14,.184,.2,7,dark)
    for(const i of sides)m.rock(x+i*.07,1.06,.45,.17,.184,.179,j%2?0xce5035:0x90bb4f)
  }
  if(stage<4)return
  // 青白相间的双坡篷布，临街挑檐挂一串黄铜铃。
  for(let j=-3;j<=3;j++){
    const x=j*.355,c=j%2?0x078886:0xffedbd
    for(const s of sides)m.quad([x-.178,2.24,0],[x+.178,2.24,0],[x+.178,1.81,s*1.123],[x-.178,1.81,s*1.123],c)
    m.block(x,1.69,1.096,.354,.237,.063,c,.015)
  }
  for(const x of [-.88,0,.88]){
    beam(m,[x,1.63,1.08],[x,1.42,1.08],.03,brass)
    g.cylinder(x,1.36,1.08,.096,.048,.119,6,brass)
    g.rock(x,1.276,1.08,.06,.07,.06,0xffe188)
  }
}

function watchtower(m:Masonry,g:Masonry,stage:number){
  truss(m,2.41,.673,.655)
  if(stage<3)return
  for(const s of sides){
    beam(m,[-.682,.304,s*.716],[.685,2.298,s*.716],.209,honey)
    beam(m,[s*.716,.304,.675],[s*.716,2.298,-.675],.209,wood)
    m.block(s*.716,2.819,0,.126,.818,.134,wood,.015)
  }
  m.block(0,2.441,0,1.916,.181,1.914,wood,.026)
  for(let i=0;i<7;i++)beam(m,[.207,.371+i*.333,.79],[.643,.371+i*.333,.79],.099,honey)
  for(const a of [.207,.643])m.block(a,1.362,.789,.092,2.296,.082,dark,0)
  if(stage<4)return
  g.cylinder(0,2.851,0,.472,.415,.661,8,0xffc15a)
  m.cylinder(0,3.287,0,1.261,1.026,.197,8,brass)
  m.cylinder(0,3.911,0,1.128,.077,1.139,8,blue)
  m.cylinder(0,4.801,0,.051,.04,.921,6,dark)
  m.tri([0,5.246,0],[.881,4.893,0],[0,4.73,0],0xe84729)
}

/** 每次只有阶段或等级发生变化时才重建。结构与灯面各自烘成一批。 */
export function lotModel(kind:Kind,level:number,stage:number){
  const m=new Masonry(83),g=new Masonry(129),root=new Group(),high=level>1
  if(!stage)pegs(m)
  else if(kind==='field')field(m,high,stage)
  else {
    sill(m,high)
    if(stage>=2){
      if(kind==='house')cabin(m,g,high,stage)
      else if(kind==='store')rack(m,g,high,stage)
      else if(kind==='bench')bench(m,g,high,stage)
      else if(kind==='market')marketStall(m,g,stage)
      else if(kind==='tower')watchtower(m,g,stage)
      else sanctuary(m,g,stage)
    }
  }
  root.add(m.mesh())
  const glow=g.mesh(true)
  if(glow.geometry.attributes.position.count)root.add(glow)
  else {glow.geometry.dispose();glow.material.dispose()}
  return root
}
