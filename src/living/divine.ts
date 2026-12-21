import type {Actor,World} from './adventure'
import {clearLine,dist,fordSite,insideWorld,isStrokeKind,river,route,setFords,walkable,WORLD,MAX_STROKE_POINTS,strokeRadiusOK,strokeStrengthOK,type Land,type Point,type TerrainStroke,type TerrainUndo} from './map'
import {ask,mood,record,remember,type InputRecord} from './mind'
import {merchantWitness,merchantDetour,pathLength} from './society'
import {villageMiracle,recordDay} from './village-effects'
import {damageTribe} from './tribe'
import {damageCity,bumpFavor,changeRelation,cityNote,CITY_CENTER} from './city'
import {aimStroke,brush,brushError,sculpt,sculptStroke,sizeOK,strokeError,undoTerrain,type Brush} from './earth'
export {aimStroke}
import {editedNear,type Earth} from './map'

export const powers={
  hill:{title:'隆起山丘',cost:2,delay:4,radius:1.5,description:'在空地隆起石丘，行人与动物会绕开陡坡。'},
  pond:{title:'引泉成池',cost:2,delay:4,radius:1.5,description:'挖出一汪浅池，生灵绕行，岸边药花加快再生。'},
  path:{title:'平整土路',cost:1,delay:2,radius:1.5,description:'平缓地面，降低绕路开销，搬运时加快脚步。'},
  restore:{title:'恢复原貌',cost:0,delay:0,radius:1.5,description:'点选一处改造过的陆地，恢复原来地貌。'},
  rain:{title:'流星雨',cost:3,delay:25,radius:4.55,description:'七星坠落，击毁哨营、惊走野兽，草木会起火。'},
  bolt:{title:'落雷',cost:1,delay:6,radius:1.7,description:'雷击一小片区域，敌人受 42 点伤害。'},
  heal:{title:'圣光治疗',cost:1,delay:10,radius:2.5,description:'为范围内受伤的洛安和林鹿恢复 40 点生命。'},
  bless:{title:'星灯庇护',cost:2,delay:40,radius:1.7,description:'点选洛安，24 秒内受到的伤害减半。'},
  shower:{title:'甘霖',cost:2,delay:20,radius:4.5,description:'降雨 12 秒，灭火、恢复林木与花田，补满药圃。'},
  grove:{title:'灵药草地',cost:2,delay:8,radius:2.6,description:'种下可再生的药圃，救治过路伤者。最多三处。'},
  ford:{title:'升起石道',cost:3,delay:3,radius:3,description:'选择河中浅滩，开辟一条长久的过河捷径。'},
  sink:{title:'沉入河底',cost:1,delay:3,radius:3,description:'收回空置石道，行人会重新寻找通路。'},
  forest:{title:'繁茂林地',cost:2,delay:12,radius:2.2,description:'点选林地让树木再生。接下来三轮伐木各多得一份。'},
  vein:{title:'唤醒矿脉',cost:2,delay:12,radius:2.2,description:'点选矿脉让晶石再生。接下来三轮采矿各多得一份。'},
  ridge:{title:'连绵山脉',cost:2,delay:0,radius:1.5,description:'按住左键拖动，连续隆起山脊并叠加高度；陡坡会阻断通行，迫使行人、商路与野兽绕行。'},
  canyon:{title:'深渊裂谷',cost:2,delay:0,radius:1.5,description:'按住左键拖动下切土地，形成裂缝、峡谷与深渊；陡壁阻挡通行，深处低于水位会积水。'},
  smooth:{title:'抚平坡面',cost:1,delay:0,radius:1.5,description:'按住左键拖动，削缓山地与深谷的坡度，让受阻的地形逐渐平缓。'},
  erase:{title:'局部复原',cost:1,delay:0,radius:1.5,description:'按住左键拖动，恢复范围内原本的地面，并清除被覆盖的旧圆笔刷。'},
  undo:{title:'撤销地形',cost:0,delay:0,radius:0,description:'撤回最近一次地形改动；不消耗星辉，可在神力面板直接使用。'}
} as const
export type Power=keyof typeof powers
export type Miracle=Brush|TerrainStroke|{kind:'undo'}|{kind:'bless'}|({kind:'rain'|'bolt'|'heal'|'shower'|'grove'|'forest'|'vein'}&Point)|
  {kind:'ford'|'sink',id:number}|{kind:'creative',enabled:boolean}
