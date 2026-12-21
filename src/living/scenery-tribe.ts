import * as T from 'three'
import {Masonry} from '../engine/scene/masonry'
import {beam} from './scenery-kit'
import {ground,type Land} from './map'
import {campPoint,facilityPoint,TRIBE_FACILITIES,type TribeFacility} from './tribe'
import type {World} from './adventure'

const tau=Math.PI*2
const clamp=(n:number)=>Math.max(0,Math.min(1,n))

function hut(m:Masonry,seed:number){
  const hide=seed%2?0x8f3529:0x983d2d
  m.block(0,.2,0,2.05,.42,1.5,0x35292b,.04)
  m.block(0,.78,0,1.78,1.02,1.28,0x6a4a3d,.045)
  m.block(0,1.3,0,1.9,.22,1.38,0x4d322d,.03)
  for(const s of [-1,1]){
    m.quad([s*.98,1.38,.74],[0,2.12,.74],[0,2.12,-.74],[s*.98,1.38,-.74],hide)
    m.quad([0,2.12,.74],[0,2.12,-.74],[s*.06,2.26,-.66],[s*.06,2.26,.66],0x3b2629)
    m.cylinder(s*.78,1.42,.68,.08,.1,.94,5,0x4b3028)
    m.cylinder(s*.78,1.46,-.68,.075,.095,.9,5,0x4b3028)
    m.rock(s*.78,1.98,.68,.12,.16,.11,0xe7d5aa)
  }
  m.block(0,2.18,0,.17,.2,1.48,0x3a2828,.025)
  m.block(-.44,.82,.68,.7,1.12,.1,0x2d2226,.025)
  m.block(.5,.88,.7,.31,.52,.08,0xf0b248,0)
  for(const s of [-1,1])m.block(.5+s*.18,.88,.74,.04,.56,.05,0x2b2123,0)
  m.rock(0,2.37,.4,.2,.28,.17,0xf1e1be)
  m.rock(0,2.37,.58,.1,.18,.09,0x2a2022)
}

function store(m:Masonry,seed:number){
  m.block(0,.15,0,1.95,.32,1.55,0x3d2c2c,.035)
  for(const [x,z,c] of [[-.52,.36,0x8b5b3f],[.42,.32,0x7c4d36],[-.38,-.42,0x8d6541],[.48,-.38,0x6f4535]] as const){
    m.block(x,.58,z,.64,.66,.62,c,.035)
    for(const s of [-1,1])m.block(x+s*.19,.58,z,.07,.68,.66,0x3e2c2a,0)
    m.block(x,.93,z,.7,.09,.68,0xc59a58,.02)
  }
  m.cylinder(-.92,.58,.22,.29,.32,.72,7,0x6c4533)
  m.cylinder(-.92,.97,.22,.315,.315,.08,7,0xc59a58)
  m.cylinder(.94,.54,-.18,.26,.3,.66,7,0x724834)
  for(const x of [-.9,.9])for(const z of [-.68,.68])m.cylinder(x,1.05,z,.065,.08,1.5,5,0x4b3029)
  m.quad([-.98,1.82,.76],[.98,1.82,.76],[.98,1.58,-.76],[-.98,1.58,-.76],seed%2?0xa43b2c:0x9a3428)
  m.quad([-.98,1.82,.76],[.98,1.82,.76],[.98,2.02,.58],[-.98,2.02,.58],0x5a2a27)
  m.block(0,1.81,.76,.72,.09,.1,0x3e2a2a,.02)
  m.rock(.18,1.43,.72,.19,.24,.16,0xf0dfb8)
  for(const s of [-1,1])m.tri([.18+s*.04,1.5,.78],[.18+s*.3,1.79,.62],[.18+s*.18,1.71,.78],0xead8b2)
}

