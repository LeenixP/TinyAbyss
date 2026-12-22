import * as T from 'three'
import {disposeTree,halo} from '../engine/scene/atmosphere'
import {Masonry} from '../engine/scene/masonry'
import {beam,rubble,scaffold} from './scenery-kit'
import {ground,palisadePosts,type Land} from './map'
import {campPoint,facilityPoint,TRIBE_FACILITIES,TRIBE_SLOTS,type TribeFacility} from './tribe'
import type {World} from './adventure'

const tau=Math.PI*2
const hide=0x8f3529,wood=0x5b3a30,woodDark=0x3e2a28,bone=0xead8b2,iron=0x40425a

function banner(m:Masonry,x:number,y:number,z:number,h:number,col:number){
  m.cylinder(x,y+h*.5,z,.05,.035,h,5,woodDark)
  m.quad([x,y+h,z],[x+.62,y+h-.08,z-.1],[x+.62,y+h-.62,z-.1],[x,y+h-.56,z],col)
  m.tri([x+.62,y+h-.08,z-.1],[x+.98,y+h-.32,z-.05],[x+.62,y+h-.62,z-.1],col,.85)
  m.tri([x+.1,y+h-.2,z],[x+.3,y+h-.32,z-.06],[x+.1,y+h-.44,z],bone)
}

// 棚屋：兽皮长屋，门帘、透光窗、屋脊旗与门楣骨饰。
function hut(m:Masonry,g:Masonry){
  m.block(0,.2,0,2.05,.42,1.5,0x35292b,.04)
  m.block(0,.78,0,1.78,1.02,1.28,0x6a4a3d,.045)
  m.block(0,1.3,0,1.9,.22,1.38,0x4d322d,.03)
  for(const s of [-1,1]){
    m.quad([s*.98,1.38,.74],[0,2.12,.74],[0,2.12,-.74],[s*.98,1.38,-.74],hide)
    m.quad([0,2.12,.74],[0,2.12,-.74],[s*.06,2.26,-.66],[s*.06,2.26,.66],0x3b2629)
    m.cylinder(s*.78,1.42,.68,.08,.1,.94,5,0x4b3028)
    m.cylinder(s*.78,1.46,-.68,.075,.095,.9,5,0x4b3028)
    m.rock(s*.78,1.98,.68,.12,.16,.11,bone)
    m.quad([s*.64,1.5,.5],[s*.3,1.86,.5],[s*.3,1.86,.1],[s*.64,1.5,.1],m.vary(0x7a2f28,.2))
  }
  m.block(0,2.18,0,.17,.2,1.48,0x3a2828,.025)
  m.block(-.44,.82,.68,.7,1.12,.1,0x2d2226,.025)
  m.block(.5,.88,.7,.31,.52,.08,0x2b2123,.01)
  g.block(.5,.88,.725,.25,.44,.03,0xffb648,0)
  m.rock(0,2.37,.4,.2,.28,.17,bone)
  m.rock(0,2.37,.58,.1,.18,.09,0x2a2022)
  banner(m,0,2.2,-.45,1.25,0xd84832)
}

// 储仓：四只加固木箱、两只木桶、兽皮顶棚与骨饰。
function store(m:Masonry,g:Masonry){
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
  m.quad([-.98,1.82,.76],[.98,1.82,.76],[.98,1.58,-.76],[-.98,1.58,-.76],0xa43b2c)
  m.quad([-.98,1.82,.76],[.98,1.82,.76],[.98,2.02,.58],[-.98,2.02,.58],0x5a2a27)
  m.quad([-.98,1.58,-.76],[.98,1.58,-.76],[.98,1.46,-.76],[-.98,1.46,-.76],0x8a3026,.7)
  m.block(0,1.81,.76,.72,.09,.1,0x3e2a2a,.02)
  m.rock(.18,1.43,.72,.19,.24,.16,bone)
  for(const s of [-1,1])m.tri([.18+s*.04,1.5,.78],[.18+s*.3,1.79,.62],[.18+s*.18,1.71,.78],bone)
  g.rock(-.92,.42,.52,.1,.14,.08,0xffb648,[0,0,0],true)
}

