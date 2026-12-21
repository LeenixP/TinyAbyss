import * as T from 'three'
import { DT, roomOf } from '../game/run'
import { layouts } from '../content/landscapes'
import { faceExit } from './actors/recovery'
import type { Actor, GameEvent } from '../game/types'
import type { Duel } from '../game/duel'
import { IMPACT } from '../contracts/visual'
import type { createActor } from './actors'
import { part } from './actors/forge'
import { disposeTree } from './scene/atmosphere'
import { World } from './world'
import { contactEvents } from './feedback'

type Unit = ReturnType<typeof createActor>
const smooth=(x:number)=>{const p=Math.max(0,Math.min(1,x));return p*p*(3-2*p)}

// 一把木托、铜箍、反曲臂的手弩。遮住收起的剑，弓弦随弩机复位。
function arbalest(unit:Unit){
  const rig=unit.root.getObjectByName('rig')!
  const stock=part(rig as T.Group,'arbalest',[0,0,0],f=>{
    f.spine([0x58321e,0xa46834,0x59372d],[[0,0,-.53,.095],[0,0,-.26,.123],[0,0,.38,.086],[0,0,.6,.065]])
    for(const s of [-1,1]){
      f.spine([0xeeb45a,0x613735,0x99543b,0xffcd7e],
        [[0,0,.32,.118],[s*.27,0,.31,.102],[s*.58,0,.19,.074],[s*.79,0,.02,.048],[s*.9,0,.09,.022]])
      f.rock(0xf6c67e,[s*.77,0,.04],[.048,.071,.087])
    }
    f.rock(0xe1a156,[0,.03,-.12],[.11,.116,.084])
  })
  const cord=part(stock,'string',[0,.04,.04],f=>{
    for(const s of [-1,1]) f.spine(0xffdbab,[[s*.78,0,0,.018],[0,0,-.39,.018]],4)
  })
  const point=part(stock,'head',[0,.105,0],f=>{
    f.glow(()=>f.spine([0xffb46a,0xff6940],[[0,0,-.26,.022],[0,0,.4,.027],[0,0,.44,.099],[0,0,.65,.004]],5))
  })
  return {stock,cord,point}
}

function sight(){
  const root=new T.Group()
  const line=new T.Mesh(new T.BoxGeometry(.069,.033,1),new T.MeshBasicMaterial({
    color:0xff7643,transparent:true,depthWrite:false
  }))
  const ring=new T.Mesh(new T.RingGeometry(.41,.47,32),new T.MeshBasicMaterial({
    color:0xffba71,transparent:true,depthWrite:false,side:T.DoubleSide
  }))
  ring.rotation.x=-Math.PI/2
  const arrow=part(root,'quarrel',[0,0,0],f=>{
    f.glow(()=>{
      f.spine([0xbb3123,0xff9a32,0xffefb0],[[0,0,-.77,.008],[0,0,-.53,.05],[0,0,0,.041],[0,0,.04,.118],[0,0,.22,.002]])
      for(const s of [-1,1]) f.spine(0xffad64,[[0,0,-.41,.044],[s*.097,0,-.62,.014]],4)
    })
  })
  root.add(line,ring)
  return {root,line,ring,arrow}
}

