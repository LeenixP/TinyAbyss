import { makeLand } from './map'
import { createWorld, step, DT, go, setAuto, equip, upgrade, drink, recall } from './adventure'
import { Sound } from '../engine/sound'
import { restore, encode, chart, KEY, Session, type Loaded } from './save'
import { View } from './view'
import { setup, update, contents, el, text, icon, type Tab } from './hud'

const params=new URLSearchParams(location.search)
const probe=params.has('probe'),capture=params.has('capture')
const local=()=>{try{return localStorage}catch{return null}}
const session=new Session(capture?null:local())
function start():Loaded{
  const seed=capture&&params.has('seed')?Number(params.get('seed'))>>>0:42
  const land=makeLand(seed)
  return {land,w:createWorld(land),known:Array(384).fill(0)}
}
let game=session.initial??start()
chart(game.known,game.w.hero)
setup()
const sound=new Sound()
const view=new View(game.land,game.w.hero)
const dialog=document.querySelector('dialog')!
const file=el('file') as HTMLInputElement
let speed=1,low=false,paused=capture,tab:Tab|null=null
const preference=KEY+'.display'
if(!capture)try{
  const settings=JSON.parse(local()?.getItem(preference)??'null')
  if(settings?.low===true)low=true
  if([1,2,4].includes(settings?.speed))speed=settings.speed
  text('speed',speed+'×')
}catch{/* 偏好损坏时仍能继续当前冒险。 */}
let prev=0,rendered=0,lastSave=0,acc=0,dirty=true,hintTimer=0
const samples:number[]=[],intervals:number[]=[]
function hint(msg:string){
  text('hint',msg);el('hint').hidden=false
  clearTimeout(hintTimer)
  hintTimer=window.setTimeout(()=>el('hint').hidden=true,2100)
}
function save(){
  if(!capture)session.save(game)
  if(session.status==='conflict')pause(true)
}
function pause(state:boolean){
  paused=state
  el('pause').innerHTML=icon(paused?'play':'pause')
  el('pause').setAttribute('aria-pressed',String(paused))
  dirty=true
}
function panel(name:Tab){
  const changed=name!==tab
  tab=name
  contents(name,game,low,sound.enabled,session.status)
  if(!dialog.open)dialog.showModal()
  if(changed)dialog.scrollTop=0
}
function close(){
  dialog.close()
  tab=null
  prev=0;dirty=true
}
function destination(site:number){
  el('hint').hidden=true
  go(game.w,game.land,game.land.sites[site],site)
  close()
  view.focus('follow')
}
function command(key:string){
  const {w,land}=game
  sound.play('click')
  if(key.startsWith('to-')) destination(Number(key.slice(3)))
  else if(key.startsWith('watch-')){view.watch(Number(key.slice(6)));close()}
  else switch(key){
    case 'settings':case 'plan':case 'home':case 'pack':case 'log':panel(key);break
    case 'close':close();break
    case 'pause':pause(!paused);break
    case 'speed':speed=speed===1?2:speed===2?4:1;text('speed',speed+'×');break
    case 'auto':setAuto(w,!w.auto);hint(w.auto?'自主冒险已开启':w.manual?'执行完指令后驻留':'驻留待命 · 点击地面移动');break
    case 'recall':case 'return':recall(w,land);view.focus('follow');close();break
    case 'atlas':view.focus(view.mode==='atlas'?'follow':'atlas');break
    case 'hero':case 'portrait':view.focus('follow');break
    case 'locate':case 'showhome':view.focus('home');close();break
    case 'audio':sound.setEnabled(!sound.enabled);sound.play('coin');break
    case 'low':low=!low;break
    case 'drink':if(drink(w)){sound.play('heal');close()}break
    case 'build':if(upgrade(w)){sound.play('grow');view.focus('home');close();hint('扩建完成 · 行囊增加两格')}break
    case 'safe':case 'balanced':case 'bold':w.stance=key;break
    case 'bow':case 'sword':if(equip(w,key))sound.play('pick');break
    case 'import':file.click();break
    case 'export':{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([encode(game)],{type:'application/json'}))
      a.download='松灯谷-'+w.seed+'-'+Math.floor(w.time)+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),3000)
      break
    }
  }
  if(!capture&&(key==='speed'||key==='low'))try{
    local()?.setItem(preference,JSON.stringify({low,speed}))
  }catch{/* 存储受限时偏好仅在本次有效。 */}
  dirty=true
  save()
  if(tab)panel(tab)
}
document.addEventListener('click',event=>{
  const target=event.target as Element
  const button=target.closest('button')
  if(button)command(button.id)
  if(target===dialog){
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
    if(source.size>400000)throw new Error()
    next=restore(await source.text())
  }catch{alert('存档格式或内容无效，已保留当前世界。');return}
  if(!confirm('用种子 '+next.w.seed+' 的存档替换当前世界？'))return
  if(!capture&&!session.save(next,true)&&session.status==='conflict'){
    pause(true);alert('另一窗口已保存，请重新加载。');return
  }
  game=next
  view.replace(game.land,game.w.hero)
  acc=0;close();hint('已恢复松灯谷')
})
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||dialog.open)return
  if(e.code==='Space'){e.preventDefault();command('pause')}
  if(e.code==='KeyM')command('atlas')
  if(e.code==='KeyF')command('hero')
})
const field=el('field')
let pointer:{x:number,y:number,id:number,moved:boolean}|null=null
field.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointer)return
  field.setPointerCapture(e.pointerId)
  pointer={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false}
})
field.addEventListener('pointermove',e=>{
  if(!pointer||e.pointerId!==pointer.id)return
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  if(!pointer.moved&&Math.hypot(dx,dy)<4)return
  pointer={x:e.clientX,y:e.clientY,id:e.pointerId,moved:true}
  view.drag(dx,dy);dirty=true
})
field.addEventListener('pointercancel',()=>pointer=null)
field.addEventListener('pointerup',e=>{
  if(!pointer||pointer.id!==e.pointerId)return
  const clicked=!pointer.moved
  pointer=null
  if(!clicked)return
  const picked=view.pick(e.clientX,e.clientY,game.w)
  if(!picked||!game.w.hero.hp)return
  if(game.w.actors[picked.target-1]?.kind==='deer'){
    view.watch(picked.target);dirty=true;return
  }
  el('hint').hidden=true
  go(game.w,game.land,picked.p,picked.site,picked.target)
  if(view.mode==='atlas'||view.mode==='home'||view.mode==='watch')view.focus('follow')
  sound.play('pick');dirty=true;save()
})
field.addEventListener('wheel',e=>{
  e.preventDefault()
  view.wheel(e.deltaY);dirty=true
},{passive:false})
function advance(steps:number){
  const {w,land,known}=game
  for(let n=0;n<steps;n++){
    const h=w.hero,hit=h.hitAt,last=w.log[0],action=h.action
    step(w,land)
    chart(known,w.hero)
    if(!sound.enabled)continue
    if(hit!==h.hitAt)sound.play('hurt')
    if(w.log[0]!==last)sound.play(w.log[0].text.includes('击败')?'kill':'coin')
    if(action!==h.action){
      if(h.action==='attack')sound.play('slash')
      if(h.action==='gather')sound.play('pick')
      if(h.action==='drink')sound.play('heal')
    }
  }
}
let settling=0
function draw(dt:number){
  const start=performance.now()
  view.render(game,dt,low)
  update(game,capture?'ok':session.status,paused,view.mode,view.watchId)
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
  if(!paused&&!dialog.open){
    acc+=dt*speed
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
  if(document.hidden)save()
}
document.addEventListener('visibilitychange',visible)
window.addEventListener('pagehide',save)
window.addEventListener('pageshow',visible)
window.addEventListener('resize',()=>dirty=true)
window.addEventListener('storage',e=>{if(!capture&&e.key===KEY){save();dirty=true}})
pause(paused)
save()
draw(1)
if(probe||capture)Object.assign(window,{valley:{
  read:()=>JSON.parse(encode(game)),
  info:()=>({mode:view.mode,paused,speed,low,status:session.status,
    calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles,
    memory:{...view.renderer.info.memory},samples,intervals}),
  ...(capture?{advance:(n:number)=>{advance(n);draw(1)}}:{})
}})
document.body.dataset.ready='true'
requestAnimationFrame(animate)
