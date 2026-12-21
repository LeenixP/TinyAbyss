// npm run world 后运行。本机临时端口，独立 Chrome 资料，不读取环境密钥或真实进度。
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'

const dir='.tmp/v2',root=pathToFileURL(dir+'/index.html').href
const secret=randomUUID(),posts=[],preflights=[],failures=[]
let scenario='ok'
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function decision(context){
  const goal=context.availableGoals?.[0]
  switch(context.task){
    case 'options':return {options:context.availableOptions.slice(0,3)}
    case 'summary':return {summary:'我记得那些有过交集的旅人。'}
    case 'dialogue':case 'reaction':return {message:'我会记着这番话，也会当心脚下。'}
    case 'strategy':return context.actor==='merchant'?{goal}:{goal,plan:context.plans[goal],thought:'我想顺着熟悉的路走一段。'}
    default:throw Error('未知任务')
  }
}
const server=createServer(async(req,res)=>{
  const test=scenario
  try{
    const path=req.url
    assert.ok(!path.includes(secret)&&req.headers.origin==='null')
    if(path.startsWith('/denied/')){
      if(req.method!=='OPTIONS')failures.push('跨域预检遭拒后仍传输正文')
      res.writeHead(403);res.end();return
    }
    res.setHeader('Access-Control-Allow-Origin','null')
    res.setHeader('Access-Control-Allow-Headers','authorization,content-type')
    res.setHeader('Access-Control-Allow-Methods','POST,OPTIONS')
    res.setHeader('Access-Control-Allow-Private-Network','true')
    res.setHeader('Content-Type','application/json')
    if(req.method==='OPTIONS'){
      assert.ok(!req.headers.authorization&&req.headers['access-control-request-method']==='POST')
      preflights.push(req.headers['access-control-request-headers']??'')
      res.writeHead(204);res.end();return
    }
    assert.ok(req.method==='POST'&&(path==='/manual'||path.endsWith('/v1/chat/completions'))&&!path.includes('/v1/v1/'))
    assert.ok(req.headers['content-type']?.startsWith('application/json'))
    const authorized=req.headers.authorization==='Bearer '+secret
    assert.ok(authorized||!req.headers.authorization)
    let raw=''
    req.setEncoding('utf8')
    for await(const chunk of req)raw+=chunk
    assert.ok(!raw.includes(secret))
    const body=JSON.parse(raw),{model,messages}=body
    assert.ok(model?.startsWith('valley-')&&body.stream===false&&messages.length===2)
    assert.ok(messages[0].role==='system'&&messages[1].role==='user')
    const probe=messages[1].content==='OK'
    if(probe)assert.ok(!/洛安|绮罗|memory|memories|availableGoals|人格|神谕|松灯/.test(raw)&&!('reasoning_effort' in body)&&body.max_tokens===64)
    else assert.ok(Number.isInteger(body.max_tokens)&&body.max_tokens<=512)
    if('reasoning_effort' in body)assert.ok(['low','medium','high'].includes(body.reasoning_effort))
    const context=probe?null:JSON.parse(messages[1].content)
    if(context){
      assert.ok(!('chronicle' in context||'archive' in context||'history' in context))
      if(context.task!=='strategy')assert.ok(!('inventory' in context||'stock' in context||'known' in context))
      if(context.task==='options')assert.ok(!('memories' in context))
      if(context.task==='dialogue')assert.ok(context.guardianSaid&&context.heroDecision&&!('exchange' in context))
    }
    if(context?.actor==='merchant')assert.ok(!('guardianTrust' in context||'inventory' in context||'stock' in context))
    posts.push({test,authorized,path,model,task:probe?'probe':context.task,actor:context?.actor,effort:body.reasoning_effort})
    if(test==='delay')await wait(950)
    if(test==='timeout')await wait(2400)
    if(test==='drop'){res.destroy();return}
    const error={auth:[401,'invalid_api_key'],model:[404,'model_not_found'],rate:[429,'rate_limit_exceeded'],
      quota:[402,'insufficient_quota'],host:[503,'bad_gateway']}[test]
    if(error){
      res.writeHead(error[0])
      res.end(JSON.stringify({error:{code:error[1],message:'拒绝请求'}}));return
    }
    if(test==='malformed'){res.end('{"choices":[]}');return}
    const content=probe?'OK':JSON.stringify(test==='delay'&&context.task==='dialogue'?
      {message:'嗯，你心里有数就好。松林北边风大，路上多留神。'}:decision(context))
    res.end(JSON.stringify({model,choices:[{message:{role:'assistant',content}}],
      usage:{prompt_tokens:41,completion_tokens:11,total_tokens:52}}))
  }catch{
    failures.push('模拟服务请求与协议不符 · '+test)
    res.destroy()
  }
})
const browser=await chromium.launch({channel:'chrome',headless:true,
  ignoreDefaultArgs:['--enable-unsafe-swiftshader','--allow-file-access-from-files','--disable-web-security']})
