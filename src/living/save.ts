import { createWorld, capacity, load, LEGACY_ACTOR_COUNT, type World, type Actor } from './adventure'
import { makeLand, setFords, KNOWN_W, KNOWN_H, KNOWN_CELLS, LEGACY_SITE_COUNT, WORLD, MAX_STROKE_POINTS, insideWorld, type Point, type Land, dist } from './map'
import { fordMask, miracleInput, newDivine, validDivine, migrateDivine, migrateBrush, migrateTerrain, restoreEarth } from './divine'
import { validateVillage } from './village-save'
import {loadTerrain,terrainConnected} from './earth'

import { validSociety } from './society'
import { validTribe } from './tribe'
import { validCity } from './city'
import { goals,kinds,adviceIds,surveyCount,type Mind } from './mind'
import { backfill,validateChronicle } from './chronicle'

export const KEY='tiny-abyss.living.2'
export const MANUAL=KEY+'.manual'
export const MAX_SAVE_BYTES=400000
// 世界标识由会话生成。它随文件迁移，始终不参与固定步演算和模型输入。
export type Journey={w:World,known:number[],id?:string}
export type Loaded=Journey & {land:Land}
export function chart(known:number[],p:Point){
  const x=Math.floor((p.x-WORLD.minX)/2),z=Math.floor((p.z-WORLD.minZ)/2)
  for(let j=Math.max(0,z-3);j<Math.min(KNOWN_H,z+4);j++)
    for(let i=Math.max(0,x-3);i<Math.min(KNOWN_W,x+4);i++){
      const u=WORLD.minX+i*2+1,v=WORLD.minZ+j*2+1
      if((u-p.x)**2+(v-p.z)**2<29)known[j*KNOWN_W+i]=1
    }
}
export function encode({w,known,id}:Journey){
  return JSON.stringify({format:'TinyAbyss/Living',version:11,id,w,known})
}
const uint=(n:number,max=0xffffffff,min=0)=>Number.isInteger(n)&&n>=min&&n<=max
const real=(n:number,min=0,max=1e10)=>Number.isFinite(n)&&n>=min&&n<=max
const point=(p:Point)=>p && real(p.x,-44,44)&&real(p.z,-28,28)&&insideWorld(p)
const label=(s:string)=>typeof s==='string'&&s.length<100&&!/[<>]/.test(s)
function check(ok:unknown):asserts ok {if(!ok)throw new Error('无法识别或已损坏的松灯谷存档')}
function migrateKnown(old:number[]){
  const next=Array(KNOWN_CELLS).fill(0)
  for(let j=0;j<16;j++)for(let i=0;i<24;i++)if(old[j*24+i])next[(j+6)*KNOWN_W+(i+10)]=1
  return next
}
function validateUnit(a:Actor,base:Actor,w:World){
  check(point(a)&&point(a.spawn)&&dist(a.spawn,base.spawn)<.001&&point(a.aim))
  check(a.id===base.id&&a.kind===base.kind&&real(a.facing,-10,10))
  check(a.maxHp===base.maxHp+(a.id?0:4*(w.rank-1))&&real(a.hp,0,a.maxHp))
  check(['idle','walk','run','attack','shoot','gather','rest','down','drink'].includes(a.action))
  check((a.action==='down')===(a.hp===0))
  check(a.action!=='gather'||(!a.id&&w.site>0))
  check(real(a.since,0,w.time)&&real(a.hitAt,-10,w.time)&&real(a.nextAt)&&real(a.coolAt)&&real(a.respawnAt))
  check(uint(a.target,w.actors.length,-1)&&Array.isArray(a.route)&&a.route.length<=256&&a.route.every(point))
  check(a.carry===undefined||a.carry===null||a.carry==='food'||a.carry==='wood'||a.carry==='ore'||a.carry==='goods')
}
const strings=(items:string[],max:number)=>Array.isArray(items)&&items.length<=max&&items.every(label)
function validateMind(w:World){
  const m:Mind=w.mind
  const time=(v:number)=>real(v,0,w.time)
  const score=(v:number)=>uint(v,100)
  const goal=(id:string)=>typeof id==='string'&&Object.hasOwn(goals,id)
  const list=(ids:number[],max:number)=>Array.isArray(ids)&&ids.length<=max+1&&ids.every(v=>uint(v,max))&&new Set(ids).size===ids.length
  check(m&&m.traits&&m.needs)
  const {courage,curiosity,kindness,independence}=m.traits
  const {safety,home,discovery,friendship}=m.needs
  check([courage,curiosity,kindness,independence,safety,home,discovery,friendship,m.trust].every(score))
  check([m.mood,m.thought,m.voice,m.summary].every(label)&&goal(m.goal)&&strings(m.plan,8)&&m.plan.length)
  check([m.completed,m.stars,m.progress,m.unread,m.serial,m.revision,m.discarded].every(x=>uint(x)))
  check([m.returning,m.notifications,m.reconsider].every(v=>typeof v==='boolean'))
  check([m.moodUntil,m.lightUntil,m.nextAsk,m.quietUntil,m.voiceUntil].every(t=>real(t,0,w.time+500)))
  check(time(m.started)&&real(m.lastDanger,-100,w.time)&&real(m.lastNeed,-1,w.time))
  check(list(m.visited,1)&&list(m.surveyed,surveyCount-1)&&strings(m.options,4)&&m.options.every(k=>adviceIds.some(a=>a===k)))
  check(['often','normal','major','silent','auto'].includes(m.frequency))
  check(['dialogue','major','discovery','plan'].includes(m.event))
  check(m.question===null||label(m.question.text)&&real(m.question.until,w.time,w.time+27))
  check(m.advice===null||adviceIds.includes(m.advice.id)&&real(m.advice.until,w.time,w.time+116)&&
    goal(m.advice.goal)&&typeof m.advice.accepted==='boolean')
  check(Array.isArray(m.history)&&m.history.length<=24&&m.history.every(h=>time(h.time)&&[h.question,h.choice,h.reply].every(label)))
  check(Array.isArray(m.memories)&&m.memories.length<=32&&m.memories.every(a=>time(a.time)&&label(a.text)&&
    kinds.includes(a.kind)&&uint(a.importance,10,1)&&uint(a.site,w.sites.length-1,-1)))
  const miraclePlan=(r:any)=>r.actor==='guardian'&&r.task==='input'&&r.goal.startsWith('miracle-')?
    Array.isArray(r.plan)&&r.plan.length<=MAX_STROKE_POINTS+3&&r.plan.every(label):strings(r.plan,8)
  check(Array.isArray(m.records)&&m.records.length<=96&&m.records.every((r,i)=>
    ['hero','merchant','guardian','frequency'].includes(r.actor)&&
    ['strategy','dialogue','reaction','options','summary','input'].includes(r.task)&&
    uint(r.tick,Math.round(w.time*30),i?m.records[i-1].tick:0)&&[r.goal,r.thought,r.message].every(label)&&
    miraclePlan(r)&&strings(r.options,4)&&(!r.goal.startsWith('miracle-')||miracleInput(r))))
}
export function restore(raw:string):Loaded{
  check(typeof raw==='string'&&raw.length<=MAX_SAVE_BYTES&&new TextEncoder().encode(raw).length<=MAX_SAVE_BYTES)
  const data=JSON.parse(raw,(key,value)=>{
    check(!/^(?:api[_-]?key|authorization|bearer|__proto__)$/i.test(key))
    return value
  })
  check(data?.format==='TinyAbyss/Living'&&[1,2,3,4,5,6,7,8,9,10,11].includes(data.version))
  const {w,id}=data as Journey
  const legacy=data.version<7
  check(Array.isArray(data.known)&&data.known.length===(legacy?384:KNOWN_CELLS)&&data.known.every((n:number)=>n===0||n===1))
  const known=legacy?migrateKnown(data.known):data.known
  check(id===undefined||data.version>=3&&typeof id==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))
  check(w&&uint(w.seed)&&uint(w.rng)&&real(w.time)&&real(w.restUntil))
  const land=makeLand(w.seed),base=createWorld(land)
  check(uint(w.level,3,1)&&uint(w.rank,6,1)&&uint(w.xp,w.rank*10-1))
  check(uint(w.trips)&&uint(w.kills)&&uint(w.falls)&&label(w.intent))
  check(['safe','bold','balanced'].includes(w.stance)&&typeof w.bow==='boolean')
  check(w.weapon==='sword'||w.weapon==='bow'&&w.bow)
  for(const s of [w.stock,w.bag])check(s&&[s.wood,s.ore,s.herb,s.gold].every(v=>uint(v)))
  check(load(w)<=capacity(w))
  const expectedSites=legacy?LEGACY_SITE_COUNT:land.sites.length
  check(Array.isArray(w.sites)&&w.sites.length===expectedSites&&w.sites.every(s=>typeof s.seen==='boolean'&&real(s.readyAt)))
  check(uint(w.site,w.sites.length-1,-1)&&(w.goal===null||point(w.goal)))
  check(w.site<0||w.goal&&dist(w.goal,land.sites[w.site])<.001)
  if(legacy)for(const s of land.sites.slice(LEGACY_SITE_COUNT))w.sites.push({seen:false,readyAt:0})
  if(data.version<9){
    check(Array.isArray(w.actors)&&w.actors.length===LEGACY_ACTOR_COUNT)
    w.actors.push(...base.actors.slice(LEGACY_ACTOR_COUNT,28).map((a:Actor)=>structuredClone(a)))
  }
  if(data.version<10){
    check(Array.isArray(w.actors)&&w.actors.length===28)
    w.actors.push(...base.actors.slice(28,34).map((a:Actor)=>structuredClone(a)))
    w.tribe=structuredClone(base.tribe)
  }
  if(data.version<11){
    check(Array.isArray(w.actors)&&w.actors.length===34)
    w.actors.push(...base.actors.slice(34).map((a:Actor)=>structuredClone(a)))
    w.city=structuredClone(base.city)
  }
  check(Array.isArray(w.actors)&&w.actors.length===base.actors.length)
  validateUnit(w.hero,base.hero,w)
  w.actors.forEach((a,i)=>validateUnit(a,base.actors[i],w))
  check(validTribe(w,land,base.tribe))
  check(validCity(w,base.city))
  check(Array.isArray(w.arrows)&&w.arrows.length<=64&&w.arrows.every(a=>point(a)&&point(a.from)&&point(a.to)&&uint(a.owner,w.actors.length)))
  check(Array.isArray(w.log)&&w.log.length<=32&&w.log.every(m=>real(m.time,0,w.time)&&label(m.text)))
  if(data.version===1){
    const old=data.w
    check(typeof old.auto==='boolean'&&typeof old.manual==='boolean'&&uint(old.focus,base.actors.length,-1))
    check(!('mind' in old)&&!('society' in old))
    delete old.auto;delete old.manual;delete old.focus
    w.mind=base.mind;w.society=base.society
    w.goal=null;w.site=-1;w.hero.route=[];w.stance='balanced'
    if(w.hero.action==='gather'||w.hero.action==='walk'||w.hero.action==='run')w.hero.action='idle'
    w.intent='回想旧日足迹，重新打算'
  }
  check(Object.keys(w).every(k=>Object.hasOwn(base,k)))
  if(data.version<4){
    check(!Object.hasOwn(w,'divine'))
    w.divine=newDivine()
  }
  if(data.version<5){
    check(!Object.hasOwn(w,'village'))
    w.village=base.village
    if(data.version===4)migrateDivine(w)
  }
  if(data.version===4||data.version===5){
    check(!Object.hasOwn(w.divine,'terrain')&&!Object.hasOwn(w.divine.used,'hill'))
    migrateBrush(w)
  }
  if(data.version<8){
    if(data.version===7)check(!Object.hasOwn(w.divine,'strokes')&&!Object.hasOwn(w.divine,'undo')&&
      !Object.hasOwn(w.divine.used,'ridge')&&!Object.hasOwn(w.divine.used,'canyon')&&
      !Object.hasOwn(w.divine.used,'smooth')&&!Object.hasOwn(w.divine.used,'erase')&&!Object.hasOwn(w.divine.used,'undo'))
    migrateTerrain(w)
  }
  check(validDivine(w))
  setFords(land,fordMask(w.divine))
  check(restoreEarth(w,land))
  check(loadTerrain(w,land))
  // 先按笔迹验证地块并同步建筑，清掉的树石不应再阻挡角色或目的地。
  check(validateVillage(w,land))
  if(w.divine.terrain.length||w.divine.strokes.length)check(terrainConnected(w,land))
  validateMind(w)
  check(validSociety(w,land))
  if(data.version<3){
    check(!Object.hasOwn(w,'chronicle'))
    backfill(w)
  }
  check(validateChronicle(w))
  return {w,land,known,...(id?{id}:{})}
}

type Store=Pick<Storage,'getItem'|'setItem'>
export class Session {
  status:'ok'|'conflict'|'broken'|'disabled'='ok'
  private last:string|null=null
  initial?:Loaded
  constructor(private storage:Store|null){
    try{this.last=storage!.getItem(KEY)}catch{this.status='disabled'}
    if(this.last!==null)try{this.initial=restore(this.last)}catch{this.status='broken'}
  }
  // 手动保存点只由玩家主动替换。读取失败不能损坏正在运行的世界。
  point(){
    const raw=this.storage?.getItem(MANUAL)
    return raw==null?null:restore(raw)
  }
  savePoint(state:Journey){
    if(!this.save(state))return false
    try{this.storage!.setItem(MANUAL,this.last!);return true}
    catch{return false}
  }
  save(state:Journey,replaceBroken=false){
    if(this.status!=='ok'&&!(replaceBroken&&this.status==='broken'))return false
    try{
      if(this.storage!.getItem(KEY)!==this.last){this.status='conflict';return false}
      const next=encode(state)
      if(next!==this.last)this.storage!.setItem(KEY,next)
      this.last=next
      this.status='ok'
      return true
    }catch{
      this.status='disabled'
      return false
    }
  }
}
