import { touches } from '../game/duel'
import { newVillage } from './village-effects'
import type { Village } from './village-types'
import { syncPlots } from './village-land'
import { syncEarth } from './earth'
import { consumeBounty } from './divine'
import { farmer } from './farmer'
import { needs, pauseJob, villageStep, lookout } from './village'
import { stockCapacity } from './village-plan'
import { clearLine, dist, LEGACY_BOUNDS, nearestLand, route, siteYield, walkable, type Land, type Point } from './map'
import {newTribe,aliveMembers,campPoint,facilityPoint,detectRadius,FACILITY_NAMES,TRIBE_FACILITIES,TRIBE_GUARDS,TRIBE_NODES,TRIBE_PATROL,TRIBE_SLOTS,TRIBE_CAMP_SITE,tribeCaps,tribeCrisis,tribeIsMember,tribeRoleName,tribeRoleOf,type TribeState} from './tribe'
import {newCity,CITY_FACILITIES,CITY_FACILITY_NAMES,cityPoint,qimuPoint,cityFacilityPoint,cityCaps,cityHousing,qimuDemand,guardPostOf,guardName,guardIsMember,neutralIsMember,neutralRoleOf,neutralRoleName,relationBetween,changeRelation,bumpFavor,cityNote,CITY_CENTER,type CityState} from './city'

import { createSociety, stockLimit, type Society } from './society'
import { createChronicle, type Chronicle } from './chronicle'
import { advanceDivine, blessed, fleeFire, newDivine, type Divine } from './divine'
import { ask, building, decide, discovered, finish, injured, newMind, observeRoad, remember, riskThreshold, upkeep, type Mind } from './mind'
import { choose,homecoming,prepare,returnHome,socialStep,wayfarer } from './expedition'

export const DT=1/30
export const LEGACY_ACTOR_COUNT=13
export type Actor=Point & {
  id:number,kind:'hero'|'wolf'|'deer'|'goblin'|'archer'|'guard'|'neutral',facing:number,hp:number,maxHp:number,
  action:'idle'|'walk'|'run'|'attack'|'shoot'|'gather'|'rest'|'down'|'drink',
  since:number,hitAt:number,aim:Point,target:number,spawn:Point,route:Point[],coolAt:number,respawnAt:number,nextAt:number,
  carry?:'food'|'wood'|'ore'|'goods'|null
}
export type Weapon='sword'|'bow'
export type Stock={wood:number,ore:number,herb:number,gold:number}
export type World={
  seed:number,time:number,hero:Actor,actors:Actor[],level:number,village:Village,
  sites:{seen:boolean,readyAt:number}[],arrows:(Point & {from:Point,to:Point,owner:number})[],rng:number,
  mind:Mind,society:Society,chronicle:Chronicle,divine:Divine,tribe:TribeState,city:CityState,stance:'safe'|'bold'|'balanced',weapon:Weapon,bow:boolean,rank:number,xp:number,
  bag:Stock,stock:Stock,trips:number,kills:number,falls:number,goal:Point|null,site:number,
  intent:string,log:{time:number,text:string}[],restUntil:number
}

const stats={
  hero:{hp:100,speed:2.65,sight:3.8,power:13,name:'英雄'},
  wolf:{hp:28,speed:3.25,sight:5.6,power:9,name:'灰狼'},
  deer:{hp:16,speed:2.85,sight:4,power:0,name:'林鹿'},
  goblin:{hp:36,speed:2.55,sight:4.8,power:12,name:'哥布林'},
  archer:{hp:28,speed:2.4,sight:6,power:15,name:'弓手'},
  guard:{hp:42,speed:2.4,sight:5.8,power:11,name:'城卫'},
  neutral:{hp:30,speed:2.45,sight:5,power:7,name:'旅人'}
}
const point=({x,z}:Point)=>({x,z})
function chance(w:World){
  w.rng=(Math.imul(w.rng,1664525)+1013904223)>>>0
  return w.rng/4294967296
}
function actor(id:number,kind:Actor['kind'],p:Point):Actor {
  return {id,kind,...point(p),spawn:point(p),hp:stats[kind].hp,maxHp:stats[kind].hp,
    facing:1.2,action:'idle',since:0,hitAt:-10,aim:point(p),target:-1,route:[],coolAt:0,respawnAt:0,nextAt:id*.06}
}
const empty=():Stock=>({wood:0,ore:0,herb:0,gold:0})
export function createWorld(l:Land):World {
  syncPlots(l,[])
  syncEarth(l,[],[])
  const [home,camp,ruin]=l.sites
  const forest=l.sites.find(s=>s.kind==='wood' && s.x<0)!
  const w:World={seed:l.seed,time:0,hero:actor(0,'hero',home),actors:[],level:1,village:newVillage(l.seed),
    sites:l.sites.map(s=>({seen:dist(s,home)<5,readyAt:0})),arrows:[],rng:l.seed,
    mind:newMind(l.seed),society:createSociety(l),chronicle:createChronicle(),divine:newDivine(),tribe:newTribe(l),city:newCity(),
    stance:'balanced',weapon:'sword',bow:false,rank:1,xp:0,bag:empty(),stock:empty(),
    trips:0,kills:0,falls:0,goal:null,site:-1,intent:'在炉火边整装',log:[],restUntil:1.5}
  const add=(kind:Actor['kind'],x:number,z:number)=>{
    const pos=route(l,home,{x,z}).at(-1)
    if(pos) w.actors.push(actor(w.actors.length+1,kind,pos))
  }
  add('deer',forest.x,forest.z+1)
  add('wolf',forest.x+3,forest.z+1)
  add('deer',-12,-8)
  add('wolf',-5,-8)
  add('deer',-5,8)
  add('goblin',-4,1)
  add('goblin',camp.x,camp.z+1)
  add('archer',camp.x+2,camp.z)
  add('wolf',camp.x-4,camp.z+1)
  add('archer',ruin.x-2,ruin.z)
  add('goblin',ruin.x,ruin.z+1)
  add('deer',9,-6)
  add('wolf',6,-5)
  // 外层区域生态与旧谷角色顺序隔离：追加在 13 名旧角色之后，各自围绕出生地活动。
  add('deer',-35.5,-18);add('deer',-32,-20);add('wolf',-36,-16)
  add('deer',-34,17);add('deer',-30,19)
  add('deer',12,-25.9)
  add('wolf',27,-13);add('deer',29,-16)
  add('wolf',23,1);add('goblin',28,-1);add('archer',31,-2)
  add('goblin',34,-4);add('archer',37,-6)
  add('archer',33,21);add('goblin',37,23)
  // 黑牙部落的固定职业槽位；旧档按版本迁移补齐。
  add('goblin',33,-4);add('goblin',32,-2);add('goblin',36,-2)
  add('archer',38,-3);add('goblin',37,-8);add('goblin',31,-7)
  // 望河城三名守卫与七类中立单位；id 与 city.ts 固定槽位对应。
  add('guard',28.2,13.8);add('guard',32,16.2);add('guard',30.4,14.5)
  add('neutral',28.2,13.1);add('neutral',29.4,14.9);add('neutral',26,16.2);add('neutral',26.2,14.2)
  add('neutral',36.5,9);add('neutral',-32.5,1);add('neutral',33.3,10.3)
  return w
}

const unit=(w:World,id:number)=>id===0?w.hero:w.actors[id-1]
function note(w:World,text:string){
  w.log.unshift({time:w.time,text})
  if(w.log.length>20) w.log.pop()
}
function act(w:World,a:Actor,k:Actor['action']){
  if(a.action!==k){a.action=k;a.since=w.time}
}
function clearGoal(w:World){
  w.site=-1
  w.goal=null
  w.hero.route=[]
}
export function cost(w:World):Stock|null {
  return w.level<3?building(w)!.cost:null
}
const keys=['wood','ore','herb','gold'] as const
export function upgrade(w:World){
  const c=cost(w)
  if(!w.hero.hp||dist(w.hero,w.hero.spawn)>2.5||!c || keys.some(k=>w.stock[k]<c[k])) return false
  for(const k of keys) w.stock[k]-=c[k]
  w.level++
  note(w,'营火更旺了，背包扩至 '+capacity(w)+' 格')
  return true
}
export function equip(w:World,weapon:Weapon){
  if(weapon==='bow'&&!w.bow) return false
  if(w.weapon!==weapon){
    if(['shoot','attack'].includes(w.hero.action)) act(w,w.hero,'idle')
    w.weapon=weapon
  }
  return true
}
export function drink(w:World){
  const h=w.hero
  if(!h.hp || h.hp===h.maxHp || h.action==='drink' || !w.bag.herb&&!w.stock.herb) return false
  const source=w.bag.herb?w.bag:w.stock
  source.herb--
  act(w,h,'drink')
  h.hp=Math.min(h.maxHp,h.hp+(w.society.built.alchemy?48:32))
  w.intent='用草药包扎'
  return true
}
export const capacity=(w:World)=>2+w.level*2
export const load=(w:World)=>w.bag.wood+w.bag.ore+w.bag.herb
function gain(w:World,xp:number){
  if(w.rank>=6) return
  w.xp+=xp
  if(w.xp>=w.rank*10){
    w.xp-=w.rank*10
    w.rank++
    if(w.rank===6) w.xp=0
    w.hero.maxHp+=4
    if(w.hero.hp>0) w.hero.hp+=4
    note(w,'升至 '+w.rank+' 级，体力与攻击提高')
  }
}

