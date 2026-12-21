import type { World } from './adventure'
import { clearLine,dist,type Land } from './map'
import { merchantContext,merchantGoal } from './society'
import type { DecisionRequest,Perception } from './decision'
import { recollect } from './chronicle'
import { villageTitle } from './village-plan'

export function perceive(w:World,l:Land,actor:'hero'|'merchant',limit=4):Perception{
  if(actor==='merchant'){
    const p=merchantContext(w,l)
    return {name:p.name,role:p.role,location:p.location,personality:p.personality,
      memories:recollect(w,actor,p.memories,limit),intent:p.intent,relationship:p.relationship,interaction:p.request}
  }
  const m=w.mind,s=w.society,h=w.hero
  const visible=w.actors.filter(a=>a.hp&&dist(h,a)<5.8&&clearLine(l,h,a))
  const places=l.sites.filter(p=>w.sites[p.id].seen).sort((a,b)=>dist(a,h)-dist(b,h))
  const score=(a:typeof m.memories[number])=>a.time+a.importance*20+(a.site===w.site&&a.site>=0?60:0)
  const memories=m.memories.slice().sort((a,b)=>score(b)-score(a)).slice(0,limit)
  return {
    name:'洛安',role:'冒险者',personality:{...m.traits},health:Math.floor(h.hp),maxHealth:h.maxHp,
    needs:{...m.needs,hunger:Math.round(w.village.hunger),fatigue:Math.round(w.village.fatigue)},
    project:villageTitle(w)||undefined,work:w.village.motion==='idle'?undefined:w.intent,
    guardianTrust:m.trust,promise:m.advice?.id,emotion:m.mood,relationship:s.met?s.bond:null,
    inventory:{...w.bag},stock:{...w.stock},intent:m.thought,
    location:places[0]&&dist(places[0],h)<5?places[0].name:'路上',known:places.map(p=>p.name),
    nearby:visible.map(a=>a.kind+(a.target===0?'·正在攻击我':'')),
    memories:recollect(w,actor,memories.map(a=>a.text),limit),interaction:merchantGoal(w,l)
  }
}
export function envelope(w:World,l:Land,actor:'hero'|'merchant',limit=4){
  const m=w.mind,s=w.society,hero=actor==='hero',tick=Math.round(w.time*30)
  const version=hero?m.serial:s.revision
  const perception=perceive(w,l,actor,limit)
  // 鹿离开视野不会让战略过期。新敌人、遇袭、能力或资源变化必须重新判断。
  const dangers=hero?w.actors.filter(a=>a.kind!=='deer'&&a.kind!=='guard'&&a.kind!=='neutral'&&a.hp&&dist(w.hero,a)<5.8&&clearLine(l,w.hero,a))
    .map(a=>[a.id,a.target===0]):[]
  const v=w.village
  const snapshot=JSON.stringify([w.divine.revision,hero?[m.goal,m.started,w.hero.hitAt,w.falls,w.rank,w.level,w.bow,
    v.project,v.started,v.job,v.motion,v.carry,
    dangers,perception.interaction,w.bag,w.stock,m.revision]:[s.phase,s.plan,s.deadline,s.revision]])
  return {actor,world:w.seed,tick,version,snapshot,event:m.event,id:[w.seed,actor,tick,version].join('-'),perception}
}
export function strategyRequest(w:World,l:Land,availableGoals:string[],plans:Record<string,string[]>,limit=4):DecisionRequest{
  return {...envelope(w,l,'hero',limit),task:'strategy',availableGoals,plans,currentGoal:w.mind.goal}
}
