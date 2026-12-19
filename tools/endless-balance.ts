import {
  campAffix, campBorrow, campBorrowOffer, campHeal, campLeave, campReroll, campSwapPreview, campTake, choose, createRun,
  roomOf, shopBuy, shopLeave, start, step, type RuleId, type Run
} from '../src/game'

const count = Number(process.argv[2] ?? 100)
const rule = (process.argv[3] ?? 'normal') as RuleId
const startSeed = Number(process.env.START ?? 1)
if (!Number.isInteger(count) || count < 1 || count > 10000 || !Number.isInteger(startSeed) || startSeed < 1 || !['normal', 'hard'].includes(rule)) {
  throw new Error('用法：npx tsx tools/endless-balance.ts [样本量] [normal|hard] [--planned] [--neutral]')
}
const maxRound = 20
const planned = process.argv.includes('--planned')
const neutral = process.argv.includes('--neutral')
const risk = process.argv.includes('--risk')
const cases = { pressure: '', defense: '' }
function settleBattle(run: Run) {
  let smallTurns = 0, bossEntry = 0, stops = 0, minHp = run.actors[0].hp
  const round = run.cycle, deadline = run.time + 240
  while (run.phase !== 'lost' && run.phase !== 'camp') {
    if (run.cycle !== round || run.time > deadline) throw new Error('轮次超时：' + run.seed)
    if (run.phase === 'choice') { choose(run, 0); stops++; continue }
    if (run.phase === 'shop') {
      const offers = run.shop!
      shopBuy(run, offers.findIndex(o => o.kind === 'upgrade'))
      if (run.actors[0].hp <= run.actors[0].maxHp * 0.6) shopBuy(run, offers.findIndex(o => o.kind === 'heal'))
      if (!run.affix) shopBuy(run, offers.findIndex(o => o.kind === 'affix'))
      shopLeave(run); stops++; continue
    }
    if (run.phase !== 'battle') throw new Error('异常阶段：' + run.phase)
    const room = run.room, actors = run.actors
    if (room === 3 && run.roomTime === 0) bossEntry = actors[0].hp
    step(run)
    if (risk) minHp = Math.min(minHp, actors[0].hp)
    if (room < 3 && (room !== run.room || run.phase !== 'battle')) {
      smallTurns += actors.slice(1).reduce((sum, enemy) => sum + enemy.turns, 0)
    }
  }
  return { smallTurns, bossEntry, stops, minHp, win: run.phase === 'camp', room: run.room }
}

const planItems = ['amber', 'prism', 'ruby', 'echo', 'spark', 'bloodedge']
function prepareCamp(run: Run) {
  if (run.actors[0].hp < run.actors[0].maxHp - 14) campHeal(run)
  if (planned) {
    if (run.affix !== 'tempo') campAffix(run, 'tempo')
    if (!planItems.includes(run.camp!.candidate)) campReroll(run)
    if (run.upgrades.length >= 6) {
      if (!planItems.includes(run.camp!.candidate)) return
      const replace = run.upgrades.findIndex(id => !planItems.includes(id))
      if (replace >= 0) campTake(run, replace)
      return
    }
  }
  if (run.upgrades.length < 6) { campTake(run); return }
  // 保留现有进化，以面板、生命和新增进化给换装打分。
  const options = run.upgrades.map((_, i) => ({ i, preview: campSwapPreview(run, i)! }))
    .filter(({ preview }) => !preview.lost.length)
    .map(({ i, preview }) => ({
      i, gain: 3 * (preview.after.atk - preview.before.atk) + 2 * (preview.after.def - preview.before.def)
        + 12 * preview.gained.length + (preview.after.maxHp - preview.before.maxHp) * 0.1
    }))
    .sort((a, b) => b.gain - a.gain)
  const best = options[0]
  if (best && best.gain > 0) campTake(run, best.i)
}

function leave(run: Run, borrow: boolean) {
  if (borrow) campBorrow(run, campBorrowOffer(run))
  if (!campLeave(run)) throw new Error('离营失败')
  // 诊断组绕过地脉效果，保留同一套计划、数值与随机流。
  if (neutral) {
    run.condition = null
    for (const enemy of run.actors.slice(1)) enemy.shield = 0
  }
}

