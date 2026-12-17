import { createRun, monsters, restore, rooms, save, type Run } from './game'
import { outfits } from './content/landscapes'

export type Panel='pack'|'settings'|'help'|'restart'|'import'|'codex'|null
export interface Archive {
  version:1
  /** 首次击杀的怪物 ID，按首次记录顺序。 */
  kills:string[]
  /** 已结算通关次数（每局只计一次）。 */
  wins:number
  /** 已解锁外观 ID。 */
  outfits:string[]
  /** 已达成成就 ID。 */
  achievements:string[]
  /** 无尽模式到达过的最高轮次（从 1 起），旧档案缺省 0。 */
  best:number
}
export type Session={
  run:Run; paused:boolean; low:boolean; speed:1|2|3; panel:Panel
  /** 是否开启音效；默认静音，随本机设置保存。 */
  sound:boolean
  pending?:Run; storage:'local'|'blocked'|'isolated'|'invalid'
  /** 本窗口读取/写入时的存档修订号；他人先写后本窗口检测冲突。 */
  revision:number; conflict:boolean
  /** 独立图鉴与长期档案，不随导入本局存档改写。 */
  archive:Archive
  /** 当前局来自导入存档时，不把其中的击杀写入档案。 */
  imported:boolean
}
export type Store={getItem(key:string):string|null;setItem(key:string,value:string):void}
const KEY='tiny-abyss.v1'
export const ARCHIVE_KEY='tiny-abyss.archive.v1'
/** 成就与首胜解锁外观 ID。 */
export const FIRST_WIN='first-win'
export const FIRST_WIN_OUTFIT='frostblue'
export interface AchievementDef{id:string;name:string;description:string;outfit?:string}
/** 成就表：outfit 为达成后解锁的外观 ID。 */
export const ACHIEVEMENTS:AchievementDef[]=[
  {id:FIRST_WIN,name:'首胜',description:'首次通关标准模式',outfit:FIRST_WIN_OUTFIT},
  {id:'hard-win',name:'淬火',description:'在困难规则下通关',outfit:'embergold'},
  {id:'endless-5',name:'余烬不熄',description:'无尽模式进入第 5 轮',outfit:'voidviolet'},
  {id:'endless-10',name:'深渊行者',description:'无尽模式进入第 10 轮',outfit:'verdant'},
  {id:'endless-20',name:'尽头回望',description:'无尽模式进入第 20 轮'}
]
const defaultStore=():Store|null=>{try{return typeof localStorage==='undefined'?null:localStorage}catch{return null}}
export const freshSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
export const emptyArchive=():Archive=>({version:1,kills:[],wins:0,outfits:[],achievements:[],best:0})

/** 校验独立档案；未知版本或损坏数据返回 null，调用方保留原存储不覆盖。 */
export function parseArchive(raw:string|null|undefined):Archive|null {
  if(!raw)return null
  try{
    const d=JSON.parse(raw)
    if(!d||d.version!==1||!Number.isInteger(d.wins)||d.wins<0)return null
    const ids=(v:unknown,valid:(id:string)=>boolean)=>
      Array.isArray(v)&&v.every((id:unknown)=>typeof id==='string'&&valid(id))&&new Set(v).size===v.length
    if(!ids(d.kills,id=>monsters.some(m=>m.id===id)))return null
    if(!ids(d.outfits,id=>Object.hasOwn(outfits,id))||!ids(d.achievements,id=>ACHIEVEMENTS.some(a=>a.id===id)))return null
    const best=d.best===undefined?0:d.best
    if(!Number.isInteger(best)||best<0||best>9999)return null
    return {version:1,kills:[...d.kills],wins:d.wins,outfits:[...d.outfits],achievements:[...d.achievements],best}
  }catch{return null}
}

export function loadArchive(store:Store|null=defaultStore()):Archive {
  if(!store)return emptyArchive()
  try{return parseArchive(store.getItem(ARCHIVE_KEY))??emptyArchive()}catch{return emptyArchive()}
}

/** 合并两份档案：击杀/外观/成就取并集，通关次数取较大值。 */
function mergeArchive(stored:Archive,local:Archive):Archive {
  const merged:Archive={version:1,kills:[...stored.kills],wins:Math.max(stored.wins,local.wins),
    outfits:[...stored.outfits],achievements:[...stored.achievements],best:Math.max(stored.best,local.best)}
  for(const id of local.kills)if(!merged.kills.includes(id))merged.kills.push(id)
  for(const id of local.outfits)if(!merged.outfits.includes(id))merged.outfits.push(id)
  for(const id of local.achievements)if(!merged.achievements.includes(id))merged.achievements.push(id)
  return merged
}