function advance(w:World,a:Actor,speed:number,run:boolean){
  const p=a.route[0]
  if(!p){act(w,a,'idle');return}
  const d=dist(a,p)
  if(d>.001) a.facing=Math.atan2(p.x-a.x,p.z-a.z)
  act(w,a,run?'run':'walk')
  if(d<=speed*DT){
    a.x=p.x
    a.z=p.z
    a.route.shift()
  }else{
    a.x+=(p.x-a.x)*speed*DT/d
    a.z+=(p.z-a.z)*speed*DT/d
  }
}
function pursue(w:World,l:Land,a:Actor,p:Point,speed:number){
  if(!a.route.length || w.time>=a.nextAt){
    a.route=clearLine(l,a,p)?[point(p)]:route(l,a,p)
    a.nextAt=w.time+.33
  }
  advance(w,a,speed,true)
}
function offset(a:Point,b:Point,d:number):Point {
  const f=d/(dist(a,b)||1)
  return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f}
}
const inLegacyBounds=(p:Point)=>p.x>=LEGACY_BOUNDS.minX&&p.x<=LEGACY_BOUNDS.maxX&&p.z>=LEGACY_BOUNDS.minZ&&p.z<=LEGACY_BOUNDS.maxZ
const zoneOf=(a:Actor)=>a.id===0?(inLegacyBounds(a)?'valley':'outer'):(inLegacyBounds(a.spawn)?'valley':'outer')
const factionOf=(a:Actor):'valley'|'city'|'tribe'|'free'|null=>{
  if(a.id===0)return 'valley'
  if(tribeIsMember(a.id))return 'tribe'
  if(a.kind==='guard')return 'city'
  if(a.kind==='neutral')return 'free'
  return null
}
function hostile(a:Actor,b:Actor,w?:World){
  if(a===b || !b.hp) return false
  if(a.kind==='neutral'&&neutralRoleOf(a.id)==='hunter'&&b.kind==='deer')return true
  const fa=factionOf(a),fb=factionOf(b)
  if(fa==='city'||fb==='city'||fa==='free'||fb==='free'){
    if(fa&&fb){
      if(fa===fb)return false
      if((fa==='city'&&fb==='free')||(fa==='free'&&fb==='city'))return false
      if(fa==='valley'||fb==='valley'){
        const other=(fa==='valley'?fb:fa) as 'city'|'free'
        return w?relationBetween(w,other,'valley')==='hostile':false
      }
      if(fa==='tribe'||fb==='tribe'){
        const other=(fa==='tribe'?fb:fa) as 'city'|'free'
        return w?relationBetween(w,other,'tribe')==='hostile':other==='city'
      }
      return fa!==fb
    }
    const other=fa?b:a
    if(other.id>0&&zoneOf(a)!==zoneOf(b))return false
    if(other.kind==='wolf')return true
    if(other.kind==='deer')return false
    if(other.kind==='goblin'||other.kind==='archer')return true
    return false
  }
  // 旧谷生态与外层生态各自结算；英雄亲自走出旧谷后才会与外围生灵为敌。
  if(zoneOf(a)!==zoneOf(b))return false
  if(a.kind==='wolf') return b.kind!=='wolf'
  if(a.kind==='deer') return b.kind==='wolf'
  if(b.kind==='deer') return false
  return !a.id || !b.id || b.kind==='wolf'
}

function harm(w:World,a:Actor,b:Actor){
  let power=stats[a.kind].power
  if(!a.id) power+=w.rank-1+(w.society.built.forge?3:0)
  if(!b.id&&w.society.ward>0){
    w.society.ward--
    power=Math.max(1,power-7)
  }
  if(!b.id && w.weapon==='sword') power-=3
  if(!b.id && blessed(w))power=Math.ceil(power/2)
  applyDamage(w,b,power,a)
}
// 世界伤害与普通攻击共享死亡、在途箭及再生规则，神迹不代领英雄战利品。
function applyDamage(w:World,b:Actor,power:number,a?:Actor){
  if(!b.hp)return
  if(a&&!a.id&&w.city){
    if(b.kind==='guard')changeRelation(w,'valley','city','hostile','洛安袭击望河城守卫')
    else if(b.kind==='neutral')changeRelation(w,'valley','free','hostile','洛安袭击中立旅人')
  }
  if(a&&tribeIsMember(a.id)&&b.kind==='neutral')changeRelation(w,'tribe','free','hostile','黑牙部落袭击旅人')
  if(a&&!a.id&&w.tribe&&tribeIsMember(b.id)&&w.tribe.facilities.palisade>15)power=Math.max(1,power-2)
  b.hp=Math.max(0,b.hp-Math.max(1,power))
  b.hitAt=w.time
  if(b.hp) return
  act(w,b,'down')
  b.route=[]
  b.target=-1
  b.respawnAt=w.time+(b.id?(b.id>LEGACY_ACTOR_COUNT?23+regionRoll(b.id,Math.round(w.time*30),7)*22:23+chance(w)*22):2)
  if(w.city){
    if(a&&a.kind==='neutral'&&neutralRoleOf(a.id)==='hunter'&&b.kind==='deer'){
      const caps=cityCaps(w.city),add=Math.min(2,Math.max(0,caps.food-w.city.food))
      if(add>0){w.city.food+=add;w.city.deliveries++}
      note(w,'猎人 青羽 把猎物送回了望河城')
    }
    if(a&&(a.kind==='guard'||a.kind==='neutral')&&(b.kind==='wolf'||b.kind==='goblin'||b.kind==='archer'||tribeIsMember(b.id)))w.city.incidents++
    if(b.kind==='guard'||b.kind==='neutral'){
      w.city.alert=Math.min(100,w.city.alert+22);w.city.alarmUntil=Math.max(w.city.alarmUntil,w.time+14)
      if(a){w.city.threatAt=w.time;w.city.threatX=a.x;w.city.threatZ=a.z}
    }
    if(a&&!a.id&&(b.kind==='wolf'||b.kind==='goblin'||b.kind==='archer')&&dist(b,CITY_CENTER)<16){
      bumpFavor(w,'city',1,'洛安在城郊击退威胁');bumpFavor(w,'free',1,'洛安在城郊击退威胁')
    }
  }
  if(w.tribe&&tribeIsMember(b.id)){
    b.carry=null
    w.tribe.deaths++
    w.tribe.alert=Math.min(100,w.tribe.alert+25)
    w.tribe.threatAt=w.time
    w.tribe.alarmUntil=Math.max(w.tribe.alarmUntil,w.time+14)
    note(w,'黑牙部落的'+tribeRoleName(b.id)+'倒下了')
  }
  if(!b.id){
    w.falls++
    clearGoal(w)
    for(const key of keys) w.bag[key]=Math.floor(w.bag[key]/2)
    note(w,'负伤倒下，遗失半包行囊')
    w.intent='负伤 · 等待救援'
  }else if(!a)return
  else if(!a.id){
    w.kills++
    const n=1+Math.floor(chance(w)*3)
    w.bag.gold+=n
    note(w,'击败'+stats[b.kind].name+' · 金币 +'+n)
    gain(w,4)
  }else{
    note(w,stats[a.kind].name+'猎杀了'+stats[b.kind].name)
    if(a.kind==='wolf') a.hp=Math.min(a.maxHp,a.hp+10)
  }
}