const report={chrome:browser.version(),shots:[],checks:[],faults:[],posts}
const ok=name=>{report.checks.push(name);console.log('通过 · '+name)}
server.listen(0,'127.0.0.1')
await once(server,'listening')
const api='http://127.0.0.1:'+server.address().port
const page=async(width,probe=true)=>{
  const p=await browser.newPage({viewport:{width,height:width===480?540:360},acceptDownloads:true})
  p.setDefaultTimeout(7000)
  p.on('pageerror',()=>failures.push('页面脚本异常'))
  p.on('request',r=>{
    if(!r.url().startsWith(root)&&!r.url().startsWith(api+'/'))failures.push('出现意外请求')
  })
  p.on('dialog',d=>d.accept())
  await p.goto(root+(probe==='capture'?'?capture&seed=42':probe?'?probe':''))
  await p.waitForSelector('body[data-ready]')
  return p
}
async function snap(p,name){
  await wait(180)
  if(!await p.evaluate(()=>{
    const d=document.querySelector('dialog[open]'),f=document.querySelector('#llm-key')
    return document.documentElement.scrollWidth<=innerWidth&&(!d||d.scrollWidth<=d.clientWidth+1)
      &&(!f||!f.value||f.type==='password')
  }))throw Error(name+' 出现横向滚动或密钥未隐藏')
  await p.screenshot({path:dir+'/screenshots/'+name+'.png'})
  report.shots.push(name+'.png')
}
const click=async(p,...ids)=>{for(const id of ids)await p.click('#'+id)}
const wisdom=p=>click(p,'settings','wisdom')
const advanced=async p=>{
  if(!await p.locator('#llm-advanced').evaluate(el=>el.open))await p.click('#llm-advanced summary')
  await p.locator('#llm-advanced').evaluate(el=>{
    const d=el.closest('dialog')
    d.scrollTop+=el.getBoundingClientRect().top-d.getBoundingClientRect().top-d.querySelector('.title').offsetHeight-5
  })
}
const fill=async(p,url,model,key=false)=>{
  await p.fill('#llm-url',url)
  await p.fill('#llm-model',model)
  if(key)await p.locator('#llm-key').evaluate((input,value)=>{
    input.value=value
    input.dispatchEvent(new Event('input',{bubbles:true}))
  },secret)
}
const read=p=>p.evaluate(()=>valley.read().w)
const gone=p=>p.waitForSelector('dialog[open]',{state:'hidden'})
const state=p=>p.locator('#intelligence').getAttribute('data-state')
async function clean(p){
  const noKey=await p.evaluate(key=>!JSON.stringify([localStorage,sessionStorage,document.body.innerText]).includes(key),secret)
  assert.ok(noKey,'默认会话密钥不应出现在存储或界面文字中')
}
async function test(p,mode,pattern){
  scenario=mode
  await click(p,'llm-test')
  await p.waitForFunction(re=>new RegExp(re).test(document.querySelector('#llm-result')?.textContent),pattern.source)
  await clean(p)
  if(mode!=='ok'&&!report.faults.includes(mode))report.faults.push(mode)
}
async function accepted(p,task,after=0){
  try{
    await p.waitForFunction(({task,after})=>valley.read().w.mind.records.slice(after)
      .some(r=>r.actor==='hero'&&r.task===task),{task,after})
  }catch(e){
    const w=await read(p)
    console.log({task,scenario,time:w.time,goal:w.mind.goal,recordCount:w.mind.records.length,state:await state(p),posts:posts.slice(-4),failures})
    throw e
  }
}
async function enabled(p){
  await click(p,'llm-apply')
  await gone(p)
}
async function download(p){
  const event=p.waitForEvent('download')
  await click(p,'settings','export','close')
  return readFile(await (await event).path(),'utf8')
}

