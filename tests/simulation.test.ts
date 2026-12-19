import assert from 'node:assert/strict'
import test from 'node:test'
import { IMPACT } from '../src/contracts/visual'
import { blastRadius, distance, enrage, frostburstTargets, inCone, reach } from '../src/game/combat'
import { panelKey, screen } from '../src/ui/screens'
import { hitFeedback } from '../src/engine/feedback'
import { emptyArchive } from '../src/session'
import { borrowKinds, borrowMoves, classes, cycleConditions, ESCORT_SHIELD, frostguardBoss, rewards, thorn } from '../src/content/dungeon'
import { costumes, layouts, layoutNames } from '../src/content/landscapes'
import { themes } from '../src/engine/scene/themes'
import { trialRooms } from '../src/content/dungeon'
import {
  affixes, boonCaps, boons, canUse, CLASSIC_PLAN, planOf, plans, SHOP, shopBuy, shopLeave, SLOTS, createRun, choose, cooldown, DT, derivedStats, ENDLESS_LIMITS, evolutionFor, evolutionFromPick, evolutions, evolutionsFor, events, eventBuy, eventSkip, monsters, previewAffix, restore, rooms, rules, ruleOf, save, setAffix, skills, skillsFor, start, statsOf, step, upgradeOfferable, useSkill, validate,
  keyResultSentence, setGuardPlan, entryPreview, previewOffer, setVisitShop, healAmountOf,
  isCampEndless, CAMP, nextPlanOf, beginCamp, campReroll, campHeal, campAffix, campSwapPreview, campTake, campLeave, campBorrow,
  hasCycleRules, conditionForCycle, roomHealOf, borrowBlocksGuard, escortCarrier, advanceDirect,
  setLanternPlan, rerollLanternChoices, type GameEvent, type HitResultEvent, type RuleId, type Ruleset, type Run
} from '../src/game/index'
import { tickLantern } from '../src/game/step'
import { reward as drawReward } from '../src/game/run'

/** 商店加入前的怪物基础生命与攻击，用于构造旧档样本。 */
const LEGACY_BASE: Record<string, [number, number]> = { bones: [105, 12], veteran: [152, 14], gel: [80, 10], thorn: [86, 11], forge: [545, 26], frostguard: [548, 25] }

/** 自动游玩的商店策略：买得起的强化优先，生命不足六成买药剂，空词条槽买词条，然后离开。 */
function shop(run: Run) {
  if (run.phase !== 'shop' || !run.shop) return
  shopBuy(run, run.shop.findIndex(o => o.kind === 'upgrade'))
  if (run.actors[0].hp <= run.actors[0].maxHp * 0.6) shopBuy(run, run.shop.findIndex(o => o.kind === 'heal'))
  if (!run.affix) shopBuy(run, run.shop.findIndex(o => o.kind === 'affix'))
  assert.equal(shopLeave(run), true)
}

function play(seed: number, pick = 0, plan = CLASSIC_PLAN) {
  const r = createRun(seed, 'knight', 'default', 'normal', false, plan)
  const offers: string[][] = []
  const events: GameEvent[] = []
  start(r)
  while ((r.phase === 'battle' || r.phase === 'event' || r.phase === 'shop') && r.time < 120) {
    events.push(...step(r))
    if (r.phase === 'event') { assert.equal(r.event, 'spring'); assert.equal(eventSkip(r), true) }
    if (r.phase === 'shop') { shop(r); continue }
    if (r.choices.length) {
      assert.deepEqual(restore(save(r)), r)
      assert.equal(new Set(r.choices).size, 3)
      assert.ok(r.choices.every(id => !r.upgrades.includes(id)))
      offers.push(r.choices)
      assert.equal(choose(r, -1), false)
      assert.equal(choose(r, pick), true)
    }
  }
  assert.ok(r.time < 120, '战斗未能结束')
  assert.deepEqual(restore(save(r)), r)
  return { run: r, events, offers }
}

/** E15：不购物直通前三个常规房，抵达新无尽的轮末休整。 */
function toEndlessCamp(seed = 1): Run {
  const r = createRun(seed, 'knight', 'default', 'normal', true)
  r.visitShop = false
  start(r)
  let guard = 0
  while (r.time < 200 && guard++ < 300000) {
    if (r.phase === 'camp') return r
    if (r.phase === 'battle') { step(r); continue }
    if (r.phase === 'choice') { assert.equal(choose(r, 0), true); continue }
    if (r.phase === 'shop') { assert.equal(shopLeave(r), true); continue }
    if (r.phase === 'event') { assert.equal(eventSkip(r), true); continue }
    break
  }
  assert.fail(`未能抵达第 ${seed} 号种子的休整：${r.phase} / ${r.room} / ${r.time}`)
}

const e15View = (run: Run, panel: any = null) => ({
  run, paused: true, low: false, speed: 1 as const, panel, storage: 'local' as const,
  revision: 0, conflict: false, archive: emptyArchive(), imported: false, sound: false,
})

test('相同种子及输入重现所有结算与特效，改变种子改变奖励', () => {
  const a = play(1)
  assert.deepEqual(play(1), a)
  assert.notDeepEqual(play(2).offers, a.offers)
  assert.notDeepEqual(play(1, 1).run.upgrades, a.run.upgrades)
})

test('通关、转阶段、击杀奖励与战败结算', () => {
  // E10 新随机流后重新选定经典路线通关样本（规则变化：候选与掉金不再消耗 run.rng）。
  const { run, events, offers } = play(3)
  assert.equal(run.phase, 'won')
  assert.equal(offers.length, SLOTS - 1)
  assert.equal(run.kills, run.plan.reduce((n, i) => n + rooms[i].spawns.length, 0))
  assert.ok(run.gold > 0)
  assert.equal(run.bossPhase, 2)
  assert.ok(events.some(e => e.type === 'fx' && e.fx === 'warning'))
  assert.ok(events.some(e => e.type === 'text' && e.text === '熔心暴怒'))
  // E14 调平后重新采样：种子 3 在自身随机计划 [5,6,8,3] 下于首领房战败。
  assert.equal(play(3, 0, planOf(3)).run.phase, 'lost')
  assert.deepEqual(step(run), [])
})

test('手动技能有前摇、命中点、连锁与冷却，保存恢复不丢失或重复伤害', () => {
  const r = createRun(2)
  r.auto = false
  assert.deepEqual(restore(save(r)), r)
  assert.equal(useSkill(r, 1), false)
  start(r)
  assert.equal(useSkill(r, 3), false) // 满血不浪费治疗
  assert.equal(useSkill(r, 1), true)
  step(r)
  assert.equal(r.cooldowns[1], cooldown(r, 1))
  assert.equal(useSkill(r, 1), false)
  while (r.actors[0].progress + DT / skills[1].duration < IMPACT) step(r)
  assert.ok(r.actors.every(a => a.hp === a.maxHp))
  const loaded = restore(save(r))
  const events = step(r)
  assert.deepEqual(step(loaded), events)
  assert.equal(events.filter(e => e.type === 'fx' && e.fx === 'bolt').length, 3)
  assert.equal(r.actors.filter(a => a.hp < a.maxHp).length, 3)
  const after = restore(save(r))
  for (let i = 0; i < 180; i++) assert.deepEqual(step(after), step(r))
  assert.deepEqual(after, r)
})

test('寒霜刻印由强化选择触发，已获强化不重复出现', () => {
  // 数值调整后种子不再固定：找一个拿到寒霜刻印并触发冰霜特效的种子。
  let result = play(1)
  search: for (let seed = 1; seed <= 80; seed++) {
    for (let pick = 0; pick < 3; pick++) {
      result = play(seed, pick)
      if (result.run.upgrades.includes('ice') && result.events.some(e => e.type === 'fx' && e.fx === 'frost')) break search
    }
  }
  assert.ok(result.run.upgrades.includes('ice'))
  assert.ok(result.events.some(e => e.type === 'fx' && e.fx === 'frost'))
})

test('导入拒绝损坏、非法属性、跨阵营动作和伪造强化', () => {
  const original = createRun(12)
  start(original)
  for (const edit of [
    (r: Run) => { r.actors[0].hp = -1 },
    (r: Run) => { r.actors[1].action = 'arc' },
    (r: Run) => { r.actors[0].name = '<script>' },
    (r: Run) => { r.room = 1; r.upgrades = ['__proto__'] },
    (r: Run) => { r.cooldowns = [] },
    (r: Run) => { r.phase = 'won' }
  ]) {
    const r = structuredClone(original)
    edit(r)
    assert.throws(() => restore(save(r)), /无效存档/)
  }
  assert.throws(() => restore('{'))
})

test('注册表拒绝 ID 冲突、无效引用、数值越界和空奖励池', () => {
  validate()
  assert.throws(() => validate({ skills: [...skills, skills[0]] }), /重复/)
  assert.throws(() => validate({ skills: [{ ...skills[0], cooldown: 0 }] }), /冷却/)
  assert.throws(() => validate({ skills: [{ ...skills[0], icon: 'missing' as never }] }), /图标/)
  assert.throws(() => validate({ rewards: rewards.slice(0, 2) }), /不足/)
  assert.throws(() => validate({ rooms: [{ ...rooms[0], spawns: [{ x: 0, z: 1, monster: 'missing' }] }] }), /怪物/)
})


test('职业技能栏按职业切换：默认骑士四槽不变，祭司四槽可切换，旧档恢复正确并拒绝坏栏位', () => {
  assert.deepEqual(skillsFor('knight').map(s => s.id), ['cleave', 'arc', 'bastion', 'mend'])
  assert.deepEqual(skillsFor('priest').map(s => s.id), ['frostburst', 'starlight', 'aegis', 'benediction'])
  const p = createRun(2, 'priest')
  assert.equal(p.classId, 'priest')
  assert.equal(p.cooldowns.length, 4)
  start(p)
  for (let i = 0; i < 30; i++) step(p)
  assert.deepEqual(restore(save(p)), p)
  assert.equal(restore(save(p)).classId, 'priest')
  assert.equal(cooldown(p, 0), skillsFor('priest')[0].cooldown)

  const badClass = JSON.parse(save(p)); badClass.classId = 'nobody'
  assert.throws(() => restore(JSON.stringify(badClass)), /无效存档/)
  const badCd = JSON.parse(save(p)); badCd.cooldowns = [0, 0, 0]
  assert.throws(() => restore(JSON.stringify(badCd)), /无效存档/)
  assert.throws(() => validate({ classes: [{ ...classes[0], skills: ['cleave', 'arc', 'bastion', 'cleave'] }] }), /四槽技能/)
  assert.throws(() => validate({ classes: [{ ...classes[0], skills: ['cleave', 'arc', 'bastion', 'nope'] }] }), /四槽技能/)
  assert.throws(() => validate({ classes: [{ ...classes[0], skills: ['cleave', 'arc', 'bastion'] }] }), /四槽技能/)
})

test('星辉祭司自动与手动都能跑完一轮，职业装束与栏位一致', () => {
  const auto = createRun(1, 'priest', 'default', 'normal', false, CLASSIC_PLAN)
  start(auto)
  while ((auto.phase === 'battle' || auto.phase === 'event' || auto.phase === 'shop') && auto.time < 180) {
    step(auto)
    if (auto.phase === 'event') eventSkip(auto)
    if (auto.phase === 'shop') shop(auto)
    if (auto.choices.length) choose(auto, 0)
  }
  assert.equal(auto.phase, 'won')

  const manual = createRun(1, 'priest', 'default', 'normal', false, CLASSIC_PLAN)
  manual.auto = false
  start(manual)
  let guard = 0
  while ((manual.phase === 'battle' || manual.phase === 'event' || manual.phase === 'shop') && manual.time < 300 && guard++ < 200000) {
    if (manual.phase === 'shop') { shop(manual); continue }
    for (let i = 0; i < 4; i++) if (canUse(manual, i)) useSkill(manual, i)
    step(manual)
    if (manual.phase === 'event') eventSkip(manual)
    if (manual.choices.length) choose(manual, 0)
  }
  assert.equal(manual.phase, 'won')
})


test('ITEM-01 吸血武器与冷却遗物：可被抽到、无重复领取、极限冷却合法、治疗不溢出', () => {
  const bloodedge = rewards.find(r => r.id === 'bloodedge')!
  const hourglass = rewards.find(r => r.id === 'hourglass')!
  assert.ok(bloodedge && bloodedge.kind === '装备' && bloodedge.mods.leech === 0.04 && bloodedge.mods.atk === 3)
  assert.ok(hourglass && hourglass.kind === '遗物' && hourglass.mods.haste === 0.2)

  // E12 冷缩分流：沙漏只缩攻击技能（0/1），晶石只缩盾疗技能（2/3），疾驰铭文叠加全部技能。
  const cdRun = createRun(2)
  cdRun.upgrades = ['prism', 'hourglass']
  const roleHaste = [0.2, 0.2, 0.28, 0.28]
  for (let i = 0; i < 4; i++) {
    assert.ok(cooldown(cdRun, i) > 0)
    assert.ok(Math.abs(cooldown(cdRun, i) - skillsFor('knight')[i].cooldown * (1 - roleHaste[i])) < 1e-9, '分工冷却 '+i)
  }
  cdRun.affix = 'tempo'
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(cooldown(cdRun, i) - skillsFor('knight')[i].cooldown * (1 - roleHaste[i] - 0.1)) < 1e-9, '疾驰叠加 '+i)
  const legacyCd = createRun(2, 'knight', 'default', 'normal', false, undefined, 1)
  legacyCd.upgrades = ['prism', 'hourglass']
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(cooldown(legacyCd, i) - skillsFor('knight', legacyCd.ruleset)[i].cooldown * (1 - 0.28 - 0.2)) < 1e-9, '旧规则全技能加速 '+i)

  // 找一个首个三选一同时出现两件新奖励的种子；选走 hourglass 后不再重复出现在后续选项。
  const firstOffer = (seed: number) => {
    const r = createRun(seed, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(r)
    while ((r.phase === 'battle' || r.phase === 'event') && r.time < 180) { step(r); if (r.phase === 'event') eventSkip(r) }
    return r
  }
  let seed = 1, run = firstOffer(1)
  for (; seed <= 300; seed++) { run = firstOffer(seed); if (run.phase === 'choice' && run.choices.includes('hourglass') && run.choices.includes('bloodedge')) break }
  assert.ok(seed <= 300, '存在首个三选一同时出现两件新奖励的种子')
  assert.equal(choose(run, run.choices.indexOf('hourglass')), true)
  assert.ok(run.upgrades.includes('hourglass'))
  while (run.phase !== 'won' && run.phase !== 'lost' && run.time < 180) {
    if (run.phase === 'shop') { shopLeave(run); continue }
    step(run)
    if (run.phase === 'event') eventSkip(run)
    if (run.choices.length) { assert.ok(!run.choices.includes('hourglass')); assert.equal(choose(run, 0), true) }
  }
  assert.ok(run.time < 180)

  // 吸血治疗封顶在生命上限，不溢出。
  const healRun = firstOffer(seed)
  assert.equal(choose(healRun, healRun.choices.indexOf('bloodedge')), true)
  const hero = healRun.actors[0]
  hero.hp = hero.maxHp - 1
  for (let i = 0; i < 3600 && (healRun.phase === 'battle' || healRun.phase === 'event' || healRun.phase === 'shop'); i++) {
    if (healRun.phase === 'shop') { shopLeave(healRun); continue }
    step(healRun)
    if (healRun.phase === 'event') eventSkip(healRun)
    assert.ok(healRun.actors[0].hp <= healRun.actors[0].maxHp)
    if (healRun.choices.length) choose(healRun, 0)
  }
})


test('AFFIX-01 武器词条：预览与实战一致、替换不叠加、卸下可逆、存档校验', () => {
  assert.ok(affixes.length >= 3)
  const run = createRun(2)
  const base = statsOf(run)
  const pv = previewAffix(run, 'keen')
  assert.deepEqual(pv.before, base)
  assert.ok(Math.abs(pv.after.crit - (base.crit + 0.08)) < 1e-9)
  assert.ok(Math.abs(pv.delta.crit - 0.08) < 1e-9)
  assert.equal(setAffix(run, 'keen'), true)
  assert.deepEqual(statsOf(run), pv.after)
  assert.equal(run.actors[0].crit, pv.after.crit)

  // 换成 edge 会撤掉 keen，只留新词条，不叠加。
  const pv2 = previewAffix(run, 'edge')
  assert.equal(pv2.after.atk, base.atk + 2)
  assert.equal(pv2.after.crit, base.crit)
  assert.equal(setAffix(run, 'edge'), true)
  assert.equal(run.actors[0].atk, pv2.after.atk)
  assert.equal(run.actors[0].crit, base.crit)
  assert.equal(setAffix(run, 'edge'), false)

  // 卸下后回到原数值；未知词条拒绝。
  assert.equal(setAffix(run, null), true)
  assert.deepEqual(statsOf(run), base)
  assert.equal(run.actors[0].atk, base.atk)
  assert.equal(setAffix(run, 'missing'), false)

  // 存档带槽位往返一致；坏词条拒绝；旧 v1 没有该字段时兼容为 null。
  assert.equal(setAffix(run, 'ward'), true)
  start(run)
  assert.deepEqual(restore(save(run)), run)
  const bad = JSON.parse(save(run)); bad.affix = 'missing'
  assert.throws(() => restore(JSON.stringify(bad)), /无效存档/)
  const legacy = JSON.parse(save(createRun(2))); delete legacy.affix
  assert.equal(restore(JSON.stringify(legacy)).affix, null)
})


test('GROW-01 两次指定强化进化雷击：取得顺序无关、条件生效、属性页可查', () => {
  const evo = evolutions.find(e => e.skill === 'arc')!
  assert.deepEqual([...evo.requires].sort(), ['echo', 'ice'])
  const shoot = (ups: string[]) => {
    const r = createRun(2); start(r); r.auto = false; r.upgrades = ups
    useSkill(r, 1)
    const ev: GameEvent[] = []
    for (let i = 0; i < 200; i++) { ev.push(...step(r)); if (ev.some(e => e.type === 'fx' && e.fx === 'bolt')) break }
    return { hp: r.actors.map(a => a.hp), bolts: ev.filter(e => e.type === 'fx' && e.fx === 'bolt').length }
  }
  const base = shoot([]), echo = shoot(['echo'])
  const one = shoot(['echo', 'ice']), two = shoot(['ice', 'echo'])
  assert.deepEqual(one, two)
  assert.notDeepEqual(one.hp, echo.hp)
  assert.equal(one.bolts, echo.bolts)
  assert.ok(one.hp.slice(1).reduce((a, b) => a + b, 0) < echo.hp.slice(1).reduce((a, b) => a + b, 0))

  const run = createRun(2); start(run); run.upgrades = ['ice', 'echo']
  const html = screen({ run, paused: true, low: false, speed: 1, panel: 'pack', storage: 'local', revision: 0, conflict: false, archive: emptyArchive(), imported: false, sound: false })
  assert.ok(html.includes('天罚雷暴') && html.includes('已激活'))
  const inactive = screen({ run: { ...run, upgrades: ['ice'] }, paused: true, low: false, speed: 1, panel: 'pack', storage: 'local', revision: 0, conflict: false, archive: emptyArchive(), imported: false, sound: false })
  assert.ok(inactive.includes('天罚雷暴') && inactive.includes('未激活'))
})


