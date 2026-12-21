import { IMPACT } from '../contracts/visual'
import { distance, point, resolveQuarrel } from './combat'
import { advanceBattle, step, type Encounter } from './step'
import { createRun, DT, skillsFor, start, unit, useSkill } from './run'
import type { Actor, GameEvent, Point, RuleId } from './types'

export const formations = ['original','fixed','limited'] as const
export const strategies = ['nearest','pair','threat','class'] as const
export type Formation = typeof formations[number]
export type Strategy = typeof strategies[number]
export const TUNING = {
  shots:1, radius:.43, boltSpeed:9, muzzle:.91, retreat:1.65, retreatSpeed:2.85, draw:1.26,
  sideStep:.93, pressHealth:.72, spacing:1.04
} as const
type Stage = 'melee'|'retreat'|'ready'|'aim'|'recover'|'spent'
type Command = [number,'queue'|'auto',number]
type Bolt = { from:Point; to:Point; pos:Point; launch:number }
const clamp = (n:number)=>Math.max(-3.8,Math.min(3.8,n))
const validSeed = (n:number)=>Number.isInteger(n) && n>=0 && n<=0xffffffff

/** 每一步检查整段。弩矢止于锁定点，绝不越过终点再向英雄追踪。 */
export function touches(a:Point,b:Point,p:Point,r:number=TUNING.radius) {
  const x=b.x-a.x,z=b.z-a.z
  const t=Math.min(1,Math.max(0,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)))
  return Math.hypot(a.x+x*t-p.x,a.z+z*t-p.z)<=r+1e-9
}

function towards(a:Point,b:Point,length:number,side=0) {
  const d=distance(a,b)||1, x=(b.x-a.x)/d, z=(b.z-a.z)/d
  return {x:clamp(a.x+x*length-z*side),z:clamp(a.z+z*length+x*side)}
}

/** 仅由样板房显式构造。规则 6 入房后把意图、弩机和命令留在独立对象中。 */
export class Duel implements Encounter {
  readonly run
  readonly archer:Actor
  private commands:Command[]=[]
  frame=0
  stage:Stage='melee'
  shots=0
  bolt:Bolt|null=null
  intentTarget=0
  reason='接敌'
  private withdraw:Point|null=null
  private flank:Point|null=null
  private committed=false
  private blockedBy=0
  private setup=0
  private reacted=false
  private format:'duel-1'|'duel-2'='duel-2'
  private get muzzle(){ return this.format==='duel-1'?0:TUNING.muzzle }
  get sidestepping(){ return this.flank!==null }

  constructor(seed:number,hero:string,readonly formation:Formation,readonly strategy:Strategy,rule:RuleId='normal'){
    if(!validSeed(seed)||!['knight','priest'].includes(hero)||!['normal','hard'].includes(rule)||
        !formations.includes(formation)||!strategies.includes(strategy)) throw Error('试验配置无效')
    const r=this.run=createRun(seed,hero,'default',rule,false,undefined,6)
    start(r)
    this.archer=r.actors.find(a=>a.id>1 && a.model==='skeleton')!
    if(!this.archer) throw Error('首房缺少后排骨兵')
    if(formation==='fixed'){
      this.stage='ready'
      const spec=unit(r,this.archer.id)
      this.setup=Math.max(0,(distance(this.archer,r.actors[0])-spec.reach)/spec.speed)
    }
  }

  step(){
    const r=this.run
    if(r.phase!=='battle') return []
    this.frame++
    if(this.formation==='original') {
      const events=step(r)
      this.reason='规则 6 · 就近接敌'
      this.intentTarget=r.clearedAt===null ? r.actors[0].target : 0
      return events
    }
    const h=r.actors[0],manual=r.queued,turns=h.turns
    if(manual>=0 && !h.action) {
      this.flank=null
      this.intentTarget=0
      this.reason='优先执行手动技能'
    }
    const events=advanceBattle(r,this)
    if(manual>=0 && h.turns!==turns && h.action===skillsFor(r.classId,6)[manual]?.id){
      this.flank=null
      this.intentTarget=h.target
      this.reason='执行手动技能'
    }
    if(!this.archer.hp || r.clearedAt!==null){
      this.stage='spent'
      this.committed=false
      this.flank=null
      this.withdraw=null
    }
    if(!r.actors[this.intentTarget]?.hp) {
      this.intentTarget=0
      this.reason='目标倒下，重新观察'
    }
    if(r.clearedAt!==null){
      this.bolt=null
      this.intentTarget=0
      this.reason=r.actors[0].hp?'已清场':'战败'
    }
    return events
  }