// 瞭望塔：四柱高台、护栏、兽皮顶、战旗、战鼓与火盆。
function watch(m:Masonry,g:Masonry){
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
    m.quad([s*.94,3.92,.68],[0,4.22,.58],[0,4.22,-.58],[s*.94,3.92,-.68],0x7d2d31)
    m.quad([0,4.22,.58],[0,4.22,-.58],[s*.06,4.42,-.42],[s*.06,4.42,.42],0x4a2629)
  }
  m.block(0,3.22,-.78,.9,.1,.12,0x3a2727,.015)
  banner(m,0,4.3,-.1,2.2,0xd84832)
  for(const s of [-1,1])m.cylinder(s*.24,1.45,.94,.055,.06,2.85,5,0x6a4636)
  for(let i=0;i<6;i++)m.cylinder(0,.32+i*.43,.95,.045,.045,.48,5,0x7a5140)
  m.rock(0,2.85,0,.72,.35,.72,0x4f3432)
  m.cylinder(-.4,3.2,.4,.24,.24,.3,8,0x8a5a3a)
  m.cylinder(-.4,3.2,.4,.25,.25,.05,8,bone)
  m.cylinder(.45,3.1,-.4,.16,.1,.16,6,iron)
  g.rock(.45,3.26,-.4,.24,.3,.24,0xff8a2c,[0,0,0],true)
  for(const s of [-1,1])m.rock(s*.78,3.5,.78,.14,.2,.12,bone)
}

// 木栅：柱位与通行障碍共用地图布局；缺口两侧立图腾柱。
function palisade(m:Masonry,g:Masonry){
  const posts=palisadePosts()
  for(const [k,p] of posts.entries()){
    const gate=k===0||k===posts.length-1
    const h=gate?p.h+.75:p.h
    m.cylinder(p.x,h*.5,p.z,.055,gate?.2:.17,h,5,k%3?wood:0x614236)
    if(gate){
      m.cylinder(p.x,h+.06,p.z,.05,.19,.3,5,0x75503d)
      m.rock(p.x,h-.25,p.z+.19,.3,.42,.14,hide)
      for(const s of [-1,1]){
        beam(m,[p.x+s*.12,h-.1,p.z],[p.x+s*.42,h+.28,p.z+.04],.09,bone,5)
        g.rock(p.x+s*.08,h-.2,p.z+.26,.07,.09,.05,0xffd24a,[0,0,0],true)
      }
    }else{
      m.cylinder(p.x,h+.05,p.z,.035,.06,.24,5,0x75503d)
      if(k%4===2)m.rock(p.x,h-.2,p.z+.16,.16,.22,.11,bone)
    }
    if(k>0&&!(k===posts.length-1)){
      const q=posts[k-1]
      beam(m,[q.x,.84,q.z],[p.x,.82,p.z],.11,0x4c312b)
      if(k%2===0)beam(m,[q.x,1.0,q.z],[p.x,.98,p.z],.07,0x5b3a30)
    }
  }
}

// 武器架与晾肉架：营地生活的固定陈设。
function racks(m:Masonry){
  for(const s of [-1,1]){
    m.cylinder(-1.2+s*.4,.5,2.4,.045,.045,1.0,5,woodDark)
    beam(m,[-1.2+s*.4,.1,2.25],[-1.2+s*.4,.95,2.4],.06,wood,4)
  }
  beam(m,[-1.62,.86,2.4],[-0.78,.86,2.4],.07,wood,4)
  for(let i=0;i<3;i++){
    const x=-1.5+i*.3
    beam(m,[x,.12,2.46],[x,.12,2.3],.05,wood,4)
    m.rock(x,1.22,2.3,.09,.3,.05,0xb8c4cc,[0,0,0],true)
    m.rock(x,.72,2.44,.3,.34,.08,i%2?hide:0x6a4a3d,[0,0,0])
  }
  for(const s of [-1,1])m.cylinder(1.4+s*.42,.6,-.3,.045,.045,1.2,5,woodDark)
  beam(m,[.95,1.14,-.3],[1.85,1.14,-.3],.06,wood,4)
}

// 篝火：石圈与柴堆，火苗单独成批以便伸缩。
function campfire(m:Masonry){
  for(let i=0;i<8;i++){const a=i*tau/8; m.rock(.42*Math.cos(a),.08,.42*Math.sin(a),.3,.22,.26,m.vary(0x6b5a52,.2),[a,0,.1])}
  for(const i of [-1,1])beam(m,[i*.3,.1,0],[-i*.26,.16,0],.1,0x4a332c,5)
}
function flameMesh(seed:number){
  const f=new Masonry(seed)
  for(const i of [-1,0,1])f.rock(i*.12,.27,0,.33,i?.49:.94,.43,i?0xff9525:0xffdf43,[.1,i*.48,-i*.28],true)
  return f.mesh(true)
}

// 储备：肉条、木垛与矿石，数量跟随部落库存。
function stock(m:Masonry,food:number,wood:number,ore:number){
  for(let i=0;i<food;i++){
    const x=1.08+i*.16
    m.block(x,.86,-.3,.08,.34,.05,i%2?0xa8483a:0xc05a44,.01)
    m.block(x,.68,-.3,.03,.06,.03,0x3a2a28,0)
  }
  for(let i=0;i<wood;i++){
    const y=.14+Math.floor(i/3)*.2,x=2.35+(i%3)*.22
    beam(m,[x,y,-.85],[x,y,-.15],.19,0x6a4634,6)
    beam(m,[x,y,-.15],[x,y,-.13],.15,0xffb970,6)
  }
  for(let i=0;i<ore;i++){
    const x=2.3+(i%2)*.3,z=.9+Math.floor(i/2)*.28
    m.rock(x,.16,z,.3,.26,.28,i%2?0x5a768d:0x70d5ed,[.1,i,.3],true)
  }
}

