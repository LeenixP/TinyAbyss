/** node --import tsx tools/living-soak.ts
 * 不下达目标指令。模拟时间 20 × 30 分钟，不包含浏览器渲染与真实等待。
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createWorld, DT, step } from '../src/living/adventure'
import { makeLand, walkable,KNOWN_CELLS} from '../src/living/map'
import { encode, restore } from '../src/living/save'

const seeds=[42,1,7,99,138,987,101,2,3,10,21,17,37,55,64,87,128,456,123,999]
const hz=1/DT
const duration=1800

function measure(seed:number){
  const l=makeLand(seed),w=createWorld(l),h=w.hero
  const traits={...w.mind.traits}
  const quests=new Set<string>(),stores={...w.stock}
  let lastGoal=0,maxGoal=0,finished=0,repeat=0,maxRepeat=0,previous=-1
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
      if(finished!==w.mind.completed){lastGoal=i/hz;finished=w.mind.completed}
      for(const k of Object.keys(stores) as (keyof typeof stores)[])stores[k]=Math.max(stores[k],w.stock[k])
      maxGoal=Math.max(maxGoal,i/hz-lastGoal)
      quests.add(w.mind.goal)
      if(trips!==w.trips){ lastDeposit=i/hz; trips=w.trips }
      quiet=Math.max(quiet,i/hz-lastDeposit)
      if(w.site>=0) goals.add(w.site)
      // 只对照模拟状态，探索图层由浏览器另外验收。
      if(i%(360*hz)===0){
        const restored=restore(encode({w,known:Array(KNOWN_CELLS).fill(0)}))
        const original=structuredClone(w)
        for(let j=0;j<3*hz;j++){
          step(restored.w,restored.land)
          step(original,l)
        }
        assert.deepEqual(restored.w,original,`种子 ${seed} 第 ${i} 步恢复后出现分歧`)
      }
    }
    if(h.action==='gather'&&h.since===w.time){
      repeat=w.site===previous?repeat+1:1
      previous=w.site
      maxRepeat=Math.max(maxRepeat,repeat)
    }
    if(!walkable(l,h.x,h.z)||!walkable(l,w.society.merchant.x,w.society.merchant.z))bad++
    engage=h.target>=0?engage+1:0
    maxEngage=Math.max(maxEngage,engage)
    idle=h.action==='idle'?idle+1:0
    longestIdle=Math.max(longestIdle,idle)
    stagnant=x===h.x&&z===h.z?stagnant+1:0
    maxStagnant=Math.max(maxStagnant,stagnant)
  }
  return {seed,traits,goals:quests.size,maxGoal,finished,maxRepeat,stores,stock:w.stock,
    rescues:w.society.rescues,gifts:w.society.gifts,trades:w.society.trades,losses:w.society.losses,
    beacon:w.society.built.beacon,stars:w.mind.stars,lamps:w.society.lamps,weapon:w.weapon,home:w.level,trips:w.trips,kills:w.kills,
    falls:w.falls,ret,quiet,bad,swap,dodge,seen:goals.size,maxEngage:maxEngage/hz,
    longestIdle:longestIdle/hz,maxStagnant:maxStagnant/hz}
}

const stats=seeds.map(measure)
console.table(stats,['seed','trips','maxGoal','finished','rescues','gifts','trades','beacon','lamps','stars','quiet','bad','maxStagnant','maxRepeat'])
await mkdir('.tmp/v2/reports',{recursive:true})
await writeFile('.tmp/v2/reports/soak-node.json',JSON.stringify(stats,null,2))
for(const s of stats){
  assert.ok(s.stores.wood<=36&&s.stores.ore<=36&&s.stores.herb<=36&&s.stores.gold<=120)
  assert.ok(s.finished>=8&&s.goals>=3&&s.beacon&&s.maxStagnant<45,`种子 ${s.seed} 长期推进异常`)
  assert.equal(s.bad,0,`种子 ${s.seed} 存在不可通行位置`)
  assert.ok(s.trips>=2 && s.kills>0,`种子 ${s.seed} 未形成多轮冒险`)
  assert.ok(s.quiet<=180,`种子 ${s.seed} 超过三分钟未入库，请检查追击、撤退与寻路`)
}
