import * as T from 'three'
import { disposeTree, halo } from '../engine/scene/atmosphere'
import { Masonry } from '../engine/scene/masonry'
import type { World } from './adventure'
import { ground, QIMU_CENTER, QIMU_SPOTS, type Land } from './map'
import { beam, roof } from './scenery-kit'

const post=0x6b4333,plank=0xc58a4f,honey=0xd69046,stone=0x8c8c97,iron=0x40425a

// 货栈：石基、木板墙、双开门与草顶，门楣挂招牌。
function storehouse(m:Masonry,g:Masonry,x:number,y:number,z:number){
  m.block(x,y-.1,z,2.7,.5,2.1,0x65564d,.07)
  m.block(x,y+.75,z,2.5,1.3,1.9,plank,.04)
  for(const s of [-1,1]){
    m.block(x+s*1.22,y+.75,z,.16,1.34,2.02,post,.02)
    m.block(x,y+.75,z+s*.94,2.6,.14,.12,post,.02)
    m.block(x+s*.62,y+.6,z+.97,.56,1.0,.08,0x7a4a2c,.02)
    g.block(x+s*.62,y+.78,z+1.015,.3,.26,.02,0xffc159,0)
    m.block(x+s*1.26,y+.95,z,.06,.4,.7,0x7a4a2c,.01)
  }
  m.block(x,y+.6,z+1.0,.08,1.02,.05,iron,0)
  m.block(x,y+.55,z+1.06,.5,.08,.06,iron,0)
  roof(m,x,y+1.42,z,3.05,2.5,1.0,0x8a6a3a)
  m.block(x,y+1.5,z+1.2,.95,.3,.06,0xeeb546,.02)
  m.block(x,y+1.5,z+1.24,.7,.1,.03,0x7a4a2c,0)
  for(const s of [-1,1])m.block(x+s*.5,y+1.68,z+1.16,.05,.14,.05,iron,0)
}

// 工坊：单坡草棚、铁砧、料台、工具架与炉口。
function workshop(m:Masonry,g:Masonry,x:number,y:number,z:number){
  m.block(x,y-.08,z,2.3,.4,1.8,0x7c7784,.05)
  m.block(x,y+.95,z-.72,2.1,1.7,.16,0xa8683b,.03)
  for(const s of [-1,1]){
    m.block(x+s*1.0,y+.8,z+.7,.16,1.6,.16,post,.02)
    m.block(x+s*1.0,y+.95,z-.1,.14,.1,1.5,post,.01)
  }
  m.block(x,y+1.62,z,2.4,.14,1.9,post,.02)
  for(let i=-2;i<=2;i++){
    const u=x+i*.46,c=m.vary(i%2?0x699337:0x5a8230,.14)
    m.quad([u-.23,y+1.98,z-.98],[u+.23,y+1.98,z-.98],[u+.23,y+1.56,z+.98],[u-.23,y+1.56,z+.98],c)
    m.quad([u-.23,y+1.56,z+.98],[u+.23,y+1.56,z+.98],[u+.23,y+1.5,z+.98],[u-.23,y+1.5,z+.98],c,.7)
  }
  m.cylinder(x-.45,y+.3,z+.15,.2,.24,.5,7,0x6a4a3a)
  m.block(x-.45,y+.62,z+.15,.62,.14,.26,iron,.03)
  m.block(x-.45,y+.72,z+.15,.34,.1,.2,0x9aa0b2,.02)
  m.block(x+.45,y+.42,z-.25,1.0,.1,.55,honey,.02)
  for(const s of [-1,1])m.block(x+.45+s*.4,y+.2,z-.25,.1,.4,.45,post,.01)
  m.block(x+.3,y+.52,z-.25,.34,.1,.2,0x9aa0b2,.02)
  m.block(x+.7,y+.5,z-.2,.08,.08,.4,post,0)
  m.block(x+.78,y+.75,z-.62,.5,1.3,.4,0x817175,.04)
  m.block(x+.78,y+1.4,z-.62,.6,.1,.5,iron,.02)
  g.rock(x+.78,y+.62,z-.4,.3,.3,.16,0xff742c,[0,0,0],true)
  m.block(x-.25,y+1.25,z-.62,1.1,.07,.06,post,0)
  for(const [u,c] of [[-.6,0x9aa0b2],[-.25,iron],[.1,0xd9edff]] as const)m.block(x+u,y+1.08,z-.6,.07,.3,.05,c,0)
}