test('MOB-01 棘刺凝胶变种：配色、掉落、死亡与普通凝胶不变', () => {
  assert.equal(thorn.model, 'slime'); assert.equal(thorn.name, '棘刺凝胶')
  assert.ok(costumes.thorn?.spikes === true)
  assert.ok(costumes.thorn?.colors?.body !== undefined && costumes.thorn.colors.glow !== undefined)
  assert.equal(costumes.gel, undefined)
  const gel = monsters.find(m => m.id === 'gel')!
  assert.equal(gel.hp, 100); assert.equal(gel.name, '碧凝胶')
  assert.equal(thorn.hp, 108); assert.equal(thorn.atk, 12)

  const old = rooms[0].spawns
  rooms[0].spawns = [{ monster: 'thorn', x: 1.2, z: 1.2 }]
  try {
    const r = createRun(1, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(r)
    const ev: GameEvent[] = []
    let guard = 0
    while ((r.phase === 'battle' || r.phase === 'event') && r.time < 30 && guard++ < 5000) { ev.push(...step(r)); if (r.phase === 'event') eventSkip(r) }
    assert.equal(r.phase, 'choice')
    assert.equal(r.kills, 1); assert.ok(r.gold > 0)
    assert.ok(ev.some(e => e.type === 'fx' && e.fx === 'kill'))
    assert.ok(ev.some(e => e.type === 'fx' && e.fx === 'loot'))
    assert.equal(r.actors[1].hp, 0); assert.equal(r.actors[1].motion, 'death')
  } finally { rooms[0].spawns = old }
})


test('MAP-01 废弃庭院主题与布局：新增主题/布局不改默认进度表', () => {
  assert.deepEqual(CLASSIC_PLAN.map(i => rooms[i].id), ['crypt', 'bell', 'oath', 'forge'])
  assert.equal(plans.length, 12)
  assert.ok(plans.every(p => p.length === SLOTS && new Set(p.slice(0, 3).map(i => layouts[rooms[i].id].theme)).size === 3 && rooms[p[3]].tier === 4))
  assert.ok(Object.hasOwn(themes, 'garden'))
  assert.equal(layoutNames.courtyard, '废弃庭院')
  const l = layouts.courtyard
  assert.equal(l.theme, 'garden'); assert.ok(Math.abs(l.gate) <= 1)
  const tr = trialRooms.find(r => r.id === 'courtyard')!
  assert.ok(tr && tr.spawns.length > 0)
  assert.equal(l.intro!.length, tr.spawns.length + 1)
  assert.ok(tr.spawns.every(s => monsters.some(m => m.id === s.monster)))
})


test('BOSS-01 首领配置数据化：锻王半径、周期与转阶段阈值来自配置，行为与旧种子一致', () => {
  const forge = monsters.find(m => m.id === 'forge')!
  assert.deepEqual(forge.boss, {
    phaseAt: 0.5,
    parry: { opening: 'slam' },
    slam: { every: [3, 2], duration: [2.32, 1.82], radius: [1.65, 2.18], power: [1.65, 1.95], recovery: 0.62 },
    enrage: { label: '熔心暴怒', fx: 'fire', radius: 2.65, duration: 0.72 }
  })
  for (const phase of [1, 2] as const) {
    const probe = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN); probe.room = 3; probe.bossPhase = phase
    probe.actors[1].phase = phase
    assert.equal(blastRadius(probe, probe.actors[1]), phase === 1 ? 1.65 : 2.18)
  }

  // 种子 3 通关流程中（E10 新随机流后的经典通关样本）：阶段 I 每 3 次出手蓄力（时长 2.32），阶段 II 每 2 次出手（时长 1.82）。
  const run = createRun(3, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(run)
  const slams: { phase: number; turns: number; duration: number }[] = []
  let lastTurns = -1, guard = 0
  while (run.phase !== 'won' && run.phase !== 'lost' && run.time < 180 && guard++ < 200000) {
    step(run)
    if (run.phase === 'event') eventSkip(run)
    if (run.phase === 'shop') shop(run)
    if (run.choices.length) choose(run, 0)
    const boss = run.actors.find(a => a.model === 'boss')
    if (boss && boss.turns !== lastTurns) {
      lastTurns = boss.turns
      if (boss.action === 'slam') slams.push({ phase: run.bossPhase, turns: boss.turns, duration: boss.duration })
    }
  }
  assert.equal(run.phase, 'won')
  assert.ok(slams.some(s => s.phase === 1) && slams.some(s => s.phase === 2))
  let phase2Opening = true
  for (const s of slams) {
    // 二阶段首个动作固定为开场重锤（E06 接招决斗规则），此后恢复配置节奏。
    if (s.phase === 2 && phase2Opening) { phase2Opening = false } else assert.equal(s.turns % (s.phase === 1 ? 3 : 2), 1)
    assert.equal(s.duration, s.phase === 1 ? 2.32 : 1.82)
  }

  // 草稿配置可校验，越界项与缺失/错配首领配置被拒绝。
  const withBoss = (id: string, boss: any) => validate({ monsters: monsters.map(m => m.id === id ? { ...m, boss } : m) })
  withBoss('forge', { ...forge.boss, phaseAt: 0.42 })
  assert.throws(() => withBoss('forge', { ...forge.boss, phaseAt: 1 }), /内容校验失败/)
  assert.throws(() => withBoss('forge', { ...forge.boss, phaseAt: 0 }), /内容校验失败/)
  assert.throws(() => withBoss('forge', { ...forge.boss, slam: { ...forge.boss!.slam, every: [1, 2] } }), /内容校验失败/)
  assert.throws(() => withBoss('forge', { ...forge.boss, slam: { ...forge.boss!.slam, radius: [1.65, 0] } }), /内容校验失败/)
  assert.throws(() => withBoss('forge', { ...forge.boss, slam: { ...forge.boss!.slam, duration: [2.32] } }), /内容校验失败/)
  assert.throws(() => withBoss('forge', { ...forge.boss, enrage: { ...forge.boss!.enrage, fx: 'nope' } }), /内容校验失败/)
  assert.throws(() => withBoss('forge', undefined), /缺少首领配置/)
  assert.throws(() => withBoss('bones', forge.boss), /非首领/)
})

test('BOSS-02 冰晶守卫：锥形预警与结算边界内外各一例，前摇读档一致且不改默认房间', () => {
  const guard = monsters.find(m => m.id === 'frostguard')!
  assert.equal(guard.model, 'boss'); assert.equal(guard.name, '冰晶守卫'); assert.equal(guard.fx, 'frost')
  assert.ok(guard.boss?.cone)
  assert.equal(costumes.frostguard?.crystal, true); assert.equal(costumes.frostguard?.weapon, 'staff')
  assert.equal(costumes.frostguard?.colors?.glow, 0x8cfaff)
  assert.deepEqual(frostguardBoss.cone, {
    every: [6, 4], duration: [1.58, 1.28], range: [3.15, 3.75],
    arc: [Math.PI * 0.52, Math.PI * 0.66], power: [1.45, 1.7]
  })
  assert.ok(CLASSIC_PLAN.every(i => rooms[i].spawns.every(s => s.monster !== 'frostguard')))
  assert.ok(rooms.some(r => r.spawns.some(s => s.monster === 'frostguard')), '冰晶守卫已进入房间模板目录')

  // 锥形边界判定：半径与角度边界含端点，超出即不中。
  const origin = { x: 0, z: 0 }, aim = { x: 1, z: 0 }, half = Math.PI / 4
  assert.equal(inCone(origin, aim, { x: 2, z: 0 }, 2, Math.PI / 2), true)
  assert.equal(inCone(origin, aim, { x: 2.01, z: 0 }, 2, Math.PI / 2), false)
  assert.equal(inCone(origin, aim, { x: Math.cos(half) * 2, z: Math.sin(half) * 2 }, 2, Math.PI / 2), true)
  assert.equal(inCone(origin, aim, { x: Math.cos(half + 0.02) * 2, z: Math.sin(half + 0.02) * 2 }, 2, Math.PI / 2), false)

  const old = rooms[0].spawns
  rooms[0].spawns = [{ monster: 'frostguard', x: 0, z: 0 }]
  try {
    const trial = (place: (hero: any, boss: any) => void) => {
      // 锥形边界在旧规则下采样（E08 新规则冰卫启用接招，命中会被接招截断，另见 E08 用例）。
      const run = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN, 1); run.auto = false; start(run)
      const hero = run.actors[0], boss = run.actors[1]
      boss.x = 0; boss.z = 0; hero.x = 1; hero.z = 0
      boss.turns = frostguardBoss.cone!.every[0] - 1
      const opening = step(run)
      assert.equal(boss.action, 'cone'); assert.equal(boss.motion, 'cast')
      assert.equal(boss.duration, frostguardBoss.cone!.duration[0])
      const warn = opening.find(e => e.type === 'fx' && e.fx === 'warning')
      assert.ok(warn && warn.type === 'fx' && warn.fx === 'warning')
      assert.equal(warn.arc, frostguardBoss.cone!.arc[0]); assert.equal(warn.tint, 'frost')
      assert.equal(warn.radius, frostguardBoss.cone!.range[0])
      assert.deepEqual(warn.from, { x: boss.x, z: boss.z })
      // 前摇中断点读档：保存校验接受 cone 动作，两个副本下一步完全一致。
      const a = restore(save(run)), b = restore(save(run))
      assert.deepEqual(a, run); assert.deepEqual(step(a), step(b)); assert.deepEqual(a, b)
      // 推进至命中前一帧，再放置目标，只让最后一帧越过 IMPACT。
      const inc = DT / boss.duration
      while (boss.progress + inc < IMPACT) step(run)
      assert.equal(boss.action, 'cone')
      place(hero, boss)
      const before = hero.hp
      const events = step(run)
      return { hit: hero.hp < before, frost: events.some(e => e.type === 'fx' && e.fx === 'frost') }
    }
    const inside = trial((hero, boss) => { hero.x = boss.x + 2.4; hero.z = boss.z })
    assert.equal(inside.hit, true); assert.equal(inside.frost, true)
    const outsideAngle = trial((hero, boss) => {
      const a = frostguardBoss.cone!.arc[0] / 2 + 0.12
      hero.x = boss.x + Math.cos(a) * 2; hero.z = boss.z + Math.sin(a) * 2
    })
    assert.equal(outsideAngle.hit, false); assert.equal(outsideAngle.frost, true)
    const outsideRange = trial((hero, boss) => { hero.x = boss.x + frostguardBoss.cone!.range[0] + 0.2; hero.z = boss.z })
    assert.equal(outsideRange.hit, false)
  } finally { rooms[0].spawns = old }

  // 锥形配置校验：合法草稿通过，非法周期/张角与周期冲突被拒绝。
  const withBoss = (id: string, boss: any) => validate({ monsters: monsters.map(m => m.id === id ? { ...m, boss } : m) })
  const badCone = (patch: any) => withBoss('frostguard', { ...guard.boss, cone: { ...guard.boss!.cone, ...patch } })
  withBoss('frostguard', { ...guard.boss, cone: { ...guard.boss!.cone, arc: [1.2, 1.4] } })
  assert.throws(() => badCone({ every: [1, 4] }), /内容校验失败/)
  assert.throws(() => badCone({ arc: [Math.PI * 2, Math.PI] }), /内容校验失败/)
  assert.throws(() => badCone({ range: [3.15, 0] }), /内容校验失败/)
  assert.throws(() => badCone({ every: [4, 4] }), /周期冲突/)
  assert.throws(() => badCone({ every: [6, 5] }), /周期冲突/)
})

test('MODE-01 单档困难规则：规则 ID 与数值派生入口、默认档回归不变、困难档存取一致', () => {
  assert.deepEqual(Object.keys(rules).sort(), ['hard', 'normal'])
  assert.equal(ruleOf('normal').enemyHp, 1.01); assert.equal(ruleOf('normal').enemyAtk, 1.07); assert.equal(ruleOf('normal').roomHeal, 30)
  assert.equal(ruleOf('hard').enemyHp, 1.10); assert.equal(ruleOf('hard').enemyAtk, 1.07); assert.equal(ruleOf('hard').roomHeal, 25)
  // E14 起规则按版本取数：旧规则（E07–E13 档）仍能读回旧倍率与旧技能数值。
  assert.equal(ruleOf('normal', 2).enemyHp, 1); assert.equal(ruleOf('normal', 2).enemyAtk, 1); assert.equal(ruleOf('normal', 2).roomHeal, 30)
  assert.equal(ruleOf('hard', 2).enemyHp, 1.04); assert.equal(ruleOf('hard', 2).enemyAtk, 1.04); assert.equal(ruleOf('hard', 2).roomHeal, 25)
  assert.throws(() => ruleOf('nightmare' as RuleId), /规则不存在/)
  assert.throws(() => createRun(2, 'knight', 'default', 'nightmare' as RuleId), /规则不存在/)

  const normal = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN), hard = createRun(2, 'knight', 'default', 'hard', false, CLASSIC_PLAN)
  assert.equal(normal.rule, 'normal'); assert.equal(hard.rule, 'hard')
  for (let id = 1; id < normal.actors.length; id++) {
    const def = monsters.find(m => m.id === rooms[0].spawns[id - 1].monster)!
    assert.equal(normal.actors[id].maxHp, Math.round(def.hp * ruleOf('normal').enemyHp)); assert.equal(normal.actors[id].atk, Math.round(def.atk * ruleOf('normal').enemyAtk))
    assert.equal(hard.actors[id].maxHp, Math.round(def.hp * ruleOf('hard').enemyHp)); assert.equal(hard.actors[id].atk, Math.round(def.atk * ruleOf('hard').enemyAtk))
    assert.deepEqual(derivedStats(hard, id), { maxHp: hard.actors[id].maxHp, atk: hard.actors[id].atk, def: hard.actors[id].def, crit: hard.actors[id].crit })
  }
  assert.equal(hard.actors[0].maxHp, normal.actors[0].maxHp); assert.equal(hard.actors[0].atk, normal.actors[0].atk)
  assert.deepEqual(derivedStats(hard, 0), derivedStats(normal, 0))

  // 困难档存取一致；非法规则与按普通数值伪造的敌人属性被拒绝；旧档缺省 normal。
  assert.deepEqual(restore(save(hard)), hard)
  const bad = JSON.parse(save(hard)); bad.rule = 'nightmare'; assert.throws(() => restore(JSON.stringify(bad)), /无效存档/)
  const forged = JSON.parse(save(hard)); forged.actors[1].maxHp = normal.actors[1].maxHp; forged.actors[1].hp = forged.actors[1].maxHp
  assert.throws(() => restore(JSON.stringify(forged)), /无效存档/)
  const legacy = JSON.parse(save(normal)); delete legacy.rule
  const restoredLegacy = restore(JSON.stringify(legacy))
  assert.equal(restoredLegacy.rule, 'normal'); assert.deepEqual(restore(save(restoredLegacy)), restoredLegacy)

  // 换房恢复按规则派生：标准 30、困难 25；这里选后直接走，避免商店购买改变血量。
  const clearRoom0 = (seed: number, rule: RuleId) => {
    const r = createRun(seed, 'knight', 'default', rule); start(r)
    let guard = 0
    while ((r.phase === 'battle' || r.phase === 'event') && r.room === 0 && r.time < 60 && guard++ < 40000) {
      step(r)
      if (r.phase === 'event') eventSkip(r)
      if (r.choices.length) {
        r.actors[0].hp = 10
        assert.equal(setVisitShop(r, false), true)
        assert.equal(choose(r, 0), true)
        return r
      }
    }
    return null
  }
  let normalNext: Run | null = null, hardNext: Run | null = null
  for (let seed = 1; seed <= 40 && (!normalNext || !hardNext); seed++) {
    if (!normalNext) normalNext = clearRoom0(seed, 'normal')
    if (!hardNext) hardNext = clearRoom0(seed, 'hard')
  }
  assert.ok(normalNext && hardNext)
  assert.equal(normalNext!.room, 1); assert.equal(hardNext!.room, 1)
  assert.equal(normalNext!.actors[0].hp, 10 + 30)
  assert.equal(hardNext!.actors[0].hp, 10 + 25)
  assert.equal(hardNext!.actors[1].maxHp, Math.round(monsters.find(m => m.id === rooms[1].spawns[0].monster)!.hp * ruleOf('hard').enemyHp))
})

test('MODE-02 无尽模式：四房循环、独立轮次、强化池耗尽与数值上限，10 轮无死循环或空选项', () => {
  const normal = createRun(2)
  assert.equal(normal.endless, false); assert.equal(normal.cycle, 0)
  const endless = createRun(3, 'knight', 'default', 'normal', true)
  assert.equal(endless.endless, true); assert.equal(endless.cycle, 0)
  assert.deepEqual(restore(save(endless)), endless)

  // 旧档缺省 normal 非无尽；游戏内标准模式仍按原规则通关（既有测试覆盖），无尽模式不会进入 won。
  const legacy = JSON.parse(save(normal)); delete legacy.endless; delete legacy.cycle
  const legacyRestored = restore(JSON.stringify(legacy))
  assert.equal(legacyRestored.endless, false); assert.equal(legacyRestored.cycle, 0)
  assert.equal(legacyRestored.rule, 'normal')

  // 轮次成长与数值上限：前 10 轮每轮递增，之后加速，到第 40 轮封顶后保持不变。
  const probe = createRun(3, 'knight', 'default', 'normal', true, CLASSIC_PLAN, 3)
  const def = monsters.find(m => m.id === rooms[0].spawns[0].monster)!
  const base = derivedStats(probe, 1)
  probe.cycle = 1; const step1 = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.softCap; const soft = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.softCap + 1; const late = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.cycleCap; const capped = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.cycleCap + 40; const beyond = derivedStats(probe, 1)
  assert.ok(step1.maxHp > base.maxHp && step1.atk > base.atk)
  assert.equal(soft.maxHp, Math.round(def.hp * ruleOf('normal').enemyHp * 2), '第 10 轮为规则基础生命的 2.0×')
  assert.ok(late.maxHp > soft.maxHp && late.atk > soft.atk, '封顶后继续加速成长')
  assert.ok(capped.maxHp > late.maxHp)
  assert.deepEqual(beyond, capped)
  assert.equal(capped.maxHp, Math.round(def.hp * ruleOf('normal').enemyHp * ENDLESS_LIMITS.enemyHpMax))
  assert.equal(capped.atk, Math.round(def.atk * ruleOf('normal').enemyAtk * ENDLESS_LIMITS.enemyAtkMax))
  const normalProbe = createRun(3); normalProbe.cycle = 50
  assert.deepEqual(derivedStats(normalProbe, 1), derivedStats(createRun(3), 1))

  // 旧版无尽（ruleset 2）保持 E15 之前的余烬成长路径：种子 1 自动选首项可连续 10 轮，
  // 每轮 4 房循环、选卡 1–3 张、标准强化与 15 层余烬最终合计 26 件；新无尽另由 E15 用例覆盖。
  const run = createRun(1, 'knight', 'default', 'normal', true, undefined, 2); start(run)
  let guard = 0, picks = 0, bought = 0, minChoices = 4, maxChoices = 0, saved = 0, firstChoiceJson = ''
  const cycles = new Set<number>()
  while (run.cycle < 10 && run.phase !== 'lost' && guard++ < 2000000) {
    step(run)
    if (run.phase === 'event') assert.equal(eventSkip(run), true)
    if (run.phase === 'shop') { const before = run.upgrades.length; shop(run); bought += run.upgrades.length - before }
    if (run.phase === 'choice') {
      minChoices = Math.min(minChoices, run.choices.length); maxChoices = Math.max(maxChoices, run.choices.length)
      assert.ok(run.choices.length >= 1 && run.choices.length <= 3, '选卡数量 1–3')
      assert.equal(new Set(run.choices).size, run.choices.length)
      if (!firstChoiceJson) firstChoiceJson = save(run)
      if (picks % 5 === 0) { assert.deepEqual(restore(save(run)), run); saved++ }
      assert.equal(choose(run, 0), true); picks++
    }
    cycles.add(run.cycle)
  }
  assert.equal(run.phase, 'battle'); assert.equal(run.cycle, 10); assert.equal(run.room, 0)
  assert.deepEqual(restore(save(run)), run)
  assert.ok(saved > 0 && minChoices >= 1 && maxChoices <= 3)
  assert.ok(minChoices < 3, '强化池耗尽前应出现不足三张的补位选卡')
  assert.equal(picks + bought, 26, '11 项标准强化 + 15 层余烬增益共 26 次，选卡与商店购买合计')
  assert.equal(run.upgrades.length, 26)
  assert.ok(picks < 40, '池耗尽且增益封顶后剩余房间应无选卡自动进入下一房')
  for (const r of rewards) assert.equal(run.upgrades.filter(id => id === r.id).length, 1)
  for (const b of boons) assert.equal(run.upgrades.filter(id => id === b.id).length, boonCaps[b.id])
  assert.ok(cycles.has(0) && cycles.has(9))

  // 存档校验负例：空选项、超上限增益、标准模式混入余烬增益均被拒绝。
  const empty = JSON.parse(firstChoiceJson); empty.choices = []; assert.throws(() => restore(JSON.stringify(empty)), /无效存档/)
  const over = JSON.parse(save(run)); over.upgrades.push('ember-edge'); assert.throws(() => restore(JSON.stringify(over)), /无效存档/)
  const stdRun = createRun(2); start(stdRun)
  let g2 = 0
  while (stdRun.phase !== 'choice' && g2++ < 30000) { step(stdRun); if (stdRun.phase === 'event') eventSkip(stdRun) }
  assert.equal(stdRun.phase, 'choice')
  const mixed = JSON.parse(save(stdRun)); mixed.choices[0] = 'ember-edge'; assert.throws(() => restore(JSON.stringify(mixed)), /无效存档/)
  const badCycle = JSON.parse(save(normal)); badCycle.cycle = 2; assert.throws(() => restore(JSON.stringify(badCycle)), /无效存档/)
})

test('EVENT-01 随机泉水：旧规则保留独立事件阶段，有种子抽取、购买/跳过与读档不重抽', () => {
  // E11 起新规则清场直接选卡并把幽泉折算进商店药剂；旧规则仍保留 event 阶段至结束。
  const toEvent = (seed: number) => {
    const r = createRun(seed, 'knight', 'default', 'normal', false, undefined, 1); start(r)
    let guard = 0
    while (r.phase !== 'event' && r.phase !== 'won' && r.phase !== 'lost' && r.time < 180 && guard++ < 100000) {
      step(r); if (r.phase === 'shop') shop(r); if (r.choices.length) choose(r, 0)
    }
    return r
  }
  const run = toEvent(8)
  assert.equal(run.phase, 'event'); assert.equal(run.event, 'spring')
  assert.equal(events[0].id, 'spring'); assert.equal(events[0].cost, 15); assert.equal(events[0].heal, 40)

  const saved = save(run), loaded = restore(saved)
  assert.deepEqual(loaded, run); assert.deepEqual(step(loaded), [])
  assert.equal(eventBuy(loaded), true) // enough gold; leaves event for choice
  assert.equal(loaded.phase, 'choice'); assert.equal(loaded.event, null)

  const poor = restore(saved); poor.gold = 0
  assert.equal(eventBuy(poor), false); assert.equal(poor.phase, 'event')
  assert.equal(eventSkip(poor), true); assert.equal(poor.phase, 'choice'); assert.equal(poor.event, null); assert.equal(poor.choices.length, 3)

  const rich = restore(saved); rich.gold = 50; rich.actors[0].hp = 10
  assert.equal(eventBuy(rich), true); assert.equal(rich.gold, 35); assert.equal(rich.actors[0].hp, 50); assert.equal(rich.phase, 'choice')
  const cap = restore(saved); cap.gold = 50; cap.actors[0].hp = cap.actors[0].maxHp - 5
  eventBuy(cap); assert.equal(cap.actors[0].hp, cap.actors[0].maxHp)

  const a = restore(saved), b = restore(saved); assert.equal(eventSkip(a), true); assert.equal(eventSkip(b), true)
  assert.deepEqual(a.choices, b.choices)
  assert.deepEqual(toEvent(8), run)

  const bad = JSON.parse(saved); bad.event = 'nope'; assert.throws(() => restore(JSON.stringify(bad)), /无效存档/)
  const bad2 = JSON.parse(saved); bad2.event = null; assert.throws(() => restore(JSON.stringify(bad2)), /无效存档/)
  const bad3 = JSON.parse(saved); bad3.phase = 'battle'; assert.throws(() => restore(JSON.stringify(bad3)), /无效存档/)
  let n = 0
  for (let seed = 1; seed <= 120; seed++) if (toEvent(seed).phase === 'event') n++
  assert.ok(n > 0 && n < 120)
})

test('ENDLESS-03 旧版无尽存档迁移：第 10 轮之后的旧曲线存档按比例换算到当前曲线', () => {
  const perCycle = (run: Run) => run.plan.reduce((n, i) => n + rooms[i].spawns.length, 0)
  // 该用例手工改写旧无尽轮次/阶段来核对数值迁移；E16 起新无尽需要轮换状态，故固定在 ruleset 3。
  const fresh = createRun(3, 'knight', 'default', 'normal', true, undefined, 3)
  fresh.room = SLOTS - 1; fresh.cycle = 11; fresh.phase = 'choice'; fresh.choices = ['blade']
  fresh.visitShop = false
  assert.equal(choose(fresh, 0), true)
  assert.equal(fresh.cycle, 12); assert.equal(fresh.room, 0); assert.equal(fresh.phase, 'battle')
  fresh.kills = 12 * perCycle(fresh)
  const toLegacy = (run: Run) => {
    const legacy = JSON.parse(save(run))
    for (const a of legacy.actors.slice(1)) {
      const def = monsters.find(m => m.id === rooms[legacy.plan[legacy.room]].spawns[a.id - 1].monster)!
      const [hp, atk] = LEGACY_BASE[def.id]
      const maxHp = Math.round(hp * 2)
      a.hp = Math.round(a.hp * maxHp / a.maxHp); a.maxHp = maxHp; a.atk = Math.round(atk * 1.8)
    }
    return legacy
  }

  // 满血旧档：迁移后与新曲线开局完全一致，下一步结算也一致。
  const migrated = restore(JSON.stringify(toLegacy(fresh)))
  assert.deepEqual(migrated, fresh)
  assert.deepEqual(step(migrated), step(fresh))

  // 受伤旧档：生命按比例换算，误差不超过 1。
  const hurt = restore(save(fresh))
  for (const a of hurt.actors.slice(1)) a.hp = Math.floor(a.maxHp * 0.37)
  const hurtLegacy = toLegacy(hurt)
  const healed = restore(JSON.stringify(hurtLegacy))
  healed.actors.slice(1).forEach((a, i) => {
    assert.equal(a.maxHp, hurt.actors[i + 1].maxHp); assert.equal(a.atk, hurt.actors[i + 1].atk)
    assert.ok(Math.abs(a.hp - hurt.actors[i + 1].hp) <= 1, '生命换算误差')
  })

  // 数值既不符合旧曲线也不符合当前曲线的存档仍然被拒绝；第 10 轮及以内的存档不迁移。
  const forged = JSON.parse(save(fresh)); forged.actors[1].maxHp += 1
  assert.throws(() => restore(JSON.stringify(forged)), /无效存档/)
  const early = createRun(3, 'knight', 'default', 'normal', true, undefined, 3)
  early.room = SLOTS - 1; early.cycle = 8; early.phase = 'choice'; early.choices = ['blade']
  early.visitShop = false
  assert.equal(choose(early, 0), true)
  assert.equal(early.cycle, 9)
  early.kills = 9 * perCycle(early)
  assert.deepEqual(restore(save(early)), early)
  const earlyForged = JSON.parse(save(early)); earlyForged.actors[1].maxHp += 1
  assert.throws(() => restore(JSON.stringify(earlyForged)), /无效存档/)
})

test('S2A-01 旧版祭司、困难档与无尽存档迁移：按旧公式保存的属性换算到当前公式', () => {
  const perCycle = (run: Run) => run.plan.reduce((n, i) => n + rooms[i].spawns.length, 0)
  const toLegacy = (run: Run, hpK: number, atkK: number) => {
    for (const a of run.actors.slice(1)) {
      const def = monsters.find(m => m.id === rooms[run.plan[run.room]].spawns[a.id - 1].monster)!
      const [hp, atk] = LEGACY_BASE[def.id]
      const maxHp = Math.round(hp * hpK)
      a.hp = Math.round(a.hp * maxHp / a.maxHp); a.maxHp = maxHp; a.atk = Math.round(atk * atkK)
    }
  }

  // 祭司：旧版基础生命 125，迁移后与当前开局完全一致。
  const priest = createRun(3, 'priest'); start(priest)
  priest.actors[0].maxHp -= 3; priest.actors[0].hp -= 3
  const priestNow = createRun(3, 'priest'); start(priestNow)
  assert.deepEqual(restore(save(priest)), priestNow)

  // 困难规则：旧版敌人 +15%/+10%。
  const hard = createRun(2, 'knight', 'default', 'hard'); start(hard)
  toLegacy(hard, 1.15, 1.1)
  const hardNow = createRun(2, 'knight', 'default', 'hard'); start(hardNow)
  assert.deepEqual(restore(save(hard)), hardNow)

  // 困难档在再平衡后还用过 +5%/+5% 与 +4%/+4%：这两档的旧档同样迁移到当前数值。
  for (const [hpK, atkK] of [[1.05, 1.05], [1.04, 1.04]]) {
    const mid = createRun(2, 'knight', 'default', 'hard'); start(mid)
    toLegacy(mid, hpK, atkK)
    assert.deepEqual(restore(save(mid)), hardNow)
  }

  // 困难 + 无尽第 12 轮：旧规则倍率 × 旧封顶曲线。
  // 同上：手工构造旧无尽终局，使用冻结的 ruleset 3 往返。
  const both = createRun(2, 'knight', 'default', 'hard', true, undefined, 3)
  both.room = SLOTS - 1; both.cycle = 11; both.phase = 'choice'; both.choices = ['blade']
  both.visitShop = false
  assert.equal(choose(both, 0), true)
  both.kills = 12 * perCycle(both)
  const bothNow = restore(save(both))
  toLegacy(both, 1.15 * 2, 1.1 * 1.8)
  assert.deepEqual(restore(save(both)), bothNow)

  // 数值既不符合旧公式也不符合当前公式的存档仍然被拒绝；当前存档往返不变。
  const forged = createRun(2, 'knight', 'default', 'hard'); start(forged)
  forged.actors[1].maxHp += 1
  assert.throws(() => restore(save(forged)), /无效存档/)
  assert.deepEqual(restore(save(hardNow)), hardNow)
})



