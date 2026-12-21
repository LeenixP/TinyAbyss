// 会话传输与游戏模拟分离。只有明确启用后的事件，或用户点击测试连接，才会开始请求。
import { localMeter, Meter, type MeterStore } from './provider-usage'
import type { Task } from './decision'

export const reasoningEfforts=['auto','default','low','medium','high'] as const
export type Effort=Exclude<typeof reasoningEfforts[number],'auto'>
const taskNames:Record<Task,string>={strategy:'英雄计划',dialogue:'对话',options:'神谕选项',reaction:'事件感想',summary:'记忆摘要'}

export type Think={
  actor:string,event:'dialogue'|'major'|'discovery'|'plan',id:string,system:string,context:unknown,
  task?:Task,effort?:Effort
}
const modes={
  offline:[],dialogue:['dialogue'],economy:['dialogue','major'],
  standard:['dialogue','major','discovery'],immersive:['dialogue','major','discovery','plan']
}
export type ModelConfig={
  reasoningEffort:typeof reasoningEfforts[number],fastTasks:'auto'|'enabled'|'never',
  mode:keyof typeof modes,baseURL:string,manual:boolean,model:string,temperature:number,maxTokens:number,modernLimit:boolean,
  timeout:number,interval:number,hourly:number,contextBudget:number,allowNPC:boolean,fallback:'backoff'|'suspend',
  memoryCount:number,dailyCalls:number,dailyTokens:number,pendingLimit:number,compatRetry:boolean
}
export const defaults:ModelConfig=Object.freeze({
  reasoningEffort:'auto',fastTasks:'auto',
  mode:'offline',baseURL:'',manual:false,model:'',temperature:.7,maxTokens:512,modernLimit:false,
  timeout:30,interval:120,hourly:30,contextBudget:6000,allowNPC:false,fallback:'backoff',
  memoryCount:4,dailyCalls:60,dailyTokens:30000,pendingLimit:4,compatRetry:true
})
export const economyDefaults=Object.freeze({interval:600,hourly:6,memoryCount:2})
type Input=Partial<ModelConfig>&{key?:string}
type Connection={ok:boolean,message:string,model:string,ms:number}
type State='offline'|'ready'|'connected'|'thinking'|'unavailable'|'fallback'|'budget'
type ResponseData={status:number,text:string,retry?:number}
export type Transport=(request:{url:string,key:string,body:string,signal:AbortSignal})=>Promise<ResponseData>
type Job={
  id:string,expires:number,priority:number,system:string,context:string,promise:Promise<unknown|null>,
  label:string,effort:Effort,action?:'options'|'dialogue',
  resolve:(result:unknown|null)=>void,test?:boolean
}
type Profile='full'|'noEffort'|'noTemperature'|'otherLimit'|'limitOnly'|'noFast'
type Active={
  job:Job,abort:AbortController,timer:ReturnType<typeof setTimeout>,start:number,fast:boolean
}
const size=(s:string)=>new TextEncoder().encode(s).length
const sendChat:Transport=async({url,key,body,signal})=>{
  const headers:Record<string,string>={'Content-Type':'application/json'}
  if(key)headers.Authorization='Bearer '+key
  const response=await fetch(url,{method:'POST',headers,body,signal,redirect:'error',credentials:'omit',
    referrerPolicy:'no-referrer',cache:'no-store'})
  const reader=response.body?.getReader(),decoder=new TextDecoder()
  let bytes=0,text=''
  if(reader)for(;;){
    const {value,done}=await reader.read()
    if(done)break
    bytes+=value.length
    if(bytes>131072){void reader.cancel();return {status:response.status,text:''}}
    text+=decoder.decode(value,{stream:true})
  }
  const wait=response.headers.get('Retry-After')??''
  return {status:response.status,text:text+decoder.decode(),retry:/^\d+$/.test(wait)?Number(wait):0}
}

