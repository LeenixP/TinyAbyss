import { World } from './engine/world'
import { createRun,step,start } from './game'
import css from './ui/world.css'
const sheet=document.createElement('style')
sheet.textContent='*{box-sizing:border-box}main{position:relative;width:480px;height:540px}'+css
document.head.append(sheet)
const world=new World(document.getElementById('game')!)
const run=createRun(2)
const ticks=Number(location.hash.slice(1))
world.draw(run)
if(ticks)start(run)
for(let i=0;i<ticks;i++)world.update(run,1/60,step(run))
world.draw(run)
document.body.dataset.ready='true'
