import { createRun, restore, save, type Run } from './game'

export type Panel='pack'|'settings'|'help'|'restart'|'import'|null
export type Session={
  run:Run; paused:boolean; low:boolean; speed:1|2|3; panel:Panel
  pending?:Run; storage:'local'|'blocked'|'isolated'|'invalid'
  /** 本窗口读取/写入时的存档修订号；他人先写后本窗口检测冲突。 */
  revision:number; conflict:boolean
}
const KEY='tiny-abyss.v1'
export const freshSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
export function loadSession(query:URLSearchParams):Session {
  const isolated=query.has('seed')||query.has('capture')
  const s:Session={run:createRun(query.has('seed')?Number(query.get('seed')):freshSeed()),paused:false,low:false,speed:1,panel:null,storage:isolated?'isolated':'local',revision:0,conflict:false}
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
    if(Number.isInteger(data.revision))s.revision=data.revision
  } catch {s.storage='invalid'}
  return s
}

export function persist(s:Session){
  if(s.storage==='isolated'||s.storage==='invalid'||s.conflict)return
  try{
    const raw=localStorage.getItem(KEY)
    let stored=0
    if(raw){try{const d=JSON.parse(raw);if(Number.isInteger(d.revision))stored=d.revision}catch{s.conflict=true;return}}
    if(stored!==s.revision){s.conflict=true;return}
    s.revision=stored+1
    localStorage.setItem(KEY,JSON.stringify({run:s.run,low:s.low,speed:s.speed,revision:s.revision}))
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
