import { makeLand, regionAt, river, KNOWN_CELLS, STROKE_RADII, STROKE_STRENGTHS, type Land } from './map'
import { createWorld, step, DT, type World } from './adventure'
import { answer, readOracle, setFrequency, toggleNotifications } from './oracle'
import { Provider } from './provider'
import { Wisdom } from './provider-ui'
import { Cognition } from './cognition'
import { OpenAICompatibleProvider } from './compatible'
import { Sound } from '../engine/sound'
import { Soundscape } from './soundscape'
import { CITY_CENTER } from './city'
import { campPoint } from './tribe'
import { restore, encode, chart, KEY, MAX_SAVE_BYTES, Session, type Loaded } from './save'
import { markdown } from './chronicle'
import { Vault } from './vault'
import { View } from './view'
import { aimStroke, cast, invalidTarget, powers, strikes, strokePower, unavailable, type Power } from './divine'
import { rune,tints } from './powers-ui'
import { setup, update, contents, el, text, icon, frequency, refreshOracle, type Tab } from './hud'

const params=new URLSearchParams(location.search)
const probe=params.has('probe'),capture=params.has('capture')
const local=()=>{try{return localStorage}catch{return null}}
const session=new Session(capture?null:local())
function start():Loaded{
  const seed=capture&&params.has('seed')?Number(params.get('seed'))>>>0:42
  const land=makeLand(seed)
  return {land,w:createWorld(land),known:Array(KNOWN_CELLS).fill(0)}
}
let game=session.initial??start()
game.id??=crypto.randomUUID()
chart(game.known,game.w.hero)
setup()
const sound=new Sound()
const soundscape=new Soundscape()
const audioPrefs={volume:.6,ambient:true,events:true}
const view=new View(game.land,game.w.hero)
const dialog=document.querySelector('dialog')!
const file=el('file') as HTMLInputElement
const vault=new Vault(markdown,refreshBackup,capture?null:undefined)
const provider=capture?new Provider(undefined,undefined,null):new Provider()
const cognition=new Cognition(provider,new OpenAICompatibleProvider(provider))
const wisdom=new Wisdom(provider,capture?null:local(),message=>{
  cognition.reset()
  close(false)
  hint(message)
  save()
  cognition.poll(game.w,game.land)
  wisdom.tick()
})
let reply=''
let repeat=false
const strokeAim=(k:Power|null)=>!!k&&strokePower(k)
function syncBrush(){
  text('radius',view.brushRadius+' 米')
  text('strength','强度 '+({1:'轻',2:'中',3:'强'} as Record<number,string>)[view.brushStrength])
}
function target(k:Power|null){
  view.aiming=k
  view.cursor=null
  view.clearDraft()
  document.body.classList.toggle('aiming',!!k)
  el('targeting').hidden=!k
  el('hint').hidden=true
  if(k){
    el('aim-rune').innerHTML=rune(k)
    text('aim-name',powers[k].title)
    const stroke=strokeAim(k)
    if(stroke&&!(STROKE_RADII as readonly number[]).includes(view.brushRadius))view.brushRadius=2.5
    if(!stroke&&(k==='hill'||k==='pond'||k==='path')&&view.brushRadius!==1.5&&view.brushRadius!==2)view.brushRadius=1.5
    el('radius').hidden=k!=='pond'&&k!=='path'&&k!=='hill'&&!stroke
    el('strength').hidden=!stroke
    el('target-undo').hidden=!stroke&&k!=='restore'
    syncBrush()
    el('targeting').style.setProperty('--spell',tints[k])
    if(k==='ford'||k==='sink'||k==='forest'||k==='vein')view.focus('atlas')
    if(k==='bless')view.focus('follow')
  }
  dirty=true
}
let speed=1,low=false,calm=false,paused=capture,tab:Tab|null=null
const preference=KEY+'.display'
if(!capture)try{
  const settings=JSON.parse(local()?.getItem(preference)??'null')
  if(settings?.low===true)low=true
  if(settings?.calm===true)calm=true
  if(typeof settings?.volume==='number'&&settings.volume>=0&&settings.volume<=1)audioPrefs.volume=settings.volume
  if(typeof settings?.ambient==='boolean')audioPrefs.ambient=settings.ambient
  if(typeof settings?.events==='boolean')audioPrefs.events=settings.events
  if([1,2,4].includes(settings?.speed))speed=settings.speed
  text('speed',speed+'×')
}catch{/* 偏好损坏时仍能继续当前冒险。 */}
view.calm=calm
soundscape.volume=audioPrefs.volume
soundscape.ambientOn=audioPrefs.ambient
soundscape.eventsOn=audioPrefs.events
let prev=0,rendered=0,lastSave=0,acc=0,dirty=true,hintTimer=0
const samples:number[]=[],intervals:number[]=[]
function hint(msg:string){
  text('hint',msg);el('hint').hidden=false
  clearTimeout(hintTimer)
  hintTimer=window.setTimeout(()=>el('hint').hidden=true,2100)
}
function conflict(){
  if(session.status!=='conflict')return false
  document.body.classList.remove('cinema')
  vault.stop()
  pause(true)
  return true
}
function save(final=false){
  if(!capture)session.save(game)
  if(!conflict()&&vault.active&&session.status!=='broken')void vault.save(game,final)
}
function pause(state:boolean){
  paused=state||session.status==='conflict'
  el('pause').innerHTML=icon(paused?'play':'pause')
  el('pause').setAttribute('aria-pressed',String(paused))
  dirty=true
}
function panel(name:Tab){
  if(view.aiming)target(null)
  const changed=name!==tab
  tab=name
  contents(name,game,low,{on:sound.enabled,...audioPrefs},session.status,calm)
  if(name==='backup'){
    text('storage-status',session.status==='ok'?'浏览器每 2 秒自动保存，手动档另存一份。':
      session.status==='conflict'?'另一窗口正在保存，请导出或重载。':
      session.status==='broken'?'原档损坏，已保护。请选择备份恢复。':'浏览器存储不可用，请选择目录或导出。')
    pointInfo()
    refreshBackup()
  }
  if(name==='welcome'||name==='wisdom')wisdom.show(game.w,name==='welcome')
  if(name==='oracle'){
    reply=''
    readOracle(game.w)
    cognition.engage(game.w,game.land)
    refreshOracle(game,paused,reply)
  }
  if(!dialog.open)dialog.showModal()
  if(changed)dialog.scrollTop=0
  dirty=true
}
function close(skip=true){
  if(tab==='welcome'&&skip){
    hint(wisdom.finishIntro()?'洛安将自主行动 · 点击他传达神谕':'仅本次有效，下次可能再次显示引导')
  }
  if(tab==='welcome'||tab==='wisdom')wisdom.close()
  dialog.close()
  tab=null
  prev=0;dirty=true
}
function pointInfo(){
  if(tab!=='backup')return
  let available=false
  try{
    const slot=session.point()
    available=!!slot
    text('point-info',slot?'手动档 · 种子 '+slot.w.seed+' · 第 '+(Math.floor(slot.w.time/150)+1)+' 天 · '+slot.w.trips+' 趟入库':'尚无浏览器手动档')
  }catch{text('point-info','手动档不可读取')}
  ;(el('point-load') as HTMLButtonElement).disabled=!available||session.status==='conflict'
}
function refreshBackup(){
  if(tab!=='backup')return
  text('vault-status',vault.status)
  el('reconnect').hidden=!vault.bound||vault.active
  el('vault-actions').hidden=!vault.bound
  el('bind-folder').hidden=!vault.supported
  for(const id of ['bind-folder','reconnect','load-folder','detach','save-now','import']){
    const button=el(id) as HTMLButtonElement
    button.disabled=vault.busy||session.status==='conflict'
  }
}
function download(journal:boolean){
  const a=document.createElement('a')
  const data=journal?markdown(game.w):encode(game)
  a.href=URL.createObjectURL(new Blob([data],{type:journal?'text/markdown;charset=utf-8':'application/json'}))
  a.download='松灯谷-'+game.w.seed+'-'+Math.floor(game.w.time)+(journal?'-人生档案.md':'.json')
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function replaceGame(next:Loaded,folder=false){
  next.id??=crypto.randomUUID()
  if(!capture&&!session.save(next,true)&&conflict()){
    alert('另一窗口已保存，请重新加载。');return
  }
  cognition.reset()
  game=next
  view.replace(game.land,game.w.hero)
  acc=0
  if(folder)await vault.accept(game)
  else if(!capture)await vault.detach()
  close()
  hint(session.status==='disabled'?'已在本页恢复，请另存备份':'已恢复世界与记忆')
}
async function backupAction(key:string){
  if(vault.busy||conflict())return
  if(key==='bind-folder'||key==='load-folder'){
    const next=await (key==='bind-folder'?vault.bind(game):vault.load())
    if(next)await replaceGame(next,true)
  }else if(key==='reconnect')await vault.reconnect(game)
  else if(key==='detach')await vault.detach()
  else if(key==='point-load'){
    const next=session.point()
    if(next&&confirm('恢复浏览器手动档并解除原目录关联？当前自动档将被替换。'))await replaceGame(next)
  }else{
    let overwrite=false
    try{overwrite=!!session.point()}catch{overwrite=true}
    if(overwrite&&!confirm('更新浏览器手动档？这将替换上次手动保存的内容。'))return
    const localOK=session.savePoint(game)
    if(conflict())return
    const diskOK=vault.active&&session.status!=='broken'&&await vault.save(game,true)
    let message=localOK?(diskOK?'已保存手动档和目录备份':'浏览器手动档已保存'):'已保存目录备份'
    if(!diskOK&&!localOK){download(false);message='无法写入本机存储，已改为下载 JSON'}
    pointInfo()
    if(tab==='backup')text('storage-status',message)
    else hint(message)
  }
  refreshBackup()
}
function command(key:string,choiceId?:string){
  const {w,land}=game
  sound.play('click')
  if(key.startsWith('power-')&&tab==='powers'){
    const k=key.slice(6) as Power
    if(!Object.hasOwn(powers,k)||unavailable(w,k))return
    if(k==='undo'){
      const done=cast(w,land,{kind:'undo'})
      hint(done?'已撤销最近一次地形改动':'当前地形会影响通行，暂时无法撤销')
      panel('powers')
      dirty=true
      if(done)save()
      return
    }
    close()
    target(k)
  }
  else if(key.startsWith('say-')&&tab==='oracle'&&!reply&&choiceId){
    reply=answer(w,land,choiceId)
    cognition.poll(w,land)
    refreshOracle(game,paused,reply)
    dialog.scrollTop=0
  }
  else if(key.startsWith('watch-')){view.watch(key==='watch-merchant'?w.society.merchant.id:Number(key.slice(6)));close()}
  else if(key.startsWith('plot-')){
    const plot=w.village.plots[Number(key.slice(5))]
    if(plot){view.lookAt(plot,8);close()}
  }
  else if(key.startsWith('region-')){const r=land.regions[Number(key.slice(7))];if(r){view.lookAt(r,22);close()}}
  else if(key.startsWith('focus-')){view.inspect(Number(key.slice(6)));close()}
  else if(key.startsWith('freq-')){
    const value=key.slice(5)
    if(frequency(value))setFrequency(w,value)
    panel('settings')
  }
  else switch(key){
    case 'powers':case 'choose-power':panel('powers');break
    case 'creative':
      if(tab==='powers'&&!conflict()){
        cast(w,land,{kind:'creative',enabled:!w.divine.creative})
        panel('powers')
      }
      break
    case 'radius':{
      const list:readonly number[]=strokeAim(view.aiming)?STROKE_RADII:[1.5,2]
      const i=list.findIndex(r=>r===view.brushRadius)
      view.brushRadius=list[(i+1)%list.length]
      syncBrush()
      dirty=true
      break
    }
    case 'strength':{
      const i=STROKE_STRENGTHS.findIndex(s=>s===view.brushStrength)
      view.brushStrength=STROKE_STRENGTHS[(i+1)%STROKE_STRENGTHS.length]
      syncBrush()
      dirty=true
      break
    }
    case 'target-undo':{
      if(!conflict()&&cast(w,land,{kind:'undo'})){
        hint('已撤销最近一次地形改动')
        view.clearDraft()
      }else hint('当前地形会影响通行，暂时无法撤销')
      dirty=true
      break
    }
    case 'repeat':
      repeat=!repeat
      el('repeat').setAttribute('aria-pressed',String(repeat))
      break
    case 'cancel-aim':target(null);break
    case 'settings':case 'mind':case 'home':case 'oracle':case 'log':case 'memory':case 'profile':case 'backup':case 'farmer':panel(key);break
    case 'intelligence':case 'wisdom':panel('wisdom');break
    case 'talk':case 'again':case 'call':panel('oracle');break
    case 'overview':panel(view.mode!=='watch'?'mind':view.watchId===w.village.npc.id?'farmer':'log');break
    case 'portrait':panel('profile');break
    case 'close':case 'leave':case 'llm-skip':close();break
    case 'pause':pause(!paused);break
    case 'speed':speed=speed===1?2:speed===2?4:1;text('speed',speed+'×');break
    case 'atlas':view.focus(view.mode==='atlas'?'follow':'atlas');break
    case 'showmap':view.focus('atlas');close();break
    case 'hero':case 'follow':view.focus('follow');close();break
    case 'locate':case 'showhome':view.focus('home');close();break
    case 'audio':sound.setEnabled(!sound.enabled);soundscape.setEnabled(sound.enabled);sound.play('coin');panel('settings');break
    case 'volume':audioPrefs.volume=audioPrefs.volume>=1?.3:Math.min(1,audioPrefs.volume+.3);soundscape.volume=audioPrefs.volume;if(sound.enabled)soundscape.setEnabled(true);panel('settings');break
    case 'ambient':audioPrefs.ambient=!audioPrefs.ambient;soundscape.ambientOn=audioPrefs.ambient;panel('settings');break
    case 'events':audioPrefs.events=!audioPrefs.events;soundscape.eventsOn=audioPrefs.events;panel('settings');break
    case 'low':low=!low;panel('settings');break
    case 'calm':calm=!calm;view.calm=calm;panel('settings');break
    case 'cinema':
      if(!view.aiming&&!conflict()){
        close()
        document.body.classList.toggle('cinema')
      }
      break
    case 'notify':toggleNotifications(w);panel('settings');break
    case 'import':file.click();break
    case 'export':case 'journal':download(key==='journal');break
    case 'save-now':case 'point-load':case 'bind-folder':case 'load-folder':case 'reconnect':case 'detach':
      void backupAction(key).catch(()=>alert('未能完成备份操作，请检查存档和权限。'));return
  }
  if(!capture&&(key==='speed'||key==='low'||key==='calm'))try{
    local()?.setItem(preference,JSON.stringify({low,speed,calm,...audioPrefs}))
  }catch{/* 存储受限时偏好仅在本次有效。 */}
  dirty=true
  save()
}
document.addEventListener('click',event=>{
  const target=event.target as Element
  if(target.closest('[data-provider]'))return
  const button=target.closest('button')
  if(button)command(button.id,button.dataset.choiceId)
  if(target===dialog&&tab!=='welcome'){
    const r=dialog.getBoundingClientRect()
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close()
  }
})
dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
file.addEventListener('change',async()=>{
  const source=file.files?.[0]
  file.value=''
  if(!source)return
  let next:Loaded
  try{
    if(source.size>MAX_SAVE_BYTES)throw new Error()
    next=restore(await source.text())
  }catch{alert('存档格式或内容无效，已保留当前世界。');return}
  if(!confirm('用种子 '+next.w.seed+' 的存档替换当前世界？'+(vault.bound?'原目录将停止自动备份。':'')))return
  await replaceGame(next)
})
document.addEventListener('keydown',e=>{
  if(!dialog.open&&(e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){
    e.preventDefault()
    if(paint||conflict())return
    const {w,land}=game
    const done=cast(w,land,{kind:'undo'})
    if(done){hint('已撤销最近一次地形改动');if(view.aiming)view.clearDraft();save();dirty=true}
    else hint('当前地形会影响通行，暂时无法撤销')
    return
  }
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||dialog.open)return
  if(e.code==='KeyH'||e.code==='Escape'&&document.body.classList.contains('cinema')){command('cinema');return}
  if(e.code==='Escape'&&view.aiming){e.preventDefault();target(null);return}
  if(e.code==='Space'){e.preventDefault();command('pause')}
  if(e.code==='KeyM')command('atlas')
  if(e.code==='KeyF')command('hero')
})
const field=el('field')
document.addEventListener('contextmenu',e=>{
  if(!view.aiming)return
  e.preventDefault()
  pointer=null
  paint=null
  view.clearDraft()
  target(null)
})
let pointer:{x:number,y:number,id:number,moved:boolean}|null=null
let paint:{id:number,points:{x:number,z:number}[]}|null=null
field.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointer||paint)return
  if(view.aiming&&strokeAim(view.aiming)){
    if(conflict()){target(null);return}
    field.setPointerCapture(e.pointerId)
    const p=view.groundPoint(e.clientX,e.clientY)
    paint={id:e.pointerId,points:[p]}
    view.cursor={x:e.clientX,y:e.clientY}
    view.draft=[p]
    dirty=true
    return
  }
  field.setPointerCapture(e.pointerId)
  pointer={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false}
})
field.addEventListener('pointermove',e=>{
  if(paint&&paint.id===e.pointerId){
    view.cursor={x:e.clientX,y:e.clientY}
    const p=view.groundPoint(e.clientX,e.clientY),last=paint.points[paint.points.length-1]
    if(Math.hypot(p.x-last.x,p.z-last.z)>=.35){
      paint.points.push(p)
      view.draft=paint.points
    }
    dirty=true
    return
  }
  if(view.aiming){
    view.cursor={x:e.clientX,y:e.clientY}
    dirty=true
  }
  if(!pointer||e.pointerId!==pointer.id)return
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  if(!pointer.moved&&Math.hypot(dx,dy)<4)return
  pointer={x:e.clientX,y:e.clientY,id:e.pointerId,moved:true}
  view.drag(dx,dy);dirty=true
})
field.addEventListener('pointercancel',e=>{
  if(paint&&paint.id===e.pointerId){paint=null;view.clearDraft()}
  pointer=null
})
field.addEventListener('pointerup',e=>{
  if(paint&&paint.id===e.pointerId){
    const active=paint
    paint=null
    view.cursor={x:e.clientX,y:e.clientY}
    const end=view.groundPoint(e.clientX,e.clientY),last=active.points[active.points.length-1]
    if(Math.hypot(end.x-last.x,end.z-last.z)>=.2)active.points.push(end)
    view.draft=active.points
    if(conflict()){target(null);return}
    const {w,land}=game,k=view.aiming
    if(!k||!strokeAim(k)){view.clearDraft();return}
    const action=aimStroke(k,active.points,view.brushRadius,view.brushStrength)
    const problem=invalidTarget(w,land,action)
    if(problem||!cast(w,land,action)){
      hint(problem||'会阻断通路，请另选一处')
      view.clearDraft();dirty=true;return
    }
    view.clearDraft()
    if(!repeat&&!e.shiftKey){
      target(null)
      view.lookAt(action.points[Math.floor(action.points.length/2)],12)
    }
    sound.play('grow');save();dirty=true;return
  }
  if(!pointer||pointer.id!==e.pointerId)return
  const clicked=!pointer.moved
  pointer=null
  if(!clicked)return
  if(document.body.classList.contains('cinema')){command('cinema');return}
  if(view.aiming){
    const {w,land}=game,k=view.aiming
    if(conflict()){target(null);return}
    view.cursor={x:e.clientX,y:e.clientY}
    const {action,point,problem}=view.spellTarget(e.clientX,e.clientY,w,k)
    if(problem||!cast(w,land,action)){hint(problem||('radius' in action?'会阻断通路，请另选一处':'目标已变化，请重新选择'));dirty=true;return}
    if(!repeat&&!e.shiftKey){
      target(null)
      if(k==='bless'||k==='heal'&&Math.hypot(point.x-w.hero.x,point.z-w.hero.z)<1.7)view.focus('follow')
      else view.lookAt(point,k==='rain'||k==='shower'?15:12)
    }
    sound.play(k==='bolt'||k==='rain'?'slash':k==='heal'||k==='bless'?'heal':'grow')
    save();dirty=true;return
  }
  const picked=view.pick(e.clientX,e.clientY,game.w)
  if(!picked)return
  el('hint').hidden=true
  if(picked.target===0){command('oracle');return}
  if(picked.site===0){command('home');return}
  if(picked.target>0)view.watch(picked.target)
  else{
    const site=game.w.sites[picked.site]
    const wait=Math.ceil(site.readyAt-game.w.time)
    view.inspect(picked.site)
    hint(site.seen?game.land.sites[picked.site].name+(wait>0?' · '+wait+' 秒后恢复':''):'洛安还没发现这里')
  }
  sound.play('pick');dirty=true
})
field.addEventListener('wheel',e=>{
  e.preventDefault()
  view.wheel(e.deltaY);dirty=true
},{passive:false})
// 事件音只由真实的模拟事件触发：落雷落地、流星命中、庇护生效、祈祷、劳作敲击与部落警报。
const cues={bolt:false,blessed:-1,motion:'',alarm:false,rain:Array(7).fill(false)}
function cue(w:World,land:Land){
  const d=w.divine,v=w.village,h=w.hero
  const landed=!!d.bolt?.landed
  if(landed&&!cues.bolt)soundscape.play('thunder',undefined,w.time)
  cues.bolt=landed
  if(d.rain){
    const pts=strikes(d.rain)
    for(let i=0;i<pts.length;i++){
      const t=w.time-pts[i].at,now=t>=0&&t<DT*1.5
      if(now&&!cues.rain[i])soundscape.play('impact',undefined,w.time)
      cues.rain[i]=now
    }
  }else cues.rain.fill(false)
  if(d.blessedAt!==cues.blessed){cues.blessed=d.blessedAt;if(d.blessedAt>=0)soundscape.play('bless',undefined,w.time)}
  if(v.motion!==cues.motion){cues.motion=v.motion;if(v.motion==='pray')soundscape.play('bell',undefined,w.time)}
  if(v.motion==='build'||v.motion==='craft'){const k=((w.time-v.since)%.841)/.841;if(k>=.33&&k<.4)soundscape.play('hammer',undefined,w.time)}
  if(h.action==='gather'){const k=((w.time-h.since)%.85)/.85;if(k>=.49&&k<.56)soundscape.play(land.sites[w.site]?.kind==='ore'?'mine':'chop',undefined,w.time)}
  const n=v.npc
  if(n.action==='chop'||n.action==='mine'){const k=((w.time-n.since)%.85)/.85;if(k>=.49&&k<.56)soundscape.play(n.action==='mine'?'mine':'chop',undefined,w.time)}
  const alarm=!!w.tribe&&w.time<w.tribe.alarmUntil
  if(alarm&&!cues.alarm)soundscape.play('horn',undefined,w.time)
  cues.alarm=alarm
}
function advance(steps:number){
  const {w,land,known}=game
  const conversation=w.mind.serial
  for(let n=0;n<steps;n++){
    const h=w.hero,hit=h.hitAt,last=w.log[0],action=h.action
    cognition.boundary(w,land)
    step(w,land)
    chart(known,w.hero)
    if(soundscape.enabled)cue(w,land)
    if(!sound.enabled)continue
    if(hit!==h.hitAt)sound.play('hurt')
    if(w.log[0]!==last)sound.play(w.log[0].text.includes('击败')?'kill':'coin')
    if(action!==h.action){
      if(h.action==='attack')sound.play('slash')
      if(h.action==='gather')sound.play('pick')
      if(h.action==='drink')sound.play('heal')
    }
  }
  if(tab==='oracle'&&conversation!==w.mind.serial)refreshOracle(game,paused,reply)
  cognition.poll(w,land)
}
let settling=0,lastConversation=0,lastScene=0
function draw(dt:number){
  const start=performance.now()
  view.render(game,dt,low)
  update(game,capture?'ok':session.status,paused,view.mode,view.watchId)
  if(view.aiming){
    const k=view.aiming,d=game.w.divine
    const amount=d.creative?'无限星辉':'✦ '+d.light+'　消耗 '+powers[k].cost
    text('aim-hint',(view.aimMessage||(strokeAim(k)?(repeat?'拖动连施 · 右键结束':'按住左键拖动 · 右键取消'):(repeat?'点击连施 · 右键结束':'点击施放 · 右键取消')))+'\n'+amount)
    el('aim-hint').classList.toggle('bad',view.aimInvalid)
  }
  if(probe){
    samples.push(performance.now()-start)
    if(samples.length>1000)samples.shift()
  }
}
function animate(now:number){
  requestAnimationFrame(animate)
  const dt=prev?Math.min(.2,(now-prev)*.001):0
  prev=now
  if(document.hidden)return
  if(dirty)settling=now+1050
  // 神谕期间不接管世界时钟。低频刷新选项，暂停时也能收到异步回话。
  if(now-lastScene>500){
    lastScene=now
    // 环境音跟随镜头所在位置：河流、森林、篝火、城市、夜色与降雨各占一层。
    const {w,land}=game,c=view.aimed,region=regionAt(land,{x:c.x,z:c.z})
    const near=(x:number,z:number,r:number)=>Math.max(0,Math.min(1,1-(Math.hypot(c.x-x,c.z-z)-r)/10))
    const camp=campPoint(land)
    soundscape.scene({
      open:region?.kind==='mountain'||region?.kind==='grass'||region?.kind==='wild'?1:.45,
      river:Math.max(0,Math.min(1,1-(Math.abs(c.x-river(land,c.z))-2)/12)),
      forest:Math.max(near(-34,-19,10),region?.kind==='forest'?1:0),
      fire:Math.max(near(-15.45,4.59,1.5),near(camp.x,camp.z,2)),
      city:near(CITY_CENTER.x,CITY_CENTER.z,6),
      night:1-Math.max(0,Math.min(1,Math.sin(w.time*Math.PI/75+.27)*1.38+.57)),
      rain:w.divine.shower?near(w.divine.shower.x,w.divine.shower.z,5):0
    })
  }
  if(now-lastConversation>200){
    wisdom.tick()
    if(tab==='oracle')refreshOracle(game,paused,reply)
    lastConversation=now
  }
  if(!paused&&(!tab||tab==='oracle')){
    // 单次瞄准时给玩家观察窗口，连续施法和普通观察保留所选倍速。
    acc+=dt*(view.aiming&&!repeat?.3:speed)
    const n=Math.floor(acc/DT)
    if(n){advance(n);acc-=n*DT}
    if(now-lastSave>2000){save();lastSave=now}
  }else if(now>settling)return
  if(!dirty&&now-rendered<1000/(low?20:45)-1)return
  if(probe&&rendered){
    intervals.push(now-rendered)
    if(intervals.length>1000)intervals.shift()
  }
  draw(Math.min(.2,(now-rendered)*.001))
  rendered=now;dirty=false
}
function visible(){
  prev=0;dirty=true
  sound.setHidden(document.hidden)
  soundscape.setHidden(document.hidden)
  provider.setHidden(document.hidden)
  if(document.hidden){
    wisdom.cancelTest()
    cognition.reset()
    save(true)
  }
}
document.addEventListener('visibilitychange',visible)
window.addEventListener('pagehide',()=>save(true))
window.addEventListener('pageshow',visible)
window.addEventListener('resize',()=>dirty=true)
window.addEventListener('storage',e=>{if(!capture&&e.key===KEY){save();dirty=true}})
pause(paused)
save()
if(session.initial&&!conflict())void vault.resume(game)
draw(1)
if(!capture&&wisdom.first)panel('welcome')
if(probe||capture)Object.assign(window,{valley:{
  read:()=>JSON.parse(encode(game)),
  info:()=>({mode:view.mode,paused,speed,low,status:session.status,aiming:view.aiming,brushRadius:view.brushRadius,brushStrength:view.brushStrength,
    calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,
    memory:{...view.renderer.info.memory},samples,intervals,
    audio:{on:sound.enabled,played:soundscape.played,counts:{...soundscape.counts},volume:audioPrefs.volume,ambient:audioPrefs.ambient,events:audioPrefs.events}}),
  screen:(x:number,z:number)=>view.screenPoint({x,z}),
  audio:()=>soundscape.measure(),
  // 仅 capture 模式提供定格推进与取景接口，供回归脚本对任意地点和生灵取证。
  ...(capture?{advance:(n:number)=>{advance(n);draw(1)},
    look:(x:number,z:number,zoom=12)=>{view.lookAt({x,z},zoom);draw(1)},
    watch:(id:number)=>{view.watch(id);draw(1)}}:{})
}})
document.body.dataset.ready='true'
requestAnimationFrame(animate)