function strike(w:World,l:Land,a:Actor){
  const t=w.time-a.since,b=unit(w,a.target)
  const shot=a.action==='shoot'
  const impact=shot?.63:.36
  // 锁定在起手时，发箭后只向瞄点飞行。近战也允许对手在命中前跑出范围。
  if(t>=impact && t-DT<impact){
    if(shot){
      const from=offset(a,a.aim,Math.min(.66,dist(a,a.aim)))
      if(clearLine(l,a,from)) w.arrows.push({...from,from,to:point(a.aim),owner:a.id})
    }else if(b?.hp && dist(a,b)<1.74 && dist(a.aim,b)<1.6 && clearLine(l,a,b)) harm(w,a,b)
  }
  if(t>=(shot?.96:.72)) act(w,a,'idle')
}
function flight(w:World,l:Land,all:Actor[]){
  for(let i=w.arrows.length-1;i>=0;i--){
    const p=w.arrows[i],source=unit(w,p.owner)
    const d=dist(p,p.to),n=d<=10*DT?p.to:offset(p,p.to,10*DT)
    const blocked=!clearLine(l,p,n)
    const hit=!blocked && all.find(b=>hostile(source,b,w) && touches(p,n,b,.44))
    if(hit) harm(w,source,hit)
    if(blocked||hit||d<=10*DT) w.arrows.splice(i,1)
    else Object.assign(p,n)
  }
}
function fight(w:World,l:Land,a:Actor,b:Actor){
  const ranged=a.kind==='archer'||(!a.id&&w.weapon==='bow')
  const d=dist(a,b),shot=ranged && d>1.45
  if(a.target!==b.id) a.route=[]
  a.target=b.id
  // 只在弓装未出手时避开已锁定的箭线，不打断正在释放的攻击。
  if(!a.id && shot && b.action==='shoot' && b.target===0 && w.time-b.since<.56 &&
      touches(b,b.aim,a,.76)){
    const dx=b.aim.x-b.x,dz=b.aim.z-b.z,span=Math.hypot(dx,dz)
    if(span>1) for(const sign of [1,-1]){
      const side={x:a.x-sign*dz/span*.9,z:a.z+sign*dx/span*.9}
      if(!clearLine(l,a,side) || w.actors.some(o=>o.hp&&dist(o,side)<.86)) continue
      a.route=[side]
      a.nextAt=0
      advance(w,a,3.5,true)
      w.intent='侧步避开飞箭'
      return
    }
  }
  // 弓手只在搭箭期间退步。接敌者可以趁其后摇逼近，贴身后改用短刃。
  if(a.kind==='archer' && d>1.35 && d<3 && w.time<a.coolAt){
    const back=offset(a,b,-.6)
    if(clearLine(l,a,back)){
      a.route=[back]
      advance(w,a,2.1,true)
      return
    }
  }
  if(!a.id) w.intent=(shot?'瞄准':d>1.4?'追击':'迎战')+stats[b.kind].name
  if(d>(shot?5.7:1.35) || !clearLine(l,a,b)){
    pursue(w,l,a,b,a.id?stats[a.kind].speed:3.5)
    return
  }
  a.route=[]
  a.facing=Math.atan2(b.x-a.x,b.z-a.z)
  if(w.time>=a.coolAt){
    a.aim=point(b)
    act(w,a,shot?'shoot':'attack')
    a.coolAt=w.time+(a.id?(shot?1.65:1.16):(shot?1.06:.8))
  }else act(w,a,'idle')
}
function regionRoll(id:number,tick:number,salt:number){
  let h=(Math.imul(id+0x9e3779b9,0x85ebca6b)^Math.imul(tick+salt*17,0xc2b2ae35))>>>0
  h^=h>>>16;h=Math.imul(h,0x7feb352d)>>>0;h^=h>>>15;h=Math.imul(h,0x846ca68b)>>>0;h^=h>>>16
  return (h>>>0)/4294967296
}
function wild(w:World,l:Land,all:Actor[],a:Actor,rng?:()=>number){
  const cfg=stats[a.kind],deer=a.kind==='deer',rand=rng??(()=>chance(w))
  if(fleeFire(w,l,a)){advance(w,a,cfg.speed,true);return}
  const hurt=a.kind==='goblin' && a.hp<=10
  const fromSpawn=dist(a,a.spawn)
  // 脱战后整段回防，防止在追击边界每帧转向。
  const last=a.route.at(-1)
  const leash=fromSpawn>8.5 || (fromSpawn>.2 && a.target<0 && last && dist(last,a.spawn)<.01)
  const sight=cfg.sight+(a.kind==='wolf'?(w.mind.lightUntil>w.time?-2.4:w.time%150>95?1.5:0):0)
  let prey:Actor|undefined,nearest=sight
  if(!leash&&!hurt) for(const b of all){
    if(!hostile(a,b,w)||!b.id&&dist(b,b.spawn)<3) continue
    const d=dist(a,b)
    if(d<nearest && clearLine(l,a,b)){prey=b;nearest=d}
  }
  if(prey&&!deer){
    fight(w,l,a,prey)
    return
  }
  if(a.target>=0){a.target=-1;a.route=[]}
  const legacy=inLegacyBounds(a.spawn),inLegacy=inLegacyBounds
  const confines=legacy?LEGACY_BOUNDS:undefined
  if(prey){
    if(!a.route.length||a.nextAt<=w.time){
      a.route=route(l,a,offset(a,prey,-4),confines)
      a.nextAt=w.time+.56
    }
    advance(w,a,cfg.speed,true)
    return
  }
  if(leash||hurt){
    if(fromSpawn>.2) pursue(w,l,a,a.spawn,cfg.speed)
    else{
      act(w,a,'idle')
      // 留出撤离或收完一轮资源的窗口，避免退到原地立即回满再冲锋。
      if(w.time-a.hitAt>6) a.hp=a.maxHp
    }
    return
  }
  if(!a.route.length && w.time>=a.nextAt){
    const theta=rand()*Math.PI*2,r=1+rand()*4
    const p={x:a.spawn.x+Math.sin(theta)*r,z:a.spawn.z+Math.cos(theta)*r}
    if((!legacy||inLegacy(p))&&walkable(l,p.x,p.z)) a.route=route(l,a,p,confines)
    a.nextAt=w.time+2+rand()*4
  }
  advance(w,a,1.28,false)
}

