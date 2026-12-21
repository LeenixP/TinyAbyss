import * as T from 'three'
import type { GameEvent, Point } from '../game/types'
import type { FxId } from '../contracts/visual'
import { halo, disposeTree } from './scene/atmosphere'
import { Masonry, randomStream, type XYZ } from './scene/masonry'

export type Cue=Extract<GameEvent,{type:'fx'}>
const tau=Math.PI*2
const dir=(a:Point,b:Point)=>Math.atan2(b.x-a.x,b.z-a.z)
const palette:Record<FxId,number>={
  bolt:0x62caff,slash:0xffaa39,heal:0x63ff9b,guard:0x68d2ff,fire:0xff591b,frost:0x8cfaff,
  shock:0xff9e47,sigil:0x92efff,spawn:0xffde80,grow:0xffe08a,kill:0xffc369,loot:0xffd049,shot:0xadebff,warning:0xff3612,
  ward:0xffe08a,rebound:0xffd76a
}

function ink(geo:T.BufferGeometry,color:number,alpha=1,add=true){
  const mat=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:alpha,depthWrite:false,
    blending:add?T.AdditiveBlending:T.NormalBlending})
  return new T.Mesh(geo,mat)
}
function ring(r:number,width:number,c:number,alpha:number,span=tau,add=true){
  const mesh=ink(new T.RingGeometry(Math.max(0,r-width),r,60,1,0,span),c,alpha,add)
  mesh.rotation.x=-Math.PI/2
  return mesh
}
export function seal(r:number,c:number){
  const m=new Masonry(0)
  m.arc(0,0,0,r,.024,c)
  m.arc(0,0,0,r*.82,.012,c)
  for(let i=0;i<12;i++){
    const a=tau*i/12
    const p=(angle:number,w:number):XYZ=>[Math.cos(angle)*w*r,0,Math.sin(angle)*w*r]
    m.quad(p(a,1.09),p(a+.052,.91),p(a,i%3?.75:.57),p(a-.052,.91),c)
    m.arc(0,0,0,r*.92,.022,c,a+.086,a+tau/12-.086,6)
  }
  const mesh=m.mesh(true)
  Object.assign(mesh.material,{blending:T.AdditiveBlending,opacity:.82,transparent:true,depthWrite:false})
  return mesh
}
/** 贴地弧线，开口朝向 +Z（与角色正面一致），用于盾面与落点轮廓。 */
function arcRing(r:number,width:number,c:number,alpha:number,span:number){
  const mesh=ink(new T.RingGeometry(Math.max(0,r-width),r,40,1,-Math.PI/2-span/2,span),c,alpha)
  mesh.rotation.x=-Math.PI/2
  return mesh
}
function saber(width:number,c:number,span:number) {
  const points:number[]=[]
  const p=(i:number,side:number)=>{
    const u=i/40, angle=(u-.5)*span,rad=1-side*width*Math.sin(Math.PI*u)**.74*(1.3-u)
    return [rad*Math.sin(angle),.19*Math.sin(angle),rad*Math.cos(angle)]
  }
  for(let i=0;i<40;i++)points.push(...p(i,0),...p(i,1),...p(i+1,0),...p(i,1),...p(i+1,1),...p(i+1,0))
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  return ink(geo,c)
}
type Update = (progress:number)=>void

