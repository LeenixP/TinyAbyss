import { World } from '../src/engine/world'
import { DuelView } from '../src/engine/duel-view'
import { Duel, type Formation, type Strategy } from '../src/game/duel'
import { DT, roomOf, skillsFor } from '../src/game/run'
import type { RuleId } from '../src/game/types'

const get=<E extends HTMLElement=HTMLElement>(selector:string,parent:ParentNode=document)=>parent.querySelector<E>(selector)!
const input=(name:string)=>get<HTMLInputElement>('#'+name)
const names={knight:'骑士',priest:'祭司'}
const types={original:'原版',fixed:'固定射手',limited:'限次弩手'}
const plans={nearest:'最近敌人',pair:'剩二转火',threat:'见弩转火',class:'职业判断'}
const stateNames={melee:'近战',retreat:'退步换弩',ready:'装填',aim:'锁定射线',recover:'放箭收势',spent:'换回骨剑'}
const group=(label:string,cls:string,opts:Record<string,string>)=>'<select class="'+cls+'" aria-label="'+label+'">'+
  Object.entries(opts).map(([id,v])=>'<option value="'+id+'">'+v+'</option>').join('')+'</select>'
const q=new URLSearchParams(location.search)
const seed=input('seed'),range=input('frame'),low=input('low'),debug=input('debug'),loop=input('loop')
const rule=()=>get<HTMLSelectElement>('#rule').value as RuleId
let mode='compare',speed=1,playing=false,frame=0,end=0,last=0,debt=0,lastPaint=0,seekTo=-1,aim=0
const base=location.pathname.split('/').pop()
const set=(el:HTMLElement,s:string)=>{if(el.textContent!==s) el.textContent=s}
const active=(key:string,value:string)=>document.querySelectorAll<HTMLElement>('[data-'+key+']').forEach(b=>
  b.setAttribute('aria-pressed',String(b.dataset[key]===value)))