const endsNear=(path:Point[],p:Point)=>!!path.length&&dist(path[path.length-1],p)<1.5
function tribeNode(l:Land,camp:Point,kind:'food'|'wood'|'ore',id:number){
  const nodes=TRIBE_NODES.filter(n=>n.kind===kind),n=nodes[id%nodes.length]
  return nearestLand(l,{x:camp.x+n.dx,z:camp.z+n.dz})
}
function gatherTargets(t:TribeState,members:number){
  const caps=tribeCaps(t)
  return {
    food:Math.max(members*2+2,Math.floor(caps.food*.72)),
    wood:Math.max(6,Math.floor(caps.wood*.72)),
    ore:Math.max(3,Math.floor(caps.ore*.72))
  }
}
function chooseGather(w:World,a:Actor,t:TribeState):'food'|'wood'|'ore'|null{
  const members=aliveMembers(w).length,targets=gatherTargets(t,members),crisis=tribeCrisis(w)
  const urgent=t.food<Math.max(4,members*1.5)?2.6:1
  const list:[('food'|'wood'|'ore'),number][]=[
    ['food',(targets.food-t.food)*urgent*(a.id===33?.85:1.08)*(crisis?1.35:1)],
    ['wood',(targets.wood-t.wood)*(a.id===33?1.15:.9)*(crisis&&t.wood<6?1.6:1)],
    ['ore',(targets.ore-t.ore)*(a.id===34?.8:1)*(crisis&&t.ore<2?1.4:1)]
  ]
  const best=list.filter(x=>x[1]>0).sort((x,y)=>y[1]-x[1])[0]
  return best?best[0]:null
}
function depositGather(w:World,a:Actor){
  const t=w.tribe,caps=tribeCaps(t),kind=a.carry
  let add=0
  if(kind==='food')add=Math.min(2,Math.max(0,caps.food-t.food))
  else if(kind==='wood')add=Math.min(2,Math.max(0,caps.wood-t.wood))
  else if(kind==='ore')add=Math.min(1,Math.max(0,caps.ore-t.ore))
  else return
  if(kind==='food')t.food+=add
  else if(kind==='wood')t.wood+=add
  else t.ore+=add
  if(add>0)t.gathered++
  a.carry=null
}
function tribeTurn(w:World,l:Land){
  const t=w.tribe
  if(!t||t.collapsed)return
  const camp=campPoint(l),members=aliveMembers(w)
  if(!members.length){t.collapsed=true;t.alert=0;t.alarmUntil=-1;note(w,'黑牙部落最后一名成员倒下，营地溃散');return}
  const caps=tribeCaps(t)
  t.food=Math.min(t.food,caps.food);t.wood=Math.min(t.wood,caps.wood);t.ore=Math.min(t.ore,caps.ore)
  // 营地也会在风雨里缓慢损耗，首领和采集者持续维护，储备不会只进不出。
  const wear=Math.floor(w.time/210)
  if(wear!==Math.floor((w.time-DT)/210)){
    const kind=TRIBE_FACILITIES[(wear*3+w.seed)%TRIBE_FACILITIES.length]
    const amount=2+(wear+w.seed)%3
    if(t.facilities[kind]>62)t.facilities[kind]=Math.max(0,t.facilities[kind]-amount)
  }
  if(w.time>=t.nextMeal){
    t.nextMeal=w.time+75
    if(t.food>=members.length)t.food-=members.length
    else{
      const short=members.length-t.food,had=t.food>0
      t.food=0
      note(w,'黑牙部落断粮，成员开始衰弱')
      if(had)note(w,'黑牙部落断粮，陷入资源危机')
      for(const a of members.slice(0,short))applyDamage(w,a,6)
    }
  }
  const all=[w.hero,...w.actors]
  let spotted:Actor|undefined,best=Infinity
  const detect=detectRadius(t)
  for(const b of all){
    if(!b.hp||tribeIsMember(b.id))continue
    const attacking=b.target>=0&&tribeIsMember(b.target)
    if(!attacking&&!members.some(m=>hostile(m,b,w)))continue
    const dc=dist(b,camp)
    if(dc>detect+8&&!attacking)continue
    let seen=dc<detect
    if(!seen)for(const m of members){
      if(!hostile(m,b,w)&&!attacking)continue
      const d=dist(m,b)
      if((d<5.8||(attacking&&d<12&&dc<detect+8))&&clearLine(l,m,b)){seen=true;break}
    }
    if(seen){
      const score=dc-(attacking?5:0)
      if(score<best){best=score;spotted=b}
    }
  }
  if(spotted){
    const fresh=w.time>=t.alarmUntil
    t.alert=Math.min(100,t.alert+38)
    t.threatAt=w.time
    t.alarmUntil=Math.max(t.alarmUntil,w.time+16)
    t.threatX=spotted.x;t.threatZ=spotted.z
    if(fresh)note(w,'黑牙部落发现了入侵者，号角声在营地间回荡')
  }else if(w.time>=t.alarmUntil&&t.alert>0){
    const before=t.alert
    t.alert=Math.max(0,t.alert-5*DT)
    if(before>0&&t.alert===0)t.repels++
  }
  const alive=aliveMembers(w)
  if(w.time>=t.nextSpawn&&alive.length<TRIBE_SLOTS.length&&t.facilities.hut>20&&t.food>=5&&t.wood>=4){
    const dead=TRIBE_SLOTS.map(slot=>({slot,actor:w.actors.find(a=>a.id===slot.id)})).filter(x=>x.actor&&!x.actor.hp)
    if(dead.length){
      const count=(role:string)=>alive.filter(a=>tribeRoleOf(a.id)===role).length
      const pick=dead.find(x=>x.slot.role==='gatherer'&&count('gatherer')===0)
        ??dead.find(x=>x.slot.role==='warrior'&&count('warrior')<2)
        ??dead.find(x=>x.slot.role==='archer'&&count('archer')<1)
        ??dead[0]
      const a=pick.actor as Actor
      Object.assign(a,actor(a.id,a.kind,a.spawn),{since:w.time,hitAt:-10,respawnAt:0,coolAt:0,nextAt:w.time+.2,carry:null})
      const p=nearestLand(l,{x:camp.x+((a.id%3)-1)*.8,z:camp.z+((a.id%2)?.7:-.7)})
      a.x=p.x;a.z=p.z;a.action='idle';a.target=-1;a.route=[]
      t.food-=5;t.wood-=4;t.nextSpawn=w.time+28;t.spawned++
      note(w,'黑牙部落用储备补入一名'+tribeRoleName(a.id))
    }
  }
}
function tribeActor(w:World,l:Land,all:Actor[],a:Actor){
  const t=w.tribe
  if(t.collapsed)return
  const role=tribeRoleOf(a.id)??'warrior',camp=campPoint(l),home=nearestLand(l,camp)
  if(a.hp<=a.maxHp*.34){
    if(dist(a,home)>1.8){
      if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,home)){a.route=route(l,a,home);a.nextAt=w.time+1.5}
      advance(w,a,2.5,true);return
    }
    a.route=[];a.target=-1;act(w,a,'idle')
    if(w.time>=a.nextAt&&t.food>=1&&a.hp<a.maxHp){t.food--;a.hp=Math.min(a.maxHp,a.hp+14);a.nextAt=w.time+4}
    return
  }
  const alarm=w.time<t.alarmUntil
  if(role==='gatherer'){
    if(alarm){
      if(a.carry){
        const store=nearestLand(l,facilityPoint(l,'store'))
        if(dist(a,store)<=1.8){depositGather(w,a);a.route=[];act(w,a,'idle');return}
        if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,store)){a.route=route(l,a,store);a.nextAt=w.time+1.2}
        advance(w,a,2.5,true);return
      }
      if(dist(a,home)>2){
        if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,home)){a.route=route(l,a,home);a.nextAt=w.time+1.5}
        advance(w,a,2.6,true);return
      }
      a.route=[];act(w,a,'idle');return
    }
    if(a.carry){
      const store=nearestLand(l,facilityPoint(l,'store'))
      if(dist(a,store)<=1.8){depositGather(w,a);a.route=[];a.nextAt=w.time+.3;act(w,a,'idle');return}
      if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,store)){a.route=route(l,a,store);a.nextAt=w.time+1.4}
      advance(w,a,2.2,true);return
    }
    const kind=chooseGather(w,a,t)
    if(!kind){
      if(dist(a,home)>2.2){
        if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,home)){a.route=route(l,a,home);a.nextAt=w.time+1.5}
        advance(w,a,2.1,false);return
      }
      a.route=[];if(a.action!=='idle')act(w,a,'idle');return
    }
    const node=tribeNode(l,camp,kind,a.id)
    if(dist(a,node)>1.7){
      if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,node)){a.route=route(l,a,node);a.nextAt=w.time+2.2}
      advance(w,a,2.1,false);return
    }
    a.route=[];a.target=-1
    if(a.action!=='idle')act(w,a,'idle')
    if(w.time-a.since>=2.6){a.carry=kind;a.nextAt=w.time+.1;act(w,a,'walk')}
    return
  }
  if(role==='chief'&&!alarm){
    const crisis=tribeCrisis(w),rank=(k:string)=>k==='hut'?0:k==='store'?1:k==='palisade'?2:3
    const critical=(x:{k:string,hp:number})=>x.k==='hut'&&x.hp<=35?0:x.k==='store'&&x.hp<=35?1:2
    const damaged=TRIBE_FACILITIES.map(k=>({k,hp:t.facilities[k]})).filter(x=>x.hp<100).sort((x,y)=>{
      if(crisis){
        const d=critical(x)-critical(y)
        if(d)return d
        const r=rank(x.k)-rank(y.k)
        if(r)return r
      }
      return x.hp-y.hp
    })[0]
    if(damaged){
      const cost=damaged.k==='watch'?{wood:2,ore:1}:{wood:2,ore:0}
      if(t.wood>=cost.wood&&t.ore>=cost.ore){
        const pt=nearestLand(l,facilityPoint(l,damaged.k))
        if(dist(a,pt)>1.8){
          if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,pt)){a.route=route(l,a,pt);a.nextAt=w.time+1.6}
          advance(w,a,2.1,false);return
        }
        a.route=[];a.target=-1;act(w,a,'idle')
        if(w.time-a.since>=2.4){
          t.wood-=cost.wood;t.ore-=cost.ore
          t.facilities[damaged.k]=Math.min(100,t.facilities[damaged.k]+22)
          t.repairs++
          if(t.facilities[damaged.k]>=100)note(w,'黑牙部落修好了'+FACILITY_NAMES[damaged.k])
          act(w,a,'walk');a.nextAt=w.time+1
        }
        return
      }
    }
  }
  if(alarm){
    let prey:Actor|undefined,best=Infinity
    for(const b of all){
      if(!b.hp||tribeIsMember(b.id)||!hostile(a,b,w))continue
      if(dist(b,camp)>16)continue
      const d=dist(a,b),range=role==='archer'?7.5:9.5
      if(d<range&&d<best&&clearLine(l,a,b)){prey=b;best=d}
    }
    if(prey){fight(w,l,a,prey);return}
    if(a.target>=0){a.target=-1;a.route=[]}
    const threat=nearestLand(l,{x:t.threatX,z:t.threatZ})
    if(dist(a,threat)>2.2){
      if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,threat)){a.route=route(l,a,threat);a.nextAt=w.time+1.1}
      advance(w,a,2.3,true);return
    }
    a.route=[];act(w,a,'idle');return
  }
  if(a.target>=0){a.target=-1;a.route=[]}
  const points=role==='patroller'?TRIBE_PATROL:TRIBE_GUARDS,period=role==='patroller'?12:9
  const off=points[Math.floor((w.time+a.id*3.1)/period)%points.length]
  const target=nearestLand(l,{x:camp.x+off.dx,z:camp.z+off.dz})
  if(dist(a,target)>1.5){
    if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,target)){a.route=route(l,a,target);a.nextAt=w.time+2.6}
    advance(w,a,role==='patroller'?1.9:1.5,false)
  }else{a.route=[];act(w,a,'idle')}
}

