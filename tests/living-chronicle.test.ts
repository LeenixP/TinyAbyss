import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step,type World} from '../src/living/adventure'
import {makeLand,KNOWN_CELLS} from '../src/living/map'
import {injured,remember,settleAdvice} from '../src/living/mind'
import {answer,oracle} from '../src/living/oracle'
import {perceive} from '../src/living/perception'
import {archiveRows,backfill,createChronicle,keepMerchant,markdown,validateChronicle} from '../src/living/chronicle'
import {stepSociety} from '../src/living/society'
import {encode,restore} from '../src/living/save'

const land=makeLand(42),fresh=()=>createWorld(land),known=Array(KNOWN_CELLS).fill(0)
function run(w:World,seconds:number){for(let n=0;n<seconds*30;n++)step(w,land)}
function speak(w:World,key:string){
  const option=oracle(w,land).find(o=>o.id.endsWith('-'+key))
  assert.ok(option)
  return answer(w,land,option.id)
}

test('初遇、救援、回礼和建设在短记忆淘汰后仍可查阅，两个角色的视角不混用',()=>{
  const w=fresh()
  run(w,300)
  assert.ok(w.society.met&&w.society.rescues>0&&w.society.gifts>0)
  const first=w.chronicle.hero.find(e=>e.text.includes('认识了行商'))!.first
  run(w,600)
  assert.equal(w.chronicle.hero.find(e=>e.text.includes('认识了行商'))!.first,first)
  assert.ok(!w.society.memory.some(e=>e.text.includes('结识洛安')))
  assert.ok(archiveRows(w,'merchant').some(e=>e.text.includes('结识洛安')))
  assert.ok(archiveRows(w,'hero').some(e=>e.text.includes('守住了货箱')))
  assert.ok(archiveRows(w,'hero').some(e=>e.text.includes('锻星炉')))
  const saved=restore(encode({w,known})).w
  assert.deepEqual(saved,w)
  const before=markdown(w)
  assert.equal(markdown(saved),before)
  assert.match(before,/绮罗为上次解围送来矿石/)
  assert.match(before,/洛安护我脱险/)
  assert.ok(!before.includes('reasoning_effort'))
  assert.ok(validateChronicle(saved))
})

test('重复神谕记录首末对话，结果影响以后的回应，不保存无限重复日志',()=>{
  const w=fresh()
  w.mind.traits.courage=50;w.mind.traits.independence=50
  w.mind.trust=42
  const reply=speak(w,'bold')
  settleAdvice(w,-4)
  // 恢复到相同的生理与信任状态，只有上次建议的后果不同。
  w.mind.trust=42
  for(let n=0;n<1000;n++){w.time++;speak(w,'trust')}
  assert.ok(!w.mind.history.some(h=>h.reply===reply))
  assert.ok(archiveRows(w,'guardian').some(e=>e.text.includes(reply)))
  assert.equal(w.chronicle.guardian.length,2)
  assert.ok(archiveRows(w,'guardian').some(e=>e.text.includes('1000')))
  assert.ok(JSON.stringify(w.chronicle).length<3000)
  assert.ok(validateChronicle(w))
  w.mind.traits.independence=50
  w.hero.hp=50
  const copy=restore(encode({w,known})).w
  const noPast=structuredClone(copy)
  noPast.chronicle=createChronicle()
  assert.notEqual(speak(copy,'bold'),speak(noPast,'bold'))
})

test('长期经历仅按角色取少量，不追加至记忆预算之外，关闭检索时两人均为空',()=>{
  const w=fresh()
  w.sites[2].seen=true
  Object.assign(w.hero,{x:land.sites[2].x,z:land.sites[2].z})
  injured(w,land,true)
  for(let i=0;i<40;i++){
    w.time+=60
    remember(w,'friend','本次短暂会面 '+i,2)
  }
  assert.ok(!w.mind.memories.some(e=>e.kind==='fall'))
  w.mind.goal='relic'
  const memories=perceive(w,land,'hero',2).memories
  assert.ok(memories.length<=2&&memories.some(s=>s.includes('倒下')))
  assert.ok(!perceive(w,land,'merchant',2).memories.some(e=>e.includes('倒下')))
  for(const actor of ['hero','merchant'] as const)assert.deepEqual(perceive(w,land,actor,0).memories,[])
})

test('路过援助与按计划援助归为同一种经历，不重复列出相同往来',()=>{
  const w=fresh()
  remember(w,'friend','帮绮罗守住了货箱',9)
  w.time++
  remember(w,'achievement','帮绮罗守住了货箱',8)
  const rows=archiveRows(w,'hero')
  assert.equal(rows.length,1)
  assert.match(rows[0].text,/共 2 次/)
  assert.equal(rows[0].time,1)
})

test('绮罗在危险期结束后仍会根据多次丢货的经历调整进货路线',()=>{
  const w=fresh(),s=w.society
  Object.assign(s,{phase:'market',personality:'谨慎',met:true,losses:3,cargo:'wood'})
  Object.assign(s.merchant,{...s.merchant.route.at(-1),route:[]})
  for(let i=0;i<3;i++)keepMerchant(w,'loss','丢下货箱逃回小筑，暂避蓝晶石滩',8)
  w.time=1000
  const copy=restore(encode({w,known})).w
  const noPast=structuredClone(copy)
  noPast.chronicle=createChronicle()
  assert.ok(perceive(copy,land,'merchant',1).memories[0].includes('暂避蓝晶石滩'))
  assert.ok(!perceive(copy,land,'hero',4).memories.some(m=>m.includes('蓝晶石滩')))
  stepSociety(copy,land);stepSociety(noPast,land)
  assert.equal(noPast.society.cargo,'ore')
  assert.notEqual(copy.society.cargo,'ore')
})

test('迁移只提取旧档保留的事实，保留信任和交流，不虚构丢失的经历',()=>{
  const w=fresh()
  run(w,40)
  speak(w,'trust')
  w.chronicle=createChronicle()
  const baseline=structuredClone(w)
  backfill(w)
  const rows=archiveRows(w,'guardian')
  assert.ok(rows.some(e=>e.text.includes('拿主意')))
  assert.ok(w.chronicle.since===w.time)
  assert.deepEqual({...w,chronicle:createChronicle()},baseline)
  const first=structuredClone(w.chronicle)
  backfill(w)
  assert.deepEqual(w.chronicle,first)
  assert.ok(validateChronicle(w))
})

test('拒绝档案时间、次数、类型、重复记录和附带私有字段，导出不执行 Markdown 链接',()=>{
  const w=fresh()
  run(w,41);speak(w,'trust')
  const saved=JSON.parse(encode({w,known}))
  for(const edit of [
    (c:any)=>c.since=w.time+1,(c:any)=>c.hero[0].last=w.time+10,
    (c:any)=>c.hero[0].count=0,(c:any)=>c.merchant[0].kind='unknown',
    (c:any)=>c.hero.push(c.hero[0]),(c:any)=>c.guardian[0].original.reply='<script>',
    (c:any)=>c.guardian[0].count=-1,(c:any)=>c.hero[0].sessionKey='forbidden',
    (c:any)=>c.guardian[0].helped=999,(c:any)=>c.guardian=null
  ]){
    const data=structuredClone(saved)
    edit(data.w.chronicle)
    assert.equal(validateChronicle(data.w),false)
    assert.throws(()=>restore(JSON.stringify(data)))
  }
  w.chronicle.guardian[0].original.reply='![图片](https://invalid.example/x)\n# 假标题'
  const text=markdown(w)
  assert.ok(!text.includes('![图片](')&&!text.includes('\n# 假标题'))
})
