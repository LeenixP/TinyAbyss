import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { once } from 'node:events'
import { Provider, endpoint, type Think, type Transport } from '../src/living/provider'

const task:Think={actor:'hero',event:'major',id:'camp-1',system:'只给一个合法选项',context:{name:'洛安'}}
const config={mode:'standard',baseURL:'http://127.0.0.1:4321/v1/',model:'fixture',interval:1} as const
const ok=(content='{"goal":"rest"}')=>({
  status:200,text:JSON.stringify({choices:[{message:{content}}],usage:{total_tokens:19}})
})
test('节约模式只在明确支持的普通任务关闭思考，高风险与手动选择仍保留强度',async()=>{
  const calls:string[]=[]
  const p=new Provider(async({body})=>{calls.push(body);return ok()})
  const direct={...config,baseURL:'https://api.deepseek.com',mode:'economy'} as const
  for(const cfg of [direct,{...direct,baseURL:'https://api.deepseek.com.example.invalid'},
    {...direct,fastTasks:'never' as const},{...direct,reasoningEffort:'medium' as const},
    {...direct,baseURL:config.baseURL,fastTasks:'enabled' as const}]){
    p.configure(cfg)
    await p.request({...task,event:'dialogue',effort:'medium'})
  }
  p.configure(direct)
  await p.request({...task,event:'dialogue',effort:'high'})
  assert.deepEqual(calls.map(raw=>JSON.parse(raw).thinking?.type??JSON.parse(raw).reasoning_effort),
    ['disabled','low','low','medium','disabled','high'])
  assert.ok(calls.every(raw=>!raw.includes('thinking')||!raw.includes('reasoning_effort')))
})
test('不支持 thinking 时只重试一次，回退后保留输出限制',async()=>{
  const bodies:string[]=[]
  const p=new Provider(async({body})=>{
    bodies.push(body)
    return bodies.length===1?{status:400,text:'unsupported field thinking'}:ok()
  })
  p.configure({...config,mode:'economy',fastTasks:'enabled',maxTokens:256})
  assert.ok(await p.request({...task,event:'dialogue',effort:'low'}))
  assert.equal(bodies.length,2)
  const second=JSON.parse(bodies[1])
  assert.ok(!('thinking' in second))
  assert.equal(second.reasoning_effort,'low')
  assert.equal(second.max_tokens,256)
})
test('根地址、版本前缀、自定义完整地址和手动路径',()=>{
  for(const suffix of ['','/','/v1','/v1/','/v1/chat/completions','/v1/chat/completions/']){
    assert.equal(endpoint('https://host.invalid'+suffix),'https://host.invalid/v1/chat/completions')
  }
  assert.equal(endpoint('https://host.invalid/team/v1/'),'https://host.invalid/team/v1/chat/completions')
  assert.equal(endpoint('http://localhost:7001/custom/',true),'http://localhost:7001/custom/')
  assert.throws(()=>endpoint('http://host.invalid/v1',true))
})
test('低成本探测在受支持端点关闭思考，耗尽输出时不误报为密钥或格式错误',async()=>{
  const bodies:string[]=[]
  const p=new Provider(async({body})=>{
    bodies.push(body)
    return bodies.length===1?ok('OK'):{status:200,text:JSON.stringify({
      choices:[{finish_reason:'length',message:{content:''}}],
      usage:{prompt_tokens:35,completion_tokens:64,total_tokens:99}
    })}
  })
  const result=await p.test({...config,baseURL:'https://api.deepseek.com'})
  assert.ok(result.ok)
  const sent=JSON.parse(bodies[0])
  assert.deepEqual(sent.thinking,{type:'disabled'})
  assert.equal(sent.max_tokens,64)
  assert.ok(!('reasoning_effort' in sent))
  const capped=await p.test(config)
  assert.equal(capped.ok,false)
  assert.match(capped.message,/上限/)
  assert.equal(p.stats.total,118)
  assert.equal(p.stats.calls,2)
})