function cityHomePoint(w:World,l:Land,person:{home:'city'|'qimu'}){
  return nearestLand(l,person.home==='city'?cityPoint():qimuPoint())
}
function personOf(w:World,a:Actor){
  return w.city.people.find(p=>p.id===a.id)!
}
function moveToTarget(w:World,l:Land,a:Actor,target:Point,speed:number,run:boolean,reach:number){
  if(dist(a,target)<=reach){a.route=[];return true}
  if(!a.route.length||a.nextAt<=w.time||!endsNear(a.route,target)){a.route=route(l,a,target);a.nextAt=w.time+2.2}
  advance(w,a,speed,run)
  return false
}
function cityTurn(w:World,l:Land){
  const t=w.city
  if(!t)return
  const caps=cityCaps(t)
  t.food=Math.min(t.food,caps.food);t.wood=Math.min(t.wood,caps.wood);t.ore=Math.min(t.ore,caps.ore)
  t.goods=Math.min(t.goods,caps.goods);t.coins=Math.min(t.coins,caps.coins)
  for(const p of t.people){
    p.hunger=Math.min(100,p.hunger+DT*(p.role==='adventurer'||p.role==='hunter'?.27:.34))
    p.fear=Math.max(0,p.fear-DT*.55)
  }
  // 风雨按种子与时序缓慢侵蚀设施，工匠会按需维护，避免城市长期停在初始耐久。
  const wear=Math.floor(w.time/150)
  if(wear!==Math.floor((w.time-DT)/150)){
    const kind=CITY_FACILITIES[(wear*5+w.seed*3)%CITY_FACILITIES.length]
    const amount=2+(wear+w.seed)%3
    const before=t.facilities[kind]
    if(before>68){
      t.facilities[kind]=Math.max(0,before-amount)
      if(before>=80&&t.facilities[kind]<80)cityNote(w,'风雨侵蚀了望河城的'+CITY_FACILITY_NAMES[kind]+'，需要工匠修缮')
    }
  }
  if(w.time>=t.nextMeal){
    t.nextMeal=w.time+60
    const full=caps.food-t.food<=1
    if(t.food>=t.citizens){
      t.food-=t.citizens
      const cap=cityHousing(t)
      if(t.citizens<cap&&t.facilities.houses>=92&&t.facilities.granary>=90&&full&&t.food>=2){
        t.citizens++
        cityNote(w,'望河城修好民居和粮仓，新住户迁入，人口增至 '+t.citizens)
      }
    }else{
      t.food=0;t.alert=Math.min(100,t.alert+12)
      t.citizens=Math.max(3,t.citizens-1)
      const mover=t.people.find(p=>p.home==='city'&&p.role!=='trader')
      if(mover){mover.home='qimu';t.migrations++;cityNote(w,neutralRoleName(mover.id)+'因望河城口粮紧张迁往栖木集')}
      else cityNote(w,'望河城口粮告急')
    }
    // 栖木集自己也要吃饭、消耗货物；省下的货物换成金币，形成小集镇的循环。
    if(t.qimu.food>1)t.qimu.food--
    if(t.qimu.goods>2){t.qimu.goods--;t.qimu.coins=Math.min(999,t.qimu.coins+1)}
    if(t.qimu.coins>20)t.qimu.coins=Math.max(20,t.qimu.coins-4)
  }
  if(w.time>=t.nextWork){
    t.nextWork=w.time+35
    if(t.facilities.fields>30&&t.food<caps.food)t.food=Math.min(caps.food,t.food+4)
    if(t.facilities.workshop>25&&t.wood>=1&&t.ore>=1&&t.goods<caps.goods){t.wood--;t.ore--;t.goods=Math.min(caps.goods,t.goods+2)}
    // 市场摊位缴税，并把多余货物卖给过路商队，换回金币支撑补员与向栖木集采购。
    if(t.facilities.market>20&&t.coins<caps.coins)t.coins=Math.min(caps.coins,t.coins+1)
    if(t.facilities.market>20&&t.goods>=Math.max(4,Math.floor(caps.goods*.4))&&t.coins<caps.coins){
      t.goods--;t.coins=Math.min(caps.coins,t.coins+2)
    }
    if(t.qimu.food<24)t.qimu.food=Math.min(24,t.qimu.food+2)
    if(t.qimu.wood<24)t.qimu.wood=Math.min(24,t.qimu.wood+2)
    if(t.qimu.coins<24)t.qimu.coins=Math.min(24,t.qimu.coins+1)
  }
  if(w.time>=t.alarmUntil&&t.alert>0)t.alert=Math.max(0,t.alert-4*DT)
  if(w.time>=t.nextGuard){
    const dead=w.actors.find(a=>guardIsMember(a.id)&&!a.hp)
    if(dead&&t.facilities.keep>20&&t.food>=4&&t.coins>=2){
      const p=nearestLand(l,{x:cityPoint().x-3.6,z:cityPoint().z+.6})
      Object.assign(dead,actor(dead.id,dead.kind,dead.spawn),{since:w.time,hitAt:-10,respawnAt:0,coolAt:0,nextAt:w.time+.2,carry:null})
      dead.x=p.x;dead.z=p.z;dead.action='idle';dead.target=-1;dead.route=[]
      t.food-=4;t.coins-=2;t.nextGuard=w.time+30
      cityNote(w,'望河城用储备补入一名'+guardName(dead.id))
    }
  }
  if(w.time>=t.nextArrival){
    const dead=w.actors.find(a=>neutralIsMember(a.id)&&!a.hp)
    if(dead&&t.facilities.keep>20&&t.food>=3&&t.coins>=1&&t.citizens>3){
      const p=nearestLand(l,{x:cityPoint().x-4.2,z:cityPoint().z+((dead.id%3)-1)*.8})
      const person=t.people.find(x=>x.id===dead.id)
      if(person){person.home='city';person.hunger=10;person.fear=0;person.carry=0;person.carryKind=null}
      Object.assign(dead,actor(dead.id,dead.kind,dead.spawn),{since:w.time,hitAt:-10,respawnAt:0,coolAt:0,nextAt:w.time+.2,carry:null})
      dead.x=p.x;dead.z=p.z;dead.action='idle';dead.target=-1;dead.route=[]
      t.food-=3;t.coins-=1;t.nextArrival=w.time+70;t.migrations++
      cityNote(w,'新旅人来到望河城：'+neutralRoleName(dead.id))
    }
  }
}
function guardActor(w:World,l:Land,all:Actor[],a:Actor){
  const t=w.city
  if(!t)return
  const c=cityPoint(),home=nearestLand(l,{x:c.x-3.1,z:c.z+.5})
  if(a.hp<=a.maxHp*.34){
    if(moveToTarget(w,l,a,home,2.6,true,1.8)){
      a.route=[];a.target=-1;act(w,a,'idle')
      if(w.time>=a.nextAt&&t.food>=1&&a.hp<a.maxHp){t.food--;a.hp=Math.min(a.maxHp,a.hp+14);a.nextAt=w.time+4}
    }
    return
  }
  const post=guardPostOf(a.id)??'gate',range=post==='tower'?8.6:6.6
  let prey:Actor|undefined,best=Infinity
  for(const b of all){
    if(!b.hp||guardIsMember(b.id)||neutralIsMember(b.id))continue
    if(!hostile(a,b,w))continue
    const dc=dist(b,c),d=dist(a,b)
    if(dc>16&&d>range)continue
    if(d<=range&&d<best&&clearLine(l,a,b)){prey=b;best=d}
  }
  if(prey){
    const fresh=w.time>=t.alarmUntil
    t.alert=Math.min(100,t.alert+28);t.threatAt=w.time;t.alarmUntil=Math.max(t.alarmUntil,w.time+14)
    t.threatX=prey.x;t.threatZ=prey.z
    if(fresh)cityNote(w,'望河城守卫发现了入侵者，钟声响起')
    fight(w,l,a,prey);return
  }
  if(w.time<t.alarmUntil){
    if(a.target>=0){a.target=-1;a.route=[]}
    const threat=nearestLand(l,{x:t.threatX,z:t.threatZ})
    if(dist(threat,c)<16){if(moveToTarget(w,l,a,threat,2.3,true,2.2))act(w,a,'idle')}
    else{a.route=[];act(w,a,'idle')}
    return
  }
  if(a.target>=0){a.target=-1;a.route=[]}
  const spots=post==='gate'?[[-4.2,.1],[-3.6,.9],[-2.7,.1]]:
    post==='tower'?[[0,3.5],[1.2,3.1],[-1.2,3.1],[0,3.5]]:
    [[-1.7,1.3],[-.4,-.2],[-2.2,-.8],[.4,1.2]]
  const period=post==='tower'?8:9,off=spots[Math.floor((w.time+a.id*2.3)/period)%spots.length]
  const target=nearestLand(l,{x:c.x+off[0],z:c.z+off[1]})
  if(moveToTarget(w,l,a,target,1.7,false,1.2)){a.route=[];act(w,a,'idle')}
}
function neutralActor(w:World,l:Land,all:Actor[],a:Actor){
  const t=w.city
  if(!t)return
  const p=personOf(w,a),role=neutralRoleOf(a.id)
  if(!p||!role)return
  const c=cityPoint(),home=cityHomePoint(w,l,p)
  if(p.hunger>=60){
    let ate=false
    if(p.home==='city'&&t.food>=1){t.food--;ate=true}
    else if(p.home==='qimu'&&t.qimu.food>=1){t.qimu.food--;ate=true}
    else if(p.carryKind==='food'&&p.carry>0){p.carry--;ate=true}
    if(ate)p.hunger=0
  }
  if(a.hp<=a.maxHp*.34){
    if(moveToTarget(w,l,a,home,2.8,true,1.8)){
      a.route=[];a.target=-1;act(w,a,'idle')
      if(w.time>=a.nextAt){
        const source=p.home==='city'?t:t.qimu
        if(source.food>=1){source.food--;a.hp=Math.min(a.maxHp,a.hp+12);a.nextAt=w.time+5}
      }
    }
    return
  }
  if(w.time>=a.nextAt){
    let ally:Actor|undefined,best=Infinity
    for(const b of all){
      if(b===a||!b.hp||!neutralIsMember(b.id)||b.hp>=b.maxHp*.55)continue
      const d=dist(a,b)
      if(d<3.2&&d<best){best=d;ally=b}
    }
    if(ally){
      let paid=false
      if(p.home==='city'&&t.food>=2){t.food--;paid=true}
      else if(p.home==='qimu'&&t.qimu.food>=2){t.qimu.food--;paid=true}
      else if(p.carryKind==='food'&&p.carry>0){p.carry--;paid=true}
      if(paid){
        ally.hp=Math.min(ally.maxHp,ally.hp+12);t.aids++;a.nextAt=w.time+9;a.route=[];a.target=-1;act(w,a,'idle')
        cityNote(w,neutralRoleName(a.id)+'为'+neutralRoleName(ally.id)+'包扎了伤口')
        return
      }
    }
  }
  const combatant=role==='adventurer'||role==='hunter'
  if(!combatant){
    let danger:Actor|undefined
    for(const b of all){
      if(!b.hp||neutralIsMember(b.id)||guardIsMember(b.id))continue
      if(hostile(a,b,w)&&dist(a,b)<5.6){danger=b;break}
    }
    if(danger){
      if(p.fear<25)p.fear=30
      p.fear=Math.min(100,p.fear+8*DT)
      const safe=nearestLand(l,p.home==='city'?cityPoint():qimuPoint())
      if(moveToTarget(w,l,a,safe,2.9,true,1.6)){a.route=[];a.target=-1;act(w,a,'idle')}
      return
    }
  }
  if(combatant){
    let prey:Actor|undefined,best=Infinity
    const range=role==='adventurer'?7:6.5
    const huntDeer=role==='hunter'&&t.food<cityCaps(t).food-2
    for(const b of all){
      if(!b.hp||neutralIsMember(b.id)||guardIsMember(b.id))continue
      if(!hostile(a,b,w))continue
      if(b.kind==='deer'&&!huntDeer)continue
      const d=dist(a,b)
      if(d<range&&d<best&&clearLine(l,a,b)){prey=b;best=d}
    }
    if(prey){fight(w,l,a,prey);return}
    if(a.target>=0){a.target=-1;a.route=[]}
    if(role==='adventurer'){
      const trader=w.actors.find(x=>x.id===38&&x.hp>0)
      if(t.escortUntil<=w.time&&trader&&dist(a,trader)<3.6){
        const tp=personOf(w,trader)
        if(tp.carry>0){t.escortUntil=w.time+25;t.escorts++;cityNote(w,'独立冒险者 砾风 护送旅行商人 陇沙上路')}
      }
      if(t.escortUntil>w.time&&trader){
        if(moveToTarget(w,l,a,trader,2.55,true,2.1))act(w,a,'idle')
        return
      }
    }
  }
  if(role==='trader'){
    const market=nearestLand(l,cityFacilityPoint('market')),qp=nearestLand(l,qimuPoint())
    const caps=cityCaps(t),target=qimuDemand(w.seed)
    const woodTarget=Math.min(12,Math.max(6,Math.floor(caps.wood*.6)))
    const foodTarget=Math.max(10,Math.min(caps.food-5,Math.floor(caps.food*.55)))
    const needGoods=t.qimu.goods<target&&t.goods>=2
    const needWood=t.wood<woodTarget-1&&t.qimu.wood>4
    const needFood=t.food<foodTarget-3&&t.qimu.food>6
    if(p.carry>0){
      const goodsCarry=p.carryKind==='goods'
      const dest=goodsCarry?qp:market
      if(!moveToTarget(w,l,a,dest,2.3,false,1.8))return
      if(goodsCarry){
        const add=Math.min(p.carry,Math.max(0,16-t.qimu.goods))
        t.qimu.goods+=add
        const pay=Math.min(t.qimu.coins,add*2)
        t.qimu.coins-=pay;t.coins=Math.min(caps.coins,t.coins+pay)
        if(add>0)t.trades++
        p.carry=0;p.carryKind=null
      }else if(p.carryKind==='food'||p.carryKind==='wood'){
        const add=p.carryKind==='food'?Math.min(p.carry,Math.max(0,caps.food-t.food)):Math.min(p.carry,Math.max(0,caps.wood-t.wood))
        if(p.carryKind==='food')t.food+=add
        else t.wood+=add
        const pay=Math.min(t.coins,add)
        t.coins-=pay;t.qimu.coins=Math.min(999,t.qimu.coins+pay)
        if(add>0){t.trades++;t.deliveries++}
        p.carry=0;p.carryKind=null
      }else{p.carry=0;p.carryKind=null}
      a.nextAt=w.time+.2
      return
    }
    // 空手时只做有货可运的下一程；城内木料见底时优先补木，其余按栖木集缺口与粮需安排。
    const urgentWood=needWood&&t.wood<=3
    if(needGoods&&!urgentWood){
      if(!moveToTarget(w,l,a,market,2.15,false,1.8))return
      a.route=[];a.target=-1
      const take=Math.min(2,t.goods-1)
      if(take>0){t.goods-=take;p.carry=take;p.carryKind='goods';a.nextAt=w.time+.2}
      else act(w,a,'idle')
      return
    }
    if(needWood||needFood){
      if(!moveToTarget(w,l,a,qp,2.15,false,1.8))return
      a.route=[];a.target=-1
      const kind=needWood?'wood':'food'
      const have=kind==='wood'?t.qimu.wood:t.qimu.food
      const room=kind==='wood'?Math.max(0,woodTarget-t.wood):Math.max(0,foodTarget-t.food)
      const take=Math.min(kind==='wood'?3:2,room,Math.max(0,have-3))
      if(take>0){if(kind==='wood')t.qimu.wood-=take;else t.qimu.food-=take;p.carry=take;p.carryKind=kind;a.nextAt=w.time+.2}
      else act(w,a,'idle')
      return
    }
    if(needGoods){
      if(!moveToTarget(w,l,a,market,2.15,false,1.8))return
      a.route=[];a.target=-1
      const take=Math.min(2,t.goods-1)
      if(take>0){t.goods-=take;p.carry=take;p.carryKind='goods';a.nextAt=w.time+.2}
      else act(w,a,'idle')
      return
    }
    a.route=[];a.target=-1
    if(a.action!=='idle')act(w,a,'idle')
    return
  }
  if(role==='farmer'){
    const homeCity=p.home==='city'
    const field=nearestLand(l,homeCity?cityFacilityPoint('fields'):{x:qimuPoint().x+2.4,z:qimuPoint().z+1.2})
    const caps=cityCaps(t)
    if(p.carry>0){
      const dest=nearestLand(l,homeCity?cityFacilityPoint('granary'):qimuPoint())
      if(!moveToTarget(w,l,a,dest,2.15,true,1.8))return
      if(homeCity){
        if(t.facilities.fields>20&&t.food<caps.food){const add=Math.min(p.carry,caps.food-t.food);t.food+=add;if(add>0)t.deliveries++}
      }else t.qimu.food=Math.min(24,t.qimu.food+p.carry)
      p.carry=0;p.carryKind=null;return
    }
    const need=homeCity?t.facilities.fields>20&&t.food<caps.food-1:t.qimu.food<18
    if(!need){
      const rest=nearestLand(l,homeCity?cityFacilityPoint('granary'):qimuPoint())
      if(!moveToTarget(w,l,a,rest,1.8,false,1.6))return
      a.route=[];if(a.action!=='idle')act(w,a,'idle');return
    }
    if(!moveToTarget(w,l,a,field,2.05,false,1.7))return
    a.route=[];a.target=-1;if(a.action!=='idle')act(w,a,'idle')
    if(w.time-a.since>=2.6){p.carry=2;p.carryKind='food';a.nextAt=w.time+.1;act(w,a,'walk')}
    return
  }
  if(role==='miner'){
    const node=nearestLand(l,{x:c.x+5,z:c.z-5}),caps=cityCaps(t)
    if(p.carry>0){
      const dest=nearestLand(l,cityFacilityPoint('granary'))
      if(!moveToTarget(w,l,a,dest,2.15,true,1.8))return
      const add=Math.min(p.carry,caps.ore-t.ore)
      if(add>0){t.ore+=add;t.deliveries++}
      p.carry=0;p.carryKind=null;return
    }
    if(t.ore>=caps.ore-1){
      const rest=nearestLand(l,cityFacilityPoint('granary'))
      if(!moveToTarget(w,l,a,rest,1.8,false,1.6))return
      a.route=[];if(a.action!=='idle')act(w,a,'idle');return
    }
    if(!moveToTarget(w,l,a,node,2.05,false,1.7))return
    a.route=[];a.target=-1;if(a.action!=='idle')act(w,a,'idle')
    if(w.time-a.since>=2.8){p.carry=1;p.carryKind='ore';a.nextAt=w.time+.1;act(w,a,'walk')}
    return
  }
  if(role==='artisan'){
    const caps=cityCaps(t)
    const damaged=CITY_FACILITIES.map(k=>({k,hp:t.facilities[k]})).filter(x=>x.hp<80).sort((x,y)=>x.hp-y.hp)[0]
    const care=damaged??CITY_FACILITIES.map(k=>({k,hp:t.facilities[k]})).filter(x=>x.hp<100&&t.wood>=(x.k==='workshop'?4:3)&&
      t.ore>=(x.k==='tower'||x.k==='workshop'||x.k==='keep'?1:0)).sort((x,y)=>x.hp-y.hp)[0]
    if(care){
      const ore=care.k==='tower'||care.k==='workshop'||care.k==='keep'?1:0
      if(t.wood>=2&&t.ore>=ore){
        const pt=nearestLand(l,cityFacilityPoint(care.k))
        if(!moveToTarget(w,l,a,pt,2.15,false,1.8))return
        a.route=[];a.target=-1;if(a.action!=='idle')act(w,a,'idle')
        if(w.time-a.since>=2.4){
          const before=t.facilities[care.k]
          t.wood-=2;t.ore-=ore;t.facilities[care.k]=Math.min(100,before+(damaged?20:8));t.repairs++
          if(t.facilities[care.k]>=100&&before<100)cityNote(w,'工匠 木岚 修缮了望河城的'+CITY_FACILITY_NAMES[care.k])
          act(w,a,'walk');a.nextAt=w.time+1
        }
        return
      }
    }
    const ws=nearestLand(l,cityFacilityPoint('workshop'))
    if(!moveToTarget(w,l,a,ws,2.05,false,1.7))return
    a.route=[];a.target=-1;if(a.action!=='idle')act(w,a,'idle')
    if(w.time-a.since>=2.4){
      // 只有备足修缮余量才顺手开工坊制货，避免把维修木料提前耗尽。
      if(!damaged&&t.facilities.workshop>20&&t.wood>=5&&t.ore>=3&&t.goods<=caps.goods-2){
        const add=Math.min(2,caps.goods-t.goods)
        t.wood--;t.ore--;t.goods+=add;t.deliveries++
      }
      act(w,a,'walk');a.nextAt=w.time+1
    }
    return
  }
  // 冒险者/猎人无目标时巡游；流浪者按口粮与住房在望河城与栖木集之间迁居。
  if(role==='wanderer'){
    const qp=nearestLand(l,qimuPoint()),gate=nearestLand(l,{x:c.x-4.8,z:c.z+.6})
    const caps=cityCaps(t)
    if(p.home==='city'&&(t.citizens<=4||t.food<4)){
      p.home='qimu';t.migrations++;cityNote(w,'流浪者 云舟 离开口粮紧张的望河城，迁往栖木集');return
    }
    if(p.home==='qimu'&&t.food>=Math.max(16,Math.floor(caps.food*.65))&&t.facilities.houses>=85&&t.citizens>=5){
      p.home='city';t.migrations++;cityNote(w,'流浪者 云舟 见望河城安稳，回城落脚');return
    }
    const spots=p.home==='city'?[[-4.0,.4],[-2.0,1.2],[1.2,-.2],[0,3.0]]:
      [[qp.x+2,qp.z+.6],[qp.x+2.8,qp.z-1.2],[c.x-6.4,c.z+.6],[qp.x-.6,qp.z+2.2]]
    const idx=Math.floor((w.time+a.id*2.7)/11)%spots.length
    const dest=nearestLand(l,{x:spots[idx][0],z:spots[idx][1]})
    if(moveToTarget(w,l,a,dest,1.95,false,1.3)){a.route=[];act(w,a,'idle')}
    return
  }
  if(role==='hunter'){
    const spots=[[c.x-6.6,c.z+2.0],[c.x-5.8,c.z-2.5],[c.x-4.2,c.z-4.1],[c.x-7.0,c.z-.5]]
    const idx=Math.floor((w.time+a.id*2.1)/10)%spots.length
    const dest=nearestLand(l,{x:spots[idx][0],z:spots[idx][1]})
    if(moveToTarget(w,l,a,dest,1.95,false,1.4)){a.route=[];act(w,a,'idle')}
    return
  }
  const spots=[[c.x-5.8,c.z+.3],[c.x-2.6,c.z+1.4],[c.x-5.4,c.z-.4],[c.x-1.6,c.z-.6]]
  const idx=Math.floor((w.time+a.id*2.3)/12)%spots.length
  const dest=nearestLand(l,{x:spots[idx][0],z:spots[idx][1]})
  if(moveToTarget(w,l,a,dest,2.05,false,1.4)){a.route=[];act(w,a,'idle')}
}

