import * as T from 'three'
import {disposeTree} from '../engine/scene/atmosphere'
import {Masonry} from '../engine/scene/masonry'
import {banner,beam,rubble,scaffold} from './scenery-kit'
import {ground,type Land} from './map'
import {CITY_WALL_RADIUS,CITY_GATE_HALF,CITY_WALL_SEGMENTS,CITY_FACILITIES,NEUTRAL_SLOTS,cityPoint,cityFacilityPoint,type CityFacility} from './city'
import type {World} from './adventure'

const stone=0x85929b,stoneDark=0x66737d,stoneLight=0xa4afb4,roofBlue=0x3f6d96,roofRed=0xa44836
const wood=0x76503a,woodDark=0x4e3328,cream=0xefdcb4,gold=0xd9b25a,soil=0x6d4a35,crop=0x6fa24d
const tau=Math.PI*2

function lamp(m:Masonry,g:Masonry,x:number,y:number,z:number,h=1.4){
  m.cylinder(x,y+h*.5,z,.06,.045,h,6,woodDark)
  m.block(x,y+h+.04,z,.24,.06,.24,gold,.01)
  g.rock(x,y+h-.08,z,.16,.2,.16,0xffd27a,[0,0,0],true)
}

// 城墙：墙基、墙身、内外垛口、旗帜与墙头火把。
function wall(m:Masonry,g:Masonry){
  for(let i=0;i<CITY_WALL_SEGMENTS;i++){
    const a=i*Math.PI*2/CITY_WALL_SEGMENTS
    if(Math.abs(Math.atan2(Math.sin(a-Math.PI),Math.cos(a-Math.PI)))<CITY_GATE_HALF)continue
    const x=Math.cos(a)*CITY_WALL_RADIUS,z=Math.sin(a)*CITY_WALL_RADIUS,rot=-a+Math.PI/2
    m.block(x,.2,z,1.06,.5,.56,stoneDark,.035,rot,1)
    m.block(x,.86,z,1.04,1.0,.44,i%3?stone:stoneDark,.035,rot,1)
    m.block(x,1.42,z,.98,.16,.56,stoneLight,.028,rot)
    for(const s of [-1,1])m.block(x+Math.cos(a)*s*.2,1.62,z+Math.sin(a)*s*.2,.36,.26,.14,i%2?stone:stoneLight,.025,rot)
    if(i%6===2)banner(m,x,1.5,z,1.5,i%12===2?roofRed:roofBlue)
    if(i%8===5)g.rock(x-Math.cos(a)*.3,1.05,z-Math.sin(a)*.3,.12,.16,.12,0xffc65e,[0,0,0],true)
  }
}
// 城门：双塔、门楣、敞开的大门扇、塔顶与门灯。
function gate(m:Masonry,g:Masonry){
  for(const s of [-1,1]){
    m.block(0,1.42,s*1.3,.94,2.84,.92,stone,.05)
    m.block(0,2.92,s*1.3,1.04,.2,1.02,stoneLight,.04)
    for(const t of [-1,0,1])m.block(0,3.12,s*1.3+t*.28,.5,.22,.28,t%2===0?stone:stoneDark,.025)
    m.block(0,1.2,s*1.62,.22,2.0,.2,wood,.02)
    m.block(0,2.25,s*1.3,.25,.32,.8,gold,.02)
    m.cylinder(0,3.36,s*1.3,.78,.06,.5,4,roofBlue)
    banner(m,0,3.5,s*1.3,1.2,roofRed)
    lamp(m,g,.56,0,s*1.74,1.6)
  }
  m.block(0,2.75,0,.86,.62,3.42,stoneDark,.04)
  m.block(0,3.12,0,.9,.18,3.55,stoneLight,.035)
  for(const s of [-1,1])m.block(.1,1.02,s*.72,.16,1.95,.72,woodDark,.025)
  m.block(0,.16,0,1.0,.2,2.26,0x5f6a73,.03)
  for(const s of [-1,1]){
    m.cylinder(0,2.62,s*1.12,.07,.075,.7,5,woodDark)
    m.block(0,2.98,s*1.12,.38,.2,.38,gold,.02)
  }
  m.rock(-.46,2.75,0,.12,.34,.5,gold,[0,0,0],true)
}
// 瞭望塔：石塔、垛口、蓝瓦顶、旗与四面的窗。
function tower(m:Masonry,g:Masonry){
  m.block(0,.15,0,1.42,.3,1.42,stoneDark,.04)
  m.block(0,1.25,0,1.18,2.1,1.18,stone,.045)
  m.block(0,2.32,0,1.38,.2,1.38,stoneLight,.035)
  for(const x of [-.5,0,.5])for(const z of [-.5,.5])m.block(x,2.55,z,.32,.28,.32,stone,.025)
  for(const x of [-.5,.5])for(const z of [-.5,0,.5])m.block(x,2.55,z,.32,.28,.32,stone,.025)
  m.block(0,3.0,0,1.06,.22,1.06,woodDark,.03)
  for(const s of [-1,1])m.quad([s*.55,3.1,.52],[0,3.76,.42],[0,3.76,-.42],[s*.55,3.1,-.52],roofBlue)
  m.quad([0,3.76,.42],[0,3.76,-.42],[0,3.96,-.3],[0,3.96,.3],roofBlue)
  banner(m,.44,3.7,0,1.5,gold)
  for(const s of [-1,1]){
    g.block(0,1.35,s*.6,.3,.5,.04,0xf1c45b,0)
    g.block(s*.6,1.35,0,.04,.5,.3,0xf1c45b,0)
  }
  for(let i=0;i<5;i++)m.block(-.62,.38+i*.29,.66,.42,.07,.05,woodDark,0)
}
// 城守厅：石砌主楼、蓝瓦屋顶、徽记、台阶与两面旗。
function keep(m:Masonry,g:Masonry){
  m.block(0,.22,0,2.42,.44,1.92,stoneDark,.04)
  m.block(0,.88,0,2.15,1.24,1.66,stone,.045)
  m.block(0,1.52,0,2.3,.16,1.8,stoneLight,.03)
  for(const s of [-1,1]){
    m.quad([s*1.08,1.58,.82],[0,2.52,.82],[0,2.52,-.82],[s*1.08,1.58,-.82],roofBlue)
    m.quad([0,2.52,.82],[0,2.52,-.82],[s*.08,2.72,-.7],[s*.08,2.72,.7],stoneDark)
    g.block(s*.65,1.05,.86,.34,.44,.04,0xf3c55f,0)
    g.block(s*.8,1.05,-.86,.3,.4,.04,0xf3c55f,0)
    banner(m,s*.9,1.6,.86,1.6,roofRed)
    m.block(s*.5,.1,1.05,.6,.2,.3,stoneLight,.03)
  }
  m.block(0,2.62,0,.2,.24,1.7,woodDark,.025)
  m.cylinder(-.72,2.86,-.3,.11,.14,1.15,6,stoneDark)
  m.cylinder(-.72,3.42,-.3,.14,.11,.16,6,gold)
  m.block(0,.86,.84,.7,1.25,.14,woodDark,.03)
  m.block(0,3.0,.06,1.12,.65,.06,roofBlue,.02)
  m.rock(0,3.0,.11,.26,.32,.12,gold,[0,0,0],true)
  m.rock(0,3.0,.16,.11,.16,.08,roofRed,[0,0,0],true)
  m.block(0,.1,1.0,.9,.2,.24,stoneLight,.03)
}
// 民居：木构架、门窗、山墙、烟囱与花箱。
function houses(m:Masonry,g:Masonry){
  for(const [x,z,roof,h,side] of [[-.95,-.25,roofRed,1.35,1],[.95,.35,roofBlue,1.45,-1]] as const){
    m.block(x,.12,z,1.5,.3,1.3,stoneDark,.03)
    m.block(x,.78,z,1.35,.92,1.15,cream,.035)
    for(const s of [-1,1]){
      m.block(x+s*.66,.78,z,.09,.94,.09,woodDark,.01)
      m.block(x,.78,z+s*.56,1.4,.09,.09,woodDark,.01)
    }
    m.block(x,1.24,z,1.5,.14,1.28,woodDark,.025)
    m.quad([x-.74,1.32,z+.64],[x,1.94,z+.54],[x,1.94,z-.54],[x-.74,1.32,z-.64],roof)
    m.quad([x+.74,1.32,z+.64],[x,1.94,z+.54],[x,1.94,z-.54],[x+.74,1.32,z-.64],roof,.86)
    m.tri([x-.74,1.32,z+.64*side],[x,1.94,z+.54*side],[x+.74,1.32,z+.64*side],cream)
    const f=z+side*.58
    m.block(x-.25,.66,f,.4,.78,.08,woodDark,.02)
    m.block(x+.3,1.0,f,.36,.36,.06,woodDark,.01)
    g.block(x+.3,1.0,f+side*.035,.27,.27,.02,0xffc65e,0)
    m.block(x-.3,1.0,z-side*.6,.34,.36,.06,woodDark,.01)
    g.block(x-.3,1.0,z-side*.62,.26,.26,.02,0xffc65e,0)
    m.cylinder(x+.35,1.85,z-.15,.1,.12,h,5,stoneDark)
    m.block(x+.35,1.87+h*.5,z-.15,.26,.06,.26,stone,.01)
    m.block(x+.3,.76,f+side*.1,.42,.1,.14,wood,.01)
    for(let i=0;i<3;i++)m.rock(x+.18+i*.12,.86,f+side*.1,.1,.1,.1,i%2?0xf45239:0xffd86b,[0,i,0],true)
  }
}
// 粮仓：木石仓体、红瓦顶、仓门与木桶。
function granary(m:Masonry,g:Masonry){
  m.block(0,.14,0,1.85,.28,1.42,stoneDark,.035)
  m.block(0,.72,0,1.6,1.0,1.16,0xb08a61,.045)
  for(const s of [-1,1]){
    m.block(s*.7,.72,0,.18,1.02,1.24,woodDark,.025)
    m.block(0,.76,s*.54,1.66,.95,.16,woodDark,.025)
  }
  m.tri([-.9,1.22,.64],[0,1.78,.64],[.9,1.22,.64],roofRed)
  m.tri([-.9,1.22,-.64],[0,1.78,-.64],[.9,1.22,-.64],roofRed)
  m.quad([-.9,1.22,.64],[0,1.78,.64],[0,1.78,-.64],[-.9,1.22,-.64],roofRed)
  m.quad([.9,1.22,-.64],[0,1.78,-.64],[0,1.78,.64],[.9,1.22,.64],0xb7523d)
  m.block(0,1.75,0,1.7,.14,.16,gold,.025)
  m.block(0,.62,.63,.62,.86,.06,0x3a2820,.02)
  g.block(0,1.0,.645,.3,.2,.03,0xf2c25a,0)
  m.cylinder(.65,.35,.8,.25,.29,.48,7,wood)
  m.cylinder(.65,.35,.8,.26,.26,.05,7,0x42505a)
}
// 城外农田：垄沟、作物与木栏。
function fields(m:Masonry){
  m.block(0,.03,0,2.15,.16,1.75,soil,.035)
  for(let row=-2;row<=2;row++){
    const z=row*.3
    m.block(0,.12,z,1.9,.07,.12,0x896244,.02)
    for(let i=0;i<7;i++){
      const x=-.82+i*.273
      m.tri([x-.07,.13,z],[x,.42+.09*Math.sin(i*1.9+row),z+.03],[x+.07,.13,z+.09],i%2?crop:0x87b75a)
      m.tri([x+.07,.13,z+.09],[x,.42+.09*Math.sin(i*1.9+row),z+.03],[x+.11,.13,z-.03],0x5f9144)
    }
  }
  for(const s of [-1,1])m.block(s*1.05,.35,0,.11,.62,1.7,wood,.03)
  m.rock(0,.28,1.12,.18,.34,.18,0xf0cf60,[0,0,0],true)
}
// 工坊：红瓦屋、烟囱、炉口、铁砧与木桶。
function workshop(m:Masonry,g:Masonry){
  m.block(0,.16,0,1.85,.32,1.5,stoneDark,.035)
  m.block(0,.78,0,1.58,0.96,1.24,0xa38a6e,.04)
  m.quad([-.92,1.28,.68],[0,1.86,.58],[0,1.86,-.58],[-.92,1.28,-.68],roofRed)
  m.quad([.92,1.28,.68],[0,1.86,.58],[0,1.86,-.58],[.92,1.28,-.68],0x9a3e31)
  m.tri([-.92,1.28,.68],[0,1.86,.58],[.92,1.28,.68],0xa38a6e)
  m.cylinder(.52,1.92,-.2,.16,.2,1.35,6,stoneDark)
  m.cylinder(.52,2.64,-.2,.2,.18,.16,6,stone)
  m.block(-.28,.65,.64,.62,.5,.12,0x3a2a26,.02)
  g.block(-.28,.62,.71,.44,.34,.03,0xff8a2c,0)
  m.block(.42,.35,0,.55,.46,.48,0x4b4b52,.03)
  m.block(.42,.62,0,.45,.12,.42,0x6f717a,.02)
  m.rock(.82,.3,.6,.24,.24,.3,0x393b41)
  m.cylinder(-.62,.55,.68,.15,.18,.72,6,woodDark)
  g.block(.5,1.0,.64,.26,.3,.03,0xf2c25a,0)
}
// 市场：三座小摊、货物与檐灯。
function market(m:Masonry,g:Masonry){
  const stalls=[[-.5,.2,roofBlue],[.5,-.15,roofRed],[0,.66,gold]] as const
  for(const [x,z,c] of stalls){
    for(const sx of [-1,1])m.cylinder(x+sx*.33,.86,z,.045,.055,1.55,5,woodDark)
    m.block(x,1.58,z,.84,.09,.62,c,.025)
    for(const sx of [-1,1])for(const sz of [-1,1])m.block(x+sx*.4,1.55,z+sz*.29,.1,.24,.1,cream,.02)
    m.block(x,.78,z,.7,.12,.5,wood,.025)
    m.block(x,.5,z,.6,.44,.42,0x8b5b3f,.03)
    for(const dx of [-.2,0,.2])m.block(x+dx,.92,z,.15,.13,.18,dx?0xe2b049:0xcc5e43,.02)
    g.rock(x+.3,1.3,z+.34,.09,.13,.09,0xffe188,[0,0,0],true)
  }
  m.cylinder(.92,1.5,-.62,.05,.06,1.7,5,woodDark)
  m.rock(.92,2.36,-.62,.2,.26,.18,0xffd269,[0,0,0],true)
}
const builders:Record<CityFacility,(m:Masonry,g:Masonry)=>void>={
  wall:(m,g)=>wall(m,g),gate:(m,g)=>gate(m,g),tower:(m,g)=>tower(m,g),houses:(m,g)=>houses(m,g),granary:(m,g)=>granary(m,g),
  fields:(m)=>fields(m),workshop:(m,g)=>workshop(m,g),market:(m,g)=>market(m,g),keep:(m,g)=>keep(m,g)
}
// 各设施脚手架的半宽、半深、高度与残骸半径。
const frames:Partial<Record<CityFacility,[number,number,number,number]>>={
  gate:[.6,1.9,3.2,1.6],tower:[.8,.8,3.4,.8],houses:[1.75,.95,2.0,1.6],granary:[.98,.76,1.9,1.1],
  workshop:[.98,.8,2.0,1.1],market:[1.1,1.0,1.8,1.2],keep:[1.3,1.05,2.8,1.4]
}
const ARTISAN=NEUTRAL_SLOTS.find(s=>s.role==='artisan')!.id
// 街道：路灯沿主街与广场边缘布置，避开建筑与守卫岗位。
const LAMPS=[[-4.4,1.3],[-4.4,-1.3],[-3.0,3.0],[-.7,3.0],[.2,1.9],[3.95,.2],[-1.1,-3.8],[2.3,3.1]]

