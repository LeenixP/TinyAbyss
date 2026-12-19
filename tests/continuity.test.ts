import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRun,start,choose,step,restore,save,shopBuy,shopLeave,rewards,LATEST_RULESET,isCampEndless,beginCamp,campLeave,type Run} from '../src/game'
import {goldOf,random,reward,stableOrder,STREAM} from '../src/game/run'
import {impact} from '../src/game/combat'
import {loadSession,persist} from '../src/session'
import {IMPACT} from '../src/contracts/visual'

type V1Sample={name:string;label:string;run:Run;probe:{steps:number;digest:string}}
const fixture=JSON.parse(readFileSync(new URL('./fixtures/v1.json',import.meta.url),'utf8')) as {samples:V1Sample[]}
const extra=JSON.parse(readFileSync(new URL('./fixtures/v1-extra.json',import.meta.url),'utf8')) as {samples:{shopSold:Run;endlessCycle6:Run;frostCone:Run}}

function digest(r:Run){
  const pick={phase:r.phase,time:r.time,rng:r.rng,room:r.room,roomTime:r.roomTime,bossPhase:r.bossPhase,kills:r.kills,gold:r.gold,upgrades:r.upgrades,choices:r.choices,cooldowns:r.cooldowns,queued:r.queued,actors:r.actors.map(a=>({hp:a.hp,shield:a.shield,x:a.x,z:a.z,chill:a.chill,action:a.action,progress:a.progress,cooldown:a.cooldown,motion:a.motion,target:a.target,turns:a.turns,duration:a.duration,facing:a.facing,aim:a.aim,atk:a.atk,def:a.def,crit:a.crit,maxHp:a.maxHp,id:a.id,model:a.model,name:a.name}))}
  return createHash('sha256').update(JSON.stringify(pick)).digest('hex').slice(0,32)
}

test('v1 兼容样本：前摇、三选一、胜败旧档恢复后下一步一致，未知版本明确拒绝',()=>{
  assert.deepEqual(fixture.samples.map(s=>s.name),['warning','choice','won','lost'])
  for(const sample of fixture.samples){
    const restored=restore(JSON.stringify(sample.run))
    assert.deepEqual(restore(save(restored)),restored,sample.name+' 往返')
    // 数值迁移会按比例换算生命；未迁移的单位保持原血量。
    restored.actors.forEach((a,i)=>{const s=sample.run.actors[i];if(a.maxHp===s.maxHp)assert.equal(a.hp,s.hp,sample.name+' 血量');else assert.ok(Math.abs(a.hp/a.maxHp-s.hp/s.maxHp)<0.01,sample.name+' 血量比例')})
    if(sample.name==='warning'){
      const boss=restored.actors[1]
      assert.equal(boss.action,'slam');assert.ok(boss.progress<IMPACT)
      for(let i=0;i<sample.probe.steps;i++)step(restored)
      assert.equal(digest(restored),sample.probe.digest,'前摇继续 120 帧')
    }else if(sample.name==='choice'){
      assert.equal(restored.phase,'choice');assert.equal(restored.choices.length,3)
      assert.equal(choose(restored,0),true);if((restored.phase as string)==='shop')assert.equal(shopLeave(restored),true);assert.equal(restored.room,1);assert.equal(restored.phase,'battle')
    }else{
      assert.equal(restored.phase,sample.name)
      assert.deepEqual(step(restored),[])
      assert.equal(digest(restored),sample.probe.digest)
    }
  }
  const unknown={...fixture.samples[0].run,version:999}
  assert.throws(()=>restore(JSON.stringify(unknown)),/无效存档/)
  assert.throws(()=>restore(JSON.stringify({...unknown,version:'1'})),/无效存档/)
})


test('锻王前摇断点继续时冲击只结算一次，命中后读档不重复触发',()=>{
  // 种子 3 默认计划首领为熔火锻王（E10 随机流后固定样本）。
  const run=createRun(3)
  start(run)
  for(let i=0;i<7200;i++){
    step(run)
    if(run.phase==='shop'&&run.shop){shopBuy(run,run.shop.findIndex(o=>o.kind==='upgrade'));if(run.actors[0].hp<=run.actors[0].maxHp*0.6)shopBuy(run,run.shop.findIndex(o=>o.kind==='heal'));shopLeave(run)}
    if(run.choices.length)choose(run,0)
    if(run.actors[1].action==='slam')break
  }
  const boss=run.actors[1]
  assert.equal(boss.action,'slam')
  const resumed=restore(save(run))
  let impacts=0
  for(let i=0;i<130;i++){
    const events=step(run)
    assert.deepEqual(step(resumed),events)
    if(events.some(e=>e.type==='hit-result'&&e.move==='slam'&&e.outcome!=='miss')){
      assert(boss.progress>=IMPACT)
      assert(!step(restore(save(run))).some(e=>e.type==='hit-result'&&e.move==='slam'&&e.outcome!=='miss'))
      impacts++
    }
  }
  assert.equal(impacts,1)
  assert.deepEqual(resumed,run)
})

