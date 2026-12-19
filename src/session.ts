import { borrowKinds, classes, createRun, monsters, restore, rooms, save, SLOTS, type BorrowKind, type Run } from './game'
import { outfits } from './content/landscapes'

export type Panel='pack'|'settings'|'help'|'restart'|'import'|'codex'|null
export type EmblemId='win-knight'|'win-priest'|'borrow-hammer'|'borrow-frost'
export interface EmblemDef{id:EmblemId;name:string;description:string;kind:'class'|'borrow';ref:string}
/** 门徽只记录展示成就，不向下一局提供属性或资源。 */
export const EMBLEMS:EmblemDef[]=[
  {id:'win-knight',name:'余烬骑士 · 标准胜利',description:'以余烬骑士通关标准模式。',kind:'class',ref:'knight'},
  {id:'win-priest',name:'星辉祭司 · 标准胜利',description:'以星辉祭司通关标准模式。',kind:'class',ref:'priest'},
  {id:'borrow-hammer',name:'熔火余震 · 带招胜',description:'借熔火余震击败一位首领。',kind:'borrow',ref:'hammer'},
  {id:'borrow-frost',name:'寒霜回响 · 带招胜',description:'借寒霜回响击败一位首领。',kind:'borrow',ref:'frost'}
]
const EMBLEM_IDS=new Set(EMBLEMS.map(e=>e.id))
const CLASS_IDS=classes.map(c=>c.id)
const defaultWinsByClass=():Record<string,number>=>Object.fromEntries(CLASS_IDS.map(id=>[id,0]))
export interface Archive {
  version:1
  /** 首次击杀的怪物 ID，按首次记录顺序。 */
  kills:string[]
  /** 已结算通关次数（每局只计一次）。 */
  wins:number
  /** 各职业标准模式通关次数；旧档案缺省全为 0。 */
  winsByClass:Record<string,number>
  /** 已解锁外观 ID。 */
  outfits:string[]
  /** 已达成成就 ID。 */
  achievements:string[]
  /** 无尽模式到达过的最高轮次（从 1 起），旧档案缺省 0。 */
  best:number
  /** 无尽模式实际击败首领的最高轮次（从 1 起），旧档案缺省 0。 */
  cleared:number
  /** 展示用门徽 ID；旧档案缺省为空。 */
  emblems:string[]
  /** 最近一次计入标准胜场的会话修订号，用于跨键写入后恢复结算标记。 */
  winRevision:number
}
/** 一次结算或写入新增的档案内容；未新增的数组为空，计数与轮次为 0。 */
export interface ArchiveDelta {
  kills:string[]
  wins:number
  winsByClass:Record<string,number>
  outfits:string[]
  achievements:string[]
  emblems:string[]
  /** 本次刷新的最远到达轮次；未刷新为 0。 */
  best:number
  /** 本次刷新的实际击败轮次；未刷新为 0。 */
  cleared:number
}
export type Session={
  run:Run; paused:boolean; low:boolean; speed:1|2|3; panel:Panel
  /** 是否开启音效；默认静音，随本机设置保存。 */
  sound:boolean
  pending?:Run; storage:'local'|'blocked'|'isolated'|'invalid'
  /** 本窗口读取/写入时的存档修订号；他人先写后本窗口检测冲突。 */
  revision:number; conflict:boolean
  /** 仅本窗口保留读失败的原文，用户确认替换时逐字核对。 */
  invalidRaw?:string
  /** 独立图鉴与长期档案，不随导入本局存档改写。 */
  archive:Archive
  /** 导入局及其后续进度均不计入本机档案。 */
  imported:boolean
  viewing?:boolean
  resultDelta?:ArchiveDelta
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
export const emptyArchive=():Archive=>({version:1,kills:[],wins:0,winsByClass:defaultWinsByClass(),outfits:[],achievements:[],best:0,cleared:0,emblems:[],winRevision:0})
export const emptyArchiveDelta=():ArchiveDelta=>({kills:[],wins:0,winsByClass:{},outfits:[],achievements:[],emblems:[],best:0,cleared:0})
export function hasArchiveDelta(delta:ArchiveDelta):boolean {
  return delta.kills.length>0||delta.wins>0||Object.values(delta.winsByClass).some(n=>n>0)||
    delta.outfits.length>0||delta.achievements.length>0||delta.emblems.length>0||delta.best>0||delta.cleared>0
}
function addIds(target:string[],ids:string[]) {
  for(const id of ids)if(!target.includes(id))target.push(id)
}
function mergeDelta(target:ArchiveDelta,source:ArchiveDelta):ArchiveDelta {
  addIds(target.kills,source.kills)
  target.wins+=source.wins
  for(const [id,n] of Object.entries(source.winsByClass))target.winsByClass[id]=(target.winsByClass[id]??0)+n
  addIds(target.outfits,source.outfits)
  addIds(target.achievements,source.achievements)
  addIds(target.emblems,source.emblems)
  target.best=Math.max(target.best,source.best)
  target.cleared=Math.max(target.cleared,source.cleared)
  return target
}

function parseWinsByClass(v:unknown,wins:number):Record<string,number>|null {
  if(v===undefined)return defaultWinsByClass()
  if(!v||typeof v!=='object'||Array.isArray(v))return null
  const src=v as Record<string,unknown>
  if(Object.keys(src).some(id=>!CLASS_IDS.includes(id)))return null
  const out=defaultWinsByClass()
  for(const id of CLASS_IDS){
    const n=src[id]
    if(n===undefined)continue
    if(!Number.isInteger(n)||(n as number)<0||(n as number)>999999)return null
    out[id]=n as number
  }
  if(Object.values(out).reduce((sum,n)=>sum+n,0)>wins)return null
  return out
}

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
    const winsByClass=parseWinsByClass(d.winsByClass,d.wins)
    if(!winsByClass)return null
    const best=d.best===undefined?0:d.best
    if(!Number.isInteger(best)||best<0||best>9999)return null
    const cleared=d.cleared===undefined?0:d.cleared
    if(!Number.isInteger(cleared)||cleared<0||cleared>9999||cleared>best)return null
    const emblems=d.emblems===undefined?[]:d.emblems
    if(!ids(emblems,id=>EMBLEM_IDS.has(id as EmblemId)))return null
    const winRevision=d.winRevision??0
    if(!Number.isSafeInteger(winRevision)||winRevision<0)return null
    return {version:1,kills:[...d.kills],wins:d.wins,winsByClass,outfits:[...d.outfits],achievements:[...d.achievements],best,cleared,emblems:[...emblems],winRevision}
  }catch{return null}
}

