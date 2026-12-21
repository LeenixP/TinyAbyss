import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, step, DT, go, recall, upgrade, equip, setAuto, drink, capacity, type World } from '../src/living/adventure'
import { dist, makeLand, type Land } from '../src/living/map'

function run(w:World,l:Land,seconds:number,done=()=>false) {
  for(let n=0;n<seconds/DT && !done();n++) step(w,l)
}
function peaceful(seed=42) {
  const land=makeLand(seed), w=createWorld(land)
  for(const a of w.actors) Object.assign(a,{action:'down',hp:0,respawnAt:999})
  return {w,land}
}

test('自主出行多轮入库，怪物、资源均可反复更新，定格后继续无分歧',()=>{
  const land=makeLand(42), w=createWorld(land)
  run(w,land,180)
  const copy=JSON.parse(JSON.stringify(w))
  run(w,land,180)
  run(copy,land,180)
  assert.deepEqual(copy,w)
  assert.ok(w.trips>=4)
  assert.ok(w.kills>0 && w.stock.wood>0 && w.stock.ore>0)
  assert.ok(w.bow && w.rank>1)
  assert.ok(w.log.length<=30)
})

test('跨河指令中途改道，自动关闭时到点留驻，返家后可重新授权',()=>{
  const {w,land}=peaceful()
  setAuto(w,false)
  go(w,land,land.sites[2],2)
  run(w,land,3)
  assert.ok(w.manual)
  recall(w,land)
  run(w,land,18)
  assert.ok(dist(w.hero,land.sites[0])<.3)
  go(w,land,land.sites[2],2)
  run(w,land,50)
  assert.ok(dist(w.hero,land.sites[2])<.3)
  assert.ok(w.bow && !w.manual)
  equip(w,'bow')
  assert.equal(w.weapon,'bow')
  setAuto(w,true)
  run(w,land,60)
  assert.ok(w.trips>0)
})

test('先下令再关闭自主仍然完成手动行程，重新托管可以解除指令',()=>{
  const {w,land}=peaceful()
  go(w,land,land.sites[2],2)
  setAuto(w,false)
  run(w,land,40)
  assert.ok(w.bow && !w.manual && !w.auto && dist(w.hero,land.sites[2])<.3)
  recall(w,land)
  setAuto(w,true)
  assert.ok(!w.manual&&w.auto)
})

test('建设不透支，背包与仓库分开，濒危用药与返家',()=>{
  const {w,land}=peaceful()
  const before=capacity(w)
  w.bag.ore=w.bag.wood=10
  assert.equal(upgrade(w),false)
  Object.assign(w.stock,{wood:9,ore:9,gold:9})
  assert.equal(upgrade(w),true)
  assert.ok(capacity(w)>before)
  w.hero.hp=20
  w.bag.herb=1
  assert.ok(drink(w))
  assert.equal(drink(w),false)
  run(w,land,6)
  assert.equal(w.hero.hp,w.hero.maxHp)
  assert.ok(w.stock.wood>=10 && w.stock.ore>=10)
})

test('驻足时其他生物仍会捕猎、逃跑，独立改写生态',()=>{
  const land=makeLand(13),w=createWorld(land)
  setAuto(w,false)
  run(w,land,90)
  assert.equal(w.trips,0)
  assert.ok(w.actors.some(a=>a.hitAt>0))
  assert.ok(w.log.length>0)
})

test('负伤退回优先于采集，自动只服用随身草药，手动可以动用仓库',()=>{
  const {w,land}=peaceful()
  go(w,land,land.sites[2],2)
  run(w,land,4)
  w.hero.hp=22
  w.stock.herb=2
  step(w,land)
  assert.equal(w.site,0)
  assert.equal(w.stock.herb,2)
  assert.ok(drink(w))
  assert.equal(w.hero.hp,54)
  assert.equal(w.stock.herb,1)
  run(w,land,14)
  assert.ok(w.hero.hp>w.hero.maxHp*.95)
})

test('击溃哨营后，守兵即使在场外阵亡，也必须等到营地重建才会再生',()=>{
  const {w,land}=peaceful()
  const camp=land.sites[1],guard=w.actors.find(a=>a.kind==='goblin'&&dist(a.spawn,camp)<3)!
  setAuto(w,false)
  go(w,land,camp,1)
  run(w,land,30,()=>w.sites[1].readyAt>0)
  const rebuilt=w.sites[1].readyAt
  assert.ok(rebuilt>w.time+55)
  guard.respawnAt=w.time+2
  run(w,land,3)
  assert.equal(guard.hp,0)
  run(w,land,rebuilt-w.time+1)
  assert.ok(guard.hp>0)
})

test('致命伤不删除仓库与装备，倒下期间在途箭升级也不跳过救援',()=>{
  const {w,land}=peaceful()
  setAuto(w,false)
  const h=w.hero,b=w.actors.find(a=>a.kind==='archer')!
  w.bow=true
  equip(w,'bow')
  w.bag.wood=3
  w.stock.wood=8
  w.xp=6
  h.hp=1
  Object.assign(b,{action:'idle',hp:1,x:h.x+.7,z:h.z})
  const at=(owner:number,x:number,z:number)=>({owner,x,z,from:{x,z},to:{x,z}})
  w.arrows=[at(0,b.x,b.z),at(b.id,h.x,h.z)]
  step(w,land)
  assert.equal(w.rank,2)
  assert.equal(h.hp,0)
  assert.equal(h.action,'down')
  assert.equal(w.bag.wood,1)
  run(w,land,12)
  assert.equal(w.stock.wood,9)
  assert.equal(h.hp,h.maxHp)
  assert.equal(w.weapon,'bow')
  assert.equal(w.falls,1)
})

test('箭矢飞向既定位置，横移后落空',()=>{
  const {w,land}=peaceful()
  setAuto(w,false)
  const h=w.hero,b=w.actors.find(a=>a.kind==='archer')!
  w.restUntil=0
  Object.assign(h,{x:-9,z:4})
  Object.assign(b,{action:'idle',hp:b.maxHp,x:-13,z:4,spawn:{x:-13,z:4}})
  run(w,land,1,()=>w.arrows.length>0)
  assert.ok(w.arrows.length)
  const aim={...w.arrows[0].to}
  go(w,land,{x:-9,z:6})
  run(w,land,.6)
  assert.ok(dist(h,aim)>.5 && !w.arrows.length)
  assert.equal(h.hp,h.maxHp)
})


test('逃回哨位的残血哥布林留出恢复间隔，避免来回打断同一次采集',()=>{
  const {w,land}=peaceful(3)
  const b=w.actors.find(a=>a.kind==='goblin')!
  setAuto(w,false)
  Object.assign(w.hero,{x:-8,z:3})
  Object.assign(b,{hp:9,action:'idle',x:-4,z:3,spawn:{x:-4,z:3},hitAt:0})
  run(w,land,4)
  assert.equal(b.hp,9)
  assert.equal(b.target,-1)
  run(w,land,4)
  assert.ok(b.hp>9)
})

test('弓装接战会利用安全侧线避开正在瞄准自己的弓手',()=>{
  const {w,land}=peaceful()
  const h=w.hero,b=w.actors.find(a=>a.kind==='archer')!
  w.restUntil=0
  w.bow=true
  equip(w,'bow')
  Object.assign(h,{x:-9,z:4})
  Object.assign(b,{action:'shoot',hp:b.maxHp,x:-13,z:4,spawn:{x:-13,z:4},target:0,aim:{x:-9,z:4}})
  run(w,land,1.2)
  assert.ok(Math.abs(h.z-4)>.5)
  assert.equal(h.hp,h.maxHp)
})
