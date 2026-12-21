import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Duel } from '../src/game/duel'
import { compareStrategies, measureDuel, pairDuels } from '../tools/duel-pairs'
import { pairRoutes } from '../tools/duel-routes'
import { observe } from '../tools/observe'

test('首房配对区分追赶、侧移及额外治疗',()=>{
  const knight=pairDuels(42,'knight','normal')
  assert.equal(knight.length,9)
  const original=knight.find(r=>r.formation==='original')!
  const fixed=knight.find(r=>r.formation==='fixed' && r.strategy==='nearest')!
  assert.equal(original.tail,0)
  // 近敌清完才追射手。动作刚收完就能迈出第一步，不能少算这一帧。
  assert.ok(fixed.moving>0)
  assert.equal(fixed.tail,fixed.moving)
  assert.equal(fixed.delta,1)
  assert.equal(fixed.gain-original.gain,37)
  const nearest=knight.find(r=>r.formation==='limited' && r.strategy==='nearest')!
  const press=knight.find(r=>r.formation==='limited' && r.strategy==='class')!
  const comparison=compareStrategies([nearest],[press])
  assert.equal(comparison.less,1)
  assert.equal(comparison.gainDelta,-37)
  assert.equal(comparison.sameHealHpDelta,null)
  assert.throws(()=>compareStrategies([fixed],[press]))
  const priest=pairDuels(42,'priest','normal')
  const side=priest.find(r=>r.formation==='limited' && r.strategy==='class')!
  assert.ok(side.flank>0)
  assert.equal(side.tail,0)
  assert.equal(side.boltsMissed,1)
  for(const r of [...knight,...priest]){
    assert.equal(r.shots,r.boltsHit+r.boltsMissed+r.boltsCancelled)
    assert.ok(r.boltsMissed<=r.missed)
    assert.equal(r.draws.length,r.consumers.length)
    assert.ok(r.tail<=r.moving)
    assert.equal(r.start+r.gain-r.loss,r.hp)
  }
})

test('清场中止的弩箭与真实落空分别统计，重演旧发点时保留差异',()=>{
  const current=new Duel(18,'priest','fixed','nearest')
  const legacy=Duel.resume(JSON.stringify({...JSON.parse(current.checkpoint()),format:'duel-1'}))
  const counts=(d:Duel)=>{
    const row=measureDuel(d)
    return [row.shots,row.boltsHit,row.boltsMissed,row.boltsCancelled]
  }
  assert.deepEqual(counts(legacy),[8,7,0,1])
  assert.deepEqual(counts(current),[8,8,0,0])
  assert.deepEqual(counts(new Duel(12,'priest','fixed','class')),[7,5,1,1])
})

test('配对记录时序相同但随机数用于不同目标的情况',()=>{
  const rows=pairDuels(37,'priest','normal')
  const original=rows.find(r=>r.formation==='original')!
  const trial=rows.find(r=>r.formation==='limited' && r.strategy==='nearest')!
  assert.deepEqual(trial.draws,original.draws)
  assert.equal(trial.rng,original.rng)
  assert.equal(trial.fork,0)
  assert.notDeepEqual(trial.consumers,original.consumers)
  assert.ok(trial.consumerFork>0)
})

test('整局配对只替换首房，保留规则 6 原版路线与首房确定性掉金',()=>{
  for(const rule of ['normal','hard'] as const){
    const {original,trial}=pairRoutes(42,'knight',rule)
    assert.deepEqual(original,observe(42,'knight',6,rule))
    assert.equal(trial.rooms[0].gold,original.rooms[0].gold)
    assert.ok(trial.rooms[0].moving>0)
    assert.ok(trial.rooms.slice(1).every(r=>r.moving===0))
  }
})
