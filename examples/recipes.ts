/** npm run examples。只在当前进程试装，退出不改变正式数据和存档。 */
import assert from 'node:assert/strict'
import type { Skill, Upgrade, Unit, Room } from '../src/game'
import { rewards, skills, monsters, rooms } from '../src/content/dungeon'
import { layouts, type Layout } from '../src/content/landscapes'
import { themes } from '../src/engine/scene/themes'
import { createActor } from '../src/engine/actors'
import { IMPACT } from '../src/contracts/visual'

// 替换一个固定栏位，复用现有跳跃伤害机制和冰晶特效。
const shard:Skill={...skills[1],id:'winter',name:'冬星',description:'寒冰弹射一次。',fx:'frost',icon:'frost',
  effect:{type:'damage',power:1.6,jumps:1}}
const sword:Upgrade={id:'ember',name:'余温',kind:'装备',icon:'sword',description:'攻击 +2，吸血 8%。',mods:{atk:2,leech:.08}}
const guard:Unit={...monsters[0],id:'cryptguard',name:'执灯者',def:2,fx:'fire'}
const shrine:Room={id:'shrine',name:'霜灯室',spawns:[{monster:guard.id,x:1.8,z:1},{monster:guard.id,x:0,z:-2.4}]}
const layout:Layout={...layouts.crypt,theme:'vault',gate:-.5,garden:[[-3,4],[4,1]],intro:undefined}
assert(themes[layout.theme] && Math.abs(layout.gate)<=1)
// 仅本示例进程在 game 模块第一次加载前安装草案，正式内容直接编辑数据表。
skills[1]=shard
rewards.push(sword)
monsters.push(guard)
rooms.unshift(shrine)
layouts[shrine.id]=layout
const { validate, createRun, start, step, choose }=await import('../src/game')
validate()

// 装配并采样施法动作，法杖尖可作为投射物原点。工坊中选择“星辉祭司”查看同类装束。
const mage=createActor('hero',{armor:'mail',weapon:'staff',shield:false,accessory:'gem'})
mage.pose('cast',IMPACT,.38)
mage.root.updateMatrixWorld()
assert(mage.sockets.mainHand.matrixWorld.elements.every(Number.isFinite))
mage.dispose()

// 复用实装机制模板。寒霜刻印让连锁技能附带减速，后续剑击读取同一状态增伤。
const found=new Set<string>()
for(let seed=1;seed<=48&&found.size<2;seed++){
  const run=createRun(seed)
  assert.equal(run.actors[1].name,guard.name)
  start(run)
  const events=Array.from({length:26},()=>step(run)).flat()
  assert(events.some(e=>e.type==='fx'&&e.fx===shard.fx))
  for(let i=0;i<3000&&run.phase==='battle';i++)step(run)
  const slot=run.choices.findIndex(id=>(id==='ice'||id===sword.id)&&!found.has(id))
  if(slot<0)continue
  const id=run.choices[slot],atk=run.actors[0].atk
  assert(choose(run,slot))
  if(id===sword.id)assert.equal(run.actors[0].atk,atk+2)
  else {
    for(let i=0;i<26;i++)step(run)
    assert(run.actors.some(a=>a.chill>0))
  }
  found.add(id)
}
assert.equal(found.size,2)
console.log('草案实战通过 · 技能 / 装备 / 怪物 / 房间与主题引用 · 施法挂点和寒霜联动验证通过')