// 水井：石圈、木架、小顶与水桶。
function well(m:Masonry,_g:Masonry,x:number,y:number,z:number){
  m.cylinder(x,y+.22,z,.56,.56,.52,8,stone)
  m.cylinder(x,y+.44,z,.43,.43,.1,8,0x3f8fa5)
  for(const s of [-1,1]){
    m.block(x+s*.5,y+.85,z,.09,1.1,.09,post,.01)
    m.quad([x-.7,y+1.36,z],[x+.7,y+1.36,z],[x+.7,y+1.72,z+s*.5],[x-.7,y+1.72,z+s*.5],s>0?0xc74529:0xa44829)
  }
  m.block(x,y+1.28,z,1.2,.08,.08,post,.01)
  m.block(x,y+.95,z,.02,.5,.02,iron,0)
  m.cylinder(x+.12,y+.9,z,.1,.08,.16,6,0x996039)
}

// 摊位：木台、条纹篷布与檐下灯笼。
function stall(m:Masonry,g:Masonry,x:number,y:number,z:number,tintA:number){
  for(const sx of [-1,1])for(const sz of [-1,1])m.cylinder(x+sx*.72,y+.72,z+sz*.46,.045,.045,1.44,5,post)
  m.block(x,y+.56,z,1.56,.1,.98,honey,.02)
  m.block(x,y+.3,z,1.42,.46,.84,0x996039,.03)
  for(let i=-2;i<=2;i++){
    const u=x+i*.34,c=i%2?tintA:0xffedbd
    m.quad([u-.17,y+1.78,z-.56],[u+.17,y+1.78,z-.56],[u+.17,y+1.42,z+.62],[u-.17,y+1.42,z+.62],c)
    m.quad([u-.17,y+1.42,z+.62],[u+.17,y+1.42,z+.62],[u+.17,y+1.34,z+.62],[u-.17,y+1.34,z+.62],c,.8)
  }
  g.rock(x+.6,y+1.22,z+.62,.1,.15,.1,0xffe188,[0,0,0],true)
}

// 路牌：指向望河城与松灯谷的两块木牌。
function signpost(m:Masonry,g:Masonry,x:number,y:number,z:number){
  m.cylinder(x,y+.8,z,.06,.05,1.6,6,post)
  m.block(x+.3,y+1.36,z,.7,.2,.05,0xeeb546,.02,.3)
  m.block(x-.26,y+1.1,z,.62,.18,.05,honey,.02,-.5)
  g.rock(x,y+1.66,z,.11,.15,.11,0xffe188,[0,0,0],true)
}

// 农人禾谷在栖木集的打理点：三垄作物。
function field(m:Masonry,x:number,y:number,z:number){
  m.block(x,y-.05,z,2.2,.3,1.7,0x673f31,.06)
  for(let row=-1;row<=1;row++){
    m.block(x,y+.1,z+row*.5,2.0,.12,.4,0x8a5a33,.05)
    for(let i=-3;i<=3;i++){
      const u=x+i*.28,v=z+row*.5,t=y+.44+.05*Math.sin(i*1.7+row)
      m.tri([u-.06,y+.14,v],[u,t,v+.02],[u+.06,y+.14,v+.07],i%2?0x6fa24d:0x87b75a)
      m.tri([u+.06,y+.14,v+.07],[u,t,v+.02],[u+.1,y+.14,v-.03],0x5f9144)
    }
  }
  for(const s of [-1,1])m.block(x+s*1.08,y+.2,z,.07,.4,1.6,post,.02)
}

