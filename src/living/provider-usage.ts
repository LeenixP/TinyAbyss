// 统计只存匿名用量，不写配置、凭据、角色身份或上下文。按玩家本地日期换日。
export type MeterStore=Pick<Storage,'getItem'|'setItem'>
const KEY='tiny-abyss.living.2.usage'
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
function date(){
  const d=new Date()
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
}
export function localMeter(){
  try{return window.localStorage}catch{return null}
}
const blank=()=>({date:date(),calls:0,tokens:0,reported:0})
type UserAction='dialogue'|'options'
// 跨页保留最近交互时间和一小时内的自动调用。测试可以注入单调时钟。
const absolute=(now:number)=>Math.floor(performance.timeOrigin+now)
export class Meter {
  private day=blank()
  private action={dialogue:0,options:0}
  private reservation={date:'',tokens:0}
  private started:number[]=[]
  private session={calls:0,input:0,output:0,total:0,success:0,failed:0,missing:0,ms:0}
  constructor(private store:MeterStore|null){}
  private update(now:number){
    const today=date()
    if(this.day.date!==today)this.day=blank()
    const clock=absolute(now)
    const recent=(t:number)=>count(t)&&clock>=t&&clock-t<3600000
    this.started=this.started.filter(recent)
    try{
      const raw=this.store?.getItem(KEY)
      if(!raw)return
      const d=JSON.parse(raw)
      if(d?.date===today&&count(d.calls)&&d.calls>=this.day.calls&&count(d.tokens)){
        this.day={date:today,calls:d.calls,tokens:d.tokens,reported:count(d.reported)?Math.min(d.reported,d.tokens):0}
      }
      if(Array.isArray(d?.started))this.started=d.started.slice(-360).filter(recent).sort((a:number,b:number)=>a-b)
      for(const k of ['dialogue','options'] as const)if(recent(d?.action?.[k]))this.action[k]=d.action[k]
    }catch{this.store=null}
  }
  private save(){
    try{this.store?.setItem(KEY,JSON.stringify({...this.day,started:this.started,action:this.action}))}
    catch{this.store=null}
  }
  stats(now:number,hourly:number){
    this.update(now)
    return {...this.session,today:this.day.calls,todayTokens:this.day.tokens,todayReported:this.day.reported,
      remaining:Math.max(0,hourly-this.started.length)}
  }
  ready(now:number,interval:number){
    this.update(now)
    return this.cooled(now,interval)
  }
  cooled(now:number,interval:number){
    return absolute(now)-(this.started.at(-1)??-Infinity)>=interval*1000
  }
  canSpeak(now:number,task:UserAction,interval:number){
    this.update(now)
    const elapsed=absolute(now)-this.action[task]
    return elapsed<0||elapsed>=interval*1000
  }
  begin(now:number,auto:boolean,estimate:number,task?:UserAction){
    this.update(now)
    if(auto)this.started.push(absolute(now))
    if(task)this.action[task]=absolute(now)
    // 在发送前占用额度。没有收到响应就关闭页面时，重载也不会把这笔潜在费用抹掉。
    this.reservation={date:this.day.date,tokens:estimate}
    this.day.tokens+=estimate
    this.day.calls++
    this.session.calls++
    this.save()
  }
  end(now:number,ms:number,ok:boolean,usage:unknown){
    this.update(now)
    const s=this.session
    const u=usage as {prompt_tokens?:number,completion_tokens?:number,total_tokens?:number}|undefined
    const input=u?.prompt_tokens,output=u?.completion_tokens,total=u?.total_tokens
    s.ms=Math.max(0,Math.round(ms))
    if(ok)s.success++
    else s.failed++
    if(!count(input)||!count(output)||!count(total))s.missing++
    const known=(count(input)?input:0)+(count(output)?output:0)
    const sum=count(total)?Math.max(total,known):known
    if(count(input))s.input+=input
    if(count(output))s.output+=output
    s.total+=sum
    // 不把估算写入服务报告值。无完整用量时，仅为预算按请求字节数与输出上限预扣。
    const held=this.reservation
    if(this.day.date===held.date){
      this.day.reported+=sum
      const charge=count(total)||count(input)&&count(output)?sum:Math.max(sum,held.tokens)
      this.day.tokens=Math.max(this.day.reported,this.day.tokens-held.tokens+charge)
    }
    this.save()
  }
}
