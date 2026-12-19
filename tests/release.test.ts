import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRun, start, step, choose, shopBuy, shopLeave, previewOffer, setAffix, restore, save, skillsFor, setGuardPlan, cooldown, type Ruleset } from '../src/game'
import { loadSession, persist } from '../src/session'
import { nextPlanOf, retryRun } from '../src/game'

test('无尽换图后重试回到同种子的首轮，旧无尽保留原计划', () => {
  const first=createRun(185,'priest','default','hard',true)
  const later=structuredClone(first)
  later.cycle=1
  later.plan=nextPlanOf(first.seed,1,first.plan)
  later.auto=false
  assert.notDeepEqual(later.plan,first.plan)
  const retry=retryRun(later)
  first.auto=false
  assert.deepEqual(retry,first)
  const old=createRun(185,'priest','default','hard',true,later.plan,2)
  old.cycle=3
  assert.deepEqual(retryRun(old).plan,old.plan)
})

const key = 'tiny-abyss.v1'
function storage(raw: string) {
  const data = new Map([[key, raw]])
  return {getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }}
}

test('损坏会话默认保留，明确确认后原位恢复，重载仍是新进度', () => {
  for (const raw of ['{', '', JSON.stringify({revision: 31, run: {version: 999}})]) {
    const store = storage(raw)
    const session = loadSession(new URLSearchParams(), store)
    assert.equal(session.storage, 'invalid')
    persist(session, store)
    assert.equal(store.getItem(key), raw)
    session.run = createRun(129)
    session.storage = 'local' // 与确认导入/重新开始的路径相同
    persist(session, store)
    assert.equal(session.conflict, false)
    const loaded = loadSession(new URLSearchParams(), store)
    assert.equal(loaded.run.seed, 129)
    assert.equal(loaded.revision, raw.includes('31') ? 32 : 1)
    persist(session, store)
    assert.equal(session.conflict, false)
  }
})

test('修复确认前原始内容改变，即使修订号相同也拒绝覆盖', () => {
  const store = storage('invalid')
  const s = loadSession(new URLSearchParams(), store)
  const changed = JSON.stringify({run:createRun(12), revision:0})
  store.setItem(key, changed)
  s.storage = 'local'
  persist(s, store)
  assert.ok(s.conflict)
  assert.equal(store.getItem(key), changed)
})

test('商店预览计入卸下守御铭文的生命损失，售后不重复预加生命', () => {
  for (const hp of [4, 58, 141]) {
    const r = createRun(2)
    start(r)
    while (r.phase === 'battle') step(r)
    choose(r, 0)
    setAffix(r, 'ward')
    r.actors[0].hp = hp
    r.gold = 100
    r.shop = [{kind:'affix', id:'edge', cost:36, sold:false, reserved:false}]
    const preview = previewOffer(r, 0)!
    assert.ok(shopBuy(r, 0))
    assert.equal(preview.hp, r.actors[0].hp)
    assert.equal(preview.maxHp, r.actors[0].maxHp)
    shopLeave(r)
    assert.equal(preview.entry.hp, r.actors[0].hp)
  }
  const r = createRun(2)
  r.phase = 'shop'
  r.gold = 100
  r.shop = [{kind:'affix', id:'ward', cost:36, sold:false, reserved:false}]
  assert.ok(shopBuy(r, 0))
  assert.equal(previewOffer(r,0)!.maxHp, r.actors[0].maxHp)
})

test('当前版本的基础护盾说明与双层上限一致，老版本不变', () => {
  for (const version of [1, 2, 3, 4, 5, 6] as const) for (const id of ['priest','knight']) {
    const guard = skillsFor(id,version).find(s=>s.effect.type==='guard')!
    assert.ok(guard.effect.type==='guard')
    assert.ok(guard.description.includes('最多累积 '+2*guard.effect.amount+' 点'))
  }
})

test('同档留招兑现才消耗防护与治疗冷却，v5 续局冻结，v6 两种策略均有独胜', () => {
  function play(seed:number, cls:string, second:boolean, version:Ruleset) {
    const r = createRun(seed, cls, 'default', 'normal', false, undefined, version)
    if (second) setGuardPlan(r, 'second')
    start(r)
    let blocks = 0
    for (let i=0;i<12000;i++) {
      if (r.phase==='choice') { assert.ok(choose(r,0)); continue }
      if (r.phase==='shop') {
        const index = (kind:string)=>r.shop!.findIndex(o=>o.kind===kind)
        shopBuy(r,index('upgrade'))
        if (r.actors[0].hp<=r.actors[0].maxHp*.6) shopBuy(r,index('heal'))
        if (!r.affix) shopBuy(r,index('affix'))
        assert.ok(shopLeave(r))
        continue
      }
      if (r.phase!=='battle') break
      const before = r.cooldowns
      if (step(r).some(e=>e.type==='hit-result' && e.tactic==='reserve')) {
        blocks++
        assert.deepEqual(restore(save(r)), r)
        for (const [i,s] of skillsFor(cls,version).entries()) if(s.effect.type!=='damage'){
          const expected = r.actors[0].action===s.id && r.actors[0].progress===0 ? cooldown(r,i) : Math.max(0,before[i]-1/60)
          assert.equal(r.cooldowns[i],version===5 ? expected : Math.max(expected,Math.min(6,cooldown(r,i))))
        }
      }
    }
    assert.equal(blocks,second?1:0)
    return r
  }
  assert.equal(play(49,'knight',true,5).phase,'won')
  assert.equal(play(49,'knight',true,6).phase,'lost')
  assert.equal(play(49,'knight',false,6).phase,'won')
  for(const cls of ['knight','priest']){
    assert.equal(play(4,cls,false,6).phase,'lost')
    assert.equal(play(4,cls,true,6).phase,'won')
  }
  assert.equal(play(4,'knight',true,6).actors[0].hp,61)
})

test('无尽营地版本不能从首领后选卡或商店绕过休整', () => {
  const r = createRun(1,'knight','default','normal',true)
  r.visitShop = false
  start(r)
  for (let i=0;i<12000 && r.phase!=='camp';i++) {
    if (r.phase==='choice') choose(r,0)
    else step(r)
  }
  assert.equal(r.phase,'camp')
  assert.deepEqual(restore(save(r)), r)
  const fake = {...r,phase:'choice',camp:null,choices:['echo']}
  assert.throws(()=>restore(JSON.stringify(fake)))
  assert.throws(()=>restore(JSON.stringify({...fake,phase:'shop',choices:[],shop:[{kind:'heal',cost:24,sold:false,spring:false}]})))
})