export function loadArchive(store:Store|null=defaultStore()):Archive {
  if(!store)return emptyArchive()
  try{return parseArchive(store.getItem(ARCHIVE_KEY))??emptyArchive()}catch{return emptyArchive()}
}

function cloneArchive(archive:Archive):Archive {
  return {version:1,kills:[...archive.kills],wins:archive.wins,winsByClass:{...archive.winsByClass},outfits:[...archive.outfits],
    achievements:[...archive.achievements],best:archive.best,cleared:archive.cleared,emblems:[...archive.emblems],winRevision:archive.winRevision}
}

/** 合并两份档案：记录类取并集，通关、职业胜场与轮次取较大值。 */
function mergeArchive(stored:Archive,local:Archive):Archive {
  const winsByClass=defaultWinsByClass()
  for(const id of CLASS_IDS)winsByClass[id]=Math.max(stored.winsByClass?.[id]??0,local.winsByClass?.[id]??0)
  const wins=Math.max(stored.wins,local.wins,Object.values(winsByClass).reduce((sum,n)=>sum+n,0))
  const merged:Archive={version:1,kills:[...stored.kills],wins,winsByClass,
    outfits:[...stored.outfits],achievements:[...stored.achievements],best:Math.max(stored.best,local.best),
    cleared:Math.max(stored.cleared,local.cleared),emblems:[...stored.emblems],winRevision:Math.max(stored.winRevision,local.winRevision)}
  for(const id of local.kills)if(!merged.kills.includes(id))merged.kills.push(id)
  for(const id of local.outfits)if(!merged.outfits.includes(id))merged.outfits.push(id)
  for(const id of local.achievements)if(!merged.achievements.includes(id))merged.achievements.push(id)
  for(const id of local.emblems)if(!merged.emblems.includes(id))merged.emblems.push(id)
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

/** 记入成就，并解锁它附带的外观；已记录则不变。 */
function grant(archive:Archive,id:string,delta?:ArchiveDelta):boolean {
  const def=ACHIEVEMENTS.find(a=>a.id===id)
  if(!def)return false
  let changed=false
  if(!archive.achievements.includes(id)){archive.achievements.push(id);if(delta)delta.achievements.push(id);changed=true}
  if(def.outfit&&!archive.outfits.includes(def.outfit)){archive.outfits.push(def.outfit);if(delta)delta.outfits.push(def.outfit);changed=true}
  return changed
}

/** 标准胜利结算：按职业记胜场与门徽，首胜/困难另发成就外观；同一局只结算一次。 */
export function settleRun(archive:Archive,run:Run):ArchiveDelta {
  const delta=emptyArchiveDelta()
  if(run.endless||run.phase!=='won'||run.rewarded)return delta
  run.rewarded=true
  archive.wins+=1
  delta.wins=1
  const emblem=EMBLEMS.find(e=>e.kind==='class'&&e.ref===run.classId)?.id
  if(emblem){
    archive.winsByClass ??= defaultWinsByClass()
    archive.winsByClass[run.classId]=(archive.winsByClass[run.classId]??0)+1
    delta.winsByClass[run.classId]=1
    archive.emblems ??= []
    if(!archive.emblems.includes(emblem)){archive.emblems.push(emblem);delta.emblems.push(emblem)}
  }
  grant(archive,FIRST_WIN,delta)
  if(run.rule==='hard')grant(archive,'hard-win',delta)
  return delta
}

function currentBossDefeated(run:Run):boolean {
  if(run.room!==SLOTS-1)return false
  const hero=run.actors[0]
  return !!hero&&hero.hp>0&&run.actors.slice(1).every(a=>a.hp===0)&&run.clearedAt!==null
}
function defeatedCycles(run:Run):number {
  if(!run.endless)return 0
  return run.cycle+(run.phase==='camp'||currentBossDefeated(run)?1:0)
}
function clearedBorrow(run:Run):BorrowKind|null {
  const kind=run.phase==='camp'?run.camp?.clearedBorrow:null
  return kind&&borrowKinds.includes(kind)?kind:null
}

/** 无尽结算：分别记录到达与实际击败轮次，按到达轮次发奖，并记录带招击败首领的门徽；幂等。 */
export function settleEndless(archive:Archive,run:Run):ArchiveDelta {
  const delta=emptyArchiveDelta()
  if(!run.endless||run.phase==='ready')return delta
  const reached=run.cycle+1
  if(reached>archive.best){archive.best=reached;delta.best=reached}
  const cleared=defeatedCycles(run)
  if(cleared>archive.cleared){archive.cleared=cleared;delta.cleared=cleared}
  for(const a of ACHIEVEMENTS){
    if(!a.id.startsWith('endless-'))continue
    if(reached>=Number(a.id.slice(8)))grant(archive,a.id,delta)
  }
  const borrowed=clearedBorrow(run)
  const emblem=borrowed?EMBLEMS.find(e=>e.kind==='borrow'&&e.ref===borrowed)?.id:undefined
  if(emblem){
    archive.emblems ??= []
    if(!archive.emblems.includes(emblem)){archive.emblems.push(emblem);delta.emblems.push(emblem)}
  }
  return delta
}

export function loadSession(query:URLSearchParams,store:Store|null=defaultStore()):Session {
  const isolated=query.has('seed')||query.has('capture')
  const s:Session={run:createRun(query.has('seed')?Number(query.get('seed')):freshSeed()),paused:false,low:false,speed:1,panel:null,sound:false,storage:isolated?'isolated':'local',revision:0,conflict:false,archive:isolated?emptyArchive():loadArchive(store),imported:false}
  if(isolated)return s
  if(!store){s.storage='blocked';return s}
  let raw
  try{raw=store.getItem(KEY)}catch{s.storage='blocked'}
  if(raw==null)return s
  try{
    const data=JSON.parse(raw)
    if(Number.isSafeInteger(data.revision)&&data.revision>=0)s.revision=data.revision
    s.run=restore(JSON.stringify(data.run))
    s.paused=s.run.phase==='battle'
    if([1,2,3].includes(data.speed))s.speed=data.speed
    s.low=data.low===true
    s.sound=data.sound===true
    s.imported=data.imported===true
    if(!s.imported&&s.revision>0&&s.run.phase==='won'&&s.archive.winRevision===s.revision)s.run.rewarded=true
  } catch {s.storage='invalid';s.invalidRaw=raw}
  return s
}

/** 先保存通过修订号检查的会话，再提交档案增量；档案记录计胜修订号供重载去重。 */
export function persist(s:Session,store:Store|null=defaultStore()):ArchiveDelta {
  const delta=emptyArchiveDelta()
  if(s.storage==='isolated'||s.storage==='invalid'||s.conflict)return delta
  if(!store){s.storage='blocked';return delta}
  let raw:string|null
  try{raw=store.getItem(KEY)}catch{s.storage='blocked';return delta}
  let stored=0
  if(s.invalidRaw!==undefined){
    if(raw!==s.invalidRaw){s.conflict=true;return delta}
    stored=s.revision
  }else if(raw!==null){
    try{const d=JSON.parse(raw);if(Number.isSafeInteger(d.revision)&&d.revision>=0)stored=d.revision}catch{s.conflict=true;return delta}
  }
  if(stored!==s.revision){s.conflict=true;return delta}
  try{
    const revision=stored+1
    store.setItem(KEY,JSON.stringify({run:s.run,low:s.low,speed:s.speed,sound:s.sound,revision,imported:s.imported}))
    s.revision=revision
    delete s.invalidRaw
    s.storage='local'
  }catch{s.storage='blocked';return delta}
  if(s.imported)return delta
  try{
    const archiveRaw=store.getItem(ARCHIVE_KEY)
    const storedArchive=parseArchive(archiveRaw)
    if(archiveRaw!==null&&!storedArchive)return delta
    const base=storedArchive?mergeArchive(storedArchive,s.archive):cloneArchive(s.archive)
    const pendingRun={...s.run}
    for(const id of defeatedMonsters(s.run))if(!base.kills.includes(id)){base.kills.push(id);delta.kills.push(id)}
    mergeDelta(delta,settleRun(base,pendingRun))
    mergeDelta(delta,settleEndless(base,s.run))
    if(hasArchiveDelta(delta)){
      if(delta.wins)base.winRevision=s.revision
      store.setItem(ARCHIVE_KEY,JSON.stringify(base))
      s.run.rewarded=pendingRun.rewarded
    }
    Object.assign(s.archive,base)
  }catch{return emptyArchiveDelta()}
  return delta
}

export function download(run:Run) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([save(run)],{type:'application/json'}))
  link.download='TinyAbyss-'+run.seed+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
