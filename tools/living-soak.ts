/** node --import tsx tools/living-soak.ts
 * 不下达目标指令。模拟时间 20 × 30 分钟，不包含浏览器渲染与真实等待。
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createWorld, DT, equip, step, upgrade } from '../src/living/adventure'
import { makeLand, walkable } from '../src/living/map'
import { encode, restore } from '../src/living/save'

const seeds=[42,1,7,99,138,987,101,2,3,10,21,17,37,55,64,87,128,456,123,999]
const hz=1/DT
const duration=1800

function measure(seed:number){
  const l=makeLand(seed),w=createWorld(l),h=w.hero
  w.stance=(['safe','balanced','bold'] as const)[seed%3]
  let lastDeposit=0,trips=0,bad=0,quiet=0,ret=0,swap=0,dodge=0
  let engage=0,maxEngage=0,idle=0,longestIdle=0,stagnant=0,maxStagnant=0
  // 每秒采样的目标集合，不等同于已探索地标。
  const goals=new Set<number>()
  for(let i=0;i<duration*hz;i++){
    const note=w.log[0],intent=w.intent,{x,z}=h
    step(w,l)
    if(intent!==w.intent){
      swap++
      if(w.intent.includes('侧步')) dodge++
    }
    if(note!==w.log[0] && w.log[0]?.text.includes('撤回')) ret++
    if(i%hz===0){
      // 奇数种子尝试换弓，5 的倍数保持初始家园。
      if(seed%2 && w.bow) equip(w,'bow')
      if(seed%5) upgrade(w)
      if(trips!==w.trips){ lastDeposit=i/hz; trips=w.trips }
      quiet=Math.max(quiet,i/hz-lastDeposit)
      if(w.site>=0) goals.add(w.site)
      // 只对照模拟状态，探索图层由浏览器另外验收。
      if(i%(360*hz)===0){
        const restored=restore(encode({w,known:Array(384).fill(0)}))
        const original=structuredClone(w)
        for(let j=0;j<3*hz;j++){
          step(restored.w,restored.land)
          step(original,l)
        }
        assert.deepEqual(restored.w,original,`种子 ${seed} 第 ${i} 步恢复后出现分歧`)
      }
    }
    if(!walkable(l,h.x,h.z)) bad++
    engage=h.target>=0?engage+1:0
    maxEngage=Math.max(maxEngage,engage)
    idle=h.action==='idle'?idle+1:0
    longestIdle=Math.max(longestIdle,idle)
    stagnant=x===h.x&&z===h.z?stagnant+1:0
    maxStagnant=Math.max(maxStagnant,stagnant)
  }
  return {seed,stance:w.stance,weapon:w.weapon,home:w.level,trips:w.trips,kills:w.kills,
    falls:w.falls,ret,quiet,bad,swap,dodge,seen:goals.size,maxEngage:maxEngage/hz,
    longestIdle:longestIdle/hz,maxStagnant:maxStagnant/hz}
}

const stats=seeds.map(measure)
console.table(stats)
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/soak-node.json',JSON.stringify(stats,null,2))
for(const s of stats){
  assert.equal(s.bad,0,`种子 ${s.seed} 存在不可通行位置`)
  assert.ok(s.trips>=2 && s.kills>0,`种子 ${s.seed} 未形成多轮冒险`)
  assert.ok(s.quiet<=180,`种子 ${s.seed} 超过三分钟未入库，请检查追击、撤退与寻路`)
}
