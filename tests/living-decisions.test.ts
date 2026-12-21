import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, step } from '../src/living/adventure'
import { makeLand,KNOWN_CELLS} from '../src/living/map'
import { applyCandidate, makeRequest, replay, Cognition } from '../src/living/cognition'
import { LocalDecisionProvider, MockDecisionProvider } from '../src/living/decision'
import { answer, oracle } from '../src/living/oracle'
import { OpenAICompatibleProvider } from '../src/living/compatible'
import { Provider } from '../src/living/provider'
import { markdown } from '../src/living/chronicle'
import { encode,restore } from '../src/living/save'
import { reflection } from '../src/living/mind'

const land=makeLand(42),fresh=()=>createWorld(land)
function entrusted(){
  const w=fresh()
  for(let i=0;i<900&&!w.mind.question;i++)step(w,land)
  const question=w.mind.question?.text
  assert.ok(question)
  const choice=oracle(w,land).find(item=>item.id.endsWith('-trust'))!
  const local=answer(w,land,choice.id)
  assert.equal(choice.label,'这次由你自己拿主意')
  assert.equal(local,'谢谢你愿意放手。我会自己判断。')
  const req=makeRequest(w,land,'dialogue')
  return {w,req,local,choice,question}
}
test('神谕协议分开陈述洛安提问、守护者原话与洛安的既定答复',async()=>{
  const {req,question,local,choice}=entrusted()
  let system='',payload:any
  const p=new Provider(async({body})=>{
    const {messages}=JSON.parse(body)
    system=messages[0].content
    payload=JSON.parse(messages[1].content)
    return {status:200,text:JSON.stringify({choices:[{message:{content:'{"message":"嗯，你心里有数就好。松林北边风大，路上多留神。"}'}}]})}
  })
  p.configure({baseURL:'http://localhost:8081',model:'fixture',mode:'dialogue'})
  const candidate=await new OpenAICompatibleProvider(p).decide(req)
  assert.equal(payload.heroAsked,question)
  assert.equal(payload.guardianSaid,choice.label)
  assert.equal(payload.heroDecision,local)
  assert.ok(!('exchange' in payload))
  assert.match(system,/第一人称/)
  assert.equal(candidate,null)
})
test('拒绝守护者视角、冒名、重复或冲突的补句，维持本地回答与原有关系',()=>{
  const {w,req,choice,local}=entrusted()
  const original=structuredClone(w)
  for(const message of ['嗯，你心里有数就好。松林北边风大，路上多留神。','愿你一路平安。','洛安，我相信你。',
    '守护者：我会替你决定。',choice.label,'我会自己判断！',local+'我会自己判断。','我不会自己判断。']){
    assert.equal(applyCandidate(w,land,req,{task:'dialogue',message}),false,message)
    assert.deepEqual(w,original)
  }
})
test('只补充当前轮的洛安答复，不占用事件独白。神谕历史、长期档案、读档与回放均一致',()=>{
  const {w,req,local}=entrusted(),before=structuredClone([w.mind.goal,w.mind.plan,w.mind.trust,w.mind.advice,w.hero])
  const message='我想先听听松林里的动静。'
  assert.ok(applyCandidate(w,land,req,{task:'dialogue',message}))
  const merged=w.mind.history[0].reply
  assert.equal(merged,local+message)
  assert.equal(w.mind.voice,'')
  assert.ok(markdown(w).includes(merged))
  assert.deepEqual([w.mind.goal,w.mind.plan,w.mind.trust,w.mind.advice,w.hero],before)
  assert.equal(applyCandidate(w,land,req,{task:'dialogue',message}),false)
  assert.deepEqual(restore(encode({w,known:Array(KNOWN_CELLS).fill(0)})).w,w)
  assert.deepEqual(replay(land,w.mind.records,Math.round(w.time*30)),w)
  const next=oracle(w,land)[0]
  const reply=answer(w,land,next.id)
  assert.equal(applyCandidate(w,land,req,{task:'dialogue',message:'我先去探路。'}),false)
  assert.equal(w.mind.history[0].reply,reply)
  assert.equal(w.mind.history[1].reply,merged)
})
test('未见过的地点、人物、虚构战果、与人格冲突或冒名的补充不进入角色记忆',()=>{
  const w=fresh()
  step(w,land)
  w.mind.traits.courage=20
  answer(w,land,oracle(w,land)[0].id)
  const req=makeRequest(w,land,'dialogue')
  for(const message of ['我想去星陨遗庭。','我会去帮绮罗。','我打败了三头巨龙。','我无所畏惧。','我是守护者。'])
    assert.equal(applyCandidate(w,land,req,{task:'dialogue',message}),false,message)
  assert.ok(applyCandidate(w,land,req,{task:'dialogue',message:'我会小心。'}))
})
test('事件发言与内心独白分开，旧世界快照不会被神迹后复用',()=>{
  const w=fresh()
  step(w,land)
  const original=reflection(w),req=makeRequest(w,land,'reaction')
  const result={task:'reaction' as const,message:'我听见远处的动静了。'}
  assert.ok(applyCandidate(w,land,req,result))
  assert.equal(w.mind.voice,result.message)
  assert.equal(reflection(w),original)
  w.divine.revision++
  assert.ok(!applyCandidate(w,land,req,result))
})
test('节约模式打开神谕仅本地生成，主动回应只请求一次，低风险用低档且救援保留高档',async()=>{
  const w=fresh()
  step(w,land)
  const sent:Array<{effort:string,data:Record<string,unknown>}>=[]
  let now=0
  const p=new Provider(async({body})=>{
    const packet=JSON.parse(body),data=JSON.parse(packet.messages[1].content)
    sent.push({effort:packet.reasoning_effort,data})
    return {status:200,text:JSON.stringify({choices:[{message:{content:'{"message":"路上小心。"}'}}]})}
  },()=>now)
  p.configure({baseURL:'http://localhost:8081',model:'fixture',mode:'economy'})
  const engine=new OpenAICompatibleProvider(p)
  const c=new Cognition(p,engine)
  c.poll(w,land)
  for(let i=0;i<8;i++)c.engage(w,land)
  await new Promise(r=>setImmediate(r))
  assert.equal(sent.length,1)
  assert.equal(sent[0].effort,'low')
  answer(w,land,oracle(w,land)[0].id)
  c.poll(w,land)
  await new Promise(r=>setImmediate(r))
  assert.equal(sent.length,2)
  assert.equal(sent[1].data.task,'dialogue')
  assert.equal(sent[1].effort,'low')
  const reaction=makeRequest(w,land,'reaction')
  now+=600000
  await engine.decide({...reaction,event:'major',perception:{...reaction.perception,interaction:'rescue'}})
  assert.equal(sent[2].effort,'high')
})
test('按任务提取最小信息，未知的档案字段不外发，摘要不重复上传同组记忆',async()=>{
  const w=fresh()
  step(w,land)
  const bodies:string[]=[]
  let now=0
  const p=new Provider(async({body})=>{
    bodies.push(JSON.parse(body).messages[1].content)
    return {status:200,text:JSON.stringify({choices:[{message:{content:'{"message":"收到。"}'}}]})}
  },()=>now)
  p.configure({baseURL:'http://localhost:8081',model:'fixture',mode:'immersive',interval:1})
  const engine=new OpenAICompatibleProvider(p)
  for(const kind of ['summary','dialogue','options','reaction','strategy'] as const){
    const req=makeRequest(w,land,kind)
    Object.assign(req.perception,{archive:'不可见的私人笔记',memories:['回忆原文']})
    if(req.task==='summary')req.episodes=['回忆原文']
    req.event=kind==='options'||kind==='dialogue'?'dialogue':'major'
    now+=2000
    await engine.decide(req)
  }
  assert.equal(bodies.length,5)
  assert.ok(!bodies.some(raw=>raw.includes('不可见的私人笔记')))
  assert.ok(!bodies.slice(0,4).some(raw=>/inventory|stock|known/.test(raw)))
  assert.ok(!bodies[2].includes('回忆原文'))
  assert.equal(bodies[0].split('回忆原文').length,2)
  assert.ok(bodies[4].includes('回忆原文'))
})
test('同一世界按任务与风险自动分档，额度与模拟状态不因选档改变',async()=>{
  const w=fresh()
  step(w,land)
  const initial=structuredClone(w)
  const sent:unknown[]=[]
  let now=0
  const p=new Provider(async({body})=>{
    const data=JSON.parse(body)
    sent.push(Object.hasOwn(data,'reasoning_effort')?data.reasoning_effort:'omitted')
    return {status:200,text:JSON.stringify({choices:[{message:{content:'{"message":"路上小心。"}'}}]})}
  },()=>now)
  p.configure({baseURL:'http://localhost:8081',model:'fixture',mode:'immersive',allowNPC:true,interval:1})
  const engine=new OpenAICompatibleProvider(p)
  const send=async(req:ReturnType<typeof makeRequest>)=>{now+=1100;await engine.decide(req)}
  for(const kind of ['reaction','options','summary','dialogue','strategy'] as const)await send(makeRequest(w,land,kind))
  await send(makeRequest(w,land,'strategy','merchant'))
  const summary=makeRequest(w,land,'summary')
  if(summary.task!=='summary')throw Error()
  await send({...summary,episodes:Array(5).fill('过去的经历')})
  const plan=makeRequest(w,land,'strategy')
  if(plan.task!=='strategy')throw Error()
  await send({...plan,currentGoal:'vigil'})
  const chat=makeRequest(w,land,'dialogue')
  await send({...chat,perception:{...chat.perception,interaction:'rescue'}})
  const reaction=makeRequest(w,land,'reaction')
  await send({...reaction,perception:{...reaction.perception,health:25,maxHealth:100}})
  assert.deepEqual(sent,['omitted','low','low','medium','medium','medium','medium','high','high','high'])
  assert.equal(p.stats.calls,sent.length)
  assert.deepEqual(w,initial)
})
test('相同请求由本地、固定响应服务处理，合法候选有边界，可回放',async()=>{
  const w=fresh()
  step(w,land)
  const request=makeRequest(w,land,'strategy')
  assert.ok(!JSON.stringify(request).includes('星陨遗庭'))
  const local=await new LocalDecisionProvider().decide(request)
  assert.ok(local&&local.task==='strategy')
  const mock=new MockDecisionProvider(()=>local)
  const proposed=await mock.decide(request)
  assert.ok(proposed&&applyCandidate(w,land,request,proposed))
  answer(w,land,oracle(w,land)[0].id)
  for(let i=0;i<300;i++)step(w,land)
  assert.deepEqual(replay(land,w.mind.records,301),w)
})
test('过期、非法、额外字段、未发现遗庭和虚构动作均不生效',()=>{
  const w=fresh()
  step(w,land)
  const req=makeRequest(w,land,'strategy')
  const local=new LocalDecisionProvider().decide(req)!
  const baseline=structuredClone(w)
  for(const change of [{goal:'relic'},{goal:'attack'},{plan:['javascript']},{gold:999},{thought:'<b>'},{goal:3}]){
    assert.ok(!applyCandidate(w,land,req,{...local,...change} as any))
    assert.deepEqual(w,baseline)
  }
  w.hero.hitAt=w.time
  assert.ok(!applyCandidate(w,land,req,local))
})
test('对话、反应、选项及回忆各自校验，不改变物资和行动',()=>{
  const w=fresh()
  for(let i=0;i<500;i++)step(w,land)
  const original=structuredClone([w.bag,w.stock,w.hero,w.goal,w.mind.goal,w.mind.memories])
  for(const task of ['dialogue','reaction','summary','options'] as const){
    const req=makeRequest(w,land,task)
    const result=new LocalDecisionProvider().decide(req)!
    const invalid={...result,goal:'watch'}
    assert.ok(!applyCandidate(w,land,req,invalid))
    assert.ok(applyCandidate(w,land,req,result),task)
  }
  assert.deepEqual([w.bag,w.stock,w.hero,w.goal,w.mind.goal,w.mind.memories],original)
})
test('网络请求异步完成后等待步边界，世界和模型切换丢弃旧候选',async()=>{
  const w=fresh()
  step(w,land)
  const p=new Provider(async({body})=>{
    const {availableGoals,plans}=JSON.parse(JSON.parse(body).messages[1].content)
    const goal=availableGoals[0]
    return {status:200,text:JSON.stringify({choices:[{message:{content:JSON.stringify({goal,plan:plans[goal],thought:'我想试试别的路。'})}}]})}
  })
  p.configure({baseURL:'http://localhost:8081',model:'first',mode:'immersive'})
  const c=new Cognition(p,new OpenAICompatibleProvider(p))
  c.poll(w,land)
  await new Promise(r=>setTimeout(r,10))
  assert.equal(w.mind.records.length,0)
  const other=fresh()
  c.boundary(other,land)
  assert.equal(other.mind.records.length,0)
  c.boundary(w,land)
  assert.equal(w.mind.records.length,1)
  assert.equal(w.mind.thought,'我想试试别的路。')
  const saved=structuredClone(w)
  p.configure({mode:'offline'});c.reset();c.poll(w,land);c.boundary(w,land)
  assert.deepEqual(w,saved)
})
test('英雄优先占用额度后，绮罗仍在市集则按冷却后新情境决策一次，不反复发送',async()=>{
  const w=fresh(),sent:string[]=[]
  let now=0
  const p=new Provider(async({body})=>{
    const req=JSON.parse(JSON.parse(body).messages[1].content)
    sent.push(req.actor)
    const goal=req.availableGoals[0]
    const data=req.actor==='merchant'?{goal}:{goal,plan:req.plans[goal],thought:'留意岔路。'}
    return {status:200,text:JSON.stringify({choices:[{message:{content:JSON.stringify(data)}}]})}
  },()=>now)
  p.configure({baseURL:'http://localhost:8081',model:'fixture',mode:'standard',allowNPC:true,interval:1})
  const c=new Cognition(p,new OpenAICompatibleProvider(p))
  for(let i=0;i<601;i++)step(w,land)
  assert.equal(w.society.phase,'market')
  c.poll(w,land)
  await new Promise(r=>setImmediate(r))
  c.boundary(w,land)
  for(now=1;now<1000;now+=10)c.poll(w,land)
  assert.deepEqual(sent,['hero'])
  for(let i=0;i<50;i++)c.poll(w,land)
  await new Promise(r=>setImmediate(r))
  c.boundary(w,land)
  now+=1100
  c.poll(w,land)
  assert.deepEqual(sent,['hero','merchant'])
  assert.ok(w.society.plan)
})
test('角色与任务可单独分流，商人只看到自己的商路，可从记录重放',async()=>{
  const w=fresh(),calls:string[]=[]
  const local=new LocalDecisionProvider()
  const mock=new MockDecisionProvider(req=>{
    calls.push(req.actor+' '+req.task)
    if(req.actor==='merchant'){
      assert.equal(req.perception.inventory,undefined)
      assert.equal(req.perception.known,undefined)
      assert.equal(req.perception.name,'绮罗')
    }
    return local.decide(req)
  })
  const service={config:{mode:'immersive',allowNPC:true,memoryCount:4},cancel(){}}
  const c=new Cognition(service,(actor,task)=>actor==='merchant'||task==='options'?mock:local)
  for(let tick=0;tick<3600&&!w.society.plan;tick++){
    step(w,land)
    c.poll(w,land)
    await Promise.resolve()
    c.boundary(w,land)
  }
  assert.ok(w.society.plan)
  c.engage(w,land)
  await Promise.resolve();c.boundary(w,land)
  assert.deepEqual(calls,['merchant strategy','hero options'])
  assert.deepEqual(replay(land,w.mind.records,Math.round(w.time*30)),w)
})

