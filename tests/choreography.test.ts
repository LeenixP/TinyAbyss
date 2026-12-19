import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { responseCues } from '../src/engine/feedback'
import { createActor } from '../src/engine/actors'
import type { GameEvent, HitResultEvent } from '../src/game/types'

const shot = {type:'fx',fx:'shot',from:{x:0,z:0},to:{x:2,z:1},radius:1,duration:.42} as const
const amber:HitResultEvent = {type:'hit-result',move:'retaliate',outcome:'hit',source:0,target:1,damage:41,absorbed:0,hpLoss:41,crit:false}

test('P02 仅错开同次琥珀与接招回敬，不误认祭司普攻，不向结算或下一房泄漏',async()=>{
  const events:GameEvent[] = [shot,{...amber,move:'basic'},shot,amber,{...shot,fx:'rebound'},{...amber,move:'counter'}]
  const copy = structuredClone(events)
  const cues = responseCues(events)
  assert.equal(cues.has(0),false)
  assert.equal(cues.get(2)?.tint,'slash')
  assert.equal(cues.get(4)?.delay,6/60)
  assert.deepEqual(events,copy)
  assert.equal(responseCues([shot,{...amber,outcome:'lethal'}]).size,1)
  assert.equal(responseCues(events.slice(4)).size,0)
  // 光晕纹理只需一次空画布，渲染外观另由离线 Chrome 验证。
  const context = {createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  const { Effects } = await import('../src/engine/effects').finally(()=>Reflect.deleteProperty(globalThis,'document'))
  const scene = new Scene(), fx = new Effects(scene)
  fx.emit(shot,false,6/60)
  fx.advance(5/60)
  assert.equal(scene.children[0].visible,false)
  fx.advance(1/60)
  assert.equal(scene.children[0].visible,true)
  fx.clear()
  assert.equal(scene.children.length,0)
})

test('P02 收势归位，胜利末拍主手回落，读档重采同一拍一致',()=>{
  const actor = createActor('hero')
  const sample = (p:number)=>{
    actor.pose('victory',p,1)
    return actor.sockets.mainHand.parent!.rotation.x
  }
  const end = sample(1)
  assert.ok(sample(.45)<end-.45)
  assert.equal(sample(1),end)
  actor.dispose()
})