test('测试连接为独立最小请求，不发送世界数据，不更改配置，支持免密服务',async()=>{
  let now=50
  const p=new Provider(async({key,body})=>{
    const data=JSON.parse(body)
    assert.deepEqual(Object.keys(data).sort(),['max_tokens','messages','model','stream'])
    assert.equal(data.max_tokens,64)
    assert.equal(data.messages[1].content,'OK')
    assert.ok(!body.includes('洛安'))
    assert.equal(key,'')
    now+=311
    return {status:200,text:JSON.stringify({model:'fixture-actual',choices:[{message:{content:'OK'}}],
      usage:{prompt_tokens:21,completion_tokens:2,total_tokens:23}})}
  },()=>now)
  const result=await p.test({...config,reasoningEffort:'high'})
  assert.equal(result.model,'fixture-actual')
  assert.match(result.message,/连接成功/)
  assert.equal(result.ms,311)
  assert.equal(p.config.mode,'offline')
  assert.equal(p.stats.input,21)
  assert.equal(p.stats.output,2)
  assert.equal(p.stats.total,23)
  assert.equal(p.stats.missing,0)
  assert.equal(p.stats.remaining,30)
  assert.equal(p.stats.calls,1)
})

test('固定思考档覆盖自动建议，默认不发字段，非法配置被拒绝',async()=>{
  const bodies:string[]=[]
  const p=new Provider(async({body})=>{bodies.push(body);return ok()})
  assert.equal(p.config.reasoningEffort,'auto')
  for(const reasoningEffort of ['high','medium','low','default','auto'] as const){
    p.configure({...config,reasoningEffort})
    await p.request({...task,event:'dialogue',effort:'low'})
    const data=JSON.parse(bodies.at(-1)!)
    if(reasoningEffort==='default')assert.ok(!('reasoning_effort' in data))
    else assert.equal(data.reasoning_effort,reasoningEffort==='auto'?'low':reasoningEffort)
  }
  assert.throws(()=>p.configure({...config,reasoningEffort:'turbo' as never}))
  assert.throws(()=>p.configure({...config,reasoningEffort:null as never}))
  assert.equal(bodies.length,5)
})

test('拒绝思考强度只去掉该字段，重试有上限，换模型恢复选档',async()=>{
  for(const options of [{},{compatRetry:false},{dailyCalls:1}]){
    const bodies:string[]=[]
    const p=new Provider(async({body})=>{
      bodies.push(body)
      return bodies.length===1?{status:422,text:'reasoning_effort is not supported'}:ok()
    })
    p.configure({...config,...options})
    const chat={...task,event:'dialogue',effort:'high'} as const
    await p.request(chat)
    const first=JSON.parse(bodies[0])
    assert.equal(first.reasoning_effort,'high')
    if(Object.keys(options).length){
      assert.equal(bodies.length,1)
      continue
    }
    delete first.reasoning_effort
    assert.deepEqual(JSON.parse(bodies[1]),first)
    assert.match(p.effortStatus,/默认.*兼容/)
    await p.request({...chat,id:'next',effort:'low'})
    assert.deepEqual(JSON.parse(bodies[2]),first)
    p.configure({...config,model:'other'})
    await p.request(chat)
    assert.equal(JSON.parse(bodies[3]).reasoning_effort,'high')
  }
})

test('显式思考档与温度冲突，重试保留档位和输出上限',async()=>{
  const bodies:string[]=[]
  const p=new Provider(async({body})=>{
    bodies.push(body)
    return bodies.length===1?{status:400,text:'temperature is unsupported with reasoning_effort'}:ok()
  })
  p.configure({...config,reasoningEffort:'medium',modernLimit:true})
  assert.ok(await p.request(task))
  const data=JSON.parse(bodies[1])
  assert.ok(!('temperature' in data))
  assert.equal(data.reasoning_effort,'medium')
  assert.equal(data.max_completion_tokens,512)
})

test('兼容服务拒绝可选参数，预算保护下重试保留输出上限，统计两次真实调用',async()=>{
  let count=0
  const p=new Provider(async({body})=>{
    const data=JSON.parse(body)
    if(!count++)return {status:400,text:'{"error":{"message":"unsupported parameter: temperature"}}'}
    assert.deepEqual(Object.keys(data).sort(),['max_tokens','messages','model','stream'])
    assert.equal(data.max_tokens,512)
    return ok()
  })
  p.configure(config)
  assert.deepEqual(await p.request(task),{goal:'rest'})
  assert.equal(p.stats.calls,2)
  assert.equal(p.stats.failed,1)
  assert.equal(p.stats.success,1)
  assert.equal(p.stats.remaining,28)
})

