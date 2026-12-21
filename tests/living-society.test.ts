import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, DT, type World } from '../src/living/adventure'
import { dist, makeLand, walkable } from '../src/living/map'
import {
  applyMerchant, buildFacility, createSociety, facilities, merchantContext, merchantGoal, nextFacility,
  stepSociety, validSociety
} from '../src/living/society'

const land=makeLand(42)
function advance(w:World,seconds:number){
  for(let i=0;i<seconds/DT;i++){
    w.time+=DT
    stepSociety(w,land)
    const p=w.society.merchant
    assert.ok(walkable(land,p.x,p.z))
  }
}
function isolated(){
  const w=createWorld(land)
  w.society=createSociety(land)
  for(const a of w.actors)a.hp=0
  return w
}
function ambush(){
  const w=isolated(),m=w.society.merchant
  Object.assign(w.actors[1],{x:m.x,z:m.z,hp:10})
  advance(w,DT)
  assert.equal(w.society.phase,'ambush')
  return w
}

test('商路遇险有位置、感知与时限，无人应援会弃货撤回并避开旧路',()=>{
  const w=ambush(),s=w.society
  assert.equal(merchantGoal(w,land),null)
  const {x,z}=s.merchant
  w.hero.x=x; w.hero.z=z
  assert.equal(merchantGoal(w,land),'rescue')
  w.hero.hp=0
  const failed=s.cargo
  advance(w,s.deadline-w.time+.6)
  assert.equal(s.losses,1)
  assert.equal(s.phase,'retreat')
  assert.ok(dist(s.merchant,{x,z})>0)
  for(let i=0;i<40&&w.society.phase!=='market';i++)advance(w,1)
  assert.equal(w.society.phase,'market')
  assert.ok(!merchantContext(w,land).availableGoals.includes(failed))
  assert.equal(applyMerchant(w,land,failed),false)
  assert.equal(s.trades+s.rescues,0)
  assert.ok(validSociety(w,land))
})

test('绮罗记住洛安在场解围，读档后将谢礼带到家园，仅回馈一次',()=>{
  const w=ambush(),s=w.society
  const m=s.merchant
  Object.assign(w.hero,{x:m.x,z:m.z})
  advance(w,.4)
  assert.equal(s.rescues,0)
  w.actors[1].hp=0
  advance(w,2)
  assert.equal(s.rescues,1)
  assert.ok(s.bond>0)
  assert.equal(s.gifts,0)
  assert.equal(w.stock.ore,0)
  assert.ok(validSociety(w,land))
  const restored=JSON.parse(JSON.stringify(w)) as World
  advance(w,75)
  advance(restored,75)
  assert.deepEqual(w.society,restored.society)
  assert.equal(s.gifts,1)
  assert.ok(restored.stock.ore>0)
  assert.ok(s.memory.some(m=>m.text.includes('洛安')))
})

test('商人独立活动、可行路线与模型决策，超过市集时间即失效',()=>{
  const w=isolated(),s=w.society
  w.hero.hp=0
  assert.equal(applyMerchant(w,land,'wood'),false)
  for(let i=0;i<40&&s.phase!=='market';i++)advance(w,1)
  const ctx=merchantContext(w,land)
  assert.ok(ctx.availableGoals.length>=2)
  assert.equal(applyMerchant(w,land,'attack'),false)
  const choice=ctx.availableGoals.at(-1)!
  assert.equal(applyMerchant(w,land,choice),true)
  advance(w,s.deadline-w.time+.2)
  assert.equal(s.cargo,choice)
  assert.equal(applyMerchant(w,land,choice),false)
  const before=s.revision
  advance(w,500)
  assert.ok(s.revision>before)
  assert.ok(s.memory.length<=12)
  assert.ok(validSociety(w,land))
})

test('设施需在家园用真材实料建设，商人通过当面收购点灯并提供防护',()=>{
  const w=isolated(),s=w.society
  assert.equal(nextFacility(w),null)
  w.level=3
  assert.equal(buildFacility(w),false)
  w.stock={wood:80,ore:80,herb:80,gold:300}
  w.hero.x=0
  assert.equal(buildFacility(w),false)
  w.hero.x=land.sites[0].x
  for(const item of facilities){
    const before=w.stock.wood
    assert.equal(buildFacility(w),true)
    assert.equal(w.stock.wood,before-item.cost.wood)
    assert.ok(s.built[item.id])
  }
  assert.equal(buildFacility(w),false)
  const gold=w.stock.gold
  advance(w,500)
  assert.ok(s.trades>=6)
  assert.ok(w.stock.gold<gold)
  assert.ok(s.ward>0)
  assert.equal(s.lamps,2)
  assert.ok(validSociety(w,land))
})

test('读档拒绝损坏的商路、越界路线、伪造设施和恶意记忆',()=>{
  const w=ambush()
  for(const change of [
    (s:any)=>s.memory.push({time:-1,text:'<img>'}),(s:any)=>s.cargo='gold',
    (s:any)=>s.bond=101,(s:any)=>s.gifts++,(s:any)=>s.merchant.route=[{x:2,z:91}],
    (s:any)=>s.built.beacon=true,(s:any)=>s.phase='invisible',(s:any)=>s.merchant.id=0
  ]){
    const copy=structuredClone(w)
    change(copy.society)
    assert.equal(validSociety(copy,land),false)
  }
})
