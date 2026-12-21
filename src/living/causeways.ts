import * as T from 'three'
import { Masonry, type XYZ } from '../engine/scene/masonry'
import { beam } from './scenery-kit'
import { fordSite, ground, river, walkable, type Land, type Point } from './map'
import type { World } from './adventure'

const tau=Math.PI*2
const clamp=(t:number)=>Math.max(0,Math.min(1,t))
const smooth=(t:number)=>t*t*(3-2*t)
const cyan=0x82fff6,brass=0xe6aa50
type TerrainFrame={time:number,divine:Pick<World['divine'],'fords'|'sunkAt'|'groves'>}

// 中央留给星纹，两端逐级沉入沙岸。将离中心等距的一对踏石烘成一组。
function stones(land:Land,id:number,index:number){
  const m=new Masonry(land.seed+17*id+index),g=new Masonry(land.seed)
  for(const side of index?[-1,1]:[0]){
    const x=side*(index*.72+.1),y=index===3?.445:.46
    const depth=1.98+m.random()*.14
    const width=side?.716:.919
    m.block(x,y-.69,0,width-.045,1.07,depth-.18,0x283747,.073,0,.4)
    m.block(x,y-.18,0,width,.33,depth,m.vary(0x637487,.14),.072,0,.56)
    m.block(x,y-.079,0,width-.09,.155,depth-.12,m.vary(0x637d8f,.15),.046,0,.8)
    for(const bank of [-1,1]){
      const z=bank*depth*.38
      m.block(x,y,z,.21,.032,.1,brass,.014,Math.PI/4)
      if(index===2){
        m.cylinder(x,.26,bank*1.12,.35,.29,.86,6,0x40506c)
        m.cylinder(x,.66,bank*1.12,.301,.25,.09,6,brass)
        g.rock(x,.845,bank*1.12,.27,.42,.27,cyan,[0,.36,0],true)
      }else if(index<3){
        m.cylinder(x,.13,bank*1.1,.28,.247,.25+m.random()*.33,6,m.vary(0x34495e))
      }
    }
    if(!side){
      g.arc(0,y+.009,0,.349,.041,cyan,0,tau,8)
      for(const a of [-1,1])for(const b of [-1,1]){
        g.quad([0,y+.012,0],[a*.27,y+.012,0],[a*.078,y+.012,b*.094],[0,y+.012,b*.53],0xffdc8e)
      }
    }else if(index===2){
      g.arc(x,y+.009,0,.22,.078,cyan,0,tau,4)
      for(const b of [-1,1])g.tri([x-.062,y+.009,b*.23],[x+.062,y+.009,b*.23],[x,y+.009,b*.44],0xffdc8e)
    }else{
      for(const b of [-1,1]){
        const q=x+side*.12
        g.quad([q,y+.009,0],[q-side*.105,y+.009,0],[x-side*.175,y+.009,b*.32],[x-side*.065,y+.009,b*.32],cyan)
      }
    }
  }
  const group=m.mesh()
  group.add(g.mesh(true))
  return group
}

// 只在升降期间更新，按模拟时间求解弹道。半途读档时不依赖上一帧。
function spray(root:T.Group){
  const stone=new T.OctahedronGeometry(1)
  const drops=new T.InstancedMesh(stone,new T.MeshBasicMaterial({color:0xb2fcff}),36)
  stone.addEventListener('dispose',()=>drops.dispose())
  drops.castShadow=drops.receiveShadow=drops.frustumCulled=false
  root.add(drops)
  const foam=new Masonry(1)
  for(let j=0;j<10;j++)foam.arc(0,0,0,1,.029,0xbcffff,tau*j/10,tau*(j+.82)/10,4)
  const ripple=foam.mesh(true)
  ripple.material.transparent=true
  ripple.material.depthWrite=false
  root.add(ripple)
  const transform=new T.Object3D()
  return (t:number,up:boolean,low:boolean)=>{
    ripple.visible=t<1.1
    drops.visible=ripple.visible&&!low
    if(!ripple.visible)return
    ripple.position.y=.036
    ripple.scale.set(1.4+1.17*t,1,.88+t*.95)
    ripple.material.opacity=.92*(1-t/1.1)
    if(!drops.visible)return
    for(let i=0;i<drops.count;i++){
      const x=1.9*Math.sin(i*17),sign=i%2===0?-1:1
      const lag=(up?Math.abs(x):1.9-Math.abs(x))*.113
      const age=clamp((t-lag-.13)/(.46+.2*((i*13)%17)/17))
      const arc=4*age*(1-age)
      transform.position.set(x+age*.31*Math.cos(i),arc*(.39+.61*((i*7)%13)/13),sign*(1+age*(.4+(i%5)*.13)))
      transform.scale.set(.079*arc,.145*arc,.066*arc)
      transform.rotation.x=sign*(age-.45)*2
      transform.updateMatrix()
      drops.setMatrixAt(i,transform.matrix)
    }
    drops.instanceMatrix.needsUpdate=true
  }
}

