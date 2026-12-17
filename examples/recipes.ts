/** npm run examples。只在当前进程试装，退出不改变正式数据和存档。 */
import assert from 'node:assert/strict'
import type { Skill, Upgrade, Unit, Room } from '../src/game'
import { rewards, skills, monsters, rooms, classes, frostburst, evolutions } from '../src/content/dungeon'
import { layouts, costumes, type Layout } from '../src/content/landscapes'
import { themes } from '../src/engine/scene/themes'
import { createActor } from '../src/engine/actors'
import { IMPACT } from '../src/contracts/visual'

// 替换一个固定栏位，复用现有跳跃伤害机制和冰晶特效。
const shard:Skill={...skills[1],id:'winter',name:'冬星',description:'寒冰弹射一次。',fx:'frost',icon:'frost',
  effect:{type:'damage',power:1.6,jumps:1}}
// SKILL-01 近身冰爆：只换 0 号槽的模板，不往四槽 HUD 追加第五项。
classes[0].skills![0]=frostburst.id
classes[0].skills![1]=shard.id
const sword:Upgrade={id:'ember',name:'余温',kind:'装备',icon:'sword',description:'攻击 +2，吸血 8%。',mods:{atk:2,leech:.08}}
const guard:Unit={...monsters[0],id:'cryptguard',name:'执灯者',def:2,fx:'fire'}
const shrine:Room={id:'shrine',name:'霜灯室',tier:1,spawns:[{monster:guard.id,x:1.8,z:1},{monster:guard.id,x:0,z:-2.4},{monster:'thorn',x:-1.8,z:1.4}]}
const layout:Layout={...layouts.crypt,theme:'vault',gate:-.5,garden:[[-3,4],[4,1]],intro:undefined}
assert(themes[layout.theme] && Math.abs(layout.gate)<=1)
assert(costumes.thorn?.spikes===true,'棘刺凝胶须复用 spikes 装束')
// 仅本示例进程在 game 模块第一次加载前安装草案，正式内容直接编辑数据表。
skills[1]=shard
evolutions[0].skill=shard.id
rewards.push(sword)
monsters.push(guard)
rooms.push(shrine)
const shrinePlan=[rooms.length-1,1,2,3]
layouts[shrine.id]=layout
const { validate, createRun, start, step, choose, useSkill, skillsFor, shopLeave }=await import('../src/game')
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
  const run=createRun(seed,'knight','default','normal',false,shrinePlan)
  assert.equal(run.actors[1].name,guard.name)
  start(run)
  const events=Array.from({length:26},()=>step(run)).flat()
  assert(events.some(e=>e.type==='fx'&&e.fx===shard.fx))
  for(let i=0;i<3000&&run.phase==='battle';i++)step(run)
  const slot=run.choices.findIndex(id=>(id==='ice'||id===sword.id)&&!found.has(id))
  if(slot<0)continue
  const id=run.choices[slot],atk=run.actors[0].atk
  assert(choose(run,slot))
  if(run.phase==='shop')shopLeave(run)
  if(id===sword.id)assert.equal(run.actors[0].atk,atk+2)
  else {
    // 生命不足时自动策略优先治疗，这里推进到冰冻出现为止。
    for(let i=0;i<900&&run.phase==='battle'&&!run.actors.some(a=>a.chill>0);i++)step(run)
    assert(run.actors.some(a=>a.chill>0))
  }
  found.add(id)
}
assert.equal(found.size,2)

// SKILL-01：霜爆只占 0 号槽，验证范围内外伤害和冷却。
assert.equal(skillsFor('knight').length,4)
{
  const run=createRun(2,'knight','default','normal',false,shrinePlan);run.auto=false;start(run)
  const hero=run.actors[0]
  const spots=[[1.2,0],[3.6,0],[0,3.6],[-3.4,0]]
  for(let i=1;i<run.actors.length;i++){run.actors[i].x=hero.x+spots[i-1][0];run.actors[i].z=hero.z+spots[i-1][1]}
  const before=run.actors.map(a=>a.hp)
  assert.equal(useSkill(run,0),true)
  step(run)
  assert.equal(run.cooldowns[0],frostburst.cooldown)
  assert.equal(useSkill(run,0),false)
  let burst=false
  for(let i=0;i<120&&!burst;i++){const ev=step(run);burst=ev.some(e=>e.type==='fx'&&e.fx==='frost')}
  assert(burst,'霜爆应产生 frost 特效')
  assert(run.actors[1].hp<before[1],'范围内敌人应受伤')
  assert(run.actors.slice(2).every((a,i)=>a.hp===before[i+2]),'范围外敌人不应受伤')
}
console.log('草案实战通过 · 技能 / 装备 / 怪物 / 房间与主题引用 · 施法挂点和寒霜联动验证通过')
console.log('SKILL-01 近身冰爆 · 范围内外伤害与冷却通过')