/** 写入前与存储中的档案合并，避免多窗口互相覆盖；已有未知版本时拒绝覆盖。 */
export function saveArchive(archive:Archive,store:Store|null=defaultStore()):boolean {
  if(!store)return false
  try{
    const raw=store.getItem(ARCHIVE_KEY)
    if(raw!==null){
      const stored=parseArchive(raw)
      if(!stored)return false
      Object.assign(archive,mergeArchive(stored,archive))
    }
    store.setItem(ARCHIVE_KEY,JSON.stringify(archive))
    return true
  }catch{return false}
}

/** 复用本局击杀状态：已清房间的全部怪物 + 当前房间倒下的怪物。 */
export function defeatedMonsters(run:Run):string[] {
  const out:string[]=[]
  for(let i=0;i<run.room;i++)out.push(...rooms[run.plan[i]].spawns.map(s=>s.monster))
  const spawns=rooms[run.plan[run.room]].spawns
  for(const a of run.actors)if(a.id>0&&a.hp===0&&spawns[a.id-1])out.push(spawns[a.id-1].monster)
  return out
}

/** 只追加尚未记录的首次击杀，保持首次击杀顺序。 */
export function recordKills(archive:Archive,kills:string[]):boolean {
  let changed=false
  for(const id of kills)if(!archive.kills.includes(id)){archive.kills.push(id);changed=true}
  return changed
}

/** 胜利结算：同一局只发一次首胜成就与外观解锁，重复读取或读档不会再次发奖。 */
/** 记入成就，并解锁它附带的外观；已记录则不变。 */
function grant(archive:Archive,id:string):boolean {
  const def=ACHIEVEMENTS.find(a=>a.id===id)
  if(!def)return false
  let changed=false
  if(!archive.achievements.includes(id)){archive.achievements.push(id);changed=true}
  if(def.outfit&&!archive.outfits.includes(def.outfit)){archive.outfits.push(def.outfit);changed=true}
  return changed
}

/** 胜利结算：同一局只发一次首胜成就与外观解锁，困难通关另发淬火；重复读取或读档不会再次发奖。 */
export function settleRun(archive:Archive,run:Run):boolean {
  if(run.phase!=='won'||run.rewarded)return false
  run.rewarded=true
  archive.wins+=1
  grant(archive,FIRST_WIN)
  if(run.rule==='hard')grant(archive,'hard-win')
  return true
}

/** 无尽结算：记录到达过的最高轮次，并按轮次发放成就与外观；幂等，可随时调用。 */
export function settleEndless(archive:Archive,run:Run):boolean {
  if(!run.endless)return false
  const reached=run.cycle+1
  let changed=false
  if(reached>archive.best){archive.best=reached;changed=true}
  for(const a of ACHIEVEMENTS){
    if(!a.id.startsWith('endless-'))continue
    if(reached>=Number(a.id.slice(8)))changed=grant(archive,a.id)||changed
  }
  return changed
}

export function loadSession(query:URLSearchParams):Session {
  const isolated=query.has('seed')||query.has('capture')
  const s:Session={run:createRun(query.has('seed')?Number(query.get('seed')):freshSeed()),paused:false,low:false,speed:1,panel:null,sound:false,storage:isolated?'isolated':'local',revision:0,conflict:false,archive:isolated?emptyArchive():loadArchive(),imported:false}
  if(isolated)return s
  let raw
  try{raw=localStorage.getItem(KEY)}catch{s.storage='blocked'}
  if(!raw)return s
  try{
    const data=JSON.parse(raw)
    s.run=restore(JSON.stringify(data.run))
    s.paused=s.run.phase==='battle'
    if([1,2,3].includes(data.speed))s.speed=data.speed
    s.low=data.low===true
    s.sound=data.sound===true
    if(Number.isInteger(data.revision))s.revision=data.revision
  } catch {s.storage='invalid'}
  return s
}

export function persist(s:Session){
  if(s.storage!=='isolated'&&s.storage!=='invalid'&&!s.imported&&!s.conflict){
    let changed=recordKills(s.archive,defeatedMonsters(s.run))
    if(settleRun(s.archive,s.run))changed=true
    if(settleEndless(s.archive,s.run))changed=true
    if(changed)saveArchive(s.archive)
  }
  if(s.storage==='isolated'||s.storage==='invalid'||s.conflict)return
  try{
    const raw=localStorage.getItem(KEY)
    let stored=0
    if(raw){try{const d=JSON.parse(raw);if(Number.isInteger(d.revision))stored=d.revision}catch{s.conflict=true;return}}
    if(stored!==s.revision){s.conflict=true;return}
    s.revision=stored+1
    localStorage.setItem(KEY,JSON.stringify({run:s.run,low:s.low,speed:s.speed,sound:s.sound,revision:s.revision}))
    s.storage='local'
  }catch{s.storage='blocked'}
}

export function download(run:Run) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([save(run)],{type:'application/json'}))
  link.download='TinyAbyss-'+run.seed+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
