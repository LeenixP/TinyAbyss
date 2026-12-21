import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { Duel, formations, strategies, type Formation, type Strategy } from '../src/game/duel'
import { distance } from '../src/game/combat'
import type { RuleId } from '../src/game'
import { watchRoom } from './observe'

export function measureDuel(trial:Duel) {
  assert.equal(trial.frame,0,'必须从首房入场步测量')
  const {formation,strategy,run:r}=trial
  const {seed,classId:hero,rule}=r,h=r.actors[0]
  let tail=0,heroHits=0,heroMiss=0,boltsHit=0,boltsMissed=0,aim=0,firstMove=0,flank=0,press=0,minGap=10
  const draws:number[]=[],consumers:string[]=[]
  const row=watchRoom(r,()=>{
    const start={x:h.x,z:h.z}
    let cursor=r.rng
    const alive=r.actors.slice(1).filter(a=>a.hp)
    const last=alive.length===1 ? {x:alive[0].x,z:alive[0].z} : null
    const events=trial.step()
    for(const a of alive) minGap=Math.min(minGap,distance(a,h))
    if(!aim && trial.stage==='aim') aim=trial.frame
    if(distance(h,start)>1e-7){
      if(!firstMove) firstMove=trial.frame
      // 只算英雄主动缩短与最后一名敌人距离的移动步。敌人走近、原地施法与侧闪均不算。
      if(trial.sidestepping) flank++
      else if(last && distance(h,last)<distance(start,last)) tail++
      else if(trial.intentTarget===trial.archer.id && alive.length>1) press++
    }
    for(const e of events) if(e.type==='hit-result'){
      if(e.move==='quarrel') e.outcome==='miss'?boltsMissed++:boltsHit++
      if(!e.source) e.outcome==='miss'?heroMiss++:heroHits++
      // 裸装首房只有可能暴击的实际命中用到 run.rng。连锁逐目标记账并独立对账。
      if(e.outcome!=='miss' && r.actors[e.source].crit>0){
        draws.push(trial.frame)
        consumers.push([e.source,e.move,e.target].join('/'))
        cursor=(cursor+0x6d2b79f5)>>>0
      }
    }
    assert.equal(cursor,r.rng,'存在未归因的随机消耗')
    return events
  })
  assert.equal(row.start+row.gain-row.loss,row.hp)
  const boltsCancelled=trial.shots-boltsHit-boltsMissed
  assert.ok(boltsCancelled===0 || boltsCancelled===1)
  return {...row,seed,hero,formation,strategy,rule,aim,firstMove,flank,press,minGap,draws,consumers,rng:r.rng,
    tail,shots:trial.shots,boltsHit,boltsMissed,boltsCancelled,heroHits,heroMiss,enemyHits:row.swings-row.missed,healing:row.heals.length}
}

type Row=ReturnType<typeof measureDuel>

/** 同一次抽取可能仍在同一帧，但改用于另一名敌人。分别报告时序与用途首次分叉步，0 代表相同。 */
function firstFork(base:Row,row:Row,key:'draws'|'consumers'){
  for(let i=0;i<Math.max(row.draws.length,base.draws.length);i++)
    if(row[key][i]!==base[key][i]) return Math.min(row.draws[i]??Infinity,base.draws[i]??Infinity)
  return 0
}

export function pairDuels(seed:number,hero:string,rule:RuleId){
  const entry=new Duel(seed,hero,'original','nearest',rule).run
  const play=(formation:Formation,strategy:Strategy)=>{
    const d=new Duel(seed,hero,formation,strategy,rule)
    assert.deepEqual(d.run,entry)
    return measureDuel(d)
  }
  const base=play('original','nearest')
  const rows=[base]
  for(const formation of formations) if(formation!=='original')
    for(const strategy of strategies) rows.push(play(formation,strategy))
  return rows.map(row=>({
    ...row,fork:firstFork(base,row,'draws'),consumerFork:firstFork(base,row,'consumers'),
    extra:row.draws.length-base.draws.length,delta:row.healing-base.healing,
    hpDelta:row.hp-base.hp,lossDelta:row.loss-base.loss,hitDelta:row.enemyHits-base.enemyHits,
    frameDelta:row.frames-base.frames
  }))
}

type Sample=ReturnType<typeof pairDuels>[number]

