import {dist,insideWorld,CITY_CENTER,CITY_KEEP_OFFSET,QIMU_CENTER,CITY_WALL_RADIUS,type Point} from './map'
export {CITY_CENTER,QIMU_CENTER,CITY_WALL_RADIUS,CITY_GATE_HALF,CITY_WALL_SEGMENTS} from './map'
import type {World} from './adventure'
export const cityPoint=():Point=>({x:CITY_CENTER.x,z:CITY_CENTER.z})
export const qimuPoint=():Point=>({x:QIMU_CENTER.x,z:QIMU_CENTER.z})

export type CityFacility='wall'|'gate'|'tower'|'houses'|'granary'|'fields'|'workshop'|'market'|'keep'
export const CITY_FACILITIES:CityFacility[]=['wall','gate','tower','houses','granary','fields','workshop','market','keep']
export const CITY_FACILITY_NAMES:Record<CityFacility,string>={
  wall:'城墙',gate:'城门',tower:'瞭望塔',houses:'民居',granary:'仓库',fields:'农田',workshop:'工坊',market:'市场',keep:'城守厅'
}
export const GUARD_SLOTS=[
  {id:35,post:'gate',name:'望河城门卫'},
  {id:36,post:'tower',name:'望河城塔卫'},
  {id:37,post:'market',name:'望河城巡卫'}
] as const
export type NeutralRole='trader'|'adventurer'|'hunter'|'farmer'|'miner'|'wanderer'|'artisan'
export const NEUTRAL_SLOTS=[
  {id:38,role:'trader',name:'旅行商人 陇沙'},
  {id:39,role:'adventurer',name:'独立冒险者 砾风'},
  {id:40,role:'hunter',name:'猎人 青羽'},
  {id:41,role:'farmer',name:'农人 禾谷'},
  {id:42,role:'miner',name:'矿工 石鸣'},
  {id:43,role:'wanderer',name:'流浪者 云舟'},
  {id:44,role:'artisan',name:'工匠 木岚'}
] as const
const guardOf=new Map<number,typeof GUARD_SLOTS[number]>(GUARD_SLOTS.map(s=>[s.id,s]))
const neutralOf=new Map<number,typeof NEUTRAL_SLOTS[number]>(NEUTRAL_SLOTS.map(s=>[s.id,s]))
export const guardPostOf=(id:number)=>guardOf.get(id)?.post
export const guardName=(id:number)=>guardOf.get(id)?.name??'望河城守卫'
export const neutralRoleOf=(id:number)=>neutralOf.get(id)?.role
export const neutralRoleName=(id:number)=>neutralOf.get(id)?.name??'旅人'
export const guardIsMember=(id:number)=>guardOf.has(id)
export const neutralIsMember=(id:number)=>neutralOf.has(id)
export const cityIsResident=(id:number)=>guardOf.has(id)||neutralOf.has(id)

export function cityFacilityPoint(kind:CityFacility):Point{
  const c=CITY_CENTER
  const off:Record<CityFacility,[number,number]>={
    wall:[0,0],gate:[-CITY_WALL_RADIUS,0],tower:[0,4.0],houses:[-2.2,-1.9],granary:[2.5,-1.2],
    fields:[-6.6,2.0],workshop:[.4,-2.9],market:[-1.9,1.9],keep:CITY_KEEP_OFFSET
  }
  const [dx,dz]=off[kind]
  return {x:c.x+dx,z:c.z+dz}
}