test('E04 命中结果与反馈分流：凝胶普攻不触发重击，首领普攻/落空/全盾/反杀/致死各自归类',()=>{
  const ev=(patch:Partial<HitResultEvent>):HitResultEvent=>({type:'hit-result',source:1,target:0,move:'basic',outcome:'hit',damage:12,absorbed:0,hpLoss:12,crit:false,...patch})
  const gel=hitFeedback(ev({}),false)
  assert.equal(gel.sound,'hurt');assert.equal(gel.shove,0);assert.equal(gel.shake,0);assert.equal(gel.flash,1)
  const bossBasic=hitFeedback(ev({}),true)
  assert.equal(bossBasic.sound,'hurt');assert.ok(bossBasic.shove>0&&bossBasic.shove<0.58);assert.ok(bossBasic.shake>0&&bossBasic.shake<0.12)
  const slam=hitFeedback(ev({move:'slam',damage:45,hpLoss:45}),true)
  assert.equal(slam.sound,'slam');assert.ok(slam.shove>=0.5&&slam.shake>bossBasic.shake)
  assert.deepEqual(hitFeedback(ev({outcome:'miss',damage:0,hpLoss:0}),true),{flash:0,shove:0,shake:0,sound:null,glow:'warm'})
  const blocked=hitFeedback(ev({outcome:'blocked',damage:24,absorbed:24,hpLoss:0}),true)
  assert.deepEqual(blocked,{flash:0.35,shove:0,shake:0,sound:null,glow:'ward'})
  const retal=hitFeedback(ev({source:0,target:1,move:'retaliate',outcome:'lethal',damage:18,absorbed:0,hpLoss:18}),false)
  assert.equal(retal.sound,null);assert.equal(retal.flash,0.6);assert.ok(retal.shove>0&&retal.shake>0)
  const lethal=hitFeedback(ev({source:0,target:1,move:'basic',outcome:'lethal',damage:20,absorbed:0,hpLoss:20,crit:false}),false)
  assert.equal(lethal.sound,null);assert.equal(lethal.flash,0.45);assert.equal(lethal.glow,'warm')
  const counter=hitFeedback(ev({source:0,target:1,move:'counter',damage:12,hpLoss:12}),true)
  assert.equal(counter.flash,0.75);assert.equal(counter.glow,'gold');assert.equal(counter.sound,null);assert.ok(counter.shove>0)
  // 英雄打敌人按招式分层：普攻 < 技能 < 暴击；暴击金色。
  const basic=hitFeedback(ev({source:0,target:1,damage:14,hpLoss:14}),false)
  const skill=hitFeedback(ev({source:0,target:1,move:'cleave',damage:22,hpLoss:22}),false)
  const crit=hitFeedback(ev({source:0,target:1,damage:28,hpLoss:28,crit:true}),false)
  assert.ok(basic.flash<skill.flash&&skill.flash<crit.flash);assert.equal(basic.glow,'warm');assert.equal(crit.glow,'gold');assert.equal(crit.sound,'crit')
  assert.equal(gel.glow,'hurt');assert.equal(slam.glow,'hurt')

  const inRoom=(monster:string,x:number,z:number,fn:(run:Run)=>unknown)=>{
    const old=rooms[0].spawns
    rooms[0].spawns=[{monster,x,z}]
    try{
      const r=createRun(2,'knight','default','normal',false,CLASSIC_PLAN);start(r)
      fn(r);return true
    }finally{rooms[0].spawns=old}
  }
  const collect=(r:Run,frames:number,stop?:(ev:GameEvent[])=>boolean)=>{
    const out:GameEvent[]=[]
    for(let i=0;i<frames;i++){const e=step(r);out.push(...e);if(stop?.(e))break}
    return out
  }

  // 凝胶普攻：结果为普通命中，反馈只有受击音/闪白；不出现重击击退与强震。
  const gelRun=inRoom('gel',-0.3,2.07,r=>{
    r.auto=false;r.actors[0].atk=1;r.actors[0].maxHp=500;r.actors[0].hp=500
    const events=collect(r,240,ev=>ev.some(e=>e.type==='hit-result'&&e.source===1&&e.target===0&&e.move==='basic'))
    const hit=events.find(e=>e.type==='hit-result'&&e.source===1&&e.target===0&&e.move==='basic') as HitResultEvent
    assert.ok(hit)
    assert.equal(r.actors[1].model,'slime')
    assert.ok(hit.damage>=1);assert.equal(hit.damage,hit.absorbed+hit.hpLoss)
    const fb=hitFeedback(hit,false)
    assert.equal(fb.sound,'hurt');assert.equal(fb.shove,0);assert.equal(fb.shake,0)
  })
  assert.ok(gelRun)

  // 首领普攻：与凝胶普攻区分，有轻度击退与震动，但音效仍是受击而非重锤。
  const bossBasicRun=inRoom('forge',0.4,2.07,r=>{
    r.auto=false;r.actors[0].cooldown=999;r.actors[0].maxHp=5000;r.actors[0].hp=5000
    r.actors[1].turns=1
    const events=collect(r,400,ev=>ev.some(e=>e.type==='hit-result'&&e.source===1&&e.move==='basic'))
    const hit=events.find(e=>e.type==='hit-result'&&e.source===1&&e.move==='basic') as HitResultEvent
    assert.ok(hit);assert.equal(hit.target,0)
    const fb=hitFeedback(hit,true)
    assert.equal(fb.sound,'hurt');assert.ok(fb.shove>0&&fb.shake>0)
  })
  assert.ok(bossBasicRun)

  // 首领普攻落空：在 IMPACT 前离开范围，结果标为 miss，反馈静默。
  const missRun=inRoom('forge',0.4,2.07,r=>{
    r.auto=false;r.actors[0].cooldown=999;r.actors[0].maxHp=5000;r.actors[0].hp=5000
    r.actors[1].turns=1
    let sawAction=false
    const events:GameEvent[]=[]
    for(let i=0;i<400;i++){
      const ev=step(r);events.push(...ev)
      if(r.actors[1].action==='basic'&&!sawAction){sawAction=true;r.actors[0].x=-3.8;r.actors[0].z=-3.8}
      if(ev.some(e=>e.type==='hit-result'&&e.source===1&&e.move==='basic'))break
    }
    assert.ok(sawAction)
    const hit=events.find(e=>e.type==='hit-result'&&e.source===1&&e.move==='basic') as HitResultEvent
    assert.ok(hit);assert.equal(hit.outcome,'miss');assert.equal(hit.damage,0);assert.equal(hit.hpLoss,0)
    assert.equal(r.actors[0].hp,5000)
    assert.deepEqual(hitFeedback(hit,true),{flash:0,shove:0,shake:0,sound:null,glow:'warm'})
  })
  assert.ok(missRun)

  // 蓄力落空：离开预警圈后 miss，原范围外不受伤；一次蓄力只产生一条结果。
  const slamMiss=inRoom('forge',0,0,r=>{
    r.auto=false;r.actors[0].cooldown=999;r.actors[0].maxHp=5000;r.actors[0].hp=5000
    r.actors[0].x=0.5;r.actors[0].z=0
    const events:GameEvent[]=[]
    let moved=false
    for(let i=0;i<200;i++){
      const ev=step(r);events.push(...ev)
      if(r.actors[1].action==='slam'&&!moved){moved=true;r.actors[0].x=-3.8;r.actors[0].z=-3.8}
      if(events.some(e=>e.type==='hit-result'&&e.move==='slam'))break
    }
    const results=events.filter(e=>e.type==='hit-result'&&e.move==='slam') as HitResultEvent[]
    assert.equal(results.length,1);assert.equal(results[0].outcome,'miss');assert.equal(r.actors[0].hp,5000)
  })
  assert.ok(slamMiss)

  // 全盾：护盾全吸收记为 blocked，生命不变、不触发受击音/击退。
  const shieldRun=inRoom('bones',-0.3,2.07,r=>{
    r.auto=false;r.actors[0].cooldown=999;r.actors[0].shield=500;r.actors[0].maxHp=5000;r.actors[0].hp=5000
    const events=collect(r,260,ev=>ev.some(e=>e.type==='hit-result'&&e.source===1))
    const hit=events.find(e=>e.type==='hit-result'&&e.source===1&&e.target===0) as HitResultEvent
    assert.ok(hit);assert.equal(hit.outcome,'blocked');assert.equal(hit.absorbed,hit.damage);assert.equal(hit.hpLoss,0)
    assert.equal(r.actors[0].hp,5000);assert.equal(r.actors[0].shield,500-hit.damage)
    assert.deepEqual(hitFeedback(hit,false),{flash:0.35,shove:0,shake:0,sound:null,glow:'ward'})
  })
  assert.ok(shieldRun)

  // 反杀：盾反单独一条结果，先结算主攻击再结算反伤致死；击杀赏金正常。
  const retalRun=inRoom('bones',-0.3,2.07,r=>{
    r.auto=false;r.actors[0].cooldown=999;r.actors[0].shield=500;r.actors[0].maxHp=5000;r.actors[0].hp=5000
    r.upgrades=['amber'];r.actors[1].hp=1
    const events=collect(r,260,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='retaliate'))
    const main=events.find(e=>e.type==='hit-result'&&e.move==='basic'&&e.source===1) as HitResultEvent
    const retal=events.find(e=>e.type==='hit-result'&&e.move==='retaliate') as HitResultEvent
    assert.ok(main&&retal);assert.equal(main.target,0);assert.equal(main.outcome,'blocked')
    assert.equal(retal.source,0);assert.equal(retal.target,1);assert.equal(retal.outcome,'lethal');assert.equal(retal.hpLoss,1)
    assert.equal(r.actors[1].hp,0);assert.equal(r.kills,1);assert.ok(r.gold>0)
    assert.ok(events.indexOf(main)<events.indexOf(retal))
  })
  assert.ok(retalRun)

  // 致死：英雄被击杀标为 lethal；另一侧普通攻击击杀小怪也标 lethal。
  const deathRun=inRoom('bones',-0.3,2.07,r=>{
    r.auto=false;r.actors[0].cooldown=999;r.actors[0].maxHp=5000;r.actors[0].hp=1;r.actors[0].def=0
    const events=collect(r,260,ev=>ev.some(e=>e.type==='hit-result'&&e.target===0))
    const hit=events.find(e=>e.type==='hit-result'&&e.target===0) as HitResultEvent
    assert.ok(hit);assert.equal(hit.outcome,'lethal');assert.equal(hit.hpLoss,1);assert.equal(r.actors[0].hp,0)
  })
  assert.ok(deathRun)
  const killRun=inRoom('gel',-0.3,2.07,r=>{
    r.auto=false;r.actors[1].hp=1
    const events=collect(r,160,ev=>ev.some(e=>e.type==='hit-result'&&e.target===1&&e.source===0))
    const hit=events.find(e=>e.type==='hit-result'&&e.target===1&&e.source===0) as HitResultEvent
    assert.ok(hit);assert.equal(hit.outcome,'lethal');assert.equal(r.actors[1].hp,0)
  })
  assert.ok(killRun)

  // 一次蓄力跨越多个固定步只结算一条命中结果；旧局前摇摘要由 continuity 继续锁定。
  const once=inRoom('forge',0,0,once=>{
    once.auto=false
    const hero=once.actors[0],boss=once.actors[1]
    hero.maxHp=5000;hero.hp=5000;hero.x=0.5;hero.z=0;boss.x=0;boss.z=0
    const slamEvents=collect(once,160,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'))
    assert.equal(slamEvents.filter(e=>e.type==='hit-result'&&e.move==='slam').length,1)
  })
  assert.ok(once)
})

test('E06 接招机制：锻王首锤半伤反击、留招狂暴零伤、落空保留、盾反先杀与致死分流',()=>{
  const forgeRoom=(ruleset:1|2,fn:(r:Run)=>void)=>{
    const old=rooms[0].spawns
    rooms[0].spawns=[{monster:'forge',x:0,z:0}]
    try{
      const r=createRun(2,'knight','default','normal',false,CLASSIC_PLAN,ruleset);start(r);r.auto=false
      const h=r.actors[0],b=r.actors[1]
      h.x=0.5;h.z=0;h.maxHp=5000;h.hp=5000;h.def=3;h.crit=0;h.cooldown=999;h.action='';h.progress=0;h.motion='idle';h.shield=0
      b.x=0;b.z=0;b.action='';b.progress=0;b.cooldown=0;b.turns=0;b.motion='idle';b.hp=b.maxHp
      fn(r);return true
    }finally{rooms[0].spawns=old}
  }
  const until=(r:Run,stop:(events:GameEvent[])=>boolean,max=1200)=>{
    const events:GameEvent[]=[]
    for(let i=0;i<max;i++){
      const ev=step(r);events.push(...ev)
      if(stop(ev))return events
    }
    throw new Error('未到达预期事件')
  }
  const hits=(events:GameEvent[],pred:(e:HitResultEvent)=>boolean)=>events.filter((e):e is HitResultEvent=>e.type==='hit-result'&&pred(e))

  // 首锤接招：半伤 26（51/2 向上取整）、非暴击反击 12、无吸血/额外随机；后摇照走。
  const parry=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=4500;h.crit=1;h.cooldown=999
    r.upgrades=['bloodedge','blood','echo']
    const start=step(r)
    assert.equal(b.action,'slam');assert.equal(b.duration,2.32)
    assert.equal(r.guard!.lock,'parry');assert.equal(r.guard!.used,false)
    const warn=start.find(e=>e.type==='fx'&&e.fx==='warning')
    assert.ok(warn&&warn.type==='fx'&&warn.fx==='warning')
    assert.equal(warn.radius,1.65)
    const rngBefore=r.rng
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const slam=hits(events,e=>e.move==='slam'&&e.source===1&&e.target===0)
    assert.equal(slam.length,1)
    assert.equal(slam[0].tactic,'parry');assert.equal(slam[0].outcome,'hit');assert.equal(slam[0].damage,26)
    assert.equal(slam[0].absorbed,0);assert.equal(slam[0].hpLoss,26);assert.equal(slam[0].crit,false)
    const counters=hits(events,e=>e.move==='counter')
    assert.equal(counters.length,1)
    assert.equal(counters[0].source,0);assert.equal(counters[0].target,1);assert.equal(counters[0].outcome,'hit')
    assert.equal(counters[0].damage,12);assert.equal(counters[0].hpLoss,12);assert.equal(counters[0].crit,false)
    assert.equal(r.rng,rngBefore,'接招反击不消耗随机数')
    assert.equal(h.hp,4500-26,'反击不吸血')
    assert.equal(b.hp,b.maxHp-12);assert.equal(b.maxHp,681)
    assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
    assert.ok(events.some(e=>e.type==='text'&&e.text==='接首招'))
    const rebound=events.find(e=>e.type==='fx'&&e.fx==='rebound')
    assert.ok(rebound&&rebound.type==='fx'&&rebound.from.x===h.x&&rebound.from.z===h.z&&rebound.to.x===b.x&&rebound.to.z===b.z,'反向落锤应从英雄打回锻王脚下')
    assert.ok(events.some(e=>e.type==='fx'&&e.fx==='ward'&&e.tint==='ward')&&!events.some(e=>e.type==='fx'&&e.fx==='fire'),'被接下的重锤不在英雄脚下炸开')
    assert.equal(b.action,'slam','命中后后摇继续')
    // 后摇结束后进入正常冷却，再下一锤不再减伤也不再反击。
    let ended=false
    for(let i=0;i<140;i++){step(r);if((b.action as string)===''){ended=true;break}}
    assert.ok(ended)
    assert.ok(Math.abs(b.cooldown-1.0)<0.02)
    const second=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'&&e.source===1),600)
    const secondHit=hits(second,e=>e.move==='slam'&&e.source===1)[0]
    assert.equal(secondHit.tactic,undefined);assert.equal(secondHit.damage,51);assert.equal(secondHit.hpLoss,51)
    assert.equal(hits(second,e=>e.move==='counter').length,0,'机会已用，连续第二锤只承伤')
    assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
  })
  assert.ok(parry)

  // 留招给狂暴：转阶段后固定首招重锤被零伤截断，护盾保留，无还击。
  const reserve=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    assert.equal(setGuardPlan(r,'second'),true)
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0;h.shield=24
    b.hp=Math.floor(b.maxHp*0.5)
    const opening=step(r)
    assert.equal(r.bossPhase,2)
    assert.equal(r.guard!.phase2Start,true)
    assert.equal(b.action,'slam');assert.equal(b.duration,1.82)
    assert.equal(r.guard!.lock,'reserve')
    assert.ok(opening.some(e=>e.type==='text'&&e.text==='熔心暴怒'))
    assert.ok(opening.some(e=>e.type==='fx'&&e.fx==='warning'&&e.type==='fx'&&e.radius===2.18))
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const neg=hits(events,e=>e.move==='slam')[0]
    assert.equal(neg.tactic,'reserve');assert.equal(neg.outcome,'negated');assert.equal(neg.damage,61)
    assert.equal(neg.absorbed,0);assert.equal(neg.hpLoss,0);assert.equal(neg.crit,false)
    assert.equal(h.hp,5000);assert.equal(h.shield,24,'留招免伤保留护盾')
    assert.equal(b.hp,Math.floor(b.maxHp*0.5))
    assert.equal(hits(events,e=>e.move==='counter').length,0,'留招不还击')
    assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
    assert.ok(events.some(e=>e.type==='text'&&e.text==='留招截下'))
    assert.ok(events.some(e=>e.type==='fx'&&e.fx==='ward'&&e.tint==='guard')&&!events.some(e=>e.type==='fx'&&(e.fx==='fire'||e.fx==='shock')),'留招截下的重击不炸开，只显示护幕')
    let ended=false
    for(let i=0;i<120;i++){step(r);if((b.action as string)===''){ended=true;break}}
    assert.ok(ended);assert.ok(Math.abs(b.cooldown-0.62)<0.02,'二阶段后摇倍率照走')
    // 第二记狂暴重锤不再截断，正常承伤。
    const next=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'&&e.source===1),600)
    const full=hits(next,e=>e.move==='slam'&&e.source===1)[0]
    assert.equal(full.tactic,undefined);assert.equal(full.outcome,'hit');assert.equal(full.damage,61);assert.equal(full.hpLoss,61)
    assert.equal(hits(next,e=>e.move==='counter').length,0)
  })
  assert.ok(reserve)

  // 留招只在二阶段：一阶段首锤照常命中；预警中跨半血不改预警形状，转阶段等当前动作结束。
  const cross=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    assert.equal(setGuardPlan(r,'second'),true)
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0
    b.hp=Math.ceil(b.maxHp*0.5)+20
    const warn=step(r)
    assert.equal(r.bossPhase,1);assert.equal(b.action,'slam');assert.equal(b.duration,2.32)
    assert.equal(r.guard!.lock,null,'留招不在一阶段锁定')
    const warning=warn.find(e=>e.type==='fx'&&e.fx==='warning')
    assert.ok(warning&&warning.type==='fx'&&warning.fx==='warning');assert.equal(warning.radius,1.65)
    b.hp=Math.floor(b.maxHp*0.5)
    const impactEvents=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    assert.equal(r.bossPhase,1,'预警跨半血不中途转阶段')
    const firstHit=hits(impactEvents,e=>e.move==='slam')[0]
    assert.equal(firstHit.tactic,undefined);assert.equal(firstHit.damage,51)
    assert.equal(r.guard!.used,false)
    assert.ok(impactEvents.some(e=>e.type==='fx'&&e.fx==='fire'&&e.radius===1.65),'原预警半径不变')
    let phase2Warn=false
    for(let i=0;i<300;i++){
      step(r)
      if((r.bossPhase as number)===2&&b.action==='slam'&&r.guard!.lock==='reserve'){phase2Warn=true;break}
    }
    assert.ok(phase2Warn)
    assert.equal(b.duration,1.82);assert.equal(r.guard!.phase2Start,true)
    const openEvents=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'&&e.source===1),200)
    const openHit=hits(openEvents,e=>e.move==='slam'&&e.source===1)[0]
    assert.equal(openHit.tactic,'reserve');assert.equal(openHit.outcome,'negated');assert.equal(r.guard!.used,true)
  })
  assert.ok(cross)

  // 接首招落空：释放锁定，机会保留；下一锤重新锁定并接住。
  const missKeep=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0
    step(r)
    assert.equal(r.guard!.lock,'parry')
    h.x=-3.8;h.z=-3.8
    const missed=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const m=hits(missed,e=>e.move==='slam')[0]
    assert.equal(m.outcome,'miss');assert.equal(r.guard!.lock,null);assert.equal(r.guard!.used,false)
    assert.equal(h.hp,5000)
    assert.ok(missed.some(e=>e.type==='text'&&e.text==='接招落空'))
    h.x=0.5;h.z=0
    let sawLock=false
    for(let i=0;i<600;i++){
      step(r)
      if(b.action==='slam'&&r.guard!.lock==='parry'){sawLock=true;break}
    }
    assert.ok(sawLock,'落空后下一次预警重新锁定')
    const caught=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const hit=hits(caught,e=>e.move==='slam')[0]
    assert.equal(hit.tactic,'parry');assert.equal(hit.outcome,'hit');assert.equal(r.guard!.used,true)
  })
  assert.ok(missKeep)

  // 留招落空：同样释放锁定并保留机会，下一记有效重击被截断。
  const reserveMiss=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    setGuardPlan(r,'second')
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0
    b.hp=Math.floor(b.maxHp*0.5)
    step(r)
    assert.equal(r.guard!.lock,'reserve')
    h.x=-3.8;h.z=-3.8
    const missed=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    assert.equal(hits(missed,e=>e.move==='slam')[0].outcome,'miss')
    assert.equal(r.guard!.lock,null);assert.equal(r.guard!.used,false)
    assert.ok(missed.some(e=>e.type==='text'&&e.text==='留招落空'))
    h.x=0.5;h.z=0
    let sawLock=false
    for(let i=0;i<700;i++){
      step(r)
      if(b.action==='slam'&&r.guard!.lock==='reserve'){sawLock=true;break}
    }
    assert.ok(sawLock)
    const hpBefore=h.hp,shieldBefore=h.shield
    const caught=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const hit=hits(caught,e=>e.move==='slam')[0]
    assert.equal(hit.tactic,'reserve');assert.equal(hit.outcome,'negated');assert.equal(r.guard!.used,true)
    assert.equal(h.shield,shieldBefore);assert.equal(h.hp,hpBefore)
  })
  assert.ok(reserveMiss)

  // 盾反先杀：接招半伤被盾吸收后反伤击杀锻王，不再追加反击。
  const retaliateKill=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    r.upgrades=['amber']
    h.maxHp=5000;h.hp=5000;h.crit=0;h.shield=100;h.cooldown=999
    b.hp=1
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const main=hits(events,e=>e.move==='slam')[0]
    const retal=hits(events,e=>e.move==='retaliate')[0]
    assert.equal(main.tactic,'parry');assert.equal(main.damage,31);assert.equal(main.absorbed,31);assert.equal(main.outcome,'blocked')
    assert.ok(retal);assert.equal(retal.source,0);assert.equal(retal.target,1);assert.equal(retal.outcome,'lethal');assert.equal(retal.damage,47)
    assert.equal(h.shield,69);assert.equal(b.hp,0)
    assert.equal(hits(events,e=>e.move==='counter').length,0,'盾反先杀后不再反击')
    assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
    assert.equal(r.kills,1)
  })
  assert.ok(retaliateKill)

  // 同帧/提前击杀：预警中英雄先击杀锻王，不触发重击；锁定清理干净。
  const beforeImpactKill=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=5000;h.crit=0;h.cooldown=0
    // 英雄本帧开始普攻，锻王进入蓄力；随后把锻王压到 1 血，让普攻先命中。
    step(r)
    assert.equal(r.guard!.lock,'parry')
    b.hp=1
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.source===0&&e.target===1&&e.outcome==='lethal'),160)
    assert.equal(b.hp,0);assert.equal(r.clearedAt!==null,true)
    assert.equal(r.guard!.lock,null);assert.equal(r.guard!.used,false)
    assert.equal(hits(events,e=>e.move==='counter').length,0)
    assert.equal(hits(events,e=>e.move==='slam').length,0)
  })
  assert.ok(beforeImpactKill)

  // 接招反击同帧击杀残血锻王：结果 lethal，后摇与锁定正常收尾。
  const counterKill=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=5000;h.crit=0;h.cooldown=999
    b.hp=10
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='counter'),200)
    const parryHit=hits(events,e=>e.move==='slam')[0]
    const counter=hits(events,e=>e.move==='counter')[0]
    assert.equal(parryHit.tactic,'parry');assert.equal(parryHit.outcome,'hit')
    assert.equal(counter.outcome,'lethal');assert.equal(counter.hpLoss,10);assert.equal(b.hp,0)
    assert.equal(r.clearedAt!==null,true);assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
  })
  assert.ok(counterKill)

  // 早死：预警中英雄已倒下，不结算接招；低血被半伤打死也不反击。
  const earlyDead=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0
    step(r);assert.equal(r.guard!.lock,'parry')
    h.hp=0
    const ev=step(r)
    assert.equal(r.clearedAt!==null,true)
    assert.equal(r.guard!.lock,null);assert.equal(r.guard!.used,false)
    assert.equal(ev.some(e=>e.type==='hit-result'&&e.move==='slam'),false)
    for(let i=0;i<90;i++)for(const e of step(r))assert.equal(e.type==='hit-result'&&e.move==='slam',false)
  })
  assert.ok(earlyDead)
  const parryLethal=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=10;h.cooldown=999;h.crit=0
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const hit=hits(events,e=>e.move==='slam')[0]
    assert.equal(hit.tactic,'parry');assert.equal(hit.outcome,'lethal');assert.equal(hit.hpLoss,10)
    assert.equal(hits(events,e=>e.move==='counter').length,0,'英雄倒下不反击')
    assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
    assert.equal(h.hp,0);assert.equal(r.clearedAt!==null,true)
  })
  assert.ok(parryLethal)

  // 技能队列不受接招影响；命中前一帧排队的技能仍在队列里且冷却未被改写。
  const queued=forgeRoom(2,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0
    step(r);assert.equal(r.guard!.lock,'parry')
    const inc=DT/b.duration
    while(b.progress+inc<IMPACT)step(r)
    // 让英雄保持一个不会在下一帧结束的动作，只验证接招结算不动队列。
    h.action='basic';h.motion='attack';h.duration=5;h.progress=0;h.target=1
    assert.equal(useSkill(r,1),true);assert.equal(r.queued,1)
    const events=step(r)
    assert.ok(hits(events,e=>e.move==='slam').length===1)
    assert.equal(r.queued,1,'接招结算不清空手动技能队列')
    assert.equal(r.cooldowns[1],0)
    assert.equal(r.guard!.used,true)
  })
  assert.ok(queued)

  // 旧规则与无接招配置的锻王不启用：正常全额承伤、不锁定、不反击。
  const legacy=forgeRoom(1,r=>{
    const h=r.actors[0],b=r.actors[1]
    h.maxHp=5000;h.hp=5000;h.cooldown=999;h.crit=0
    assert.equal(r.guard,null);assert.equal(setGuardPlan(r,'second'),false)
    const events=until(r,ev=>ev.some(e=>e.type==='hit-result'&&e.move==='slam'),200)
    const hit=hits(events,e=>e.move==='slam')[0]
    assert.equal(hit.tactic,undefined);assert.equal(hit.outcome,'hit');assert.equal(hit.damage,51);assert.equal(h.hp,5000-51)
    assert.equal(hits(events,e=>e.move==='counter').length,0)
  })
  assert.ok(legacy)

  // 接招反馈：接住/截断使用格挡类反馈，不按重击强震处理。
  const parryFb=hitFeedback({type:'hit-result',source:1,target:0,move:'slam',outcome:'hit',damage:26,absorbed:0,hpLoss:26,crit:false,tactic:'parry'},true)
  assert.equal(parryFb.sound,'parry');assert.ok(parryFb.flash<1&&parryFb.shove<=0.2&&parryFb.shake<0.1)
  const reserveFb=hitFeedback({type:'hit-result',source:1,target:0,move:'slam',outcome:'negated',damage:61,absorbed:0,hpLoss:0,crit:false,tactic:'reserve'},true)
  assert.equal(reserveFb.sound,'ward');assert.equal(reserveFb.shove,0);assert.equal(reserveFb.shake,0);assert.equal(reserveFb.glow,'ward')
})

