import { BoxGeometry, CircleGeometry, DoubleSide, GreaterDepth, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, RingGeometry, Scene } from 'three'
import { part } from '../engine/actors/forge'
import { QIMU_CENTER, dist, height, type Land, type Site } from './map'
import type { Actor, World } from './adventure'
import { traveller } from './cast-travellers'
import { wildlife } from './cast-wildlife'
import { merchantFigure } from './cast-merchant'
import { CITY_CENTER, CITY_FACILITIES, cityFacilityPoint, neutralRoleOf } from './city'
import { tribeRoleOf } from './tribe'
import type { Motion } from './village-types'

export interface Pose {
  t:number,phase:number,move:number,wind:number,hit:number,hurt:number,down:number,
  shoot:number,gather:number,rest:number,drink:number,bowEquipped:boolean,alert:number,
  work?:Site['kind'],age:number,id?:number,slope?:number
  job?:Motion,cargo?:'wood'|'ore'|'mixed'|'food',forge?:boolean
}
const {PI,cos,sin}=Math
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
function smooth(n:number){const x=clamp(n);return x*x*(3-2*x)}

// 镜头从南偏东俯视。斜跨半步让惯用手的轨迹露出轮廓。
function workFacing(action:Motion|undefined,facing:number){
  if(action==='sleep')return PI
  if(action==='eat')return -1.223
  if(action==='clear'||action==='build'||action==='craft'||action==='sow'||action==='harvest')return facing+1.025
  if(action==='drop'||action==='pray')return facing+.677
  return facing
}

function effect(parent:Group,geometry:CircleGeometry|RingGeometry|BoxGeometry,color:number) {
  const mesh=new Mesh(geometry,new MeshBasicMaterial({
    color,transparent:true,depthWrite:false,side:DoubleSide,toneMapped:false
  }))
  parent.add(mesh)
  return mesh
}

