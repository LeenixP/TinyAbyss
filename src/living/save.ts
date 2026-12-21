import { createWorld, capacity, load, type World, type Actor } from './adventure'
import { makeLand, type Point, type Land, dist } from './map'

export const KEY='tiny-abyss.living.2'
export type Journey={w:World,known:number[]}
export type Loaded=Journey & {land:Land}
export function chart(known:number[],p:Point){
  const x=Math.floor((p.x+24)/2),z=Math.floor((p.z+16)/2)
  for(let j=Math.max(0,z-3);j<Math.min(16,z+4);j++)
    for(let i=Math.max(0,x-3);i<Math.min(24,x+4);i++)
      if((i*2-23-p.x)**2+(j*2-15-p.z)**2<29)known[j*24+i]=1
}
export function encode({w,known}:Journey){
  return JSON.stringify({format:'TinyAbyss/Living',version:1,w,known})
}
const uint=(n:number,max=0xffffffff,min=0)=>Number.isInteger(n)&&n>=min&&n<=max
const real=(n:number,min=0,max=1e10)=>Number.isFinite(n)&&n>=min&&n<=max
const point=(p:Point)=>p && real(p.x,-22,22)&&real(p.z,-14,14)
const label=(s:string)=>typeof s==='string'&&s.length<100&&!/[<>]/.test(s)
function check(ok:unknown):asserts ok {if(!ok)throw new Error('无法识别或已损坏的松灯谷存档')}
function validateUnit(a:Actor,base:Actor,w:World){
  check(point(a)&&point(a.spawn)&&dist(a.spawn,base.spawn)<.001&&point(a.aim))
  check(a.id===base.id&&a.kind===base.kind&&real(a.facing,-10,10))
  check(a.maxHp===base.maxHp+(a.id?0:4*(w.rank-1))&&real(a.hp,0,a.maxHp))
  check(['idle','walk','run','attack','shoot','gather','rest','down','drink'].includes(a.action))
  check((a.action==='down')===(a.hp===0))
  check(a.action!=='gather'||(!a.id&&w.site>0))
  check(real(a.since,0,w.time)&&real(a.hitAt,-10,w.time)&&real(a.nextAt)&&real(a.coolAt)&&real(a.respawnAt))
  check(uint(a.target,w.actors.length,-1)&&Array.isArray(a.route)&&a.route.length<=256&&a.route.every(point))
}
export function restore(raw:string):Loaded{
  check(typeof raw==='string'&&raw.length<=400000)
  const data=JSON.parse(raw)
  check(data?.format==='TinyAbyss/Living'&&data.version===1)
  const {w,known}=data as Journey
  check(Array.isArray(known)&&known.length===384&&known.every(n=>n===0||n===1))
  check(w&&uint(w.seed)&&uint(w.rng)&&real(w.time)&&real(w.restUntil))
  const land=makeLand(w.seed),base=createWorld(land)
  check(uint(w.level,3,1)&&uint(w.rank,6,1)&&uint(w.xp,w.rank*10-1))
  check(uint(w.trips)&&uint(w.kills)&&uint(w.falls)&&label(w.intent))
  check(['safe','bold','balanced'].includes(w.stance)&&[w.auto,w.manual,w.bow].every(v=>typeof v==='boolean'))
  check(w.weapon==='sword'||w.weapon==='bow'&&w.bow)
  for(const s of [w.stock,w.bag])check(s&&[s.wood,s.ore,s.herb,s.gold].every(v=>uint(v)))
  check(load(w)<=capacity(w))
  check(Array.isArray(w.sites)&&w.sites.length===land.sites.length&&w.sites.every(s=>typeof s.seen==='boolean'&&real(s.readyAt)))
  check(uint(w.site,w.sites.length-1,-1)&&uint(w.focus,base.actors.length,-1)&&(w.goal===null||point(w.goal)))
  check(w.site<0||w.goal&&dist(w.goal,land.sites[w.site])<.001)
  check(Array.isArray(w.actors)&&w.actors.length===base.actors.length)
  validateUnit(w.hero,base.hero,w)
  w.actors.forEach((a,i)=>validateUnit(a,base.actors[i],w))
  check(Array.isArray(w.arrows)&&w.arrows.length<=64&&w.arrows.every(a=>point(a)&&point(a.from)&&point(a.to)&&uint(a.owner,w.actors.length)))
  check(Array.isArray(w.log)&&w.log.length<=32&&w.log.every(m=>real(m.time,0,w.time)&&label(m.text)))
  return {w,land,known}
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
