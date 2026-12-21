import type {World} from './adventure'
import {clearLine,route,walkable,type Land,type Point} from './map'
import {newVillage} from './village-effects'
import {door,jobs,kinds,motions,names,type Load,type Moment} from './village-types'
import {legalPlot,syncPlots} from './village-land'
import {bill,plot,shortage} from './village-plan'

export function validateVillage(w:World,l:Land){
  const v=w.village,t=w.time,base=newVillage(w.seed)
  const keys=(a:object,b:object)=>a&&!Array.isArray(a)&&typeof a==='object'&&Object.keys(a).length===Object.keys(b).length&&
    Object.keys(b).every(key=>Object.hasOwn(a,key))
  const uint=(a:number,max=0xffffffff)=>Number.isInteger(a)&&a>=0&&a<=max
  const number=(a:number,max=t)=>Number.isFinite(a)&&a>=0&&a<=max
  const text=(s:string)=>typeof s==='string'&&s.length<=100&&!/[<>\x00-\x1f]/.test(s)
  const load=(a:Load)=>keys(a,base.spent)&&uint(a.wood)&&uint(a.ore)
  const list=(a:Moment[],max:number)=>Array.isArray(a)&&a.length<=max&&a.every((e,i)=>
    keys(e,{time:0,text:''})&&number(e.time,i?a[i-1].time:t)&&text(e.text))
  if(!keys(v,base)||!keys(v.npc,base.npc)||!Array.isArray(v.plots)||v.plots.length>kinds.length||
    !load(v.spent)||!load(v.carry)||v.carry.ore+v.carry.wood>2||!list(v.history,40)||!text(v.reason)||
    ![v.missed,v.raised,v.repairs,v.meals,v.pauses,v.rested].every(n=>uint(n))||
    ![v.hunger,v.fatigue,v.fear,v.faith].every(n=>number(n,100))||!uint(v.food,4)||!uint(v.tools,8)||
    !number(v.crop,1)||!number(v.worked,5.1)||![v.since,v.started,v.lastPrayer].every(x=>number(x))||
    !number(v.rethink,t+60)||!number(v.interrupted,t+16)||!motions.includes(v.motion)||
    typeof v.repair!=='boolean'||v.job!==null&&!jobs.includes(v.job)||!load(v.cache)||v.cache.wood+v.cache.ore>6)return false
  const n=v.npc
  if(n.id!==101||!motions.includes(n.action)||n.trait!==base.npc.trait||!number(n.hunger,100)||!number(n.fatigue,100)||
    !uint(n.bread,2)||!uint(n.parcels)||n.coins+n.parcels+n.bread>2*n.exchanges||!uint(n.food,8)||!uint(n.bond,100)||!uint(n.wood,2)||!uint(n.herb,100000)||!uint(n.coins)||
    ![n.exchanges,n.helps,n.harvests].every(a=>uint(a))||n.coins>2*n.exchanges||
    ![n.intent,n.thought,n.goal].every(text)||!list(n.memory,12)||!number(n.since)||!number(n.until,t+7)||
    !number(n.tradeAt,t+46)||!number(n.fearUntil,t+15)||!uint(n.site+1,w.sites.length)||
    !Number.isFinite(n.facing)||Math.abs(n.facing)>Math.PI)return false
  const built=new Set<string>()
  let upgrades=0
  for(const p of v.plots){
    if(!p||!keys(p,{x:0,z:0,kind:'',level:0,stage:0,work:0,hp:0,uses:0,finished:0,usedAt:0,wood:0,ore:0})||
      !kinds.includes(p.kind)||built.has(p.kind)||!legalPlot(l,p,v.plots.filter(a=>a!==p))||
      typeof p.x!=='number'||typeof p.z!=='number'||!uint(p.level,names[p.kind].length)||!uint(p.stage,4)||!uint(p.hp,100)||!uint(p.uses)||
      !number(p.work,4)||!number(p.finished)||!number(p.usedAt)||!uint(p.wood)||!uint(p.ore))return false
    if(p.kind===v.project){
      const cost=bill(p,v.repair),need=shortage(w,p)
      if(p.stage===4||v.repair&&!p.level||!v.repair&&p.level===names[p.kind].length||need.wood<0||need.ore<0||
        (p.work||p.stage||v.job==='work')&&(p.wood!==cost.wood||p.ore!==cost.ore))return false
    }else if(!p.level||p.stage!==4||p.wood||p.ore||p.work)return false
    if(p.level>1)upgrades++
    built.add(p.kind)
  }
  if(v.raised!==upgrades||v.project!==null&&!built.has(v.project)||
    !v.project&&(v.repair||['fetch','work','haul'].includes(v.job??''))||
    (v.job==='haul')!==(v.carry.ore+v.carry.wood>0)||v.crop&&!plot(w,'field')?.level)return false
  syncPlots(l,v.plots)
  const point=(p:Point)=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&walkable(l,p.x,p.z)
  const path=(a:Point&{route:Point[]})=>point(a)&&Array.isArray(a.route)&&a.route.length<=256&&
    a.route.every((p,i)=>point(p)&&clearLine(l,i?a.route[i-1]:a,p))
  // 倒地后原石道可能被收回。坐标边界仍由 validateUnit 检查，复活从合法出生点开始。
  return path(n)&&[w.hero,...w.actors].every(a=>point(a.spawn)&&(a.hp?path(a):!a.route.length))&&
    v.plots.every(p=>point(door(p))&&route(l,l.sites[0],door(p)).length)
}