export function endpoint(base:string,manual=false){
  let url:URL
  try{url=new URL(base)}catch{throw Error('请求地址错误，请填写完整的 API Base URL。')}
  const local=['127.0.0.1','localhost'].includes(url.hostname)
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&local)||url.username||url.password||/[?#]/.test(url.href))
    throw Error('请求地址错误。请用 HTTPS 或本机回环 HTTP，地址中不能有凭据、查询参数或锚点。')
  if(manual)return url.href
  const root=url.href.replace(/\/+$/,'')
  if(url.pathname==='/')return root+'/v1/chat/completions'
  return root.endsWith('/chat/completions')?root:root+'/chat/completions'
}
function parse(input:Input,testing=false){
  const c={...defaults}
  if(input.mode==='economy')Object.assign(c,economyDefaults)
  for(const prop of Object.keys(c) as (keyof ModelConfig)[]){
    if(input[prop]!==undefined)Object.assign(c,{[prop]:input[prop]})
  }
  if(!testing&&c.mode==='offline')return {cfg:defaults,key:''}
  c.baseURL=c.baseURL.trim()
  c.model=c.model.trim()
  const key=(input.key??'').trim()
  if(!reasoningEfforts.includes(c.reasoningEffort)||!['auto','enabled','never'].includes(c.fastTasks))throw Error('请检查思考强度。')
  if(typeof c.mode!=='string'||!Object.hasOwn(modes,c.mode)||!['backoff','suspend'].includes(c.fallback)
    ||[c.manual,c.allowNPC,c.modernLimit,c.compatRetry].some(x=>typeof x!=='boolean'))throw Error('请检查模式选择。')
  endpoint(c.baseURL,c.manual)
  if(!c.model||c.model.length>160||/[\x00-\x1f<>]/.test(c.model))throw Error('请填写有效的模型 ID。')
  if(!/^[\x21-\x7e]{0,2048}$/.test(key))throw Error('请检查密钥或临时令牌的格式。')
  const valid=(x:number,lo:number,hi:number)=>Number.isInteger(x)&&x>=lo&&x<=hi
  if(!valid(c.maxTokens,64,8192)||!valid(c.timeout,1,120)||!valid(c.hourly,1,360)
    ||!valid(c.contextBudget,1024,32768)||!valid(c.interval,1,3600)||!valid(c.memoryCount,0,12)
    ||!valid(c.dailyCalls,0,10000)||!valid(c.dailyTokens,0,10000000)||!valid(c.pendingLimit,1,4)
    ||!Number.isFinite(c.temperature)||c.temperature<0||c.temperature>2)throw Error('请检查数值范围。')
  return {cfg:Object.freeze(c),key}
}
function explain(code:number,body:string){
  if(code===402||/insufficient_quota|insufficient.balance|billing_hard_limit|余额不足/i.test(body))return '余额或服务额度不足'
  if(code===429)return '接口限流，请稍后再试'
  if([408,504].includes(code))return '请求超时'
  if(code>=500)return '模型服务端异常，请稍后重试'
  if(code===401||/invalid_api_key|invalid api key/i.test(body))return '身份验证失败，请检查 API 密钥或网关口令'
  if(code===403)return '访问被拒，请检查权限、网关口令和服务策略'
  if(/model[_ -]?not[_ -]?found|unknown model|model.{0,80}(does not exist|not available)|模型不存在/i.test(body))
    return '模型不存在或没有访问权限，请检查模型 ID'
  if([404,405].includes(code))return '未找到接口，请检查请求地址与版本路径'
  return '接口拒绝请求（HTTP '+code+'），请核对兼容协议和参数'
}
function decode(content:string,key:string){
  // 检查 JSON 反转义后的键和值，防止服务把密钥回显到游戏、记忆或存档。
  const value=JSON.parse(content,(k,v)=>{
    if(key&&(k.includes(key)||typeof v==='string'&&v.includes(key)))throw Error()
    return v
  })
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error()
  return value as unknown
}
function fault(message:string,ms=0):Connection{return {ok:false,message,ms,model:''}}

