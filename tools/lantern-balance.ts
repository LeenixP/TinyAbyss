import { choose, createRun, hasLantern, rerollLanternChoices, setLanternPlan, setVisitShop, start, step, type Run } from '../src/game'

function clearBattle(run: Run) {
  const deadline = run.time + 120
  while (run.phase === 'battle' && run.time < deadline) step(run)
  if (run.phase === 'battle') throw new Error('战斗超时，种子 '+run.seed)
}

for (const classId of ['knight', 'priest']) {
  const total = { entered: 0, quenched: [0, 0], higherHp: [0, 0], wins: [0, 0] }
  const cases = { noChase: '', chase: '' }
  for (let seed = 1; seed <= 300; seed++) {
    const initial = createRun(seed, classId)
    if (!hasLantern(initial)) continue
    start(initial)
    clearBattle(initial)
    if (initial.phase !== 'choice') continue
    total.entered++
    const results = [false, true].map((chase, i) => {
      const r = structuredClone(initial)
      if (chase) setLanternPlan(r, true)
      setVisitShop(r, false)
      choose(r, 0); clearBattle(r)
      const hp = r.actors[0].hp, quenched = r.lantern?.result === 'quenched'
      total.quenched[i] += +quenched
      if (quenched) rerollLanternChoices(r)
      while (r.phase === 'choice') { choose(r, 0); clearBattle(r) }
      total.wins[i] += +(r.phase === 'won')
      return { hp, quenched }
    })
    const [near, chase] = results
    if (near.hp !== chase.hp) total.higherHp[near.hp > chase.hp ? 0 : 1]++
    const line = `种子 ${seed}，照旧 ${near.hp} 血，追灯 ${chase.hp} 血，${chase.quenched?'追灯熄灯':'追灯未熄灯'}`
    if (!cases.noChase && near.hp > chase.hp && chase.quenched) cases.noChase = line
    if (!cases.chase && chase.hp > near.hp && chase.quenched) cases.chase = line
  }
  console.log(classId, '1–300 号种子，仅紫晶回廊，自动、选首项、无店、免费换牌能用则用')
  console.log(total, cases)
}