test('输出参数不兼容时只换字段重试一次，默认预算下不会发送无上限的推理请求',async()=>{
  const bodies:string[]=[]
  const p=new Provider(async({body})=>{
    bodies.push(body)
    return bodies.length===1?{status:400,text:'use max_completion_tokens instead of max_tokens'}:ok()
  })
  p.configure({...config,maxTokens:384})
  assert.ok(await p.request(task))
  assert.equal(bodies.length,2)
  assert.equal(JSON.parse(bodies[1]).max_completion_tokens,384)
  assert.ok(!('max_tokens' in JSON.parse(bodies[1])))
  assert.equal(p.stats.failed,1)
  assert.equal(p.stats.success,1)
})

test('节约模式降低后台频率、限定每日调用与 Token，重复开页、重载均不能刷掉限额',async()=>{
  const values=new Map<string,string>()
  const store={getItem:(s:string)=>values.get(s)??null,setItem:(s:string,v:string)=>{values.set(s,v)}}
  let now=0
  const enabled=()=>{
    const p=new Provider(async()=>ok(),()=>now,store)
    p.configure({...config,mode:'economy',interval:undefined})
    return p
  }
  const original=enabled()
  assert.equal(original.config.interval,600)
  assert.equal(original.config.hourly,6)
  assert.equal(original.config.dailyCalls,60)
  assert.equal(original.config.dailyTokens,30000)
  assert.ok(await original.request(task))
  const chat={...task,event:'dialogue',task:'dialogue'} as const
  assert.ok(await original.request(chat))
  now+=1000
  const reloaded=enabled()
  assert.equal(await reloaded.request(task),null)
  assert.equal(await reloaded.request(chat),null)
  now+=10000
  assert.ok(await reloaded.request(chat))
  now+=600000
  assert.ok(await reloaded.request(task))
  assert.equal(reloaded.stats.today,4)
  assert.equal(reloaded.stats.remaining,4)
  assert.ok(!JSON.stringify([...values]).includes('洛安'))
})

test('请求发出即保守预留当日预算，成功后按实际用量结算，未结束时刷新也有保护',async()=>{
  const values=new Map<string,string>()
  const store={getItem:(s:string)=>values.get(s)??null,setItem:(s:string,v:string)=>{values.set(s,v)}}
  let complete!:()=>void
  const p=new Provider(()=>new Promise(resolve=>complete=()=>resolve(ok())),undefined,store)
  p.configure(config)
  const active=p.request(task)
  assert.equal(p.stats.today,1)
  assert.ok(p.stats.todayTokens>=512)
  const second=new Provider(async()=>ok(),undefined,store)
  second.configure({...config,dailyTokens:512})
  assert.equal(await second.request({...task,event:'dialogue'}),null)
  assert.equal(second.stats.calls,0)
  complete()
  assert.ok(await active)
  assert.equal(p.stats.todayTokens,19)
  assert.equal(second.stats.todayTokens,19)
  assert.equal(second.stats.todayReported,19)
  assert.equal(second.stats.total,0)
})

test('同类交互短时间只发一次，标准模式选项与对话可分别触发，预算仍包括失败',async()=>{
  let now=100
  const p=new Provider(async()=>ok(),()=>now)
  p.configure(config)
  const open={...task,event:'dialogue',task:'options'} as const
  assert.ok(await p.request(open))
  assert.equal(await p.request({...open,id:'again'}),null)
  assert.ok(await p.request({...open,task:'dialogue'}))
  assert.equal(await p.request({...open,task:'dialogue',id:'repeat'}),null)
  now+=2001
  assert.ok(await p.request(open))
  assert.equal(p.stats.calls,3)
})

test('调低并发任务上限时保留玩家对话，关闭重试或预算不足时绝不补发',async()=>{
  const pending:Array<()=>void>=[]
  const p=new Provider(()=>new Promise(resolve=>pending.push(()=>resolve(ok()))))
  assert.throws(()=>p.configure({...config,pendingLimit:0}))
  assert.throws(()=>p.configure({...config,pendingLimit:5}))
  assert.throws(()=>p.configure({...config,mode:'constructor' as never}))
  p.configure({...config,pendingLimit:2,allowNPC:true})
  const hero=p.request(task)
  const merchant=p.request({...task,actor:'merchant'})
  const advice=p.request({...task,event:'dialogue'})
  assert.equal(await merchant,null)
  assert.equal(pending.length,1)
  pending[0]()
  assert.ok(await hero)
  assert.equal(pending.length,2)
  pending[1]()
  assert.ok(await advice)
  for(const options of [{compatRetry:false},{dailyCalls:1},{hourly:1}]){
    const broken=new Provider(async()=>({status:422,text:'unsupported parameter: max_tokens'}))
    broken.configure({...config,...options})
    assert.equal(await broken.request(task),null)
    assert.equal(broken.stats.calls,1)
  }
})