// 寝室在可通行的门槛后，进出只移动显示模型。中途遇袭可在门口恢复作战。
function enter(base:Group,age:number,duration:number){
  const f=smooth(Math.min(age,duration-age)/.73)
  base.position.x-=.39*f
  base.position.z-=.87*f
  base.visible=f<.985
}
function figure(parent:Group,land:Land,a:Actor) {
  const hero=a.kind==='hero',animal=a.kind==='wolf'||a.kind==='deer'
  const base=part(parent,a.kind,[0,0,0])
  const rig=part(base,'rig',[0,0,0])
  const role=a.kind==='guard'?'guard':a.kind==='neutral'?neutralRoleOf(a.id):undefined
  const tribe=a.id?tribeRoleOf(a.id):undefined
  const scale=hero?.969:animal?.93:a.kind==='guard'?.9:a.kind==='neutral'?.82:tribe==='chief'?.9:.755
  const pose=animal?wildlife(rig,a.kind==='deer'):traveller(rig,hero,a.kind==='archer',false,role,tribe)
  const surfaces:MeshStandardMaterial[]=[]
  const solids:Mesh[]=[]
  rig.traverse(obj=>{
    if(!(obj instanceof Mesh))return
    if(obj.material instanceof MeshStandardMaterial) surfaces.push(obj.material)
    if(!animal&&obj.parent?.name!=='axe'&&obj.parent?.name!=='pick') solids.push(obj)
  })
  // 先画普通场景，再用反向深度测试仅标出被挡住的轮廓。角色本体最后画，避免自遮挡。
  // 轮廓按需创建：英雄、绮罗、禾音与正在跟拍的生灵常显，其余角色不占绘制。
  let ghost:Mesh[]|null=null
  const outline=(color:number)=>{
    if(ghost)return
    const ink=new MeshBasicMaterial({color,depthFunc:GreaterDepth,depthWrite:false,toneMapped:false})
    ghost=solids.map(obj=>{
      const shadow=new Mesh(obj.geometry,ink)
      shadow.renderOrder=1
      obj.renderOrder=2
      obj.add(shadow)
      return shadow
    })
  }
  const contact=effect(base,new CircleGeometry(.517,14),0x1a1623)
  contact.rotation.x=-PI/2
  contact.position.y=.043
  contact.scale.set(.856*scale,animal?1.36:scale,1)
  contact.material.opacity=.295
  const arc=effect(base,new RingGeometry(.925,1.104,24,1,0,1.949),hero?0xffefa1:0xff7255)
  arc.position.y=.683*scale
  const guide=effect(parent,new BoxGeometry(1,1,1),hero?0x93ffff:0xff5d43)
  const sparks=part(base,'burst',[0,.82*scale,0],f=>f.glow(()=>{
    for(let i=0;i<9;i++){
      const o=i*2.4, y=i*.108-.398
      f.spine(i%2?0xffac47:0xfff5bb,[[.39*cos(o),.41*y,.39*sin(o),.059],[.89*cos(o),y,.89*sin(o),.002]],4)
    }
  }))
  const chips=hero?part(base,'chips',[0,.67,0],f=>f.glow(()=>{
    for(let i=0;i<7;i++){
      const a=i*2.4
      f.spine(i%2?0xffeb74:0xffffcc,[[.54*cos(a),.22+i*.089,.51*sin(a),.051],
        [.71*cos(a),.27+i*.107,.73*sin(a),.002]],4)
    }
  })):null
  let phase=0,last=-1,pace=0,alert=0,rest=0
  return (w:World,u:Actor,low:boolean,watchId:number)=>{
    const {time}=w, age=time-u.since,act=u.action, fallen=act==='down'
    base.visible=!fallen||age<1.423
    guide.visible=false
    if(!base.visible)return
    const dt=time-last, jump=last<0||dt>.45||dt<0||dist(base.position,u)>2
    const moving=act==='walk'||act==='run'
    // 航向取最短角，步态相位只随实际路程推进，停帧、暂停不积累位移。
    const siteWork=act==='gather'?land.sites[w.site]?.kind:undefined
    let work=siteWork,gather=act==='gather'?smooth(age/.235)*smooth((1.7-age)/.254):0
    // 木、矿、药在采集坐标右前方，宝箱靠近石门。身体略侧，让手臂的弧线可见。
    const gatherFacing=siteWork==='camp'||siteWork==='ruin'?PI-.427:siteWork==='herb'?1.944:2.561
    const v=w.village
    let job=hero&&!fallen&&u.target<0&&act!=='drink'&&act!=='attack'&&act!=='shoot'&&
      act!=='gather'&&v.motion!=='idle'?v.motion:undefined
    // 中立职业走到工位后做与模拟一致的工作：工匠修缮、农人耕作、矿工采掘、商人理货。
    if(role&&act==='idle'&&u.target<0&&w.city){
      if(role==='artisan'){
        let best=3.2
        for(const k of CITY_FACILITIES){
          const p=cityFacilityPoint(k),hp=w.city.facilities[k],d=Math.hypot(u.x-p.x,u.z-p.z)
          if(hp>0&&hp<100&&d<best){best=d;job='build'}
        }
      }else if(role==='farmer'){
        const home=w.city.people.find(p=>p.id===u.id)?.home
        const p=home==='qimu'?{x:QIMU_CENTER.x+2.4,z:QIMU_CENTER.z+1.2}:cityFacilityPoint('fields')
        if(Math.hypot(u.x-p.x,u.z-p.z)<2.6)job='sow'
      }else if(role==='miner'){
        if(Math.hypot(u.x-CITY_CENTER.x-5,u.z-CITY_CENTER.z+5)<2.4){work='ore';gather=smooth(age/.23)*smooth((2.6-age)/.23)}
      }else if(role==='trader'){
        const p=cityFacilityPoint('market')
        if(Math.hypot(u.x-p.x,u.z-p.z)<3||Math.hypot(u.x-QIMU_CENTER.x,u.z-QIMU_CENTER.z)<2.6)job='talk'
      }
    }
    const cargo=job==='carry'||job==='drop'?(v.carry.wood?v.carry.ore?'mixed':'wood':v.carry.ore?'ore':undefined):undefined
    const direction=siteWork?gatherFacing:act==='rest'&&!job?-.784:workFacing(job,u.facing)
    const turn=direction-base.rotation.y
    base.rotation.y=jump?direction:base.rotation.y+Math.atan2(sin(turn),cos(turn))*clamp(dt*11)
    if(moving&&!jump) phase+=dist(base.position,u)*(animal?4.2:5.21)
    pace+=(Number(moving)-pace)*(jump?1:clamp(dt*10))
    alert+=(Number(u.target>=0||act==='attack'||act==='shoot')-alert)*(jump?1:clamp(dt*9))
    rest=job==='sleep'||job==='rest'?smooth((time-v.since)/.39):act==='rest'&&!job?smooth(age/.39):jump?0:Math.max(0,rest-dt*5)
    last=time
    base.position.set(u.x,height(land,u.x,u.z),u.z)
    if(job==='sleep')enter(base,time-v.since,5)
    rig.scale.setScalar(scale*(fallen?1-smooth((age-.85)/.576):1))
    const attack=act==='attack', shooting=act==='shoot'
    const wind=attack?smooth(age/.239)*(1-smooth((age-.247)/.109)):0
    const hit=attack?smooth((age-.238)/.139)*(1-smooth((age-.414)/.306)):0
    const shoot=shooting?smooth(age/.325)*(1-smooth((age-.637)/.32)):0
    const impact=clamp((time-u.hitAt)/.334),hurt=sin(PI*Math.sqrt(impact))
    // 上坡前倾、下坡后仰，只在移动时取样，不改变模拟坐标。
    const fx=Math.sin(base.rotation.y),fz=Math.cos(base.rotation.y)
    const slope=moving?clamp((height(land,u.x+fx*.4,u.z+fz*.4)-height(land,u.x-fx*.4,u.z-fz*.4))/.8):0
    pose({
      t:time+u.id*1.551,phase,move:pace,wind,hit,hurt,shoot,alert,work,age:job&&hero?time-v.since:age,
      job,cargo,forge:job==='craft'&&Math.hypot(u.x+16.19,u.z-2.98)<.7,
      bowEquipped:w.weapon==='bow',down:fallen?smooth(age/.49):0,
      gather,id:u.id,slope,
      rest,drink:act==='drink'?sin(PI*clamp(age/.8)):0
    })
    const seen=hero||u.id===watchId||u.id===w.society.merchant.id||u.id===w.village.npc.id
    if(seen){
      outline(hero?0xffcd57:u.id===watchId?0xfff1b8:0xa8f0e0)
      for(const s of ghost!)s.visible=true
    }else if(ghost)for(const s of ghost)s.visible=false
    for(const m of surfaces) m.emissive.setRGB(.94*hurt,.143*hurt,.06*hurt)
    sparks.visible=impact<1&&!low
    if(sparks.visible){
      sparks.position.y=.76*scale+impact*.25
      sparks.scale.setScalar(.41+.59*impact)
    }
    if(chips){
      const p=clamp((age%.85-.337)/.435)
      chips.visible=(work==='ore'||work==='wood')&&p>0&&p<1
      if(chips.visible){
        chips.position.set(-.32,.67+.153*sin(p*PI),.836)
        chips.scale.setScalar(.14+p*.873)
      }
    }
    arc.visible=attack&&age>.245&&age<.52
    if(arc.visible){
      const p=clamp((age-.245)/.275)
      arc.material.opacity=sin(p*PI)*.951
      arc.scale.setScalar((.881+.42*p)*scale)
      arc.rotation.set(PI/2-.18,.16,-.243+1.724*p)
    }
    if(shooting&&age<.63){
      guide.visible=true
      const rise=height(land,u.aim.x,u.aim.z)-base.position.y
      const range=dist(u,u.aim)
      guide.position.set((u.x+u.aim.x)/2,base.position.y+.33+rise/2,(u.z+u.aim.z)/2)
      guide.scale.set(.041+.026*shoot,.019,Math.hypot(range,rise))
      guide.rotation.set(-Math.atan2(rise,range),Math.atan2(u.aim.x-u.x,u.aim.z-u.z),0,'YXZ')
      guide.material.opacity=.483+.401*shoot
    }
  }
}