export const strokePower=(s:string):s is TerrainStroke['kind']=>isStrokeKind(s)
type Spot=Point&{start:number}
type Rain=Spot&{hits:number,kills:number}
type Event=Point&{kind:Power,time:number,hero:boolean,merchant:boolean,affected:number,kills:number,camp:boolean}
export type Divine={
  light:number,next:number,blessedAt:number,rain:Rain|null,creative:boolean,
  used:Record<Power,number>,revision:number,events:Event[],lastRescue:number,
  heal:Spot|null,bolt:(Spot&{landed:boolean})|null,shower:Spot|null,fires:Spot[],
  groves:(Spot&{charges:number,next:number,regrow:number})[],
  bounties:Record<number,number>,richHero:number,richNpc:number,terrain:Earth[],strokes:TerrainStroke[],undo:TerrainUndo[],
  fords:[number,number,number],sunkAt:[number,number,number],noticed:number,kills:number
}
export const lightCap=8,recharge=15,blessingDuration=24
export const fordNames=['中游','北湾','南滩']
export function newDivine():Divine{
  const used=Object.fromEntries(Object.keys(powers).map(k=>[k,-1])) as Divine['used']
  return {light:lightCap,next:0,blessedAt:-1,rain:null,creative:false,used,revision:0,events:[],lastRescue:-1,
    heal:null,bolt:null,shower:null,fires:[],groves:[],fords:[-1,-1,-1],sunkAt:[-1,-1,-1],noticed:0,kills:0,
    bounties:{},richHero:0,richNpc:0,terrain:[],strokes:[],undo:[]}
}
export function migrateBrush(w:World){
  const d=w.divine
  d.used.hill=d.used.pond=d.used.path=d.used.restore=-1
  d.terrain=[]
}
export function migrateTerrain(w:World){
  const d=w.divine
  d.strokes=[];d.undo=[]
  d.used.ridge=d.used.canyon=d.used.smooth=d.used.erase=d.used.undo=-1
}
/** 仅由旧格式迁移调用，已有神迹、冷却与见证记录原样保留。 */
export function migrateDivine(w:World){
  const d=w.divine
  d.used.forest=d.used.vein=-1
  d.bounties={};d.richHero=d.richNpc=0
}
export function restoreEarth(w:World,l:Land){
  const d=w.divine
  if(!d.bounties||Array.isArray(d.bounties)||typeof d.bounties!=='object')return false
  let mask=0
  for(const [key,n] of Object.entries(d.bounties)){
    const id=Number(key),site=l.sites[id]
    if(String(id)!==key||!site||(site.kind!=='wood'&&site.kind!=='ore')||!Number.isInteger(n)||n<1||n>3)return false
    mask|=1<<id
  }
  return [d.richHero,d.richNpc].every(n=>Number.isInteger(n)&&n>=0&&n<=mask&&!(n&~mask))
}
export function knownBounty(w:World,id:number,forNpc=false){
  return !!((forNpc?w.divine.richNpc:w.divine.richHero)&(1<<id))
}
/** 角色在场完成整轮采集才消耗一次，产出仍受背包容量限制。 */
export function consumeBounty(w:World,id:number){
  const d=w.divine
  if(!d.bounties[id])return 0
  if(--d.bounties[id]===0){
    delete d.bounties[id]
    d.richHero&=~(1<<id)
    d.richNpc&=~(1<<id)
  }
  return 1
}
function noticeBounty(w:World,l:Land){
  const d=w.divine
  for(const key in d.bounties){
    const id=Number(key),site=l.sites[id],bit=1<<id
    if(w.sites[id].readyAt>w.time)continue
    if(!(d.richHero&bit)&&w.hero.hp&&dist(w.hero,site)<4.8){
      d.richHero|=bit
      remember(w,'miracle',site.name+(site.kind==='wood'?'的新枝长得真快，这几趟能多带些木料':'露出了一大簇晶石，值得再来几趟'),5,id)
    }
    if(!(d.richNpc&bit)&&dist(w.village.npc,site)<4.8)d.richNpc|=bit
  }
}
export const blessed=(w:World)=>w.divine.blessedAt>=0&&w.time-w.divine.blessedAt<blessingDuration
export const fordMask=(d:Divine)=>(d.fords[0]>=0?1:0)|(d.fords[1]>=0?2:0)|(d.fords[2]>=0?4:0)
const offsets=[[0,0],[-2.1,1.2],[2.1,-1.2],[0,2.45],[-2.1,-1.2],[2.1,1.2],[0,-2.45]]
export const impactRadius=2.1
const clamp=(x:number,edge:number)=>Math.max(-edge,Math.min(edge,x))
export function strikes(rain:Point&{start:number}){
  return offsets.map(([dx,dz],i)=>({
    x:clamp(rain.x+dx,WORLD.maxX),z:clamp(rain.z+dz,WORLD.maxZ),at:rain.start+1.1+i*.38
  }))
}
const inside=(p:Point)=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&insideWorld(p)
export function cooldown(w:World,k:Power){
  const d=w.divine,t=d.used[k]
  const min=k==='rain'?5:k==='bolt'?1.6:k==='heal'?1.8:k==='shower'?12:k==='bless'?24:0
  return t<0?0:Math.max(0,Math.ceil(t+(d.creative?min:powers[k].delay)-w.time))
}
export function unavailable(w:World,k:Power){
  const d=w.divine
  if(k==='undo'&&!d.undo.length)return '尚无可撤销的地形改动'
  if(k==='bless'&&!w.hero.hp)return '洛安正在等待救援'
  if(k==='ford'&&fordMask(d)===7)return '三处石道均已升起'
  if(k==='sink'&&!fordMask(d))return '尚无石道'
  const left=cooldown(w,k)
  if(left)return left+' 秒后可用'
  const gap=powers[k].cost-d.light
  return !d.creative&&gap>0?'还需 '+gap+' 点星辉':''
}
const quantize=(p:Point)=>({x:Math.round(p.x*100)/100,z:Math.round(p.z*100)/100})
const live=(w:World)=>[w.hero,...w.actors].filter(a=>a.hp>0)
function patchAt(l:Land,k:'forest'|'vein',p:Point){
  return l.sites.find(s=>s.kind===(k==='forest'?'wood':'ore')&&dist(s,p)<=powers[k].radius)
}
export function aimAt(w:World,l:Land,k:Power,p:Point,radius=1.5):Miracle{
  if(k==='undo')return {kind:'undo'}
  if(isStrokeKind(k))return aimStroke(k,[p],radius,2)
  if(brush(k)){
    const e=k==='restore'&&l.earth.find(a=>dist(a,p)<=a.radius)
    return e?{...e,kind:k}:{kind:k,x:Math.round(p.x*2)/2,z:Math.round(p.z*2)/2,radius}
  }
  if(k==='bless')return {kind:k}
  if(k==='ford'||k==='sink'){
    let id=0
    for(let i=1;i<3;i++)if(dist(fordSite(l,i),p)<dist(fordSite(l,id),p))id=i
    return {kind:k,id}
  }
  if(k==='forest'||k==='vein')return {kind:k,...quantize(patchAt(l,k,p)??p)}
  return {kind:k,...quantize(p)}
}
export function centerOf(w:World,l:Land,a:Miracle):Point{
  if('id' in a)return fordSite(l,a.id)
  if('points' in a){
    const n=a.points.length
    return {x:a.points.reduce((sum,p)=>sum+p.x,0)/n,z:a.points.reduce((sum,p)=>sum+p.z,0)/n}
  }
  return 'x' in a?quantize(a):{x:w.hero.x,z:w.hero.z}
}
function plantable(l:Land,p:Point){
  const landmark=(s:Land['sites'][number])=>s.kind==='home'||s.kind==='camp'||s.kind==='ruin'
  return Math.abs(p.x-river(l,p.z))>=3.3&&Math.abs(p.x)<=WORLD.maxX-1&&Math.abs(p.z)<=WORLD.maxZ-1&&
    walkable(l,p.x,p.z)&&!l.sites.some(s=>dist(p,s)<(landmark(s)?2.8:1.6))&&
    !l.sites.filter(landmark).some(s=>dist(p,{x:s.x,z:s.z-2.15})<3)&&
    !l.regions.some(r=>(r.kind==='city'||r.kind==='village')&&dist(p,r)<r.radius*.6)
}
const patients=(w:World,p:Point)=>live(w).filter(a=>(!a.id||a.kind==='deer')&&a.hp<a.maxHp&&dist(a,p)<=powers.heal.radius)
export function invalidTarget(w:World,l:Land,a:Miracle,cursor?:Point){
  if(w.seed!==l.seed)return '世界已改变'
  if(a.kind==='creative')return typeof a.enabled==='boolean'&&w.divine.creative!==a.enabled?'':'模式未变'
  if(typeof a.kind!=='string'||!Object.hasOwn(powers,a.kind))return '未知神力'
  const wait=unavailable(w,a.kind)
  if(wait)return wait
  const d=w.divine
  if(a.kind==='undo')return d.undo.length?'':'没有可撤销的地形改动'
  if(a.kind==='ford'||a.kind==='sink'){
    const id=a.id
    if(!Number.isInteger(id)||id<0||id>2)return '无效浅滩'
    const p=fordSite(l,id)
    if(cursor&&dist(p,cursor)>3.3)return '请选择河中标记'
    if((d.fords[id]>=0)===(a.kind==='ford'))return a.kind==='ford'?'石道已升起':'这里没有石道'
    if(Math.max(d.fords[id],d.sunkAt[id])>w.time-1)return '石道正在变化'
    if(a.kind==='sink'&&[...live(w),w.society.merchant,w.village.npc].some(b=>Math.abs(b.z-p.z)<=1.1&&Math.abs(b.x-p.x)<2.85))
      return '有人正在过河，稍后再试'
    return ''
  }
  if(a.kind==='bless')return cursor&&dist(cursor,w.hero)>powers.bless.radius?'请点选洛安':''
  if(isStrokeKind(a.kind))return strokeError(w,l,a as TerrainStroke)
  if(!('x' in a)||!inside(a))return '请在谷地内施放'
  if(brush(a.kind))return brushError(w,l,a as Brush)
  const p=quantize(a)
  if(a.kind==='forest'||a.kind==='vein'){
    const site=patchAt(l,a.kind,p)
    if(!site)return a.kind==='forest'?'请点选林地标记':'请点选矿脉标记'
    if(d.fires.some(f=>dist(f,site)<1.9))return '火还在烧，请先降雨'
    if(d.bounties[site.id]===3&&w.sites[site.id].readyAt<=w.time)return '这里正值丰收'
  }
  if(a.kind==='grove'){
    if(!plantable(l,p)||editedNear(l,p,1)||w.village.plots.some(q=>dist(q,p)<2.5))return '请在远离建筑和水边的空地种植'
    if(d.groves.some(g=>dist(g,p)<3))return '药圃之间需要留出空地'
  }
  if(a.kind==='heal'&&!patients(w,p).length)return '请点选受伤的洛安或林鹿'
  return ''
}
function log(w:World,text:string){
  w.log.unshift({time:w.time,text})
  w.log.length=Math.min(w.log.length,20)
}
function changeRoad(w:World,l:Land,id:number,raise:boolean){
  const d=w.divine
  d.fords[id]=raise?w.time:-1
  d.sunkAt[id]=raise?-1:w.time
  d.noticed&=~(1<<id)
  setFords(l,fordMask(d))
  // 不更换自主目的地。撤路时还要清理动物的短时追逐、绕行及旧河道上的避让点。
  const h=w.hero,m=w.society.merchant
  if(w.goal&&h.target<0)h.route=route(l,h,w.goal)
  else if(!raise)h.route=[]
  const end=m.route.at(-1)
  if(end)m.route=route(l,m,end)
  const npc=w.village.npc,goal=npc.route.at(-1)
  if(goal)npc.route=route(l,npc,goal)
  if(!raise)for(const a of w.actors){
    if(a.route.length)a.route=route(l,a,a.route.at(-1)!)
  }
}
function observe(w:World,event:Event,text:string,heroLine:string,merchantLine:string){
  const h=w.hero,k=event.kind
  const violent=k==='rain'||k==='bolt'
  const sight=violent?7:5
  if(!event.hero&&h.hp&&dist(h,event)<=sight){
    event.hero=true
    const near=dist(h,event)
    const alarm=violent&&near<3&&!blessed(w)
    if(violent)mood(w,'紧张',alarm?28:20)
    else mood(w,(k==='heal'||k==='bless')?'感激':'惊讶',15)
    remember(w,'miracle',heroLine,5)
    if(alarm)ask(w,'天火落得这么近，我该先撤到安全的地方吗？')
    else if(violent)ask(w,'守护神的力量也能落到谷里……我该离这些天火远一点吗？')
    if(violent&&dist(w.village.npc,event)<=sight)remember(w,'lesson','禾音就在天火边上，我得想想怎样用这股力量',5)
  }
  if(!event.merchant&&dist(w.society.merchant,event)<=sight){
    event.merchant=true
    merchantWitness(w,merchantLine,violent)
  }
  if(text)log(w,text)
}
function restorePlants(w:World,l:Land,p:Point){
  let count=0
  const wet=(q:Point)=>dist(p,q)<=powers.shower.radius
  for(const s of l.sites)if((s.kind==='wood'||s.kind==='herb')&&wet(s)&&w.sites[s.id].readyAt>w.time){
    w.sites[s.id].readyAt=w.time;count++
  }
  const d=w.divine
  for(const g of d.groves)if(wet(g)&&g.charges<3){g.charges=3;g.next=w.time;g.regrow=0;count++}
  const n=d.fires.length
  d.fires=d.fires.filter(f=>!wet(f))
  return count+n-d.fires.length
}
function input(w:World,a:Miracle){
  const plan='points' in a?[String(a.radius),String(a.strength),...a.points.map(p=>p.x+','+p.z)]:
    'id' in a?[String(a.id)]:'enabled' in a?[String(+a.enabled)]:
    'x' in a?[String(quantize(a).x),String(quantize(a).z)]:[]
  if(!('points' in a)&&'radius' in a)plan.push(String(a.radius))
  record(w,{task:'input',actor:'guardian',goal:'miracle-'+a.kind,plan,options:[],message:'',thought:''})
}
function cityWitness(w:World,l:Land,p:Point,kind:string){
  if(!['heal','bless','shower','grove','forest','vein'].includes(kind))return
  if(dist(p,CITY_CENTER)>16)return
  const sees=(test:(a:Actor)=>boolean)=>w.actors.some(a=>a.hp&&test(a)&&dist(a,p)<=7&&clearLine(l,a,p))
  if(sees(a=>a.kind==='guard')){
    const before=w.city.favor.city
    bumpFavor(w,'city',1,'望河城守卫亲眼看见守护神相助')
    if(before===0&&w.city.favor.city>0)cityNote(w,'望河城守卫看见守护神的神迹，对洛安多了几分信任')
  }
  if(sees(a=>a.kind==='neutral')){
    const before=w.city.favor.free
    bumpFavor(w,'free',1,'旅人亲眼看见守护神相助')
    if(before===0&&w.city.favor.free>0)cityNote(w,'城里的旅人看见守护神的神迹，对洛安多了几分信任')
  }
}
export function cast(w:World,l:Land,a:Miracle){
  if(invalidTarget(w,l,a))return false
  const d=w.divine,h=w.hero,k=a.kind
  if(k==='creative'){d.creative=a.enabled;input(w,a);return true}
  const changesTerrain=brush(k)||isStrokeKind(k)||k==='undo'
  const merchant=w.society.merchant
  const oldPath=changesTerrain&&merchant.route.length?pathLength(merchant,merchant.route):0
  if(brush(k)&&!sculpt(w,l,a as Brush))return false
  if(isStrokeKind(k)&&!sculptStroke(w,l,a as TerrainStroke))return false
  if(k==='undo'&&!undoTerrain(w,l))return false
  if(oldPath>0&&merchant.route.length){
    const longer=pathLength(merchant,merchant.route)
    if(longer>oldPath+.4)merchantDetour(w,k==='canyon'?'裂谷':k==='ridge'||k==='hill'?'山脊':'地形变化')
  }
  const p=centerOf(w,l,a)
  const spot={...p,start:w.time}
  const event:Event={...p,kind:k,time:w.time,hero:false,merchant:false,affected:0,kills:0,camp:false}
  d.events.unshift(event)
  // 保护尚在空中的陨石、雷电和持续效果，快速连施不能挤走它们的结算记录。
  if(d.events.length>24){
    for(let i=d.events.length-1;i>0;i--){
      const e=d.events[i],kind=e.kind
      if((kind==='rain'||kind==='bolt'||kind==='heal'||kind==='shower')&&d[kind]?.start===e.time)continue
      d.events.splice(i,1)
      break
    }
  }
  d.revision++
  d.used[k]=w.time
  if(!d.creative&&powers[k].cost){
    if(d.light===lightCap)d.next=w.time+recharge
    d.light-=powers[k].cost
  }
  input(w,a)
  if(k!=='rain'&&k!=='bolt'&&k!=='undo')villageMiracle(w,k,p,powers[k].radius)
  switch(k){
    case 'hill':case 'pond':case 'path':case 'restore':{
      const result={hill:'原野上隆起一座小丘',pond:'草地里涌出一汪泉水',path:'脚下的路平坦了许多',restore:'地面恢复了原样'}[k]
      event.affected=1
      recordDay(w,result)
      observe(w,event,result+'，通行路线已更新','我看见'+result,'这趟要重新认路了，'+result)
      break
    }
    case 'ridge':case 'canyon':case 'smooth':case 'erase':case 'undo':{
      const result={ridge:'大地隆起一道连绵山脊',canyon:'地面裂开一道深谷',smooth:'陡峭的坡面渐渐平缓',erase:'那片土地恢复了原貌',undo:'最近一次改地已经收回'}[k]
      event.affected=1
      recordDay(w,result)
      observe(w,event,result+'，通行路线已更新','我看见'+result,'这趟要重新认路了，'+result)
      break
    }
    case 'forest':case 'vein':{
      const site=patchAt(l,k,p)!
      w.sites[site.id].readyAt=w.time
      d.bounties[site.id]=3
      event.affected=1
      const news=site.name+(k==='forest'?'长出了新林':'冒出了晶簇')
      observe(w,event,news+'，接下来三轮采集增产','我看见'+news,'我看见'+news)
      if(event.hero)d.richHero|=1<<site.id
      noticeBounty(w,l)
      break
    }
    case 'rain':
      d.rain={...spot,hits:0,kills:0}
      log(w,'守护神唤来流星雨，七道星火正在坠落')
      break
    case 'bolt':
      d.bolt={...spot,landed:false}
      log(w,'云层间响起了雷声')
      break
    case 'bless':
      d.blessedAt=w.time
      event.affected=1
      observe(w,event,'星灯庇护 · 洛安 24 秒内受到的伤害减半','守护神为我点亮了护身的星灯','洛安被金色的光围住了')
      break
    case 'heal':{
      d.heal=spot
      const targets=patients(w,p)
      const aided=targets.includes(h),saved=aided&&h.hp<=h.maxHp*.35
      const gain=targets.reduce((sum,b)=>{
        const n=Math.min(40,b.maxHp-b.hp)
        b.hp+=n
        return sum+n
      },0)
      event.affected=targets.length
      observe(w,event,'圣光照亮 '+targets.length+' 个生灵，共恢复 '+Math.round(gain)+' 点生命',
        saved?'我在重伤时被守护神的圣光救下':aided?'一道圣光愈合了我的伤口':'我看见圣光治好了林鹿','我亲眼见过圣光治愈伤口')
      if(saved&&(d.lastRescue<0||w.time-d.lastRescue>=150)){
        d.lastRescue=w.time
        w.mind.trust=Math.min(95,w.mind.trust+4)
        ask(w,'谢谢你救了我。伤口合上了，接下来要更谨慎些吗？')
      }
      break
    }
    case 'grove':
      if(d.groves.length===3)d.groves.shift()
      d.groves.push({...spot,charges:3,next:w.time,regrow:0})
      event.affected=1
      observe(w,event,'一片灵药草地开花了','我看见了能疗伤的灵药花','这条路旁长出了一片灵药')
      break
    case 'shower':
      d.shower=spot
      event.affected=restorePlants(w,l,p)
      observe(w,event,'甘霖降下，浇灭火点或恢复草木共 '+event.affected+' 处','我看到雨水落进了草木间','雨水洗去了路上的尘土')
      break
    case 'ford':case 'sink':{
      const place=fordNames[a.id]
      changeRoad(w,l,a.id,k==='ford')
      event.affected=1
      const news=place+(k==='ford'?'升起了过河石道':'的石道沉入水中')
      observe(w,event,news,'我看见'+news,'我看见'+news)
      if(k==='ford'&&event.hero)d.noticed|=1<<a.id
      break
    }
  }
  if(!['rain','bolt','undo'].includes(k))cityWitness(w,l,p,k)
  return true
}
export function miracleInput(r:InputRecord):Miracle|null{
  const [x,z]=r.plan.map(Number)
  if(r.actor!=='guardian'||r.task!=='input'||r.options.length||r.message||r.thought)return null
  const kind=r.goal.slice(8) as Miracle['kind']
  if(isStrokeKind(kind)){
    if(r.plan.length<3||r.plan.length>MAX_STROKE_POINTS+2)return null
    const radius=Number(r.plan[0]),strength=Number(r.plan[1])
    if(String(radius)!==r.plan[0]||String(strength)!==r.plan[1]||!strokeRadiusOK(radius)||!strokeStrengthOK(strength))return null
    const points:Point[]=[]
    for(const item of r.plan.slice(2)){
      const match=/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(item)
      if(!match)return null
      const px=Number(match[1]),pz=Number(match[2])
      if(!inside({x:px,z:pz})||!Number.isInteger(px*2)||!Number.isInteger(pz*2)||String(px)!==match[1]||String(pz)!==match[2])return null
      points.push({x:px,z:pz})
    }
    return {kind,points,radius,strength}
  }
  if(brush(kind)){
    const radius=Number(r.plan[2])
    return r.plan.length===3&&inside({x,z})&&Number.isInteger(x*2)&&Number.isInteger(z*2)&&sizeOK(radius)&&
      r.plan.every(s=>String(Number(s))===s)?{kind,x,z,radius}:null
  }
  if(kind==='undo'&&!r.plan.length)return {kind}
  if(kind==='bless'&&!r.plan.length)return {kind}
  if(kind==='creative'&&r.plan.length===1&&/^[01]$/.test(r.plan[0]))return {kind,enabled:!!x}
  if((kind==='ford'||kind==='sink')&&r.plan.length===1&&/^[012]$/.test(r.plan[0]))return {kind,id:x}
  if(kind!=='creative'&&kind!=='bless'&&kind!=='ford'&&kind!=='sink'&&Object.hasOwn(powers,kind)&&
    r.plan.length===2&&inside({x,z})&&r.plan.every(n=>String(Math.round(Number(n)*100)/100)===n))return {kind,x,z}
  return null
}
type Hurt=(w:World,a:Actor,power:number)=>void
function hit(w:World,l:Land,p:Point,radius:number,e:Event,damage:Hurt){
  villageMiracle(w,e.kind,p,radius)
  const holy=e.kind==='rain'||e.kind==='bolt'
  if(holy)damageTribe(w,l,p,radius,e.kind==='bolt'?34:20)
  const cityDamage=holy?damageCity(w,p,radius,e.kind==='bolt'?34:20):0
  const nearEnemy=holy&&w.actors.some(a=>a.hp&&a.kind!=='deer'&&(a.kind==='wolf'||a.kind==='goblin'||a.kind==='archer')&&dist(p,a)<=radius)
  for(const a of w.actors){
    if(!a.hp||a.kind==='deer')continue
    const distance=dist(p,a)
    if(distance>radius)continue
    damage(w,a,e.kind==='bolt'?42:distance<=1.2?38:21)
    e.affected++
    if(!a.hp){e.kills++;w.divine.kills++}
  }
  if(holy){
    if(w.actors.some(a=>a.kind==='guard'&&dist(p,a)<=radius))changeRelation(w,'valley','city','hostile','神迹波及望河城守卫')
    if(w.actors.some(a=>a.kind==='neutral'&&dist(p,a)<=radius))changeRelation(w,'valley','free','hostile','神迹波及中立旅人')
    if(cityDamage===0&&nearEnemy&&dist(p,CITY_CENTER)<16){
      bumpFavor(w,'city',1,'洛安在城郊击退威胁');bumpFavor(w,'free',1,'洛安在城郊击退威胁')
    }
  }
}
function ignite(w:World,l:Land,p:Point){
  const d=w.divine
  if((d.shower&&dist(p,d.shower)<=powers.shower.radius)||Math.abs(p.x-river(l,p.z))<2.2||
    l.sites.some(b=>(b.kind==='home'||b.kind==='camp'||b.kind==='ruin')&&(dist(b,p)<2.9||dist({x:b.x,z:b.z-2},p)<3)))return
  d.fires.push({x:p.x,z:p.z,start:w.time})
  if(d.fires.length>7)d.fires.shift()
  for(const s of l.sites)if((s.kind==='wood'||s.kind==='herb')&&dist(s,p)<=1.9)
    w.sites[s.id].readyAt=Math.max(w.sites[s.id].readyAt,w.time+55)
  for(const g of d.groves)if(dist(p,g)<=2.1){g.charges=0;g.regrow=w.time+55}
  for(const a of w.actors)if(a.hp&&(a.kind==='deer'||a.kind==='wolf')&&dist(a,p)<3.2)a.nextAt=0
}
export function fleeFire(w:World,l:Land,a:Actor){
  const fires=w.divine.fires
  if(!fires.length||(a.kind!=='deer'&&a.kind!=='wolf'))return false
  const f=fires.find(b=>dist(b,a)<3.2)
  if(!f)return false
  if(a.target!==-1||!a.route.length||w.time>=a.nextAt){
    a.target=-1
    const direction=Math.atan2(a.z-f.z,a.x-f.x)
    let best=-1
    for(const turn of [0,1,-1,2,-2,Math.PI]){
      const p={x:a.x+4*Math.cos(direction+turn),z:a.z+4*Math.sin(direction+turn)}
      if(!walkable(l,p.x,p.z))continue
      const safe=Math.min(...fires.map(q=>dist(q,p)))-.3*Math.abs(turn)
      if(safe>best){best=safe;a.route=route(l,a,p)}
    }
    a.nextAt=w.time+.8
  }
  return a.route.length>0
}
export function advanceDivine(w:World,l:Land,damage:Hurt){
  const d=w.divine,t=w.time
  noticeBounty(w,l)
  if(d.light<lightCap&&t>=d.next){
    d.light++
    d.next=d.light===lightCap?0:d.next+recharge
  }
  const mask=fordMask(d)
  if(l.fordMask!==mask)setFords(l,mask)
  if((mask&~d.noticed)&&w.hero.hp)for(let i=0;i<3;i++){
    const bit=1<<i
    if((mask&bit)&&!(d.noticed&bit)&&dist(w.hero,fordSite(l,i))<4.5){
      d.noticed|=bit
      remember(w,'miracle','我在'+fordNames[i]+'发现了守护神升起的石道',5)
    }
  }
  if(d.heal&&t-d.heal.start>=1.8)d.heal=null
  if(d.shower&&t-d.shower.start>=12)d.shower=null
  while(d.fires.length&&t-d.fires[0].start>=16)d.fires.shift()
  for(const g of d.groves){
    if(g.regrow&&d.terrain.some(e=>e.kind==='pond'&&dist(e,g)<e.radius+3))g.regrow=Math.max(t,g.regrow-1/60)
    if(g.regrow&&t>=g.regrow){g.charges++;g.regrow=g.charges<3?t+36:0}
    if(t<g.next||!g.charges)continue
    g.next=t+.35
    const a=[w.hero,...w.actors].find(b=>(!b.id||b.kind==='deer')&&b.hp>0&&b.hp<b.maxHp&&dist(b,g)<=2.6)
    if(a){
      a.hp=Math.min(a.maxHp,a.hp+18)
      g.charges--
      g.next=t+4
      if(!g.regrow)g.regrow=t+36
      if(!a.id)remember(w,'miracle','路边的灵药花替我治了伤',5)
      log(w,(a.id?'林鹿':'洛安')+'在药圃中得到了治疗')
    }
  }
  if(d.bolt){
    const b=d.bolt
    if(!b.landed&&t>=b.start+.28){
      const e=d.events.find(a=>a.kind==='bolt')!
      b.landed=true
      hit(w,l,b,powers.bolt.radius,e,damage)
      observe(w,e,e.kills?'落雷击倒 '+e.kills+' 个敌人':'雷声散去，落点没有敌人',
        e.kills?'我看到落雷击倒了敌人':'我看见闪电落在身边','刚才那道雷就在我身边！')
    }
    if(t>=b.start+1.6)d.bolt=null
  }
  const r=d.rain
  if(!r)return
  const paths=strikes(r)
  while(r.hits<paths.length&&t>=paths[r.hits].at){
    const p=paths[r.hits++],e=d.events.find(a=>a.kind==='rain')!
    hit(w,l,p,impactRadius,e,damage)
    // 帐篷在哨营交互点以北。倒塌时沿用原有的废墟、补给和守军再生计时。
    const camp=l.sites[1]
    if(!e.camp&&dist(p,{x:camp.x,z:camp.z-2.15})<=impactRadius&&w.sites[1].readyAt<=t){
      e.camp=true
      w.sites[1].readyAt=t+66
      log(w,'赤旗哨营被陨星击毁，守卫和战利品将在重建后恢复')
    }
    ignite(w,l,p)
    r.kills=e.kills
    observe(w,e,'',e.camp?'我看见陨星击垮了哨营的帐篷':'我看见星火落进谷地，在我身边散开','陨星落在附近，我得留心这条路')
    if(r.hits===paths.length)log(w,r.kills?'流星雨击倒了 '+r.kills+' 个敌人':e.affected?'星火击伤了敌人':'流星雨散去，没有击中敌人')
  }
  if(t>=paths.at(-1)!.at+1.5)d.rain=null
}
export function validDivine(w:World){
  const d=w.divine
  const count=(n:number,max=0xffffffff)=>Number.isInteger(n)&&n>=0&&n<=max
  const stamp=(n:number)=>Number.isFinite(n)&&n>=0&&n<=w.time
  const time=(n:number)=>n===-1||stamp(n)
  const times=(v:number[])=>Array.isArray(v)&&v.length===3&&v.every(time)
  const validSpot=(p:Spot)=>!!p&&inside(p)&&stamp(p.start)
  if(!d||!Array.isArray(d.strokes)||!Array.isArray(d.undo)||!count(d.light,lightCap)||!count(d.kills)||!time(d.blessedAt)||!time(d.lastRescue)||
    typeof d.creative!=='boolean'||!d.used||!count(d.revision)||!times(d.fords)||!times(d.sunkAt)||
    !count(d.noticed,7)||(d.noticed&~fordMask(d))||d.fords.some((t,i)=>t>=0&&d.sunkAt[i]>=0)||
    !Number.isFinite(d.next)||(d.light===lightCap?d.next!==0:d.next<=w.time||d.next>w.time+recharge+.001))return false
  if(!Object.keys(powers).every(k=>time(d.used[k as Power]))||d.blessedAt!==d.used.bless)return false
  if(!Array.isArray(d.groves)||d.groves.length>3||!d.groves.every(g=>validSpot(g)&&count(g.charges,3)&&
    Number.isFinite(g.next)&&g.next>=g.start&&g.next<=w.time+4&&
    (g.charges===3?g.regrow===0:Number.isFinite(g.regrow)&&g.regrow>w.time&&g.regrow<=w.time+55)))return false
  if(!Array.isArray(d.fires)||d.fires.length>7||!d.fires.every(p=>validSpot(p)&&w.time-p.start<16))return false
  if(!Array.isArray(d.events)||d.events.length!==Math.min(24,d.revision)||!d.events.every((e,i)=>
    e&&inside(e)&&stamp(e.time)&&typeof e.kind==='string'&&Object.hasOwn(powers,e.kind)&&count(e.kills,w.actors.length)&&count(e.affected,100)&&
    typeof e.hero==='boolean'&&typeof e.merchant==='boolean'&&typeof e.camp==='boolean'&&
    (!e.camp||e.kind==='rain')&&(!i||e.time<=d.events[i-1].time)))return false
  for(const k of ['rain','heal','bolt','shower'] as const){
    const p=d[k],last=d.used[k],end={rain:1.1+6*.38+1.5,heal:1.8,bolt:1.6,shower:12}[k]
    if(p===null){if(last>=0&&w.time<last+end-1e-8)return false;continue}
    const e=d.events.find(a=>a.kind===k)
    if(!validSpot(p)||p.start!==last||!e||e.time!==last||dist(e,p)>0||w.time>last+end+1e-8)return false
  }
  if(d.bolt&&d.bolt.landed!==(w.time>=d.bolt.start+.28))return false
  const r=d.rain
  return !r||(r.kills===d.events.find(a=>a.kind==='rain')?.kills&&r.hits===strikes(r).filter(p=>w.time>=p.at).length)
}
