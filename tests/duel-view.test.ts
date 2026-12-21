import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createActor } from '../src/engine/actors'
import { Duel } from '../src/game/duel'
import { contactEvents } from '../src/engine/feedback'
import { faceExit } from '../src/engine/actors/recovery'

test('蓄力到命中随动时双脚不交叉，支撑脚不随髋扭转漂移',()=>{
  for(const model of ['hero','skeleton','boss'] as const){
    const unit=createActor(model,{scale:model==='boss'?1.18:1.11})
    const legs=unit.root.getObjectByName('hips')!.children.filter(o=>o.name==='leg')
    const foot=(i:number)=>legs[i].localToWorld(model==='boss'
      ? new Vector3(i?.248:-.248,-1.09,.161) : new Vector3(0,-.51,.044))
    const support=model==='hero'?0:1
    unit.pose('attack',.24,0)
    const start=foot(support)
    for(let n=24;n<=58;n++){
      unit.pose('attack',n/100,0)
      assert.ok(foot(0).x<foot(1).x)
      assert.ok(foot(support).distanceTo(start)<.03,model+' 支撑脚偏移')
    }
    unit.dispose()
  }
})

test('移动引发的真实近战落空保留结果和挥击动作，去掉对目标的命中特效',()=>{
  for(const [hero,seed] of [['priest',10],['knight',35]] as const){
    const d=new Duel(seed,hero,'limited','threat')
    let seen=false
    while(d.run.clearedAt===null){
      assert.ok(d.frame<2400)
      const events=d.step()
      const received=contactEvents(events)
      const i=events.findIndex(e=>e.type==='hit-result' && e.move==='basic' && e.outcome==='miss')
      if(i<0) continue
      seen=true
      assert.equal(events[i-1].type,'fx')
      assert.deepEqual(received,events.filter((_,j)=>j!==i-1))
      break
    }
    assert.ok(seen)
  }
})

test('清场原时长内收势，转向出口经过最短弧且逐帧或跳看末帧姿态相同',()=>{
  for(const priest of [false,true]){
    const actor={x:1,z:2,facing:Math.PI-.3},gate=0
    const end=Math.atan2(-1,-6.95)
    const unit=createActor('hero',priest?{weapon:'staff',shield:false}:{})
    const at=(age:number)=>{
      unit.pose('victory',Math.min(1,age),age)
      unit.root.rotation.y=actor.facing
      faceExit(unit,actor,age,gate,priest)
      return [unit.root.rotation.y, ...unit.sockets.mainHand.getWorldPosition(new Vector3()).toArray()]
    }
    const last=at(1.28)
    assert.ok(Math.abs(Math.sin((last[0]-end)/2))<1e-6)
    for(let i=0;i<77;i++)assert.ok(Math.abs(at(i/60)[0]-actor.facing)<.5)
    assert.deepEqual(at(1.28),last)
    unit.dispose()
  }
})
