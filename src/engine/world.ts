import * as T from 'three'
import { Stage } from './stage'
import { createActor, type ActorOptions } from './actors'
import { Effects, seal } from './effects'
import { layouts, costumes, outfits, type HeroOutfit } from '../content/landscapes'
import { rooms } from '../content/dungeon'
import { groundShade, disposeTree } from './scene/atmosphere'
import { IMPACT } from '../contracts/visual'
import { blastRadius, bossOf, phaseSlot } from '../game/combat'
import type { Run, GameEvent, Actor } from '../game/types'

function buildUnit(actor:Actor,parent:HTMLElement,id:string,outfit?:HeroOutfit){
  const base:ActorOptions={scale:{hero:1.2,skeleton:1.11,boss:1.18,slime:1.08}[actor.model],...costumes[id]}
  const options:ActorOptions=outfit?.colors?{...base,colors:{...base.colors,...outfit.colors}}:base
  const unit=createActor(actor.model,options)
  const size=actor.model==='boss'?3.95:actor.model==='slime'?2:1.86
  const foot=new T.Group()
  foot.add(groundShade(0,0,size,size*.91,.9))
  const circle=actor.id===0?seal(1,0xffdf80):undefined
  if(circle){circle.position.y=.035;foot.add(circle)}
  const bar=document.createElement('div')
  bar.className='vital '+actor.model
  bar.dataset.actor=String(actor.id)
  bar.innerHTML='<i></i>'
  parent.append(bar)
  return {unit,bar,foot,circle}
}