  pinned(a:Actor){
    return a===this.archer && this.stage!=='melee' && this.stage!=='spent'
  }

  /** 只有在上一个动作收完后才能决策，手动、追灯和首领锁定由调度器优先处理。 */
  decide(a:Actor,nearest:Actor,dt:number){
    if(a===this.archer) return this.bow(a,nearest,dt)
    if(a.id) return nearest
    if(!this.archer.hp || this.strategy==='nearest')
      return this.focus(nearest,'清理近敌')
    const bow=this.archer
    const raised=this.stage==='aim' || this.stage==='recover'
    if(this.strategy==='pair' && this.run.actors.filter(e=>e.id && e.hp).length===2)
      this.committed=true
    if(this.strategy==='threat' && raised) this.committed=true
    if(this.strategy==='class' && raised && !this.reacted){
      this.reacted=true
      if(this.run.classId==='knight'){
        const isolated=nearest.hp<=Math.max(1,a.atk-nearest.def)
        this.committed=!isolated && (a.shield>0 || (this.run.auto && this.run.cooldowns[2]<.48) || a.hp>=a.maxHp*TUNING.pressHealth)
      }else if(this.stage==='aim'){
        const heal=skillsFor(this.run.classId,this.run.ruleset)[3].effect
        const needsHeal=heal.type==='heal' && this.run.auto && !this.run.cooldowns[3] && a.maxHp-a.hp>=heal.amount
        // 已能收掉追兵，或弩机进入最后的释放段，就不为抢一步放弃这一击。
        const finish=nearest.hp<=Math.max(1,a.atk-nearest.def)
        const goal=this.safeSide(a,bow,nearest)
        if(goal && !needsHeal && !finish && !a.shield){
          const untilContact=(IMPACT-bow.progress)*bow.duration+Math.max(0,distance(bow,goal)-this.muzzle)/TUNING.boltSpeed
          const evade=distance(a,goal)*TUNING.radius/(TUNING.sideStep*unit(this.run,0).speed)
          if(untilContact>evade) this.flank=goal
        }
      }
    }
    if(this.flank){
      const goal=this.flank
      if(this.clear(a,goal) && distance(a,goal)>.002){
        this.focus(bow,'离开瞄线，保留施法距离')
        const p=towards(a,goal,Math.min(distance(a,goal),unit(this.run,0).speed*dt))
        Object.assign(a,p,{motion:'run',facing:Math.atan2(p.x-a.x,p.z-a.z)})
        return null
      }
      this.flank=null
    }
    if(this.strategy==='class' && this.run.classId==='priest' && raised && !this.run.cooldowns[1] && this.run.auto && !bow.chill)
      return this.focus(bow,'星辉先打后排')
    if(this.committed){
      if(!this.blockedBy && distance(a,bow)>unit(this.run,0).reach)
        this.blockedBy=this.run.actors.find(b=>b.id && b.hp && b!==bow && touches(a,bow,b,TUNING.spacing) && distance(a,b)<1.5)?.id??0
      if(this.blockedBy){
        const obstacle=this.run.actors[this.blockedBy]
        if(obstacle.hp) return this.focus(obstacle,'先清挡路的追兵')
        this.blockedBy=0
      }
      return this.focus(bow, this.strategy==='pair'?'剩两敌，追击骨兵':
        this.strategy==='threat'?'弩手优先':a.shield?'带盾压进':this.run.cooldowns[2]<.48?'护盾将就绪，压进':'追击弩手')
    }
    return this.focus(nearest, raised?(this.run.classId==='knight'?'先清追兵，守住近身':'守住近身施法位'):'清理近敌')
  }

  private focus(target:Actor,reason:string){
    this.intentTarget=target.id
    this.reason=reason
    return target
  }

  private clear(a:Actor,goal:Point){
    return this.run.actors.every(b=>b===a || !b.hp || !touches(a,goal,b,TUNING.spacing))
  }

  private safeSide(h:Actor,bow:Actor,nearest:Actor){
    // 两侧只比较一次，优先脱离射线又能立即打到追兵的短路径。
    const options=[-1,1].map(s=>towards(h,bow,Math.min(1.82,Math.max(0,distance(h,bow)-1.73)),s*TUNING.sideStep))
      .filter(p=>distance(h,p)>.72 && this.clear(h,p) && this.run.actors.some(a=>a.id && a.hp && distance(p,a)<=2.06) && !touches(bow,bow.aim,p,.64))
    return options.sort((a,b)=>Math.abs(distance(a,nearest)-1.6)-Math.abs(distance(b,nearest)-1.6))[0]??null
  }