test('E06 接招存档与校验：预警前后读档幂等、预留锁定、非首领房不残留与非法状态拒绝',()=>{
  const toBossWarning=(plan:'first'|'second'='first'):Run=>{
    const r=createRun(3,'knight','default','normal',false,CLASSIC_PLAN)
    if(plan==='second')assert.equal(setGuardPlan(r,'second'),true)
    start(r)
    let guard=0
    while(r.phase!=='lost'&&r.room<3&&guard++<200000){
      step(r)
      if((r.phase as string)==='event')eventSkip(r)
      if(r.phase==='shop'&&r.shop)shop(r)
      if(r.phase==='choice')assert.equal(choose(r,0),true)
    }
    assert.equal(r.phase,'battle');assert.equal(r.room,3);assert.ok(r.actors[0].hp>0)
    guard=0
    while(r.phase==='battle'&&r.actors[1].action!=='slam'&&guard++<200000)step(r)
    assert.equal(r.actors[1].action,'slam')
    if(plan==='second'){
      assert.equal(r.guard!.lock,null)
      r.actors[1].hp=Math.floor(r.actors[1].maxHp*0.5)
      guard=0
      while(r.phase==='battle'&&!((r.bossPhase as number)===2&&r.actors[1].action==='slam'&&r.guard!.lock==='reserve')&&guard++<2000)step(r)
      assert.equal(r.phase,'battle');assert.equal(r.guard!.lock,'reserve')
    } else assert.equal(r.guard!.lock,'parry')
    return r
  }

  // 接首招：命中前一帧读档只结算一次，命中后读档不再重复结算或反击。
  const warn=toBossWarning('first')
  const warnBase=restore(save(warn))
  assert.equal(warn.guard!.lock,'parry')
  assert.deepEqual(restore(save(warn)),warn,'预警中读档往返一致')
  const boss=warn.actors[1],inc=DT/boss.duration
  while(boss.progress+inc<IMPACT)step(warn)
  assert.equal(boss.action,'slam');assert.ok(boss.progress<IMPACT);assert.equal(warn.guard!.lock,'parry')
  const before=restore(save(warn))
  assert.deepEqual(before,warn)
  const evA=step(warn),evB=step(before)
  assert.deepEqual(evB,evA,'命中前一帧读档下一步完全一致')
  assert.deepEqual(before,warn)
  const slamHits=evA.filter(e=>e.type==='hit-result'&&e.move==='slam') as HitResultEvent[]
  assert.equal(slamHits.length,1);assert.equal(slamHits[0].tactic,'parry')
  assert.equal(warn.guard!.used,true);assert.equal(warn.guard!.lock,null)
  assert.equal(evA.filter(e=>e.type==='hit-result'&&e.move==='counter').length,1)
  const after=restore(save(warn))
  assert.equal(after.guard!.used,true);assert.equal(after.guard!.lock,null)
  let repeated=0,counterRepeat=0
  for(let i=0;i<100;i++){
    const ev=step(after)
    repeated+=ev.filter(e=>e.type==='hit-result'&&e.move==='slam').length
    counterRepeat+=ev.filter(e=>e.type==='hit-result'&&e.move==='counter').length
  }
  assert.equal(repeated,0,'命中后读档不重复结算')
  assert.equal(counterRepeat,0,'命中后读档不重复反击')

  // 留招：二阶段开场重锤锁定可存读档，命中前读档只截断一次。
  const reserve=toBossWarning('second')
  assert.equal(reserve.bossPhase,2);assert.equal(reserve.guard!.lock,'reserve')
  assert.deepEqual(restore(save(reserve)),reserve)
  const b2=reserve.actors[1],inc2=DT/b2.duration
  while(b2.progress+inc2<IMPACT)step(reserve)
  const before2=restore(save(reserve))
  const hpBefore=reserve.actors[0].hp,shieldBefore=reserve.actors[0].shield
  const ev1=step(reserve),ev2=step(before2)
  assert.deepEqual(ev2,ev1)
  const neg=(ev1.filter(e=>e.type==='hit-result'&&e.move==='slam'))[0] as HitResultEvent
  assert.ok(neg);assert.equal(neg.tactic,'reserve');assert.equal(neg.outcome,'negated')
  assert.equal(reserve.actors[0].hp,hpBefore);assert.equal(reserve.actors[0].shield,shieldBefore)
  assert.equal(reserve.guard!.used,true);assert.equal(reserve.guard!.lock,null)
  const after2=restore(save(reserve))
  let again=0
  for(let i=0;i<80;i++)again+=step(after2).filter(e=>e.type==='hit-result'&&e.move==='slam').length
  assert.equal(again,0)

  // 非法接招状态：已用又锁定、策略/阶段不符、非预警锁定、非首领房残留都拒绝。
  const reject=(source:Run,mutate:(s:any)=>void,label:string)=>{
    const s=JSON.parse(save(source));mutate(s)
    assert.throws(()=>restore(JSON.stringify(s)),/无效存档/,label)
  }
  reject(warnBase,s=>{s.guard.used=true},'已用又锁定')
  reject(warnBase,s=>{s.guard.lock='reserve'},'接首招局锁成留招')
  reject(warnBase,s=>{s.guard.plan='second'},'锁定与预设不符')
  reject(warnBase,s=>{s.actors[1].action='basic';s.actors[1].motion='attack'},'非预警动作仍锁定')
  reject(warnBase,s=>{s.actors[1].progress=IMPACT},'IMPACT 后仍锁定')
  reject(warnBase,s=>{s.guard.phase2Start=true},'一阶段标记二阶段已起手')
  const nonBoss=createRun(2);start(nonBoss)
  assert.deepEqual(restore(save(nonBoss)),nonBoss)
  reject(nonBoss,s=>{s.guard.used=true},'非首领房已用残留')
  reject(nonBoss,s=>{s.guard.lock='parry'},'非首领房锁定残留')
  reject(nonBoss,s=>{s.guard.phase2Start=true},'非首领房二阶段标记残留')
  const ready=createRun(2)
  const readyLoaded=restore(save(ready))
  assert.equal(readyLoaded.guard!.plan,'first')
  reject(ready,s=>{s.guard.used=true},'准备阶段已用残留')
  // 准备阶段切换预设可往返保留。
  const readySecond=createRun(2);assert.equal(setGuardPlan(readySecond,'second'),true)
  assert.equal(restore(save(readySecond)).guard!.plan,'second')

  // 旧规则不携带接招状态；新规则通关后使用过的状态合法。
  const legacy=createRun(2,'knight','default','normal',false,undefined,1)
  assert.equal(restore(save(legacy)).guard,null)
  reject(legacy,s=>{s.guard={plan:'first',used:false,lock:null,phase2Start:false}},'旧规则携带接招状态')
  const won=play(3,0,CLASSIC_PLAN).run
  assert.equal(won.phase,'won')
  assert.equal(won.guard!.used,true);assert.equal(won.guard!.lock,null)
  assert.deepEqual(restore(save(won)),won,'通关后接招状态可恢复')
})

test('E07 预设、兑现与复盘：第三房预设与暂停切换、早接少一次敌方出手、留招救下致死重击、自动与手动排队',()=>{
  const session=(run:Run,panel:any=null)=>({run,paused:true,low:false,speed:1 as const,panel,storage:'local' as const,revision:0,conflict:false,archive:emptyArchive(),imported:false,sound:false})
  const manualPick=(r:Run)=>{
    const hero=r.actors[0]
    const target=r.actors.slice(1).filter(b=>b.hp).sort((a,b)=>distance(hero,a)-distance(hero,b))[0]
    if(!target)return -1
    let other=-1
    for(const [i,s] of skillsFor(r.classId).entries()){
      if(!canUse(r,i))continue
      if(s.effect.type==='heal'){if(hero.maxHp-hero.hp>=s.effect.amount)return i;continue}
      if(s.effect.type==='guard'&&hero.shield>0)continue
      if(s.range!==0&&distance(hero,target)>reach(s.range,target))continue
      if(other===-1)other=i
    }
    return other
  }
  const playPath=(seed:number,cls:string,plan:'first'|'second'|null,manual=false)=>{
    // 这组含精确剩血与反击帧的历史战例冻结在 v5。v6 仍按原种子双向核验，见 release.test.ts。
    const run=createRun(seed,cls,'default','normal',false,undefined,5)
    if(plan&&run.guard!.plan!==plan)assert.equal(setGuardPlan(run,plan),true)
    start(run)
    if(manual)run.auto=false
    const tactics:string[]=[]
    let guard=0,bossTurns=0,lastTurns=0,casts=0
    let reserveAt:{hp:number;shield:number;damage:number}|null=null
    while((run.phase==='battle'||run.phase==='event'||run.phase==='shop'||run.phase==='choice')&&run.time<180&&guard++<400000){
      if(run.phase==='event'){eventSkip(run);continue}
      if(run.phase==='shop'&&run.shop){shop(run);continue}
      if(run.phase==='choice'){assert.equal(choose(run,0),true);continue}
      if(run.phase!=='battle')break
      if(manual&&run.queued<0){const i=manualPick(run);if(i>=0&&useSkill(run,i))casts++}
      const events=step(run)
      if(run.room===3){const b=run.actors[1];if(b?.model==='boss'&&b.turns>lastTurns){bossTurns=b.turns;lastTurns=b.turns}}
      for(const e of events){
        if(e.type==='hit-result'&&e.tactic){
          tactics.push(e.tactic+':'+e.outcome)
          if(e.tactic==='reserve')reserveAt={hp:run.actors[0].hp,shield:run.actors[0].shield,damage:e.damage}
        }
      }
    }
    return {run,tactics,bossTurns,casts,reserveAt}
  }

  // 早接减少一次敌方出手：种子 49 骑士（默认计划首领为锻王），同路线同选择，接首招与留招都通关，但首领少出手一次。
  // （E14 调平后重新采样固定种子，保留同一组规则断言。）
  const earlyFirst=playPath(49,'knight','first'),earlySecond=playPath(49,'knight','second')
  assert.equal(earlyFirst.run.phase,'won');assert.equal(earlySecond.run.phase,'won')
  assert.equal(earlyFirst.bossTurns,8);assert.equal(earlySecond.bossTurns,9)
  assert.ok(earlyFirst.tactics.some(t=>t.startsWith('parry')));assert.equal(earlyFirst.tactics.filter(t=>t.startsWith('parry')).length,1)
  assert.ok(earlySecond.tactics.includes('reserve:negated'))
  assert.deepEqual(earlyFirst.run.upgrades,['bloodedge','amber','blood'])
  assert.deepEqual(earlySecond.run.upgrades,earlyFirst.run.upgrades)
  assert.equal(earlyFirst.run.guard!.used,true);assert.equal(earlySecond.run.guard!.used,true)
  assert.equal(earlyFirst.run.keyResult?.kind,'parry')
  assert.equal(earlySecond.run.keyResult?.kind,'reserve')
  assert.equal(keyResultSentence(earlyFirst.run),'接首招挡下锻王重锤 · 减伤 27，反击 15')
  assert.equal(keyResultSentence(earlySecond.run),'留招挡下锻王重锤 · 保住 19 盾')

  // 留招救场：种子 4 骑士，同路线同选择，接首招在二阶段倒在重锤下；留招挡下 63 点重锤（保住 34 盾）后通关。
  const lethalFirst=playPath(4,'knight','first'),lethalSecond=playPath(4,'knight','second')
  assert.equal(lethalFirst.run.phase,'lost');assert.equal(lethalSecond.run.phase,'won')
  const save=lethalSecond.run.keyResult
  assert.ok(save&&save.kind==='reserve');assert.equal(save.move,'slam');assert.equal(save.phase,2)
  assert.equal(save.damage,63);assert.equal(save.shield,34)
  assert.equal(lethalSecond.run.actors[0].hp,32)
  assert.ok(lethalSecond.reserveAt)
  assert.equal(lethalSecond.reserveAt!.damage,63)
  assert.equal(lethalSecond.reserveAt!.hp,110)
  assert.equal(keyResultSentence(lethalSecond.run),'留招挡下锻王重锤 · 保住 34 盾')
  assert.equal(lethalFirst.run.keyResult?.kind,'fatal')
  assert.equal(keyResultSentence(lethalFirst.run),'倒在锻王重锤 · 接招已用')
  assert.deepEqual(lethalFirst.run.upgrades,lethalSecond.run.upgrades)
  // 结算界面展示一句话；首锤留招未用的结构化事实也生成示例句。
  assert.ok(screen(session(lethalSecond.run)).includes('留招挡下锻王重锤 · 保住 34 盾'))
  assert.ok(screen(session(lethalFirst.run)).includes('倒在锻王重锤 · 接招已用'))
  const example=structuredClone(earlySecond.run)
  example.phase='lost';example.keyResult={kind:'fatal',move:'slam',phase:1,plan:'second',used:false}
  assert.equal(keyResultSentence(example),'倒在第一锤 · 留招未用')

  // 祭司对照：种子 4 祭司接首招倒在首领重锤，留招同路线挡下 63 点重锤（保住 2 盾）后通关。
  const priestFirst=playPath(4,'priest','first'),priestSecond=playPath(4,'priest','second')
  assert.equal(priestFirst.run.phase,'lost');assert.equal(priestSecond.run.phase,'won')
  assert.deepEqual(priestFirst.run.upgrades,['plate','blood','bloodedge'])
  assert.deepEqual(priestSecond.run.upgrades,priestFirst.run.upgrades)
  assert.ok(priestSecond.tactics.includes('reserve:negated'))
  assert.equal(priestSecond.run.keyResult?.kind,'reserve')
  assert.equal(keyResultSentence(priestSecond.run),'留招挡下锻王重锤 · 保住 2 盾')
  assert.equal(priestFirst.run.keyResult?.kind,'fatal')
  assert.equal(keyResultSentence(priestFirst.run),'倒在锻王重锤 · 接招已用')

  // 默认不操作也能打完：种子 49 骑士不改默认「接首招」，自动模式通关并留下关键事实。
  const auto=playPath(49,'knight',null)
  assert.equal(auto.run.phase,'won');assert.equal(auto.run.guard!.plan,'first');assert.equal(auto.run.guard!.used,true)
  assert.equal(auto.run.keyResult?.kind,'parry')
  assert.ok(auto.tactics.some(t=>t.startsWith('parry')))
  assert.ok(screen(session(auto.run)).includes(keyResultSentence(auto.run)))

  // 手动排队：种子 49 骑士关闭自动技能、逐次排队，仍可接招通关。
  const manual=playPath(49,'knight','first',true)
  assert.equal(manual.run.phase,'won');assert.ok(manual.casts>0)
  assert.equal(manual.run.auto,false);assert.equal(manual.run.guard!.used,true)
  assert.ok(manual.tactics.some(t=>t.startsWith('parry')))
  assert.equal(keyResultSentence(manual.run),keyResultSentence(auto.run))

  // 第三房选卡页：锻造首领显示锤形与两项切换，默认接首招；冰卫与旧规则不显示。
  const forgeChoice=createRun(3,'knight');forgeChoice.phase='choice';forgeChoice.room=2;forgeChoice.choices=['blade','plate','spark']
  const choiceHtml=screen(session(forgeChoice))
  assert.ok(choiceHtml.includes('tactic-next')&&choiceHtml.includes('锻王接招安排'))
  assert.ok(choiceHtml.includes('data-action="tactic-first" class="tactic-pick" aria-pressed="true"'))
  assert.ok(choiceHtml.includes('data-action="tactic-second" class="tactic-pick" aria-pressed="false"'))
  assert.equal(setGuardPlan(forgeChoice,'second'),true)
  const secondHtml=screen(session(forgeChoice))
  assert.ok(secondHtml.includes('data-action="tactic-first" class="tactic-pick" aria-pressed="false"'))
  assert.ok(secondHtml.includes('data-action="tactic-second" class="tactic-pick" aria-pressed="true"'))
  const frostChoice=createRun(2,'knight');frostChoice.phase='choice';frostChoice.room=2;frostChoice.choices=['blade','plate','spark']
  const frostHtml=screen(session(frostChoice))
  assert.ok(frostHtml.includes('tactic-first')&&frostHtml.includes('冰晶守卫接招安排')&&frostHtml.includes('首记冰扇'),'E08 冰晶守卫启用接招并显示冰扇说明')
  const legacyChoice=createRun(3,'knight','default','normal',false,undefined,1);legacyChoice.phase='choice';legacyChoice.room=2;legacyChoice.choices=['blade','plate','spark']
  assert.ok(!screen(session(legacyChoice)).includes('tactic-first'),'旧规则不显示接招切换')
})

test('E07 关键结果存档校验：通关携带、非首领房与旧规则拒绝、锁定时不可切换',()=>{
  const session=(run:Run,panel:any=null)=>({run,paused:true,low:false,speed:1 as const,panel,storage:'local' as const,revision:0,conflict:false,archive:emptyArchive(),imported:false,sound:false})
  // 使用真实通关样本：种子 32 骑士留招胜利（E12 冷缩分工后的固定样本）。
  const run=createRun(32,'knight');assert.equal(setGuardPlan(run,'second'),true);start(run)
  let guard=0
  while((run.phase==='battle'||run.phase==='event'||run.phase==='shop'||run.phase==='choice')&&run.time<180&&guard++<400000){
    if(run.phase==='event'){eventSkip(run);continue}
    if(run.phase==='shop'&&run.shop){shop(run);continue}
    if(run.phase==='choice'){choose(run,0);continue}
    step(run)
  }
  assert.equal(run.phase,'won');assert.equal(run.keyResult?.kind,'reserve')
  assert.deepEqual(restore(save(run)),run)
  assert.ok(screen(session(run)).includes(keyResultSentence(run)))
  assert.ok(keyResultSentence(run).startsWith('留招挡下锻王重锤'))
  const tamper=(source:Run,mutate:(s:any)=>void,label:string)=>{
    const s=JSON.parse(save(source));mutate(s)
    assert.throws(()=>restore(JSON.stringify(s)),/无效存档/,label)
  }
  tamper(run,s=>{s.keyResult.kind='nope'},'未知关键结果')
  tamper(run,s=>{s.keyResult.damage=-1},'负数免伤')
  tamper(run,s=>{s.keyResult.shield=1.5},'非整数护盾')
  tamper(run,s=>{s.keyResult.move='basic'},'留招记录非预警招')
  tamper(run,s=>{s.guard.used=false},'留招结果但没有已用机会')
  tamper(run,s=>{s.keyResult={kind:'fatal',move:'slam',phase:2,plan:'first',used:true}},'致死记录与预设不符')
  const nonBoss=createRun(3);start(nonBoss)
  assert.deepEqual(restore(save(nonBoss)),nonBoss)
  tamper(nonBoss,s=>{s.keyResult={kind:'fatal',move:'basic',phase:1,plan:'first',used:false}},'非首领房残留关键结果')
  const legacy=createRun(2,'knight','default','normal',false,undefined,1)
  tamper(legacy,s=>{s.keyResult={kind:'fatal',move:'basic',phase:1,plan:'first',used:false}},'旧规则携带关键结果')
  // 预设切换语义：尚未锁定可改；锁定或已用不可改。
  const planProbe=createRun(3,'knight')
  assert.equal(setGuardPlan(planProbe,'second'),true)
  assert.equal(planProbe.guard!.plan,'second')
  assert.equal(setGuardPlan(planProbe,'first'),true)
  planProbe.guard!.lock='parry'
  assert.equal(setGuardPlan(planProbe,'second'),false)
  planProbe.guard!.lock=null;planProbe.guard!.used=true
  assert.equal(setGuardPlan(planProbe,'second'),false)
  assert.equal(planProbe.guard!.plan,'first')

  // 旧规则与无结果的新局不生成结算事实。
  assert.equal(keyResultSentence(createRun(3,'knight','default','normal',false,undefined,1)),'')
  const fresh=createRun(3,'knight');assert.equal(keyResultSentence(fresh),'')
})