/** 固定阵型后只换目标策略。治疗次数相同的子样本仅用于诊断，不能当作独立实验。 */
export function compareStrategies(nearest:Sample[],trial:Sample[]){
  assert.ok(nearest.length && nearest.length===trial.length)
  const pairs=trial.map((row,i)=>{
    const base=nearest[i]
    assert.ok(base.seed===row.seed && base.hero===row.hero && base.rule===row.rule &&
      base.formation===row.formation && base.strategy==='nearest','策略对照必须同阵型同入场')
    return {sec:(row.frames-base.frames)/60,attack:row.swings-base.swings,hit:row.enemyHits-base.enemyHits,
      loss:row.loss-base.loss,heals:row.healing-base.healing,gain:row.gain-base.gain,hp:row.hp-base.hp}
  })
  const mean=(key:keyof typeof pairs[number],group=pairs)=>
    +(group.reduce((sum,p)=>sum+p[key],0)/group.length).toFixed(2)
  const same=pairs.filter(p=>!p.heals)
  return {n:pairs.length,meanSecDelta:mean('sec'),attackDelta:mean('attack'),hitDelta:mean('hit'),
    lossDelta:mean('loss'),gainDelta:mean('gain'),hpDelta:mean('hp'),
    more:pairs.filter(p=>p.heals>0).length,less:pairs.filter(p=>p.heals<0).length,
    sameHeals:same.length,sameHealHpDelta:same.length?mean('hp',same):null}
}

function summary(rows:Sample[]){
  const mean=(fn:(r:Sample)=>number)=>+(rows.reduce((s,r)=>s+fn(r),0)/rows.length).toFixed(2)
  const median=(fn:(r:Sample)=>number)=>{
    const z=rows.map(fn).sort((a,b)=>a-b), n=z.length
    return +((z[Math.floor((n-1)/2)]+z[Math.floor(n/2)])/2).toFixed(2)
  }
  const count=(fn:(r:Sample)=>unknown)=>rows.filter(fn).length
  const same=rows.filter(r=>!r.delta)
  return {n:rows.length,sec:median(r=>r.frames/60),mean:mean(r=>r.frames/60),path:mean(r=>r.path),move:count(r=>r.moving),
    multi:count(r=>r.breakOut),side:count(r=>r.flank),press:count(r=>r.press),still:median(r=>r.still/60),switch:mean(r=>r.switches),
    attack:mean(r=>r.swings),hit:mean(r=>r.enemyHits),miss:mean(r=>r.missed),arrows:mean(r=>r.shots),land:mean(r=>r.boltsHit),
    arrowMiss:mean(r=>r.boltsMissed),cancel:mean(r=>r.boltsCancelled),
    heroHits:mean(r=>r.heroHits),heroMiss:mean(r=>r.heroMiss),loss:mean(r=>r.loss),shield:mean(r=>r.shield),
    heals:mean(r=>r.healing),gain:mean(r=>r.gain),hp:mean(r=>r.hp),dead:count(r=>!r.hp),tail:mean(r=>r.tail/60),
    tails:count(r=>r.tail),tailMax:+(Math.max(...rows.map(r=>r.tail))/60).toFixed(2),forks:count(r=>r.fork),consumerForks:count(r=>r.consumerFork),
    rngChanged:count(r=>r.extra),extra:mean(r=>r.extra),more:count(r=>r.delta>0),less:count(r=>r.delta<0),
    sameHeals:same.length,sameHealHpDelta:same.length?+(same.reduce((sum,r)=>sum+r.hpDelta,0)/same.length).toFixed(2):null,
    hpDelta:mean(r=>r.hpDelta),lossDelta:mean(r=>r.lossDelta),hitDelta:mean(r=>r.hitDelta),
    secDelta:median(r=>r.frameDelta/60),gap:+Math.min(...rows.map(r=>r.minGap)).toFixed(2)}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const first=Number(process.argv[2]||1),rule=process.argv[3]??'normal'
  assert.ok(Number.isInteger(first) && first>=0 && first+99<=0xffffffff,'种子区间无效')
  assert.ok(rule==='normal' || rule==='hard','仅支持 normal 或 hard')
  const dir=process.env.TINY_ABYSS_DUEL_REPORTS||'.tmp/v11/reports'
  mkdirSync(dir,{recursive:true})
  const data:Record<string,Sample[]>={},table:Record<string,ReturnType<typeof summary>>={}
  for(const hero of ['knight','priest']) for(let seed=first;seed<first+100;seed++){
    for(const row of pairDuels(seed,hero,rule)){
      const key=[hero,row.formation,row.strategy].join('/')
      ;(data[key]??=[]).push(row)
    }
  }
  const vsNearest:Record<string,ReturnType<typeof compareStrategies>>={}
  for(const [key,rows] of Object.entries(data)){
    table[key]=summary(rows)
    const {hero,formation,strategy}=rows[0]
    if(strategy!=='nearest') vsNearest[key]=compareStrategies(data[[hero,formation,'nearest'].join('/')],rows)
  }
  writeFileSync(dir+'/pairs-'+rule+'-'+first+'.json',JSON.stringify({table,vsNearest,data}))
  console.table(table,['sec','path','multi','side','hit','miss','land','gain','hp','tail','gap','more','dead'])
}