try{
  const small=await page(320,false)
  await small.waitForSelector('dialog[data-tab=welcome]')
  assert.equal(await small.locator('#llm-key').getAttribute('type'),'password')
  assert.ok(!await small.locator('#llm-save-key').isChecked())
  assert.ok(!await small.locator('#llm-advanced').evaluate(e=>e.open))
  await snap(small,'welcome-320')
  assert.equal(posts.length+preflights.length,0)
  await click(small,'llm-skip')
  await gone(small)
  await small.reload()
  await small.waitForSelector('body[data-ready]')
  await gone(small)
  await small.waitForFunction(()=>JSON.parse(localStorage.getItem('tiny-abyss.living.2')??'{}').w?.time>=1.5)
  assert.equal(posts.length+preflights.length,0)
  await wisdom(small)
  await snap(small,'wisdom-320')
  await advanced(small)
  for(const [field,value] of Object.entries({interval:'600',hourly:'6',memory:'2',calls:'60','daily-tokens':'30000'}))
    assert.equal(await small.inputValue('#llm-'+field),value)
  assert.deepEqual(await small.locator('#llm-effort option').allTextContents(),['自动 · 按任务选择','默认','low','medium','high'])
  assert.equal(await small.inputValue('#llm-effort'),'auto')
  await snap(small,'advanced-320')
  await small.selectOption('#llm-effort','low')
  await snap(small,'effort-320')
  // 在隔离页面内复验缺少新字段的旧配置和损坏的枚举，不影响其他偏好。
  for(const reasoningEffort of [undefined,'invalid']){
    await small.evaluate(config=>localStorage.setItem('tiny-abyss.living.2.wisdom',JSON.stringify(config)),
      {model:'valley-old',baseURL:api,reasoningEffort})
    await small.reload()
    await small.waitForSelector('body[data-ready]')
    await wisdom(small)
    await advanced(small)
    assert.equal(await small.inputValue('#llm-effort'),'auto')
    assert.equal(await small.inputValue('#llm-model'),'valley-old')
  }
  assert.equal(posts.length+preflights.length,0)
  await small.close()
  ok('320 引导跳过、不再弹窗、本地运行、设置重入')

  const p=await page(480)
  await p.waitForSelector('dialog[data-tab=welcome]')
  await snap(p,'welcome-480')
  await advanced(p)
  assert.equal(await p.inputValue('#llm-effort'),'auto')
  await p.selectOption('#llm-effort','high')
  await snap(p,'effort-480')
  await p.click('#llm-advanced summary')
  await fill(p,api,'valley-start',true)
  await click(p,'llm-show')
  assert.equal(await p.locator('#llm-key').getAttribute('type'),'text')
  await click(p,'llm-show')
  await test(p,'ok',/连接成功/)
  await p.locator('dialog').evaluate(d=>d.scrollTop=d.scrollHeight)
  assert.ok(posts.at(-1)?.authorized&&posts.at(-1).path==='/v1/chat/completions')
  assert.ok(preflights.some(h=>h.includes('authorization')&&h.includes('content-type')))
  assert.equal(posts.length,1)
  assert.equal(posts[0].task,'probe')
  await snap(p,'connection-ok')
  ok('480 首次引导、独立测试连接、Origin null 和带认证的 CORS 预检')
  await enabled(p)
  await accepted(p,'strategy')
  assert.equal(posts.find(r=>r.task==='strategy')?.effort,'high')
  const raw=await download(p)
  assert.ok(!raw.includes(secret)&&!/reasoning_effort|reasoningEffort/.test(raw)&&JSON.parse(raw).w.mind.records.some(d=>d.task==='strategy'))
  const beforeOpen=posts.length
  await click(p,'oracle','close','oracle','close','oracle')
  await wait(180)
  assert.equal(posts.length,beforeOpen)
  scenario='delay'
  await click(p,'say-0')
  await p.waitForFunction(()=>document.querySelector('#intelligence')?.dataset.state==='thinking')
  const before=await read(p)
  await wait(480)
  const during=await read(p)
  report.duringRequest={start:before.time,after:during.time}
  assert.ok(during.time>before.time+.15&&
    Math.hypot(before.society.merchant.x-during.society.merchant.x,before.society.merchant.z-during.society.merchant.z)>.15)
  await p.waitForFunction(()=>document.querySelector('#intelligence').dataset.state==='fallback')
  assert.equal(await p.textContent('#reply'),before.mind.history[0].reply)
  assert.equal(await p.textContent('#message'),before.mind.history[0].choice)
  assert.ok(!(await p.textContent('.speech')).includes('你心里有数'))
  assert.ok(!(await read(p)).mind.records.some(r=>r.task==='dialogue'))
  await click(p,'again','say-0')
  await wait(180)
  assert.equal(posts.length,beforeOpen+1)
  assert.equal(posts.at(-1).task,'dialogue')
  ok('节约模式反复打开使用本地选项，连续点击只发送一次回应')
  await click(p,'close')
  scenario='ok'
  await clean(p)
  await click(p,'settings')
  await p.setInputFiles('#file',{name:'journey.json',mimeType:'application/json',buffer:Buffer.from(raw)})
  await gone(p)
  await p.reload()
  await p.waitForSelector('body[data-ready]')
  await gone(p)
  await wisdom(p)
  assert.ok((await p.inputValue('#llm-url')).startsWith(api))
  assert.equal(await p.inputValue('#llm-model'),'valley-start')
  assert.ok(!(await p.inputValue('#llm-key')))
  await snap(p,'wisdom-480')
  await advanced(p)
  assert.equal(await p.inputValue('#llm-effort'),'high')
  assert.match(await p.textContent('#llm-stats'),/已报告 156/)
  await snap(p,'advanced-480')
  ok('真实模拟调用期间推进、接受策略、导出导入、重载保留地址与模型、会话密钥隔离')

  await p.fill('#llm-timeout','1')
  await p.fill('#llm-interval','1')
  await p.selectOption('#llm-mode','standard')
  await fill(p,'invalid','valley-format')
  const initialCount=posts.length
  await test(p,'address',/请求地址错误/)
  assert.equal(posts.length,initialCount)
  await p.check('#llm-manual')
  await fill(p,api+'/manual','valley-manual')
  await test(p,'ok',/连接成功/)
  assert.equal(posts.at(-1)?.path,'/manual')
  await p.uncheck('#llm-manual')
  await fill(p,api+'/v1/','valley-test',true)
  await test(p,'auth',/密钥/)
  await snap(p,'connection-error')
  await fill(p,api+'/custom/api/v1','valley-noauth')
  assert.ok(!(await p.inputValue('#llm-key')),'更换服务必须清空旧密钥')
  await test(p,'ok',/连接成功/)
  assert.ok(!posts.at(-1).authorized&&posts.at(-1).path==='/custom/api/v1/chat/completions')
  await fill(p,api+'/v1/chat/completions','valley-full')
  for(const [mode,pattern] of [
    ['model',/模型不存在|模型.*不可用|模型名称/],['quota',/余额|额度/],['rate',/限流|频率/],
    ['host',/服务端|服务器|503/],['malformed',/格式|不兼容/],['timeout',/超时/],['drop',/跨域|网络/]
  ])await test(p,mode,pattern)
  await fill(p,api+'/denied/v1','valley-denied')
  await test(p,'denied',/跨域/)
  await fill(p,api+'/v1','valley-recover')
  await test(p,'ok',/连接成功/)
  assert.ok(!posts.at(-1).authorized)
  ok('完整地址、手动端点、自定义前缀、免认证、地址切换、认证失败和网络等十类故障')

  scenario='drop'
  await p.selectOption('#llm-effort','default')
  await enabled(p)
  await p.waitForFunction(()=>['unavailable','fallback'].includes(document.querySelector('#intelligence').dataset.state))
  assert.ok(posts.some(r=>r.model==='valley-recover'&&r.task==='strategy'&&r.effort===undefined))
  const failed=await read(p)
  await click(p,'speed','speed')
  await p.waitForFunction(t=>valley.read().w.time>t+12,failed.time)
  await p.waitForFunction(()=>document.querySelector('#intelligence').dataset.state==='fallback')
  await snap(p,'api-fallback')
  const continued=await read(p)
  assert.ok(continued.society.revision>failed.society.revision||continued.mind.revision>failed.mind.revision)
  report.fallback={start:failed.time,after:continued.time}
  await click(p,'speed')
  // 用同一自然冒险的已导出档复验，避免偶然正在交战使新策略被规则拒绝。
  await click(p,'settings')
  await p.setInputFiles('#file',{name:'journey.json',mimeType:'application/json',buffer:Buffer.from(raw)})
  await gone(p)
  const checkpoint=JSON.parse(raw).w.mind.records.length
  scenario='ok'
  await wisdom(p)
  await fill(p,api+'/v1/','valley-next')
  await advanced(p)
  assert.equal(await p.inputValue('#llm-effort'),'default')
  await p.selectOption('#llm-effort','auto')
  await enabled(p)
  await accepted(p,'strategy',checkpoint)
  assert.ok(posts.some(r=>r.model==='valley-next'&&r.task==='strategy'&&!r.authorized))
  await click(p,'oracle')
  await accepted(p,'options',checkpoint)
  await p.waitForFunction(()=>document.querySelector('#say-0')?.dataset.choiceId.startsWith(valley.read().w.mind.serial+'-'))
  await click(p,'say-0')
  await accepted(p,'dialogue',checkpoint)
  const merged=(await read(p)).mind.history[0].reply
  assert.equal(merged.split('我会记着这番话，也会当心脚下。').length,2)
  await p.waitForFunction(expected=>document.querySelector('#reply')?.textContent===expected,merged)
  assert.equal(await p.locator('.speech .luoan:visible').count(),1)
  assert.equal(await p.locator('.speech .guardian:visible').count(),1)
  for(const [task,effort] of Object.entries({strategy:'medium',options:'low',dialogue:'medium'}))
    assert.ok(posts.some(r=>r.model==='valley-next'&&r.task===task&&r.effort===effort))
  await p.waitForSelector('#hint',{state:'hidden'})
  await snap(p,'api-oracle')
  await click(p,'close')
  await wisdom(p)
  await advanced(p)
  await p.locator('#llm-stats').evaluate(el=>el.scrollIntoView({block:'center'}))
  await snap(p,'api-usage')
  await click(p,'llm-offline')
  await gone(p)
  const stopped=posts.length
  await click(p,'oracle')
  await wait(1200)
  assert.equal(posts.length,stopped)
  await click(p,'close')
  await clean(p)
  ok('服务中断后持续自主、恢复与模型切换、动态选项和对话、切回本地')
  report.finalMode=await state(p)
  assert.equal(report.finalMode,'offline')
  await p.close()

  const saved=await page(480)
  await fill(saved,api,'valley-local',true)
  await test(saved,'auth',/密钥/)
  await click(saved,'llm-skip')
  await gone(saved)
  scenario='ok'
  await wisdom(saved)
  await fill(saved,api,'valley-local',true)
  await saved.check('#llm-save-key')
  assert.ok(await saved.isVisible('#llm-risk'))
  await advanced(saved)
  await saved.selectOption('#llm-effort','high')
  await saved.fill('#llm-calls','1')
  const prior=posts.length
  await enabled(saved)
  await saved.waitForFunction(()=>document.querySelector('#intelligence').dataset.state==='budget')
  assert.equal(posts.length,prior)
  const anonymous=await download(saved)
  assert.ok(!anonymous.includes(secret))
  await saved.reload()
  await saved.waitForSelector('body[data-ready]')
  await gone(saved)
  await wisdom(saved)
  assert.ok(await saved.locator('#llm-key').evaluate((e,k)=>e.type==='password'&&e.value===k,secret))
  assert.equal(posts.length,prior)
  await click(saved,'llm-clear')
  await gone(saved)
  await clean(saved)
  await wisdom(saved)
  assert.ok(!(await saved.inputValue('#llm-model'))&&!(await saved.inputValue('#llm-key')))
  assert.equal(await saved.inputValue('#llm-effort'),'auto')
  await saved.close()
  ok('测试失败可跳过、明文保存需主动确认、每日预算阻止调用、重载不自动联网与彻底清除')

  // 只推动真实模拟步。等首个请求完成、间隔满一秒后，绮罗自己走到市场再选进货路线。
  const npc=await page(480,'capture')
  const advance=steps=>npc.evaluate(n=>valley.advance(n),steps)
  await advance(1)
  await wisdom(npc)
  await fill(npc,api,'valley-trader')
  await advanced(npc)
  assert.equal(await npc.inputValue('#llm-effort'),'auto')
  await npc.selectOption('#llm-mode','standard')
  await npc.fill('#llm-interval','1')
  await npc.check('#llm-npc')
  await enabled(npc)
  await npc.waitForFunction(()=>document.querySelector('#intelligence').dataset.state==='connected')
  await wait(1050)
  const arrival=npc.waitForResponse(r=>{
    const req=r.request()
    return req.method()==='POST'&&JSON.parse(req.postDataJSON().messages[1].content).actor==='merchant'
  })
  await advance(600)
  // 到达市场时英雄发现矿脉，先用去本轮额度。冷却后仅在商人仍未收摊时补一次当下决策。
  await wait(1200)
  await advance(1)
  await (await arrival).finished()
  await npc.waitForFunction(()=>document.querySelector('#intelligence').dataset.state==='connected')
  await advance(1)
  const seen=await read(npc)
  const entry=seen.mind.records.find(r=>r.actor==='merchant')
  assert.ok(entry?.task==='strategy'&&entry.goal===seen.society.plan)
  assert.ok(posts.some(r=>r.actor==='merchant'&&r.effort==='medium'))
  assert.ok(posts.some(r=>r.model==='valley-trader'&&r.actor==='hero'&&r.task==='strategy'&&r.effort==='medium'))
  await advance(Math.ceil((seen.society.deadline-seen.time)*30)+1)
  const next=await read(npc)
  assert.equal(next.society.cargo,entry.goal)
  report.merchant={tick:entry.tick,plan:entry.goal}
  await wisdom(npc)
  await advanced(npc)
  assert.match(await npc.textContent('#llm-stats'),/输入 [1-9].*输出 [1-9]/)
  assert.match(await npc.textContent('#llm-stats'),/最近请求.*medium/)
  ok('重要人物单独上下文、市场选定进货路线、真实启程与用量显示')

  // 固定档位覆盖自动分派。只触发神谕选项，以免在同一个时刻重启战略判断。
  for(const effort of ['low','medium']){
    if(effort==='medium')await wait(2100)
    await npc.selectOption('#llm-mode','dialogue')
    await npc.selectOption('#llm-effort',effort)
    await enabled(npc)
    const response=npc.waitForResponse(r=>r.request().method()==='POST')
    await click(npc,'oracle')
    await (await response).finished()
    assert.equal(posts.at(-1)?.task,'options')
    assert.equal(posts.at(-1)?.effort,effort)
    await click(npc,'close')
    await wisdom(npc)
    await advanced(npc)
  }
  ok('思考强度自动分派与四个固定值、旧配置、重载与清除、英雄和重要人物的实际请求参数')

  // 在自动规划和主动交流都开启时断线，选择“暂停联网至重新应用”。按 30 Hz 固定步继续半个模拟小时。
  scenario='drop'
  await wait(2100)
  await npc.selectOption('#llm-effort','auto')
  await npc.selectOption('#llm-mode','standard')
  await npc.selectOption('#llm-fallback','suspend')
  await enabled(npc)
  await click(npc,'oracle')
  await npc.waitForFunction(()=>document.querySelector('#intelligence').dataset.state==='fallback')
  await click(npc,'close')
  const local=posts.length,offlineBefore=await read(npc)
  for(let i=0;i<30;i++)await advance(1800)
  await click(npc,'oracle')
  await advance(1)
  assert.equal(await state(npc),'fallback')
  await click(npc,'close')
  const offlineAfter=await read(npc)
  assert.equal(posts.length,local)
  report.longFallback={
    seconds:Math.round(offlineAfter.time-offlineBefore.time),
    completed:offlineAfter.mind.completed-offlineBefore.mind.completed,
    trips:offlineAfter.trips-offlineBefore.trips,
    rescues:offlineAfter.society.rescues-offlineBefore.society.rescues,
    trades:offlineAfter.society.trades-offlineBefore.society.trades,
    buildings:offlineAfter.society.built
  }
  assert.ok(report.longFallback.completed>8&&report.longFallback.trips>3&&report.longFallback.buildings.beacon)
  ok('断线后停用联网，继续模拟 30 分钟，冒险、商路和家园仍在发展')
  assert.deepEqual(failures,[])
  report.preflights=preflights.length
  await writeFile(dir+'/reports/api-check.json',JSON.stringify(report,null,2))
  console.log('共 '+posts.length+' 次本机请求，记录见 .tmp/v2/reports/api-check.json')
}finally{
  server.close()
  server.closeAllConnections()
  await browser.close()
}
