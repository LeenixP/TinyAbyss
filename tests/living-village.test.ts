import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,step} from '../src/living/adventure'
import {dist,makeLand,walkable,route,KNOWN_CELLS} from '../src/living/map'
import {door} from '../src/living/village-types'
import {encode,restore} from '../src/living/save'

test('无人操作也会选址、分批交料、逐段施工、入住和扩建，禾音有自己的生活',()=>{
  const l=makeLand(42),w=createWorld(l),v=w.village
  const motions=new Set<string>(),stages=new Set<number>()
  for(let i=0;i<30*1800;i++){
    step(w,l)
    motions.add(v.motion)
    const p=v.plots.find(p=>p.kind==='house')
    if(p)stages.add(p.stage)
    assert.ok(walkable(l,v.npc.x,v.npc.z)&&walkable(l,w.hero.x,w.hero.z))
  }
  assert.ok(v.npc.harvests&&v.npc.exchanges&&v.npc.bond)
  for(const motion of ['carry','drop','build','sleep','craft'])assert.ok(motions.has(motion),motion)
  assert.equal(stages.size,5)
  for(const p of v.plots){
    assert.ok(!walkable(l,p.x,p.z)&&route(l,w.hero.spawn,door(p)).length)
    assert.ok(v.plots.every(q=>q===p||dist(q,p)>=3.3))
  }
  assert.equal(v.plots.find(p=>p.kind==='house')?.level,2)
})

test('施工中的在途材料随档恢复，进度、角色和工地材料不可伪造',()=>{
  const l=makeLand(7),w=createWorld(l)
  for(let i=0;i<30*600&&w.village.motion!=='carry';i++)step(w,l)
  assert.equal(w.village.motion,'carry')
  const raw=encode({w,known:Array(KNOWN_CELLS).fill(0)})
  const restored=restore(raw)
  for(let i=0;i<1200;i++){step(w,l);step(restored.w,restored.land)}
  assert.deepEqual(restored.w,w)
  for(const change of [(v:any)=>v.plots[0].x=0,(v:any)=>v.plots[0].wood=999,(v:any)=>v.npc.x=99,(v:any)=>v.carry.ore=-1]){
    const data=JSON.parse(raw);change(data.w.village)
    assert.throws(()=>restore(JSON.stringify(data)))
  }
})
