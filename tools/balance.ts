import {createRun,start,step,choose,rooms} from '../src/game'
import assert from 'node:assert/strict'

const count=Number(process.argv[2]??120)
assert(Number.isInteger(count)&&count>=1&&count<=10000,'请提供 1 到 10000 的样本量')
let wins=0,seconds=0
const losses=rooms.map(()=>0)
for(let seed=1;seed<=count;seed++){
  const run=createRun(seed)
  start(run)
  while(run.phase==='battle'&&run.time<180){
    step(run)
    if(run.choices.length)assert(choose(run,0))
  }
  assert(run.phase==='won'||run.phase==='lost','检查卡位或超时 · 种子 '+seed)
  if(run.phase==='won')wins++
  else losses[run.room]++
  seconds+=run.time
}
console.log(`种子 1–${count} · 自动技能、每次首项 · 通关 ${wins} · 各房战败 ${losses.join('/')} · 平均 ${(seconds/count).toFixed(1)} 模拟秒`)