test('规划可调整备料顺序，禁止省去步骤、抢先建设或无储备透支',()=>{
  const w=fresh()
  step(w,land)
  const req=makeRequest(w,land,'strategy')
  if(req.task!=='strategy')throw Error()
  const [a,b,last]=req.plans.home
  const d={task:'strategy' as const,goal:'home',plan:[b,a,last],thought:'我想先去矿脉。'}
  assert.equal(applyCandidate(w,land,req,{...d,plan:[last]}),false)
  assert.equal(applyCandidate(w,land,req,{...d,plan:[last,b,a]}),false)
  assert.equal(applyCandidate(w,land,req,d),true)
  assert.equal(w.level,1)
  assert.deepEqual(w.mind.plan,d.plan)
  assert.equal(w.stock.ore,0)
})

test('断开模型后继续十五分钟，未发生的响应不会影响同种子本地结果',async()=>{
  const w=fresh(),offline=fresh()
  let calls=0
  const p=new Provider(async()=>{calls++;throw Error()})
  p.configure({mode:'standard',model:'test',baseURL:'http://localhost:8081'})
  const c=new Cognition(p,new OpenAICompatibleProvider(p))
  for(let n=0;n<900*30;n++){
    c.boundary(w,land);step(w,land);step(offline,land)
    if(n%30===0){c.poll(w,land);await Promise.resolve()}
  }
  assert.equal(calls,1)
  assert.ok(w.trips>10&&w.society.rescues>0&&w.society.built.forge)
  assert.deepEqual(w,offline)
})
test('林鹿出视野不影响旧提案，新的可见威胁使提案作废',()=>{
  const w=fresh()
  step(w,land)
  const req=makeRequest(w,land,'strategy')
  const candidate=new LocalDecisionProvider().decide(req)!
  for(const deer of w.actors.filter(a=>a.kind==='deer'))deer.hp=0
  assert.equal(applyCandidate(w,land,req,candidate),true)
  const next=makeRequest(w,land,'strategy')
  const wolf=w.actors.find(a=>a.kind==='wolf')!
  Object.assign(wolf,{x:w.hero.x+1,z:w.hero.z,target:0})
  assert.equal(applyCandidate(w,land,next,new LocalDecisionProvider().decide(next)!),false)
})