class Panel {
  wrap=document.createElement('article')
  hero:HTMLSelectElement
  formation:HTMLSelectElement
  strategy:HTMLSelectElement
  stage:HTMLElement
  trace:HTMLElement
  hp:HTMLElement
  vital:HTMLElement
  stats:HTMLElement[]
  view?:DuelView
  duel!:Duel
  distance=0
  heals=0
  miss=0
  hit=0
  loss=0
  shield=0
  changes=0
  prev=0
  lastArrow=''
  visible=true
  constructor(slot:string){
    this.wrap.innerHTML='<div class="caption"><span class="slot">'+slot+'</span>'+
      group('职业','hero-pick',names)+group('阵型','formation',types)+group('策略','plan',plans)+'</div>'+
      '<div class="screen"><div class="stage"></div><div class="hp"><span></span><i></i></div><div class="room"></div></div>'+
      '<div class="stats">'+['用时 / 秒','位移','敌方落空','有效治疗','生命'].map(label=>'<span>'+label+'<b></b></span>').join('')+
      '</div><div class="trace" hidden></div>'
    get('.grid').append(this.wrap)
    this.hero=get('.hero-pick',this.wrap)
    this.formation=get('.formation',this.wrap)
    this.strategy=get('.plan',this.wrap)
    this.stage=get('.stage',this.wrap)
    this.hp=get('.hp span',this.wrap)
    this.vital=get('.hp i',this.wrap)
    this.trace=get('.trace',this.wrap)
    this.stats=Array.from(this.wrap.querySelectorAll('b'))
    this.wrap.onchange=e=>{
      if(mode==='compare'||mode==='tactics'){
        if(e.target===this.hero) a.hero.value=b.hero.value=this.hero.value
      }
      if(mode==='roles' && e.target===this.formation) a.formation.value=b.formation.value=this.formation.value
      if(mode==='tactics' && e.target===this.formation) a.formation.value=b.formation.value=this.formation.value
      start()
    }
  }
  create(){
    return new Duel(+seed.value,this.hero.value,this.formation.value as Formation,this.strategy.value as Strategy,rule())
  }
  resize(){
    if(!this.view) return
    this.view.world.low=low.checked
    const scale=this.stage.parentElement!.clientWidth/480
    this.visible=scale>0
    if(!scale) return
    this.stage.style.transform='scale('+scale+')'
    this.view.world.stage.resize(scale,low.checked)
  }
  release(){
    this.view?.dispose()
    this.view=undefined
  }
  reset(){
    if(this.formation.value==='original'){
      if(!this.strategy.disabled) this.strategy.dataset.last=this.strategy.value
      this.strategy.value='nearest'
    }else if(this.strategy.disabled && this.strategy.dataset.last){
      this.strategy.value=this.strategy.dataset.last
    }
    this.duel=this.create()
    this.view??=new DuelView(new World(this.stage))
    this.view.reset(this.duel)
    this.prev=this.distance=this.heals=this.miss=this.hit=this.loss=this.changes=this.shield=0
    this.lastArrow=''
    this.strategy.disabled=this.duel.formation==='original'
    set(get('.room',this.wrap),roomOf(this.duel.run).name)
  }
  tick(){
    const d=this.duel,r=d.run
    if(r.phase!=='battle') return
    const h=r.actors[0],{x,z,hp,turns}=h
    const events=d.step()
    this.view!.update(events)
    this.distance+=Math.hypot(h.x-x,h.z-z)
    if(h.turns!==turns && h.target){
      if(this.prev && this.prev!==h.target && r.actors[this.prev].hp) this.changes++
      this.prev=h.target
    }
    this.heals+=h.hp-hp
    for(const e of events) if(e.type==='hit-result' && !e.target){
      this.loss+=e.hpLoss
      this.heals+=e.hpLoss
      this.shield+=e.absorbed
      if(e.outcome==='miss') this.miss++
      else this.hit++
      if(e.move==='quarrel') this.lastArrow=e.outcome==='miss'?'弩箭落空':e.absorbed?'挡下 '+e.absorbed:'中箭 −'+e.hpLoss
    }
  }
  paint(){
    if(!this.visible) return
    const d=this.duel,r=d.run,h=r.actors[0]
    this.view!.draw()
    set(this.hp,h.name+(h.shield?'　盾 '+h.shield:''))
    this.vital.style.setProperty('--life',h.hp*100/h.maxHp+'%')
    const values=[(r.clearedAt??r.roomTime).toFixed(2),this.distance.toFixed(2),this.miss,this.heals,h.hp]
    values.forEach((v,i)=>set(this.stats[i],String(v)))
    this.trace.hidden=!debug.checked
    if(debug.checked){
      const skill=skillsFor(r.classId,6).find(s=>s.id===h.action)
      const action=skill?.name??(h.action?'普攻':h.motion==='run'?'移动':'观察')
      const cause=skill?.effect.type==='heal'?'缺血足额，优先恢复':
        skill?.effect.type==='guard'?'护盾就绪，先护身':d.reason
      const intent=r.clearedAt!==null?(h.hp?'已清场':'战败'):action+' · '+cause
      const enemy=d.archer.hp?(d.formation==='original'?'骨剑':stateNames[d.stage]):'骨兵倒下'
      set(this.trace,'英雄　'+intent+'\n敌方　'+enemy+'　'+(d.bolt?'弩箭在途':this.lastArrow)+
        '\n承伤 '+this.loss+'　吸收 '+this.shield+'　敌方命中 '+this.hit+'　转火 '+this.changes)
    }
  }
}
const a=new Panel('A'),b=new Panel('B')
const panels=()=>mode==='solo'?[b]:[a,b]
function paint(){
  for(const p of panels()) p.paint()
  range.value=String(frame)
  set(get('#clock'),(frame/60).toFixed(2)+' s')
}
function resize(){
  a.resize()
  b.resize()
  paint()
}
function play(value:boolean){
  playing=value
  last=0
  debt=0
  set(get('#play'),playing?'暂停':frame===end?'重播':'继续')
}
function reset(){
  frame=0
  for(const p of panels()) p.reset()
}
function start(){
  seekTo=-1
  seed.value=String(Math.max(0,Math.min(4294967295,Math.trunc(Number(seed.value)||0))))
  active('seed',seed.value)
  reset()
  end=aim=0
  for(const p of panels()){
    const sim=p.create()
    while(sim.run.phase==='battle' && sim.frame<7200){
      sim.step()
      if(sim.stage==='aim' && (!aim || sim.frame<aim)) aim=sim.frame
    }
    end=Math.max(end,sim.frame)
  }
  range.max=String(end)
  get<HTMLButtonElement>('#turn').disabled=!aim
  set(get('#end'),(end/60).toFixed(2)+' s')
  set(get('#hint'),mode==='roles'?'同一房间 · 两种职业 · 各自使用原始技能':mode==='solo'?'单房演练 · 不读写存档':'同一种子 · 独立模拟 · 不读写存档')
  resize()
  play(true)
}
function advance(target:number){
  if(target<frame) reset()
  const sides=panels()
  while(frame<Math.min(end,target)){
    for(const p of sides) p.tick()
    frame++
  }
}
function seek(target:number){
  advance(Math.max(0,target))
  play(false)
  paint()
}
function choose(preset:string){
  mode=preset
  if(mode==='solo') a.release()
  document.body.classList.toggle('solo',mode==='solo')
  document.body.classList.remove('left')
  active('side','right')
  set(get('#swap'),'看 A')
  active('mode',mode)
  a.strategy.disabled=b.strategy.disabled=false
  a.hero.value=mode==='roles'?'knight':b.hero.value
  if(mode==='roles') b.hero.value='priest'
  a.formation.value=mode==='compare'?'original':'limited'
  b.formation.value=mode==='solo' && base==='original.html'?'original':'limited'
  a.strategy.value=mode==='roles'?'class':'nearest'
  b.strategy.value='class'
  start()
}
function next(){
  seed.value=String((+seed.value+1)>>>0)
  start()
}
function toggle(){
  if(frame===end) start()
  else play(!playing)
}
function changeSpeed(n:number){
  speed=n
  active('speed',String(n))
}
function focusMode(on:boolean){
  document.body.classList.toggle('focus',on)
  set(get('#focus'),on?'展开':'专注')
  resize()
}
get('#focus').onclick=()=>focusMode(!document.body.classList.contains('focus'))
get('#play').onclick=toggle
get('#restart').onclick=start
get('#next').onclick=next
get('#turn').onclick=()=>{
  // 从独立预演找首个真实举弩时刻，留出退步换武器的时间。
  seekTo=-1
  seek(Math.max(0,aim-48))
  play(true)
}
get('#swap').onclick=()=>get(document.body.classList.contains('left')?'[data-side=right]':'[data-side=left]').click()
get('#step').onclick=()=>seek(frame+1)
get('#back').onclick=()=>seek(frame-1)
get('#rule').onchange=seed.onchange=start
low.onchange=resize
debug.onchange=paint
input('clean').onchange=()=>document.body.classList.toggle('clean',input('clean').checked)
range.oninput=()=>{play(false);seekTo=+range.value}
document.querySelectorAll<HTMLButtonElement>('button[data-mode],button[data-speed],button[data-seed],button[data-side]').forEach(btn=>{
  const {mode,seed:s,speed,side}=btn.dataset
  btn.onclick=()=>{
    if(mode) choose(mode)
    if(speed) changeSpeed(+speed)
    if(s){seed.value=s;start()}
    if(side){
      document.body.classList.toggle('left',side==='left')
      set(get('#swap'),side==='left'?'看 B':'看 A')
      active('side',side)
      resize()
    }
  }
})
document.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
  if(e.key===' '){e.preventDefault();toggle()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight') seek(frame+(e.key==='ArrowLeft'?-1:1))
  if(e.key.toLowerCase()==='r') start()
})
window.addEventListener('resize',resize)
document.addEventListener('visibilitychange',()=>{last=0;debt=0})
window.addEventListener('pagehide',e=>{if(!e.persisted) for(const p of [a,b])p.release()})

