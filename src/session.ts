import { createRun, restore, save, type Run } from './game'

export type Panel='pack'|'settings'|'help'|'restart'|'import'|null
export type Session={
  run:Run; paused:boolean; low:boolean; speed:1|2|3; panel:Panel
  pending?:Run; storage:'local'|'blocked'|'isolated'|'invalid'
}
const KEY='tiny-abyss.v1'
export const freshSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
export function loadSession(query:URLSearchParams):Session {
  const isolated=query.has('seed')||query.has('capture')
  const s:Session={run:createRun(query.has('seed')?Number(query.get('seed')):freshSeed()),paused:false,low:false,speed:1,panel:null,storage:isolated?'isolated':'local'}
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
  } catch {s.storage='invalid'}
  return s
}

export function persist(s:Session){
  if(s.storage==='isolated'||s.storage==='invalid')return
  try{
    localStorage.setItem(KEY,JSON.stringify({run:s.run,low:s.low,speed:s.speed}))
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