function collect(w:World,l:Land){
  const h=w.hero,p=l.sites[w.site],s=w.sites[w.site],k=p.kind
  if(k==='home') return
  if(k==='camp'||k==='ruin'){
    if(k==='ruin'&&w.mind.goal==='vigil'){w.mind.progress++;w.mind.returning=true}
    const gain=siteYield(l,p)
    const n=(k==='ruin'?9:6)+gain.bonus
    w.bag.gold+=n
    if(!w.bow && k==='ruin'){
      w.bow=true
      note(w,'遗庭宝箱 · 获得星枝弓')
      remember(w,'achievement','从遗庭带回星枝弓',5,2)
      ask(w,'找到一把弓！趁势深入，还是把它安全带回去？')
    }else note(w,p.name+' · 金币 +'+n)
    s.readyAt=w.time+(k==='ruin'?112:66)
    if(p.id===TRIBE_CAMP_SITE&&w.tribe&&!w.tribe.collapsed){
      w.tribe.food=Math.max(0,w.tribe.food-3)
      w.tribe.alert=Math.min(100,w.tribe.alert+30)
      w.tribe.threatAt=w.time
      w.tribe.alarmUntil=Math.max(w.tribe.alarmUntil,w.time+16)
      w.tribe.threatX=w.hero.x;w.tribe.threatZ=w.hero.z
    }
    if(k==='camp') for(const a of w.actors){
      if(!a.hp && !tribeIsMember(a.id) && dist(a.spawn,p)<3) a.respawnAt=Math.max(a.respawnAt,s.readyAt)
    }
  }else{
    const tool=w.village.tools>0&&k!=='herb',bonus=siteYield(l,p)
    const n=Math.min(capacity(w)-load(w),(chance(w)<.24?3:2)+consumeBounty(w,p.id)+(tool?1:0)+bonus.bonus)
    if(tool)w.village.tools--
    w.bag[k]+=n
    s.readyAt=w.time+48+chance(w)*25
    note(w,p.name+' · '+{wood:'木材',herb:'草药',ore:'矿石'}[k]+' +'+n+(bonus.bonus?'（'+bonus.region?.name+' +'+bonus.bonus+'）':''))
  }
  gain(w,2)
  clearGoal(w)
  act(w,h,'idle')
}
// 驿站外只容一垛余料，后续回到库门时才转入账内，不能直接远程消费。
function reclaim(w:World){
  const cache=w.village.cache
  if(!(cache.wood||cache.ore))return
  for(const k of ['wood','ore'] as const){
    const n=Math.min(cache[k],Math.max(0,stockCapacity(w)-w.stock[k]))
    w.stock[k]+=n;cache[k]-=n
  }
}
function unload(w:World){
  reclaim(w)
  if(load(w)+w.bag.gold>0){
    w.trips++
    let goods=0,coins=0,left=0
    const cache=w.village.cache
    for(const k of keys){
      const stored=Math.max(0,Math.min(w.bag[k],(k==='gold'?stockLimit[k]:stockCapacity(w))-w.stock[k]))
      w.stock[k]+=stored
      if(k==='gold')coins=stored
      else goods+=stored
      if(k!=='gold'&&stored<w.bag[k])w.village.missed++
      if(k==='wood'||k==='ore'){
        const saved=Math.min(w.bag[k]-stored,6-cache.wood-cache.ore)
        cache[k]+=saved;left+=saved
      }
    }
    note(w,'平安归来 · 入库 '+goods+' 份物资、'+coins+' 金币'+(left?'，门外暂放 '+left+' 份':''))
    w.bag=empty()
  }
}

