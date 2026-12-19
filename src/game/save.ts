import { IMPACT, motions } from '../contracts/visual'
import { affixes, boonCaps, borrowKinds, classes, events, LANTERN, rewards, rooms, SLOTS } from '../content/dungeon'
import { outfits } from '../content/landscapes'
import { CAMP, campBorrowOffer, CLASSIC_PLAN, cooldown, conditionForCycle, createRun, derivedStats, hasCycleRules, hasLantern, isCampEndless, latestRules, LEGACY_SHOP, mod, ownedUpgradeCount, ruleOf, setAffix, SHOP, shopPrice, skillsFor, unit, upgrades, validPlan, validRuleset } from './run'
import type { Point, Run } from './types'

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error('无效存档 · ' + field)
}

function scalar(v: unknown, max = 1e8, min = 0): v is number {
  return typeof v === 'number' && Number.isFinite(v) && min <= v && v <= max
}
function integer(v: unknown, max = 1e8) { return scalar(v, max) && Number.isInteger(v) }
function point(p: Point) { return p && scalar(p.x, 4.5, -4.5) && scalar(p.z, 4.5, -4.5) }

/** 旧版数值：祭司基础生命 125；无尽成长在第 10 轮封顶 2.0×/1.8×；困难规则先后用过三组倍率。 */
const LEGACY = { priestHp: 125, hardRules: [[1.15, 1.1], [1.05, 1.05], [1.04, 1.04]] }
/** 商店加入前的怪物基础生命与攻击；旧档里的敌人属性按这些数值保存。 */
const LEGACY_UNITS: Record<string, { hp: number; atk: number }> = {
  bones: { hp: 105, atk: 12 }, veteran: { hp: 152, atk: 14 }, gel: { hp: 80, atk: 10 }, thorn: { hp: 86, atk: 11 },
  forge: { hp: 545, atk: 26 }, frostguard: { hp: 548, atk: 25 }
}

/** 按旧版数值计算属性，用来识别旧存档；与当前数值相同的部分自然相等。 */
function legacyStats(r: Run, id: number, ruleHp = 1, ruleAtk = 1) {
  const def = unit(r, id)
  if (id === 0) return { maxHp: (def.id === 'priest' ? LEGACY.priestHp : def.hp) + mod(r, 'maxHp'), atk: 0 }
  const cycle = Math.min(Math.max(0, r.cycle), 10)
  const growHp = r.endless ? Math.min(2, 1 + 0.1 * cycle) : 1, growAtk = r.endless ? Math.min(1.8, 1 + 0.08 * cycle) : 1
  const base = LEGACY_UNITS[def.id] ?? def
  return { maxHp: Math.round(base.hp * ruleHp * growHp), atk: Math.round(base.atk * ruleAtk * growAtk) }
}

/**
 * 显式迁移旧存档：祭司基础生命、困难规则倍率、无尽成长曲线在再平衡中改过，旧档里的属性按旧公式保存。
 * 只有当存档中的属性恰好等于旧公式、而不等于当前公式时才换算；两者都不符的存档不动，交给后续校验拒绝。
 */
function migrate(r: Run) {
  try {
    const hero = r.actors[0]
    if (hero && r.classId === 'priest') {
      const next = derivedStats(r, 0), old = legacyStats(r, 0)
      if (hero.maxHp === old.maxHp && next.maxHp !== old.maxHp) {
        hero.hp = hero.hp > 0 ? Math.min(next.maxHp, hero.hp + next.maxHp - old.maxHp) : 0
        hero.maxHp = next.maxHp
      }
    }
    const enemies = r.actors.slice(1)
    for (const [ruleHp, ruleAtk] of r.rule === 'hard' ? LEGACY.hardRules : [[1, 1]]) {
      const legacy = enemies.map(a => legacyStats(r, a.id, ruleHp, ruleAtk))
      if (!enemies.every((a, i) => a && a.maxHp === legacy[i].maxHp && a.atk === legacy[i].atk)) continue
      enemies.forEach((a, i) => {
        const next = derivedStats(r, a.id)
        if (a.maxHp === next.maxHp && a.atk === next.atk) return
        a.hp = a.hp > 0 ? Math.min(next.maxHp, Math.round(a.hp * next.maxHp / a.maxHp)) : 0
        a.maxHp = next.maxHp
        a.atk = next.atk
      })
      break
    }
  } catch { /* 结构异常的存档交给后续校验给出明确错误 */ }
}

