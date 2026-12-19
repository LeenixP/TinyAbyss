import test from 'node:test'
import assert from 'node:assert/strict'
import type { Group, Mesh } from 'three'
import { createActor } from '../src/engine/actors'

const groups = (root: Group) => {
  const out: Group[] = []
  root.traverse(o => { if (o.name.startsWith('evolution-')) out.push(o as Group) })
  return out
}
const meshes = (root: Group) => {
  const out: Mesh[] = []
  root.traverse(o => { if ((o as Mesh).isMesh) out.push(o as Mesh) })
  return out
}

test('E13 进化挂件：按差异增删、重复同步不叠加、失去配方释放几何与材质', () => {
  const unit = createActor('hero', {})
  assert.deepEqual(unit.parts(), [])
  assert.equal(groups(unit.root).length, 0)

  // 初始无挂件；获得天罚后只在主手挂点加一组分叉剑脊。
  const first = unit.syncEvolution(['judgment'])
  assert.deepEqual(first.added, ['judgment'])
  assert.deepEqual(first.removed, [])
  assert.deepEqual(unit.parts(), ['judgment'])
  const judgment = groups(unit.root)
  assert.equal(judgment.length, 1)
  assert.equal(judgment[0].name, 'evolution-judgment')
  assert.equal(judgment[0].parent, unit.sockets.mainHand)
  assert.ok(meshes(judgment[0]).length >= 2, '分叉剑脊应包含受光与发光几何')

  // 重复同步同一进化不重复建组；未知挂件忽略。
  const again = unit.syncEvolution(['judgment', 'judgment', 'unknown'])
  assert.deepEqual(again.added, [])
  assert.deepEqual(again.removed, [])
  assert.deepEqual(unit.parts(), ['judgment'])
  assert.equal(groups(unit.root).length, 1)

  // 换成祭司冰环：旧挂件移除并释放，新挂件挂在主手且只有一组。
  const oldDisposed = new Set<Mesh>()
  for (const mesh of meshes(judgment[0])) {
    mesh.geometry.addEventListener('dispose', () => oldDisposed.add(mesh))
  }
  const oldMeshCount = meshes(judgment[0]).length
  const swap = unit.syncEvolution(['frostnova'])
  assert.deepEqual(swap.added, ['frostnova'])
  assert.deepEqual(swap.removed, ['judgment'])
  assert.deepEqual(unit.parts(), ['frostnova'])
  assert.equal(oldDisposed.size, oldMeshCount, '失去配方应释放旧挂件的几何')
  assert.equal(unit.sockets.mainHand.children.includes(judgment[0]), false)
  const frost = groups(unit.root)
  assert.equal(frost.length, 1)
  assert.equal(frost[0].name, 'evolution-frostnova')
  assert.equal(frost[0].parent, unit.sockets.mainHand)

  // 冰环在待机时缓慢旋转并上下悬浮（姿态采样驱动，不改模拟）。
  unit.pose('idle', 0, 1)
  const y1 = frost[0].position.y, r1 = frost[0].rotation.y
  unit.pose('idle', 0, 2.4)
  assert.notEqual(frost[0].rotation.y, r1)
  assert.notEqual(frost[0].position.y, y1)

  // 来回切换 12 次只保留当前一件，不残留隐藏组。
  for (let i = 0; i < 12; i++) {
    unit.syncEvolution([i % 2 ? 'judgment' : 'frostnova'])
    assert.equal(groups(unit.root).length, 1)
    assert.equal(unit.parts().length, 1)
  }
  // 失去配方：全部清空。
  const lost = unit.syncEvolution([])
  assert.deepEqual(lost.removed, [unit.parts()[0] ?? 'judgment'])
  assert.deepEqual(unit.parts(), [])
  assert.equal(groups(unit.root).length, 0)

  // dispose 也会释放仍激活的挂件。
  unit.syncEvolution(['judgment'])
  const live = groups(unit.root)[0]
  const disposed = new Set<Mesh>()
  for (const mesh of meshes(live)) mesh.geometry.addEventListener('dispose', () => disposed.add(mesh))
  unit.dispose()
  assert.equal(disposed.size, meshes(live).length)
})