test('PLAN-01 房间计划：按种子选择、十二种组合覆盖、存档往返、旧档缺省与非法计划拒绝', () => {
  assert.equal(plans.length, 12)
  assert.deepEqual(planOf(2), planOf(2))
  assert.ok(planOf(2).every((i, slot) => rooms[i].tier === slot + 1))
  const seen = new Set<number>()
  for (let seed = 1; seed <= 600; seed++) seen.add(plans.findIndex(p => p.join() === planOf(seed).join()))
  assert.equal(seen.size, 12, '种子覆盖全部 12 种计划')

  // 冰晶守卫与棘刺凝胶已进入正常流程。
  assert.ok(plans.some(p => rooms[p[3]].spawns[0].monster === 'frostguard'))
  assert.ok(plans.some(p => rooms[p[0]].spawns.some(s => s.monster === 'thorn')))
  const frost = createRun(5, 'knight', 'default', 'normal', false, [0, 1, 2, 10])
  assert.equal(frost.plan[3], 10); assert.equal(rooms[frost.plan[3]].name, '冰晶王座')
  assert.equal(rooms[frost.plan[3]].spawns[0].monster, 'frostguard')

  // 计划随存档保存；旧档缺省为经典顺序；非法计划被拒绝。
  const run = createRun(5); start(run)
  assert.deepEqual(restore(save(run)), run)
  const legacy = JSON.parse(save(run)); delete legacy.plan
  assert.deepEqual(restore(JSON.stringify(legacy)).plan, CLASSIC_PLAN)
  assert.throws(() => createRun(5, 'knight', 'default', 'normal', false, [0, 1, 2]), /房间计划不存在/)
  assert.throws(() => createRun(5, 'knight', 'default', 'normal', false, [0, 0, 2, 3]), /房间计划不存在/)
  const forged = JSON.parse(save(run)); forged.plan = [0, 1, 2, 0]
  assert.throws(() => restore(JSON.stringify(forged)), /房间计划/)
})

test('SHOP-01 关间商店：首店只卖恢复与词条、第二店三件货架、限购、存档往返与非法货架拒绝', () => {
  // 新规则选后安排：先选后直接走到达目标房选卡页（保留首店预留与房位进度）。
  const toChoice = (seed: number, room = 0) => {
    const run = createRun(seed, 'knight', 'default', 'normal', false, CLASSIC_PLAN)
    run.visitShop = false
    start(run)
    let guard = 0
    while (guard++ < 200000) {
      if (run.room === room && run.phase === 'choice') return run
      if (run.phase === 'event') { eventSkip(run); continue }
      if (run.phase === 'shop' && run.shop) { shop(run); continue }
      if (run.phase === 'choice') { assert.equal(choose(run, 0), true); continue }
      if (run.phase !== 'battle') break
      step(run)
    }
    throw new Error('未到达选卡')
  }
  // 选后直接走：不进商店直接进入下一房。
  const poor = toChoice(2); poor.gold = 0; poor.actors[0].hp = poor.actors[0].maxHp
  assert.equal(setVisitShop(poor, true), true)
  assert.equal(setVisitShop(poor, false), true)
  assert.equal(choose(poor, 0), true); assert.equal(poor.phase, 'battle'); assert.equal(poor.room, 1); assert.equal(poor.shop, null)

  // 首店（第 1 房清场后）只卖恢复与词条，强化留到第二店；读档后货架不变。
  const first = toChoice(2); first.gold = 200; first.actors[0].hp = first.actors[0].maxHp - 50
  assert.equal(setVisitShop(first, true), true)
  assert.equal(choose(first, 0), true); assert.equal(first.phase, 'shop')
  assert.deepEqual(first.shop!.map(o => o.kind), ['heal', 'affix'])
  assert.deepEqual(first.shop!.map(o => o.cost), [SHOP.healCost, SHOP.affixCost])
  assert.deepEqual(restore(save(first)), first)
  const hp0 = first.actors[0].hp
  assert.equal(shopBuy(first, 0), true); assert.equal(first.actors[0].hp, Math.min(first.actors[0].maxHp, hp0 + SHOP.heal))
  assert.equal(shopBuy(first, 0), false)
  const rune0 = (first.shop![1] as { id: string }).id
  assert.equal(shopBuy(first, 1), true); assert.equal(first.affix, rune0); assert.equal(shopBuy(first, 1), false)
  assert.equal(first.gold, 200 - SHOP.healCost - SHOP.affixCost)
  assert.deepEqual(restore(save(first)), first)
  assert.equal(shopLeave(first), true); assert.equal(first.phase, 'battle'); assert.equal(first.room, 1); assert.equal(first.shop, null)
  assert.equal(shopLeave(first), false); assert.equal(shopBuy(first, 0), false)

  // 第二店：货架固定为药剂、强化、词条各一件（此处清空预留以测普通货架），价格按房位 18/40/24。
  const run = toChoice(2, 1); run.reserve = null; run.visitShop = true; run.gold = 200; run.actors[0].hp = run.actors[0].maxHp - 50
  assert.equal(choose(run, 0), true); assert.equal(run.phase, 'shop')
  assert.deepEqual(run.shop!.map(o => o.kind), ['heal', 'upgrade', 'affix'])
  assert.deepEqual(run.shop!.map(o => o.cost), [SHOP.healCost, SHOP.upgradeCost[1], SHOP.affixCost])
  assert.deepEqual(restore(save(run)), run)
  const up = run.shop![1] as { kind: 'upgrade'; id: string; cost: number; sold: boolean }
  const hp = run.actors[0].hp
  assert.equal(shopBuy(run, 1), true); assert.equal(run.upgrades.includes(up.id), true); assert.equal(run.actors[0].atk, derivedStats(run, 0).atk)
  assert.equal(shopBuy(run, 1), false)
  assert.equal(shopBuy(run, 0), true); assert.equal(run.actors[0].hp, Math.min(run.actors[0].maxHp, hp + SHOP.heal))
  assert.equal(shopBuy(run, 0), false)
  const rune = (run.shop![2] as { id: string }).id
  assert.equal(shopBuy(run, 2), true); assert.equal(run.affix, rune); assert.equal(shopBuy(run, 2), false)
  assert.equal(run.gold, 200 - up.cost - SHOP.healCost - SHOP.affixCost)
  assert.deepEqual(restore(save(run)), run)
  assert.equal(shopLeave(run), true); assert.equal(run.phase, 'battle'); assert.equal(run.room, 2); assert.equal(run.shop, null)

  // 选了冷却遗物：商店阶段清空冷却，读档校验不会因冷却上限变化而失败。
  const hasty = toChoice(2, 1); hasty.reserve = null; hasty.visitShop = true; hasty.gold = 200; hasty.choices = ['hourglass', 'blade', 'spark']
  hasty.cooldowns = skillsFor('knight').map(s => s.cooldown)
  assert.equal(choose(hasty, 0), true); assert.equal(hasty.phase, 'shop')
  assert.deepEqual(hasty.cooldowns, [0, 0, 0, 0])
  assert.deepEqual(restore(save(hasty)), hasty)

  // 强化池耗尽后不再提供强化（仅恢复与词条）。
  const dry = toChoice(2, 1); dry.reserve = null; dry.visitShop = true; dry.gold = 200
  dry.upgrades = rewards.map(r => r.id); dry.choices = ['blade', 'plate', 'spark']
  assert.equal(choose(dry, 0), true); assert.equal(dry.phase, 'shop')
  assert.deepEqual(dry.shop!.map(o => o.kind), ['heal', 'affix'])

  // 选了带属性的强化：英雄属性立即同步，商店阶段的存档可以恢复。
  const stat = toChoice(2, 1); stat.reserve = null; stat.visitShop = true; stat.gold = 200; stat.choices = ['blade', 'plate', 'spark']
  const atkBefore = stat.actors[0].atk
  assert.equal(choose(stat, 0), true); assert.equal(stat.phase, 'shop')
  assert.equal(stat.actors[0].atk, atkBefore + 4); assert.equal(stat.actors[0].atk, derivedStats(stat, 0).atk)
  assert.deepEqual(restore(save(stat)), stat)

  // 非法货架与旧档。
  const shopRun = toChoice(2, 1); shopRun.reserve = null; shopRun.visitShop = true; shopRun.gold = 200; assert.equal(choose(shopRun, 0), true)
  const forged = (mutate: (s: any) => void) => { const s = JSON.parse(save(shopRun)); mutate(s); assert.throws(() => restore(JSON.stringify(s)), /无效存档/) }
  forged(s => { s.shop[0].cost = 0 })
  forged(s => { s.shop[1].kind = 'heal' })
  forged(s => { s.shop[1].sold = true })
  forged(s => { s.shop[2].id = 'nope' })
  forged(s => { s.shop = null })
  forged(s => { s.phase = 'battle'; s.clearedAt = null; s.actors[1].hp = 1 })
  const legacy = JSON.parse(save(poor)); delete legacy.shop
  assert.equal(restore(JSON.stringify(legacy)).shop, null)
})


test('E02 词条安全：反复换守御不回血、试装可逆、换疾驰夹紧冷却后能读档',()=>{
  const r=createRun(2,'knight');start(r)
  const hero=r.actors[0]
  hero.hp=30
  const base=statsOf(r),baseHp=hero.hp
  assert.equal(setAffix(r,'ward'),true)
  assert.equal(hero.maxHp,base.maxHp+10)
  assert.equal(statsOf(r).maxHp,base.maxHp+10)
  for(let i=0;i<6;i++){
    assert.equal(setAffix(r,'edge'),true)
    assert.equal(hero.hp,baseHp,'换回锋刃不应净回血')
    assert.equal(setAffix(r,'ward'),true)
  }
  assert.equal(setAffix(r,null),true)
  assert.deepEqual(statsOf(r),base)
  assert.equal(hero.maxHp,base.maxHp);assert.equal(hero.hp,baseHp)
  assert.equal(hero.def,base.def);assert.equal(hero.atk,base.atk);assert.equal(hero.crit,base.crit)

  // 满血试装也应可逆且保持满血。
  hero.hp=hero.maxHp
  setAffix(r,'ward');assert.equal(hero.hp,hero.maxHp)
  setAffix(r,null);assert.equal(hero.hp,hero.maxHp);assert.equal(hero.hp,base.maxHp)

  // 技能刚起手立刻换疾驰：剩余冷却夹紧到新上限，存档可恢复。
  const fast=createRun(2,'knight');start(fast);fast.auto=false
  assert.equal(useSkill(fast,2),true)
  step(fast)
  const remaining=fast.cooldowns[2]
  const fullCd=skillsFor('knight')[2].cooldown
  assert.ok(remaining>fullCd*(1-0.1))
  assert.equal(setAffix(fast,'tempo'),true)
  assert.ok(fast.cooldowns[2]<=cooldown(fast,2)+1e-9)
  assert.ok(fast.cooldowns[2]>0)
  const loaded=restore(save(fast))
  assert.equal(loaded.affix,'tempo')
  assert.ok(loaded.cooldowns[2]<=cooldown(loaded,2)+1e-9)
})

test('E02 商店购买原子化、验价与词条来源：背包仅预览、新规则拒绝非法货架',()=>{
  const toShop=()=>{
    // E11 新规则首店只卖恢复与词条；用选后直接走到第二房选卡，再进第二店测强化货架。
    const r=createRun(2,'knight','default','normal',false,CLASSIC_PLAN);r.visitShop=false;start(r)
    let guard=0
    while(guard++<200000){
      if(r.room===1&&r.phase==='choice')break
      if(r.phase==='event'){eventSkip(r);continue}
      if(r.phase==='shop'&&r.shop){shop(r);continue}
      if(r.phase==='choice'){choose(r,0);continue}
      if(r.phase!=='battle')break
      step(r)
    }
    if(r.phase!=='choice'||r.room!==1)throw new Error('未到达第二房选卡 ('+r.phase+' '+r.room+')')
    r.reserve=null;r.visitShop=true;r.gold=100;r.actors[0].hp=r.actors[0].maxHp-50
    assert.equal(choose(r,0),true)
    assert.equal(r.phase,'shop')
    return r
  }
  const run=toShop()
  const i=run.shop!.findIndex(o=>o.kind==='affix')
  assert.ok(i>=0)
  const offer=run.shop![i] as {kind:'affix';id:string;cost:number;sold:boolean}
  assert.equal(offer.cost,SHOP.affixCost)
  const gold=run.gold,base=statsOf(run)
  assert.equal(shopBuy(run,i),true)
  assert.equal(run.gold,gold-SHOP.affixCost)
  assert.equal(run.affix,offer.id)
  assert.equal(run.shop![i].sold,true)
  assert.deepEqual(restore(save(run)),run)
  assert.equal(run.actors[0].atk,base.atk+(offer.id==='edge'?2:0))
  // 重复点击不能再次扣款或改数值。
  const again=JSON.parse(save(run))
  assert.equal(shopBuy(run,i),false)
  assert.deepEqual(JSON.parse(save(run)),again)
  // 若购买的是守御，生命上限同步且不破坏存档。
  const w=toShop();const wi=w.shop!.findIndex(o=>o.kind==='upgrade');assert.ok(wi>=0)
  const upBefore=w.upgrades.length
  w.gold=SHOP.upgradeCost[Math.min(w.room,SHOP.upgradeCost.length-1)]
  assert.equal(shopBuy(w,wi),true);assert.equal(w.upgrades.length,upBefore+1)
  assert.equal(w.actors[0].maxHp,derivedStats(w,0).maxHp)
  assert.deepEqual(restore(save(w)),w)

  // 新规则验价：篡改价格、把已拥有强化标为未售出都被拒绝。
  const priced=toShop()
  const tampered=JSON.parse(save(priced));tampered.shop[1].cost=29
  assert.throws(()=>restore(JSON.stringify(tampered)),/无效存档/)
  // 未售出的强化若已拥有属于归属/售出状态冲突。
  const owned=JSON.parse(save(priced));owned.upgrades.push(owned.shop[1].id)
  assert.throws(()=>restore(JSON.stringify(owned)),/无效存档/)
  // 词条售出状态必须与当前装备一致。
  const sold=JSON.parse(save(toShop()))
  sold.shop[2].sold=true
  assert.throws(()=>restore(JSON.stringify(sold)),/无效存档/)

  // 背包只读展示，显式正负差值，不再提供免费切换按钮。
  const packRun=createRun(2,'knight');start(packRun);setAffix(packRun,'ward')
  const html=screen({run:packRun,paused:true,low:false,speed:1,panel:'pack',storage:'local',revision:0,conflict:false,archive:emptyArchive(),imported:false,sound:false})
  assert.ok(html.includes('当前装备'))
  assert.ok(html.includes('攻击 +2')&&html.includes('防御 -1')&&html.includes('生命 -10'))
  assert.ok(!html.includes('data-action="affix-'))
  assert.throws(()=>restore(JSON.stringify({...JSON.parse(save(createRun(2))),affix:'ward'})),/无效存档/)
  // 旧规则开局已有词条保留可读，并能进入战斗。
  const legacy=createRun(2,'knight','default','normal',false,undefined,1)
  assert.equal(setAffix(legacy,'ward'),true)
  const legacyLoaded=restore(save(legacy))
  assert.equal(legacyLoaded.ruleset,1);assert.equal(legacyLoaded.affix,'ward')
  assert.deepEqual(restore(save(legacyLoaded)),legacyLoaded)
  // 满层余烬增益不得再进入新规则候选；旧规则候选校验保持原样。
  const maxedBoonRun=createRun(2,'knight')
  assert.equal(upgradeOfferable({...maxedBoonRun,upgrades:['ember-edge','ember-edge','ember-edge','ember-edge']},'ember-edge'),false)
})


test('E03 进化统一查询：职业栏位匹配、顺序无关、商店补齐、预览不耗随机数、实伤与面板一致',()=>{
  // 纯查询：同一对材料在骑士/祭司各进化自己的技能；缺一件、非本职业技能不激活。
  for(const owned of [['echo','ice'],['ice','echo'],new Set(['echo','ice'])]) assert.equal(evolutionFor('knight',owned,'arc')?.id,'judgment')
  assert.equal(evolutionFor('knight',['echo'],'arc'),undefined)
  assert.equal(evolutionFor('knight',['ice'],'arc'),undefined)
  assert.equal(evolutionFor('knight',['echo','ice'],'cleave'),undefined)
  assert.equal(evolutionFor('knight',['echo','ice'],'frostburst'),undefined)
  assert.equal(evolutionFor('priest',['echo','ice'],'arc'),undefined)
  assert.equal(evolutionFor('priest',['echo','ice'],'frostburst')?.id,'frostnova')
  assert.equal(evolutionFor('priest',['echo'],'frostburst'),undefined)
  assert.equal(evolutionFor('priest',['ice'],'frostburst'),undefined)
  assert.deepEqual(evolutionsFor('priest',['echo','ice']).map(e=>e.id),['frostnova'])
  assert.deepEqual(evolutionsFor('knight',['echo','ice']).map(e=>e.id),['judgment'])
  assert.deepEqual(evolutionFromPick('knight',['echo'],'ice').map(e=>e.id),['judgment'])
  assert.deepEqual(evolutionFromPick('knight',['ice'],'echo').map(e=>e.id),['judgment'])
  assert.deepEqual(evolutionFromPick('priest',['echo'],'ice').map(e=>e.id),['frostnova'])
  assert.deepEqual(evolutionFromPick('priest',['ice'],'echo').map(e=>e.id),['frostnova'])
  assert.deepEqual(evolutionFromPick('priest',['echo'],'blade'),[])
  assert.deepEqual(evolutionFromPick('knight',['echo'],'blade'),[])

  const session=(run:Run,panel:any=null)=>({run,paused:true,low:false,speed:1 as const,panel,storage:'local' as const,revision:0,conflict:false,archive:emptyArchive(),imported:false,sound:false})
  // 背包：骑士激活；祭司同材料不显示天罚/已激活；预览不消耗随机数。
  const knight=createRun(2);start(knight);knight.upgrades=['echo','ice']
  const krng=knight.rng
  const khtml=screen(session(knight,'pack'))
  assert.ok(khtml.includes('已激活')&&khtml.includes('天罚雷暴'))
  assert.equal(knight.rng,krng)
  // HUD 面板刷新键覆盖强化与接招/关键结果状态。
  assert.notEqual(panelKey(session(knight,'pack')),panelKey({...session(knight,'pack'),run:{...knight,upgrades:['echo']}}))
  assert.notEqual(panelKey(session(knight,'pack')),panelKey({...session(knight,'pack'),run:{...knight,keyResult:{kind:'parry',move:'slam',phase:1,saved:1,counter:1,killed:false}}}))
  assert.notEqual(panelKey(session(knight,'pack')),panelKey({...session(knight,'pack'),run:{...knight,guard:{...knight.guard!,plan:'second'}}}))
  const priest=createRun(2,'priest');start(priest);priest.upgrades=['echo','ice']
  const prng=priest.rng
  const phtml=screen(session(priest,'pack'))
  assert.ok(!phtml.includes('天罚雷暴')&&phtml.includes('霜华新星')&&phtml.includes('已激活'))
  assert.equal(priest.rng,prng)

  // 选卡预览：临时集合显示「选后进化」与实际招式名；两职业各自预览对应进化。
  const choice=createRun(2);start(choice);choice.upgrades=['ice'];choice.choices=['echo','blade','plate'];choice.phase='choice';choice.clearedAt=choice.roomTime
  const crng=choice.rng
  const chtml=screen(session(choice))
  assert.ok(chtml.includes('选后进化')&&chtml.includes('连环雷 → 天罚雷暴'))
  assert.equal(choice.rng,crng)
  const pchoice=createRun(2,'priest');start(pchoice);pchoice.upgrades=['ice'];pchoice.choices=['echo','blade','plate'];pchoice.phase='choice';pchoice.clearedAt=pchoice.roomTime
  const pcrng=pchoice.rng
  const pchtml=screen(session(pchoice))
  assert.ok(pchtml.includes('选后进化')&&pchtml.includes('霜爆 → 霜华新星'))
  assert.ok(!pchtml.includes('天罚雷暴'))
  assert.equal(pchoice.rng,pcrng)

  // 真实商店补齐：种子 26 骑士在第三关商店买下回响后，寒霜+回响激活天罚；存取一致。
  const r=createRun(26,'knight');start(r)
  let guard=0, stopped=false
  while(guard++<200000&&r.phase!=='won'&&r.phase!=='lost'){
    step(r)
    if((r.phase as string)==='event'){eventSkip(r);continue}
    if(r.phase==='shop'&&r.shop){
      const up=r.shop.find(o=>o.kind==='upgrade')
      if(up&&up.kind==='upgrade'&&up.id==='echo'&&r.upgrades.includes('ice')&&!up.sold){stopped=true;break}
      shop(r);continue
    }
    if(r.phase==='choice'){
      let idx=r.choices.findIndex(c=>c==='echo'||c==='ice')
      if(idx<0)idx=0
      assert.equal(choose(r,idx),true)
    }
  }
  assert.ok(stopped,'应能推进到商店补齐回响的状态')
  assert.equal(r.phase,'shop')
  // E14 起新规则强化涨价；保证留足当前货架价，独立验证商店补齐进化。
  r.gold=Math.max(r.gold,SHOP.upgradeCost[Math.min(r.room,SHOP.upgradeCost.length-1)])
  assert.equal(evolutionFor(r.classId,r.upgrades,'arc'),undefined)
  const beforeLoaded=restore(save(r))
  assert.deepEqual(beforeLoaded,r)
  assert.ok(screen(session(beforeLoaded)).includes('连环雷 → 天罚雷暴 · 选后进化'))
  const offerIdx=beforeLoaded.shop!.findIndex(o=>o.kind==='upgrade')
  const gold=beforeLoaded.gold
  assert.equal(shopBuy(beforeLoaded,offerIdx),true)
  assert.equal(beforeLoaded.gold,gold-SHOP.upgradeCost[Math.min(beforeLoaded.room,SHOP.upgradeCost.length-1)])
  assert.equal(evolutionFor(beforeLoaded.classId,beforeLoaded.upgrades,'arc')?.id,'judgment')
  assert.deepEqual(evolutionsFor(beforeLoaded.classId,beforeLoaded.upgrades).map(e=>e.id),['judgment'])
  const afterLoaded=restore(save(beforeLoaded))
  assert.deepEqual(afterLoaded,beforeLoaded)
  assert.equal(evolutionFor(afterLoaded.classId,afterLoaded.upgrades,'arc')?.id,'judgment')

  // 骑士进化实伤：首个目标（朽骨剑士，防御 1）受到 170% 攻击的非暴击伤害 23。
  const fight=createRun(2);start(fight);fight.auto=false;fight.upgrades=['echo','ice'];fight.actors[0].crit=0
  const target=fight.actors[1],hpBefore=target.hp
  assert.equal(useSkill(fight,1),true)
  let hit=false
  for(let i=0;i<200;i++){const ev=step(fight);if(ev.some(e=>e.type==='fx'&&e.fx==='bolt')){hit=true;break}}
  assert.equal(hit,true)
  assert.equal(hpBefore-target.hp,23)
})

