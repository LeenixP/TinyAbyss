import * as T from 'three'
import {bindRelief} from './scenery-relief'
import { disposeTree, halo } from '../engine/scene/atmosphere'
import { Masonry } from '../engine/scene/masonry'
import type { World } from './adventure'
import { ground, type Land } from './map'
import { ancientCourt, beam, bridge, camp, coppice, cottage, resource, ruins } from './scenery-kit'
import { bindWoods, details, meadow, nightLights, partition, stream, swayWeights, undergrowth, woods } from './scenery-land'
import { workshops } from './scenery-workshops'
import { villageScenery } from './scenery-village'
import { divineFx } from './divine-fx'
import { causeways } from './causeways'
import { tribeScenery } from './scenery-tribe'
import { qimuScenery } from './scenery-qimu'
import { cityScenery } from './scenery-city'
import { CITY_CENTER } from './map'
import { cityFacilityPoint } from './city'
import { facilityPoint } from './tribe'

// 飞鸟：七只小鸟在世界上空盘旋，白天出现，夜里归巢。每只鸟两片翅膀，共用一个实例批次。
function birds(root:T.Group){
  const wing=new T.BufferGeometry()
  wing.setAttribute('position',new T.Float32BufferAttribute([0,0,.1,.62,0,.03,.44,0,-.15],3))
  const mesh=new T.InstancedMesh(wing,new T.MeshBasicMaterial({color:0x2b3440,side:T.DoubleSide}),14)
  mesh.frustumCulled=false
  root.add(mesh)
  const o=new T.Object3D()
  return (time:number,day:number)=>{
    mesh.visible=day>.5
    if(!mesh.visible)return
    const cx=-6+12*Math.sin(time*.021),cz=2+7*Math.cos(time*.017)
    for(let i=0;i<7;i++){
      const a=time*.11+i*.9,r=15+6*Math.sin(i*1.7)
      const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*.7,y=10.5+Math.sin(i*2.3)*1.2
      const heading=Math.atan2(-Math.sin(a)*r,Math.cos(a)*r*.7)+Math.PI/2
      const flap=Math.sin(time*9+i*1.9)*.62
      for(const s of [-1,1]){
        o.position.set(x,y,z)
        o.rotation.set(0,heading,s*flap,'YXZ')
        o.scale.set(s,1,1)
        o.updateMatrix()
        mesh.setMatrixAt(i*2+(s>0?1:0),o.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}

// 旗帜：城门、城守厅与瞭望塔顶的三角旗，顶点按时间起伏，随风轻摆。
function flags(root:T.Group,spots:{x:number,y:number,z:number,col:number,len:number}[]){
  const seg=4,verts=spots.length*seg*6
  const pos=new Float32Array(verts*3),rgb=new Float32Array(verts*3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  const c=new T.Color()
  spots.forEach((s,i)=>{c.setHex(s.col);for(let k=0;k<seg*6;k++){rgb[(i*seg*6+k)*3]=c.r;rgb[(i*seg*6+k)*3+1]=c.g;rgb[(i*seg*6+k)*3+2]=c.b}})
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.frustumCulled=false
  root.add(mesh)
  return (time:number)=>{
    let n=0
    for(const [i,s] of spots.entries()){
      const pt=(u:number,top:boolean):[number,number,number]=>{
        const sway=Math.sin(time*4.6-u*4.2+i*1.3)*.11*u,drop=u*(top?.12:.62)
        return [s.x+u*s.len,s.y-drop+sway*.3,s.z+sway]
      }
      for(let j=0;j<seg;j++){
        const a=j/seg,b=(j+1)/seg
        for(const q of [pt(a,true),pt(a,false),pt(b,true),pt(b,true),pt(a,false),pt(b,false)]){pos[n++]=q[0];pos[n++]=q[1];pos[n++]=q[2]}
      }
    }
    geo.attributes.position.needsUpdate=true
  }
}

const clamp=(n:number)=>Math.max(0,Math.min(1,n))
function homestead(land:Land, m:Masonry, glow:Masonry, root:T.Group){
  const {x,z}=land.sites[0]
  const h=(u:number,v:number)=>ground(land,u,v)
  // 围栏沿山坡逐根落地，避开出发道路。
  for(const s of [-1,1]){
    const u=x+s*2.74
    for(let i=0;i<5;i++){
      const v=z-3.78+i*.81
      m.block(u,h(u,v)+.21,v,.15,.73,.15,0x905c3b,.022)
      if(i>0)for(const a of [.14,.39])beam(m,[u,h(u,v)+a,v],[u,h(u,v-.81)+a,v-.81],.15,0xc68a50)
    }
    const b=x+2.06*s, t=z-.88
    if(s<0)continue
    m.cylinder(b,h(b,t)+.23,t,.29,.31,.53,8,0x8a522d)
    for(const offset of [.09,.43])m.cylinder(b,h(b,t)+offset,t,.327,.327,.075,8,0x515256)
    m.cylinder(b,h(b,t)+.5,t,.27,.27,.02,8,0xdf9b59)
  }
  const u=x-1.45,v=z+.59,y=h(u,v)
  for(let i=0;i<9;i++){
    const a=i*Math.PI*2/9
    m.rock(u+.43*Math.cos(a),y+.06,v+.43*Math.sin(a),.41,.27,.36,m.vary(0x88776a),[a,0,.15])
    if(i%3===0)beam(m,[u+.37*Math.cos(a),y+.04,v+.37*Math.sin(a)],[u,y+.37,v],.16,0x704239,6)
  }
  glow.cylinder(u,y+.085,v,.29,.29,.08,8,0xff7325)
  const fire=new Masonry(land.seed)
  for(const i of [-1,0,1])fire.rock(i*.13,.27,0,.33,i?.49:.94,.43,i?0xff9525:0xffdf43,[.1,i*.48,-i*.28],true)
  const flame=fire.mesh(true),light=halo(0xff9629,2.3,.53)
  flame.position.set(u,y+.12,v)
  light.position.set(u,y+.39,v)
  const windows=halo(0xffb745,3,.35)
  windows.position.set(x-.89,h(x,z-2.15)+.91,z-.85)
  root.add(flame,light,windows)
  const smoke=Array.from({length:5},()=>{
    const particle=new T.Mesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({color:0xfff7ce,transparent:true,depthWrite:false}))
    root.add(particle)
    return particle
  })
  return (w:World, low:boolean, day:number)=>{
    const t=w.time
    flame.scale.y=1+.22*Math.sin(t*17)+.09*Math.sin(t*27)
    light.material.opacity=.42+.4*(1-day)+.15*Math.sin(t*12)
    windows.material.opacity=.1+.42*(1-day)
    const top=h(x,z-2.15)+(w.level===1?3.14:3.58)
    for(let i=0;i<smoke.length;i++){
      const s=smoke[i]
      s.visible=!low
      if(low)continue
      const u=(t*.29+i*.2)%1
      s.position.set(x-.94+u*u*1.13,top+u*2.25,z-2.57+.28*Math.sin(t*1.7+u*4)*u)
      s.scale.setScalar(.13+.25*u)
      s.material.opacity=.46*(1-u)
      s.rotation.y=t+u
    }
  }
}

/** 场景只消费地形和模拟快照。资源开闭与房屋变体各自预烘焙，跨档重建统一释放。 */
export function createScenery(scene:T.Scene, land:Land, mood:{storm:{value:number},flash:{value:number}}, shake:(amount:number)=>void, calm:()=>boolean){
  const root=new T.Group()
  const decor=new Masonry(land.seed+51), lights=new Masonry(land.seed+6)
  const water=stream(land),flies=nightLights(land)
  const original={...land,earth:[],strokes:[]}
  const lawn=meadow(original,decor)
  partition(root,lawn)
  root.add(water.mesh,flies.mesh)
  for(const b of [...land.bridges,...land.farBridges])bridge(decor,lights,b.x,b.z)
  const fire=homestead(land,decor,lights,root)
  const grow=workshops(root,land)
  const village=villageScenery(root,land)
  const tribe=tribeScenery(root,land)
  const city=cityScenery(root,land)
  const qimu=qimuScenery(root,land)
  const flock=birds(root)
  const c0=CITY_CENTER,watch=facilityPoint(land,'watch'),keepAt=cityFacilityPoint('keep')
  const banners=flags(root,[
    {x:c0.x-5.2,y:ground(land,c0.x-5.2,c0.z)+4.72,z:c0.z+1.3,col:0xa44836,len:.95},
    {x:c0.x-5.2,y:ground(land,c0.x-5.2,c0.z)+4.72,z:c0.z-1.3,col:0xa44836,len:.95},
    {x:keepAt.x+.9,y:ground(land,keepAt.x,keepAt.z)+3.22,z:keepAt.z+.86,col:0x3f6d96,len:.9},
    {x:keepAt.x-.9,y:ground(land,keepAt.x,keepAt.z)+3.22,z:keepAt.z+.86,col:0x3f6d96,len:.9},
    {x:watch.x,y:ground(land,watch.x,watch.z)+6.52,z:watch.z-.1,col:0xd84832,len:1.1}
  ])
  const wonders=divineFx(root,land,mood,shake,calm),terrain=causeways(root,land)
  const ruin=land.sites[2]
  ruins(decor,lights,ruin.x,ground(land,ruin.x,ruin.z-2.15),ruin.z-2.15)
  partition(root,decor.mesh())
  root.add(lights.mesh(true))
  const forest=new Masonry(land.seed+105),grass=new Masonry(land.seed+3723)
  const spans=woods(original,forest)
  details(original,grass)
  undergrowth(original,grass)
  const canopy=forest.mesh(),blades=grass.mesh()
  const syncTrees=bindWoods(land,canopy,spans,flies.mesh)
  blades.castShadow=false
  partition(root,canopy)
  partition(root,blades)
  const sculpt=bindRelief(root,land,lawn,blades)
  const wind={value:0}
  blades.material.onBeforeCompile = shader=>{
    shader.uniforms.wind=wind
    shader.vertexShader='uniform float wind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=.035*sin(position.y*6.+position.x+position.z*2.+wind*2.);
    `)
  }
  // 树冠随风轻摆：权重存放在顶点属性里，低占用模式不摆动。
  ;(canopy.material as T.MeshLambertMaterial).onBeforeCompile = shader=>{
    shader.uniforms.wind=wind
    shader.vertexShader='uniform float wind;\nattribute float sway;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=sway*.07*sin(wind*1.3+position.x*.7+position.z*.5);
      transformed.z+=sway*.05*cos(wind*1.1+position.x*.4-position.z*.6);
    `)
  }
  const birches=new Map<number,T.Mesh>()
  const variants=land.sites.map(site=>{
    const {x,z,kind,id}=site
    return Array.from({length:kind==='home'?3:2},(_,i)=>{
      const group=new T.Group()
      const m=new Masonry(land.seed+id),g=new Masonry(land.seed-id)
      const y=ground(land,x,z-2.15)
      if(kind==='home')cottage(m,g,x,y,z-2.15,i+1)
      else if(kind==='camp')camp(m,x,y,z-2.15,i===0)
      else {
        // 与采集动作的伸手方向对应，维持交互格本身可站立。
        const u=kind==='ruin'?x:x+.69,v=kind==='ruin'?z-.8:z-.66
        const h=ground(land,u,v)
        resource(m,g,kind,u,h,v,i===0)
        if(kind==='ruin'&&id!==2)ancientCourt(m,g,x,ground(land,x,z-2.15),z-2.15)
        if(kind==='wood'&&i===0){
          const birch=coppice(land.seed+id)
          birch.position.set(u,h+.301,v)
          group.add(birch)
          birches.set(id,birch)
        }
      }
      const lit=g.mesh(true)
      group.add(m.mesh())
      if(lit.geometry.attributes.position.count)group.add(lit)
      group.visible=i===0
      root.add(group)
      return group
    })
  })
  scene.add(root)
  return {
    update(w:World,low:boolean){
      const day=Math.min(1,Math.max(0,Math.sin(w.time*Math.PI*2/150+.27)*1.38+.57))
      water.time.value=w.time
      const shower=w.divine.shower
      if(shower)water.rain.value.set(shower.x,shower.z,4.5)
      else water.rain.value.set(0,0,0)
      water.day.value=.36+day*.64
      flies.mesh.visible=!low&&day<1
      flies.time.value=w.time
      flies.brightness.value=1-day
      flies.noon.value=clamp(day*2-1)
      wind.value=low?0:w.time
      syncTrees()
      sculpt(w.time,day)
      fire(w,low,day)
      grow(w)
      village.update(w,low,day)
      tribe(w,low,day)
      city(w,low,day)
      qimu(w,low,day)
      flock(w.time,day)
      banners(w.time)
      terrain(w,low)
      wonders(w,low)
      const n=w.village.npc
      for(const [id,tree] of birches){
        const hero=w.site===id&&w.hero.action==='gather'
        const farmer=n.site===id&&n.action==='chop'
        const age=w.time-(hero?w.hero:n).since
        const shake=Math.max(0,1-Math.abs((age%.85)-.49)*5)
        const fall=Math.max(0,age-(hero?1.365:2.165))
        const sway=hero||farmer?.082*shake+fall*fall*6:0
        tree.rotation.set(-sway*.658,0,-sway)
      }
      for(let i=0;i<variants.length;i++){
        const collapsed=land.sites[i].kind==='camp'&&land.sites[i].id===w.tribe.site&&w.tribe.collapsed
        const visible=i===0 ? w.level-1 : Number(w.sites[i].readyAt>w.time)
        for(let j=0;j<variants[i].length;j++)variants[i][j].visible=!collapsed&&visible===j
      }
    },
    dispose(){village.dispose();disposeTree(root)}
  }
}