test('连接测试中文分类，不打印错误正文、密钥或请求头',async()=>{
  const key=randomUUID()
  for(const [status,code,match] of [
    [401,'unauthorized',/密钥/],[404,'model_not_found',/模型/],[404,'not_found',/地址/],
    [402,'payment_required',/额度/],[429,'insufficient_quota',/额度/],[429,'slow_down',/限流/],
    [500,'server_error',/服务/],[504,'bad_gateway',/超时/],[200,'',/格式/],[0,'',/跨域/]
  ] as const){
    const p=new Provider(async()=>{
      if(!status)throw new TypeError(key)
      return {status,text:JSON.stringify({error:{code,message:key}})}
    })
    const result=await p.test({...config,key})
    assert.equal(result.ok,false)
    assert.match(result.message,match)
    assert.ok(!JSON.stringify(result).includes(key))
  }
})

test('网页隐藏取消在途与待处理调用，前台恢复；测试期间不让游戏并发发送',async()=>{
  const pending:Array<()=>void>=[]
  const p=new Provider(()=>new Promise(resolve=>pending.push(()=>resolve(ok()))))
  p.configure(config)
  const first=p.request(task)
  const second=p.request({...task,event:'dialogue'})
  p.setHidden(true)
  assert.equal(await first,null)
  assert.equal(await second,null)
  assert.equal(await p.request(task),null)
  assert.equal((await p.test(config)).ok,false)
  p.setHidden(false)
  const check=p.test(config)
  assert.equal(await p.request({...task,event:'dialogue'}),null)
  assert.equal(pending.length,2)
  pending[0]()
  pending[1]()
  assert.equal((await check).ok,true)
})
test('本地日预算跨页面恢复，无 usage 时显式标记，额度用完不阻塞本地',async()=>{
  const values=new Map<string,string>()
  const store={getItem:(s:string)=>values.get(s)??null,setItem:(s:string,v:string)=>{values.set(s,v)}}
  const key=randomUUID()
  const p=new Provider(async()=>ok(),undefined,store)
  p.configure({...config,key,dailyCalls:1})
  assert.ok(await p.request(task))
  assert.equal(p.stats.today,1)
  assert.equal(p.stats.missing,1)
  assert.ok(!JSON.stringify([...values]).includes(key))
  const next=new Provider(async()=>ok(),undefined,store)
  next.configure({...config,dailyTokens:19})
  assert.equal(await next.request(task),null)
  assert.equal(next.state,'budget')
  next.configure({...config,dailyCalls:1})
  assert.equal(await next.request({...task,event:'dialogue'}),null)
  assert.equal(next.stats.calls,0)
})
test('离线零请求，显式启用后按模式、角色、UTF-8 上下文预算过滤',async()=>{
  let now=0,count=0
  const p=new Provider(async()=>{count++;return ok()},()=>now)
  assert.equal(await p.request(task),null)
  for(const url of ['file:///x','http://remote.invalid','https://abc@service.invalid','https://a.invalid/?key=x']){
    assert.throws(()=>p.configure({...config,baseURL:url}))
  }
  assert.throws(()=>p.configure({...config,contextBudget:200}))
  p.configure({...config,mode:'dialogue',contextBudget:1024})
  assert.equal(await p.request(task),null)
  assert.equal(await p.request({...task,event:'dialogue',actor:'merchant'}),null)
  assert.equal(await p.request({...task,event:'dialogue',context:'字'.repeat(500)}),null)
  assert.equal(count,0)
  assert.deepEqual(await p.request({...task,event:'dialogue'}),{goal:'rest'})
  now+=1000
  for(const mode of ['economy','standard','immersive'] as const){
    p.configure({...config,mode,allowNPC:true})
    for(const event of ['major','discovery','plan'] as const){
      const result=await p.request({...task,event,actor:'merchant'})
      const expected=event==='major'||(event==='discovery'&&mode!=='economy')||mode==='immersive'
      assert.equal(!!result,expected)
      now+=1000
    }
  }
  assert.equal(count,7)
})

