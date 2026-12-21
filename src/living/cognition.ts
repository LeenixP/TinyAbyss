import { step,createWorld,type World } from './adventure'
import { route,dist,makeLand,setFords,type Land } from './map'
import { cast,fordMask,miracleInput } from './divine'
import { validResult,MockDecisionProvider,type DecisionProvider,type DecisionRequest,type DecisionResult,type Task } from './decision'
import { adopt,frontier,proposal,record,reflection,type Goal,type InputRecord,type Mind } from './mind'
import { applyMerchant,merchantContext } from './society'
import { adviceOf,choices,oracle,answer,readOracle,toggleNotifications,setFrequency } from './oracle'
import { envelope } from './perception'
import { syncPlots } from './village-land'
// 只看调度开关，不读取地址、密钥、协议或模型名称。
type Service={
  readonly config:{readonly mode:string, readonly allowNPC:boolean, readonly memoryCount:number}
  readonly automaticReady?:boolean
  cancel():void
}
type Resolve=(actor:DecisionRequest['actor'],task:Task)=>DecisionProvider

export function makeRequest(w:World,l:Land,task:Task,actor:'hero'|'merchant'='hero',limit=4):DecisionRequest{
  const m=w.mind
  const base=envelope(w,l,actor,limit)
  base.id+='-'+task
  if(actor==='merchant'){
    const {availableGoals}=merchantContext(w,l)
    return {...base,task:'strategy',event:'major',availableGoals,currentGoal:w.society.cargo,
      plans:Object.fromEntries(availableGoals.map(g=>[g,[]]))}
  }
  switch(task){
    case 'strategy':return {...proposal(w,l,limit),id:base.id,event:m.revision<=1?'major':m.event}
    case 'dialogue':{
      const h=m.history[0]
      const active=h&&h.choice!=='未回应'
      return {...base,task,event:'dialogue',
        heroAsked:active&&h.question!=='守护者轻声询问'?h.question:undefined,
        guardianSaid:active?h.choice:undefined,reply:active?h.reply:reflection(w)}
    }
    case 'options':{
      const labels=Object.fromEntries(choices(w,l))
      const order=oracle(w,l).map(o=>adviceOf(o.id))
      return {...base,task,event:'dialogue',availableOptions:[...new Set([...order,...Object.keys(labels)])],labels}
    }
    case 'reaction':return {...base,task,incident:m.memories[0]?.text??m.thought}
    case 'summary':return {...base,task,episodes:base.perception.memories}
  }
}

function possible(w:World,l:Land,goal:Goal){
  const m=w.mind,h=w.hero
  if(!h.hp||h.hp<h.maxHp*.4||m.returning||w.site===0||w.village.job||['attack','shoot','drink','gather'].includes(h.action))return false
  if(m.goal!==goal&&(m.goal==='rescue'||m.advice?.accepted||m.progress>0&&!m.reconsider))return false
  const dest=goal==='trade'||goal==='rescue'?w.society.merchant:
    goal==='relic'||goal==='vigil'?l.sites[2]:goal==='survey'?frontier(w,l):goal==='watch'?l.bridges[0]:l.sites[0]
  if(!dest)return false
  const arrival=route(l,h,dest).at(-1)
  return !!arrival&&dist(dest,arrival)<.1
}
export function applyCandidate(w:World,l:Land,r:DecisionRequest,d:DecisionResult){
  const m=w.mind
  if(!validResult(r,d)||r.world!==w.seed||w.time*30-r.tick>30*30||r.tick>Math.round(w.time*30))return false
  const current=makeRequest(w,l,r.task,r.actor)
  if(r.version!==current.version||r.snapshot!==current.snapshot||!validResult(current,d))return false
  if(r.actor==='merchant'){
    if(d.task!=='strategy'||!applyMerchant(w,l,d.goal))return false
  }else{
    if(!w.hero.hp)return false
    // 只使用已知地标和已经相识的人。实际地图始终留在本机，不向模型泄漏未知地点。
    const words='message' in d?d.message:'thought' in d?d.thought:'summary' in d?d.summary:''
    if(words&&(!w.society.met&&words.includes('绮罗')||!w.village.npc.bond&&words.includes('禾音')||
      l.sites.some(p=>!w.sites[p.id].seen&&words.includes(p.name))))return false
    switch(d.task){
      case 'strategy':
        if(!possible(w,l,d.goal as Goal))return false
        adopt(w,d.goal as Goal,d.plan.slice())
        m.thought=d.thought
        break
      case 'dialogue':{
        if(r.task!=='dialogue'||current.task!=='dialogue'||r.guardianSaid!==current.guardianSaid||
           r.reply!==current.reply||r.heroAsked!==current.heroAsked)return false
        if(r.guardianSaid){
          const line=m.history[0]
          if(d.message===line.reply||m.history[1]?.reply.endsWith(d.message.trim()))return false
          const archive=w.chronicle.guardian.find(e=>e.recent.time===line.time&&e.recent.choice===line.choice&&e.recent.reply===line.reply)
          // 只更新这次对话的显示原文，保留本地决定和首末对话，不借用会被事件覆盖的 voice。
          line.reply+=d.message.trim()
          if(archive){
            archive.recent.reply=line.reply
            if(archive.count===1)archive.original.reply=line.reply
          }
        }
        break
      }
      case 'reaction':m.voice=d.message;m.voiceUntil=w.time+22;break
      case 'options':m.options=d.options.slice();m.serial++;m.voiceUntil=w.time+26;break
      case 'summary':m.summary=d.summary;break
    }
  }
  record(w,{actor:r.actor,task:d.task,goal:'goal' in d?d.goal:'',plan:'plan' in d?d.plan.slice():[],
    options:'options' in d?d.options.slice():[],thought:'thought' in d?d.thought:'',
    message:'message' in d?d.message:'summary' in d?d.summary:''})
  return true
}

