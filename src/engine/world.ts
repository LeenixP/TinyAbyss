import * as T from 'three'
import { Stage } from './stage'
import { createActor, type ActorOptions } from './actors'
import { Effects, seal } from './effects'
import { layouts, costumes } from '../content/landscapes'
import { rooms } from '../content/dungeon'
import { groundShade, disposeTree } from './scene/atmosphere'
import { IMPACT } from '../contracts/visual'
import { blastRadius } from '../game/combat'
import type { Run, GameEvent, Actor } from '../game/types'

function buildUnit(actor:Actor,parent:HTMLElement,id:string){
  const options:ActorOptions={scale:{hero:1.2,skeleton:1.11,boss:1.18,slime:1.08}[actor.model],...costumes[id]}
  const unit=createActor(actor.model,options)
  const size=actor.model==='boss'?3.95:actor.model==='slime'?2:1.86
  const foot=new T.Group()
  foot.add(groundShade(0,0,size,size*.91,.9))
  const circle=actor.id===0?seal(1,0xffdf80):undefined
  if(circle){circle.position.y=.035;foot.add(circle)}
  const bar=document.createElement('div')
  bar.className='vital '+actor.model
  bar.innerHTML='<i></i>'
  parent.append(bar)
  return {unit,bar,foot,circle}
}

export class World {
  readonly stage:Stage
  readonly fx:Effects
  private views:ReturnType<typeof buildUnit>[]=[]
  private labels:{el:HTMLElement;age:number;top:number}[]=[]
  private layer=document.createElement('div')
  private current?:Actor[]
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
    const room=rooms[run.room]
    this.stage.setRoom(layouts[room.id],run.seed+run.room)
    this.views=run.actors.map(a=>{
      const view=buildUnit(a,this.layer,a.id?room.spawns[a.id-1].monster:run.classId)
      this.stage.scene.add(view.unit.root,view.foot)
      if(a.action==='slam' && a.progress<IMPACT){
        this.fx.emit({type:'fx',fx:'warning',from:a,to:a.aim,duration:a.duration*IMPACT,radius:blastRadius(run)})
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
        const offset=this.labels.filter(l=>Math.abs(l.top-pos.y)<18&&l.age<.28).length
        el.style.left=pos.x+(offset%3-1)*13+'px'
        this.layer.append(el)
        this.labels.push({el,age:0,top:pos.y-9-(offset%3)*13})
      }
    }
  }
  draw(run:Run){
    if(run.actors!==this.current)this.reset(run)
    // 入场后缓慢推近，容纳侧翼。只依赖模拟坐标和时钟，读档或跳帧也能复现构图。
    const camera=this.stage.camera,hero=run.actors[0]
    const focus=(1-Math.cos(Math.PI*Math.min(run.roomTime/1.55,1)))*.5
    camera.zoom=1+.22*focus
    camera.position.set(9+hero.x*.48*focus,12.8,15.75+hero.z*.48*focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const anchors:{x:number;y:number}[]=[]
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
        while(anchors.some(q=>Math.abs(q.x-p.x)<40&&Math.abs(q.y-p.y)<9))p.y-=9
        anchors.push(p)
        bar.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px) translate(-50%,-50%)'
        bar.style.setProperty('--hp',a.hp/a.maxHp*100+'%')
        bar.classList.toggle('frozen',a.chill>0)
      }
    }
    for(const {el,age,top} of this.labels){
      el.style.top=top-Math.sqrt(age)*33+'px'
      el.style.opacity=String(Math.min(1,(.91-age)*3))
      el.style.transform='translateX(-50%) scale('+(1+.27*Math.sin(Math.min(1,age*4)*Math.PI))+')'
    }
    this.stage.draw(this.time)
  }
}