function watch(m:Masonry){
  for(const sx of [-1,1])for(const sz of [-1,1]){
    m.cylinder(sx*.66,1.48,sz*.66,.11,.16,2.96,5,0x49302b)
    m.cylinder(sx*.66,.12,sz*.66,.22,.25,.24,6,0x5b4037)
  }
  for(const y of [1.35,2.05])for(const [a,b] of [[[-.66,0,-.66],[-.66,0,.66]],[[-.66,0,-.66],[.66,0,-.66]],[[.66,0,.66],[.66,0,-.66]],[[.66,0,.66],[-.66,0,.66]]] as const){
    beam(m,[a[0],y,a[2]],[b[0],y,b[2]],.14,0x5b3a30)
  }
  m.block(0,2.86,0,1.72,.18,1.72,0x5b3c32,.03)
  for(const s of [-1,1]){
    m.block(s*.78,3.12,0,.13,.52,1.75,0x52332c,.02)
    m.block(0,3.12,s*.78,1.75,.52,.13,0x52332c,.02)
  }
  m.block(0,3.22,-.78,.9,.1,.12,0x3a2727,.015)
  for(const s of [-1,1]){
    m.quad([s*.94,3.92,.68],[0,4.22,.58],[0,4.22,-.58],[s*.94,3.92,-.68],0x7d2d31)
    m.quad([0,4.22,.58],[0,4.22,-.58],[0,4.42,-.42],[0,4.42,.42],0x4a2629)
  }
  m.cylinder(0,4.75,-.1,.055,.075,2.5,5,0x3e2a28)
  m.tri([.05,5.45,-.1],[.78,5.3,-.26],[.05,5.08,-.1],0xd84832)
  m.tri([.05,5.45,-.1],[.78,5.3,-.26],[.55,5.28,-.14],0xffd37c)
  // ladder
  for(const s of [-1,1])m.cylinder(s*.24,1.45,.94,.055,.06,2.85,5,0x6a4636)
  for(let i=0;i<6;i++)m.cylinder(0,.32+i*.43,.95,.045,.045,.48,5,0x7a5140)
  m.rock(0,2.85,0,.72,.35,.72,0x4f3432)
}

function palisade(m:Masonry,seed:number){
  const n=18
  for(let i=0;i<n;i++){
    const a=i*tau/n
    if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.3)continue
    const r=3.05+.08*Math.sin(i*2.1+seed)
    const x=Math.sin(a)*r,z=Math.cos(a)*r,h=1.12+.22*Math.abs(Math.sin(i*1.7+seed))
    m.cylinder(x,h*.5,z,.055,.17,h,5,i%3?0x553a31:0x614236)
    m.cylinder(x,h+.05,z,.035,.06,.24,5,0x75503d)
    if(i%2===0){
      const a2=(i+1)*tau/n,x2=Math.sin(a2)*r,z2=Math.cos(a2)*r
      beam(m,[x,.88,z],[x2,.86,z2],.11,0x4c312b)
    }
  }
  m.rock(0,1.25,1.4,.13,.22,.11,0xead8b2)
}

const builders:Record<TribeFacility,(m:Masonry,seed:number)=>void>={
  hut:(m,seed)=>hut(m,seed),store:(m,seed)=>store(m,seed),watch:(m)=>watch(m),palisade:(m,seed)=>palisade(m,seed)
}

/** 黑牙营地设施随部落状态显隐与受损压缩；纯消费世界快照，不参与模拟。 */
export function tribeScenery(root:T.Group,land:Land){
  const camp=campPoint(land)
  const built=TRIBE_FACILITIES.map((kind,i)=>{
    const p=kind==='palisade'?camp:facilityPoint(land,kind),y=ground(land,p.x,p.z)
    const m=new Masonry(land.seed+410+i*23)
    builders[kind](m,land.seed+i)
    const mesh=m.mesh()
    mesh.castShadow=true;mesh.receiveShadow=true
    const group=new T.Group()
    group.position.set(p.x,y,p.z)
    group.add(mesh)
    root.add(group)
    return {kind,group}
  })
  return (w:World,_low:boolean)=>{
    const t=w.tribe
    for(const {kind,group} of built){
      const hp=t&&!t.collapsed?t.facilities[kind]:0
      group.visible=hp>0
      if(!group.visible)continue
      const ratio=clamp(hp/100)
      group.scale.set(1,.56+.44*ratio,1)
    }
  }
}