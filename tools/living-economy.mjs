// node --import tsx tools/living-economy.mjs
// 按真实世界事件和玩家输入采样请求。在边界之前丢弃模拟提案，避免不同回复改变对照路线。
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createWorld,step} from '../src/living/adventure.ts'
import {makeLand} from '../src/living/map.ts'
import {answer,oracle} from '../src/living/oracle.ts'
import {Provider} from '../src/living/provider.ts'
import {Cognition} from '../src/living/cognition.ts'
import {OpenAICompatibleProvider} from '../src/living/compatible.ts'

const land=makeLand(42)
async function measure(active){
  const w=createWorld(land)
  let now=0,inputBytes=0,bodyBytes=0,outputCaps=0,opens=0,replies=0
  const calls={}
  const provider=new Provider(async({body})=>{
    const data=JSON.parse(body),context=JSON.parse(data.messages[1].content)
    const {task,availableGoals,plans,availableOptions}=context
    calls[task]=(calls[task]??0)+1
    inputBytes+=data.messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0)
    bodyBytes+=Buffer.byteLength(body)
    outputCaps+=data.max_tokens??data.max_completion_tokens??0
    const goal=availableGoals?.[0]
    const reply=task==='strategy'?{goal,plan:plans[goal],thought:'想去看看河边。'}:
      task==='options'?{options:availableOptions.slice(0,3)}:{message:'我会小心。'}
    return {status:200,text:JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]})}
  },()=>now,null)
  provider.configure({mode:'economy',model:'fixture',baseURL:'http://127.0.0.1:1'})
  const model=new OpenAICompatibleProvider(provider)
  const c=new Cognition(provider,{id:'measure',async decide(r){await model.decide(r);return null}})
  for(let second=0;second<3600;second++){
    now=second*1000
    for(let frame=0;frame<30;frame++)step(w,land)
    c.poll(w,land)
    if(active){
      const phase=second%300
      if(phase>=30&&phase<34){opens++;c.engage(w,land)}
      if(phase===34){
        const choices=oracle(w,land)
        const choice=choices.find(o=>o.id.endsWith('-wish')||o.id.endsWith('-news'))??choices[0]
        answer(w,land,choice.id)
        c.poll(w,land);replies++
      }
    }
    await new Promise(resolve=>setImmediate(resolve))
  }
  assert.equal(provider.stats.failed,0)
  return {opens,replies,requests:provider.stats.calls,calls,inputBytes,bodyBytes,outputCaps,
    trips:w.trips,completed:w.mind.completed,rescues:w.society.rescues}
}
const report={seed:42,seconds:3600,mode:'economy',passive:await measure(false),interactive:await measure(true)}
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/economy-cost.json',JSON.stringify(report,null,2))
console.log('本地固定回复，UTF-8 字节不代表 Token 计费量',report)