test('E11 关间先选卡与首店门槛：防护位、同源预览、幽泉换药剂、预留卡与直接走',()=>{
  const reachChoice=(seed:number,room=0)=>{
    const r=createRun(seed,'knight','default','normal',false,CLASSIC_PLAN)
    r.visitShop=false; start(r)
    let guard=0
    while(guard++<200000){
      if(r.room===room&&r.phase==='choice')return r
      if(r.phase==='event'){eventSkip(r);continue}
      if(r.phase==='shop'&&r.shop){shop(r);continue}
      if(r.phase==='choice'){assert.equal(choose(r,0),true);continue}
      if(r.phase!=='battle')break
      step(r)
    }
    throw new Error('未到达选卡 '+room)
  }
  // 三选一防护位：有可用重盾/琥珀/续航时固定占最左；全部拥有后回落到普通候选。
  const fresh=createRun(7); start(fresh)
  fresh.choices=[]; fresh.phase='battle'; fresh.clearedAt=null; fresh.upgrades=[]
  drawReward(fresh)
  assert.equal(fresh.phase,'choice'); assert.equal(fresh.choices.length,3)
  assert.ok(['plate','amber','bloodedge','blood'].includes(fresh.choices[0]),'可用防护/续航项应保留最左位置')
  assert.equal(new Set(fresh.choices).size,3)
  fresh.choices=[]; fresh.phase='battle'; fresh.upgrades=['plate','amber','bloodedge','blood']; drawReward(fresh)
  assert.equal(fresh.choices.length,3); assert.equal(new Set(fresh.choices).size,3)
  assert.ok(fresh.choices.every(id=>!['plate','amber','bloodedge','blood'].includes(id)))

  // 选后直接走 / 进店：默认进店，仅选卡阶段可切换并随存档保存。
  const d=createRun(2); start(d)
  let g=0; while(d.phase==='battle'&&g++<200000)step(d)
  assert.equal(d.phase,'choice'); assert.equal(d.visitShop,true); assert.equal(d.reserve,null)
  assert.equal(setVisitShop(d,false),true); assert.equal(setVisitShop(d,false),false)
  assert.deepEqual(restore(save(d)),d)
  assert.equal(setVisitShop(createRun(2),false),false)
  assert.equal(choose(d,0),true); assert.equal(d.phase,'battle'); assert.equal(d.room,1); assert.equal(d.shop,null)

  // 首店只卖恢复与词条；最左未选卡免费保留，经存档与首店/第二房持久化。
  const r0=reachChoice(2,0); r0.visitShop=true
  const left=r0.choices.find((_,i)=>i!==0)!
  assert.equal(choose(r0,0),true); assert.equal(r0.phase,'shop'); assert.equal(r0.reserve,left)
  assert.deepEqual(r0.shop!.map(o=>o.kind),['heal','affix'])
  assert.deepEqual(r0.shop!.map(o=>o.cost),[SHOP.healCost,SHOP.affixCost])
  const loaded=restore(save(r0)); assert.equal(loaded.reserve,left); assert.deepEqual(loaded.shop,r0.shop)
  // 净回血与超上限：预览和实际扣血/回血一致。
  const hero0=r0.actors[0]; r0.gold=200; hero0.hp=hero0.maxHp-5
  const pvHeal=previewOffer(r0,0)!
  assert.equal(pvHeal.netHeal,5); assert.equal(pvHeal.entry.hp,Math.min(hero0.maxHp,hero0.hp+5+ruleOf(r0.rule).roomHeal))
  assert.equal(pvHeal.canBuy,true)
  assert.equal(shopBuy(r0,0),true); assert.equal(hero0.hp,hero0.maxHp)
  assert.equal(shopLeave(r0),true); assert.equal(r0.phase,'battle'); assert.equal(r0.room,1); assert.equal(r0.reserve,left)
  assert.deepEqual(restore(save(r0)).reserve,left)
  // 满血禁止购药（净回血为 0），过量治疗截顶。
  const full=reachChoice(2,0); full.visitShop=true; assert.equal(choose(full,0),true)
  full.gold=100; full.actors[0].hp=full.actors[0].maxHp
  assert.equal(previewOffer(full,0)!.reason,'full'); assert.equal(previewOffer(full,0)!.canBuy,false)
  assert.equal(shopBuy(full,0),false); assert.equal(full.gold,100); assert.equal(full.shop![0].sold,false)
  // 换房预览与实际一致（先买药再到下一房）。
  const pre=reachChoice(2,0); pre.visitShop=true; assert.equal(choose(pre,0),true)
  const hpre=pre.actors[0]; pre.gold=100; hpre.hp=Math.min(hpre.maxHp,Math.max(1,hpre.maxHp-50))
  const pvPre=previewOffer(pre,0)!
  assert.equal(shopBuy(pre,0),true)
  assert.equal(pre.actors[0].hp,pvPre.hp)
  assert.equal(shopLeave(pre),true)
  assert.equal(pre.actors[0].hp,pvPre.entry.hp,'同源预览应与实际入场血一致')
  assert.equal(pre.actors[0].maxHp,pvPre.entry.maxHp)

  // 第二店预留卡按首店价出售；少一金买不起，恰好够钱可买；到店即清空预留字段。
  const r1=reachChoice(2,1); assert.ok(r1.reserve)
  const resId=r1.reserve!; r1.visitShop=true
  const pickIdx=r1.choices.findIndex(id=>id!==resId); assert.ok(pickIdx>=0)
  assert.equal(choose(r1,pickIdx),true); assert.equal(r1.phase,'shop'); assert.equal(r1.reserve,null)
  const upIdx=r1.shop!.findIndex(o=>o.kind==='upgrade')
  const upOffer=r1.shop![upIdx] as {kind:'upgrade';id:string;cost:number;sold:boolean;reserved?:boolean}
  assert.equal(upOffer.id,resId); assert.equal(upOffer.reserved,true); assert.equal(upOffer.cost,SHOP.upgradeCost[0])
  assert.deepEqual(restore(save(r1)),r1)
  const reservedCost=SHOP.upgradeCost[0]
  r1.gold=reservedCost-1
  assert.equal(previewOffer(r1,upIdx)!.reason,'gold'); assert.equal(shopBuy(r1,upIdx),false)
  r1.gold=reservedCost
  const pv30=previewOffer(r1,upIdx)!; assert.equal(pv30.canBuy,true); assert.equal(pv30.goldAfter,0)
  assert.equal(shopBuy(r1,upIdx),true); assert.equal(r1.gold,0); assert.ok(r1.upgrades.includes(resId))
  assert.equal(shopLeave(r1),true); assert.equal(r1.room,2); assert.equal(r1.reserve,null)
  // 预留卡已取得：第二店按普通货架补位，不按首店价。
  const r2=reachChoice(2,1); const res2=r2.reserve!; r2.visitShop=true
  let pick2=r2.choices.indexOf(res2)
  if(pick2<0){ r2.choices=r2.choices.map(id=>id===res2?id:id); if(!r2.choices.includes(res2)){ const at=r2.choices.findIndex(id=>id!==res2); r2.choices[at]=res2 } pick2=r2.choices.indexOf(res2) }
  assert.ok(pick2>=0); assert.equal(choose(r2,pick2),true); assert.equal(r2.phase,'shop')
  const off2=r2.shop!.find(o=>o.kind==='upgrade') as {kind:'upgrade';id:string;cost:number;reserved?:boolean}
  assert.ok(off2); assert.equal(off2.reserved,false); assert.notEqual(off2.id,res2); assert.equal(off2.cost,SHOP.upgradeCost[1])

  // 增血上限与差额：生命上限强化购买前后的净回血/入场血预览与实际一致。
  const rp=reachChoice(2,1); rp.reserve=null; rp.visitShop=true; rp.gold=SHOP.upgradeCost[1]; rp.choices=['blade','spark','ruby']
  assert.equal(choose(rp,0),true); assert.equal(rp.phase,'shop')
  const h=rp.actors[0]; h.hp=h.maxHp-5
  rp.shop![1]={kind:'upgrade',id:'plate',cost:SHOP.upgradeCost[1],sold:false,reserved:false}
  const pvPlate=previewOffer(rp,1)!
  assert.equal(pvPlate.maxHp,h.maxHp+20)
  assert.equal(pvPlate.entry.hp,Math.min(h.maxHp+20,h.hp+20+ruleOf(rp.rule).roomHeal))
  assert.ok(pvPlate.entryDelta>0)
  assert.equal(shopBuy(rp,1),true); assert.equal(rp.actors[0].maxHp,pvPlate.maxHp); assert.equal(rp.actors[0].hp,pvPlate.hp)
  assert.equal(shopLeave(rp),true); assert.equal(rp.phase,'battle'); assert.equal(rp.room,2); assert.equal(rp.actors[0].hp,pvPlate.entry.hp)

  // 幽泉命中：新规则清场直接选卡（不进入 event 页），商店药剂被幽泉替换，净回血禁购与直接走跳过。
  let springRun:Run|null=null
  for(let seed=1;seed<=80&&!springRun;seed++){
    const r=createRun(seed,'knight','default','normal',false,CLASSIC_PLAN); start(r)
    let guard=0; while(r.phase==='battle'&&guard++<200000)step(r)
    if(r.phase==='choice'&&r.spring)springRun=r
  }
  assert.ok(springRun,'应存在新规则幽泉命中样本')
  const sr=restore(save(springRun!))
  assert.equal(sr.phase,'choice'); assert.equal(sr.event,null)
  assert.deepEqual(restore(save(sr)),sr)
  sr.gold=50; sr.actors[0].hp=10; assert.equal(choose(sr,0),true); assert.equal(sr.phase,'shop')
  const sp=previewOffer(sr,0)!
  assert.equal(sp.netHeal,Math.min(sr.actors[0].maxHp,10+events[0].heal)-10)
  const healOffer=sr.shop![0]
  assert.equal(healOffer.kind,'heal')
  if(healOffer.kind==='heal'){assert.equal(healOffer.spring,true);assert.equal(healOffer.cost,events[0].cost)}
  assert.equal(healAmountOf(healOffer),events[0].heal)
  assert.equal(shopBuy(sr,0),true); assert.equal(sr.gold,50-events[0].cost); assert.equal(sr.actors[0].hp,10+events[0].heal)
  const sf=structuredClone(springRun!); sf.visitShop=true; sf.gold=50; sf.actors[0].hp=sf.actors[0].maxHp
  assert.equal(choose(sf,0),true); assert.equal(sf.phase,'shop')
  assert.equal(previewOffer(sf,0)!.reason,'full'); assert.equal(shopBuy(sf,0),false)
  const sd=restore(save(springRun!)); sd.visitShop=false
  assert.equal(choose(sd,0),true); assert.equal(sd.phase,'battle'); assert.equal(sd.room,1); assert.equal(sd.spring,false)

  // 存档校验：非法关间安排、预留标记与幽泉价格均拒绝。
  const shopBase=full // full shop state room0
  const tamper=(source:Run,mutate:(s:any)=>void,label:string)=>{const s=JSON.parse(save(source));mutate(s);assert.throws(()=>restore(JSON.stringify(s)),/无效存档/,label)}
  tamper(shopBase,s=>{s.visitShop='yes'},'非布尔安排')
  tamper(shopBase,s=>{s.reserve='nope'},'未知预留卡')
  tamper(shopBase,s=>{s.actors[0].hp=1;s.phase='battle';s.spring=true},'战斗中残留幽泉')
  tamper(sf,s=>{s.shop[0].cost=18},'幽泉按普通药剂价')
  tamper(sf,s=>{s.shop[0].spring=false},'幽泉标记与价格不符')
  assert.equal(r1.room,2); tamper(r1,s=>{s.reserve='blade'},'第三房残留预留')
  const rv=reachChoice(2,1); rv.visitShop=true
  const rvRes=rv.reserve!; assert.equal(choose(rv,rv.choices.findIndex(id=>id!==rvRes)),true)
  const rvUp=rv.shop!.findIndex(o=>o.kind==='upgrade')
  tamper(rv,s=>{s.shop[rvUp].cost=29},'预留价被篡改')
  tamper(shopBase,s=>{s.shop[1].reserved=true},'首店词条伪造预留')
})

test('E12 霜华新星与冷缩分工：并集目标、失霜、单首领、替换失效、两职业冷却与存档',()=>{
  // 进化表与校验：同一对材料（回响+寒霜）在骑士进化天罚、祭司进化霜华新星。
  assert.equal(evolutionFor('priest',['echo','ice'],'frostburst')?.id,'frostnova')
  assert.equal(evolutionFor('knight',['echo','ice'],'arc')?.id,'judgment')
  for(const owned of [['echo','ice'],['ice','echo'],new Set(['echo','ice'])]) assert.equal(evolutionFor('priest',owned,'frostburst')?.id,'frostnova')
  assert.throws(()=>validate({evolutions:evolutions.map(e=>e.id==='frostnova'?{...e,targets:'all' as any}:e)}),/内容校验失败/)

  const oldSpawns=rooms[0].spawns
  rooms[0].spawns=[
    {monster:'bones',x:1,z:0},{monster:'gel',x:-3.2,z:-3.0},
    {monster:'bones',x:-3.0,z:3.2},{monster:'gel',x:3.2,z:3.0},
  ]
  try{
    const room=(ups:string[]=['echo','ice'],auto=false)=>{
      const r=createRun(2,'priest','default','normal',false,CLASSIC_PLAN)
      r.upgrades=ups; start(r); r.auto=auto
      const h=r.actors[0]
      Object.assign(h,{x:0,z:0,cooldown:999,action:'',progress:0,motion:'idle',crit:0})
      r.cooldowns=r.cooldowns.map(()=>0)
      const e1=r.actors[1],e2=r.actors[2],e3=r.actors[3],e4=r.actors[4]
      Object.assign(e1,{x:1,z:0,chill:0,hp:e1.maxHp,shield:0,action:'',cooldown:0})
      Object.assign(e2,{x:-3.2,z:-3.0,chill:4,hp:e2.maxHp,shield:0})
      Object.assign(e3,{x:-3.0,z:3.2,chill:0,hp:e3.maxHp,shield:0})
      Object.assign(e4,{x:3.2,z:3.0,chill:4,hp:e4.maxHp,shield:0})
      return {r,h,e1,e2,e3,e4}
    }
    const castFrost=(setup:{r:Run;h:any})=>{
      const {r}=setup
      assert.equal(useSkill(r,0),true)
      const events:GameEvent[]=[]
      for(let i=0;i<200;i++){events.push(...step(r));if(events.some(e=>e.type==='hit-result'&&e.move==='frostburst'))break}
      const hits=events.filter((e):e is HitResultEvent=>e.type==='hit-result'&&e.move==='frostburst')
      return {hits,events}
    }
    const hpBefore=(a:any)=>a.maxHp-a.hp

    // 远处带霜 + 近身普通：并集命中，远带霜享受寒霜剑伤加成，未带霜远处不中。
    {
      const s=room()
      const {hits}=castFrost(s)
      assert.deepEqual(hits.map(e=>e.target),[1,2,4],'近身与带霜敌人取并集')
      assert.equal(hits.length,3)
      assert.deepEqual(hits.map(e=>e.damage),[23,31,31])
      assert.equal(hpBefore(s.e1),23);assert.equal(hpBefore(s.e2),31);assert.equal(hpBefore(s.e4),31);assert.equal(s.e3.hp,s.e3.maxHp)
      assert.equal(s.r.guard!.lock,null)
    }
    // 失霜：远处目标在前摇中寒霜到期归零，不再被霜华新星选中。
    {
      const s=room()
      s.e2.chill=0.04;s.e4.chill=0.04
      const {hits}=castFrost(s)
      assert.deepEqual(hits.map(e=>e.target),[1])
      assert.equal(hpBefore(s.e2),0);assert.equal(hpBefore(s.e4),0);assert.equal(s.e2.chill,0);assert.equal(s.e4.chill,0)
    }
    // 近身兼带霜：并集去重，只结算一次并享受寒霜加成。
    {
      const s=room()
      s.e1.chill=4
      const {hits}=castFrost(s)
      assert.deepEqual(hits.map(e=>e.target),[1,2,4])
      assert.equal(hits.filter(e=>e.target===1).length,1)
      assert.equal(hits[0].damage,30)
    }
    // 普通霜爆保持近身：未进化时只打近身范围，远处带霜敌人不中。
    {
      const s=room(['echo'])
      const {hits}=castFrost(s)
      assert.deepEqual(hits.map(e=>e.target),[1])
      assert.equal(hits[0].damage,20) // round(14*1.5 - 1)
      assert.equal(hpBefore(s.e2),0);assert.equal(hpBefore(s.e4),0)
    }
    // 自动施放条件与实际目标一致：有远处带霜敌人时自动选择进化霜爆（先接近），无带霜时改选星辉远射。
    {
      const s=room(['echo','ice'],true)
      s.e1.x=-3.2;s.e1.z=-3.0;s.e1.chill=0
      s.e3.x=3.4;s.e3.z=-3.0;s.e3.chill=0
      assert.ok(frostburstTargets(s.r,s.h,skillsFor('priest')[0],true).length>0)
      // 让冰雪目标存在：自动优先选进化霜爆，因最近目标超出近身范围而先走位。
      const s2=room(['echo','ice'],true)
      s2.e1.x=-3.2;s2.e1.z=-3.0;s2.e1.chill=0
      s2.e3.x=3.4;s2.e3.z=-3.0;s2.e3.chill=0
      step(s2.r)
      assert.equal(s2.h.action,'');assert.equal(s2.h.motion,'run','有带霜目标时自动选霜爆并接近')
      // 去掉所有寒霜后不再选近身霜爆，改选星辉远程施法。
      const s3=room(['echo','ice'],true)
      s3.e1.x=3.0;s3.e1.z=0;s3.e1.chill=0
      s3.e2.x=3.2;s3.e2.z=-3.0;s3.e2.chill=0
      s3.e3.x=-3.0;s3.e3.z=-3.2;s3.e3.chill=0
      s3.e4.x=3.0;s3.e4.z=3.2;s3.e4.chill=0
      assert.equal(frostburstTargets(s3.r,s3.h,skillsFor('priest')[0],true).length,0)
      step(s3.r)
      assert.equal(s3.h.action,'starlight','无带霜目标时改用远程技能')
    }
    // 单首领：只命中一次、不重复结算。
    rooms[0].spawns=[{monster:'forge',x:1,z:0}]
    {
      const r=createRun(2,'priest','default','normal',false,CLASSIC_PLAN)
      r.upgrades=['echo','ice'];start(r);r.auto=false
      const h=r.actors[0],b=r.actors[1]
      Object.assign(h,{x:0,z:0,cooldown:999,action:'',progress:0,motion:'idle',crit:0});r.cooldowns=[0,0,0,0]
      Object.assign(b,{x:1,z:0,chill:4,hp:b.maxHp,shield:0,action:'',cooldown:0,progress:0,turns:0})
      assert.equal(useSkill(r,0),true)
      const events:GameEvent[]=[]
      for(let i=0;i<200;i++){events.push(...step(r));if(events.some(e=>e.type==='hit-result'&&e.move==='frostburst'))break}
      const hits=events.filter((e):e is HitResultEvent=>e.type==='hit-result'&&e.move==='frostburst')
      assert.equal(hits.length,1);assert.equal(hits[0].target,1)
      assert.equal(hits[0].damage,29) // round(14*1.7*1.3 - 2)
      assert.equal(b.maxHp-b.hp,29)
    }
    rooms[0].spawns=oldSpawns.slice(0,4)
  }finally{rooms[0].spawns=oldSpawns}

  // 冷缩分工（两职业）：沙漏→攻击技能，晶石→盾疗技能，疾驰→全部；替换词条后失效并夹紧冷却。
  for(const cls of ['knight','priest']){
    const r=createRun(2,cls);start(r);r.upgrades=['hourglass','prism']
    const bar=skillsFor(cls)
    for(const [i,s] of bar.entries()){
      const support=s.effect.type==='guard'||s.effect.type==='heal'
      const expect=s.cooldown*(1-(support?0.28:0.2))
      assert.ok(Math.abs(cooldown(r,i)-expect)<1e-9,cls+' '+s.id+' 分工冷却')
      assert.ok(Math.abs(cooldown(r,i)-s.cooldown*(1-(support?0.28:0.2)) )<1e-9)
    }
    r.affix='tempo'
    for(const [i,s] of bar.entries()){
      const support=s.effect.type==='guard'||s.effect.type==='heal'
      assert.ok(Math.abs(cooldown(r,i)-s.cooldown*(1-(support?0.38:0.3)))<1e-9,cls+' '+s.id+' 疾驰叠加')
    }
    assert.equal(setAffix(r,'edge'),true)
    for(const [i,s] of bar.entries()){
      const support=s.effect.type==='guard'||s.effect.type==='heal'
      assert.ok(Math.abs(cooldown(r,i)-s.cooldown*(1-(support?0.28:0.2)))<1e-9,cls+' '+s.id+' 替换后恢复')
    }
    // 词条说明对齐真实适用技能。
    assert.ok(rewards.find(x=>x.id==='hourglass')!.description.includes('攻击类技能'))
    assert.ok(rewards.find(x=>x.id==='prism')!.description.includes('防护与治疗'))
    assert.ok(affixes.find(a=>a.id==='tempo')!.description.includes('所有技能'))
  }
  // 两职业存档、冷却上限与候选/预览提示。
  const sessionOf=(run:Run,panel:any=null)=>({run,paused:true,low:false,speed:1 as const,panel,storage:'local' as const,revision:0,conflict:false,archive:emptyArchive(),imported:false,sound:false})
  for(const cls of ['knight','priest']){
    const r=createRun(2,cls);start(r)
    r.visitShop=false
    let g=0;while(r.phase==='battle'&&g++<200000)step(r)
    assert.equal(choose(r,0),true) // 进入第二房战斗（room1，标准升级数量合法）
    r.upgrades=['hourglass','prism']
    // 替换为无属性冷缩组合后同步英雄属性，保持存档合法。
    const st=derivedStats(r,0),hero=r.actors[0]
    Object.assign(hero,{atk:st.atk,def:st.def,crit:st.crit,maxHp:st.maxHp,hp:st.maxHp})
    r.affix='tempo'
    r.cooldowns=skillsFor(cls).map((_,i)=>cooldown(r,i))
    assert.deepEqual(restore(save(r)),r,cls+' 存档往返')
    // 冷却超过当前分工上限应拒绝。
    const tampered=JSON.parse(save(r));tampered.cooldowns[0]=cooldown(r,0)+0.1
    assert.throws(()=>restore(JSON.stringify(tampered)),/无效存档/,cls+' 冷却超限')
    // 旧规则 2 全技能叠加（沙漏+晶石 = 0.48）的剩余冷却落在新分工上限内，可原样恢复。
    const legacySave=JSON.parse(save(r));legacySave.affix=null
    skillsFor(cls).forEach((s,i)=>{legacySave.cooldowns[i]=s.cooldown*(1-0.2-0.28)})
    const legacyLoaded=restore(JSON.stringify(legacySave))
    skillsFor(cls).forEach((s,i)=>assert.ok(Math.abs(legacyLoaded.cooldowns[i]-s.cooldown*(1-0.2-0.28))<1e-9,cls+' 旧冷缩兼容 '+i))
    // 候选与预览提示：选卡页显示正确说明及进化提示。
    const ch=createRun(2,cls);start(ch);ch.upgrades=['ice'];ch.choices=['echo','hourglass','prism'];ch.phase='choice';ch.clearedAt=ch.roomTime
    const html=screen(sessionOf(ch))
    assert.ok(html.includes(cls==='knight'?'连环雷 → 天罚雷暴':'霜爆 → 霜华新星')&&html.includes('选后进化'))
    assert.ok(html.includes('攻击类技能')&&html.includes('防护与治疗'))
  }
  // 替换失效：从疾驰换锋刃后不再享有额外冷缩（冷却查询已在上方逐技能验证）。
  const tempoRun=createRun(2,'knight');start(tempoRun);tempoRun.upgrades=['hourglass'];tempoRun.affix='tempo'
  const beforeAttack=cooldown(tempoRun,0),beforeGuard=cooldown(tempoRun,2)
  setAffix(tempoRun,'edge')
  assert.ok(cooldown(tempoRun,0)>beforeAttack,'替换疾驰后攻击冷却回升')
  assert.ok(cooldown(tempoRun,2)>beforeGuard,'替换疾驰后盾技冷却回升')
  assert.equal(cooldown(tempoRun,2),skillsFor('knight')[2].cooldown,'无晶石时盾技不受沙漏影响')
})