// 沿折线拼接四棱截面，保留真实纵深与尖角，不再为三层雷光各采样一条曲线。
function lightning(points:T.Vector3[],width:number,color:number,alpha:number,glow:boolean){
  const axis=points.at(-1)!.clone().sub(points[0]).normalize()
  const normal=new T.Vector3(0,1,0).cross(axis)
  if(normal.lengthSq()<.001)normal.set(1,0,0).cross(axis)
  normal.normalize()
  const side=axis.clone().cross(normal)
  const mesh=new Masonry(0)
  let prev:XYZ[]=[]
  for(let i=0;i<points.length;i++){
    const p=points[i],w=width*(i===0 || i===points.length-1 ? .36 : i%2 ? .84 : 1)
    const offset=(v:T.Vector3,k:number):XYZ=>[p.x+k*v.x,p.y+k*v.y,p.z+k*v.z]
    const ring=[offset(normal,w),offset(side,w),offset(normal,-w),offset(side,-w)]
    if(i)for(let j=0;j<4;j++){
      const next=(j+1)%4
      mesh.quad(prev[j],prev[next],ring[next],ring[j],color)
    }
    prev=ring
  }
  const node=mesh.mesh(true)
  Object.assign(node.material,{transparent:true,depthWrite:false,opacity:alpha,
    blending:glow?T.AdditiveBlending:T.NormalBlending,forceSinglePass:true,side:T.FrontSide})
  return node
}

