import { models, motions, effects, type ModelId, type FxId, type Motion } from '../contracts/visual'
import { Stage } from '../engine/stage'
import { Effects } from '../engine/effects'
import { createActor, type ActorOptions } from '../engine/actors'
import { groundShade } from '../engine/scene/atmosphere'
import { layouts, layoutNames, costumes } from '../content/landscapes'
import { rooms } from '../game'
import { fit } from './hud'

const presets:Record<string,ActorOptions>={
  默认:{},
  星辉祭司:{weapon:'staff',armor:'mail',shield:false,accessory:'gem',colors:{cloth:0x4244af,glow:0x7cf9ff}},
  北境卫士:{weapon:'sword',helmet:'horned',shield:true,armor:'plate',colors:{cloth:0x185572}},
  无装备:{helmet:'none',hair:'crop',shield:false,cape:false,weapon:'none',accessory:'none'},
  冰晶守卫:{...costumes.frostguard}
}
function select(name:string,values:readonly string[],labels:readonly string[]=values){
  return `<select aria-label="${name}" title="${name}">${values.map((v,i)=>`<option value="${v}">${labels[i]}</option>`).join('')}</select>`
}
/** 在相同的相机、灯光、材质与特效渲染路径下检查资源，不访问玩家存档。 */
export function studio(root:HTMLElement){
  const stage=new Stage(root),fx=new Effects(stage.scene)
  const panel=document.createElement('div')
  panel.className='studio'
  panel.innerHTML=`<header><b>素材工坊</b>${select('模型',models)}${select('装束',Object.keys(presets))}${select('进化',['none','judgment','frostnova'],['无','天罚雷暴','霜华新星'])}${select('场景',Object.keys(layouts),Object.keys(layouts).map(id=>layoutNames[id]??id))}<button id="exit">退出</button></header>
    <footer><div>动作 ${select('动作',motions)}　特效 ${select('特效',effects)}
    <button id="emit">播放</button> <button id="hold">定格</button></div>
    <div>转向 <input type="range" min="-180" max="180" value="-4" aria-label="转向">　
    进度 <input type="range" min="0" max="1000" value="450" aria-label="进度"> <span></span></div></footer>`
  root.append(panel)
  const [model,preset,evolution,room,motion,effect]=panel.querySelectorAll('select')
  const [yaw,frame]=panel.querySelectorAll('input')
  const hold=panel.querySelector<HTMLButtonElement>('#hold')!
  let rig:ReturnType<typeof createActor>,paused=false,elapsed=0
  const build=()=>{
    rig?.dispose()
    fx.clear()
    rig=createActor(model.value as ModelId,presets[preset.value])
    // 进化挂件只在英雄模型上预览，切换模型时保留选择但禁用。
    evolution.disabled=model.value!=='hero'
    rig.syncEvolution(model.value==='hero'&&evolution.value!=='none'?[evolution.value]:[])
    stage.scene.add(rig.root)
    stage.camera.zoom=Math.min(3.54,8.5/rig.height)
    stage.camera.lookAt(0,rig.height*.5,0)
    stage.camera.updateProjectionMatrix()
  }
  const move=()=>stage.setRoom(layouts[room.value],2)
  const resize=()=>stage.resize(fit(root),false)
  const freeze=(value:boolean)=>{paused=value;hold.textContent=paused?'继续':'定格'}
  frame.oninput=()=>{freeze(true);elapsed=Number(frame.value)*.0016}
  hold.onclick=()=>freeze(!paused)
  model.onchange=preset.onchange=build
  evolution.onchange=()=>rig.syncEvolution(model.value==='hero'&&evolution.value!=='none'?[evolution.value]:[])
  room.onchange=move
  panel.querySelector<HTMLButtonElement>('#emit')!.onclick=()=>{
    const id=effect.value as FxId,aim=['shot','loot','bolt','slash','rebound','ward'].includes(id)
    if(id==='warning'&&preset.value==='冰晶守卫'){
      fx.emit({type:'fx',fx:id,from:{x:0,z:0},to:{x:.95,z:1.45},radius:2.2,duration:.84,arc:Math.PI*.52,tint:'frost'})
      return
    }
    fx.emit({type:'fx',fx:id,from:{x:0,z:0},to:aim?{x:1.64,z:.19}:{x:0,z:0},radius:1.34,duration:.84})
  }
  panel.querySelector<HTMLButtonElement>('#exit')!.onclick=()=>location.search=''
  window.addEventListener('resize',resize)
  stage.scene.add(groundShade(0,0,2.2,1.8))
  resize();move();build()
  let prev=performance.now()
  function loop(now:number){
    requestAnimationFrame(loop)
    const dt=Math.min((now-prev)/1000,.1)
    if(dt<1/42||document.hidden)return
    prev=now
    if(!paused){elapsed=(elapsed+dt)%1.6;frame.value=String(Math.round(elapsed/.0016))}
    const p=Number(frame.value)/1000
    rig.root.rotation.y=Number(yaw.value)*Math.PI/180
    rig.pose(motion.value as Motion,p,elapsed)
    panel.querySelector('span')!.textContent=Math.round(p*100)+'%'
    fx.advance(dt)
    stage.draw(elapsed)
  }
  requestAnimationFrame(loop)
}
