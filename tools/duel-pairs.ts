import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Duel, formations, strategies, type Formation, type Strategy } from '../src/game/duel'
import { distance } from '../src/game/combat'
import { unit } from '../src/game/run'
import { save, type RuleId } from '../src/game'
import { watchRoom } from './observe'

function play(seed:number,hero:string,formation:Formation,strategy:Strategy,rule:RuleId,entry:string) {
  const trial=new Duel(seed,hero,formation,strategy,rule),r=trial.run,h=r.actors[0]
  const initial=JSON.parse(entry)
  assert.deepEqual(r,initial)
  let tail=0,heroHits=0,heroMiss=0,boltsHit=0,aim=0,firstMove=0,flank=0,press=0,minGap=10
  const draws:number[]=[]
  const row=watchRoom(r,()=>{
    const before=r.rng,x=h.x,z=h.z
    const alive=r.actors.slice(1).filter(a=>a.hp)
    if(alive.length===1 && distance(h,alive[0])>unit(r,0).reach && !h.action) tail++
    const events=trial.step()
    for(const a of alive) minGap=Math.min(minGap,distance(a,h))
    if(!aim && trial.stage==='aim') aim=trial.frame
    if(x!==h.x || z!==h.z){
      if(!firstMove) firstMove=trial.frame
      if(trial.reason.startsWith('离开')) flank++
      if(trial.intentTarget===trial.archer.id && alive.length>1) press++
    }
    for(const e of events) if(e.type==='hit-result'){
      if(e.move==='quarrel' && e.outcome!=='miss') boltsHit++
      if(!e.source) e.outcome==='miss'?heroMiss++:heroHits++
    }
    // 同一步的连锁也逐抽计数。只核对已发生的步幅，不调用游戏随机函数。
    let cursor=before
    for(let i=0;cursor!==r.rng;i++){
      if(i>16) throw Error('未知随机流步幅')
      draws.push(trial.frame)
      cursor=(cursor+0x6d2b79f5)>>>0
    }
    return events
  })
  return {...row,seed,hero,formation,strategy,rule,aim,firstMove,flank,press,minGap,draws,rng:r.rng,
    tail,shots:trial.shots,boltsHit,heroHits,heroMiss,enemyHits:row.swings-row.missed,healing:row.heals.length}
}

type Sample=ReturnType<typeof play> & {fork:number;extra:number;delta:number}
function summary(rows:Sample[]){
  const mean=(fn:(r:Sample)=>number)=>+(rows.reduce((s,r)=>s+fn(r),0)/rows.length).toFixed(2)
  const median=(fn:(r:Sample)=>number)=>{
    const z=rows.map(fn).sort((a,b)=>a-b), n=z.length
    return +((z[Math.floor((n-1)/2)]+z[Math.floor(n/2)])/2).toFixed(2)
  }
  const count=(fn:(r:Sample)=>unknown)=>rows.filter(fn).length
  return {n:rows.length,sec:median(r=>r.frames/60),mean:mean(r=>r.frames/60),path:mean(r=>r.path),move:count(r=>r.moving),
    multi:count(r=>r.breakOut),side:count(r=>r.flank),still:median(r=>r.still/60),switch:mean(r=>r.switches),
    attack:mean(r=>r.swings),hit:mean(r=>r.enemyHits),miss:mean(r=>r.missed),arrows:mean(r=>r.shots),land:mean(r=>r.boltsHit),
    heroHits:mean(r=>r.heroHits),heroMiss:mean(r=>r.heroMiss),loss:mean(r=>r.loss),shield:mean(r=>r.shield),
    heals:mean(r=>r.healing),gain:mean(r=>r.gain),hp:mean(r=>r.hp),dead:count(r=>!r.hp),tail:mean(r=>r.tail/60),
    tailMax:+(Math.max(...rows.map(r=>r.tail))/60).toFixed(2),forks:count(r=>r.fork),extra:mean(r=>r.extra),
    more:count(r=>r.delta>0),less:count(r=>r.delta<0),gap:+Math.min(...rows.map(r=>r.minGap)).toFixed(2)}
}

const first=Number(process.argv[2]||1),rule=process.argv[3]==='hard'?'hard':'normal'
const dir='.tmp/v11/reports'
mkdirSync(dir,{recursive:true})
const data:Record<string,Sample[]>={},table:Record<string,ReturnType<typeof summary>>={}
for(const hero of ['knight','priest']) for(let seed=first;seed<first+100;seed++){
  const entry=save(new Duel(seed,hero,'original','nearest',rule).run)
  let base:ReturnType<typeof play>|undefined
  for(const formation of formations) for(const strategy of strategies){
    if(formation==='original' && strategy!=='nearest') continue
    const row=play(seed,hero,formation,strategy,rule,entry)
    base??=row
    const i=Array.from({length:Math.max(row.draws.length,base.draws.length)},(_,i)=>i)
      .find(i=>row.draws[i]!==base!.draws[i])
    const fork=i===undefined?0:Math.min(row.draws[i]??Infinity,base.draws[i]??Infinity)
    const key=[hero,formation,strategy].join('/')
    const sample={...row,fork,extra:row.draws.length-base.draws.length,delta:row.healing-base.healing}
    assert.equal(row.start+row.gain-row.loss,row.hp)
    ;(data[key]??=[]).push(sample)
  }
}
for(const [key,rows] of Object.entries(data)) table[key]=summary(rows)
writeFileSync(dir+'/pairs-'+rule+'-'+first+'.json',JSON.stringify({table,data}))
console.table(table,['sec','path','multi','side','hit','miss','land','gain','hp','tail','gap','more','dead'])
