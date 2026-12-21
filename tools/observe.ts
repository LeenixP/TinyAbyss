import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import * as g from '../src/game/index'

/** 只记录正式模拟的结果。停表时点为胜负确定步，清场演出不算作站桩或战斗。 */
export function watchRoom(run: g.Run, advance = g.step) {
  const h = run.actors[0], skills = g.skillsFor(run.classId, run.ruleset)
  const row = {
    room:g.roomOf(run).id, start:h.hp, items:[...run.upgrades], affix:run.affix,
    frames:0, still:0, path:0, moving:0, breakOut:false, switches:0, transfers:0,
    output:0, loss:0, gain:0, shield:0, heals:[] as number[], swings:0, missed:0, danger:0, dangerMiss:0,
    actions:[] as [number,string,number][], rolls:[] as number[], hp:0, gold:0
  }
  let standing = 0, prev = 0
  while (run.phase === 'battle' && run.clearedAt === null) {
    if (++row.frames > 60*120) throw Error('超时 ' + [run.seed,run.classId,run.room])
    const {x,z,hp,turns} = h, rng = run.rng
    const events = advance(run)
    if (run.rng !== rng) row.rolls.push(row.frames)
    const d = Math.hypot(x-h.x,z-h.z)
    if (d > 1e-7) {
      if (!row.moving) row.breakOut = run.actors.filter(a => a.id && a.hp).length > 1
      row.path += d
      row.moving++
      standing = 0
    } else row.still = Math.max(row.still, ++standing)
    if (turns !== h.turns) {
      row.actions.push([row.frames,h.action,h.target])
      // 忽略自施法；区分上个目标阵亡后的补位与活目标间的转火。
      if (h.target) {
        if (prev && prev !== h.target) {
          if (run.actors[prev].hp) row.switches++
          else row.transfers++
        }
        prev = h.target
      }
    }
    let loss = 0
    for (const e of events) {
      if (e.type === 'text' && e.kind === 'heal' && !e.actor) row.heals.push(row.frames)
      if (e.type !== 'hit-result') continue
      if (!e.source) row.output += e.hpLoss
      if (e.target) continue
      loss += e.hpLoss
      row.shield += e.absorbed
      row.swings++
      if (e.outcome === 'miss') row.missed++
      if (e.move === 'slam' || e.move === 'cone') {
        row.danger++
        if (e.outcome === 'miss') row.dangerMiss++
      }
    }
    row.loss += loss
    row.gain += h.hp-hp+loss // 含不飘字的吸血，heals 单列实际生效的治疗术
  }
  row.path = +row.path.toFixed(4)
  row.hp = h.hp
  row.gold = run.gold
  const opening = row.actions.slice(0,3).map(a => a[1]).join('/')
  return {...row,opening,same:opening === [skills[1],skills[0],skills[2]].map(s => s.id).join('/')}
}

export function observe(seed:number, hero:string, ruleset:g.Ruleset, rule:g.RuleId='normal') {
  const run = g.createRun(seed, hero, 'default', rule, false, undefined, ruleset)
  g.start(run)
  return watchRoute(run)
}

/** 从已开战的同一入口接续 P01 路线。试验只替换首房战斗步。 */
export function watchRoute(run:g.Run,firstStep=g.step){
  const {seed,classId:hero,rule,ruleset}=run
  const rooms = []
  let stops = 0
  while (run.phase === 'battle') {
    const advance=run.room===0 ? firstStep : g.step
    rooms.push(watchRoom(run,advance))
    while (run.phase === 'battle') advance(run)
    if (run.phase !== 'choice') break
    stops++
    g.choose(run,0)
    stops++
    const h = run.actors[0]
    for (const kind of ['upgrade','heal','affix']) {
      const i = run.shop!.findIndex(o => o.kind === kind)
      if (i < 0 || (kind === 'heal' && h.hp > h.maxHp*.6) || (kind === 'affix' && run.affix)) continue
      g.shopBuy(run,i)
    }
    g.shopLeave(run)
  }
  return {seed,hero,rule,ruleset,rooms,stops,result:run.phase}
}

export function totals(batch:ReturnType<typeof observe>[]) {
  const rooms = batch.flatMap(g => g.rooms), ordinary = batch.flatMap(g => g.rooms.slice(0,3))
  return {ordinary:ordinary.length,stationary:ordinary.filter(r => !r.moving).length,
    sameOpening:ordinary.filter(r => r.same).length,danger:rooms.reduce((a,r) => a+r.danger,0),
    missed:rooms.reduce((a,r) => a+r.dangerMiss,0),stops:batch.reduce((a,g) => a+g.stops,0)}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync('.tmp/v11',{recursive:true})
  for (const first of [1,101]) {
    const batch = ['knight','priest'].flatMap(hero => Array.from({length:100}, (_,i) => observe(first+i,hero,6)))
    console.log(first,totals(batch))
    writeFileSync('.tmp/v11/r6-'+first+'.json', JSON.stringify(batch))
    for (const game of batch.filter(g => [42,49,55,185].includes(g.seed))) {
      const r = game.rooms[0]
      console.log(game.hero,game.seed,r.frames,r.output,r.loss,r.shield,r.gain,r.hp,game.stops,game.result)
    }
  }
}