/** 保存所有计时、随机流和动作前摇，避免重载时重复结算或免费刷新技能。 */
export function save(run: Run): string {
  return JSON.stringify(run)
}

export function restore(json: string): Run {
  check(typeof json === 'string' && json.length <= 256 * 1024, '大小')
  let r: Run
  try { r = JSON.parse(json) } catch { throw new Error('存档不是有效的 JSON') }
  check(r && r.version === 1, '版本')
  if (r.ruleset === undefined) r.ruleset = 1
  check(validRuleset(r.ruleset), '规则版本')
  if (r.guard === undefined) r.guard = r.ruleset >= 2 ? { plan: 'first', used: false, lock: null, phase2Start: false, phase2Repeat: null } : null
  if (r.guard && r.guard.phase2Repeat === undefined) r.guard.phase2Repeat = null
  if (r.ruleset >= 2) {
    const g = r.guard
    check(g && (g.plan === 'first' || g.plan === 'second') && typeof g.used === 'boolean' &&
      (g.lock === null || g.lock === 'parry' || g.lock === 'reserve') && typeof g.phase2Start === 'boolean' &&
      (g.phase2Repeat === null || g.phase2Repeat === 'slam' || g.phase2Repeat === 'cone'), '接招')
    if (!g.phase2Start) check(g.phase2Repeat === null, '接招')
  } else check(r.guard === null, '接招')
  if (r.keyResult === undefined) r.keyResult = null
  if (r.ruleset < 2) check(r.keyResult === null, '关键结果')
  else if (r.keyResult !== null) {
    const k = r.keyResult
    check(k && typeof k === 'object' && (k.phase === 1 || k.phase === 2), '关键结果')
    if (k.kind === 'parry') check((k.move === 'slam' || k.move === 'cone') && integer(k.saved) && integer(k.counter) && typeof k.killed === 'boolean', '关键结果')
    else if (k.kind === 'reserve') check((k.move === 'slam' || k.move === 'cone') && integer(k.damage) && integer(k.shield), '关键结果')
    else if (k.kind === 'fatal') check(['slam', 'cone', 'basic'].includes(k.move) && (k.plan === 'first' || k.plan === 'second') && typeof k.used === 'boolean', '关键结果')
    else check(false, '关键结果')
  }
  if (r.affix === undefined) r.affix = null
  if (r.event === undefined) r.event = null
  if (r.outfit === undefined) r.outfit = 'default'
  if (r.rewarded === undefined) r.rewarded = false
  if (r.rule === undefined) r.rule = 'normal'
  if (r.endless === undefined) r.endless = false
  if (r.cycle === undefined) r.cycle = 0
  if (r.endlessCamp === undefined) r.endlessCamp = false
  if (r.camp === undefined) r.camp = null
  const hadCycleFields = r.condition !== undefined && r.borrow !== undefined && r.borrowUsed !== undefined
  const hadCampBorrow = r.phase === 'camp' && !!r.camp && typeof r.camp === 'object' && Object.hasOwn(r.camp, 'borrow')
  if (r.condition === undefined) r.condition = null
  if (r.borrow === undefined) r.borrow = null
  if (r.borrowUsed === undefined) r.borrowUsed = false
  if (r.lantern === undefined) r.lantern = null
  if (r.visitShop === undefined) r.visitShop = true
  if (r.spring === undefined) r.spring = false
  if (r.reserve === undefined) r.reserve = null
  check(typeof r.visitShop === 'boolean' && typeof r.spring === 'boolean' &&
    (r.reserve === null || (typeof r.reserve === 'string' && rewards.some(x => x.id === r.reserve))), '关间安排')
  if (!latestRules(r)) check(r.reserve === null && r.spring === false, '关间安排')
  if (r.room > 1 || r.phase === 'ready') check(r.reserve === null, '关间安排')
  if (!['choice', 'shop', 'event'].includes(r.phase)) check(r.spring === false, '关间安排')
  if (r.plan === undefined) r.plan = [...CLASSIC_PLAN]
  if (r.shop === undefined) r.shop = null
  check(validPlan(r.plan), '房间计划')
  check(r.rule === 'normal' || r.rule === 'hard', '规则')
  check(typeof r.endless === 'boolean' && integer(r.cycle, 9999) && (r.endless || r.cycle === 0), '轮次')
  check(typeof r.endlessCamp === 'boolean' && (!r.endlessCamp || (r.endless && r.ruleset >= 3)), '无尽规则')
  // E16 轮换条件、借用与已触发标记：仅 ruleset 4 的轮末休整无尽启用；旧规则不得携带。
  const cycleRules = hasCycleRules(r)
  if (r.ruleset >= 4) check(r.endlessCamp === r.endless, '无尽规则')
  if (cycleRules) {
    check(hadCycleFields, '轮换条件')
    check(r.condition === conditionForCycle(r.cycle), '轮换条件')
    check(r.borrow === null || (typeof r.borrow === 'string' && borrowKinds.includes(r.borrow)), '借招')
    check(typeof r.borrowUsed === 'boolean', '借招')
    if (r.borrow === null) check(r.borrowUsed === false, '借招')
    else check((r.phase === 'battle' || r.phase === 'lost') && r.cycle > 0, '借招')
  } else {
    check(r.condition === null && r.borrow === null && r.borrowUsed === false, '轮换条件')
  }
  check(r.affix === null || (typeof r.affix === 'string' && affixes.some(a => a.id === r.affix)), '词条')
  check(typeof r.outfit === 'string' && Object.hasOwn(outfits, r.outfit), '外观')
  check(integer(r.seed, 0xffffffff) && integer(r.rng, 0xffffffff), '种子')
  check(typeof r.classId === 'string' && classes.some(c => c.id === r.classId), '职业')
  check(integer(r.room, SLOTS - 1), '区域')
  const bar = skillsFor(r.classId, r.ruleset)
  const initial = createRun(r.seed, r.classId, r.outfit, ruleOf(r.rule, r.ruleset).id, r.endless, r.plan, r.ruleset)
  check(['ready', 'battle', 'choice', 'event', 'shop', 'camp', 'won', 'lost'].includes(r.phase), '阶段')
  check(r.event === null || (typeof r.event === 'string' && events.some(e => e.id === r.event)), '事件')
  if (r.phase !== 'event') check(r.event === null, '事件')
  check([1, 2].includes(r.bossPhase) && typeof r.auto === 'boolean' && typeof r.rewarded === 'boolean', '模式')
  check(scalar(r.time) && scalar(r.roomTime, r.time) && (r.clearedAt === null || scalar(r.clearedAt, r.roomTime)), '计时')
  check(integer(r.gold) && integer(r.kills), '战果')
  check(Array.isArray(r.upgrades) && Array.isArray(r.choices) &&
    r.upgrades.every((id: unknown) => typeof id === 'string') && r.choices.every((id: unknown) => typeof id === 'string'), '奖励')
  if (!r.endless) {
    // 每清一间房至多一次三选一加一次商店购买；商店与胜利阶段已包含本间房的选取。
    const picked = r.phase === 'shop' ? r.room + 1 : r.room
    check(r.upgrades.length >= picked && r.upgrades.length <= 2 * picked && r.choices.length === (r.phase === 'choice' ? 3 : 0), '奖励数量')
    const ids = [...r.upgrades, ...r.choices]
    check(new Set(ids).size === ids.length && ids.every(id => rewards.some(x => x.id === id)), '奖励')
  } else if (isCampEndless(r)) {
    // E15 新无尽：只有常规强化、唯一持有、最多六件；不再出现永久余烬。
    if (r.phase === 'choice' || r.phase === 'shop') check(r.cycle === 0 && r.room < SLOTS - 1, '休整')
    check(r.phase !== 'event', '休整')
    check(r.upgrades.length <= CAMP.upgradeLimit, '强化上限')
    check(r.phase !== 'choice' || (r.cycle === 0 && r.choices.length >= 1 && r.choices.length <= 3), '奖励数量')
    check(r.phase === 'choice' || r.choices.length === 0, '奖励数量')
    const ids = [...r.upgrades, ...r.choices]
    check(new Set(ids).size === ids.length && ids.every(id => rewards.some(x => x.id === id)), '奖励')
    if (r.phase === 'choice') {
      for (const id of r.choices) check(!r.upgrades.includes(id), '奖励')
    }
  } else {
    // 无尽：标准强化唯一、余烬增益可重复但有层数上限，已领取数不超过已清房间数。
    check(r.upgrades.length <= 2 * (4 * r.cycle + r.room + (r.phase === 'shop' ? 1 : 0)) &&
      (r.phase === 'choice' ? r.choices.length >= 1 && r.choices.length <= 3 : r.choices.length === 0), '奖励数量')
    const standard = new Set(rewards.map(x => x.id))
    check([...r.upgrades, ...r.choices].every(id => Object.hasOwn(upgrades, id)), '奖励')
    const counts: Record<string, number> = {}
    for (const id of r.upgrades) counts[id] = (counts[id] ?? 0) + 1
    check(Object.entries(counts).every(([id, n]) => standard.has(id) ? n === 1 && !r.choices.includes(id) : n <= (boonCaps[id] ?? 0)), '奖励')
    check(new Set(r.choices).size === r.choices.length, '奖励')
    if (latestRules(r)) {
      // 新规则：待选卡也不能再提供已满层的余烬增益，或已拥有的常规强化。
      const pending: Record<string, number> = {}
      for (const id of r.choices) {
        if (standard.has(id)) check(!r.upgrades.includes(id), '奖励')
        else pending[id] = (pending[id] ?? 0) + 1
      }
      check(Object.entries(pending).every(([id, n]) => (counts[id] ?? 0) + n <= (boonCaps[id] ?? 0)), '奖励')
    }
  }
  // E15 轮末休整：仅新无尽首领房可进入；候选、领取、两项售出与售出后的词条状态需自洽。
  if (r.phase === 'camp') {
    const c = r.camp as any
    if (c && c.borrow === undefined && r.ruleset < 4) c.borrow = null
    check(isCampEndless(r) && r.room === SLOTS - 1, '休整')
    check(c && typeof c === 'object' && typeof c.candidate === 'string' && rewards.some(x => x.id === c.candidate), '休整')
    check(typeof c.rerolled === 'boolean' && typeof c.taken === 'boolean' && typeof c.healed === 'boolean' && typeof c.affixSold === 'boolean', '休整')
    if (c.clearedBorrow === undefined) c.clearedBorrow = null
    check(c.borrow === null || c.borrow === campBorrowOffer(r), '休整')
    check(c.clearedBorrow === null || (cycleRules && r.cycle > 0 && borrowKinds.includes(c.clearedBorrow)), '休整')
    if (cycleRules) check(hadCampBorrow, '休整')
    if (!cycleRules) check(c.borrow === null, '休整')
    check(c.taken === r.upgrades.includes(c.candidate), '休整')
    check(!c.affixSold || r.affix !== null, '休整')
    check(r.choices.length === 0 && r.shop === null && r.event === null && r.keyResult === null, '休整')
    check(!r.guard || (!r.guard.used && r.guard.lock === null && !r.guard.phase2Start && r.guard.phase2Repeat === null), '休整')
  } else check(r.camp === null, '休整')
  // 商店：只在 shop 阶段有货架；每类至多一件，价格合法，售出状态与已拥有的强化/词条一致。
  const inShop = r.phase === 'shop'
  check(inShop ? Array.isArray(r.shop) && r.shop.length >= 1 && r.shop.length <= 3 : r.shop === null, '商店')
  if (inShop) {
    const kinds = new Set<string>()
    for (const o of r.shop! as any[]) {
      if (o && o.kind === 'heal' && o.spring === undefined) o.spring = false
      if (o && (o.kind === 'upgrade' || o.kind === 'affix') && o.reserved === undefined) o.reserved = false
      check(o && ['heal', 'upgrade', 'affix'].includes(o.kind) && integer(o.cost, 200) && o.cost > 0 && typeof o.sold === 'boolean' && !kinds.has(o.kind), '商店')
      kinds.add(o.kind)
      // 新规则：幽泉/药剂按自身价，首店预留强化按首店价，其余按当前房位严格验价；旧局沿用宽松校验。
      if (latestRules(r)) {
        if (o.kind === 'heal') {
          check(typeof o.spring === 'boolean' && o.spring === r.spring, '商店')
          check(o.cost === (o.spring ? events[0].cost : shopPrice(r, 'heal')), '商店')
        } else if (o.kind === 'upgrade' && o.reserved === true) {
          check(r.room === 1 && r.cycle === 0 && o.cost === (r.ruleset >= 3 ? SHOP.upgradeCost[0] : LEGACY_SHOP.upgradeCost[0]), '商店')
        } else {
          check(o.kind !== 'upgrade' || o.reserved !== true, '商店')
          check(o.cost === shopPrice(r, o.kind), '商店')
        }
        if (o.kind !== 'heal') check(o.reserved !== true || o.kind === 'upgrade', '商店')
      }
      if (o.kind === 'upgrade') {
        check(rewards.some(x => x.id === o.id) && r.upgrades.includes(o.id) === o.sold, '商店')
        if (latestRules(r) && !o.sold) check(ownedUpgradeCount(r, o.id) < (Object.hasOwn(boonCaps, o.id) ? boonCaps[o.id] : 1), '商店')
      }
      if (o.kind === 'affix') check(affixes.some(a => a.id === o.id) && (r.affix === o.id) === o.sold, '商店')
    }
  }
  check(r.queued === -1 || integer(r.queued, bar.length - 1), '待施放技能')
  // E12 冷缩分流后每类技能的新上限不小于旧全技能叠加上限（旧规则 2 存档自然兼容）。
  check(Array.isArray(r.cooldowns) && r.cooldowns.length === bar.length &&
    r.cooldowns.every((c, i) => scalar(c, cooldown(r, i))), '冷却')
  check(Array.isArray(r.actors) && r.actors.length === rooms[r.plan[r.room]].spawns.length + 1, '单位数量')
  migrate(r)
  // 旧档没有逐动作锁定阶段：按当前首领阶段补默认值，与旧行为一致。
  if (r.actors.every((a: any) => a && typeof a === 'object')) {
    for (const a of r.actors as any[]) if (a.phase === undefined) a.phase = r.bossPhase
  }
  r.actors.forEach((a, id) => {
    const spec = unit(r, id)
    check(a && a.id === id && a.name === spec.name && a.model === spec.model, '单位身份')
    check(point(a) && point(a.aim) && scalar(a.facing, Math.PI, -Math.PI), '坐标')
    const stats = derivedStats(r, id)
    check(a.maxHp === stats.maxHp && integer(a.hp, a.maxHp) && integer(a.shield), '生命')
    check(a.atk === stats.atk && a.def === stats.def && a.crit === stats.crit, '属性')
    check(motions.includes(a.motion) && (a.motion === 'death') === (a.hp === 0), '动作')
    check(integer(a.turns) && integer(a.target, r.actors.length - 1) && (a.phase === 1 || a.phase === 2) && scalar(a.chill) && scalar(a.cooldown), '行动')
    check(scalar(a.duration, 60, 0.001) && scalar(a.progress, 1), '动作计时')
    if (a.action) {
      const skill = bar.find(s => s.id === a.action)
      const bossMove = a.model === 'boss' && (a.action === 'slam' || a.action === 'cone')
      check(a.hp && (a.action === 'basic' || bossMove || (skill && id === 0)), '技能')
      if (bossMove) check(spec.boss && (a.action === 'slam' || !!spec.boss.cone), '首领动作')
      const motion = a.action === 'basic' || (bossMove && a.action === 'slam') ? 'attack' : bossMove ? 'cast' : skill?.motion
      check(a.motion === motion, '技能')
      check(id ? a.target === 0 : (a.target === 0) === (skill?.range === 0), '技能目标')
    } else check(a.action === '', '动作标记')
  })
  // 接招状态语义：已用不可再锁定；锁定只能在首领预警未过 IMPACT 时；非首领房不得残留。
  if (r.ruleset >= 2 && r.guard) {
    const g = r.guard
    check(!(g.used && g.lock !== null), '接招')
    if (r.borrow) check(!g.used && g.lock === null, '接招')
    const bossRoom = r.room === SLOTS - 1
    if (!bossRoom) {
      check(!g.used && g.lock === null && !g.phase2Start && g.phase2Repeat === null, '接招')
      check(r.keyResult === null, '关键结果')
    } else {
      const boss = r.actors[1]
      const parry = boss && boss.model === 'boss' ? unit(r, 1).boss?.parry : undefined
      if (!parry) {
        check(!g.used && g.lock === null && !g.phase2Start && g.phase2Repeat === null, '接招')
        check(r.keyResult === null, '关键结果')
      } else {
        if (g.phase2Start) check(r.bossPhase === 2, '接招')
        if (g.phase2Repeat !== null) check(g.phase2Start && r.bossPhase === 2 && g.phase2Repeat === parry.opening, '接招')
        if (r.keyResult) {
          if (r.keyResult.kind === 'parry' || r.keyResult.kind === 'reserve') check(g.used, '关键结果')
          else check(r.keyResult.plan === g.plan && r.keyResult.used === g.used, '关键结果')
        }
        if (g.lock !== null) {
          check(r.phase === 'battle' && r.clearedAt === null && !!boss && boss.hp > 0 && r.actors[0].hp > 0, '接招')
          check((boss.action === 'slam' || boss.action === 'cone') && boss.progress < IMPACT, '接招')
          check(!g.used, '接招')
          if (g.lock === 'parry') check(g.plan === 'first', '接招')
          if (g.lock === 'reserve') check(g.plan === 'second' && r.bossPhase === 2, '接招')
        }
      }
    }
  }
  const alive = r.actors[0].hp > 0
  if (hasLantern(r) && r.room === 1) {
    const lamp = r.actors[LANTERN.actor], l = r.lantern
    const elapsed = r.clearedAt ?? r.roomTime
    check(l && typeof l.chase === 'boolean' && typeof l.rerolled === 'boolean', '执灯者')
    if (l.result === 'lit') check(lamp.hp > 0 && elapsed + 1e-9 < LANTERN.deadline, '执灯者')
    else if (l.result === 'quenched') check(lamp.hp === 0, '执灯者')
    else check(l.result === 'shielded' && elapsed + 1e-9 >= LANTERN.deadline, '执灯者')
    if (l.rerolled) check(l.result === 'quenched' && (r.phase === 'choice' || r.phase === 'shop'), '执灯者换牌')
  } else if (r.lantern !== null) {
    check(hasLantern(r) && r.room === 0 && (r.phase === 'choice' || r.phase === 'shop') &&
      typeof r.lantern.chase === 'boolean' && r.lantern.result === 'lit' && r.lantern.rerolled === false, '执灯者预设')
  }
  const clear = r.actors.slice(1).every(a => a.hp === 0)
  check((r.clearedAt !== null) === (!alive || clear), '清场时刻')
  const count = (i: number) => rooms[i].spawns.length
  check(r.kills === r.cycle * r.plan.reduce((n, i) => n + count(i), 0) + r.plan.slice(0, r.room).reduce((n, i) => n + count(i), 0) +
    r.actors.slice(1).filter(a => a.hp === 0).length, '击杀')
  const final = r.room === SLOTS - 1
  if (r.phase === 'ready') {
    initial.auto = r.auto
    initial.endlessCamp = r.endlessCamp
    initial.camp = null
    check(r.room === 0 && r.time === 0 && r.cycle === 0, '开局')
    // 新规则的词条只能从行脚商购买，开局免费预装视为无效存档；旧档已有词条保留。
    if (latestRules(r)) check(r.affix === null, '词条来源')
    if (initial.guard && r.guard) initial.guard.plan = r.guard.plan
    if (r.affix) setAffix(initial, r.affix)
    return initial
  }
  if (r.phase === 'choice') check((r.endless || !final) && clear && alive && r.event === null && (!isCampEndless(r) || r.cycle === 0), '选择')
  if (r.phase === 'event') check((r.endless || !final) && clear && alive && r.event !== null, '事件')
  if (r.phase === 'shop') check((r.endless || !final) && clear && alive && r.event === null && (!isCampEndless(r) || r.cycle === 0), '商店')
  if (r.phase === 'camp') check(isCampEndless(r) && final && clear && alive, '休整')
  if (r.phase === 'won') check(!r.endless && final && clear && alive, '胜利')
  if (r.phase === 'lost') check(!alive, '战败')
  return r
}