test('E08 冰晶守卫第二阶段：开扇开场不连发、圆/扇边界、锁定阶段、折返冰扇与读档',()=>{
  const frost=monsters.find(m=>m.id==='frostguard')!
  assert.deepEqual(frostguardBoss.parry,{opening:'cone'})
  assert.ok(frost.boss?.cone)
  assert.equal(frost.boss?.parry?.opening,'cone')
  const cone=frostguardBoss.cone!, slam=frostguardBoss.slam

  const oldSpawns=rooms[0].spawns
  rooms[0].spawns=[{monster:'frostguard',x:0,z:0}]
  try{
    const room=(plan:'first'|'second'='second',ruleset:1|2=2)=>{
      const r=createRun(2,'knight','default','normal',false,CLASSIC_PLAN,ruleset)
      if(plan==='second')assert.equal(setGuardPlan(r,'second'),true)
      start(r);r.auto=false
      const h=r.actors[0],b=r.actors[1]
      Object.assign(h,{x:1,z:0,maxHp:5000,hp:5000,def:3,crit:0,cooldown:999,action:'',progress:0,motion:'idle',shield:0})
      Object.assign(b,{x:0,z:0,action:'',progress:0,cooldown:0,turns:0,motion:'idle',chill:0,hp:b.maxHp})
      return {r,h,b}
    }
    const hits=(events:GameEvent[],pred:(e:HitResultEvent)=>boolean)=>events.filter((e):e is HitResultEvent=>e.type==='hit-result'&&pred(e))

    // 扇边界：半径与张角含端点，边外不中；一阶段留招未锁定，命中按一阶段参数。
    const coneTrial=(place:(h:any,b:any)=>void)=>{
      const {r,h,b}=room('second')
      b.turns=cone.every[0]-1
      const opening=step(r)
      assert.equal(b.action,'cone');assert.equal(b.phase,1);assert.equal(b.duration,cone.duration[0])
      assert.equal(r.guard!.lock,null,'一阶段留招不锁定')
      const warn=opening.find(e=>e.type==='fx'&&e.fx==='warning')
      assert.ok(warn&&warn.type==='fx'&&warn.fx==='warning'&&warn.arc===cone.arc[0]&&warn.radius===cone.range[0])
      const inc=DT/b.duration
      while(b.progress+inc<IMPACT)step(r)
      place(h,b)
      const before=h.hp,events=step(r)
      const hit=hits(events,e=>e.move==='cone'&&e.source===1&&e.target===0)[0]
      return {r,h,b,hit,events,damaged:h.hp<before}
    }
    // 英雄普攻移动会在命中帧先向首领靠近 2.6*DT，半径边界按移动后的落点取样。
    const move=2.6*DT
    const inEdge=coneTrial((h,b)=>{h.x=b.x+cone.range[0]+move;h.z=b.z})
    assert.equal(inEdge.damaged,true);assert.equal(inEdge.hit?.outcome,'hit');assert.equal(inEdge.hit?.damage,42)
    assert.ok(inEdge.events.some(e=>e.type==='fx'&&e.fx==='frost'),'未接住的冰扇喷出寒霜吐息')
    const outRange=coneTrial((h,b)=>{h.x=b.x+cone.range[0]+move+0.05;h.z=b.z})
    assert.equal(outRange.damaged,false);assert.equal(outRange.hit?.outcome,'miss')
    const half=cone.arc[0]/2
    const angleEdge=coneTrial((h,b)=>{h.x=b.x+Math.cos(half)*2;h.z=b.z+Math.sin(half)*2})
    assert.equal(angleEdge.damaged,true);assert.equal(angleEdge.hit?.outcome,'hit')
    const outAngle=coneTrial((h,b)=>{h.x=b.x+Math.cos(half+0.03)*2;h.z=b.z+Math.sin(half+0.03)*2})
    assert.equal(outAngle.damaged,false);assert.equal(outAngle.hit?.outcome,'miss')

    // 圆边界：目标在锁定落点半径上命中，半径外落空；冰锤落点改冰裂，不冒火。
    const slamTrial=(offset:number)=>{
      const {r,h,b}=room('second')
      b.turns=3 // 下一动作 turns=4，阶段 I 每 3 次蓄力一次
      const opening=step(r)
      assert.equal(b.action,'slam');assert.equal(b.phase,1);assert.equal(b.duration,slam.duration[0])
      const warn=opening.find(e=>e.type==='fx'&&e.fx==='warning')
      assert.ok(warn&&warn.type==='fx'&&warn.fx==='warning'&&warn.radius===slam.radius[0])
      const aimX=b.aim.x,aimZ=b.aim.z,inc=DT/b.duration
      while(b.progress+inc<IMPACT)step(r)
      h.x=aimX+slam.radius[0]+offset;h.z=aimZ
      const before=h.hp,events=step(r)
      const hit=hits(events,e=>e.move==='slam'&&e.source===1&&e.target===0)[0]
      return {damaged:h.hp<before,hit,events}
    }
    const slamEdge=slamTrial(0)
    assert.equal(slamEdge.damaged,true);assert.equal(slamEdge.hit?.outcome,'hit');assert.equal(slamEdge.hit?.damage,45)
    assert.ok(slamEdge.events.some(e=>e.type==='fx'&&e.fx==='frost'),'冰卫冰锤落点是冰裂碎冰')
    assert.ok(slamEdge.events.some(e=>e.type==='fx'&&e.fx==='shock'&&e.tint==='frost'),'冰裂震环用寒霜色')
    assert.ok(!slamEdge.events.some(e=>e.type==='fx'&&e.fx==='fire'),'冰卫冰锤不冒火')
    const slamOut=slamTrial(0.04)
    assert.equal(slamOut.damaged,false);assert.equal(slamOut.hit?.outcome,'miss')
    assert.ok(slamOut.events.some(e=>e.type==='fx'&&e.fx==='frost'),'落空仍在原落点冰裂')

    // 接首招折返冰扇：半伤过盾、一次非暴击反击、不吸血不耗随机；反击来源与轨迹可辨。
    const parry=room('first')
    {
      const {r,h,b}=parry
      h.crit=1
      b.turns=cone.every[0]-1
      const opening=step(r)
      assert.equal(b.action,'cone');assert.equal(r.guard!.lock,'parry');assert.equal(b.phase,1)
      const warn=opening.find(e=>e.type==='fx'&&e.fx==='warning')
      assert.ok(warn&&warn.type==='fx'&&warn.fx==='warning'&&warn.arc===cone.arc[0])
      const rngBefore=r.rng
      const events:GameEvent[]=[]
      for(let i=0;i<200;i++){events.push(...step(r));if(events.some(e=>e.type==='hit-result'&&e.move==='cone'))break}
      const mine=hits(events,e=>e.move==='cone'&&e.source===1&&e.target===0)[0]
      assert.equal(mine.tactic,'parry');assert.equal(mine.outcome,'hit');assert.equal(mine.damage,21)
      assert.equal(mine.hpLoss,21);assert.equal(mine.crit,false)
      const counter=hits(events,e=>e.move==='counter')[0]
      assert.equal(counter.source,0);assert.equal(counter.target,1);assert.equal(counter.damage,12);assert.equal(counter.crit,false)
      assert.equal(r.rng,rngBefore,'接招与反击不消耗随机数')
      assert.equal(h.hp,5000-21);assert.equal(b.hp,b.maxHp-12)
      assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
      assert.ok(events.some(e=>e.type==='fx'&&e.fx==='rebound'&&e.tint==='frost'&&e.from.x===h.x&&e.from.z===h.z&&e.to.x===b.x&&e.to.z===b.z),'折返冰扇从英雄沿原路打回守卫')
      assert.ok(events.some(e=>e.type==='fx'&&e.fx==='ward'&&e.tint==='ward'))
      assert.ok(!events.some(e=>e.type==='fx'&&e.fx==='frost'),'被接住的冰扇不喷出吐息')
      assert.equal(r.keyResult?.kind,'parry');assert.equal(r.keyResult?.move,'cone');assert.equal(r.keyResult?.phase,1)
      assert.equal(keyResultSentence(r),'接首招挡下冰扇 · 减伤 21，反击 12')
    }

    // 留招截下开扇：二阶段首招固定开扇；零伤保盾无还击，护幕音画不炸开。
    {
      const {r,h,b}=room('second')
      h.shield=24;b.hp=Math.floor(b.maxHp*0.5);b.turns=5
      const opening=step(r)
      assert.equal(r.bossPhase,2);assert.equal(r.guard!.phase2Start,true);assert.equal(r.guard!.phase2Repeat,'cone')
      assert.equal(b.action,'cone');assert.equal(b.phase,2);assert.equal(b.duration,cone.duration[1])
      const warn=opening.find(e=>e.type==='fx'&&e.fx==='warning')
      assert.ok(warn&&warn.type==='fx'&&warn.fx==='warning'&&warn.arc===cone.arc[1]&&warn.radius===cone.range[1])
      assert.equal(r.guard!.lock,'reserve')
      const events:GameEvent[]=[]
      for(let i=0;i<200;i++){events.push(...step(r));if(events.some(e=>e.type==='hit-result'&&e.move==='cone'))break}
      const neg=hits(events,e=>e.move==='cone')[0]
      assert.equal(neg.tactic,'reserve');assert.equal(neg.outcome,'negated');assert.equal(neg.damage,50)
      assert.equal(neg.hpLoss,0);assert.equal(neg.absorbed,0)
      assert.equal(h.hp,5000);assert.equal(h.shield,24,'留招保留护盾')
      assert.equal(r.guard!.used,true);assert.equal(r.guard!.lock,null)
      assert.ok(events.some(e=>e.type==='fx'&&e.fx==='ward'&&e.tint==='guard'))
      assert.ok(!events.some(e=>e.type==='fx'&&(e.fx==='frost'||e.fx==='rebound'||e.fx==='shock')),'留招只显示护幕')
      assert.equal(keyResultSentence(r),'留招挡下冰扇 · 保住 24 盾')
      assert.equal(hits(events,e=>e.move==='counter').length,0)
    }

    // 开扇开场后的下一招不紧接着再次开扇：开场落在 turns=7 时，原本 turns=8 会再次开扇，改为普攻并恢复节奏。
    {
      const {r,h,b}=room('first')
      b.hp=Math.floor(b.maxHp*0.5);b.turns=6 // 开场动作 turns=7，下一动作 turns=8
      const openEv=step(r)
      assert.equal(b.action,'cone');assert.equal(b.phase,2);assert.equal(r.guard!.phase2Repeat,'cone')
      assert.equal(r.guard!.lock,'parry')
      const openWarn=openEv.find(e=>e.type==='fx'&&e.fx==='warning')
      assert.ok(openWarn&&openWarn.type==='fx'&&openWarn.fx==='warning'&&openWarn.arc===cone.arc[1]&&openWarn.radius===cone.range[1])
      // 预警起手后移到身后：朝 +X 锁定的开扇打不到，落空释放锁定并保留机会。
      h.x=-2.4;h.z=0
      let ended=false
      const castEvents:GameEvent[]=[]
      for(let i=0;i<200;i++){const ev=step(r);castEvents.push(...ev);if(!b.action){ended=true;break}}
      assert.ok(ended)
      assert.ok(castEvents.some(e=>e.type==='hit-result'&&e.move==='cone'&&e.outcome==='miss'))
      assert.equal(r.guard!.used,false);assert.equal(r.guard!.lock,null)
      let next=''
      for(let i=0;i<200;i++){step(r);if(b.action){next=b.action;break}}
      assert.equal(next,'basic','开扇开场后不接连再次开扇')
      assert.equal(r.guard!.phase2Repeat,null)
      let later=''
      for(let i=0;i<400;i++){step(r);if(b.action&&(b.action as string)!=='basic'){later=b.action;break}}
      assert.equal(later,'slam','跳过一次开扇后恢复二阶段节奏')
      // 开场落在 turns=6 时，下一动作 turns=7 本应重锤，不需要跳过。
      const second=room('first')
      second.b.hp=Math.floor(second.b.maxHp*0.5);second.b.turns=5
      step(second.r)
      assert.equal(second.b.action,'cone');assert.equal(second.b.phase,2)
      let next2=''
      for(let i=0;i<400;i++){step(second.r);if(second.b.action&&second.b.action!=='cone'){next2=second.b.action;break}}
      assert.equal(next2,'slam')
      assert.equal(second.r.guard!.phase2Repeat,null)
    }

    // 寒霜减速：寒霜不拖慢蓄力与开扇前摇，减速计时照常流逝。
    const castFrames=(chill:number)=>{
      const {r,h,b}=room('second')
      b.turns=cone.every[0]-1
      if(chill)b.chill=chill
      step(r)
      assert.equal(b.action,'cone');assert.equal(b.duration,cone.duration[0])
      let frames=0,dmg=-1,left=b.chill
      while(frames++<300){const ev=step(r);const hit=hits(ev,e=>e.move==='cone'&&e.target===0)[0];if(hit){dmg=hit.damage;left=b.chill;break}}
      return {frames,dmg,left}
    }
    const normalCast=castFrames(0),chilledCast=castFrames(4)
    assert.equal(chilledCast.frames,normalCast.frames,'寒霜不拖慢开扇前摇')
    assert.equal(chilledCast.dmg,normalCast.dmg)
    assert.ok(chilledCast.left>0&&chilledCast.left<4,'减速计时在前摇中照常流逝')

    // 预警中跨半血：本招仍按起手锁定的阶段与形状结算，动作结束后转阶段并固定开扇。
    {
      const {r,h,b}=room('second')
      b.turns=cone.every[0]-1
      const warn=step(r)
      const warning=warn.find(e=>e.type==='fx'&&e.fx==='warning')
      assert.ok(warning&&warning.type==='fx'&&warning.fx==='warning'&&warning.radius===cone.range[0]&&warning.arc===cone.arc[0])
      assert.equal(b.phase,1);assert.equal(r.guard!.lock,null)
      b.hp=Math.floor(b.maxHp*0.5)
      const inc=DT/b.duration
      while(b.progress+inc<IMPACT)step(r)
      const ev=step(r)
      assert.equal(r.bossPhase,1,'动作结束前不转阶段')
      const hit=hits(ev,e=>e.move==='cone'&&e.source===1&&e.target===0)[0]
      assert.equal(hit.damage,42,'命中沿用阶段 I 威力')
      assert.ok(ev.some(e=>e.type==='fx'&&e.fx==='frost'&&Math.abs(e.radius-cone.range[0]*0.72)<1e-6))
      let sawOpen=false
      for(let i=0;i<300;i++){step(r);if((r.bossPhase as number)===2&&b.action==='cone'&&r.guard!.phase2Start){sawOpen=true;break}}
      assert.ok(sawOpen,'动作结束后转阶段并固定开扇')
      assert.equal(b.phase,2);assert.equal(b.duration,cone.duration[1])
    }

    // 致死记录沿用锁定招式：接首招仍倒下时记录冰扇致死来源。
    {
      const {r,h,b}=room('first')
      h.hp=10
      b.turns=cone.every[0]-1
      step(r)
      assert.equal(r.guard!.lock,'parry')
      const events:GameEvent[]=[]
      for(let i=0;i<200;i++){events.push(...step(r));if(events.some(e=>e.type==='hit-result'&&e.move==='cone'))break}
      const hit=hits(events,e=>e.move==='cone')[0]
      assert.equal(hit.tactic,'parry');assert.equal(hit.outcome,'lethal')
      assert.equal(h.hp,0)
      assert.equal(r.keyResult?.kind,'fatal');assert.equal(r.keyResult?.move,'cone');assert.equal(r.keyResult?.phase,1)
      assert.equal(keyResultSentence(r),'倒在冰扇 · 接招已用')
    }
    // 锁阶段 + 读档：预警中直接跨半血进入二阶段（enrage），本招仍按起手锁定的阶段结算与恢复。
    {
      const r=createRun(2,'knight','default','normal',false,CLASSIC_PLAN,2)
      assert.equal(setGuardPlan(r,'second'),true);start(r);r.auto=false
      const h=r.actors[0],b=r.actors[1]
      h.x=1;h.z=0;b.x=0;b.z=0;b.turns=cone.every[0]-1
      step(r)
      assert.equal(b.action,'cone');assert.equal(b.phase,1);assert.equal(r.guard!.lock,null)
      b.hp=Math.floor(b.maxHp*0.5)
      enrage(r,[],b)
      assert.equal(r.bossPhase,2);assert.equal(b.phase,1,'进行中的招式仍锁阶段 I')
      const resumed=restore(save(r))
      assert.deepEqual(resumed,r)
      const inc=DT/b.duration
      while(b.progress+inc<IMPACT){step(r);step(resumed)}
      const evA=step(r),evB=step(resumed)
      assert.deepEqual(evB,evA,'锁定阶段读档后下一步一致')
      const lockHit=evA.find(e=>e.type==='hit-result'&&e.move==='cone'&&e.source===1&&e.target===0) as HitResultEvent|undefined
      assert.ok(lockHit);assert.equal(lockHit.damage,42,'跨阶段仍按阶段 I 结算')
      assert.ok(evA.some(e=>e.type==='fx'&&e.fx==='frost'&&Math.abs(e.radius-cone.range[0]*0.72)<1e-6))
    }
  }finally{rooms[0].spawns=oldSpawns}

  // 真实第四房（非试装）：默认计划的冰卫房；二阶段固定开扇可读档，两职业都能在实战看到锥形预警。
  const realFrost=(seed:number,cls:string,plan:'first'|'second',stopOpening:boolean)=>{
    const r=createRun(seed,cls)
    if(r.guard!.plan!==plan)assert.equal(setGuardPlan(r,plan),true)
    start(r)
    let guard=0,sawCone=false,sawOpening=false,lastEvents:GameEvent[]=[]
    while((r.phase==='battle'||r.phase==='event'||r.phase==='shop'||r.phase==='choice')&&r.time<180&&guard++<300000){
      if(r.phase==='event'){eventSkip(r);continue}
      if(r.phase==='shop'&&r.shop){shop(r);continue}
      if(r.phase==='choice'){assert.equal(choose(r,0),true);continue}
      if(r.phase!=='battle')break
      lastEvents=step(r)
      if(r.room===SLOTS-1&&r.actors[1]?.name==='冰晶守卫'){
        if(lastEvents.some(e=>e.type==='fx'&&e.fx==='warning'&&e.arc))sawCone=true
        if(lastEvents.some(e=>e.type==='fx'&&e.fx==='warning'&&e.arc)&&r.bossPhase===2&&r.guard!.phase2Start)sawOpening=true
        if(stopOpening&&sawOpening)return {r,sawCone,sawOpening,lastEvents}
      }
    }
    return {r,sawCone,sawOpening,lastEvents}
  }
  for(const cls of ['knight','priest']){
    let seen=false,opening=false
    for(let seed=1;seed<=30&&!seen;seed++){
      if(rooms[createRun(seed,cls).plan[SLOTS-1]].spawns[0].monster!=='frostguard')continue
      const played=realFrost(seed,cls,'first',false)
      if(played.r.room===SLOTS-1&&played.sawCone){seen=true;opening=opening||played.sawOpening}
    }
    assert.ok(seen,cls+' 在真实第四房看到冰晶守卫锥形预警')
    assert.ok(opening,cls+' 在真实第四房看到二阶段固定开扇')
  }
  const openingRun=realFrost(2,'knight','second',true)
  assert.equal(openingRun.r.room,SLOTS-1);assert.equal(openingRun.r.actors[1].name,'冰晶守卫')
  assert.equal(openingRun.r.guard!.phase2Repeat,'cone');assert.equal(openingRun.r.guard!.lock,'reserve')
  assert.equal(openingRun.r.actors[1].action,'cone')
  const loaded=restore(save(openingRun.r))
  assert.deepEqual(loaded,openingRun.r)
  const tamper=(mutate:(s:any)=>void,label:string)=>{const s=JSON.parse(save(openingRun.r));mutate(s);assert.throws(()=>restore(JSON.stringify(s)),/无效存档/,label)}
  tamper(s=>{s.guard.phase2Repeat='slam'},'开扇标记与首领开场不符')
  tamper(s=>{s.guard.phase2Repeat='nope'},'未知开扇标记')
  tamper(s=>{s.guard.phase2Repeat='cone';s.guard.phase2Start=false},'未开场却有待检查标记')
  tamper(s=>{s.actors[1].phase=3},'非法动作阶段')
})

test('E15 新无尽首轮沿用经典三房，轮末休整后仅提交一次下一轮预告', () => {
  const r = toEndlessCamp(1)
  assert.equal(isCampEndless(r), true)
  assert.equal(r.endlessCamp, true)
  assert.equal(r.cycle, 0)
  assert.equal(r.room, SLOTS - 1)
  assert.equal(r.phase, 'camp')
  assert.equal(r.upgrades.length, 3)
  assert.ok(r.upgrades.every(id => rewards.some(x => x.id === id)))
  assert.equal(r.choices.length, 0)
  assert.equal(r.shop, null)
  assert.equal(r.event, null)
  assert.equal(r.keyResult, null)
  assert.equal(r.guard!.used, false)
  assert.equal(r.guard!.lock, null)
  assert.equal(r.guard!.phase2Start, false)
  assert.equal(r.guard!.phase2Repeat, null)
  assert.ok(r.cooldowns.every(v => v === 0))

  const camp0 = structuredClone(r)
  const candidate = r.camp!.candidate
  assert.ok(!r.upgrades.includes(candidate))
  assert.ok(rewards.some(x => x.id === candidate))
  assert.equal(r.camp!.rerolled, false)
  assert.equal(r.camp!.taken, false)
  assert.equal(r.camp!.healed, false)
  assert.equal(r.camp!.affixSold, false)

  const next = nextPlanOf(r.seed, r.cycle + 1, r.plan)
  assert.notDeepEqual(next, r.plan)
  assert.ok(plans.some(p => p.join(',') === next.join(',')))
  const html = screen(e15View(r))
  assert.ok(html.includes('轮末休整'))
  assert.ok(html.includes('下轮预告'))
  assert.ok(html.includes('首领馈赠'))
  assert.ok(html.includes(rewards.find(x => x.id === candidate)!.name))
  assert.ok(html.includes('确认离营'))
  for (const id of next) assert.ok(html.includes(rooms[id].name), '营地预告列出下一轮全部房间')

  assert.equal(campLeave(r), true)
  assert.equal(r.cycle, 1)
  assert.equal(r.room, 0)
  assert.equal(r.phase, 'battle')
  assert.equal(r.camp, null)
  assert.deepEqual(r.plan, next)
  assert.equal(campLeave(r), false)
  assert.equal(campReroll(r), false)

  // 第二轮起普通房直接进下一房：不生成选择、商店或泉眼事件。
  let steps = 0
  while (r.phase === 'battle' && r.room === 0 && steps++ < 200000) step(r)
  assert.equal(r.phase, 'battle')
  assert.equal(r.room, 1)
  assert.equal(r.choices.length, 0)
  assert.equal(r.shop, null)
  assert.equal(r.event, null)

  // 连续八轮：每轮均为合法四房计划，且前后两轮不连重。
  const chain = [camp0.plan]
  for (let cycle = 1; cycle < 8; cycle++) {
    const p = nextPlanOf(1, cycle, chain[cycle - 1])
    assert.ok(plans.some(q => q.join(',') === p.join(',')), '下一轮计划来自既有计划集')
    assert.notDeepEqual(p, chain[cycle - 1], '下一轮计划不连重')
    chain.push(p)
  }
  assert.ok(new Set(chain.map(p => p.join(','))).size > 1)
})