test('三选一在读档后保持原序，重复提交不能多领取或额外换房',()=>{
  const run=createRun(2)
  start(run)
  for(let i=0;i<3000&&run.phase==='battle';i++)step(run)
  assert.equal(run.phase,'choice')
  const loaded=restore(save(run))
  assert.deepEqual(loaded.choices,run.choices)
  assert(choose(loaded,1))
  assert(!choose(loaded,1))
  if(loaded.phase==='shop')assert.equal(shopLeave(loaded),true)
  assert.equal(loaded.room,1)
  assert.deepEqual(loaded.upgrades,[run.choices[1]])
})


test('E01 规则版本：新局标记最新规则，旧档缺省旧规则，未知版本拒绝且不覆盖本机档',()=>{
  assert.equal(LATEST_RULESET,6)
  const fresh=createRun(2)
  assert.equal(fresh.ruleset,LATEST_RULESET)
  assert.equal(restore(save(fresh)).ruleset,LATEST_RULESET)

  // 准备阶段重建保留规则版本：最新规则与旧规则各自一致。
  const newReady=createRun(4,'knight');newReady.auto=false
  assert.deepEqual(restore(save(newReady)),newReady)
  // 缺省 ruleset 只对旧规则存档成立；E14 新规则存档不能靠删版本字段伪装成旧档。
  const realReady=createRun(4,'knight','default','normal',false,undefined,1);realReady.auto=false
  assert.deepEqual(restore(save(realReady)),realReady)
  const oldReady=JSON.parse(save(realReady));delete oldReady.ruleset;delete oldReady.guard
  const oldRestored=restore(JSON.stringify(oldReady))
  assert.equal(oldRestored.ruleset,1);assert.deepEqual(restore(save(oldRestored)),oldRestored)
  const strippedNew=JSON.parse(save(newReady));delete strippedNew.ruleset
  assert.throws(()=>restore(JSON.stringify(strippedNew)),/无效存档/)

  // 未知规则版本拒绝；原始 v1 样本缺省为旧规则。
  for(const bad of [0,5,7,'2',null,1.5]){
    const raw=JSON.parse(save(realReady));raw.ruleset=bad
    assert.throws(()=>restore(JSON.stringify(raw)),/无效存档/,'非法规则版本 '+String(bad))
  }
  for(const sample of Object.values(extra.samples)){
    assert.equal((sample as any).ruleset,undefined)
    const restored=restore(JSON.stringify(sample))
    assert.equal(restored.ruleset,1)
    assert.deepEqual(restore(save(restored)),restored,'旧样本恢复再存不变')
  }
  assert.equal(restore(JSON.stringify(extra.samples.shopSold)).phase,'shop')
  assert.ok(restore(JSON.stringify(extra.samples.shopSold)).shop!.some(o=>o.sold))
  assert.equal(restore(JSON.stringify(extra.samples.endlessCycle6)).cycle,5)
  assert.equal(restore(JSON.stringify(extra.samples.endlessCycle6)).endless,true)
  const cone=restore(JSON.stringify(extra.samples.frostCone))
  assert.equal(cone.actors[1].action,'cone');assert.ok(cone.actors[1].progress<IMPACT)

  // 旧样本能续推到下一房/继续结算。
  const shop=restore(JSON.stringify(extra.samples.shopSold))
  assert.equal(shopLeave(shop),true);assert.equal(shop.room,1);assert.equal(shop.phase,'battle')
  const coneCopy=restore(save(cone))
  for(let i=0;i<20;i++)assert.deepEqual(step(coneCopy),step(cone))
  assert.deepEqual(coneCopy,cone)
  const endless=restore(JSON.stringify(extra.samples.endlessCycle6))
  step(endless);assert.equal(endless.phase,'battle');assert.deepEqual(restore(save(endless)),endless)

  // 新旧规则都能从选卡页进入下一房。
  const legacyChoice=restore(JSON.stringify(fixture.samples.find(s=>s.name==='choice')!.run))
  assert.equal(legacyChoice.ruleset,1)
  assert.equal(choose(legacyChoice,0),true)
  if(legacyChoice.phase==='shop')assert.equal(shopLeave(legacyChoice),true)
  assert.equal(legacyChoice.room,1);assert.equal(legacyChoice.phase,'battle')
  // 用正常流程产生的新规则选卡状态。
  const normal=createRun(2);start(normal)
  while(normal.phase==='battle')step(normal)
  assert.equal(normal.phase,'choice');assert.equal(normal.ruleset,LATEST_RULESET)
  assert.equal(choose(normal,0),true)
  if((normal.phase as string)==='shop')assert.equal(shopLeave(normal),true)
  assert.equal(normal.room,1);assert.equal(normal.phase,'battle')

  // 非法版本读档：会话标记 invalid，persist 不覆盖本机原始数据。
  const badRun={...JSON.parse(save(realReady)),ruleset:99}
  const raw=JSON.stringify({run:badRun,low:false,speed:1,sound:false,revision:7})
  const writes:string[]=[]
  const fake={getItem:(k:string)=>k==='tiny-abyss.v1'?raw:null,setItem:(k:string,v:string)=>{writes.push(k)}} as any
  const g=globalThis as any
  const previous=g.localStorage
  try{
    g.localStorage=fake
    const session=loadSession(new URLSearchParams())
    assert.equal(session.storage,'invalid')
    persist(session)
    assert.deepEqual(writes,[])
  }finally{
    if(previous===undefined)delete g.localStorage;else g.localStorage=previous
  }
})