export type Faction='valley'|'city'|'tribe'|'free'
export type Relation='friendly'|'neutral'|'hostile'
export type RelationKey='valley-city'|'valley-tribe'|'valley-free'|'city-tribe'|'city-free'|'tribe-free'
export const RELATION_KEYS:RelationKey[]=['valley-city','valley-tribe','valley-free','city-tribe','city-free','tribe-free']
const FACTION_ORDER:Faction[]=['valley','city','tribe','free']
const FACTION_NAMES:Record<Faction,string>={valley:'洛安与松灯谷',city:'望河城',tribe:'黑牙部落',free:'中立旅人'}
const REL_LABEL:Record<Relation,string>={friendly:'友好',neutral:'中立',hostile:'敌对'}
const DEFAULT_RELATIONS:Record<RelationKey,Relation>={
  'valley-city':'neutral','valley-tribe':'hostile','valley-free':'neutral',
  'city-tribe':'hostile','city-free':'friendly','tribe-free':'neutral'
}
export function relationKey(a:Faction,b:Faction):RelationKey{
  const [x,y]=FACTION_ORDER.indexOf(a)<=FACTION_ORDER.indexOf(b)?[a,b]:[b,a]
  return (x+'-'+y) as RelationKey
}
export function relationBetween(w:World,a:Faction,b:Faction):Relation{
  if(a===b)return 'friendly'
  return w.city?.relations[relationKey(a,b)]??DEFAULT_RELATIONS[relationKey(a,b)]
}
export type RelationEvent={time:number,key:RelationKey,from:Relation,to:Relation,reason:string}
export function changeRelation(w:World,a:Faction,b:Faction,to:Relation,reason:string){
  if(a===b||!w.city)return false
  const key=relationKey(a,b),from=w.city.relations[key]
  if(from===to)return false
  const why=String(reason).slice(0,48)
  w.city.relations[key]=to
  w.city.relationEvents.unshift({time:w.time,key,from,to,reason:why})
  if(w.city.relationEvents.length>12)w.city.relationEvents.pop()
  if(to==='hostile'){
    const other=a==='valley'?b:b==='valley'?a:null
    if(other==='city'||other==='free')w.city.favor[other]=Math.min(w.city.favor[other],-2)
  }
  w.log.unshift({time:w.time,text:'望河城 · '+FACTION_NAMES[a]+'与'+FACTION_NAMES[b]+'转为'+REL_LABEL[to]+'：'+why})
  w.log.length=Math.min(w.log.length,20)
  return true
}
export function bumpFavor(w:World,which:'city'|'free',delta:number,reason:string){
  if(!w.city)return
  const f=w.city.favor
  f[which]=Math.max(-20,Math.min(20,f[which]+delta))
  const rel=relationBetween(w,'valley',which)
  if(delta>0){
    if(rel==='neutral'&&f[which]>=2)changeRelation(w,'valley',which,'friendly',reason)
    else if(rel==='hostile'&&f[which]>=6)changeRelation(w,'valley',which,'neutral',reason)
  }
}