test('E15 营地恢复、换候选、铭文与满六换牌：先预览失效进化，截顶清冷却并可存档跨轮', () => {
  const r = toEndlessCamp(1)
  const h = r.actors[0]
  const view = () => e15View(r)
  r.gold = 200
  h.hp = 10
  const keyBeforeHeal = panelKey(view())
  assert.equal(campHeal(r), true)
  assert.equal(h.hp, 45)
  assert.equal(r.gold, 176)
  assert.equal(r.camp!.healed, true)
  assert.notEqual(panelKey(view()), keyBeforeHeal)
  assert.ok(screen(view()).includes('本轮已休整'))

  let copy = structuredClone(r)
  copy.actors[0].hp = copy.actors[0].maxHp
  copy.camp!.healed = false
  copy.gold = 100
  assert.equal(campHeal(copy), false, '满血不扣款治疗')
  assert.equal(copy.gold, 100)
  assert.equal(copy.camp!.healed, false)

  copy = structuredClone(r)
  copy.gold = 29
  const beforePoorReroll = copy.camp!.candidate
  assert.equal(campReroll(copy), false, '金币不足不换候选')
  assert.equal(copy.gold, 29)
  assert.equal(copy.camp!.candidate, beforePoorReroll)
  assert.equal(copy.camp!.rerolled, false)

  copy = structuredClone(r)
  copy.camp!.affixSold = false
  copy.gold = SHOP.affixCost - 1
  assert.equal(campAffix(copy, 'edge'), false, '金币不足不换铭文')
  assert.equal(copy.gold, SHOP.affixCost - 1)
  assert.equal(copy.affix, null)
  copy.gold = 100
  assert.equal(campAffix(copy, 'nope'), false, '拒绝未知铭文')
  assert.equal(copy.gold, 100)
  assert.equal(copy.affix, null)

  const oldCandidate = r.camp!.candidate
  assert.equal(campReroll(r), true)
  assert.notEqual(r.camp!.candidate, oldCandidate)
  assert.ok(!r.upgrades.includes(r.camp!.candidate))
  assert.ok(!r.upgrades.includes(oldCandidate))
  assert.equal(r.gold, 146)
  assert.equal(r.camp!.rerolled, true)
  assert.equal(campReroll(r), false, '本轮只能换一次候选')
  assert.equal(r.gold, 146)
  assert.deepEqual(restore(save(r)), r)

  assert.equal(campAffix(r, 'tempo'), true)
  assert.equal(r.affix, 'tempo')
  assert.equal(r.gold, 110)
  assert.equal(r.camp!.affixSold, true)
  assert.equal(campAffix(r, 'edge'), false, '本轮只能换一次铭文')
  assert.equal(r.gold, 110)
  assert.equal(r.affix, 'tempo')
  assert.equal(setGuardPlan(r, 'second'), true)
  assert.equal(r.guard!.plan, 'second')
  assert.equal(setGuardPlan(r, 'warp' as any), false)
  assert.equal(r.guard!.plan, 'second')
  assert.deepEqual(restore(save(r)), r)
  assert.ok(screen(view()).includes('本轮已在营地换过铭文'))
  assert.ok(screen(view()).includes('疾驰铭文'))

  const take = (id: string) => { r.camp!.taken = false; r.camp!.candidate = id; return campTake(r) }
  for (const id of ['echo', 'ice', 'blade']) {
    assert.equal(take(id), true)
    assert.ok(r.upgrades.includes(id))
  }
  assert.equal(r.upgrades.length, CAMP.upgradeLimit)
  assert.equal(r.camp!.taken, true)
  assert.ok(evolutionsFor('knight', r.upgrades).some(e => e.id === 'judgment'))
  assert.deepEqual(restore(save(r)), r)

  // 满六件：不点名替换无法收下；预览反复调用不改变生命与持有。
  r.camp!.taken = false
  r.camp!.candidate = 'spark'
  assert.equal(campTake(r), false)
  assert.equal(campTake(r, 6), false)
  assert.equal(campSwapPreview(r, 6), null)
  assert.equal(r.upgrades.length, 6)
  const snapshot = structuredClone(r)
  const echoIndex = r.upgrades.indexOf('echo')
  const lose = campSwapPreview(r, echoIndex)!
  assert.equal(lose.remove, 'echo')
  assert.equal(lose.add, 'spark')
  assert.ok(lose.lost.some(e => e.id === 'judgment'))
  assert.equal(lose.gained.length, 0)
  assert.equal(lose.before.atk, statsOf(r).atk)
  assert.ok(lose.after.crit > lose.before.crit, '赤焰之心替换雷鸣回响后暴击率上升')
  assert.equal(lose.hp, h.hp)
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(campSwapPreview(r, echoIndex), lose)
    assert.deepEqual(r, snapshot)
  }

  // 真正替换：失去先进化，属性立即重算，冷却清零；读档不丢、不重发。
  h.hp = h.maxHp - 3
  const hpBeforeTake = h.hp
  r.cooldowns = r.cooldowns.map(() => 0.5)
  assert.equal(campTake(r, echoIndex), true)
  assert.equal(r.upgrades[echoIndex], 'spark')
  assert.ok(!r.upgrades.includes('echo'))
  assert.ok(!evolutionsFor('knight', r.upgrades).some(e => e.id === 'judgment'))
  assert.equal(h.hp, Math.min(lose.after.maxHp, hpBeforeTake + Math.max(0, lose.after.maxHp - lose.before.maxHp)))
  assert.equal(h.atk, statsOf(r).atk)
  assert.equal(h.crit, statsOf(r).crit)
  assert.ok(r.cooldowns.every(v => v === 0))
  assert.deepEqual(restore(save(r)), r)

  // 反向换回 echo：先看到新进化，再收下。
  r.camp!.taken = false
  r.camp!.candidate = 'echo'
  const sparkIndex = r.upgrades.indexOf('spark')
  const gain = campSwapPreview(r, sparkIndex)!
  assert.ok(gain.gained.some(e => e.id === 'judgment'))
  assert.equal(campTake(r, sparkIndex), true)
  assert.ok(r.upgrades.includes('echo'))
  assert.ok(evolutionsFor('knight', r.upgrades).some(e => e.id === 'judgment'))
  assert.deepEqual(restore(save(r)), r)

  // 生命上限下降时截顶；上限增加时只按差值补血。
  r.camp!.taken = false
  r.camp!.candidate = 'spark'
  h.hp = h.maxHp - 3
  const plateIndex = r.upgrades.indexOf('plate')
  assert.ok(plateIndex >= 0)
  const trunc = campSwapPreview(r, plateIndex)!
  assert.equal(trunc.remove, 'plate')
  assert.equal(trunc.maxHp, trunc.before.maxHp - 20)
  assert.equal(trunc.hp, trunc.maxHp)
  assert.equal(campTake(r, plateIndex), true)
  assert.equal(h.maxHp, trunc.maxHp)
  assert.equal(h.hp, trunc.hp)
  assert.deepEqual(restore(save(r)), r)

  // 换回重盾，确认上限增量只按 20 点差值回补，并以满状态进入第二轮。
  r.camp!.taken = false
  r.camp!.candidate = 'plate'
  const sparkIndex2 = r.upgrades.indexOf('spark')
  assert.equal(campTake(r, sparkIndex2), true)
  assert.equal(h.maxHp, trunc.before.maxHp)
  assert.equal(h.hp, h.maxHp)
  assert.deepEqual([...r.upgrades].sort(), ['amber', 'blade', 'bloodedge', 'echo', 'ice', 'plate'])

  const goldBeforeLeave = r.gold
  assert.equal(campReroll(r), false, '收下后不能换候选')
  assert.equal(r.gold, goldBeforeLeave)
  assert.deepEqual(restore(save(r)), r)
  const planBeforeLeave = r.plan.slice()
  const expectedNext = nextPlanOf(r.seed, r.cycle + 1, r.plan)
  assert.equal(campLeave(r), true)
  assert.equal(r.cycle, 1)
  assert.equal(r.room, 0)
  assert.equal(r.phase, 'battle')
  assert.equal(r.camp, null)
  assert.deepEqual(r.plan, expectedNext)
  assert.notDeepEqual(r.plan, planBeforeLeave)

  const seen = new Set<string>()
  let guard = 0
  while (guard++ < 400000 && r.phase === 'battle' && r.time < 260) {
    step(r)
    seen.add(r.phase)
  }
  assert.equal(r.phase, 'camp')
  assert.equal(r.cycle, 1)
  assert.equal(r.room, SLOTS - 1)
  assert.ok(!seen.has('choice') && !seen.has('shop') && !seen.has('event'), '第二轮起无旧成长/商店/泉眼停顿')
  assert.deepEqual(r.plan, expectedNext)
  assert.deepEqual(restore(save(r)), r)
})

test('E15 轮末休整存档校验拒绝伪造候选、计数与阶段；离营后残留营地无效', () => {
  const r = toEndlessCamp(1)
  r.gold = 200
  assert.equal(campReroll(r), true)
  assert.equal(campHeal(r), true)
  for (const id of ['echo', 'ice', 'blade']) {
    r.camp!.taken = false
    r.camp!.candidate = id
    assert.equal(campTake(r), true)
  }
  const good = save(r)
  const base = JSON.parse(good)
  assert.deepEqual(restore(good), r)
  const bad = (mutate: (s: any) => void, label: string) => {
    const s = structuredClone(base)
    mutate(s)
    assert.throws(() => restore(JSON.stringify(s)), /无效存档/, label)
  }
  bad(s => { s.camp = null }, '休整阶段缺营地')
  bad(s => { s.camp.candidate = 'nope' }, '未知馈赠候选')
  bad(s => { s.camp.candidate = s.upgrades[0]; s.camp.taken = false }, '未收却已持有候选')
  bad(s => { s.camp.candidate = 'ruby'; s.camp.taken = true }, '已收下但未持有')
  bad(s => { s.upgrades.push('ruby') }, '持有超过六件')
  bad(s => { s.upgrades[1] = s.upgrades[0] }, '重复持有')
  bad(s => { s.camp.affixSold = true }, '没有铭文却标记售出')
  bad(s => { s.camp.rerolled = 2 }, '非法换候选计数')
  bad(s => { s.camp.taken = 1 }, '非布尔收下标记')
  bad(s => { s.room = 2 }, '轮末休整不在首领房')
  bad(s => { s.clearedAt = null }, '休整却未清场')
  bad(s => { s.gold = -1 }, '负数金币')

  const left = structuredClone(r)
  assert.equal(campLeave(left), true)
  assert.equal(left.phase, 'battle')
  const leftGood = save(left)
  assert.deepEqual(restore(leftGood), left)
  const residual = JSON.parse(leftGood)
  residual.camp = { candidate: 'ruby', rerolled: false, taken: false, healed: false, affixSold: false }
  assert.throws(() => restore(JSON.stringify(residual)), /无效存档/, '战斗中残留营地')

  const normal = createRun(1, 'knight', 'default', 'normal', false)
  normal.room = 3
  assert.equal(beginCamp(normal), false)
  assert.equal(campLeave(normal), false)
})

test('E16 轮换地脉与旧规则门禁', () => {
  assert.equal(conditionForCycle(0), null)
  assert.equal(conditionForCycle(1), 'drought')
  assert.equal(conditionForCycle(2), 'escort')
  assert.equal(conditionForCycle(3), 'drought')
  assert.equal(conditionForCycle(4), 'escort')
  assert.deepEqual(cycleConditions.map(c => c.id), ['drought', 'escort'])

  const fresh = createRun(1, 'knight', 'default', 'normal', true)
  assert.ok(fresh.ruleset >= 4)
  assert.equal(fresh.condition, null)
  assert.equal(fresh.borrow, null)
  assert.equal(fresh.borrowUsed, false)
  assert.equal(hasCycleRules(fresh), true)
  assert.equal(roomHealOf(fresh), 30)
  const camp = toEndlessCamp(1)
  assert.equal(camp.phase, 'camp'); assert.equal(camp.condition, null)
  assert.equal(camp.camp!.borrow, null)

  const calm = structuredClone(camp)
  calm.cycle = 1; calm.condition = 'drought'; calm.rule = 'normal'
  assert.equal(roomHealOf(calm), 15)
  calm.rule = 'hard'; assert.equal(roomHealOf(calm), 12)
  calm.cycle = 2; calm.condition = 'escort'
  assert.equal(roomHealOf(calm), 25)
  calm.rule = 'normal'; assert.equal(roomHealOf(calm), 30)
  calm.cycle = 3; calm.condition = 'drought'; assert.equal(roomHealOf(calm), 15)

  const old = createRun(1, 'knight', 'default', 'normal', true, undefined, 3)
  assert.equal(old.ruleset, 3)
  assert.equal(old.condition, null); assert.equal(old.borrow, null); assert.equal(old.borrowUsed, false)
  assert.equal(hasCycleRules(old), false); assert.equal(conditionForCycle(1), 'drought')
  assert.equal(roomHealOf(old), 30)
  assert.equal(hasCycleRules(createRun(1, 'knight', 'default', 'normal', false)), false)
})

test('E16 护送令：平距低 ID 取远，只给普通房最远存活敌人', () => {
  const m = (id: number, x: number, z: number, hp = 50) => ({ id, x, z, hp }) as any
  assert.equal(escortCarrier([m(0, 0, 0), m(1, 1, 0), m(2, 0, 1)])?.id, 1)
  assert.equal(escortCarrier([m(0, 0, 0), m(2, 1, 0), m(1, 0, 1)])?.id, 1)
  assert.equal(escortCarrier([m(0, 0, 0), m(1, 1, 0, 0), m(3, 4, 0), m(2, 2, 0)])?.id, 3)
  assert.equal(escortCarrier([m(0, 0, 0)])?.id, undefined)

  // 营地内把已完成轮次设为 1，离营即进入自然的第二轮（护送）与对应下一轮计划。
  const r = toEndlessCamp(14)
  r.cycle = 1
  assert.equal(campBorrow(r, 'hammer'), true)
  assert.equal(campLeave(r), true)
  assert.equal(r.cycle, 2); assert.equal(r.condition, 'escort'); assert.equal(r.room, 0)
  assert.equal(r.borrow, 'hammer'); assert.equal(r.borrowUsed, false)
  assert.equal(roomHealOf(r), 30)

  // 护送给最远存活敌人，不叠给其他敌人；首领房不生效；换房恢复至满血。
  let hpBefore = r.actors[0].hp
  for (let room = 0; room < SLOTS; room++) {
    assert.equal(r.room, room)
    if (room > 0) assert.equal(r.actors[0].hp, Math.min(r.actors[0].maxHp, hpBefore + roomHealOf(r)))
    hpBefore = r.actors[0].hp
    const enemies = r.actors.slice(1)
    if (room === SLOTS - 1) assert.ok(enemies.every(e => e.shield === 0), '首领房不加盾')
    else {
      const far = escortCarrier(r.actors)!.id
      assert.deepEqual(enemies.map(e => e.shield), enemies.map(e => e.id === far ? ESCORT_SHIELD : 0))
      assert.equal(enemies.filter(e => e.shield > 0).length, 1)
    }
    if (room < SLOTS - 1) assert.equal(advanceDirect(r), true)
  }
  assert.equal(r.room, SLOTS - 1)
})

test('E16 借招：重锤余震按落点溅射，每房一次且不伤英雄', () => {
  const r = toEndlessCamp(14)
  assert.equal(campBorrow(r, 'hammer'), true)
  assert.equal(campLeave(r), true)
  const hero = r.actors[0]
  const prepare = (positions: number[][], hps: number[]) => {
    hero.x = 0; hero.z = 0; hero.maxHp = 2000; hero.hp = 2000
    r.actors.slice(1).forEach((e, i) => {
      e.x = positions[i][0]; e.z = positions[i][1]; e.maxHp = Math.max(hps[i], e.maxHp); e.hp = hps[i]
      e.shield = 0; e.action = ''; e.progress = 0; e.cooldown = 99; e.duration = 1; e.target = 0; e.aim = { x: 0, z: 0 }
    })
  }
  prepare([[0.8, 0], [1.2, 0], [2.6, 0], [0.8, 1.5]], [1, 200, 200, 200])
  hero.action = 'basic'; hero.progress = IMPACT - 0.01; hero.duration = 1; hero.target = 1; hero.aim = { x: 0.8, z: 0 }
  const hits: HitResultEvent[] = []
  const collect = (evs: GameEvent[]) => {
    for (const e of evs) if (e.type === 'hit-result' && e.move.startsWith('borrow-')) hits.push(e)
  }
  let evs = step(r)
  collect(evs)
  assert.equal(evs.filter(e => e.type === 'text' && e.text === '熔火余震').length, 1)
  assert.deepEqual(hits.map(h => [h.source, h.target, h.move]), [[0, 2, 'borrow-hammer']])
  assert.equal(r.actors[1].hp, 0, '首个目标先被普攻击杀')
  assert.ok(r.actors[2].hp < 200, '落点附近第二名敌人吃到余震')
  assert.equal(r.actors[3].hp, 200, '半径外敌人不吃余震')
  assert.equal(r.actors[4].hp, 200, '半径外敌人不吃余震')
  assert.equal(hero.hp, 2000, '借招不伤英雄')
  assert.equal(r.borrowUsed, true)
  for (let i = 0; i < 220; i++) {
    const more = step(r); collect(more)
    assert.equal(more.filter(e => e.type === 'text' && e.text === '熔火余震').length, 0)
  }
  assert.deepEqual(hits.map(h => [h.source, h.target, h.move]), [[0, 2, 'borrow-hammer']])

  const reset = toEndlessCamp(14)
  assert.equal(campBorrow(reset, 'hammer'), true)
  assert.equal(campLeave(reset), true)
  reset.borrowUsed = true
  assert.equal(advanceDirect(reset), true)
  assert.equal(reset.room, 1); assert.equal(reset.borrow, 'hammer'); assert.equal(reset.borrowUsed, false)
})

test('E16 借招：寒霜回响沿锁定方向扇扫并施加 3 秒迟缓', () => {
  const r = toEndlessCamp(1)
  assert.equal(campBorrow(r, 'frost'), true)
  assert.equal(campLeave(r), true)
  const hero = r.actors[0]
  hero.x = 0; hero.z = 0; hero.maxHp = 2000; hero.hp = 2000
  const positions = [[0.8, 0], [1.4, 0], [-1.4, 0], [1.4, 2.4]]
  const hps = [1, 500, 500, 500]
  r.actors.slice(1).forEach((e, i) => {
    e.x = positions[i][0]; e.z = positions[i][1]; e.maxHp = Math.max(hps[i], e.maxHp); e.hp = hps[i]
    e.shield = 0; e.chill = 0; e.action = ''; e.progress = 0; e.cooldown = 99; e.duration = 1; e.target = 0; e.aim = { x: 0, z: 0 }
  })
  hero.action = 'basic'; hero.progress = IMPACT - 0.01; hero.duration = 1; hero.target = 1; hero.aim = { x: 0.8, z: 0 }
  const evs = step(r)
  assert.equal(evs.filter(e => e.type === 'text' && e.text === '寒霜回响').length, 1)
  const hits = evs.filter((e): e is HitResultEvent => e.type === 'hit-result' && e.move === 'borrow-frost')
  assert.deepEqual(hits.map(h => h.target), [2])
  assert.equal(r.actors[1].hp, 0)
  assert.ok(r.actors[2].hp < 500)
  assert.equal(r.actors[3].hp, 500, '背后敌人不被扇扫')
  assert.equal(r.actors[4].hp, 500, '张角外敌人不被扇扫')
  assert.ok(Math.abs(r.actors[2].chill - 3) <= 0.02, '施加 3 秒迟缓（扣除本帧自然衰减）')
  assert.equal(r.actors[3].chill, 0); assert.equal(r.actors[4].chill, 0)
  assert.equal(hero.chill, 0); assert.equal(hero.hp, 2000)
  assert.equal(r.borrowUsed, true)
})

test('E16 借招：普攻落空不触发，之后首次命中才兑现', () => {
  const r = toEndlessCamp(14)
  assert.equal(campBorrow(r, 'hammer'), true)
  assert.equal(campLeave(r), true)
  const hero = r.actors[0]
  hero.x = 0; hero.z = 0; hero.maxHp = 2000; hero.hp = 2000
  const positions = [[3.8, 0], [3.8, 0.2], [3.8, -0.2], [3.8, 0.4]]
  r.actors.slice(1).forEach((e, i) => {
    e.x = positions[i][0]; e.z = positions[i][1]; e.maxHp = 500; e.hp = 500
    e.shield = 0; e.action = ''; e.progress = 0; e.cooldown = 99; e.duration = 1; e.target = 0; e.aim = { x: 0, z: 0 }
  })
  hero.action = 'basic'; hero.progress = IMPACT - 0.01; hero.duration = 1; hero.target = 1; hero.aim = { x: 3.8, z: 0 }
  let evs = step(r)
  const miss = evs.find((e): e is HitResultEvent => e.type === 'hit-result' && e.source === 0 && e.move === 'basic')
  assert.equal(miss?.outcome, 'miss')
  assert.equal(r.borrowUsed, false)
  assert.equal(evs.some(e => e.type === 'text' && e.text === '熔火余震'), false)
  assert.equal(evs.some(e => e.type === 'hit-result' && e.move.startsWith('borrow-')), false)

  let firstHit = false
  let labelAtHit = false
  for (let i = 0; i < 5000 && !firstHit; i++) {
    const more = step(r)
    const hit = more.find((e): e is HitResultEvent => e.type === 'hit-result' && e.source === 0 && e.move === 'basic' && e.outcome !== 'miss')
    if (hit) {
      firstHit = true
      assert.equal(more.some(e => e.type === 'hit-result' && e.move === 'borrow-hammer'), true)
      labelAtHit = more.some(e => e.type === 'text' && e.text === '熔火余震')
    } else if (!r.borrowUsed) {
      assert.equal(more.some(e => e.type === 'text' && e.text === '熔火余震'), false, '命中前不出余震')
    }
  }
  assert.equal(firstHit, true, '之后应能追到并命中')
  assert.equal(labelAtHit, true)
  assert.equal(r.borrowUsed, true)
})

test('E16 借招 UI：营地可选可取消、锁住接招、HUD 刷新键包含地脉与借招状态', () => {
  const plain = (x: string) => x.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const r = toEndlessCamp(14)
  let html = screen(e15View(r)); let txt = plain(html)
  assert.ok(txt.includes('下轮地脉') && txt.includes('枯泉') && txt.includes('再下一轮') && txt.includes('护送'))
  assert.ok(txt.includes('下轮借招 · 每房一次'))
  assert.ok(html.includes('data-action="camp-borrow-hammer"') && !html.includes('data-action="camp-borrow-frost"'))
  assert.ok(html.includes('data-action="tactic-first"') && !/<button disabled type="button" data-action="tactic-first"/.test(html))
  const key0 = panelKey(e15View(r))

  assert.equal(campBorrow(r, 'hammer'), true)
  html = screen(e15View(r)); txt = plain(html)
  assert.ok(txt.includes('下轮借招 · 每房一次 · 已选 熔火余震'))
  assert.ok(txt.includes('取消借招 · 恢复接招'))
  assert.ok(html.includes('data-action="camp-borrow-clear"'))
  assert.ok(!html.includes('data-action="camp-borrow-hammer"'), '已选招不可重复点')
  assert.equal(campBorrow(r, 'frost'), false, '本次只可借锻王的招式')
  assert.ok(/<button disabled type="button" data-action="tactic-first"/.test(html))
  assert.ok(/<button disabled type="button" data-action="tactic-second"/.test(html))
  const key1 = panelKey(e15View(r))
  assert.notEqual(key0, key1)
  assert.ok(key1.includes('hammer'))
  assert.equal(borrowBlocksGuard(r), true)
  assert.equal(campBorrow(r, null), true)
  assert.equal(borrowBlocksGuard(r), false)
  assert.equal(campBorrow(r, 'hammer'), true)

  assert.equal(campLeave(r), true)
  const key2 = panelKey(e15View(r))
  assert.notEqual(key1, key2)
  assert.ok(key2.includes('drought:hammer:0'), key2)
  assert.equal(borrowBlocksGuard(r), true)
  assert.equal(r.phase, 'battle')
})

test('E16 借招存档与损坏防线：存活旧规则、拒绝错轮地脉与非法借招', () => {
  const camp = toEndlessCamp(1)
  assert.equal(campBorrow(camp, 'hammer'), false)
  assert.equal(campBorrow(camp, 'frost'), true)
  assert.deepEqual(restore(save(camp)), camp)
  const campJson = () => JSON.parse(save(camp))
  const badCamp = (mutate: (o: any) => void, re: RegExp) => {
    const o = campJson(); mutate(o)
    assert.throws(() => restore(JSON.stringify(o)), re)
  }
  badCamp(o => { o.camp.borrow = 'hammer' }, /休整/)
  badCamp(o => { delete o.camp.borrow }, /休整/)

  assert.equal(campLeave(camp), true)
  assert.deepEqual(restore(save(camp)), camp)
  const base = save(camp)
  const bad = (mutate: (o: any) => void, re: RegExp) => {
    const o = JSON.parse(base); mutate(o)
    assert.throws(() => restore(JSON.stringify(o)), re)
  }
  bad(o => { o.condition = 'escort' }, /轮换条件/)
  bad(o => { o.condition = null }, /轮换条件/)
  bad(o => { delete o.condition }, /轮换条件/)
  bad(o => { delete o.borrow }, /轮换条件/)
  bad(o => { o.borrow = 'nope' }, /借招/)
  bad(o => { o.borrowUsed = 1 }, /借招/)
  bad(o => { o.borrow = null; o.borrowUsed = true }, /借招/)
  bad(o => { o.condition = 'drought'; o.borrow = 'nope'; o.borrowUsed = false }, /借招/)

  const led = toEndlessCamp(1); led.cycle = 1
  assert.equal(campLeave(led), true)
  assert.equal(led.cycle, 2); assert.equal(led.condition, 'escort'); assert.equal(led.borrow, null)
  // 跳过首轮直接进入护送轮用于验档；补足该轮次应有的累计击杀数。
  led.kills = led.cycle * led.plan.reduce((n, i) => n + rooms[i].spawns.length, 0)
  assert.deepEqual(restore(save(led)), led)
  led.borrow = 'hammer'; led.borrowUsed = false
  assert.deepEqual(restore(save(led)), led)

  const none = toEndlessCamp(1)
  assert.equal(none.camp!.borrow, null)
  assert.equal(campLeave(none), true)
  assert.equal(none.borrow, null); assert.equal(none.borrowUsed, false)
  assert.deepEqual(restore(save(none)), none)
})
test('E18 执灯者：同帧击杀优先、超时护盾一次、选牌换牌与旧规则隔离', () => {
  const reachLamp = (ruleset: Ruleset = 5, chase = false) => {
    const r = createRun(6, 'knight', 'default', 'normal', false, [0,7,9,3], ruleset)
    start(r)
    while (r.phase === 'battle') step(r)
    assert.equal(r.phase, 'choice')
    if (chase) assert.equal(setLanternPlan(r, true), true)
    setVisitShop(r, false)
    choose(r, 0)
    return r
  }
  const late = reachLamp()
  assert.equal(late.lantern?.result, 'lit')
  assert.deepEqual(restore(save(late)).lantern, late.lantern)
  const expired = tickLantern(late, 6)
  assert.equal(expired, 'shielded')
  assert.equal(late.actors[2].shield, 0)
  assert.ok(late.actors.slice(1).some(a => a.shield > 0))
  const after = late.actors.map(a => a.shield)
  assert.equal(tickLantern(late, 7), undefined)
  assert.deepEqual(late.actors.map(a => a.shield), after)

  const early = reachLamp(5, true)
  assert.equal(early.lantern?.chase, true)
  assert.equal(step(early).length > 0 || early.actors[0].facing !== 0, true)
  const lamp = early.actors[2]
  lamp.hp = 0; lamp.motion = 'death'; lamp.action = ''; early.kills++
  assert.equal(tickLantern(early, 6), 'quenched')
  assert.ok(early.actors.every(a => a.shield === 0))
  for (let i = 0; i < 10000 && early.phase === 'battle'; i++) step(early)
  assert.equal(early.phase, 'choice')
  const before = structuredClone(early)
  assert.equal(rerollLanternChoices(early), true)
  assert.notDeepEqual(early.choices, before.choices)
  assert.equal(early.rng, before.rng); assert.equal(early.gold, before.gold)
  assert.deepEqual(restore(save(early)).choices, early.choices)
  assert.equal(rerollLanternChoices(early), false)
  assert.equal(reachLamp(4).lantern, null)
})
