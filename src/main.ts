import { start, choose, step, DT, useSkill, createRun, restore, skillsFor, setAffix, eventBuy, eventSkip, shopBuy, shopLeave, validate, monsters, rooms, CLASSIC_PLAN, type GameEvent } from './game'
import { outfits } from './content/landscapes'
import { World } from './engine/world'
import { fit, mount, style } from './ui/hud'
import { studio } from './ui/studio'
import { loadSession, download, persist, freshSeed } from './session'
import { Sound, type Cue } from './engine/sound'

const root=document.getElementById('game')!
const params=new URLSearchParams(location.search)
style()
fit(root)

function game(){
  validate()
  const s=loadSession(params)
  if(params.has('capture')&&params.has('trial')){
    const trial=monsters.find(m=>m.id===params.get('trial'))
    if(trial){
      rooms[0].spawns=[{monster:trial.id,x:1.35,z:.65}]
      s.run=createRun(s.run.seed,s.run.classId,'default','normal',false,CLASSIC_PLAN)
      // 试装首领时英雄没有强化：生命 ×4、攻击 ×2，保证能看完全部招式。
      if(trial.model==='boss'){const h=s.run.actors[0];h.maxHp*=4;h.hp=h.maxHp;h.atk*=2}
    }
  }
  const world=new World(root)
  const hud=mount(root,action)
  const sound=new Sound()
  sound.setEnabled(s.sound)
  /** 把模拟事件翻译成音效；只读事件，不参与结算。 */
  function voices(events:GameEvent[]){
    for(const e of events){
      if(e.type==='text'){if(e.kind==='crit')sound.play('crit');else if(e.kind==='damage')sound.play(e.actor===0?'hurt':'hit');else if(e.kind==='heal')sound.play('heal')}
      else if(e.fx==='shock')sound.play('slam')
      else if(e.fx==='loot')sound.play('coin')
      else if(e.fx==='spawn'||e.fx==='grow')sound.play('grow')
      else sound.play(e.fx as Cue)
    }
  }
  const file=document.createElement('input')
  file.type='file';file.accept='.json,application/json'
  file.onchange=async()=>{
    const selected=file.files?.[0]
    if(!selected)return
    try {
      if(selected.size>256*1024)throw new Error('存档过大')
      s.pending=restore(await selected.text())
      s.panel='import';hud.sync(s,true)
    }catch(err){hud.toast(err instanceof Error?err.message:'导入失败')}
  }
  let previous=performance.now(),deadline=0,acc=0,lastSave=0
  const tickable=()=>!s.paused&&!s.panel&&!document.hidden
  function resize(){
    world.low=s.low
    world.stage.resize(fit(root),s.low)
    world.draw(s.run)
  }
  function action(id:string){
    const r=s.run, slot=Number(id.split('-')[1])
    sound.play('click')
    if(id.startsWith('pick-'))sound.play('pick')
    if(id.startsWith('shop-buy-'))sound.play('coin')
    if(id.startsWith('affix-')){
      if(!setAffix(s.run,id.slice(6)))return
    }else if(id.startsWith('class-')){
      const classId=id.slice(6)
      if(r.phase!=='ready'||classId===r.classId)return
      s.run=createRun(r.seed,classId,r.outfit,r.rule,r.endless);s.run.auto=r.auto
      if(r.affix)setAffix(s.run,r.affix)
    }else if(id.startsWith('outfit-')){
      const outfitId=id.slice(7)
      if(r.phase!=='ready'||r.outfit===outfitId||!Object.hasOwn(outfits,outfitId))return
      if(outfitId!=='default'&&!s.archive.outfits.includes(outfitId))return
      const next=createRun(r.seed,r.classId,outfitId,r.rule,r.endless);next.auto=r.auto
      if(r.affix)setAffix(next,r.affix)
      s.run=next;s.imported=false
      hud.toast('已装备外观 · '+outfits[outfitId].name)
    }else if(id.startsWith('pick-')){
      if(!choose(r,slot))return
      s.paused=false
    }else if(id.startsWith('shop-buy-')){
      // 按钮编号是 shop-buy-N，编号在第三段。
      if(!shopBuy(r,Number(id.split('-')[2])))hud.toast('无法购买：金币不足、已售出或当前用不上')
    }else if(id==='shop-leave'){
      if(!shopLeave(r))return
    }else if(id.startsWith('skill-')){
      const sk=skillsFor(r.classId)[slot]
      if(sk&&(r.phase==='ready'||s.paused))hud.toast(sk.name+' · '+sk.description)
      else if(!useSkill(r,slot))hud.toast(r.cooldowns[slot]>0?'技能冷却中':'当前无需施放')
    }else switch(id){
      case 'pause':case 'start':
        if(r.phase==='ready')start(r)
        else if(r.phase==='battle')s.paused=!s.paused
        break
      case 'sound':case 'voice':s.sound=!s.sound;sound.setEnabled(s.sound);hud.toast(s.sound?'声音已开启':'已静音');break
      case 'auto':r.auto=!r.auto;hud.toast(r.auto?'自动施放技能':'手动技能 · 移动与普攻仍为自动');break
      case 'rule':{
        if(r.phase!=='ready')return
        const nextRule=r.rule==='normal'?'hard':'normal'
        const next=createRun(r.seed,r.classId,r.outfit,nextRule,r.endless);next.auto=r.auto
        if(r.affix)setAffix(next,r.affix)
        s.run=next;s.imported=false
        hud.toast('冒险规则 · '+(nextRule==='hard'?'困难':'标准'))
        break
      }
      case 'endless':{
        if(r.phase!=='ready')return
        const next=createRun(r.seed,r.classId,r.outfit,r.rule,!r.endless);next.auto=r.auto
        if(r.affix)setAffix(next,r.affix)
        s.run=next;s.imported=false
        hud.toast('冒险模式 · '+(next.endless?'无尽四房循环':'标准四房通关'))
        break
      }
      case 'speed':s.speed=s.speed===1?2:s.speed===2?3:1;break
      case 'event-buy':
        if(!eventBuy(r)){hud.toast('金币不足，无法购买');return}
        break
      case 'event-skip':
        if(!eventSkip(r))return
        break
      case 'pack':case 'settings':case 'codex':case 'restart':case 'help':s.panel=id;break
      case 'close':s.panel=null;s.pending=undefined;break
      case 'quality':s.low=!s.low;resize();break
      case 'export':download(r);break
      case 'reload':location.reload();break
      case 'import':file.value='';file.click();break
      case 'accept':
        if(!s.pending)return
        s.run=s.pending;s.pending=undefined;s.panel=null;s.paused=s.run.phase==='battle';s.imported=true
        if(s.storage==='invalid')s.storage='local'
        break
      case 'fresh':case 'same':
        s.run=createRun(id==='same'?r.seed:freshSeed(), r.classId, r.outfit, r.rule, r.endless)
        s.run.auto=r.auto
        s.imported=false
        s.panel=null;s.paused=false
        if(s.storage==='invalid')s.storage='local'
        if(id==='same')start(s.run)
        break
    }
    if(s.run!==r||id.startsWith('pick-')||id.startsWith('event-')||id.startsWith('shop-'))acc=0
    previous=performance.now()
    persist(s)
    hud.sync(s)
    world.draw(s.run)
  }

  function advance(frames:number){
    const r=s.run,previousPhase=r.phase
    if(!tickable())return
    if(r.phase==='ready')world.update(r,frames*DT,[])
    else if(r.phase==='battle'){
      // 渲染与音效各拿一份事件：渲染消费后不能影响音效。
      const heard:GameEvent[]=[]
      for(let i=0;i<frames&&r.phase==='battle';i++){const events=step(r);heard.push(...events);world.update(r,DT,events)}
      voices(heard)
      if((r.phase as string)==='lost')sound.play('lose')
    }else return
    if(r.phase!==previousPhase||Math.abs(r.time-lastSave)>1.6){
      persist(s);lastSave=r.time
    }
    hud.sync(s)
    world.draw(r)
  }
  function loop(now:number){
    requestAnimationFrame(loop)
    if(now+.2<deadline)return
    const interval=1000/(s.low?24:48)
    deadline=now+Math.max(0,interval-Math.max(0,now-deadline)%interval)
    if(tickable()&&(s.run.phase==='ready'||s.run.phase==='battle')){
      acc+=Math.max(0,Math.min(.2,(now-previous)/1000))*(s.run.phase==='ready'?1:s.speed)
      const frames=Math.floor(acc/DT)
      acc-=frames*DT
      if(frames)advance(frames)
    }
    previous=now
  }
  document.addEventListener('keydown',e=>{
    if(e.repeat){if(e.key==='Enter')e.preventDefault();return}
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='Escape'&&s.panel)action('close')
    else if(e.key==='Escape'&&s.run.phase==='shop')action('shop-leave')
    else if(!s.panel&&(s.run.phase==='choice'||s.run.phase==='shop')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      const cards=[...document.querySelectorAll<HTMLElement>('.overlay .card')]
      if(cards.length){
        e.preventDefault()
        const at=cards.indexOf(document.activeElement as HTMLElement)
        const dir=(e.key==='ArrowRight'||e.key==='ArrowDown')?1:-1
        cards[at<0?(dir>0?0:cards.length-1):(at+dir+cards.length)%cards.length].focus()
      }
    }else if(!s.panel&&['ready','battle'].includes(s.run.phase)){
      if(e.code==='Space'){e.preventDefault();action('pause')}
      if(/^[1-4]$/.test(e.key))action('skill-'+(Number(e.key)-1))
    }
  })
  window.addEventListener('resize',resize)
  window.addEventListener('pagehide',()=>persist(s))
  document.addEventListener('visibilitychange',()=>{
    sound.setHidden(document.hidden)
    previous=performance.now()
    if(document.hidden)persist(s)
  })
  world.stage.renderer.domElement.addEventListener('webglcontextlost',()=>{
    s.paused=s.run.phase==='battle';persist(s);hud.sync(s)
    hud.toast('图形上下文中断，已暂停战斗')
  })
  world.stage.renderer.domElement.addEventListener('webglcontextrestored',resize)
  resize()
  hud.sync(s,true)
  if(s.storage==='blocked'||s.storage==='invalid')hud.toast('自动存档不可用，请在设置中查看详情')
  if(params.has('capture')){
    // 仅隔离预览启用逐帧接口，按正常入口操作和结算。
    Object.assign(window,{preview:{advance,read:()=>structuredClone(s.run),sound:()=>({enabled:sound.enabled,played:sound.played}),info:()=>({...world.stage.renderer.info.render,geometries:world.stage.renderer.info.memory.geometries,textures:world.stage.renderer.info.memory.textures,programs:world.stage.renderer.info.programs?.length??0})}})
  } else requestAnimationFrame(loop)
}
try {
  if(params.has('studio'))studio(root)
  else game()
  document.body.dataset.ready='true'
} catch(error) {
  console.error(error)
  root.textContent='启动失败。请确认 Chrome 可使用 WebGL 2。'+String(error)
}