function render(now:number){
  if(seekTo>=0){seek(seekTo);seekTo=-1}
  if(playing && !document.hidden){
    if(last) debt+=Math.max(0,Math.min((now-last)/1000,.25))*speed
    last=now
    const count=Math.floor(debt/DT)
    if(count>0){
      debt-=count*DT
      advance(frame+count)
      const interval=1000/(low.checked?24:48)
      if(now-lastPaint>=interval || frame===end){
        paint()
        lastPaint=now-(now-lastPaint)%interval
      }
    }
    if(frame>=end){
      if(loop.checked) next()
      else play(false)
    }
  }
  requestAnimationFrame(render)
}
choose(['original.html','dynamic-combat.html'].includes(base!)?'solo':'compare')
changeSpeed(1)
if(innerWidth<=480 && innerHeight<=560) focusMode(true)
if(q.has('capture')){
  play(false)
  Object.assign(window,{duelPreview:{
    seek,advance:(n:number)=>{advance(frame+n);paint()},
    read:()=>({frame,end,playing,speed,seed:+seed.value,panels:panels().map(p=>{
      const info=p.view!.world.stage.renderer.info,d=p.duel,h=d.run.actors[0]
      return {stage:d.stage,formation:d.formation,hero:d.run.classId,hp:h.hp,rng:d.run.rng,step:d.frame,
        x:h.x,z:h.z,shot:d.shots,bolt:d.bolt,loss:p.loss,gain:p.heals,miss:p.miss,shield:p.shield,
        geometries:info.memory.geometries,textures:info.memory.textures,programs:info.programs?.length,
        calls:info.render.calls,triangles:info.render.triangles}
    })})
  }})
}
document.body.dataset.ready='1'
requestAnimationFrame(render)
