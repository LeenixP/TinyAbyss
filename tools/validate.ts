import { validate, rooms, monsters, classes, skills, rewards, boons, affixes } from '../src/game'
import { themes } from '../src/engine/scene/themes'
import { trialRooms } from '../src/content/dungeon'
import { layouts, costumes, outfits } from '../src/content/landscapes'
import { createActor } from '../src/engine/actors'
import { motions, models, icons, effects } from '../src/contracts/visual'
import { art } from '../src/ui/art'
import { Mesh } from 'three'
import assert from 'node:assert/strict'

validate()
for (const r of rooms) {
  const layout=layouts[r.id]
  assert(layout && Object.hasOwn(themes,layout.theme),r.id+' 缺少场景或主题')
  assert(Math.abs(layout.gate)<=1,r.id+' 门洞越界')
  const points=[...layout.garden,...layout.barrels,...(layout.cache?[layout.cache]:[])]
  assert(points.every(pair=>pair.every(n=>Number.isFinite(n)&&Math.abs(n)<=5)),r.id+' 景物超出平台')
  assert(!layout.intro||layout.intro.length===r.spawns.length+1&&layout.intro.every(p=>p.every(Number.isFinite)),r.id+' 亮相姿势不匹配')
}
const units=[...monsters,...classes]
for(const id of Object.keys(costumes))assert(units.some(u=>u.id===id),'无效装束 '+id)
for(const [id,o] of Object.entries(outfits)){
  assert(/^[a-z][a-z0-9_-]*$/.test(id)&&o.name.trim()&&o.description.trim(),'外观 '+id)
  if(o.colors)assert(Object.keys(o.colors).every(key=>['cloth','hair','skin','armor','trim','leather','glow','body'].includes(key))&&Object.values(o.colors).every(v=>Number.isFinite(v)&&v>=0&&v<=0xffffff),'外观配色 '+id)
}
for(const id of icons)assert(art(id).includes('<svg'),id+' 缺图标')
for(const {model,id} of units) {
  const rig=createActor(model,costumes[id])
  let meshes=0
  rig.root.traverse(node=>{
    if(node instanceof Mesh){
      meshes++
      for(const a of Object.values(node.geometry.attributes) as {array:Float32Array}[])assert(a.array.every(Number.isFinite),id+' 顶点非法')
    }
  })
  assert(meshes>0 && rig.height>0,id+' 空模型')
  for(const motion of motions)for(const phase of [0,.25,.45,.72,1]){
    rig.pose(motion,phase,phase*1.6)
    rig.root.updateMatrixWorld()
    rig.root.traverse(node=>assert(node.matrixWorld.elements.every(Number.isFinite),id+' '+motion+' 关节非法'))
  }
  rig.dispose()
}
for(const id of Object.keys(layouts)){
  if(rooms.some(r=>r.id===id))continue
  const layout=layouts[id], room=trialRooms.find(r=>r.id===id)!
  assert(Object.hasOwn(themes,layout.theme),id+' 缺少场景或主题')
  assert(Math.abs(layout.gate)<=1,id+' 门洞越界')
  const points=[...layout.garden,...layout.barrels,...(layout.cache?[layout.cache]:[])]
  assert(points.every(pair=>pair.every(n=>Number.isFinite(n)&&Math.abs(n)<=5)),id+' 景物超出平台')
  assert(room && room.spawns.length>0 && (!layout.intro||layout.intro.length===room.spawns.length+1),id+' 试装出生点不匹配')
  assert(room.spawns.every(s=>monsters.some(m=>m.id===s.monster)),id+' 试装怪物不存在')
}
console.log(`内容与模型采样通过 · ${rooms.length} 房间 / ${skills.length} 技能 / ${rewards.length} 强化 / ${boons.length} 余烬增益 / ${affixes.length} 词条 / ${models.length} 模型 / ${motions.length} 动作 / ${effects.length} 特效声明`)