// 边界前仅暂存候选。重载、换渠道、隐藏窗口后，旧会话无法重新入队。
export class Cognition{
  private epoch=0
  private hero=-1
  private merchant=-1
  private active=new Set<string>()
  private pending=new Map<string,{w:World,r:DecisionRequest,d:DecisionResult}>()
  private resolve:Resolve
  constructor(private client:Service,engine:DecisionProvider|Resolve){
    this.resolve=typeof engine==='function'?engine:()=>engine
  }
  reset(){
    this.epoch++
    this.client.cancel()
    this.hero=this.merchant=-1
    this.pending.clear()
    this.active.clear()
  }
  boundary(w:World,l:Land){
    for(const [id,x] of this.pending){
      if(x.w!==w)continue
      this.pending.delete(id)
      applyCandidate(w,l,x.r,x.d)
    }
  }
  private async queue(w:World,l:Land,task:Task,actor:'hero'|'merchant'='hero',initial=false){
    const config=this.client.config,epoch=this.epoch
    const r=makeRequest(w,l,task,actor,config.memoryCount)
    if(initial)r.event='major'
    if(r.task==='strategy'&&!r.availableGoals.length||this.active.has(r.id)||this.pending.has(r.id))return
    this.active.add(r.id)
    try{
      const result=await this.resolve(actor,task).decide(r)
      if(result&&this.epoch===epoch&&this.client.config===config&&this.pending.size<6)
        this.pending.set(r.id,{w,r,d:result})
    }catch{/* 本地计划始终在推进。 */}
    finally{if(this.epoch===epoch)this.active.delete(r.id)}
  }
  engage(w:World,l:Land){
    const {mode}=this.client.config
    // 经济模式点选后才请求回应。其他模式有可用选项时不为重复打开再次付费。
    if(mode==='offline'||mode==='economy'||w.mind.options.length>=3&&w.mind.voiceUntil>w.time)return
    void this.queue(w,l,'options')
  }
  poll(w:World,l:Land){
    const {mode,allowNPC,memoryCount}=this.client.config
    if(mode==='offline')return
    const m=w.mind,s=w.society
    if(this.hero!==m.revision&&w.hero.hp&&!m.reconsider){
      const first=this.hero<0
      this.hero=m.revision
      if(!first&&m.event==='dialogue')void this.queue(w,l,'dialogue')
      else if(mode!=='dialogue'){
        const event=m.memories[0]
        const task=first?'strategy':m.event==='major'&&event&&['danger','fall','friend','gift'].includes(event.kind)?'reaction':
          mode==='immersive'&&memoryCount&&m.memories.length>=4&&m.event==='major'&&m.completed%4===0?'summary':'strategy'
        void this.queue(w,l,task,'hero',first)
      }
    }
    // 洛安优先。若他刚用了调用机会，等下一次可用时绮罗仍在摆摊，再依当下路线构造一次请求。
    if(allowNPC&&mode!=='dialogue'&&this.merchant!==s.revision&&s.phase==='market'&&!s.plan&&
       this.client.automaticReady!==false){
      this.merchant=s.revision
      void this.queue(w,l,'strategy','merchant')
    }
  }
}

function recorded(r:InputRecord):DecisionResult{
  switch(r.task){
    case 'strategy':return {task:r.task,goal:r.goal,plan:r.plan,thought:r.thought}
    case 'summary':return {task:r.task,summary:r.message}
    case 'options':return {task:r.task,options:r.options}
    case 'reaction':case 'dialogue':return {task:r.task,message:r.message}
    default:throw Error('无法回放未知类型')
  }
}
export function replay(source:Land,records:InputRecord[],ticks:number,start?:World){
  const l=makeLand(source.seed)
  const w=start?structuredClone(start):createWorld(l)
  setFords(l,fordMask(w.divine))
  syncPlots(l,w.village.plots)
  let i=0
  for(let tick=Math.round(w.time*30);tick<=ticks;tick++){
    while(records[i]?.tick===tick){
      const item=records[i++]
      if(item.actor==='guardian'){
        if(item.goal.startsWith('miracle-')){
          const power=miracleInput(item)
          if(!power||!cast(w,l,power))throw Error('神迹记录与世界不匹配')
        }
        else if(item.goal==='read')readOracle(w)
        else if(item.goal==='notify')toggleNotifications(w)
        else answer(w,l,item.goal)
      }
      else if(item.actor==='frequency')setFrequency(w,item.goal as Mind['frequency'])
      else{
        const d=recorded(item)
        const r=makeRequest(w,l,d.task,item.actor)
        const proposal=new MockDecisionProvider(()=>d).decide(r)
        if(!proposal||!applyCandidate(w,l,r,proposal))throw Error('回放候选不再合法')
      }
      if(JSON.stringify(w.mind.records.at(-1))!==JSON.stringify(item))throw Error('决策记录与世界不匹配')
    }
    if(tick<ticks)step(w,l)
  }
  if(i!==records.length)throw Error('记录超出回放区间')
  return w
}