const CHIEF=TRIBE_SLOTS.find(s=>s.role==='chief')!.id
const builders:Record<TribeFacility,(m:Masonry,g:Masonry)=>void>={
  hut:(m,g)=>hut(m,g),store:(m,g)=>store(m,g),watch:(m,g)=>watch(m,g),palisade:(m,g)=>palisade(m,g)
}

/** 黑牙营地：设施随耐久呈现完好、受损、残骸与修缮四种状态；储备与篝火由真实部落状态驱动。 */
export function tribeScenery(root:T.Group,land:Land){
  const camp=campPoint(land)
  const built=TRIBE_FACILITIES.map((kind,i)=>{
    const p=kind==='palisade'?camp:facilityPoint(land,kind),y=ground(land,p.x,p.z)
    const m=new Masonry(land.seed+410+i*23),g=new Masonry(land.seed+430+i*19)
    builders[kind](m,g)
    const mesh=m.mesh(),glow=g.mesh(true)
    const group=new T.Group()
    group.position.set(p.x,y,p.z)
    group.add(mesh)
    if(glow.geometry.attributes.position.count)group.add(glow)
    else {glow.geometry.dispose();(glow.material as T.Material).dispose()}
    const r=new Masonry(land.seed+450+i*7)
    rubble(r,kind==='palisade'?3.4:1.05,kind==='palisade'?26:12)
    const wreck=r.mesh()
    wreck.visible=false
    group.add(wreck)
    let frame:T.Mesh|undefined
    if(kind!=='palisade'){
      const s=new Masonry(land.seed+470+i*11)
      scaffold(s,kind==='watch'?.9:1.05,kind==='watch'?.9:.82,kind==='watch'?3:1.9)
      frame=s.mesh()
      frame.visible=false
      group.add(frame)
    }
    root.add(group)
    return {kind,x:p.x,z:p.z,mesh,glow,wreck,frame}
  })
  const props=new Masonry(land.seed+485)
  racks(props)
  campfire(props)
  root.add(props.mesh())
  // 篝火让开营地地标本身，英雄仍可走到地标处。
  const fx=camp.x+.2,fz=camp.z+1.2,fy=ground(land,fx,fz)
  const flame=flameMesh(land.seed+491),light=halo(0xff9629,2.6,.55)
  flame.position.set(fx,fy+.1,fz)
  light.position.set(fx,fy+.45,fz)
  root.add(flame,light)
  let piles:T.Mesh|undefined,key=''
  return (w:World,low:boolean,day:number)=>{
    const t=w.tribe,alive=!!t&&!t.collapsed
    // 脚手架只出现在首领正在修缮的那一处受损设施上。
    const fixer=alive?w.actors.find(a=>a.id===CHIEF&&a.hp>0):undefined
    let target:typeof built[number]|undefined,best=3.2
    if(fixer&&t)for(const b of built){
      const hp=t.facilities[b.kind]
      if(hp<=0||hp>=100)continue
      const d=Math.hypot(fixer.x-b.x,fixer.z-b.z)
      if(d<best){best=d;target=b}
    }
    for(const b of built){
      const hp=alive?t.facilities[b.kind]:0
      const gone=hp<=0
      b.mesh.visible=!gone
      b.wreck.visible=gone
      if(b.frame)b.frame.visible=b===target
      ;(b.mesh.material as T.MeshLambertMaterial).color.setHex(hp<70?0x93786c:0xffffff)
      b.glow.visible=!gone
      ;(b.glow.material as T.MeshBasicMaterial).color.setScalar(.38+.62*(1-day))
    }
    flame.visible=light.visible=alive
    if(alive){
      flame.scale.y=1+.22*Math.sin(w.time*17)+.09*Math.sin(w.time*27)
      light.material.opacity=.26+.46*(1-day)+.1*Math.sin(w.time*12)
    }
    const food=alive?Math.min(6,Math.ceil(t.food/4)):0,logs=alive?Math.min(6,Math.ceil(t.wood/4)):0,ore=alive?Math.min(4,Math.ceil(t.ore/3)):0
    const next=food+'-'+logs+'-'+ore
    if(next!==key){
      key=next
      if(piles){disposeTree(piles);piles=undefined}
      if(food+logs+ore){
        const m=new Masonry(7)
        stock(m,food,logs,ore)
        piles=m.mesh()
        piles.position.set(camp.x,ground(land,camp.x,camp.z),camp.z)
        root.add(piles)
      }
    }
  }
}