export class World {
  readonly stage:Stage
  readonly fx:Effects
  private views:ReturnType<typeof buildUnit>[]=[]
  private labels:{el:HTMLElement;age:number;top:number;x:number;w:number;h:number}[]=[]
  private barBoxes:{left:number;top:number;right:number;bottom:number}[]=[]
  private layer=document.createElement('div')
  private current?:Actor[]
  private outfit=''
  private time=0
  low=false
  constructor(parent:HTMLElement){
    this.stage=new Stage(parent)
    this.fx=new Effects(this.stage.scene)
    this.layer.className='labels'
    parent.append(this.layer)
  }
  private reset(run:Run){
    this.fx.clear()
    this.labels=[];this.layer.replaceChildren()
    for(const {unit,foot} of this.views) { unit.dispose();disposeTree(foot) }
    this.current=run.actors
    this.outfit=run.outfit
    const room=rooms[run.room]
    this.stage.setRoom(layouts[room.id],run.seed+run.room)
    this.views=run.actors.map(a=>{
      const view=buildUnit(a,this.layer,a.id?room.spawns[a.id-1].monster:run.classId,a.id===0?outfits[run.outfit]:undefined)
      this.stage.scene.add(view.unit.root,view.foot)
      if((a.action==='slam'||a.action==='cone') && a.progress<IMPACT){
        const boss=bossOf(run,a),slot=phaseSlot(run),cone=a.action==='cone'&&boss?.cone
        this.fx.emit({type:'fx',fx:'warning',from:a,to:a.aim,duration:a.duration*IMPACT,
          radius:cone?cone.range[slot]:blastRadius(run,a),...(cone?{arc:cone.arc[slot],tint:'frost' as const}:{})})
        this.fx.advance(a.duration*a.progress)
      }
      return view
    })
    if(run.roomTime===0&&run.phase==='battle') {
      const h=run.actors[0]
      this.fx.emit({type:'fx',fx:'spawn',from:h,to:h,radius:1.48,duration:.79})
    }
  }
  update(run:Run,dt:number,events:GameEvent[]){
    if(run.actors!==this.current)this.reset(run)
    this.time+=dt
    this.fx.advance(dt)
    for(let i=this.labels.length-1;i>=0;i--){
      const label=this.labels[i]
      label.age+=dt
      if(label.age>.91){label.el.remove();this.labels.splice(i,1)}
    }
    for(const e of events){
      if(e.type==='fx')this.fx.emit(e,this.low)
      else {
        const pos=this.stage.project(e.at.x,this.views[e.actor].unit.height+.24,e.at.z)
        const el=document.createElement('b')
        el.className='float '+e.kind
        el.textContent=e.text
        this.layer.append(el)
        const bw=el.offsetWidth||48,bh=el.offsetHeight||20
        const spots:number[][]=[]
        for(const dy of [-9,-27,-45,-63,-81])for(const dx of [0,-24,24,-48,48])spots.push([dx,dy])
        let slot=spots[0]
        for(const [dx,dy] of spots){
          const x=pos.x+dx,y=pos.y+dy
          const rect={left:x-bw/2,top:y,right:x+bw/2,bottom:y+bh}
          const hit=this.barBoxes.some(b=>rect.left<b.right&&b.left<rect.right&&rect.top<b.bottom&&b.top<rect.bottom)
          if(!hit&&!this.labels.some(l=>l.age<.4&&Math.abs(l.x-x)<(l.w+bw)/2+2&&Math.abs(l.top-y)<(l.h+bh)/2+2)){slot=[dx,dy];break}
        }
        el.style.left=(pos.x+slot[0])+'px'
        this.labels.push({el,age:0,top:pos.y+slot[1],x:pos.x+slot[0],w:bw,h:bh})
      }
    }
  }
  draw(run:Run){
    if(run.actors!==this.current||run.outfit!==this.outfit)this.reset(run)
    // 入场后缓慢推近，容纳侧翼。只依赖模拟坐标和时钟，读档或跳帧也能复现构图。
    const camera=this.stage.camera,hero=run.actors[0]
    const focus=(1-Math.cos(Math.PI*Math.min(run.roomTime/1.55,1)))*.5
    camera.zoom=1+.22*focus
    camera.position.set(9+hero.x*.48*focus,12.8,15.75+hero.z*.48*focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    // 先放置血条：按真实宽度寻找最近的不相交槽位，避免密集时相互叠压。
    const anchors:{x:number;y:number;w:number;h:number}[]=[]
    for(const a of run.actors){
      const {unit,bar,foot,circle}=this.views[a.id],dead=a.hp===0
      unit.root.visible=foot.visible=!dead||a.progress<1
      unit.root.position.set(a.x,0,a.z)
      unit.root.rotation.y=a.facing
      const pose=layouts[rooms[run.room].id].intro?.[a.id]
      if(pose&&run.roomTime<.27){
        const [x,z,yaw]=pose
        const intro=1-run.roomTime/.27
        unit.root.position.set(a.x+(x-a.x)*intro,0,a.z+(z-a.z)*intro)
        unit.root.rotation.y+=(yaw-a.facing)*intro
      }
      unit.pose(a.motion,a.progress,this.time+a.id*.73)
      foot.position.copy(unit.root.position)
      if(circle){
        circle.visible=run.phase==='ready'||a.shield>0
        circle.rotation.y=this.time*.47
      }
      bar.hidden=dead||a.model==='boss'
      if(!bar.hidden){
        const p=this.stage.project(unit.root.position.x,unit.height+.31,unit.root.position.z)
        const w=bar.offsetWidth||(a.id===0?43:33),h=bar.offsetHeight||6
        let spot=p
        for(const dy of [0,-10,10,-20,20,-30,30,-40,40,-50,50,-60,60]){
          if(!anchors.some(q=>Math.abs(q.x-spot.x)<(q.w+w)/2+2&&Math.abs(q.y-(p.y+dy))<(q.h+h)/2+2)){
            spot={x:p.x,y:p.y+dy};break
          }
        }
        anchors.push({x:spot.x,y:spot.y,w,h})
        bar.style.transform='translate('+Math.round(spot.x)+'px,'+Math.round(spot.y)+'px) translate(-50%,-50%)'
        bar.style.setProperty('--hp',a.hp/a.maxHp*100+'%')
        bar.classList.toggle('frozen',a.chill>0)
      }
    }
    this.barBoxes=anchors.map(q=>({left:q.x-q.w/2-1,top:q.y-q.h/2-1,right:q.x+q.w/2+1,bottom:q.y+q.h/2+1}))
    for(const {el,age,top} of this.labels){
      el.style.top=top-Math.sqrt(age)*33+'px'
      el.style.opacity=String(Math.min(1,(.91-age)*3))
      el.style.transform='translateX(-50%) scale('+(1+.27*Math.sin(Math.min(1,age*4)*Math.PI))+')'
    }
    this.stage.draw(this.time)
  }
}