// 库存：粮仓的粮袋、工坊的木料矿石、市场的货箱与钱箱，数量跟随城市储备。
function stock(m:Masonry,land:Land,food:number,logs:number,ore:number,goods:number,coins:number){
  const c=cityPoint()
  const y=(dx:number,dz:number)=>ground(land,c.x+dx,c.z+dz)
  for(let i=0;i<food;i++){
    const dx=2.5-.6+(i%3)*.36,dz=-1.2+.9+Math.floor(i/3)*.3,gy=y(dx,dz)
    m.cylinder(c.x+dx,gy+.2,c.z+dz,.2,.17,.4,7,0xd9c08a)
    m.cylinder(c.x+dx,gy+.42,c.z+dz,.12,.1,.08,7,0xb89a62)
  }
  for(let i=0;i<logs;i++){
    const dz=-2.9-.74-Math.floor(i/2)*.2,gy=y(.4,dz)+.14+Math.floor(i/2)*.17
    beam(m,[c.x+.4-1.0,gy,c.z+dz],[c.x+.4-.3,gy,c.z+dz],.18,0x6a4634,6)
    beam(m,[c.x+.4-.3,gy,c.z+dz],[c.x+.4-.28,gy,c.z+dz],.14,0xffb970,6)
  }
  for(let i=0;i<ore;i++){
    const dx=.4-1.0+(i%2)*.3,dz=-2.9+.1+Math.floor(i/2)*.28,gy=y(dx,dz)
    m.rock(c.x+dx,gy+.16,c.z+dz,.3,.26,.28,i%2?0x5a768d:0x70d5ed,[.1,i,.3],true)
  }
  for(let i=0;i<goods;i++){
    const dx=-1.9+.95+(i%2)*.4,dz=1.9-.55+Math.floor(i/2)*.4,gy=y(dx,dz)
    m.block(c.x+dx,gy+.2,c.z+dz,.36,.4,.36,m.vary(i%2?0x8b5b3f:0x9c6a45,.12),.03)
    m.block(c.x+dx,gy+.2,c.z+dz,.39,.08,.39,gold,.01)
  }
  if(coins){
    const dx=-1.9-1.0,dz=1.9-.5,gy=y(dx,dz)
    m.block(c.x+dx,gy+.15,c.z+dz,.5,.3,.36,0x6a4a3d,.03)
    m.block(c.x+dx,gy+.32,c.z+dz,.52,.07,.38,gold,.01)
    for(let i=0;i<3;i++)m.cylinder(c.x+dx-.12+i*.12,gy+.38,c.z+dz,.06,.06,.04,6,0xffd269)
  }
}

