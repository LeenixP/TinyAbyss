import * as T from 'three'
import {Masonry,type XYZ} from '../engine/scene/masonry'
import {ground,type Land} from './map'
import {CITY_WALL_RADIUS,CITY_GATE_HALF,CITY_WALL_SEGMENTS,CITY_FACILITIES,cityPoint,cityFacilityPoint,type CityFacility} from './city'
import type {World} from './adventure'

const stone=0x85929b,stoneDark=0x66737d,stoneLight=0xa4afb4,roofBlue=0x3f6d96,roofRed=0xa44836
const wood=0x76503a,woodDark=0x4e3328,cream=0xefdcb4,gold=0xd9b25a,soil=0x6d4a35,crop=0x6fa24d

function wall(m:Masonry){
  for(let i=0;i<CITY_WALL_SEGMENTS;i++){
    const a=i*Math.PI*2/CITY_WALL_SEGMENTS
    if(Math.abs(Math.atan2(Math.sin(a-Math.PI),Math.cos(a-Math.PI)))<CITY_GATE_HALF)continue
    const x=Math.cos(a)*CITY_WALL_RADIUS,z=Math.sin(a)*CITY_WALL_RADIUS,rot=-a+Math.PI/2
    m.block(x,.68,z,1.04,1.34,.46,i%3?stone:stoneDark,.035,rot,1)
    m.block(x,1.38,z,.94,.18,.55,stoneLight,.028,rot)
    if(i%2===0)m.block(x,1.58,z,.42,.28,.56,stone,.025,rot)
  }
}
function gate(m:Masonry){
  for(const s of [-1,1]){
    m.block(0,1.42,s*1.3,.94,2.84,.92,stone,.05)
    m.block(0,2.92,s*1.3,1.04,.2,1.02,stoneLight,.04)
    for(const t of [-1,0,1])m.block(0,3.12,s*1.3+t*.28,.5,.22,.28,t%2===0?stone:stoneDark,.025)
    m.block(0,1.2,s*1.62,.22,2.0,.2,wood,.02)
    m.block(0,2.25,s*1.3,.25,.32,.8,gold,.02)
  }
  m.block(0,2.75,0,.86,.62,3.42,stoneDark,.04)
  m.block(0,3.12,0,.9,.18,3.55,stoneLight,.035)
  // 敞开的木门扇与门洞
  for(const s of [-1,1])m.block(.1,1.02,s*.72,.16,1.95,.72,woodDark,.025)
  m.block(0,.16,0,1.0,.2,2.26,0x5f6a73,.03)
  for(const s of [-1,1]){
    m.cylinder(0,2.62,s*1.12,.07,.075,.7,5,woodDark)
    m.block(0,2.98,s*1.12,.38,.2,.38,gold,.02)
  }
}
function keep(m:Masonry){
  m.block(0,.22,0,2.42,.44,1.92,stoneDark,.04)
  m.block(0,.88,0,2.15,1.24,1.66,stone,.045)
  m.block(0,1.52,0,2.3,.16,1.8,stoneLight,.03)
  for(const s of [-1,1]){
    m.quad([s*1.08,1.58,.82],[0,2.52,.82],[0,2.52,-.82],[s*1.08,1.58,-.82],roofBlue)
    m.quad([0,2.52,.82],[0,2.52,-.82],[s*.08,2.72,-.7],[s*.08,2.72,.7],stoneDark)
  }
  m.block(0,2.62,0,.2,.24,1.7,woodDark,.025)
  m.cylinder(-.72,2.86,-.3,.11,.14,1.15,6,stoneDark)
  m.cylinder(-.72,3.42,-.3,.14,.11,.16,6,gold)
  m.block(0,.86,.84,.7,1.25,.14,woodDark,.03)
  for(const s of [-1,1])m.block(s*.65,1.05,.86,.38,.48,.07,0xf3c55f,0)
  m.block(0,3.0,.06,1.12,.65,.06,roofBlue,.02)
  m.rock(0,3.0,.11,.26,.32,.12,gold,[0,0,0],true)
  m.rock(0,3.0,.16,.11,.16,.08,roofRed,[0,0,0],true)
}
function houses(m:Masonry){
  for(const [x,z,roof,h] of [[-.95,-.25,roofRed,1.35],[.95,.35,roofBlue,1.45]] as const){
    m.block(x,.72,z,1.35,.92,1.15,cream,.035)
    m.block(x,1.22,z,1.5,.16,1.28,woodDark,.025)
    m.quad([x-.72,1.34,z+.62],[x,1.92,z+.52],[x,1.92,z-.52],[x-.72,1.34,z-.62],roof)
    m.quad([x+.72,1.34,z+.62],[x,1.92,z+.52],[x,1.92,z-.52],[x+.72,1.34,z-.62],roof)
    const f=z+Math.sign(-z)*.59
    m.block(x,f>z?z+.55:z-.55,.72,0.42,0.8,.14,woodDark,.02)
    m.cylinder(x+.35,1.85,z-.15,.1,.12,h,5,stoneDark)
    m.block(x-.3,1.02,z-.59,.32,.38,.08,0xf2c25a,0)
  }
}
function granary(m:Masonry){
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
  for(const [x,z,c] of [[-.48,.78,0xd2ac6a],[.35,.82,0xc99958]] as const){m.block(x,.3,z,.48,.36,.42,c,.03);m.block(x,.5,z,.5,.07,.44,woodDark,.02)}
  m.cylinder(.65,.35,.8,.25,.29,.48,7,wood)
}
function tower(m:Masonry){
  m.block(0,.15,0,1.42,.3,1.42,stoneDark,.04)
  m.block(0,1.25,0,1.18,2.1,1.18,stone,.045)
  m.block(0,2.32,0,1.38,.2,1.38,stoneLight,.035)
  for(const x of [-.5,0,.5])for(const z of [-.5,.5])m.block(x,2.55,z,.32,.28,.32,stone,.025)
  for(const x of [-.5,.5])for(const z of [-.5,0,.5])m.block(x,2.55,z,.32,.28,.32,stone,.025)
  m.block(0,3.0,0,1.06,.22,1.06,woodDark,.03)
  for(const s of [-1,1]){
    m.quad([s*.55,3.1,.52],[0,3.76,.42],[0,3.76,-.42],[s*.55,3.1,-.52],roofBlue)
  }
  m.quad([0,3.76,.42],[0,3.76,-.42],[0,3.96,-.3],[0,3.96,.3],roofBlue)
  m.cylinder(.44,3.72,0,.055,.075,1.5,5,woodDark)
  m.tri([.48,5.05,0],[1.12,4.88,-.14],[.48,4.68,0],gold)
  m.block(0,1.35,.6,.34,.56,.09,0xf1c45b,0)
  m.block(0,1.35,-.6,.34,.56,.09,0xf1c45b,0)
  for(let i=0;i<5;i++)m.block(-.62,.38+i*.29,.66,.42,.07,.05,woodDark,0)
}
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
function workshop(m:Masonry){
  m.block(0,.16,0,1.85,.32,1.5,stoneDark,.035)
  m.block(0,.78,0,1.58,0.96,1.24,0xa38a6e,.04)
  m.quad([-.92,1.28,.68],[0,1.86,.58],[0,1.86,-.58],[-.92,1.28,-.68],roofRed)
  m.quad([.92,1.28,.68],[0,1.86,.58],[0,1.86,-.58],[.92,1.28,-.68],0x9a3e31)
  m.cylinder(.52,1.92,-.2,.16,.2,1.35,6,stoneDark)
  m.cylinder(.52,2.64,-.2,.2,.18,.16,6,stone)
  m.block(-.28,.65,.64,.62,.5,.12,0xffa53a,0)
  m.block(-.28,.65,.68,.5,.37,.07,0xffdc6d,0)
  m.block(.42,.35,0,.55,.46,.48,0x4b4b52,.03)
  m.block(.42,.62,0,.45,.12,.42,0x6f717a,.02)
  m.rock(.82,.3,.6,.24,.24,.3,0x393b41)
  m.cylinder(-.62,.55,.68,.15,.18,.72,6,woodDark)
}
function market(m:Masonry){
  const stalls=[[-.56,.25,roofBlue],[.56,-.2,roofRed],[0,.78,gold]] as const
  for(const [x,z,c] of stalls){
    for(const sx of [-1,1])m.cylinder(x+sx*.38,.86,z,.05,.06,1.55,5,woodDark)
    m.block(x,1.58,z,.95,.09,.72,c,.025)
    for(const sx of [-1,1])for(const sz of [-1,1])m.block(x+sx*.45,1.55,z+sz*.34,.12,.26,.12,cream,.02)
    m.block(x,.78,z,.78,.12,.58,wood,.025)
    for(const dx of [-.24,0,.24])m.block(x+dx,.92,z,.17,.14,.2,dx?0xe2b049:0xcc5e43,.02)
  }
  m.cylinder(.9,1.6,-.7,.06,.07,1.9,5,woodDark)
  m.rock(.9,2.5,-.7,.22,.28,.2,0xffd269,[0,0,0],true)
  m.block(-.9,.32,.82,.5,.42,.44,0xba8e5c,.03)
  m.cylinder(-.95,.5,.35,.24,.28,.5,7,wood)
}
const builders:Record<CityFacility,(m:Masonry)=>void>={
  wall:m=>wall(m),gate:m=>gate(m),tower:m=>tower(m),houses:m=>houses(m),granary:m=>granary(m),
  fields:m=>fields(m),workshop:m=>workshop(m),market:m=>market(m),keep:m=>keep(m)
}
/** 望河城石墙、城门与八类城建设施随耐久显隐和压缩。 */
export function cityScenery(root:T.Group,land:Land){
  const c=cityPoint()
  const built=CITY_FACILITIES.map((kind,i)=>{
    const p=kind==='wall'?c:cityFacilityPoint(kind),y=ground(land,p.x,p.z)
    const m=new Masonry(land.seed+700+i*29)
    builders[kind](m)
    const mesh=m.mesh()
    mesh.castShadow=true;mesh.receiveShadow=true
    const group=new T.Group()
    group.position.set(p.x,y,p.z)
    group.add(mesh)
    root.add(group)
    return {kind,group}
  })
  return (w:World,_low:boolean)=>{
    const t=w.city
    for(const {kind,group} of built){
      const hp=t?t.facilities[kind]:0
      group.visible=hp>0
      if(!group.visible)continue
      const ratio=Math.max(.18,Math.min(1,hp/100))
      group.scale.set(1,.55+.45*ratio,1)
    }
  }
}