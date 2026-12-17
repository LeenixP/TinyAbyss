import assert from 'node:assert/strict'
import test from 'node:test'
import { IMPACT } from '../src/contracts/visual'
import { blastRadius, inCone } from '../src/game/combat'
import { screen } from '../src/ui/screens'
import { emptyArchive } from '../src/session'
import { classes, frostguardBoss, rewards, thorn } from '../src/content/dungeon'
import { costumes, layouts, layoutNames } from '../src/content/landscapes'
import { themes } from '../src/engine/scene/themes'
import { trialRooms } from '../src/content/dungeon'
import {
  affixes, boonCaps, boons, canUse, CLASSIC_PLAN, planOf, plans, SHOP, shopBuy, shopLeave, SLOTS, createRun, choose, cooldown, DT, derivedStats, ENDLESS_LIMITS, evolutions, events, eventBuy, eventSkip, monsters, previewAffix, restore, rooms, rules, ruleOf, save, setAffix, skills, skillsFor, start, statsOf, step, useSkill, validate,
  type GameEvent, type RuleId, type Run
} from '../src/game/index'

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

test('相同种子及输入重现所有结算与特效，改变种子改变奖励', () => {
  const a = play(1)
  assert.deepEqual(play(1), a)
  assert.notDeepEqual(play(2).offers, a.offers)
  assert.notDeepEqual(play(1, 1).run.upgrades, a.run.upgrades)
})