export type CityPerson={
  id:number,role:NeutralRole,hunger:number,fear:number,
  carry:number,carryKind:'food'|'wood'|'ore'|'goods'|null,home:'city'|'qimu'
}
export type CityState={
  food:number,wood:number,ore:number,goods:number,coins:number,citizens:number,
  facilities:Record<CityFacility,number>,
  alert:number,threatAt:number,alarmUntil:number,threatX:number,threatZ:number,
  nextMeal:number,nextWork:number,nextGuard:number,nextArrival:number,escortUntil:number,
  relations:Record<RelationKey,Relation>,relationEvents:RelationEvent[],favor:{city:number,free:number},
  people:CityPerson[],qimu:{food:number,wood:number,goods:number,coins:number},
  trades:number,deliveries:number,aids:number,escorts:number,migrations:number,incidents:number,repairs:number
}
export function cityCaps(t:CityState){
  const g=Math.max(0,Math.min(100,t.facilities.granary)),w=Math.max(0,Math.min(100,t.facilities.workshop)),m=Math.max(0,Math.min(100,t.facilities.market))
  return {
    food:18+Math.floor(g*.2),wood:10+Math.floor(g*.12),ore:8+Math.floor(g*.1),
    goods:4+Math.floor(w*.07)+Math.floor(m*.05),coins:8+Math.floor(m*.2)
  }
}
// 民居决定人口上限；粮仓与民居修缮到 90/92 以上且满仓时才有新住户迁入。
export function cityHousing(t:CityState){
  return Math.min(8,4+Math.floor(Math.max(0,Math.min(100,t.facilities.houses))/25))
}
export const qimuDemand=(seed:number)=>4+Math.abs(seed)%3
export function newCity():CityState{
  return {
    food:18,wood:8,ore:6,goods:4,coins:12,citizens:6,
    facilities:{wall:90,gate:86,tower:84,houses:90,granary:88,fields:90,workshop:84,market:86,keep:94},
    alert:0,threatAt:0,alarmUntil:-1,threatX:CITY_CENTER.x,threatZ:CITY_CENTER.z,
    nextMeal:58,nextWork:32,nextGuard:28,nextArrival:80,escortUntil:-1,
    relations:{...DEFAULT_RELATIONS},relationEvents:[],favor:{city:0,free:0},
    people:NEUTRAL_SLOTS.map((s,i)=>({id:s.id,role:s.role,hunger:12+i*2,fear:0,carry:0,carryKind:null,home:s.role==='wanderer'?'qimu':'city'})),
    qimu:{food:10,wood:10,goods:2,coins:6},
    trades:0,deliveries:0,aids:0,escorts:0,migrations:0,incidents:0,repairs:0
  }
}
export function cityNote(w:World,text:string){
  w.log.unshift({time:w.time,text})
  w.log.length=Math.min(w.log.length,20)
}
export function damageCity(w:World,p:Point,radius:number,amount:number){
  const t=w.city
  if(!t||amount<=0)return 0
  let total=0
  const capsBefore=cityCaps(t)
  for(const kind of CITY_FACILITIES){
    let hit=false,loss=amount
    if(kind==='wall'){
      hit=Math.abs(dist(CITY_CENTER,p)-CITY_WALL_RADIUS)<=radius+1.2
      loss=amount*.8
    }else hit=dist(cityFacilityPoint(kind),p)<=radius+2.2
    const before=t.facilities[kind]
    if(!hit||before<=0)continue
    t.facilities[kind]=Math.max(0,before-loss)
    total+=Math.min(before,loss)
    if(t.facilities[kind]===0)cityNote(w,'望河城的'+CITY_FACILITY_NAMES[kind]+'被摧毁')
  }
  if(total>0){
    t.alert=Math.min(100,t.alert+24)
    t.threatAt=w.time
    t.alarmUntil=Math.max(t.alarmUntil,w.time+16)
    t.threatX=p.x;t.threatZ=p.z
    const caps=cityCaps(t)
    t.food=Math.min(t.food,caps.food);t.wood=Math.min(t.wood,caps.wood);t.ore=Math.min(t.ore,caps.ore)
    t.goods=Math.min(t.goods,caps.goods);t.coins=Math.min(t.coins,caps.coins)
    if(caps.food!==capsBefore.food||caps.wood!==capsBefore.wood||caps.ore!==capsBefore.ore)t.incidents++
    changeRelation(w,'valley','city','hostile','神迹轰击望河城')
  }
  return total
}
export function validCity(w:World,base:CityState){
  const t=w.city
  if(!t||typeof t!=='object'||Array.isArray(t))return false
  if(Object.keys(t).length!==Object.keys(base).length||!Object.keys(base).every(k=>Object.hasOwn(t,k)))return false
  const int=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max
  const fin=(n:number,min=-1e9,max=1e9)=>Number.isFinite(n)&&n>=min&&n<=max
  if(!t.facilities||typeof t.facilities!=='object'||Array.isArray(t.facilities))return false
  if(Object.keys(t.facilities).length!==CITY_FACILITIES.length||!CITY_FACILITIES.every(k=>Object.hasOwn(t.facilities,k)))return false
  for(const k of CITY_FACILITIES)if(!fin(t.facilities[k],0,100))return false
  const caps=cityCaps(t)
  if(!int(t.food,0,caps.food)||!int(t.wood,0,caps.wood)||!int(t.ore,0,caps.ore)||!int(t.goods,0,caps.goods)||!int(t.coins,0,caps.coins))return false
  if(!int(t.citizens,1,8))return false
  if(!fin(t.alert,0,100)||!fin(t.threatAt,0,w.time)||!(t.alarmUntil===-1||fin(t.alarmUntil,0,w.time+30)))return false
  if(!fin(t.threatX)||!fin(t.threatZ)||!insideWorld({x:t.threatX,z:t.threatZ}))return false
  if(!fin(t.nextMeal,0,w.time+90)||!fin(t.nextWork,0,w.time+70)||!fin(t.nextGuard,0,w.time+90)||!fin(t.nextArrival,0,w.time+140))return false
  if(!(t.escortUntil===-1||fin(t.escortUntil,0,w.time+60)))return false
  if(!t.relations||typeof t.relations!=='object'||Array.isArray(t.relations))return false
  if(Object.keys(t.relations).length!==RELATION_KEYS.length||!RELATION_KEYS.every(k=>Object.hasOwn(t.relations,k)))return false
  if(!RELATION_KEYS.every(k=>['friendly','neutral','hostile'].includes(t.relations[k])))return false
  if(!Array.isArray(t.relationEvents)||t.relationEvents.length>12)return false
  if(!t.relationEvents.every((e,i)=>e&&fin(e.time,0,w.time)&&RELATION_KEYS.includes(e.key)&&
    ['friendly','neutral','hostile'].includes(e.from)&&['friendly','neutral','hostile'].includes(e.to)&&
    typeof e.reason==='string'&&e.reason.length>0&&e.reason.length<100&&(i===0||e.time<=t.relationEvents[i-1].time)))return false
  if(!t.favor||!int(t.favor.city,-20,20)||!int(t.favor.free,-20,20))return false
  if(!Array.isArray(t.people)||t.people.length!==NEUTRAL_SLOTS.length)return false
  for(let i=0;i<t.people.length;i++){
    const p=t.people[i],slot=NEUTRAL_SLOTS[i]
    if(!p||typeof p!=='object'||p.id!==slot.id||p.role!==slot.role)return false
    if(!fin(p.hunger,0,100)||!fin(p.fear,0,100)||!int(p.carry,0,10))return false
    if(!(p.carryKind===null||p.carryKind==='food'||p.carryKind==='wood'||p.carryKind==='ore'||p.carryKind==='goods'))return false
    if(p.home!=='city'&&p.home!=='qimu')return false
  }
  if(!t.qimu||!int(t.qimu.food,0,999)||!int(t.qimu.wood,0,999)||!int(t.qimu.goods,0,999)||!int(t.qimu.coins,0,999))return false
  for(const k of ['trades','deliveries','aids','escorts','migrations','incidents','repairs'] as const)if(!int(t[k],0,1e7))return false
  return true
}