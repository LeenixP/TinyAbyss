import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRun,start,choose,step,restore,save} from '../src/game'
import {IMPACT} from '../src/contracts/visual'

test('锻王前摇断点继续时冲击只结算一次，命中后读档不重复触发',()=>{
  const run=createRun(2)
  start(run)
  for(let i=0;i<7200;i++){
    step(run)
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
    if(events.some(e=>e.type==='fx'&&e.fx==='shock')){
      assert(boss.progress>=IMPACT)
      assert(!step(restore(save(run))).some(e=>e.type==='fx'&&e.fx==='shock'))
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
  assert.equal(loaded.room,1)
  assert.deepEqual(loaded.upgrades,[run.choices[1]])
})