function farmerFigure(root:Group,l:Land){
  const base=part(root,'farmer',[0,0,0]),rig=part(base,'rig',[0,0,0])
  const pose=traveller(rig,false,false,true)
  const shadow=effect(base,new CircleGeometry(.397,14),0x1a1623)
  shadow.rotation.x=-PI/2
  shadow.position.y=.042
  shadow.material.opacity=.293
  base.scale.setScalar(.89)
  let phase=0,last=-1,pace=0
  return (w:World)=>{
    const n=w.village.npc,t=w.time,job=n.action,age=t-n.since,dt=t-last
    const refresh=last<0||dt<0||dt>.45||dist(base.position,n)>2
    const moving=job==='walk'||job==='carry'||job==='flee'
    const work=job==='chop'?'wood':job==='gather'?'herb':job==='mine'?'ore':undefined
    const cargo=job==='carry'||job==='drop'?(n.wood?'wood':'food'):undefined
    if(!refresh&&moving)phase+=dist(base.position,n)*5.812
    pace+=(Number(moving)-pace)*(refresh?1:clamp(dt*10))
    const other=dist(n,w.society.merchant)<1?w.society.merchant:w.hero
    const look=job==='talk'?Math.atan2(other.x-n.x,other.z-n.z):job==='idle'?.437:workFacing(job,n.facing)
    const turn=look-base.rotation.y
    base.rotation.y+=Math.atan2(sin(turn),cos(turn))*(refresh?1:clamp(dt*11))
    base.position.set(n.x,height(l,n.x,n.z),n.z)
    base.visible=true
    if(job==='sleep')enter(base,age,6)
    last=t
    pose({t,phase,move:pace,wind:0,hit:0,hurt:0,down:0,shoot:0,drink:0,alert:0,bowEquipped:false,
      age,job,cargo,work,gather:work?smooth(age/.23)*smooth((2.5-age)/.23):0,
      rest:job==='rest'||job==='sleep'?smooth(age/.39):0})
  }
}