  private bow(a:Actor,h:Actor,dt:number){
    if(this.stage==='melee' && this.run.kills>0){
      const goal=towards(a,h,-TUNING.retreat)
      if(distance(a,goal)<.75 || !this.clear(a,goal)) this.stage='spent'
      else {this.stage='retreat';this.withdraw=goal}
    }
    if(this.stage==='retreat'){
      const goal=this.withdraw!,d=distance(a,goal)
      if(!this.clear(a,goal)){ this.stage='spent';return h }
      if(d>.002){
        const p=towards(a,goal,Math.min(d,TUNING.retreatSpeed*dt))
        Object.assign(a,p,{motion:'run',facing:Math.atan2(p.x-a.x,p.z-a.z)})
        return null
      }
      this.stage='ready'
    }
    if(this.stage==='recover') this.stage=this.formation==='fixed'||this.shots<TUNING.shots?'ready':'spent'
    if(this.stage==='ready'){
      if(this.formation==='limited' && distance(a,h)<=unit(this.run,a.id).reach+.1){
        this.stage='spent'
        return h
      }
      a.facing=Math.atan2(h.x-a.x,h.z-a.z)
      a.motion='idle'
      this.setup=Math.max(0,this.setup-dt)
      if(a.cooldown<=0 && !this.setup && !this.bolt){
        a.turns++
        Object.assign(a,{motion:'attack',action:'basic',target:0,progress:0,aim:point(h),duration:TUNING.draw})
        this.stage='aim'
        this.reacted=false
      }
      return null
    }
    return h
  }

  strike(a:Actor,_out:GameEvent[]){
    if(a!==this.archer || this.stage!=='aim' || a.action!=='basic') return false
    if(this.run.actors[0].hp){
      // 弩臂已伸出身体。离弦后从箭头所在处推进，贴身时绝不越过瞄点。
      const from=towards(a,a.aim,Math.min(this.muzzle,distance(a,a.aim)))
      this.bolt={from,pos:point(from),to:point(a.aim),launch:this.frame}
      this.shots++
      this.stage='recover'
    }
    return true
  }

  flight(out:GameEvent[]){
    const q=this.bolt,h=this.run.actors[0]
    if(!q || !h.hp || q.launch===this.frame || this.run.actors.slice(1).every(a=>!a.hp)) return
    const remaining=distance(q.pos,q.to),d=TUNING.boltSpeed*DT
    const next=remaining<=d?q.to:towards(q.pos,q.to,d)
    const hit=touches(q.pos,next,h)
    q.pos=next
    if(hit || remaining<=d){
      resolveQuarrel(this.run,out,this.archer,hit)
      this.bolt=null
    }
  }

  queue(index:number){
    if(!useSkill(this.run,index)) return false
    this.commands.push([this.frame,'queue',index])
    return true
  }
  setAuto(value:boolean){
    this.run.auto=value
    this.commands.push([this.frame,'auto',Number(value)])
  }
  /** 小于一分钟的单房使用版本化命令回放恢复，不信任任意坐标或待结算伤害。 */
  checkpoint(){
    const {seed,classId,rule}=this.run
    return JSON.stringify({format:this.format,seed,classId,rule,formation:this.formation,strategy:this.strategy,frame:this.frame,commands:this.commands})
  }
  static resume(json:string){
    if(json.length>65536) throw Error('试验记录过大')
    const c=JSON.parse(json)
    if(!['normal','hard'].includes(c.rule) || !['duel-1','duel-2'].includes(c.format)||!Number.isInteger(c.frame)||c.frame<0||c.frame>7200||!Array.isArray(c.commands))
      throw Error('试验记录无效')
    const d=new Duel(c.seed,c.classId,c.formation,c.strategy,c.rule)
    d.format=c.format
    const seek=(frame:number)=>{
      if(!Number.isInteger(frame)||frame<d.frame||frame>c.frame) throw Error('试验步无效')
      while(d.frame<frame){
        if(d.run.phase!=='battle') throw Error('已经离房')
        d.step()
      }
    }
    for(const command of c.commands){
      if(!Array.isArray(command)||command.length!==3) throw Error('试验指令无效')
      const [frame,kind,n]=command
      seek(frame)
      if(kind==='auto' && (n===0||n===1)) d.setAuto(!!n)
      else if(kind!=='queue'||!Number.isInteger(n)||!d.queue(n)) throw Error('试验指令无效')
    }
    seek(c.frame)
    return d
  }
}