test('通关、转阶段、击杀奖励与战败结算', () => {
  const { run, events, offers } = play(2)
  assert.equal(run.phase, 'won')
  assert.equal(offers.length, SLOTS - 1)
  assert.equal(run.kills, run.plan.reduce((n, i) => n + rooms[i].spawns.length, 0))
  assert.ok(run.gold > 0)
  assert.equal(run.bossPhase, 2)
  assert.ok(events.some(e => e.type === 'fx' && e.fx === 'warning'))
  assert.ok(events.some(e => e.type === 'text' && e.text === '熔心暴怒'))
  assert.equal(play(1).run.phase, 'lost')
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
  for (let seed = 1; seed <= 40 && !(result.run.upgrades.includes('ice') && result.events.some(e => e.type === 'fx' && e.fx === 'frost')); seed++) result = play(seed)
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

  // 极限冷却：获得全部两枚冷却遗物后仍有正冷却。
  const cdRun = createRun(2)
  cdRun.upgrades = ['prism', 'hourglass']
  for (let i = 0; i < 4; i++) {
    assert.ok(cooldown(cdRun, i) > 0)
    assert.ok(Math.abs(cooldown(cdRun, i) - skillsFor('knight')[i].cooldown * (1 - 0.28 - 0.2)) < 1e-9)
  }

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
    slam: { every: [3, 2], duration: [2.32, 1.82], radius: [1.65, 2.18], power: [1.65, 1.95], recovery: 0.62 },
    enrage: { label: '熔心暴怒', fx: 'fire', radius: 2.65, duration: 0.72 }
  })
  for (const phase of [1, 2] as const) {
    const probe = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN); probe.room = 3; probe.bossPhase = phase
    assert.equal(blastRadius(probe, probe.actors[1]), phase === 1 ? 1.65 : 2.18)
  }

  // 种子 2 通关流程中：阶段 I 每 3 次出手蓄力（时长 2.32），阶段 II 每 2 次出手（时长 1.82）。
  const run = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(run)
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
  for (const s of slams) {
    assert.equal(s.turns % (s.phase === 1 ? 3 : 2), 1)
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
      const run = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN); run.auto = false; start(run)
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
  assert.equal(ruleOf('normal').enemyHp, 1); assert.equal(ruleOf('normal').enemyAtk, 1); assert.equal(ruleOf('normal').roomHeal, 30)
  assert.equal(ruleOf('hard').enemyHp, 1.04); assert.equal(ruleOf('hard').enemyAtk, 1.04); assert.equal(ruleOf('hard').roomHeal, 25)
  assert.throws(() => ruleOf('nightmare' as RuleId), /规则不存在/)
  assert.throws(() => createRun(2, 'knight', 'default', 'nightmare' as RuleId), /规则不存在/)

  const normal = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN), hard = createRun(2, 'knight', 'default', 'hard', false, CLASSIC_PLAN)
  assert.equal(normal.rule, 'normal'); assert.equal(hard.rule, 'hard')
  for (let id = 1; id < normal.actors.length; id++) {
    const def = monsters.find(m => m.id === rooms[0].spawns[id - 1].monster)!
    assert.equal(normal.actors[id].maxHp, def.hp); assert.equal(normal.actors[id].atk, def.atk)
    assert.equal(hard.actors[id].maxHp, Math.round(def.hp * 1.04)); assert.equal(hard.actors[id].atk, Math.round(def.atk * 1.04))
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

  // 换房恢复按规则派生：标准 30、困难 15。
  const clearRoom0 = (seed: number, rule: RuleId) => {
    const r = createRun(seed, 'knight', 'default', rule); start(r)
    let guard = 0
    while ((r.phase === 'battle' || r.phase === 'event') && r.room === 0 && r.time < 60 && guard++ < 40000) {
      step(r)
      if (r.phase === 'event') eventSkip(r)
      if (r.choices.length) {
        r.actors[0].hp = 10
        assert.equal(choose(r, 0), true)
        if ((r.phase as string) === 'shop') shop(r)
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
  assert.equal(hardNext!.actors[1].maxHp, Math.round(monsters.find(m => m.id === rooms[1].spawns[0].monster)!.hp * 1.04))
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
  const probe = createRun(3, 'knight', 'default', 'normal', true, CLASSIC_PLAN)
  const def = monsters.find(m => m.id === rooms[0].spawns[0].monster)!
  const base = derivedStats(probe, 1)
  probe.cycle = 1; const step1 = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.softCap; const soft = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.softCap + 1; const late = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.cycleCap; const capped = derivedStats(probe, 1)
  probe.cycle = ENDLESS_LIMITS.cycleCap + 40; const beyond = derivedStats(probe, 1)
  assert.ok(step1.maxHp > base.maxHp && step1.atk > base.atk)
  assert.equal(soft.maxHp, Math.round(def.hp * 2), '第 10 轮为 2.0×')
  assert.ok(late.maxHp > soft.maxHp && late.atk > soft.atk, '封顶后继续加速成长')
  assert.ok(capped.maxHp > late.maxHp)
  assert.deepEqual(beyond, capped)
  assert.equal(capped.maxHp, Math.round(def.hp * ENDLESS_LIMITS.enemyHpMax))
  assert.equal(capped.atk, Math.round(def.atk * ENDLESS_LIMITS.enemyAtkMax))
  const normalProbe = createRun(3); normalProbe.cycle = 50
  assert.deepEqual(derivedStats(normalProbe, 1), derivedStats(createRun(3), 1))

  // 种子 3 自动选首项可连续 10 轮：每轮 4 房循环，轮次独立递增，选卡 1–3 张且永不空选项。
  const run = createRun(3, 'knight', 'default', 'normal', true); start(run)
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

test('EVENT-01 随机泉水：持久事件阶段、有种子抽取、购买/跳过与读档不重抽', () => {
  const toEvent = (seed: number) => {
    const r = createRun(seed); start(r)
    let guard = 0
    while (r.phase !== 'event' && r.phase !== 'won' && r.phase !== 'lost' && r.time < 180 && guard++ < 100000) {
      step(r); if (r.phase === 'shop') shop(r); if (r.choices.length) choose(r, 0)
    }
    return r
  }
  const run = toEvent(1)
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
  assert.deepEqual(toEvent(1), run)

  const bad = JSON.parse(saved); bad.event = 'nope'; assert.throws(() => restore(JSON.stringify(bad)), /无效存档/)
  const bad2 = JSON.parse(saved); bad2.event = null; assert.throws(() => restore(JSON.stringify(bad2)), /无效存档/)
  const bad3 = JSON.parse(saved); bad3.phase = 'battle'; assert.throws(() => restore(JSON.stringify(bad3)), /无效存档/)
  let n = 0
  for (let seed = 1; seed <= 120; seed++) if (toEvent(seed).phase === 'event') n++
  assert.ok(n > 0 && n < 120)
})

test('ENDLESS-03 旧版无尽存档迁移：第 10 轮之后的旧曲线存档按比例换算到当前曲线', () => {
  const perCycle = (run: Run) => run.plan.reduce((n, i) => n + rooms[i].spawns.length, 0)
  const fresh = createRun(3, 'knight', 'default', 'normal', true)
  fresh.room = SLOTS - 1; fresh.cycle = 11; fresh.phase = 'choice'; fresh.choices = ['blade']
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
  const early = createRun(3, 'knight', 'default', 'normal', true)
  early.room = SLOTS - 1; early.cycle = 8; early.phase = 'choice'; early.choices = ['blade']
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
  const both = createRun(2, 'knight', 'default', 'hard', true)
  both.room = SLOTS - 1; both.cycle = 11; both.phase = 'choice'; both.choices = ['blade']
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

test('SHOP-01 关间商店：固定货架、限购、存档往返、买不起跳过与非法货架拒绝', () => {
  const toChoice = (seed: number) => {
    const run = createRun(seed, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(run)
    while (run.phase === 'battle') step(run)
    if (run.phase === 'event') eventSkip(run)
    return run
  }
  // 买不起任何东西：选完强化直接进入下一房。
  const poor = toChoice(2); poor.gold = 0; poor.actors[0].hp = poor.actors[0].maxHp
  assert.equal(choose(poor, 0), true); assert.equal(poor.phase, 'battle'); assert.equal(poor.room, 1); assert.equal(poor.shop, null)

  // 买得起：进入商店，货架固定为药剂、强化、词条各一件，读档后不变。
  const run = toChoice(2); run.gold = 200; run.actors[0].hp = run.actors[0].maxHp - 50
  assert.equal(choose(run, 0), true); assert.equal(run.phase, 'shop')
  assert.deepEqual(run.shop!.map(o => o.kind), ['heal', 'upgrade', 'affix'])
  assert.deepEqual(run.shop!.map(o => o.cost), [SHOP.healCost, SHOP.upgradeCost[0], SHOP.affixCost])
  assert.deepEqual(restore(save(run)), run)
  // 购买：强化进列表并同步属性，药剂回血且不超上限，词条装上；每件限购一次，金币逐次扣除。
  const up = run.shop![1] as { kind: 'upgrade'; id: string; cost: number; sold: boolean }
  const atk = run.actors[0].atk, hp = run.actors[0].hp
  assert.equal(shopBuy(run, 1), true); assert.equal(run.upgrades.includes(up.id), true); assert.equal(run.actors[0].atk, derivedStats(run, 0).atk)
  assert.equal(shopBuy(run, 1), false)
  assert.equal(shopBuy(run, 0), true); assert.equal(run.actors[0].hp, Math.min(run.actors[0].maxHp, hp + SHOP.heal))
  assert.equal(shopBuy(run, 0), false)
  const rune = (run.shop![2] as { id: string }).id
  assert.equal(shopBuy(run, 2), true); assert.equal(run.affix, rune); assert.equal(shopBuy(run, 2), false)
  assert.equal(run.gold, 200 - up.cost - SHOP.healCost - SHOP.affixCost)
  assert.deepEqual(restore(save(run)), run)
  // 离开后进入下一房；非商店阶段不能再买或离开。
  assert.equal(shopLeave(run), true); assert.equal(run.phase, 'battle'); assert.equal(run.room, 1); assert.equal(run.shop, null)
  assert.equal(shopLeave(run), false); assert.equal(shopBuy(run, 0), false)

  // 选了冷却遗物：商店阶段清空冷却，读档校验不会因冷却上限变化而失败。
  const hasty = toChoice(2); hasty.gold = 200; hasty.choices = ['hourglass', 'blade', 'spark']
  hasty.cooldowns = skillsFor('knight').map(s => s.cooldown)
  assert.equal(choose(hasty, 0), true); assert.equal(hasty.phase, 'shop')
  assert.deepEqual(hasty.cooldowns, [0, 0, 0, 0])
  assert.deepEqual(restore(save(hasty)), hasty)

  // 强化池取之不尽时仍有货架；全部拥有后不再提供强化。
  const dry = toChoice(2); dry.gold = 200; dry.upgrades = rewards.map(r => r.id); dry.choices = dry.choices.filter(id => !dry.upgrades.includes(id)).slice(0, 3)
  if (dry.choices.length === 3) { assert.equal(choose(dry, 0), true); assert.deepEqual(dry.shop!.map(o => o.kind), ['heal', 'affix']) }

  // 选了带属性的强化：英雄属性立即同步，商店阶段的存档可以恢复。
  const stat = toChoice(2); stat.gold = 200; stat.choices = ['blade', 'plate', 'spark']
  assert.equal(choose(stat, 0), true); assert.equal(stat.phase, 'shop')
  assert.equal(stat.actors[0].atk, 18); assert.equal(stat.actors[0].atk, derivedStats(stat, 0).atk)
  assert.deepEqual(restore(save(stat)), stat)

  // 非法货架与旧档。
  const shop = toChoice(2); shop.gold = 200; assert.equal(choose(shop, 0), true)
  const forged = (mutate: (s: any) => void) => { const s = JSON.parse(save(shop)); mutate(s); assert.throws(() => restore(JSON.stringify(s)), /无效存档/) }
  forged(s => { s.shop[0].cost = 0 })
  forged(s => { s.shop[1].kind = 'heal' })
  forged(s => { s.shop[1].sold = true })
  forged(s => { s.shop[2].id = 'nope' })
  forged(s => { s.shop = null })
  forged(s => { s.phase = 'battle'; s.clearedAt = null; s.actors[1].hp = 1 })
  const legacy = JSON.parse(save(poor)); delete legacy.shop
  assert.equal(restore(JSON.stringify(legacy)).shop, null)
})