test('兼容请求不含多余字段，重复合并，限频限额跨切换保持，密钥不出现在状态里',async()=>{
  let now=0
  const calls:Parameters<Transport>[0][]=[]
  const key=randomUUID()
  const p=new Provider(async request=>{calls.push(request);return ok()},()=>now)
  p.configure({...config,key,hourly:2,temperature:.6,maxTokens:256})
  const first=p.request(task)
  assert.equal(first,p.request(task))
  assert.deepEqual(await first,{goal:'rest'})
  assert.equal(calls[0].url,'http://127.0.0.1:4321/v1/chat/completions')
  assert.ok(calls[0].key===key)
  assert.ok(!JSON.stringify(p).includes(key)&&!p.status.includes(key))
  assert.deepEqual(JSON.parse(calls[0].body),{
    messages:[{role:'system',content:task.system},{role:'user',content:JSON.stringify(task.context)}],
    model:'fixture',temperature:.6,max_tokens:256,stream:false
  })
  assert.equal(await p.request({...task,id:'next'}),null)
  now+=1500
  p.configure({...config,hourly:2,modernLimit:true,model:'fixture-2'})
  await p.request(task)
  assert.equal(calls[1].key,'')
  assert.ok(JSON.parse(calls[1].body).max_completion_tokens)
  now+=1600
  assert.equal(await p.request(task),null)
  assert.equal(p.stats.total,38)
  assert.equal(calls.length,2)
  now+=3600000
  assert.ok(await p.request(task))
})

test('队列单飞，取消时释放所有等待者，切换模型后旧响应失效',async()=>{
  let now=0
  const waiting:Array<()=>void>=[]
  const p=new Provider(()=>new Promise(resolve=>waiting.push(()=>resolve(ok()))),()=>now)
  p.configure({...config,allowNPC:true})
  const first=p.request(task)
  now+=1000
  const next=p.request({...task,actor:'merchant'})
  assert.equal(waiting.length,1)
  waiting[0]()
  assert.ok(await first)
  assert.equal(waiting.length,2)
  const later=p.request({...task,id:'later'})
  p.configure({...config,model:'other'})
  assert.equal(await next,null)
  assert.equal(await later,null)
  waiting[1]()
  assert.equal(waiting.length,2)
  now+=1100
  const switched=p.request(task)
  waiting[2]()
  assert.deepEqual(await switched,{goal:'rest'})
})

test('错误 JSON、空选择、限流、断网与回显密钥均回退，退避后只处理新事件',async()=>{
  const key=randomUUID()
  const escaped=key.split('').map(c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).join('')
  for(const response of [
    {status:429,text:'',retry:120},{status:200,text:'!'},{status:200,text:'{"choices":[]}'},
    ok('wrong'),ok('[]'),ok('{"message":"'+escaped+'"}'),null
  ]){
    let now=0,count=0
    const p=new Provider(async()=>{
      if(count++)return ok()
      if(!response)throw new Error('模拟断网')
      return response
    },()=>now)
    p.configure({...config,key})
    assert.equal(await p.request(task),null)
    now+=response?.status===429?90000:2000
    assert.equal(await p.request(task),null)
    assert.equal(count,1)
    assert.ok(!p.status.includes(key))
    now+=121000
    assert.ok(await p.request(task))
  }
})

test('超时终止传输，暂停策略需重新应用，世界可继续使用本地决策',async()=>{
  let now=0,aborted=false
  const p=new Provider(({signal})=>new Promise(()=>signal.addEventListener('abort',()=>aborted=true)),()=>now)
  p.configure({...config,timeout:1,fallback:'suspend'})
  assert.equal(await p.request(task),null)
  assert.equal(aborted,true)
  now+=3600000
  assert.equal(await p.request(task),null)
  assert.match(p.status,/暂停/)
})