export class Provider {
  #key=''
  #config=defaults
  #active?:Active
  private hidden=false
  private queue:Job[]=[]
  private failures=0
  private pauseUntil=0
  private unavailableUntil=0
  private phase:State='offline'
  private message='离线 · 本地决策'
  private meter:Meter
  private profile:Profile='full'
  private recentEffort=''
  constructor(private send:Transport=sendChat,private now:()=>number=()=>performance.now(),store:MeterStore|null=localMeter()){
    this.meter=new Meter(store)
  }
  get config(){return this.#config}
  get status(){return this.message}
  get effortStatus(){return this.recentEffort}
  invalidCandidate(){
    if(!this.#active&&this.phase==='connected'){
      this.phase='fallback'
      this.message='已收到回复，字段或候选不符合要求，沿用本地决定'
    }
  }
  // 次要角色轮询只检查当前进程的冷却和忙碌状态。临近发送时仍会复核持久用量与额度。
  get automaticReady(){
    const now=this.now()
    return !this.hidden&&!this.#active&&now>=this.pauseUntil&&this.meter.cooled(now,this.config.interval)
  }
  get state():State{
    if(this.#active)return 'thinking'
    if(this.phase==='unavailable'&&this.unavailableUntil<=this.now())return 'fallback'
    return this.phase
  }
  get stats(){return this.meter.stats(this.now(),this.config.hourly)}
  configure(input:Input){
    const {cfg,key}=parse(input)
    this.cancel()
    this.#config=cfg
    this.#key=key
    this.profile='full'
    this.recentEffort=''
    this.failures=this.pauseUntil=0
    this.ready()
  }
  setHidden(hidden:boolean){
    this.hidden=hidden
    if(hidden)this.cancel()
  }
  private ready(){
    const offline=this.config.mode==='offline'
    this.phase=offline?'offline':'ready'
    this.message=offline?'离线 · 本地决策':'已启用 · 等待新事件'
  }
  cancel(){
    const active=this.#active
    if(active){
      this.#active=undefined
      clearTimeout(active.timer)
      active.abort.abort()
      const now=this.now()
      this.meter.end(now,now-active.start,false,null)
      active.job.resolve(active.job.test?fault('测试已取消'):null)
      this.ready()
    }
    this.flush()
  }
  private flush(){
    for(const job of this.queue.splice(0))job.resolve(null)
  }
  private budget(cfg:ModelConfig,auto:boolean,estimate:number){
    const stats=this.meter.stats(this.now(),cfg.hourly)
    if(cfg.dailyCalls&&stats.today>=cfg.dailyCalls)return '今日调用预算已用完'
    if(cfg.dailyTokens&&stats.todayTokens+estimate>cfg.dailyTokens)return '今日 Token 预算不足'
    if(auto&&!stats.remaining)return '本小时自动额度已用完'
    return ''
  }
  async test(input:Input):Promise<Connection>{
    if(this.hidden)return fault('页面不可见，未发起请求')
    let parsed:ReturnType<typeof parse>
    try{parsed=parse(input,true)}catch(e){return fault(e instanceof Error?e.message:'请求配置无效')}
    this.cancel()
    const {cfg,key}=parsed
    const job=this.makeJob('test',0,'Only reply OK.','OK')
    job.test=true
    this.launch(job,cfg,key,'limitOnly')
    return await job.promise as Connection
  }
  private makeJob(id:string,priority:number,system:string,context:string):Job{
    let resolve!:Job['resolve']
    const promise=new Promise<unknown|null>(done=>resolve=done)
    return {id,expires:this.now()+8000,priority,system,context,promise,resolve,label:'连接测试',effort:'default'}
  }
  request(input:Think):Promise<unknown|null>{
    const c=this.config,events:readonly string[]=modes[c.mode]
    const skip=Promise.resolve(null)
    if(this.hidden||this.#active?.job.test||!events.includes(input.event)||input.actor!=='hero'&&!c.allowNPC)return skip
    const id=JSON.stringify([input.actor,input.event,input.id])
    const previous=this.#active?.job.id===id?this.#active.job:this.queue.find(job=>job.id===id)
    if(previous)return previous.promise
    if(this.pauseUntil>this.now()){this.phase='fallback';return skip}
    let context:string
    try{context=JSON.stringify(input.context)}catch{return skip}
    if(!context||size(input.system+context)>c.contextBudget){
      this.phase='fallback'
      this.message='超出上下文预算 · 本地决策'
      return skip
    }
    const priority=input.event==='dialogue'?0:input.actor==='hero'?1:2
    const job=this.makeJob(id,priority,input.system,context)
    if(input.task==='options'||input.task==='dialogue')job.action=input.task
    job.label=input.actor==='merchant'?'行商采购':input.task?taskNames[input.task]:'认知'
    const auto=c.mode==='economy'&&input.effort&&input.effort!=='high'?'low':input.effort
    const effort=c.reasoningEffort==='auto'?auto:c.reasoningEffort
    if(effort==='low'||effort==='medium'||effort==='high')job.effort=effort
    this.queue.push(job)
    this.queue.sort((a,b)=>a.priority-b.priority)
    if(this.queue.length+Number(!!this.#active)>c.pendingLimit)this.queue.pop()!.resolve(null)
    this.pump()
    return job.promise
  }
  // 主动交流优先于自动规划。出队时若情境过旧或自动思考仍冷却，则立即沿用本地决定。
  private pump(){
    while(!this.#active&&this.queue.length){
      const job=this.queue.shift()!
      if(this.now()>job.expires){
        job.resolve(null)
        continue
      }
      this.launch(job,this.config,this.#key,this.profile)
    }
  }
  private launch(job:Job,cfg:ModelConfig,key:string,profile:Profile,retry=false){
    const minimal=profile==='limitOnly'
    const effort=minimal||profile==='noEffort'?'default':job.effort
    // 厂商扩展只发往已识别的官方地址或玩家显式指定的兼容渠道。
    const fast=profile!=='noFast'&&(job.test||cfg.mode==='economy'&&cfg.reasoningEffort==='auto'&&effort==='low')&&
      (cfg.fastTasks==='enabled'||cfg.fastTasks==='auto'&&new URL(cfg.baseURL).hostname==='api.deepseek.com')
    const modern=profile==='otherLimit'?!cfg.modernLimit:cfg.modernLimit
    const limit=job.test?64:cfg.maxTokens
    const body=JSON.stringify({
      model:cfg.model,stream:false,
      messages:[{role:'system',content:job.system},{role:'user',content:job.context}],
      ...(fast?{thinking:{type:'disabled'}}:effort==='default'?{}:{reasoning_effort:effort}),
      ...(minimal||profile==='noTemperature'?{}:{temperature:cfg.temperature}),
      [modern?'max_completion_tokens':'max_tokens']:limit
    })
    const estimate=size(body)+limit
    const reason=this.budget(cfg,!!job.priority,estimate)
    if(reason){
      this.phase='budget'
      this.message=reason+' · 本地决策'
      job.resolve(job.test?fault(reason):null)
      return
    }
    const start=this.now(),abort=new AbortController()
    if(!retry&&(job.priority&&!this.meter.ready(start,cfg.interval)||
      job.action&&!this.meter.canSpeak(start,job.action,cfg.mode==='economy'?10:2))){
      if(this.phase==='ready')this.message='调用间隔内，继续本地判断'
      job.resolve(null)
      return
    }
    const timer=setTimeout(()=>{
      if(this.#active?.abort!==abort)return
      abort.abort()
      this.finish('请求超时')
    },cfg.timeout*1000)
    const active=this.#active={job,abort,timer,start,fast}
    this.recentEffort='最近请求 · '+job.label+' / '+(fast?'关闭思考':effort==='default'?'默认':effort)+
      (job.effort!==effort?'（兼容回退）':'')
    this.message=job.test?'正在测试连接':'正在思考'
    this.meter.begin(start,!!job.priority,estimate,job.action)
    void this.execute(active,cfg,key,body,profile)
  }
  private async execute(active:Active,cfg:ModelConfig,key:string,body:string,profile:Profile){
    const {job,abort}=active
    let response:ResponseData
    try{
      response=await this.send({url:endpoint(cfg.baseURL,cfg.manual),key,body,signal:abort.signal})
    }catch{
      if(active===this.#active)this.finish('网络连接失败，可能断网、跨域受限或发生重定向。可改用本地网关')
      return
    }
    if(active!==this.#active)return
    const {status,text,retry}=response
    if(status!==200){
      if(cfg.compatRetry&&profile==='full'&&[400,422].includes(status)&&/thinking|reasoning_effort|temperature|max_(completion_)?tokens|unsupported.parameter|extra_forbidden/i.test(text)){
        // 仅当接口明确拒绝可选参数时降级一次。两次真实请求均计入额度。
        const now=this.now()
        this.meter.end(now,now-active.start,false,null)
        clearTimeout(active.timer)
        this.#active=undefined
        // 即使服务声称不兼容，也不可在重试时无意去掉输出上限。
        this.profile=/thinking/i.test(text)&&active.fast?'noFast':
          /max_(completion_)?tokens/i.test(text)?'otherLimit':
          /temperature/i.test(text)?'noTemperature':
          /reasoning_effort/i.test(text)?'noEffort':'limitOnly'
        this.launch(job,cfg,key,this.profile,true)
        this.pump()
        return
      }
      this.finish(explain(status,text),null,undefined,retry)
      return
    }
    let usage:unknown
    try{
      const envelope=JSON.parse(text)
      usage=envelope.usage
      if(envelope.choices?.[0]?.finish_reason==='length'){
        this.finish(job.test?'接口已响应，但测试回复达到输出上限。兼容网关可尝试关闭思考。':
          '回复达到输出上限，已放弃不完整的决定',null,usage)
        return
      }
      const content=envelope.choices[0].message.content
      if(typeof content!=='string'||!content.trim())throw Error()
      if(job.test){
        const model=envelope.model??cfg.model
        if(typeof model!=='string'||!model.trim()||model.length>160||/[\x00-\x1f<>]/.test(model)||key&&model.includes(key))throw Error()
        const ms=Math.round(this.now()-active.start)
        this.finish('',{ok:true,model,ms,message:'连接成功 · '+model+' 可用 · '+ms+' ms'},usage)
      }else this.finish('',decode(content,key),usage)
    }catch{
      this.finish('响应格式不兼容，请检查 Chat Completions 接口与 JSON 输出',null,usage)
    }
  }
  private finish(error:string,result:unknown=null,usage?:unknown,retry=0){
    const active=this.#active!
    this.#active=undefined
    clearTimeout(active.timer)
    const {job,start}=active
    const now=this.now(),ms=Math.round(now-start)
    this.meter.end(now,ms,!error,usage)
    if(job.test){
      this.ready()
      job.resolve(error?fault(error,ms):result)
      return
    }
    if(error){
      const wait=Math.max(Math.min(retry,3600),Math.min(300,15*2**this.failures++))
      const stop=this.config.fallback==='suspend'
      this.pauseUntil=stop?Infinity:this.now()+wait*1000
      this.unavailableUntil=this.now()+1500
      this.phase=stop?'fallback':'unavailable'
      this.message=error+' · 已回退本地，'+(stop?'暂停至重新应用':'退避 '+wait+' 秒')
      job.resolve(null)
      this.flush()
      return
    }
    this.failures=this.pauseUntil=0
    this.phase='connected'
    this.message={full:'已连接 · 收到模型回复',limitOnly:'已连接 · 仅保留输出上限',otherLimit:'已连接 · 已切换输出上限字段',
      noFast:'已连接 · 服务不支持关闭思考，沿用自动分档',
      noEffort:'已连接 · 兼容回退至服务默认思考强度',noTemperature:'已连接 · 已停用不兼容的温度参数'}[this.profile]
    job.resolve(result)
    this.pump()
  }
}