function deposit(w:World){
  const h=w.hero
  unload(w)
  clearGoal(w)
  homecoming(w,()=>upgrade(w))
  w.restUntil=w.time+2.4
  w.intent='在篝火旁休息'
  act(w,h,'rest')
}
function adventure(w:World,l:Land){
  const h=w.hero
  observeRoad(w,l)
  for(const p of l.sites) if(!w.sites[p.id].seen && dist(h,p)<4.8) discovered(w,l,p.id)
  if(w.mind.reconsider)decide(w,l)
  if(dist(h,h.spawn)<.2)reclaim(w)
  if(w.restUntil){
    act(w,h,'rest')
    h.hp=Math.min(h.maxHp,h.hp+(11+w.level*5)*DT)
    if(w.restUntil<=w.time && h.hp>=h.maxHp){
      w.restUntil=0
      prepare(w)
      act(w,h,'idle')
    }
    return
  }
  const warning=lookout(w,l)
  const threats=w.actors.filter(b=>hostile(h,b,w) && dist(h,b)<(warning?7:5.8) && clearLine(l,h,b))
  const low=h.hp<h.maxHp*(riskThreshold(w)+Math.min(.26,Math.max(0,threats.length-1)*.12))
  if(w.site!==0 && (low||load(w)>=capacity(w)||w.mind.returning)){
    pauseJob(w,low)
    if(low && w.bag.herb && drink(w)) return
    if(h.action==='gather')act(w,h,'idle')
    returnHome(w,l)
    w.intent=low?'伤势过重，撤回家园':w.mind.returning?'收队回家':'背包已满，回家入库'
    if(low){injured(w,l);note(w,'体力不足，先撤回营火')}
  }
  if(w.site!==0){
    let enemy:Actor|undefined
    let nearest=warning?5.6:w.stance==='bold'?5:w.stance==='safe'?2.7:3.65
    for(const b of threats){
      const d=dist(h,b)-(b.target===0?2.4:0)-(b.id===h.target?.8:0)
      if(d<nearest){enemy=b;nearest=d}
    }
    if(enemy){
      pauseJob(w,true)
      fight(w,l,h,enemy)
      return
    }
  }
  if(h.target>=0){h.route=[];h.target=-1}
  if(h.action==='gather'){
    // 天火可能在采集动作中烧掉资源，结算前复核。
    if(w.sites[w.site].readyAt>w.time){
      clearGoal(w);act(w,h,'idle')
      w.intent='资源受损，重新打算'
    }else if(w.time-h.since>=1.7)collect(w,l)
    return
  }
  if(!w.goal&&dist(h,h.spawn)<1.45&&(w.bag.wood||w.bag.ore||w.bag.gold))unload(w)
  if(!w.goal&&villageStep(w,l,advance))return
  if(!w.goal)choose(w,l)
  if(!w.goal)return
  const p=l.sites[w.site],goal=w.goal!
  if(dist(h,goal)>.08){
    if(!h.route.length) h.route=route(l,h,goal)
    if(w.site!==0) w.intent=p?'前往'+p.name:w.mind.goal==='rescue'?'赶去接应':w.mind.goal==='trade'?'去赶集':w.mind.goal==='watch'?'巡查桥头':'沿路探寻'
    advance(w,h,w.site===0?3.8:stats.hero.speed,w.site===0)
    return
  }
  if(w.site===0) deposit(w)
  else if(p && w.sites[p.id].readyAt<=w.time &&
      (p.kind==='camp'||p.kind==='ruin'||load(w)<capacity(w))){
    w.intent={ore:'开采矿石',wood:'收集木材',herb:'采摘草药',camp:'清点战利品',ruin:'开启宝箱',home:''}[p.kind]
    h.facing=2.33
    act(w,h,'gather')
  }else{
    clearGoal(w)
    act(w,h,'idle')
    w.intent='查看四周'
    wayfarer(w,l)
  }
}