function arrow(parent:Group) {
  return part(parent,'arrow',[0,0,0],f=>{
    f.spine([0xffd05b,0x67371c],[[0,0,-.94,.003],[0,0,-.49,.04],[0,0,0,.034]],5)
    f.spine(0xf3faff,[[0,0,-.15,.094],[0,0,.038,.003]],4)
  })
}

/** 世界是唯一输入。表演层不参与攻击判定，箭头沿模拟轨迹飞行。 */
export function createCast(scene:Scene,land:Land) {
  const root=new Group()
  root.name='cast'
  scene.add(root)
  const cast=new Map<number,ReturnType<typeof figure>>()
  const merchant=merchantFigure(root,land)
  const farmer=farmerFigure(root,land)
  const arrows:Group[]=[]
  return {
    update(w:World,low:boolean,watchId=-1){
      merchant(w)
      farmer(w)
      for(const a of [w.hero,...w.actors]){
        let draw=cast.get(a.id)
        if(!draw){draw=figure(root,land,a);cast.set(a.id,draw)}
        draw(w,a,low,watchId)
      }
      while(arrows.length<w.arrows.length) arrows.push(arrow(root))
      for(let i=0;i<arrows.length;i++){
        const bolt=w.arrows[i],mesh=arrows[i]
        mesh.visible=!!bolt
        if(!bolt)continue
        const {x,z,from,to}=bolt
        const length=dist(from,to)||1,p=clamp(dist(bolt,from)/length)
        const y=height(land,from.x,from.z),rise=height(land,to.x,to.z)-y
        mesh.position.set(x,y+p*rise+.824+.163*sin(p*PI),z)
        mesh.rotation.set(-Math.atan2(rise+.163*PI*cos(p*PI),length),
          Math.atan2(to.x-from.x,to.z-from.z),0,'YXZ')
      }
    },
    dispose(){
      const resources=new Set<{dispose():void}>()
      root.traverse(obj=>{
        if(obj instanceof Mesh){resources.add(obj.geometry);resources.add(obj.material)}
      })
      for(const r of resources)r.dispose()
      root.removeFromParent()
      root.clear()
      cast.clear()
      arrows.length=0
    }
  }
}
