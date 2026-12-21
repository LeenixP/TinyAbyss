import type { Group } from 'three'
import { Masonry } from '../engine/scene/masonry'
import { ground, type Land } from './map'
import type { World } from './adventure'
import { beam } from './scenery-kit'

const iron=0x394259,brass=0xffbd4b,walnut=0x74402b,ivory=0xffdda2

function forge(m:Masonry,g:Masonry){
  // 两侧开口的石炉与砧座。底部埋入坡面。
  m.block(0,.015,0,1.47,.45,1.72,0x817175)
  for(const side of [-1,1]){
    for(let i=0;i<4;i++)m.block(side*.464,.318+.22*i,-.19,.34,.22,1.13,m.vary(0x9e4e3e),.03)
    m.block(side*.551,.429,-.14,.227,.14,1.47,iron,.029)
  }
  m.block(0,1.164,-.19,1.42,.189,1.28,iron)
  m.block(0,1.29,-.19,1.26,.115,1.12,brass)
  m.cylinder(0,1.47,-.19,.63,.33,.34,8,0x9c5647)
  m.cylinder(0,1.81,-.19,.331,.323,.44,8,iron)
  m.cylinder(0,2,-.19,.382,.401,.103,8,brass)
  g.cylinder(0,2.057,-.19,.271,.271,.019,8,0xff4e27)
  for(const side of [-1,0,1])g.rock(.184*side,.524,.131,.291,side?.47:.684,.454,
    side?0xff742c:0xffdb59,[.05,.26,.21*side],true)
  m.block(-.136,.426,.623,.272,.386,.237,iron)
  m.block(-.136,.612,.623,.58,.123,.269,0x9aa0b2)
  beam(m,[.35,.229,.53],[.57,.63,.74],.108,walnut)
  m.block(.352,.264,.55,.391,.196,.163,iron)
}
function apothecary(m:Masonry,g:Masonry){
  m.block(0,-.016,0,1.43,.572,1.65,0x817175)
  m.block(0,.534,0,1.21,.731,1.39,walnut)
  for(const side of [-1,1]){
    m.block(side*.523,1.01,-.533,.115,1.75,.15,walnut,.011)
    m.block(0,.552,side*.71,1.14,.058,.061,brass,.01)
  }
  m.block(0,.922,0,1.443,.131,1.578,0xd39758)
  for(let i=-2;i<=2;i++){
    const shade=i%2?ivory:0x2d9b77,x=i*.28
    const a=x-.14,b=x+.14
    m.quad([a,2.064,-.774],[b,2.064,-.774],[b,1.79,.19],[a,1.79,.19],shade)
    m.quad([a,1.79,.19],[b,1.79,.19],[b,1.581,.19],[a,1.581,.19],shade,.85)
    m.tri([a,1.581,.19],[b,1.581,.19],[x,1.469,.19],shade)
  }
  for(const i of [-1,0,1]){
    const x=i*.374,y=i?1.142:1.233,z=i?.364:.442
    g.rock(x,y-.023,z,.314,i?.306:.441,.311,i<0?0x49e0db:i?0xc2f770:0xfda4b7)
    m.cylinder(x,y+.167,z,.078,.091,.163,6,ivory)
    m.cylinder(x,y+.262,z,.106,.108,.085,6,walnut)
  }
}
function beacon(m:Masonry,g:Masonry){
  m.cylinder(0,0,0,.347,.29,.681,8,iron)
  m.cylinder(0,.353,0,.379,.461,.144,8,brass)
  for(const side of [-1,1]){
    beam(m,[side*.231,.389,0],[side*.468,.792,0],.178,iron,6)
    beam(m,[side*.468,.792,0],[side*.322,1.12,0],.16,brass,6)
  }
  g.rock(0,.935,0,.562,1.341,.61,0x5cfff5,[0,.368,0],true)
}
function bridgeLamp(m:Masonry,g:Masonry){
  for(const i of [-1,1]){
    const x=i*1.231,z=i*1.242
    m.cylinder(x,.921,z,.181,.117,1.56,6,walnut)
    m.cylinder(x,1.657,z,.281,.306,.147,8,brass)
    g.rock(x,2.117,z,.666,.987,.666,0x81f7eb,[0,.4,0],true)
    m.cylinder(x,2.535,z,.27,.05,.178,6,iron)
  }
}

/** 设施仅创建一次。位置贴着原有篱笆、屋脊和护栏，不占据过桥路线。 */
export function workshops(root:Group,l:Land){
  function place(build:(m:Masonry,g:Masonry)=>void,x:number,y:number,z:number){
    const m=new Masonry(l.seed),g=new Masonry(l.seed)
    build(m,g)
    const base=m.mesh()
    base.add(g.mesh(true))
    base.position.set(x,y,z)
    root.add(base)
    return base
  }
  const {x,z}=l.sites[0],furnace=place(forge,x-2.19,ground(l,x-2.19,z-2.19),z-2.19)
  const lab=place(apothecary,x+2.19,ground(l,x+2.19,z-2.15),z-2.15)
  furnace.scale.setScalar(.82)
  lab.scale.setScalar(.81)
  const tower=place(beacon,x-.562,ground(l,x,z-2.15)+3.171,z-2.15)
  const lamps=l.bridges.map(b=>place(bridgeLamp,b.x,0,b.z))
  return (w:World)=>{
    const {built,lamps:count}=w.society
    furnace.visible=built.forge
    lab.visible=built.alchemy
    tower.visible=built.beacon
    lamps.forEach((lamp,i)=>lamp.visible=i<count)
  }
}