async function listen(server:Server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address=server.address()
  if(!address||typeof address==='string')throw Error()
  return 'http://127.0.0.1:'+address.port+'/v1'
}
test('网关只允许三个显式思考档，并保留上游拒绝该字段的分类',async t=>{
  const {createGateway}=await import(new URL('../tools/living-gateway.mjs',import.meta.url).href)
  const calls:string[]=[]
  const upstream=createServer(async(req,res)=>{
    let text=''
    for await(const chunk of req)text+=chunk
    calls.push(JSON.parse(text).reasoning_effort)
    res.writeHead(422);res.end(calls.length<=3?'unknown field reasoning_effort':'unsupported max_tokens')
  })
  const token=randomUUID()
  const gateway=createGateway({baseURL:await listen(upstream),token})
  t.after(()=>{upstream.close();gateway.close()})
  const url=await listen(gateway)+'/chat/completions'
  const headers={'content-type':'application/json',origin:'null',authorization:'Bearer '+token}
  const send=(reasoning_effort:unknown)=>fetch(url,{method:'POST',headers,body:JSON.stringify({
    model:'test',stream:false,reasoning_effort,messages:[{role:'system',content:'test'},{role:'user',content:'OK'}]
  })})
  for(const invalid of ['default','auto',null,4,'turbo',['low']])assert.equal((await send(invalid)).status,400)
  for(const level of ['low','medium','high']){
    const res=await send(level)
    assert.equal(res.status,422)
    assert.match(await res.text(),/reasoning_effort/)
  }
  assert.deepEqual(calls,['low','medium','high'])
  assert.match(await (await send('low')).text(),/unsupported_parameter_max_tokens/)
})
test('本地网关仅转发通过鉴权的固定端点，屏蔽上游密钥与错误正文',async t=>{
  const {createGateway}=await import(new URL('../tools/living-gateway.mjs',import.meta.url).href)
  const key=randomUUID(),token=randomUUID()
  let calls=0,authorized=false
  const upstream=createServer(async(req,res)=>{
    calls++
    authorized=req.headers.authorization==='Bearer '+key&&req.url==='/v1/chat/completions'
    if(calls===2){res.writeHead(429);res.end(key);return}
    if(calls===3){res.end(ok(JSON.stringify({message:key})).text);return}
    if(calls===4){res.writeHead(400);res.end('unsupported parameter: temperature '+key);return}
    if(calls===5){res.writeHead(404);res.end('model_not_found '+key);return}
    if(calls===6||calls===7){res.writeHead(307,{Location:'/other'});res.end();return}
    res.end(ok().text)
  })
  const baseURL=await listen(upstream)
  const gateway=createGateway({baseURL,key,token})
  t.after(()=>{upstream.close();gateway.close()})
  const url=await listen(gateway)+'/chat/completions'
  const headers={'content-type':'application/json',origin:'null',authorization:'Bearer '+token}
  const body=JSON.stringify({model:'fixture',messages:[{role:'system',content:'只输出 JSON'},
    {role:'user',content:'{}'}],max_tokens:120,temperature:.4,stream:false})
  const options={method:'POST',headers,body}
  const cors=await fetch(url,{method:'OPTIONS',headers:{origin:'null'}})
  assert.equal(cors.status,204)
  assert.ok(cors.headers.get('access-control-allow-headers')?.toLowerCase().includes('authorization'))
  assert.equal((await fetch(url,{...options,headers:{...headers,origin:'https://foreign.invalid'}})).status,403)
  assert.equal((await fetch(url,{...options,headers:{...headers,authorization:''}})).status,403)
  assert.equal((await fetch(url,{...options,body:JSON.stringify({...JSON.parse(body),tools:[]})})).status,400)
  assert.equal(calls,0)
  assert.equal(await (await fetch(url,options)).text(),ok().text)
  assert.ok(authorized)
  const fail=await fetch(url,options)
  assert.equal(fail.status,429)
  assert.ok(!(await fail.text()).includes(key))
  assert.ok(!(await (await fetch(url,options)).text()).includes(key))
  const minimal=await (await fetch(url,options)).text()
  assert.match(minimal,/unsupported_parameter/)
  assert.ok(!minimal.includes(key))
  const model=await (await fetch(url,options)).text()
  assert.match(model,/model_not_found/)
  assert.ok(!model.includes(key))
  // 无论网关转发或浏览器直连，临时跳转都不能带着凭据和情境访问另一条路径。
  assert.equal((await fetch(url,options)).status,502)
  assert.equal(calls,6)
  const p=new Provider()
  const result=await p.test({...config,baseURL,key})
  assert.equal(result.ok,false)
  assert.equal(calls,7)
  assert.ok(!JSON.stringify(result).includes(key))
})