/** 仅试验页引用。所有坐标、离弦和消失时点均取自模拟，不推算命中。 */
export class DuelView {
  private bow?:ReturnType<typeof arbalest>
  private sight=sight()
  private trial!:Duel
  private missedAt=-1
  private retreatAt=-1
  private fellWithBow=false
  private miss={x:0,z:0,yaw:0}
  constructor(readonly world:World){
    world.viewpoint={x:-7.5,z:16.5}
    world.stage.scene.add(this.sight.root)
  }
  reset(d:Duel){
    this.trial=d
    this.missedAt=this.retreatAt=-1
    this.fellWithBow=false
    this.bow=undefined
    this.world.rewind()
    this.world.update(d.run,0,[])
  }
  update(events:GameEvent[]){
    const d=this.trial,a=d.archer
    this.world.update(d.run,DT,contactEvents(events))
    if(d.stage==='retreat' && this.retreatAt<0) this.retreatAt=d.frame
    if(a.hp) this.fellWithBow=d.stage==='aim'||d.stage==='recover'||d.stage==='ready'
    for(const e of events) if(e.type==='hit-result' && e.move==='quarrel' && e.outcome==='miss'){
      this.missedAt=d.frame
      this.miss={...a.aim,yaw:a.facing}
    }
  }
  private decorate=(a:Actor,u:Unit)=>{
    const d=this.trial
    if(!a.id && a.hp && a.motion==='victory' && d.run.clearedAt!==null){
      faceExit(u,a,d.run.roomTime-d.run.clearedAt,layouts[roomOf(d.run).id].gate,d.run.classId==='priest')
      return
    }
    if(a.id===0 && a.hp && a.motion==='run' && d.run.classId==='knight' && a.shield>0)
      u.pose('run',0,d.run.roomTime,.88)
    if(!a.id && d.sidestepping && a.motion==='run'){
      // 脚步仍沿实际移动方向，目光和持杖肩侧向威胁。
      const angle=Math.atan2(d.archer.x-a.x,d.archer.z-a.z)-a.facing
      const lean=Math.sin(angle)
      u.sockets.head.rotation.y+=.54*lean
      u.sockets.head.parent!.rotation.z-=.14*lean
      u.sockets.mainHand.parent!.rotation.x-=.32
    }
    if(a!==d.archer || d.formation==='original') return
    const aiming=d.stage==='aim', recovering=d.stage==='recover', ready=d.stage==='ready'
    const main=u.sockets.mainHand,off=u.sockets.offHand
    if(!a.hp){
      main.visible=!this.fellWithBow
      if(this.bow) this.bow.stock.visible=false
      return
    }
    const draw=d.stage==='retreat'?smooth((d.frame-this.retreatAt)/26):1
    if(d.stage==='retreat'){
      u.root.rotation.y=a.facing+Math.PI
      u.pose('run',0,-d.run.roomTime)
      main.rotation.x+=draw*1.8
    }
    const showing=aiming || recovering || ready || (d.stage==='retreat' && draw>.5)
    if(!this.bow && !showing) return
    const {stock,cord,point}=this.bow??=arbalest(u)
    stock.visible=showing
    main.visible=!stock.visible
    if(!stock.visible) return
    // 射击期间只播弩机和肩臂，不叠加同一 basic 动作的挥剑步态。
    if(aiming || recovering) u.pose('idle',0,d.run.roomTime)
    const p=aiming || recovering?a.progress:0
    const lift=smooth(p/.24)*(1-smooth((p-.66)/.34))
    const kick=smooth((p-IMPACT)/.055)*(1-smooth((p-.51)/.21))
    const hips=u.sockets.head.parent!
    hips.rotation.set(.12*lift-.14*kick, .16*(1-lift),0)
    if(d.stage!=='retreat') hips.position.set(0,.51-.036*lift,-.058*kick)
    u.sockets.head.rotation.set(-.22+.14*lift,-.1*(1-lift),0)
    main.parent!.rotation.set(-.18-.75*lift,.62,.34)
    off.parent!.rotation.set(-.32-.68*lift,-.69,-.28)
    const sling=(1-draw)*2+(recovering && d.formation==='limited'?smooth((p-.8)/.2):0)
    stock.position.set(-.32*sling,.74+.27*lift-.12*sling,.54-.24*kick-.32*sling)
    stock.rotation.set(.69*(1-lift)-kick*.19,.54*sling,-.47*sling)
    cord.scale.z=.1+.9*(1-smooth((p-IMPACT)/.045))
    point.visible=aiming || ready
  }
  draw(){
    const d=this.trial,a=d.archer,q=d.bolt
    const {line,ring,arrow}=this.sight
    line.visible=d.stage==='aim' && !!a.hp && d.run.clearedAt===null
    const age=this.missedAt<0?1:(d.frame-this.missedAt)*DT
    ring.visible=line.visible || !!q || age<.34
    arrow.visible=!!q || age<.84
    if(line.visible){
      const dx=a.aim.x-a.x,dz=a.aim.z-a.z
      line.position.set(a.x+dx*.5,.12,a.z+dz*.5)
      line.scale.z=Math.hypot(dx,dz)
      line.rotation.y=Math.atan2(dx,dz)
      line.material.opacity=.42+.52*smooth(a.progress/IMPACT)
    }
    if(ring.visible){
      const p=q?.to??(line.visible?a.aim:this.miss)
      ring.position.set(p.x,.072,p.z)
      ring.material.opacity=q ? .56 : line.visible?.65+.3*smooth(a.progress/IMPACT):.56*(1-smooth(age/.34))
    }
    if(q){
      arrow.position.set(q.pos.x,1,q.pos.z)
      arrow.rotation.set(0,Math.atan2(q.to.x-q.from.x,q.to.z-q.from.z),0)
      arrow.scale.setScalar(1)
    }else if(age<.84){
      arrow.position.set(this.miss.x,Math.max(.09,1-age*9),this.miss.z)
      arrow.rotation.set(.94*smooth(age/.11),this.miss.yaw,0,'YXZ')
      arrow.scale.setScalar(1-smooth((age-.6)/.24))
    }
    this.world.draw(d.run,false,this.decorate)
  }
  dispose(){
    disposeTree(this.sight.root)
    this.world.dispose()
  }
}
