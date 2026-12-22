import {dist,insideWorld,PALISADE_RADIUS,TRIBE_CAMP_SITE,type Land,type Point} from './map'
import type {Actor, World} from './adventure'

export {TRIBE_CAMP_SITE}
export type TribeRole='chief'|'warrior'|'archer'|'gatherer'|'patroller'
export const TRIBE_SLOTS=[
  {id:25,role:'chief',kind:'goblin',name:'黑牙首领'},
  {id:26,role:'archer',kind:'archer',name:'黑牙弓手'},
  {id:29,role:'warrior',kind:'goblin',name:'黑牙战士'},
  {id:30,role:'warrior',kind:'goblin',name:'黑牙战士'},
  {id:31,role:'patroller',kind:'goblin',name:'黑牙巡逻者'},
  {id:32,role:'archer',kind:'archer',name:'黑牙弓手'},
  {id:33,role:'gatherer',kind:'goblin',name:'黑牙采集者'},
  {id:34,role:'gatherer',kind:'goblin',name:'黑牙采集者'}
] as const
export type TribeFacility='hut'|'store'|'watch'|'palisade'
export const TRIBE_FACILITIES:TribeFacility[]=['hut','store','watch','palisade']
export const FACILITY_NAMES:Record<TribeFacility,string>={hut:'棚屋',store:'储仓',watch:'瞭望塔',palisade:'木栅'}
export type TribeState={
  site:number, food:number, wood:number, ore:number,
  facilities:Record<TribeFacility,number>,
  alert:number, threatAt:number, alarmUntil:number, threatX:number, threatZ:number,
  nextMeal:number, nextSpawn:number, collapsed:boolean,
  gathered:number, repairs:number, spawned:number, deaths:number, repels:number
}
export const TRIBE_NODES=[
  {kind:'food',dx:-4.8,dz:2.4},{kind:'food',dx:-6.2,dz:-2.6},
  {kind:'wood',dx:4.4,dz:-6.2},{kind:'wood',dx:6.4,dz:0.8},
  {kind:'ore',dx:1.2,dz:-8.2},{kind:'ore',dx:-2.7,dz:-7.4}
] as const
export const TRIBE_PATROL=[
  {dx:-5,dz:2},{dx:-4,dz:4.5},{dx:1,dz:5},{dx:5,dz:2},{dx:4,dz:-4},{dx:-2,dz:-4.5}
] as const
export const TRIBE_GUARDS=[
  {dx:-2.6,dz:2.8},{dx:2.7,dz:-1.8},{dx:-2.8,dz:-1.5},{dx:2.8,dz:2.2}
] as const
const roleOf=new Map<number,typeof TRIBE_SLOTS[number]>(TRIBE_SLOTS.map(s=>[s.id,s]))
export const tribeRoleOf=(id:number)=>roleOf.get(id)?.role
export const tribeRoleName=(id:number)=>roleOf.get(id)?.name??'黑牙成员'
export const tribeIsMember=(id:number)=>roleOf.has(id)
export function tribeCrisis(w:World){
  const t=w.tribe
  if(!t||t.collapsed)return false
  return aliveMembers(w).length>0&&(t.facilities.hut<=20||t.facilities.store<=20||t.food===0)
}
export function aliveMembers(w:World){
  const list:Actor[]=[]
  for(const slot of TRIBE_SLOTS){
    const a=w.actors.find(x=>x.id===slot.id)
    if(a&&a.hp>0)list.push(a)
  }
  return list
}
export function campPoint(l:Land):Point{
  const s=l.sites[TRIBE_CAMP_SITE]
  return {x:s.x,z:s.z}
}
export function facilityPoint(l:Land,kind:TribeFacility):Point{
  const c=campPoint(l)
  // 设施落在木栅以内，篝火居中；位置与地图里的通行障碍一致。
  if(kind==='hut')return {x:c.x-2.6,z:c.z+.6}
  if(kind==='store')return {x:c.x+2.6,z:c.z+0.4}
  if(kind==='watch')return {x:c.x+1.5,z:c.z+2.3}
  return c
}
export function tribeCaps(t:TribeState){
  const store=Math.max(0,Math.min(100,t.facilities.store))
  return {food:14+Math.floor(store*.22),wood:10+Math.floor(store*.18),ore:6+Math.floor(store*.12)}
}
export function detectRadius(t:TribeState){
  return 4.6+Math.max(0,Math.min(100,t.facilities.watch))*.04
}
export function newTribe(l:Land):TribeState{
  const c=campPoint(l),s=Math.abs(l.seed)
  return {site:TRIBE_CAMP_SITE,food:11+s%5,wood:6+Math.floor(s/4)%4,ore:3+Math.floor(s/16)%3,
    facilities:{hut:80+s%5,store:76+Math.floor(s/5)%5,watch:66+Math.floor(s/25)%5,palisade:70+Math.floor(s/125)%5},
    alert:0,threatAt:0,alarmUntil:-1,threatX:c.x,threatZ:c.z,
    nextMeal:52,nextSpawn:38,collapsed:false,
    gathered:0,repairs:0,spawned:0,deaths:0,repels:0}
}
export function note(w:World,text:string){
  w.log.unshift({time:w.time,text})
  w.log.length=Math.min(w.log.length,20)
}
export function damageTribe(w:World,l:Land,p:Point,radius:number,amount:number){
  const t=w.tribe
  if(!t||t.collapsed||amount<=0)return 0
  const wasCrisis=tribeCrisis(w)
  let total=0
  const camp=campPoint(l),storeBefore=t.facilities.store
  for(const kind of TRIBE_FACILITIES){
    const at=kind==='palisade'?camp:facilityPoint(l,kind)
    const reach=radius+(kind==='palisade'?PALISADE_RADIUS+.2:2.2)
    if(dist(p,at)>reach)continue
    const before=t.facilities[kind]
    if(before<=0)continue
    const loss=kind==='palisade'?amount*.7:amount
    t.facilities[kind]=Math.max(0,before-loss)
    total+=Math.min(before,loss)
    if(t.facilities[kind]===0)note(w,`黑牙部落的${FACILITY_NAMES[kind]}被摧毁`)
  }
  if(total>0){
    t.alert=Math.min(100,t.alert+24)
    t.threatAt=w.time
    t.alarmUntil=Math.max(t.alarmUntil,w.time+12)
    t.threatX=p.x;t.threatZ=p.z
    if(t.facilities.store<storeBefore){
      const caps=tribeCaps(t)
      t.food=Math.min(t.food,caps.food);t.wood=Math.min(t.wood,caps.wood);t.ore=Math.min(t.ore,caps.ore)
    }
  }
  if(!wasCrisis&&tribeCrisis(w))note(w,'黑牙部落的设施被毁，陷入资源危机')
  return total
}
export function validTribe(w:World,l:Land,base:TribeState){
  const t=w.tribe
  if(!t||typeof t!=='object'||Array.isArray(t))return false
  if(Object.keys(t).length!==Object.keys(base).length||!Object.keys(base).every(k=>Object.hasOwn(t,k)))return false
  if(t.site!==TRIBE_CAMP_SITE||t.site!==base.site||l.sites[t.site]?.kind!=='camp')return false
  if(t.facilities===null||typeof t.facilities!=='object'||Array.isArray(t.facilities))return false
  if(Object.keys(t.facilities).length!==TRIBE_FACILITIES.length||!TRIBE_FACILITIES.every(k=>Object.hasOwn(t.facilities,k)))return false
  const int=(n:number,max:number)=>Number.isInteger(n)&&n>=0&&n<=max
  const finite=(n:number,min=-1e9,max=1e9)=>Number.isFinite(n)&&n>=min&&n<=max
  const caps=tribeCaps(t)
  if(!int(t.food,caps.food)||!int(t.wood,caps.wood)||!int(t.ore,caps.ore))return false
  for(const k of TRIBE_FACILITIES)if(!finite(t.facilities[k],0,100))return false
  if(!finite(t.alert,0,100)||!finite(t.threatAt,0,w.time)||!(t.alarmUntil===-1||finite(t.alarmUntil,0,w.time+30)))return false
  if(!finite(t.threatX)||!finite(t.threatZ)||!insideWorld({x:t.threatX,z:t.threatZ}))return false
  if(!finite(t.nextMeal,0,w.time+90)||!finite(t.nextSpawn,0,w.time+90))return false
  if(typeof t.collapsed!=='boolean')return false
  for(const k of ['gathered','repairs','spawned','deaths','repels'] as const)if(!int(t[k],1e7))return false
  if(t.collapsed&&aliveMembers(w).length>0)return false
  return true
}