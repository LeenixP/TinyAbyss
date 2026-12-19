import { start, retryRun, choose, step, DT, useSkill, createRun, restore, skillsFor, setAffix, eventBuy, eventSkip, shopBuy, shopLeave, setGuardPlan, setVisitShop, validate, monsters, rooms, CLASSIC_PLAN, latestRules, evolutionFromPick, campTake, campReroll, campHeal, campAffix, campLeave, campSwapPreview, campBorrow, borrowKinds, borrowMoves, borrowBlocksGuard, upgrades, type GameEvent, type BorrowKind } from './game'
import { outfits } from './content/landscapes'
import { World } from './engine/world'
import { fit, mount, style } from './ui/hud'
import { skillText } from './ui/screens'
import { studio } from './ui/studio'
import { loadSession, download, persist, freshSeed, hasArchiveDelta } from './session'
import { Sound } from './engine/sound'
import { hitFeedback } from './engine/feedback'
import { rerollLanternChoices, setLanternPlan } from './game'

const cardName=(id:string)=>upgrades[id]?.name??id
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
  /** 把一个模拟步的事件翻译成音效；只读事件，不参与结算。受击音只读命中结果。 */
  function voices(events:GameEvent[]){
    // 同一步里重锤已有专用音（砸地/接招/护幕），不再叠火焰音；盾面与反向落锤由命中结果发声。
    const slam=events.some(e=>e.type==='hit-result'&&e.move==='slam')
    for(const e of events){
      if(e.type==='hit-result'){
        const fb=hitFeedback(e,s.run.actors[e.source]?.model==='boss')
        if(fb.sound)sound.play(fb.sound)
        continue
      }
      if(e.type!=='fx')continue
      if(e.fx==='shock'||e.fx==='ward'||e.fx==='rebound'||((e.fx==='fire'||e.fx==='frost')&&slam))continue
      if(e.fx==='loot'){sound.play('coin');continue}
      if(e.fx==='spawn'||e.fx==='grow'){sound.play('grow');continue}
      if(e.fx==='slash'||e.fx==='bolt'||e.fx==='frost'||e.fx==='fire'||e.fx==='guard'||e.fx==='heal'||e.fx==='warning'||e.fx==='kill')sound.play(e.fx)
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
  const tickable=()=>!s.conflict&&!s.paused&&!s.panel&&!document.hidden
  const displaying=()=>!s.conflict&&s.viewing&&!s.panel&&!document.hidden
  function checkpoint(){
    const delta=persist(s)
    if((s.run.phase==='won'||s.run.phase==='camp')&&hasArchiveDelta(delta)){
      const prior=s.resultDelta
      s.resultDelta=prior?{...delta,achievements:[...prior.achievements,...delta.achievements],
        outfits:[...prior.outfits,...delta.outfits],emblems:[...prior.emblems,...delta.emblems]}:delta
    }
  }
  function resize(){
    if(document.hidden)return
    world.low=s.low
    world.stage.resize(fit(root),s.low)
    world.draw(s.run,s.viewing)
  }
  function action(id:string){
    if(s.conflict&&id!=='export'&&id!=='reload')return
    const r=s.run, slot=Number(id.split('-')[1])
    if(id==='showcase'||id==='report'){
      if((r.phase!=='won'&&r.phase!=='camp')||s.conflict)return
      s.viewing=id==='showcase'
      acc=0
      previous=performance.now()
      hud.sync(s)
      world.draw(r,s.viewing)
      return
    }
    sound.play('click')
    if(id.startsWith('pick-'))sound.play('pick')
    if(id.startsWith('affix-')){
      // 词条只能由行脚商购买替换；底层 setAffix 仅保留给工坊/测试与旧档恢复。
      hud.toast('词条需在行脚商处购买替换');return
    }else if(id==='lantern-chase'||id==='lantern-near'){
      if(!setLanternPlan(r,id==='lantern-chase'))return
    }else if(id==='lantern-reroll'){
      if(!rerollLanternChoices(r))return
      sound.play('pick')
    }else if(id==='choice-pass'||id==='choice-visit'){
      if(setVisitShop(s.run,id==='choice-visit'))sound.play('pick')
    }else if(id==='camp-take'||id.startsWith('camp-take-')){
      const index=id==='camp-take'?undefined:Number(id.split('-')[2])
      const pv=index===undefined?null:campSwapPreview(r,index)
      if(index!==undefined&&!pv)return
      if(!campTake(r,index)){hud.toast('无法收下馈赠：已收下或替换选择无效');return}
      sound.play('pick')
      if(pv?.lost.length)hud.toast('已换入 '+cardName(pv.add)+' · 失去进化 '+pv.lost.map(e=>e.name).join('、'))
      else if(pv?.gained.length)hud.toast('技能进化 · '+pv.gained.map(e=>e.name).join('、'))
      else hud.toast('已收下 · '+cardName(pv?.add??r.upgrades[r.upgrades.length-1]))
    }else if(id==='camp-reroll'){
      if(campReroll(r))sound.play('pick')
      else hud.toast('无法换候选：本轮已换过、已收下或金币不足')
    }else if(id==='camp-heal'){
      if(campHeal(r))sound.play('heal')
      else hud.toast('无法休整：已回血、生命已满或金币不足')
    }else if(id.startsWith('camp-affix-')){
      const affixId=id.slice('camp-affix-'.length)
      if(campAffix(r,affixId)){sound.play('pick');hud.toast('已更换铭文')}
      else hud.toast('无法更换铭文：本轮已换过、已是当前或金币不足')
    }else if(id.startsWith('camp-borrow-')){
      const kind:BorrowKind|null=id==='camp-borrow-clear'?null:id.slice('camp-borrow-'.length) as BorrowKind
      if(kind!==null&&!borrowKinds.includes(kind))return
      if(campBorrow(r,kind)){sound.play('pick');hud.toast(kind?'已借招 · '+borrowMoves[kind].name+'；下轮接招锁定':'已取消借招 · 恢复接招')}
      else hud.toast('无法调整借招：仅轮末休整且尚未选择时可改')
    }else if(id==='camp-leave'){
      if(!campLeave(r))return
      sound.play('pick')
    }else if(id.startsWith('tactic-')){
      const plan=id==='tactic-second'?'second':'first'
      const inBattle=s.run.phase==='battle'
      const g=s.run.guard
      if(inBattle&&!s.paused)hud.toast('暂停后可调整接招安排')
      else if(!g||g.plan===plan){/* 选卡页/已选当前项保持安静，避免提示遮挡战斗画面 */}
      else if(!setGuardPlan(s.run,plan))hud.toast(g.used?'本场接招机会已用':g.lock?'本招已锁定，无法更改':borrowBlocksGuard(s.run)?'已借招，下轮接招锁定':'当前无法调整接招')
      // 接招条本身即时显示新安排，不再弹提示遮挡战斗画面。
      else sound.play('pick')
    }else if(id.startsWith('class-')){
      const classId=id.slice(6)
      if(r.phase!=='ready'||classId===r.classId)return
      s.run=createRun(r.seed,classId,r.outfit,r.rule,r.endless,r.plan,r.ruleset);s.run.auto=r.auto
      if(r.affix&&!latestRules(r))setAffix(s.run,r.affix)
    }else if(id.startsWith('outfit-')){
      const outfitId=id.slice(7)
      if(r.phase!=='ready'||r.outfit===outfitId||!Object.hasOwn(outfits,outfitId))return
      if(outfitId!=='default'&&!s.archive.outfits.includes(outfitId))return
      const next=createRun(r.seed,r.classId,outfitId,r.rule,r.endless,r.plan,r.ruleset);next.auto=r.auto
      if(r.affix&&!latestRules(r))setAffix(next,r.affix)
      s.run=next
      hud.toast('已装备外观 · '+outfits[outfitId].name)
    }else if(id.startsWith('pick-')){
      const evo=evolutionFromPick(r.classId,r.upgrades,r.choices[slot]??'')
      if(!choose(r,slot))return
      s.paused=false
      if(evo.length)hud.toast('技能进化 · '+evo.map(e=>e.name).join('、'))
    }else if(id.startsWith('shop-buy-')){
      // 按钮编号是 shop-buy-N，编号在第三段。
      const index=Number(id.split('-')[2]),offer=r.shop?.[index]
      const evo=offer&&offer.kind==='upgrade'?evolutionFromPick(r.classId,r.upgrades,offer.id):[]
      if(!shopBuy(r,index))hud.toast('无法购买：金币不足、已售出或当前用不上')
      else {sound.play('coin');if(evo.length)hud.toast('技能进化 · '+evo.map(e=>e.name).join('、'))}
    }else if(id==='shop-leave'){
      if(!shopLeave(r))return
    }else if(id.startsWith('skill-')){
      const sk=skillsFor(r.classId,r.ruleset)[slot]
      if(sk&&(r.phase==='ready'||s.paused)){
        const info=skillText(r,slot)
        hud.toast(info.name+' · '+info.seconds+' 秒 · '+info.detail)
      }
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
        const next=createRun(r.seed,r.classId,r.outfit,nextRule,r.endless,r.plan,r.ruleset);next.auto=r.auto
        if(r.affix&&!latestRules(r))setAffix(next,r.affix)
        s.run=next
        hud.toast('冒险规则 · '+(nextRule==='hard'?'困难':'标准'))
        break
      }
      case 'endless':{
        if(r.phase!=='ready')return
        const next=createRun(r.seed,r.classId,r.outfit,r.rule,!r.endless,r.plan,r.ruleset);next.auto=r.auto
        if(r.affix&&!latestRules(r))setAffix(next,r.affix)
        s.run=next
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
        s.run=id==='same'?retryRun(r):createRun(freshSeed(), r.classId, r.outfit, r.rule, r.endless)
        s.run.auto=r.auto
        s.imported=false
        s.panel=null;s.paused=false
        if(id==='fresh'&&s.storage==='invalid')s.storage='local'
        if(id==='same')start(s.run)
        break
    }
    if(s.run!==r||id.startsWith('pick-')||id.startsWith('event-')||id.startsWith('shop-')||id.startsWith('tactic-')||id.startsWith('choice-')||id.startsWith('camp-'))acc=0
    previous=performance.now()
    if(s.run!==r||s.run.phase==='battle'){s.viewing=false;s.resultDelta=undefined}
    checkpoint()
    hud.sync(s)
    world.draw(s.run,s.viewing)
  }

  function advance(frames:number){
    const r=s.run,previousPhase=r.phase
    if(displaying()){
      world.update(r,frames*DT,[])
      world.draw(r,true)
      return
    }
    if(!tickable())return
    if(r.phase==='ready')world.update(r,frames*DT,[])
    else if(r.phase==='battle'){
      // 渲染与音效各拿一份事件：渲染消费后不能影响音效；音效按单步去重，不跨帧合并。
      for(let i=0;i<frames&&r.phase==='battle';i++){const events=step(r);world.update(r,DT,events);voices(events)}
      if((r.phase as string)==='lost')sound.play('lose')
    }else return
    if(r.phase!==previousPhase||Math.abs(r.time-lastSave)>1.6){
      checkpoint();lastSave=r.time
    }
    hud.sync(s)
    world.draw(r)
  }
  function loop(now:number){
    requestAnimationFrame(loop)
    if(now+.2<deadline)return
    const interval=1000/(s.low?24:48)
    deadline=now+Math.max(0,interval-Math.max(0,now-deadline)%interval)
    if(displaying()||(tickable()&&(s.run.phase==='ready'||s.run.phase==='battle'))){
      acc+=Math.max(0,Math.min(.2,(now-previous)/1000))*(s.run.phase==='battle'?s.speed:1)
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
    else if(e.key==='Escape'&&s.viewing)action('report')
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
    else {resize();hud.sync(s)}
  })
  world.stage.renderer.domElement.addEventListener('webglcontextlost',()=>{
    s.paused=s.run.phase==='battle';persist(s);hud.sync(s)
    hud.toast('图形上下文中断，已暂停战斗')
  })
  world.stage.renderer.domElement.addEventListener('webglcontextrestored',resize)
  if((s.run.phase==='won'&&!s.run.rewarded)||s.run.phase==='camp')checkpoint()
  resize()
  hud.sync(s,true)
  if(s.storage==='blocked'||s.storage==='invalid')hud.toast('自动存档不可用，请在设置中查看详情')
  if(params.has('capture')){
    // 仅隔离预览启用逐帧接口，按正常入口操作和结算。
    Object.assign(window,{preview:{advance,read:()=>structuredClone(s.run),sound:()=>({enabled:sound.enabled,played:sound.played}),layout:()=>world.layout(),look:()=>world.look(),info:()=>({...world.stage.renderer.info.render,geometries:world.stage.renderer.info.memory.geometries,textures:world.stage.renderer.info.memory.textures,programs:world.stage.renderer.info.programs?.length??0})}})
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
