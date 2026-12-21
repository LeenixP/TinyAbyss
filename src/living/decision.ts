// 无 I/O 的共同契约。世界只接受候选，所有权威变化由执行器完成。
export type Task='strategy'|'dialogue'|'options'|'reaction'|'summary'
export type Perception={
  name:string,role:string,location:string,health?:number,maxHealth?:number,
  personality:string|Record<string,number>,emotion?:string,needs?:Record<string,number>,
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
  {task:'dialogue',exchange:string,reply:string}|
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
