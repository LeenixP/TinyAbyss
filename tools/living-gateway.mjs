import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {pathToFileURL} from 'node:url'

// 网关只向启动者指定的固定上游转发。浏览器只能选择模型，无权指定上游地址或附加工具。
function endpoint(baseURL){
  const url=new URL(baseURL)
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname)
  if(url.protocol!=='https:'&&!(local&&url.protocol==='http:')||url.username||url.password||/[?#]/.test(url.href))throw Error()
  const target=url.href.replace(/\/+$/,'')
  if(url.pathname==='/')return target+'/v1/chat/completions'
  return target.endsWith('/chat/completions')?target:target+'/chat/completions'
}
async function read(stream,limit){
  const chunks=[]
  let length=0
  for await(const chunk of stream){
    length+=chunk.length
    if(length>limit)throw Error()
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}
function allowed(data){
  const fields=['model','messages','stream','max_tokens','max_completion_tokens','temperature','reasoning_effort','thinking']
  const tokens=data.max_completion_tokens??data.max_tokens
  return Object.keys(data).every(k=>fields.includes(k))&&data.stream===false
    &&typeof data.model==='string'&&data.model.length>0&&data.model.length<=160
    &&(!('max_tokens' in data||'max_completion_tokens' in data)
      ||Number.isInteger(tokens)&&tokens>=64&&tokens<=8192&&('max_tokens' in data)!==('max_completion_tokens' in data))
    &&(!('reasoning_effort' in data)||['low','medium','high'].includes(data.reasoning_effort))
    &&(!('thinking' in data)||!('reasoning_effort' in data)&&data.thinking?.type==='disabled'&&Object.keys(data.thinking).length===1)
    &&(!('temperature' in data)||Number.isFinite(data.temperature)&&data.temperature>=0&&data.temperature<=2)
    &&Array.isArray(data.messages)&&data.messages.length===2
    &&data.messages.every((m,i)=>Object.keys(m).length===2&&m.role===(i?'user':'system')&&typeof m.content==='string')
}
function demo(data){
  const prompt=data.messages[1].content
  let content='OK'
  if(prompt!=='OK'){
    const {actor,task,availableGoals,availableOptions,plans}=JSON.parse(prompt)
    let answer
    if(task==='strategy'){
      const goal=availableGoals[0]
      answer=actor==='hero'?{goal,plan:plans[goal],thought:'先核对眼下的打算。'}:{goal}
    }else if(task==='options')answer={options:availableOptions.slice(0,3)}
    else if(task==='summary')answer={summary:'这一段旅程值得记下。'}
    else if(task==='dialogue'||task==='reaction')answer={message:'守护者，我会留心路上的动静。'}
    else throw Error()
    content=JSON.stringify(answer)
  }
  return JSON.stringify({model:data.model,choices:[{message:{role:'assistant',content}}]})
}
function safeBody(body,key){
  if(!key)return body
  const check=(k,v)=>{
    if(k.includes(key)||typeof v==='string'&&v.includes(key))throw Error()
    return v
  }
  const envelope=JSON.parse(body,check)
  const content=envelope.choices[0].message.content
  if(typeof content==='string'&&/^\s*[\[{]/.test(content))JSON.parse(content,check)
  return body
}

// 只传回固定错误分类，避免上游的异常正文或调试信息进入页面。
function publicError(body){
  if(/insufficient_quota|insufficient.balance|billing_hard_limit|余额不足/i.test(body))return 'insufficient_quota'
  if(/model[_ -]?not[_ -]?found|unknown model|model.{0,80}(does not exist|not available)|模型不存在/i.test(body))return 'model_not_found'
  if(/invalid_api_key|invalid api key/i.test(body))return 'invalid_api_key'
  if(/temperature/i.test(body))return 'unsupported_parameter_temperature'
  if(/thinking/i.test(body))return 'unsupported_parameter_thinking'
  if(/reasoning_effort/i.test(body))return 'unsupported_parameter_reasoning_effort'
  if(/max_(completion_)?tokens/i.test(body))return 'unsupported_parameter_max_tokens'
  if(/unsupported.parameter|extra_forbidden/i.test(body))return 'unsupported_parameter'
  return 'upstream_error'
}

export function createGateway({baseURL,key='',token,mock=false}){
  const url=mock?'':endpoint(baseURL)
  if(typeof token!=='string'||token.length<24||!/^[\x21-\x7e]{0,2048}$/.test(key))throw Error()
  return createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    const finish=(code,content='{}')=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(content)
    }
    // file: 及沙箱页面可能共享 null 来源，不能仅依赖 Origin 认证。
    if(req.headers.host!=='127.0.0.1:'+req.socket.localPort||req.headers.origin!=='null'
      ||req.url!=='/v1/chat/completions')return finish(403)
    res.setHeader('Access-Control-Allow-Origin','*')
    res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization')
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
    res.setHeader('Access-Control-Expose-Headers','Retry-After')
    if(req.method==='OPTIONS')return finish(204,'')
    if(req.method!=='POST'||req.headers.authorization!=='Bearer '+token)return finish(403)
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return finish(415)
    let data
    try{
      data=JSON.parse(await read(req,98304))
      if(!allowed(data))return finish(400)
      if(mock)return finish(200,demo(data))
    }catch{return finish(400)}
    const abort=new AbortController()
    res.on('close',()=>abort.abort())
    try{
      const headers={'content-type':'application/json'}
      if(key)headers.authorization='Bearer '+key
      const upstream=await fetch(url,{method:'POST',headers,body:JSON.stringify(data),redirect:'error',
        signal:AbortSignal.any([abort.signal,AbortSignal.timeout(120000)])})
      if(upstream.status!==200){
        const retry=upstream.headers.get('retry-after')
        if(/^\d{1,5}$/.test(retry))res.setHeader('Retry-After',retry)
        const msg=upstream.body?await read(upstream.body,16384).catch(()=>''):''
        return finish(upstream.status>=400?upstream.status:502,JSON.stringify({error:{code:publicError(msg)}}))
      }
      finish(200,safeBody(await read(upstream.body,131072),key))
    }catch{finish(502)}
  })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const baseURL=process.argv[2],mock=baseURL==='--mock'
  try{
    const token=randomBytes(24).toString('hex')
    const server=createGateway({baseURL,token,mock,key:mock?'':process.env.TINY_ABYSS_GATEWAY_KEY})
    server.listen(0,'127.0.0.1',()=>{
      console.log(mock?'松灯谷 · 本地模拟，不访问上游':'松灯谷 · 本地认知网关')
      console.log('Base URL   http://127.0.0.1:'+server.address().port+'/v1')
      console.log('临时口令（填入 API Key，仅本进程有效）  '+token)
      console.log('请勿分享终端或截图。按 Ctrl+C 结束。')
    })
  }catch{
    console.error('用法   node tools/living-gateway.mjs --mock 或 node tools/living-gateway.mjs <HTTPS 或本机回环 Base URL>')
    process.exitCode=1
  }
}