console.log(`种子 ${startSeed}–${startSeed+count-1} · ${rule} · 两职业 · 首项购物/首项无店 · 自动技能 · ${planned ? '按配装目标营地换牌' : '面板打分营地换牌'}${neutral ? ' · 无地脉诊断' : ''}`)
console.log('每格依次为 进入/击败/普通房死亡/首领死亡/轮中停顿，首领后一次休整含在击败数中。')
for (const classId of ['knight', 'priest']) {
  for (const shop of [true, false]) {
    const grids = [false, true].map(() => Array.from({ length: maxRound }, () => ({ enter: 0, win: 0, room: 0, boss: 0, stops: 0 })))
    for (let seed = startSeed; seed < startSeed + count; seed++) {
      const initial = createRun(seed, classId, 'default', rule, true)
      start(initial)
      if (!shop) initial.visitShop = false
      const first = settleBattle(initial)
      for (const grid of grids) {
        grid[0].enter++
        grid[0].win += +first.win
        grid[0][first.room === 3 ? 'boss' : 'room'] += +!first.win
        grid[0].stops += first.stops
      }
      if (!first.win) continue
      const runs = [initial, structuredClone(initial)]
      let second: ReturnType<typeof settleBattle> | undefined
      runs.forEach((run, index) => {
        for (let round = 1; round < maxRound && run.phase === 'camp'; round++) {
          const row = grids[index][round]
          row.enter++
          prepareCamp(run)
          const source = campBorrowOffer(run)
          leave(run, index === 1)
          const next = settleBattle(run)
          if (risk && planned && !shop && classId==='priest' && round >= 4 && round <= 7) {
            console.log(['risk', index?'借招':'接招', seed, round+1, next.minHp, next.bossEntry, +next.win, run.affix, run.upgrades.join(',')].join(' '))
          }
          row.win += +next.win
          row[next.room === 3 ? 'boss' : 'room'] += +!next.win
          row.stops += next.stops
          if (round === 19) console.log(`抵达第 20 轮：${classId} 种子 ${seed} · ${shop?'进店':'无店'} · ${index?'借招':'接招'} · ${next.win?'击败':'战败'}`)
          if (round !== 1) continue
          if (index === 0) { second = next; continue }
          const key = `${classId} 种子 ${seed} · ${shop ? '进店' : '无店'} · ${source} → ${roomOf(run).spawns[0].monster}（种子对应固定计划）`
          if (second && !cases.pressure && next.bossEntry > 0 && second.bossEntry > 0 && next.smallTurns < second.smallTurns) {
            cases.pressure = `${key}：小怪出手 ${second.smallTurns} → ${next.smallTurns}，首领入场生命 ${second.bossEntry} → ${next.bossEntry}`
          }
          if (second && !cases.defense && second.win && !next.win && next.room === 3) {
            cases.defense = `${key}：留接招胜，借招于首领房败，首领入场生命 ${second.bossEntry} → ${next.bossEntry}`
          }
        }
      })
    }
    for (const [i, grid] of grids.entries()) {
      const label = `${classId} ${shop ? '进店' : '无店'} ${i ? '借招' : '接招'}`
      console.log(`\n${label}`)
      for (const [r, row] of grid.entries()) {
        if (!row.enter && r >= 8 && ![9, 19].includes(r)) continue
        const rate = row.enter ? ((row.room + row.boss) * 100 / row.enter).toFixed(1) + '%' : '—'
        console.log(`${r + 1} ${r === 0 ? '首轮' : r % 2 ? '枯泉' : '护送'} ${row.enter}/${row.win}/${row.room}/${row.boss}/${row.stops} · 淘汰 ${rate}`)
      }
    }
  }
}
console.log('\n同档第二轮配对战例')
console.log(cases.pressure || '未找到减轻小怪压力的配对')
console.log(cases.defense || '未找到留接招胜、借招于首领房败的配对')
