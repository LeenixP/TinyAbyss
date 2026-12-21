import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh} from 'three'
import {Masonry} from '../src/engine/scene/masonry'
import {bindWoods,nightLights,partition,woods} from '../src/living/scenery-land'
import {block,clearLine,editedNear,makeLand,refreshLand,route,setFords,walkable} from '../src/living/map'

test('新增建筑障碍后全图重算与逐处升降共用相同的路网及过河代价',()=>{
  const land=makeLand(42)
  setFords(land,7)
  const before=structuredClone(land)
  refreshLand(land)
  assert.deepEqual(land,before)
  const a={x:-16,z:5.5},b={x:-12,z:5.5},p={x:-14,z:5.5}
  assert.ok(clearLine(land,a,b))
  block(land,p,1.48)
  refreshLand(land)
  assert.ok(!walkable(land,p.x,p.z))
  assert.ok(!clearLine(land,a,b))
  assert.deepEqual(route(land,a,b).at(-1),b)
})

test('建筑清理同步合批顶点与萤火，地形重载保留其余树石的位置和外形',()=>{
  const land=makeLand(42)
  const make=()=>{
    const forest=new Masonry(land.seed+105),spans=woods(land,forest)
    const canopy=forest.mesh(),flies=nightLights(land).mesh
    assert.equal(canopy.geometry.attributes.position.count,forest.vertexCount)
    const root=new Group()
    partition(root,canopy)
    assert.ok(root.children.every(o=>o instanceof Mesh&&o.geometry.attributes.position===canopy.geometry.attributes.position))
    const sync=bindWoods(land,canopy,spans,flies)
    sync()
    return {sync,pos:canopy.geometry.attributes.position,glow:flies.geometry.attributes.phase}
  }
  const live=make()
  assert.ok(live.glow.getX(0)>=0)
  land.trees.shift()
  land.rocks.shift()
  live.sync()
  assert.ok(live.glow.getX(0)<-1)
  const restored=make()
  assert.deepEqual(restored.pos.array,live.pos.array)
  assert.deepEqual(restored.glow.array,live.glow.array)
})

test('局部重建支持非网格中心、边缘和跨越建造半径的障碍物，结果与完整重建相同',()=>{
  const land=makeLand(42)
  assert.equal(editedNear(land,{x:-14,z:4}),false)
  for(const p of [{x:-15.2,z:-4.35},{x:22,z:13.95},{x:-21.97,z:-14},{x:-4,z:8.13}]){
    block(land,p,1.48)
    block(land,{x:p.x+1.1,z:p.z-2.4},.66)
    refreshLand(land,p)
    const copy=structuredClone(land)
    refreshLand(copy)
    assert.deepEqual(land,copy)
  }
})
