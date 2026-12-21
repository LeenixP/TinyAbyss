// 无 I/O 的共同契约。世界只接受候选，所有权威变化由执行器完成。
export type Task='strategy'|'dialogue'|'options'|'reaction'|'summary'
export type Perception={
  name:string,role:string,location:string,health?:number,maxHealth?:number,
  personality:string|Record<string,number>,emotion?:string,needs?:Record<string,number>,
  project?:string,work?:string,
  relationship:number|null,guardianTrust?:number,promise?:string,memories:string[],known?:string[],nearby?:string[],interaction?:string|null,
  inventory?:Record<string,number>,stock?:Record<string,number>,intent:string
}
type Common={
  id:string,actor:'hero'|'merchant',world:number,version:number,tick:number,
  snapshot:string,event:'dialogue'|'discovery'|'major'|'plan',perception:Perception
}
export type Strategy={task:'strategy',availableGoals:string[],plans:Record<string,string[]>,currentGoal:string}
export type DecisionRequest=Common&(
  Strategy|
  {task:'dialogue',heroAsked?:string,guardianSaid?:string,reply:string}|
  {task:'options',availableOptions:string[],labels:Record<string,string>}|
  {task:'reaction',incident:string}|
  {task:'summary',episodes:string[]}
)
export type DecisionResult=
  {task:'strategy',goal:string,plan:string[],thought:string}|
  {task:'dialogue'|'reaction',message:string}|
  {task:'options',options:string[]}|
  {task:'summary',summary:string}
export interface DecisionProvider{
  readonly id:string
  decide(req:DecisionRequest):DecisionResult|null|Promise<DecisionResult|null>
}
export const clean=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=86&&!!s.trim()&&!/[<>\x00-\x1f]/.test(s)
function exactly(o:object,fields:string[]){
  return Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k))
}
// 神谕先有本地答复。只接收洛安本人的一句补充，杜绝第二个说话人冒充守护者。
function heroDetail(r:Extract<DecisionRequest,{task:'dialogue'}>,line:string){
  if(!r.guardianSaid)return line===r.reply
  if(line.length>40||r.reply.length+line.length>86||!line.includes('我')||
    /[你您：:]|洛安|玩家|神谕|(?:我是|作为|身为)守护[者神]|我(?:改变主意|反悔)/.test(line))return false
  // 这句只用于当下的语气。战果、物品和旧事由本地答复及事件记录提供。
  if(/击败|打败|杀死|获得|捡到|带回了|曾经|上次|昨天|去年|\d/.test(line))return false
  if(/(?:建|盖|修|搭|种|收|造|搬)(?:成|好|完|起)了?|落成|竣工|我(?:就)?是(?:禾音|绮罗)|我(?:已|刚|曾)|远处的(?:禾音|绮罗)/.test(line))return false
  const traits=r.perception.personality
  if(typeof traits!=='string'&&traits.courage<40&&/无所畏惧|毫不害怕|不怕死/.test(line))return false
  const normalize=(s:string)=>s.replace(/[\p{P}\s]/gu,'')
  const detail=normalize(line.replace(/^守护者[，,]\s*/,'')),words=normalize(r.guardianSaid+r.reply)
  if(detail.length<3||words.includes(detail)||detail.includes(normalize(r.reply)))return false
  // 例如「我会自己判断」后不能再拼上「我不会自己判断」。
  if(/我不/.test(detail)&&words.includes(detail.replace('我不','我')))return false
  return true
}
export function validResult(r:DecisionRequest,d:DecisionResult){
  if(!d||d.task!==r.task)return false
  switch(d.task){
    case 'strategy':{
      if(r.task!=='strategy'||!exactly(d,['task','goal','plan','thought'])||!clean(d.thought)||
        !r.availableGoals.includes(d.goal)||!Array.isArray(d.plan))return false
      const plan=r.plans[d.goal]
      if(!plan||plan.length!==d.plan.length||new Set(d.plan).size!==d.plan.length)return false
      // 可调整备料顺序，不能跳过备料或调换其后的关键阶段。
      return plan.every((s,i)=>s.startsWith('筹集')?d.plan.includes(s):s===d.plan[i])
    }
    case 'options':return r.task==='options'&&exactly(d,['task','options'])&&Array.isArray(d.options)&&
      d.options.length>=3&&d.options.length<=4&&new Set(d.options).size===d.options.length&&
      d.options.every(k=>r.availableOptions.includes(k))
    case 'summary':return exactly(d,['task','summary'])&&clean(d.summary)
    case 'dialogue':return r.task==='dialogue'&&exactly(d,['task','message'])&&clean(d.message)&&
      (d.message===r.reply||heroDetail(r,d.message))
    default:return exactly(d,['task','message'])&&clean(d.message)
  }
}
export class LocalDecisionProvider implements DecisionProvider{
  readonly id='local'
  decide(req:DecisionRequest):DecisionResult|null{
    const d=this.select(req)
    return d&&validResult(req,d)?d:null
  }
  private select(req:DecisionRequest):DecisionResult|null{
    const task=req.task
    switch(task){
      case 'strategy':{
        const goal=req.availableGoals[0]
        return goal?{task,goal,plan:req.plans[goal],thought:req.perception.intent}:null
      }
      case 'options':return {task,options:req.availableOptions.slice(0,4)}
      case 'summary':return {task,summary:req.episodes.slice(0,2).join('。').slice(0,86)||'我还没走出多远。'}
      case 'reaction':return {task,message:req.incident}
      case 'dialogue':return {task,message:req.reply}
    }
  }
}
export class MockDecisionProvider implements DecisionProvider{
  readonly id='mock'
  constructor(private readonly respond:(r:DecisionRequest)=>DecisionResult|null){}
  decide(r:DecisionRequest){return this.respond(structuredClone(r))}
}
export const localProvider=new LocalDecisionProvider()