export function step(w:World,l:Land){
  syncPlots(l,w.village.plots)
  syncEarth(l,w.divine.terrain,w.divine.strokes)
  w.time+=DT
  needs(w)
  advanceDivine(w,l,applyDamage)
  upkeep(w)
  tribeTurn(w,l)
  cityTurn(w,l)
  const before=w.falls
  const all=[w.hero,...w.actors]
  // 仅推进既有箭矢，保留离弦原点一帧，飞行不依赖射手存活。
  flight(w,l,all)
  for(const a of all){
    if(!a.hp){
      if(tribeIsMember(a.id)||guardIsMember(a.id)||neutralIsMember(a.id))continue
      if(a.id && dist(a.spawn,l.sites[1])<3) a.respawnAt=Math.max(a.respawnAt,w.sites[1].readyAt)
      if(w.time>=a.respawnAt){
        Object.assign(a,actor(a.id,a.kind,a.spawn),{maxHp:a.maxHp,hp:a.id?a.maxHp:15,since:w.time})
        if(!a.id) deposit(w)
      }
    }else if(a.action==='attack'||a.action==='shoot') strike(w,l,a)
    else if(a.action==='drink'){
      if(w.time-a.since>=.8) act(w,a,'idle')
    }else if(a.id){
      if(tribeIsMember(a.id)) tribeActor(w,l,all,a)
      else if(guardIsMember(a.id)) guardActor(w,l,all,a)
      else if(neutralIsMember(a.id)) neutralActor(w,l,all,a)
      else if(a.id>LEGACY_ACTOR_COUNT){
        const tick=Math.round(w.time*30);let salt=0
        wild(w,l,all,a,()=>regionRoll(a.id,tick,salt++))
      }else wild(w,l,all,a)
    }else adventure(w,l)
  }
  if(w.falls>before){
    pauseJob(w,true)
    injured(w,l,true)
    finish(w,false,'负伤中断了行程，先回小筑疗伤')
  }
  socialStep(w,l)
  farmer(w,l)
}
