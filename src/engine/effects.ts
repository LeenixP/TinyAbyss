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
  shock:0xff9e47,sigil:0x92efff,spawn:0xffde80,grow:0xffe08a,kill:0xffc369,loot:0xffd049,shot:0xadebff,warning:0xff3612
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
function createEffect(cue:Cue,low:boolean) {
  const {fx,from,to,radius:r,arc,tint}=cue,c=palette[fx],root=new T.Group()
  const rnd=randomStream(Math.round(3817*to.z+7453*to.x+r*621))
  const updates:Update[]=[]
  const glow=(x:number,y:number,z:number,w:number,alpha=.8)=>{
    const node=halo(c,w,alpha);node.position.set(x,y,z);root.add(node);return node
  }
  const sparks=(count:number,speed=1.3)=>{
    const group=new T.Group()
    for(let i=0;i<(low?count/2:count);i++){
      const a=rnd()*tau,h=.3+rnd()*1.4
      const gem=ink(new T.OctahedronGeometry(.045),rnd()<.4?0xffe9b0:c)
      gem.position.set(Math.sin(a)*rnd(),h,Math.cos(a)*rnd()).multiplyScalar(speed)
      gem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),gem.position.clone().normalize())
      gem.scale.y=1.3+rnd()*3
      group.add(gem)
    }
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
      const path=new T.CurvePath<T.Vector3>()
      for(let i=1;i<points.length;i++)path.add(new T.LineCurve3(points[i-1],points[i]))
      for(const [w,color,alpha] of [[.15,0x276aff,.36],[.066,c,.95],[.026,0xffffff,1]])root.add(ink(new T.TubeGeometry(path,n*3,w,4),color,alpha))
      if(!low)for(const v of points)glow(v.x,v.y,v.z,.93,.48)
      sparks(7);glow(0,.85,0,2.36);glow(0,.3,0,1.5)
      // 落点加一圈扩散电环，让 1× 窗口里也能看清雷击位置。
      const strike=ring(.66,.075,c,.9);root.add(strike)
      updates.push(p=>strike.scale.setScalar(.35+p*1.1))
      updates.push(p=>root.scale.y=1+.068*Math.sin(23*p))
      break
    }
    case 'guard': {
      const shell=ink(new T.IcosahedronGeometry(r,1),c,.18)
      shell.position.y=.87
      const mesh=ink(new T.IcosahedronGeometry(r*1.01,1),c,.19);mesh.material.wireframe=true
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
      const ice=fx==='frost'
      for(let i=0;i<(low?8:16);i++){
        const a=i*2.39,d=(.29+rnd()*.72)*r
        const shard=ink(new T.OctahedronGeometry(1),i%3?c:ice?0xe1faff:0xffcf41,.77)
        const w=(ice?.12:.21)+rnd()*.12
        shard.scale.set(w,w*4.7,w)
        shard.position.set(d*Math.cos(a),w,d*Math.sin(a))
        shard.rotation.set(.39*Math.sin(a),0,-.39*Math.cos(a))
        root.add(shard)
      }
      glow(0,.42,0,r*3.1);sparks(13)
      updates.push(p=>root.scale.y=.1+Math.sin(Math.PI*Math.sqrt(p))*1.38)
      break
    }
    case 'warning': {
      if(arc) {
        // 锥形预警：顶点在施法者脚下，锁定朝向后向前扩张的扇形。
        const color=tint?palette[tint]:c,half=arc/2,start=-half-Math.PI/2
        root.position.set(from.x,.06,from.z)
        root.rotation.y=dir(from,to)
        const disk=ink(new T.CircleGeometry(r,36,start,arc),color,.28,false)
        const fill=ink(new T.CircleGeometry(r,36,start,arc),color,.2,true)
        const rim=ink(new T.RingGeometry(Math.max(0,r-.06),r,36,1,start,arc),color,.95,false)
        disk.rotation.x=fill.rotation.x=rim.rotation.x=-Math.PI/2
        root.add(disk,fill,rim)
        for(const a of [-half,half]) {
          const edge=ink(new T.BoxGeometry(.06,.02,r),color,.9,false)
          edge.position.set(Math.sin(a)*r/2,.012,Math.cos(a)*r/2)
          edge.rotation.y=a
          root.add(edge)
        }
        updates.push(p=>{
          fill.scale.setScalar(.1+.9*p)
          fill.material.opacity=.14+p*.26
          disk.material.opacity=.22+p*.16+Math.sin(23*p)*.04
          rim.material.opacity=.7+p*.28
        })
        break
      }
      const disk=ring(r,r,c,.24,tau,false),rim=ring(r,.057,c,.99,tau,false),fill=ring(r,.084,0xffb735,.95)
      root.add(disk,rim,fill)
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
    case 'kill':glow(0,.55,0,2.1);sparks(15);break
    case 'loot':case 'shot': {
      const coin=ink(new T.OctahedronGeometry(.139),c,1,false)
      root.add(coin);glow(0,0,0,1.1)
      updates.push(p=>{
        coin.rotation.y=p*8
        root.position.set(from.x+(to.x-from.x)*p,.82+Math.sin(Math.PI*p)*(fx==='loot'?1.12:.26),from.z+(to.z-from.z)*p)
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
  emit(cue:Cue,low=false){
    const item=createEffect(cue,low)
    this.scene.add(item.root);item.update(0);this.live.push(item)
  }
  advance(dt:number) {
    for(let i=this.live.length-1;i>=0;i--){
      const item=this.live[i]
      item.age+=dt
      if(item.age>=item.duration){
        disposeTree(item.root)
        this.live.splice(i,1)
      } else item.update(item.age/item.duration)
    }
  }
  clear(){this.advance(Infinity)}
}