test('E10 随机流隔离：掉金按房与敌人 ID 独立，候选与货架不随打法重抽，存取保持原样', () => {
  /** 直接以英雄普攻击杀指定敌人，返回本次掉金；不经过渲染或帧时钟。 */
  const kill = (run: Run, id: number) => {
    const hero = run.actors[0], enemy = run.actors[id]
    enemy.x = hero.x + 1; enemy.z = hero.z; enemy.hp = 1; enemy.shield = 0
    hero.action = 'basic'; hero.target = id; hero.motion = 'attack'; hero.duration = 1; hero.progress = 0.5
    const before = run.gold
    impact(run, [], hero)
    hero.action = ''
    assert.equal(enemy.hp, 0)
    return run.gold - before
  }

  // 新规则：同房同敌掉金恒定；多打一击（额外消耗 rng）与改变击杀顺序不改各自掉金。
  const a = createRun(21, 'knight'); start(a)
  const b = createRun(21, 'knight'); start(b)
  b.rng = (b.rng + 0x1234567) >>> 0
  for (let i = 0; i < 17; i++) random(b)
  const expect1 = goldOf(a, 1), expect2 = goldOf(a, 2)
  assert.ok(expect1 >= 6 && expect1 <= 11 && expect2 >= 6 && expect2 <= 11)
  assert.equal(kill(a, 1), expect1)
  assert.equal(kill(a, 2), expect2)
  assert.equal(kill(b, 2), expect2)
  assert.equal(kill(b, 1), expect1)
  assert.equal(a.gold, b.gold)
  assert.equal(a.kills, 2); assert.equal(b.kills, 2)

  // 旧规则保留原序列：命中暴击先消耗一次 rng，掉金再消耗一次并沿用 6 + floor(r*6)。
  const legacy = createRun(21, 'knight', 'default', 'normal', false, undefined, 1); start(legacy)
  const probe = structuredClone(legacy)
  random(probe) // 本次普攻的暴击判定
  const legacyGold = 6 + Math.floor(random(probe) * 6)
  assert.equal(kill(legacy, 1), legacyGold)
  assert.equal(legacy.rng, probe.rng)

  // 新规则候选：不消耗 rng；同房同持有集下，改变 rng 仍得到同一组候选。
  const state = createRun(7, 'knight'); start(state)
  const choicesWith = (rng: number, owned: string[] = []) => {
    const r = structuredClone(state)
    r.rng = rng; r.upgrades = [...owned]; r.choices = []; r.phase = 'battle'; r.clearedAt = null
    const before = r.rng
    reward(r)
    assert.equal(r.rng, before, '新规则抽卡不消耗 rng')
    assert.equal(r.phase, 'choice')
    return [...r.choices]
  }
  const baseChoices = choicesWith(1)
  assert.equal(new Set(baseChoices).size, 3)
  assert.deepEqual(choicesWith(0xdeadbeef), baseChoices)
  assert.deepEqual(choicesWith(42), baseChoices)
  // 同持有集候选一致（E11 起防护/续航项会占一个最左位置，排序稳定性改由 stableOrder 直接断言）。
  for (const owned of baseChoices) {
    const next = choicesWith(77, [owned])
    assert.ok(!next.includes(owned))
    assert.equal(next.length, 3)
    assert.deepEqual(next, choicesWith(88, [owned]), '同持有集不同 rng 候选一致')
  }
  const orderIds = rewards.map(r => r.id)
  const orderA = stableOrder(state, STREAM.choice, orderIds)
  const orderState = structuredClone(state); orderState.rng = 987654321
  const orderB = stableOrder(orderState, STREAM.choice, orderIds)
  assert.deepEqual(orderB, orderA, '候选稳定顺序与 rng 无关')
  assert.deepEqual([...orderA].sort(), [...orderIds].sort(), '稳定顺序覆盖全部候选 ID')
  assert.deepEqual(stableOrder(orderState, STREAM.shopUpgrade, orderIds).filter(id => id !== 'blade'),
    stableOrder(state, STREAM.shopUpgrade, orderIds).filter(id => id !== 'blade'), '商店强化排序先定序后过滤')
  // 旧规则抽卡仍消耗 rng，保持旧局序列。
  const oldState = createRun(7, 'knight', 'default', 'normal', false, undefined, 1); start(oldState)
  oldState.choices = []; oldState.phase = 'battle'
  const oldBefore = oldState.rng
  reward(oldState)
  assert.notEqual(oldState.rng, oldBefore)

  // 商店货架：同种子同持有集下不随 rng 变化；展示后存取不重抽。
  const reachChoice = (seed: number) => {
    const r = createRun(seed, 'knight'); start(r)
    let guard = 0
    while (r.phase === 'battle' && guard++ < 200000) step(r)
    assert.equal(r.phase, 'choice')
    return r
  }
  const choice = reachChoice(3)
  const s1 = structuredClone(choice), s2 = structuredClone(choice)
  s1.gold = 100; s2.gold = 100; s1.rng = 11; s2.rng = 999
  assert.equal(choose(s1, 0), true); assert.equal(choose(s2, 0), true)
  assert.equal(s1.phase, 'shop')
  assert.deepEqual(s1.shop, s2.shop)
  // E11 新规则首店只卖恢复与词条；货架仍由种子/房号/轮次与独立标识稳定确定。
  assert.deepEqual(s1.shop!.map(o => o.kind), ['heal', 'affix'])
  const savedShop = save(s1), loadedShop = restore(savedShop)
  assert.deepEqual(loadedShop.shop, s1.shop)
  assert.deepEqual(loadedShop.choices, [])
  assert.deepEqual(restore(save(loadedShop)).shop, s1.shop, '反复存取货架保持原样')
  const affixIndex = s1.shop!.findIndex(o => o.kind === 'affix')
  assert.equal(shopBuy(s1, affixIndex), true)
  assert.equal(shopBuy(s2, affixIndex), true)
  assert.equal(shopLeave(s1), true); assert.equal(shopLeave(s2), true)
  assert.equal(s1.room, 1); assert.equal(s2.room, 1)
  // 进入下一房后以同一持有集重新生成候选（模拟改变打法后清场），仍与 rng 无关。
  const nextA = structuredClone(s1), nextB = structuredClone(s2)
  nextA.rng = 5; nextB.rng = 0xabcdef01
  nextA.choices = []; nextB.choices = []; nextA.phase = 'battle'; nextB.phase = 'battle'; nextA.clearedAt = null; nextB.clearedAt = null
  reward(nextA); reward(nextB)
  assert.deepEqual(nextA.choices, nextB.choices)
  assert.deepEqual(nextA.upgrades, nextB.upgrades)
})

test('E15 旧无尽满配样本原样恢复：不转新营地、不丢26件物品、不触发旧路径外的休整',()=>{
  const old=restore(JSON.stringify(extra.samples.endlessCycle6))
  assert.equal(old.endlessCamp,false)
  assert.equal(old.camp,null)
  assert.equal(isCampEndless(old),false)
  assert.equal(old.upgrades.length,26)
  assert.deepEqual(restore(save(old)),old)
  assert.equal(beginCamp(old),false)
  assert.equal(campLeave(old),false)

  // 旧档缺省字段保持兼容；新档的规则版本才进入轮末休整。
  const raw=JSON.parse(save(old))
  assert.equal(raw.endlessCamp,false)
  assert.equal(raw.camp,null)
  const fresh=createRun(1,'knight','default','normal',true)
  assert.equal(fresh.endlessCamp,true)
  assert.equal(fresh.camp,null)
  assert.equal(fresh.ruleset,LATEST_RULESET)
})