/** 望河城：九类设施随耐久呈现完好、受损、残骸与修缮状态；库存与灯光由真实城市状态驱动。 */
export function cityScenery(root:T.Group,land:Land){
  const c=cityPoint()
  const built=CITY_FACILITIES.map((kind,i)=>{
    const p=kind==='wall'?c:cityFacilityPoint(kind),gy=ground(land,p.x,p.z)
    const m=new Masonry(land.seed+700+i*29),g=new Masonry(land.seed+900+i*31)
    builders[kind](m,g)
    const mesh=m.mesh(),glow=g.mesh(true)
    mesh.castShadow=mesh.receiveShadow=true
    const group=new T.Group()
    group.position.set(p.x,gy,p.z)
    group.add(mesh)
    if(glow.geometry.attributes.position.count)group.add(glow)
    else {glow.geometry.dispose();(glow.material as T.Material).dispose()}
    const size=frames[kind]
    let wreck:T.Mesh|undefined,frame:T.Mesh|undefined
    if(kind==='wall'||size){
      const r=new Masonry(land.seed+950+i*13)
      if(kind==='wall'){
        for(let k=0;k<40;k++){
          const a=r.random()*tau,d=CITY_WALL_RADIUS*(.86+r.random()*.26)
          r.rock(Math.cos(a)*d,.14,Math.sin(a)*d,.7,.4,.6,r.vary(k%2?stoneDark:0x5a4a48,.2),[r.random()*.5,r.random()*3,r.random()*.4])
        }
      }else if(size)rubble(r,size[3],kind==='fields'?8:12)
      wreck=r.mesh()
      wreck.visible=false
      group.add(wreck)
    }
    if(size){
      const s=new Masonry(land.seed+970+i*17)
      scaffold(s,size[0],size[1],size[2])
      frame=s.mesh()
      frame.visible=false
      group.add(frame)
    }
    root.add(group)
    return {kind,x:p.x,z:p.z,mesh,glow,wreck,frame}
  })
  // 炊烟：两户民居、城守厅与工坊各一缕；工坊只在真的开工时冒烟。
  const hp=cityFacilityPoint('houses'),kp=cityFacilityPoint('keep'),wp=cityFacilityPoint('workshop')
  const stacks=[
    {x:hp.x-.95,z:hp.z-.25,y:ground(land,hp.x-.95,hp.z-.25)+2.58,work:false},
    {x:hp.x+.95,z:hp.z+.35,y:ground(land,hp.x+.95,hp.z+.35)+2.66,work:false},
    {x:kp.x-.72,z:kp.z-.3,y:ground(land,kp.x,kp.z)+3.52,work:false},
    {x:wp.x+.52,z:wp.z-.2,y:ground(land,wp.x,wp.z)+2.78,work:true}
  ]
  const smoke=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({color:0xfff4d8,transparent:true,opacity:.36,depthWrite:false}),stacks.length*4)
  smoke.frustumCulled=false
  smoke.visible=false
  root.add(smoke)
  const puff=new T.Object3D()
  const street=new Masonry(land.seed+980),sg=new Masonry(land.seed+981)
  for(const [dx,dz] of LAMPS)lamp(street,sg,c.x+dx,ground(land,c.x+dx,c.z+dz),c.z+dz)
  root.add(street.mesh())
  const streetGlow=sg.mesh(true)
  root.add(streetGlow)
  let piles:T.Mesh|undefined,key=''
  return (w:World,low:boolean,day:number)=>{
    const t=w.city,lit=.36+.64*(1-day)
    smoke.visible=!low
    if(!low){
      const busy=!!t&&t.facilities.workshop>25&&t.wood>=1&&t.ore>=1
      for(const [i,s] of stacks.entries()){
        for(let k=0;k<4;k++){
          const f=(w.time*.3+i*.17+k*.25)%1
          puff.position.set(s.x+f*f*.9,s.y+f*1.9,s.z+f*.25*Math.sin(w.time*1.3+i+k))
          puff.scale.setScalar(s.work&&!busy?0:.1+f*.24)
          puff.updateMatrix()
          smoke.setMatrixAt(i*4+k,puff.matrix)
        }
      }
      smoke.instanceMatrix.needsUpdate=true
    }
    // 脚手架只出现在工匠正在修缮的那一处受损设施上。
    const fixer=w.actors.find(a=>a.id===ARTISAN&&a.hp>0)
    let target:typeof built[number]|undefined,best=3.2
    if(fixer&&t)for(const b of built){
      const hp=t.facilities[b.kind]
      if(hp<=0||hp>=100)continue
      const d=Math.hypot(fixer.x-b.x,fixer.z-b.z)
      if(d<best){best=d;target=b}
    }
    for(const b of built){
      const hp=t?t.facilities[b.kind]:0
      const gone=hp<=0
      b.mesh.visible=!gone||b.kind==='wall'
      // 城墙被毁时保留一道矮残垣，仍与通行障碍一致。
      b.mesh.scale.y=b.kind==='wall'?(gone?.4:hp<70?.8:1):1
      if(b.wreck)b.wreck.visible=gone
      if(b.frame)b.frame.visible=b===target
      ;(b.mesh.material as T.MeshLambertMaterial).color.setHex(hp<70?0x93857c:0xffffff)
      b.glow.visible=!gone
      ;(b.glow.material as T.MeshBasicMaterial).color.setScalar(lit)
    }
    ;(streetGlow.material as T.MeshBasicMaterial).color.setScalar(lit)
    const food=t?Math.min(6,Math.ceil(t.food/6)):0,logs=t?Math.min(4,Math.ceil(t.wood/4)):0,ore=t?Math.min(4,Math.ceil(t.ore/3)):0
    const goods=t?Math.min(5,Math.ceil(t.goods/2)):0,coins=t&&t.coins>0?1:0
    const next=[food,logs,ore,goods,coins].join('-')
    if(next!==key){
      key=next
      if(piles){disposeTree(piles);piles=undefined}
      if(food+logs+ore+goods+coins){
        const m=new Masonry(11)
        stock(m,land,food,logs,ore,goods,coins)
        piles=m.mesh()
        root.add(piles)
      }
    }
  }
}
