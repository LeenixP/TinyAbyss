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
export class Meter {
  private day={date:date(),calls:0,tokens:0}
  private started:number[]=[]
  private session={calls:0,input:0,output:0,total:0,success:0,failed:0,missing:0,ms:0}
  constructor(private store:MeterStore|null){}
  private update(){
    const today=date()
    if(this.day.date!==today)this.day={date:today,calls:0,tokens:0}
    try{
      const raw=this.store?.getItem(KEY)
      if(!raw)return
      const d=JSON.parse(raw)
      if(d?.date===today&&count(d.calls)&&count(d.tokens)){
        this.day.calls=Math.max(this.day.calls,d.calls)
        this.day.tokens=Math.max(this.day.tokens,d.tokens)
      }
    }catch{/* 持久化不可用时继续按页计数。 */}
  }
  private save(){
    try{this.store?.setItem(KEY,JSON.stringify(this.day))}catch{/* 本页继续计数。 */}
  }
  stats(now:number,hourly:number){
    this.update()
    this.started=this.started.filter(t=>now-t<3600000)
    return {...this.session,today:this.day.calls,todayTokens:this.day.tokens,remaining:Math.max(0,hourly-this.started.length)}
  }
  ready(now:number,interval:number){
    return now-(this.started.at(-1)??-Infinity)>=interval*1000
  }
  begin(now:number,auto:boolean){
    this.update()
    if(auto)this.started.push(now)
    this.day.calls++
    this.session.calls++
    this.save()
  }
  end(ms:number,ok:boolean,usage:unknown,estimate:number){
    this.update()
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
    this.day.tokens+=count(total)||count(input)&&count(output)?sum:Math.max(sum,estimate)
    this.save()
  }
}