function crossing(root:T.Group,land:Land,id:number){
  const {x,z}=fordSite(land,id),base=new T.Group()
  base.position.set(x,0,z)
  root.add(base)
  const pairs=Array.from({length:4},(_,i)=>stones(land,id,i))
  base.add(...pairs)
  const splash=spray(base)
  return (w:TerrainFrame,low:boolean)=>{
    const {fords,sunkAt}=w.divine
    const up=fords[id]>=0,at=up?fords[id]:sunkAt[id],t=w.time-at
    base.visible=at>=0&&(up||t<1.1)
    if(!base.visible)return
    for(let i=0;i<pairs.length;i++){
      const stage=clamp((t-(up?i:3-i)*.088)/.55)
      const amount=smooth(up?stage:1-stage)
      pairs[i].visible=amount>0
      pairs[i].position.y=(amount-1)*1.2
    }
    splash(t,up,low)
  }
}

function leaves(m:Masonry,x:number,y:number,z:number,size:number){
  for(let j=0;j<6;j++){
    const yaw=j*tau/6+.43*m.random(),dx=Math.cos(yaw)*size,dz=Math.sin(yaw)*size
    const base:XYZ=[x,y-.07,z],ridge:XYZ=[x+.55*dx,y+size*.56,z+.55*dz]
    const tip:XYZ=[x+dx,y+size*(.46+m.random()*.44),z+dz]
    for(const sign of [-1,1]){
      const edge:XYZ=[ridge[0]+sign*dz*.25,ridge[1]-size*.27,ridge[2]-sign*dx*.25]
      m.tri(base,ridge,edge,m.vary(0x2a9374))
      m.tri(ridge,tip,edge,m.vary(sign===1?0x87dd70:0x41c790))
    }
  }
}

function grove(land:Land,p:Point){
  const root=new T.Group()
  const m=new Masonry(land.seed+97)
  // 外围草簇各按当地坡度着地，河面和障碍物留空。
  for(let j=0;j<58;j++){
    const yaw=j*2.4,r=2.3*Math.sqrt(j/58)
    const x=p.x+r*Math.cos(yaw),z=p.z+r*Math.sin(yaw)
    if(Math.abs(x-river(land,z))<2.38||!walkable(land,x,z))continue
    leaves(m,x,ground(land,x,z),z,.18+.17*m.random())
  }
  const flowers=Array.from({length:3},(_,i)=>{
    const a=i*tau/3+.36,x=p.x+.69*Math.cos(a),z=p.z+.69*Math.sin(a),y=ground(land,x,z)
    leaves(m,x,y,z,.54)
    const bud=new Masonry(i),nectar=new Masonry(i)
    beam(bud,[0,-.045,0],[0,.5,0],.074,0x26765e)
    for(let j=0;j<6;j++){
      const q=j*tau/6
      bud.rock(.157*Math.cos(q),.51,.157*Math.sin(q),.446,.27,.25,0xb97bff,[0,-q,.42],true)
      nectar.rock(.157*Math.cos(q),.592,.157*Math.sin(q),.342,.126,.138,0xffc1fa,[0,-q,.41],true)
    }
    nectar.rock(0,.66,0,.24,.39,.24,0xffefa0,[0,.2,0],true)
    const flower=bud.mesh()
    flower.add(nectar.mesh(true))
    flower.position.set(x,y,z)
    root.add(flower)
    return flower
  })
  const carpet=m.mesh()
  carpet.castShadow=false
  root.add(carpet)
  function remove(){
    root.removeFromParent()
    root.traverse(obj=>{
      if(!(obj instanceof T.Mesh))return
      obj.geometry.dispose()
      obj.material.dispose()
    })
  }
  return {root,x:p.x,z:p.z,flowers,carpet,remove}
}
export function causeways(root:T.Group,land:Land){
  const paths=[0,1,2].map(i=>crossing(root,land,i))
  const groves:ReturnType<typeof grove>[]=[]
  return (w:TerrainFrame,low:boolean)=>{
    for(const path of paths)path(w,low)
    const plants=w.divine.groves
    while(groves.length>plants.length)groves.pop()!.remove()
    for(const [i,p] of plants.entries()){
      let patch=groves[i]
      if(!patch||patch.x!==p.x||patch.z!==p.z){
        patch?.remove()
        patch=groves[i]=grove(land,p)
        root.add(patch.root)
      }
      const age=w.time-p.start
      patch.carpet.position.y=-.74*(1-smooth(clamp(age/.51)))
      patch.flowers.forEach((flower,j)=>{
        flower.visible=p.charges>j
        flower.scale.setScalar(smooth(clamp((age-j*.12)/.7)))
        flower.rotation.y=low?0:.12*Math.sin(w.time*1.6+j)
      })
    }
  }
}
