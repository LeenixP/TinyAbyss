import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld,step,type World } from '../src/living/adventure'
import { makeLand,KNOWN_CELLS} from '../src/living/map'
import { encode,restore } from '../src/living/save'
import { oracle,answer,setFrequency } from '../src/living/oracle'
import { remember, dangerAt, availableGoals, riskThreshold } from '../src/living/mind'
const l=makeLand(42),fresh=()=>createWorld(l),known=Array(KNOWN_CELLS).fill(0)
function run(w:World,n:number){for(let i=0;i<n*30;i++)step(w,l)}
test('人格影响风险，同一人格及输入可重演，出发前不知道遗庭',()=>{
  const w=fresh(),other=fresh()
  assert.ok(!availableGoals(w,l).includes('relic'))
  other.mind.traits.courage=0
  assert.ok(riskThreshold(w)<riskThreshold(other))
  const same=fresh()
  run(w,300);run(same,300)
  assert.deepEqual(same,w)
  assert.ok(w.mind.completed>0&&w.mind.memories.length&&w.level>1)
})
test('神谕选项只有一次效力，处境不同出现调整或拒绝',()=>{
  const w=fresh(), h=w.hero
  const id=oracle(w,l).find(x=>x.id.endsWith('-home'))!.id
  const before=w.mind.trust
  answer(w,l,id)
  assert.equal(w.mind.history.length,1)
  answer(w,l,id)
  assert.equal(w.mind.history.length,1)
  assert.equal(w.mind.trust,before)
  run(w,3)
  assert.equal(w.mind.goal,'home')
  h.hp=10
  const risk=oracle(w,l).find(o=>o.id.endsWith('-bold'))!
  assert.match(answer(w,l,risk.id),/伤|撑|险/)
  assert.notEqual(w.stance,'bold')
})
test('问询不会暂停，过期不再采纳，完全自主不再发问',()=>{
  const w=fresh()
  for(let i=0;i<180*30&&!w.mind.question;i++)step(w,l)
  assert.ok(w.mind.question)
  const old=oracle(w,l)[0].id
  run(w,36)
  const n=w.mind.history.length
  assert.ok(w.mind.history.some(h=>h.choice==='未回应'&&h.reply.includes(' · ')))
  answer(w,l,old)
  assert.equal(w.mind.history.length,n)
  setFrequency(w,'auto')
  run(w,180)
  assert.equal(w.mind.question,null)
  assert.ok(w.trips>1)
})
test('危险记忆改变再次出发的准备，弱经历被淘汰，读档保留',()=>{
  const w=fresh()
  w.stock.herb=2
  remember(w,'danger','在桥头受了伤',9,0)
  for(let i=0;i<80;i++)remember(w,'discovery','沿途足迹 '+i,1,0)
  const copy=restore(encode({w,known})).w
  assert.ok(copy.mind.memories.length<=32&&dangerAt(copy,0)>0)
  run(copy,2)
  assert.ok(copy.bag.herb>0)
  copy.time+=3000
  assert.equal(dangerAt(copy,0),0)
})
test('第一阶段合法档清除直接指令并保留已有成就，拒绝异常心智数据',()=>{
  const old=JSON.parse(encode({w:fresh(),known}))
  old.version=1
  old.known=Array(384).fill(0);old.w.sites=old.w.sites.slice(0,13)
  old.w.actors=old.w.actors.slice(0,13)
  delete old.w.village
  delete old.w.mind;delete old.w.society;delete old.w.chronicle;delete old.w.divine
  Object.assign(old.w,{auto:false,manual:true,focus:1,goal:{x:2,z:2},bow:true,kills:9})
  const {w}=restore(JSON.stringify(old))
  assert.ok(w.bow&&w.kills===9&&w.mind&&w.society&&!w.goal)
  assert.ok(!('manual' in w))
  for(const invalid of [{apiKey:'forbidden'},{trust:-1},{goal:'attack'},{memories:[null]},{plan:['<script>']},{frequency:'unknown'},{records:[{}]}]){
    const data=JSON.parse(encode({w,known}))
    Object.assign(data.w.mind,invalid)
    assert.throws(()=>restore(JSON.stringify(data)))
  }
})
test('冒险神谕导致伤退后，信任与经历按结果变化',()=>{
  const w=fresh()
  step(w,l)
  const initial=w.mind.trust
  answer(w,l,oracle(w,l).find(x=>x.id.endsWith('-bold'))!.id)
  assert.equal(w.mind.trust,initial)
  run(w,3)
  w.hero.hp=6
  run(w,1)
  assert.ok(w.mind.trust<initial)
  assert.ok(w.mind.memories.some(x=>x.kind==='danger'))
  assert.ok(w.mind.memories.some(x=>x.kind==='lesson'))
})
test('遇见行商可以承诺照应，成为后续救援的动机；长时间无回应也能继续',()=>{
  const w=fresh()
  for(let i=0;i<30*25&&!w.society.met;i++)step(w,l)
  assert.ok(w.society.met)
  const option=oracle(w,l).find(x=>x.id.endsWith('-pledge'))!
  assert.ok(option)
  assert.match(answer(w,l,option.id),/哨声/)
  assert.equal(w.mind.advice?.goal,'rescue')
  const trust=w.mind.trust
  run(w,110)
  assert.ok(w.society.rescues>0&&w.mind.trust>trust)
})
test('自主意愿与伤后风险取舍改变同一神谕的反馈，拒绝后不被改道',()=>{
  const w=fresh()
  w.mind.traits.independence=90
  w.mind.trust=12
  w.mind.progress=1
  const id=oracle(w,l).find(x=>x.id.endsWith('-home'))!.id
  assert.match(answer(w,l,id),/做完/)
  assert.equal(w.mind.goal,'survey')
})