function createEffect(cue:Cue,low:boolean) {
  const {fx,from,to,radius:r,arc,tint}=cue,c=tint?palette[tint]:palette[fx],root=new T.Group()
  const rnd=randomStream(Math.round(3817*to.z+7453*to.x+r*621))
  const updates:Update[]=[]
  const glow=(x:number,y:number,z:number,w:number,alpha=.8)=>{
    const node=halo(c,w,alpha);node.position.set(x,y,z);root.add(node);return node
  }
  const sparks=(count:number,speed=1.3)=>{
    // 火花沿同一个时间轴扩散，烘成一个带顶点色的网格，统一淡出与释放。
    const batch=new Masonry(0)
    const pos=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion(),angles=new T.Euler()
    for(let i=0;i<(low?count/2:count);i++){
      const a=rnd()*tau,h=.3+rnd()*1.4
      const color=rnd()<.4?0xffe9b0:c
      pos.set(Math.sin(a)*rnd(),h,Math.cos(a)*rnd()).multiplyScalar(speed)
      const {x,y,z}=pos
      angles.setFromQuaternion(q.setFromUnitVectors(up,pos.normalize()))
      batch.rock(x,y,z,.09,.09*(1.3+rnd()*3),.09,color,[angles.x,angles.y,angles.z],true)
    }
    const group=batch.mesh(true)
    Object.assign(group.material,{transparent:true,depthWrite:false,blending:T.AdditiveBlending,forceSinglePass:true})
    root.add(group)
    updates.push(p=>{group.scale.setScalar(.26+p*.86);group.position.y=.55-p*p*1.2})
  }
  root.position.set(to.x,.06,to.z)
  switch(fx) {
    case 'slash': {
      root.position.set(from.x,.76,from.z)
      const swing=new T.Group()
      const core=saber(.071,0xfffbd2,2.64),edge=saber(.244,c,2.87),trail=saber(.025,0xffdd6a,2.2)
      trail.scale.setScalar(1.093)
      swing.add(core,edge,trail)
      swing.scale.setScalar(r);root.add(swing)
      const x=to.x-from.x,z=to.z-from.z
      glow(x,0,z,1.54);sparks(10,.86)
      const impact=root.children.at(-1)!
      impact.position.set(x,0,z)
      updates.push(p=>{
        swing.rotation.y=dir(from,to)+.65-p*1.49
        swing.scale.setScalar(r*(.82+.35*Math.sqrt(p)))
        swing.position.y=.19-p*.38
        impact.position.y-=.46
      })
      break
    }
    case 'bolt': {
      const a=new T.Vector3(from.x-to.x,1.05,from.z-to.z),b=new T.Vector3(0,.79,0)
      if(a.distanceTo(b)<.65)a.set(-.56,4.9,-.41)
      const points=[a]
      const n=Math.max(5,Math.floor(a.distanceTo(b)*4))
      for(let i=1;i<n;i++)points.push(a.clone().lerp(b,i/n).add(new T.Vector3(rnd()*.31-.15,rnd()*.43-.21,rnd()*.31-.15)))
      points.push(b)
      root.add(lightning(points,.115,tint?0xff9826:0x268fff,.42,true),
        lightning(points,.052,tint?0xffe194:0xadf5ff,1,false))
      if(!low)for(let i=2;i<n;i+=4){const v=points[i];glow(v.x,v.y,v.z,.84,.36)}
      sparks(7);glow(0,.85,0,1.55,.55);glow(0,.3,0,1.3,.42)
      // 落点加一圈扩散电环，让 1× 窗口里也能看清雷击位置。
      const strike=ring(.66,.075,c,.9);root.add(strike)
      updates.push(p=>strike.scale.setScalar(.35+p*1.1))
      updates.push(p=>root.scale.y=1+.068*Math.sin(23*p))
      break
    }
    case 'guard': {
      // 护盾球压暗：避免与冰扇/接招预警同为高亮青而混淆层次。
      const shell=ink(new T.IcosahedronGeometry(r,1),c,.09)
      shell.position.y=.87
      const mesh=ink(new T.IcosahedronGeometry(r*1.01,1),c,.1);mesh.material.wireframe=true
      mesh.position.y=.87;root.add(shell,mesh,seal(r,c))
      updates.push(p=>{root.scale.setScalar(.76+Math.sqrt(p)*.32);root.rotation.y=p})
      break
    }
    case 'heal':case 'sigil':case 'spawn': {
      root.add(seal(r,c));glow(0,.36,0,2.1)
      if(fx==='heal')for(let i=0;i<5;i++){
        const cross=new T.Group()
        for(const k of [0,1])cross.add(ink(new T.BoxGeometry(k?.08:.3,k?.3:.08,.072),c))
        const a=tau*i/5;cross.position.set(.68*Math.cos(a),0,.68*Math.sin(a))
        root.add(cross)
        updates.push(p=>cross.position.y=(i%2)*.54+p*1.73)
      }
      if(fx==='spawn')sparks(19)
      updates.push(p=>{root.rotation.y=p;root.scale.setScalar(.63+.46*Math.sqrt(p))})
      break
    }
    case 'frost':case 'fire': {
      const ice=fx==='frost',chill=ice&&r<1,shards=new Masonry(0)
      for(let i=0;i<(low?8:16);i++){
        // 碎片从半径近半处起跳，给站在落点的角色留出轮廓。
        const a=i*2.39,d=(.5+rnd()*.52)*r
        const w=((ice ? .12 : .21)+rnd()*.12)*Math.min(1,r)
        const color=chill ? (i%3 ? 0x55bbec : 0xbcefff) : (i%3 ? c : ice ? 0xe1faff : 0xffcf41)
        shards.rock(d*Math.cos(a),w,d*Math.sin(a),2*w,(chill?6:9.4)*w,2*w,color,
          [.39*Math.sin(a),0,-.39*Math.cos(a)],true)
      }
      const burst=shards.mesh(true)
      // 群雷附霜与落点共享同一帧，改用半透明冰晶保留敌人轮廓。
      Object.assign(burst.material,{transparent:true,opacity:chill ? .62 : .77,depthWrite:false,
        blending:chill?T.NormalBlending:T.AdditiveBlending,forceSinglePass:true})
      root.add(burst)
      // 光晕压在地面并收小：照亮落点而不是把角色刷成白色。
      glow(0,.05,0,r*2.1,.5);sparks(13)
      updates.push(p=>root.scale.y=.1+Math.sin(Math.PI*Math.sqrt(p))*1.38)
      break
    }
    case 'warning': {
      if(arc) {
        // 锥形预警：顶点在施法者脚下，锁定朝向后向前扩张的扇形；描边与两条侧边下垫深色底线。
        const color=c,half=arc/2,start=-half-Math.PI/2
        root.position.set(from.x,.06,from.z)
        root.rotation.y=dir(from,to)
        const base=ink(new T.CircleGeometry(r,36,start,arc),0x07131f,.46,false)
        const under=ink(new T.RingGeometry(Math.max(0,r-.17),r,36,1,start,arc),0x050d17,.86,false)
        const disk=ink(new T.CircleGeometry(r,36,start,arc),color,.28,false)
        const fill=ink(new T.CircleGeometry(r,36,start,arc),color,.2,true)
        const rim=ink(new T.RingGeometry(Math.max(0,r-.07),r,36,1,start,arc),color,.95,false)
        base.rotation.x=under.rotation.x=disk.rotation.x=fill.rotation.x=rim.rotation.x=-Math.PI/2
        base.position.y=-.014;under.position.y=-.01
        root.add(base,under,disk,fill,rim)
        for(const a of [-half,half]) {
          const back=ink(new T.BoxGeometry(.14,.018,r),0x050d17,.86,false)
          back.position.set(Math.sin(a)*r/2,-.008,Math.cos(a)*r/2)
          back.rotation.y=a
          const edge=ink(new T.BoxGeometry(.06,.02,r),color,.9,false)
          edge.position.set(Math.sin(a)*r/2,.012,Math.cos(a)*r/2)
          edge.rotation.y=a
          root.add(back,edge)
        }
        updates.push(p=>{
          fill.scale.setScalar(.1+.9*p)
          fill.material.opacity=.14+p*.26
          disk.material.opacity=.22+p*.16+Math.sin(23*p)*.04
          rim.material.opacity=.7+p*.28
        })
        break
      }
      // 深色底线托住描边，亮色描边加粗，合拢环保留：亮地面与 320 宽下都能读出边界。
      const base=ring(r,.21,0x140406,.8,tau,false),disk=ring(r,r,c,.24,tau,false),rim=ring(r,.09,c,.99,tau,false),fill=ring(r,.105,0xffb735,.95)
      base.position.y=-.012
      root.add(base,disk,rim,fill)
      updates.push(p=>{fill.scale.setScalar(p);disk.material.opacity=.18+p*.23+Math.sin(23*p)*.06})
      break
    }
    case 'shock': {
      root.add(ring(r,.082,c,.93),ring(r*.91,.036,c,.62))
      updates.push(p=>root.scale.setScalar(Math.sqrt(p)))
      break
    }
    case 'grow': {
      // 成长演出：法阵上三道光环依次升起并收拢。
      root.add(seal(r,c));glow(0,.5,0,2.4)
      for(let i=0;i<3;i++){
        const band=ring(r*(.92-.16*i),.055,c,.92)
        root.add(band)
        updates.push(p=>{band.position.y=.12+p*1.7+i*.3;band.scale.setScalar(1-p*.42)})
      }
      sparks(16,1.1)
      break
    }
    case 'ward': {
      // 举盾接下重击：盾面朝向攻击者，碎片沿盾面向两侧弹开，不盖住英雄。
      const full=tint==='guard',span=Math.PI*.62
      root.position.set(from.x,.06,from.z)
      root.rotation.y=dir(from,to)
      // 盾面压到躯干高度并收窄减淡：护住身体但不盖住头部、血条与伤害数字。
      const plate=ink(new T.CylinderGeometry(r,r,1.4,28,1,true,-span/2,span),c,.2)
      plate.position.y=.76
      const top=arcRing(r,.075,c,.95,span),bottom=arcRing(r,.075,c,.95,span),floor=arcRing(r*1.28,.1,c,.9,span*1.12)
      top.position.y=1.46;bottom.position.y=.06;floor.position.y=.02
      root.add(plate,top,bottom,floor)
      if(full){const dome=ring(r*1.34,.08,c,.9);root.add(dome);updates.push(p=>dome.scale.setScalar(.7+p*.9))}
      const chips=new T.Group()
      for(let i=0;i<(low?5:9);i++){
        const side=i%2?1:-1,a=side*span/2*(.35+.65*rnd()),gem=ink(new T.OctahedronGeometry(.05),i%3?c:0xffffff)
        gem.scale.y=2.2+rnd()*2;gem.userData={a,reach:.5+rnd()*.7,up:.5+rnd()*.9}
        chips.add(gem)
      }
      root.add(chips)
      updates.push(p=>{
        const pop=Math.sin(Math.PI*Math.min(1,p*1.7))
        root.scale.setScalar(1+.13*pop)
        plate.material.opacity=.2+.2*pop
        for(const gem of chips.children){
          const {a,reach,up}=gem.userData as {a:number;reach:number;up:number},d=r*(1+reach*p*1.5)
          gem.position.set(Math.sin(a)*d,.6+up*p*1.5,Math.cos(a)*d)
          gem.rotation.set(p*7,p*5,0)
        }
      })
      break
    }
    case 'rebound': {
      if(tint==='frost') {
        // 折返冰扇：英雄接住冰扇后，冰扇与放射冰棱沿锁定方向向外展开、折回首领胸前；不使用金色锤体。
        const dx=to.x-from.x,dz=to.z-from.z,yaw=dir(from,to),span=arc??Math.PI*.62,start=-Math.PI/2-span/2
        const fan=new T.Group()
        // 扇面铺在前进方向的水平面内，与冰扇预警同形；放射冰棱立起加强剪影。
        // 与反向落锤一致不做深度测试，避免飞回路径被首领或英雄身体挡住。
        const fill=ink(new T.CircleGeometry(1.1,28,start,span),0x22b4ff,.55,false)
        const glow=ink(new T.CircleGeometry(1.12,28,start,span),c,.34,true)
        const under=ink(new T.RingGeometry(.72,1.07,28,1,start,span),0x05203a,.72,false)
        const rim=ink(new T.RingGeometry(.76,1.04,28,1,start,span),0xf2feff,.98,true)
        const innerArc=ink(new T.RingGeometry(.34,.45,24,1,start,span),0x9bf2ff,.95,true)
        for(const m of [fill,glow,under,rim,innerArc]){m.rotation.x=-Math.PI/2;m.renderOrder=m===under?4:5;m.material.depthTest=false}
        fan.add(fill,glow,under,rim,innerArc)
        for(let i=0;i<5;i++){
          const a=start+span*(i/4)
          const shard=ink(new T.OctahedronGeometry(1),i%2?0xffffff:0x9bf2ff,.95,true)
          shard.scale.set(.085,.42+i%2*.1,.085)
          shard.position.set(Math.sin(a)*.84,.1,Math.cos(a)*.84)
          shard.rotation.y=a
          shard.renderOrder=5;shard.material.depthTest=false
          fan.add(shard)
        }
        const land=ring(.56,.11,0xffffff,.96),innerRing=ring(.34,.065,c,.88)
        root.position.set(0,0,0)
        root.add(fan,land,innerRing)
        land.position.set(to.x,.07,to.z);innerRing.position.set(to.x,.075,to.z)
        updates.push(p=>{
          const q=Math.min(1,p/.62),k=Math.max(0,(p-.62)/.38)
          fan.position.set(from.x+dx*q,1.15+2.05*Math.sin(Math.PI*q),from.z+dz*q)
          fan.rotation.y=yaw
          fan.scale.setScalar(.72+.85*Math.sin(Math.PI*.5*Math.min(1,q*1.25)))
          land.scale.setScalar(.45+k*2.1);innerRing.scale.setScalar(.45+k*2.8)
          land.material.opacity=innerRing.material.opacity=p<.62?0:1-k
        })
        break
      }
      // 反向落锤：金色锤体沿弧线从英雄盾牌飞回首领脚下，落点双环；轮廓与首领的橙红砸地不同。
      // 落点放在首领身前（朝英雄一侧），弧顶高过肩部；锤体与轨迹不做深度测试，不会被首领身体挡住。
      const back=new T.Vector3(from.x-to.x,0,from.z-to.z),span=Math.max(.001,back.length())
      const a=new T.Vector3(from.x-back.x/span*.55,1.25,from.z-back.z/span*.55),b=new T.Vector3(to.x+back.x/span*1.05,.5,to.z+back.z/span*1.05),mid=a.clone().lerp(b,.5)
      mid.y=3.2
      const path=new T.QuadraticBezierCurve3(a,mid,b)
      const hammer=new T.Group()
      // 非加色的金色锤头加深色锤柄：亮场景里仍读得出锤子轮廓，不会糊成白块。
      const grip=ink(new T.BoxGeometry(.13,.13,1.2),0x4a2c12,1,false),head=ink(new T.BoxGeometry(.76,.5,.5),0xffc233,1,false),band=ink(new T.BoxGeometry(.82,.18,.56),0xfff0b0,1,false)
      grip.position.z=-.72
      const shine=halo(c,1,.3)
      hammer.add(grip,head,band,shine)
      const trail=ink(new T.TubeGeometry(path,22,.075,5),c,.85)
      for(const part of [grip,head,band,shine,trail]){part.material.depthTest=false;part.renderOrder=4}
      const land=arcRing(.5,.1,0xfff0b0,.95,tau),inner=arcRing(.3,.06,c,.85,tau)
      root.position.set(0,0,0)
      root.add(trail,hammer,land,inner)
      updates.push(p=>{
        const q=Math.min(1,p/.6),k=Math.max(0,(p-.6)/.4)
        hammer.position.copy(path.getPoint(q))
        hammer.lookAt(path.getPoint(Math.min(1,q+.04)))
        hammer.rotateZ(q*10)
        hammer.scale.setScalar(1+.3*Math.sin(Math.PI*q))
        trail.material.opacity=.85*(1-q*.6)
        land.position.set(to.x,.07,to.z);inner.position.set(to.x,.075,to.z)
        land.scale.setScalar(.5+k*2);inner.scale.setScalar(.5+k*2.8)
        land.material.opacity=inner.material.opacity=p<.6?0:(1-k)
      })
      break
    }
    case 'kill':glow(0,.55,0,2.1);sparks(15);break
    case 'loot':case 'shot': {
      const amber=fx==='shot' && tint==='slash'
      const coin=ink(new T.OctahedronGeometry(amber?.185:.139),c,1,false)
      if(amber){
        root.rotation.y=dir(from,to)
        coin.scale.set(.76,.88,2.35)
        coin.material.depthTest=false
        coin.renderOrder=5
      }
      root.add(coin);glow(0,0,0,1.1)
      updates.push(p=>{
        coin.rotation.y=amber?0:p*8
        // 琥珀沿低处迅速折返，余下原时长留给触点收光，三倍速仍可辨认。
        const travel=amber?Math.min(1,p*1.82):p
        if(amber) coin.scale.z=2.35-1.55*Math.max(0,(p-.55)/.45)
        const y=amber ? .39+.14*Math.sin(Math.PI*travel) : .82+Math.sin(Math.PI*p)*(fx==='loot'?1.12:.26)
        root.position.set(from.x+(to.x-from.x)*travel,y,from.z+(to.z-from.z)*travel)
      })
      break
    }
    default: {const invalid:never=fx;throw new Error('未注册的特效 '+invalid)}
  }
  const fades:[T.Material,number][]=[]
  root.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Sprite)fades.push([o.material,o.material.opacity])})
  return {root,age:0,duration:cue.duration,update(p:number){
    const fade=fx==='warning'?1:1-Math.pow(p,fx==='slash'||fx==='bolt'?1.14:2.8)
    for(const [m,a] of fades)m.opacity=a*fade
    for(const update of updates)update(p)
  }}
}

export class Effects {
  private live:ReturnType<typeof createEffect>[]=[]
  constructor(private scene:T.Scene){}
  emit(cue:Cue,low=false,delay=0){
    const item=createEffect(cue,low)
    item.age=-delay
    item.root.visible=delay<=0
    this.scene.add(item.root);item.update(0);this.live.push(item)
  }
  advance(dt:number) {
    for(let i=this.live.length-1;i>=0;i--){
      const item=this.live[i]
      item.age+=dt
      if(item.age>=item.duration){
        disposeTree(item.root)
        this.live.splice(i,1)
      } else if(item.age>=-1e-9){
        item.root.visible=true
        item.update(Math.max(0,item.age)/item.duration)
      }
    }
  }
  clear(){this.advance(Infinity)}
}