// 货栈旁的库存：木箱、粮袋与原木，数量跟随栖木集的真实储备。
function stock(m:Masonry,x:number,y:number,z:number,goods:number,food:number,wood:number){
  for(let i=0;i<goods;i++){
    const u=x+1.75+(i%2)*.52,v=z+.55-Math.floor(i/2)*.5
    m.block(u,y+.2,v,.42,.4,.42,m.vary(i%2?0x8b5b3f:0x9c6a45,.12),.03)
    m.block(u,y+.2,v,.45,.08,.45,0xeeb546,.01)
  }
  for(let i=0;i<food;i++){
    const u=x-1.72,v=z+.5-i*.42
    m.cylinder(u,y+.2,v,.2,.17,.4,7,0xd9c08a)
    m.cylinder(u,y+.42,v,.12,.1,.08,7,0xb89a62)
  }
  for(let i=0;i<wood;i++){
    const v=z-.35-i*.24
    beam(m,[x+1.3,y+.14,v],[x+2.5,y+.14,v],.2,0x6a4634,6)
    beam(m,[x+2.5,y+.14,v],[x+2.52,y+.14,v],.16,0xffb970,6)
  }
}

/** 栖木集的建筑与库存。纯消费世界快照：货箱、粮袋和原木数量来自城市状态里的栖木集储备。 */
export function qimuScenery(root:T.Group,land:Land){
  const lit=new Masonry(land.seed+811),glow=new Masonry(land.seed+812)
  for(const s of QIMU_SPOTS){
    const y=ground(land,s.x,s.z)
    if(s.kind==='store')storehouse(lit,glow,s.x-.3,y,s.z)
    else if(s.kind==='workshop')workshop(lit,glow,s.x,y,s.z)
    else if(s.kind==='well')well(lit,glow,s.x,y,s.z)
    else if(s.kind==='sign')signpost(lit,glow,s.x,y,s.z)
    else stall(lit,glow,s.x,y,s.z,s.x>QIMU_CENTER.x?0x2a9b93:0xc74529)
  }
  const fx=QIMU_CENTER.x+2.4,fz=QIMU_CENTER.z+1.2
  field(lit,fx,ground(land,fx,fz),fz)
  root.add(lit.mesh(),glow.mesh(true))
  const store=QIMU_SPOTS.find(s=>s.kind==='store')!,sy=ground(land,store.x,store.z)
  const ws=QIMU_SPOTS.find(s=>s.kind==='workshop')!,wy=ground(land,ws.x,ws.z)
  const stalls=QIMU_SPOTS.filter(s=>s.kind==='stall')
  const lampA=halo(0xffc45a,1.7,.5),lampB=halo(0xffc45a,1.7,.5)
  lampA.position.set(store.x-.3,sy+1.1,store.z+1.55)
  lampB.position.set(stalls[1].x,ground(land,stalls[1].x,stalls[1].z)+1.3,stalls[1].z+.7)
  root.add(lampA,lampB)
  const smoke=Array.from({length:4},()=>{
    const puff=new T.Mesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({color:0xfff4d8,transparent:true,depthWrite:false}))
    root.add(puff)
    return puff
  })
  let piles:T.Mesh|undefined,key=''
  return (w:World,low:boolean,day:number)=>{
    const q=w.city?.qimu
    const goods=q?Math.min(6,Math.ceil(q.goods/3)):0,food=q?Math.min(4,Math.ceil(q.food/6)):0,wood=q?Math.min(4,Math.ceil(q.wood/6)):0
    const next=goods+'-'+food+'-'+wood
    if(next!==key){
      key=next
      if(piles){disposeTree(piles);piles=undefined}
      if(goods+food+wood){
        const m=new Masonry(5)
        stock(m,store.x-.3,sy,store.z,goods,food,wood)
        piles=m.mesh()
        root.add(piles)
      }
    }
    for(let i=0;i<smoke.length;i++){
      const s=smoke[i]
      s.visible=!low
      if(low)continue
      const u=(w.time*.27+i*.25)%1
      s.position.set(ws.x+.78+u*.5,wy+1.55+u*1.7,ws.z-.62+u*.3*Math.sin(w.time*1.3+i))
      s.scale.setScalar(.1+.2*u)
      s.material.opacity=.4*(1-u)
    }
    for(const lamp of [lampA,lampB]){
      lamp.visible=day<.95
      lamp.material.opacity=.08+.5*(1-day)
    }
  }
}
