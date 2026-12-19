import { affixes, boonCaps, boons, borrowKinds, borrowMoves, classes, cycleConditions, ESCORT_SHIELD, events, evolutions, LANTERN, legacySkills, monsters, plans, rewards, rooms, skills, SLOTS } from '../content/dungeon'
import { outfits } from '../content/landscapes'
import type { Actor, BorrowKind, CycleCondition, Evolution, GuardPlan, GuardState, Rule, RuleId, Ruleset, Run, ShopOffer, Skill, Unit, Upgrade } from './types'

export const DT = 1 / 60
/** 最新规则版本：新冒险使用，旧档缺省按 1 继续。 */
/** E14 起的新平衡版本：英雄基础生命、技能数值、规则倍率与商店价格按新表。 */
export const BALANCE_RULESET: Ruleset = 3
/** E16 起：轮换条件、借招与接招互斥；新冒险用此版本，三版旧档仍能原样继续。 */
export const CYCLE_RULESET: Ruleset = 4
export const LANTERN_RULESET: Ruleset = 5
export const LATEST_RULESET: Ruleset = 6
export const RESERVE_RECOVERY = 6
export function validRuleset(v:unknown): v is Ruleset {
  return typeof v==='number' && Number.isInteger(v) && v>=1 && v<=LATEST_RULESET
}
export function hasLantern(run: Run) {
  return run.ruleset >= LANTERN_RULESET && !run.endless && rooms[run.plan[1]].id === LANTERN.room
}
export function setLanternPlan(run: Run, chase: boolean) {
  if (!hasLantern(run) || run.phase !== 'choice' || run.room !== 0 || (run.lantern?.chase ?? false) === chase) return false
  run.lantern = { chase, result: 'lit', rerolled: false }
  return true
}
export function lanternActor(run: Run) {
  return run.room === 1 && run.lantern ? run.actors[LANTERN.actor] : undefined
}
/** 是否启用 E07–E13 的新机制（ruleset 2 起）。 */
export function latestRules(run: Run) { return run.ruleset >= 2 }
/** 是否采用 E14 之后的调平数值；ruleset 1–2 保留各自时代的值以保证旧档可读。 */
export function balancedRules(run: Run) { return run.ruleset >= BALANCE_RULESET }
/** E15 新无尽：ruleset 3 起新开无尽采用轮末休整、六件上限与无永久余烬；旧档缺省 false。 */
export function isCampEndless(run: Run) { return run.endless && run.endlessCamp === true }
/** E16 新规则只作用于 ruleset 4 的轮末休整无尽；旧无尽保持原样。 */
export function hasCycleRules(run: Run) { return run.ruleset >= CYCLE_RULESET && isCampEndless(run) }
/** 首轮保持经典教学节奏、不附加条件；从第二轮起按轮号依次交替（第 2 轮枯泉、第 3 轮护送…）。 */
export function conditionForCycle(cycle: number): CycleCondition | null {
  if (cycle <= 0) return null
  return cycleConditions[(cycle - 1) % cycleConditions.length].id
}
/** 当前房换房恢复量：枯泉轮减半（标准 30→15、困难 25→12）。 */
export function roomHealOf(run: Run) {
  const heal = ruleOf(run.rule, run.ruleset).roomHeal
  return hasCycleRules(run) && run.condition === 'drought' ? Math.floor(heal / 2) : heal
}
/** 借用已选或在营地已预定下一轮借用时，本轮接招被锁住。 */
export function borrowBlocksGuard(run: Run) {
  return run.phase === 'camp' ? !!run.camp?.borrow : !!run.borrow
}
/** 营地只可借刚击败的首领所留下的招式。 */
export function campBorrowOffer(run: Run) {
  const source = roomOf(run).spawns[0]?.monster
  return borrowKinds.find(kind => borrowMoves[kind].source === source) ?? null
}
/** E16 护送：普通房里离英雄最远的存活敌人；等距时由较小 ID 承载。 */
export function escortCarrier(actors: Actor[]) {
  const hero = actors[0]
  return actors.slice(1).filter(a => a.hp > 0)
    .sort((a, b) => Math.hypot(b.x - hero.x, b.z - hero.z) - Math.hypot(a.x - hero.x, a.z - hero.z) || a.id - b.id)[0]
}
export const rules: Record<RuleId, Rule> = {
  normal: { id: 'normal', name: '标准', description: '默认规则：敌人生命 +1%、攻击 +7%，换房恢复 30 生命。', enemyHp: 1.01, enemyAtk: 1.07, roomHeal: 30 },
  hard: { id: 'hard', name: '困难', description: '敌人生命 +10%、攻击 +7%，换房仅恢复 25 生命。', enemyHp: 1.10, enemyAtk: 1.07, roomHeal: 25 }
}
/** ruleset 1–2 冻结的规则表（E14 之前的值）。 */
export const LEGACY_RULES: Record<RuleId, Rule> = {
  normal: { id: 'normal', name: '标准', description: '旧局规则：敌人与换房恢复保持旧数值。', enemyHp: 1, enemyAtk: 1, roomHeal: 30 },
  hard: { id: 'hard', name: '困难', description: '旧局规则：敌人生命与攻击 +4%，换房仅恢复 25 生命。', enemyHp: 1.04, enemyAtk: 1.04, roomHeal: 25 }
}

export function ruleOf(id: RuleId, ruleset: Ruleset = LATEST_RULESET): Rule {
  if (!Object.hasOwn(rules, id)) throw new Error('规则不存在')
  return ruleset >= BALANCE_RULESET ? rules[id] : LEGACY_RULES[id]
}
/**
 * 无尽模式敌人轮次成长与上限：前 10 轮每轮生命 +10%、攻击 +8%；之后加速，第 40 轮封顶（9.5× / 5.4×）。
 * 封顶值按满配英雄的实测极限设定：100 种子自然推进全部在第 33 轮内结束，满配约在第 31 轮被击败。
 */
export const ENDLESS_LIMITS = { softCap: 10, cycleCap: 40, enemyHpStep: 0.1, enemyAtkStep: 0.08, lateHpStep: 0.25, lateAtkStep: 0.12, enemyHpMax: 9.5, enemyAtkMax: 5.4 }
// 营地无尽的六件构筑没有永久余烬，按独立曲线递增。旧无尽沿用原曲线。
const CAMP_CURVE = { ...ENDLESS_LIMITS, softCap: 6, enemyHpStep: .072, enemyAtkStep: .051, lateHpStep: .022, lateAtkStep: .013 }
/** E15 轮末休整：常规强化上限、一次换候选的价格；恢复与铭文沿用当版商店价。 */
export const CAMP = { upgradeLimit: 6, rerollCost: 30 } as const
export const upgrades: Record<string, Upgrade> = Object.fromEntries([...rewards, ...boons].map(item => [item.id, item]))
const roster = new Map([...classes, ...monsters].map(unit => [unit.id, unit]))
const skillById = new Map(skills.map(skill => [skill.id, skill]))
const legacySkillById = new Map(legacySkills.map(skill => [skill.id, skill]))
const affixById = new Map(affixes.map(affix => [affix.id, affix]))
const bars = new Map<string, Skill[]>()

/** 旧存档使用的经典房间顺序。 */
export const CLASSIC_PLAN = [0, 1, 2, 3]

/** 按种子选房间计划：同种子恒定，不消耗 run.rng。 */
export function planOf(seed: number): number[] {
  let h = (seed >>> 0) ^ 0x9e3779b9
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return [...plans[((h ^ (h >>> 16)) >>> 0) % plans.length]]
}

/** E15 下一轮计划：按种子与下一轮号确定，并从现有计划中排除上一轮，保证不会连重。 */
export function nextPlanOf(seed: number, nextCycle: number, previousPlan: number[]): number[] {
  const previous = previousPlan.join(',')
  const pool = plans.filter(plan => plan.join(',') !== previous)
  let h = (seed >>> 0) ^ Math.imul(nextCycle + 1, 0x85ebca6b) ^ 0x9e3779b9
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return [...pool[((h ^ (h >>> 16)) >>> 0) % pool.length]]
}

/** 房间计划必须恰好四个房位，且每个下标指向的模板房位与槽位一致。 */
export function validPlan(plan: unknown): plan is number[] {
  return Array.isArray(plan) && plan.length === SLOTS && plan.every((i, slot) => Number.isInteger(i) && rooms[i]?.tier === slot + 1)
}

export function roomOf(run: Run) {
  return rooms[run.plan[run.room]]
}

/** 按职业取四槽技能栏。栏位顺序决定 HUD 的 1–4 与自动施放顺序。 */
export function skillsFor(classId: string, ruleset: Ruleset = LATEST_RULESET): Skill[] {
  const key = classId + '|' + (ruleset >= BALANCE_RULESET ? 'new' : 'legacy')
  const cached = bars.get(key)
  if (cached) return cached
  const cls = classes.find(c => c.id === classId)
  if (!cls) throw new Error('职业不存在')
  const table = ruleset >= BALANCE_RULESET ? skillById : legacySkillById
  const bar = (cls.skills ?? []).map(id => table.get(id) ?? skillById.get(id)!)
  bars.set(key, bar)
  return bar
}

/** 纯查询：职业技能栏 + 已拥有强化 → 指定技能当前的进化；职业栏位不含该技能时恒为 undefined。 */
export function evolutionFor(classId: string, owned: Iterable<string>, skillId: string): Evolution | undefined {
  const cls = classes.find(c => c.id === classId)
  if (!cls?.skills?.includes(skillId)) return undefined
  const set = owned instanceof Set ? owned : new Set(owned)
  return evolutions.find(e => e.skill === skillId && e.requires.every(id => set.has(id)))
}

/** 当前职业已激活的进化列表（只统计职业技能栏内技能）。 */
export function evolutionsFor(classId: string, owned: Iterable<string>) {
  const cls = classes.find(c => c.id === classId)
  const set = owned instanceof Set ? owned : new Set(owned)
  return (cls?.skills ?? []).map(id => evolutionFor(classId, set, id)).filter((e): e is Evolution => !!e)
}

/** 用临时集合预览新卡：返回选择该卡后新激活的进化。纯函数，不消耗随机流。 */
export function evolutionFromPick(classId: string, owned: Iterable<string>, pick: string) {
  const base = owned instanceof Set ? owned : new Set(owned)
  if (base.has(pick)) return []
  const before = new Set(evolutionsFor(classId, base).map(e => e.id))
  const after = evolutionsFor(classId, new Set([...base, pick]))
  return after.filter(e => !before.has(e.id))
}

/** 用相同的初始种子和相同帧的操作重放。渲染不得消耗这个随机流。 */
export function random(run: Run) {
  run.rng = (run.rng + 0x6d2b79f5) >>> 0
  let t = Math.imul(run.rng ^ (run.rng >>> 15), run.rng | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 0x100000000
}

export function unit(run: Run, id: number): Unit {
  return roster.get(id ? roomOf(run).spawns[id - 1].monster : run.classId)!
}

export function mod(run: Run, name: keyof Upgrade['mods']) {
  let sum = run.upgrades.reduce((total, key) => total + (upgrades[key].mods[name] ?? 0), 0)
  if (run.affix) sum += affixById.get(run.affix)?.mods[name] ?? 0
  return sum
}

export interface DerivedStats { atk: number; def: number; crit: number; maxHp: number; haste: number; leech: number }

/** E14 调平前骑士的基础生命；旧规则版本用它派生，避免读档被误判为篡改。 */
const LEGACY_KNIGHT_HP = 135
function baseHeroHp(run: Run, hp: number, id: string) {
  return !balancedRules(run) && id === 'knight' ? LEGACY_KNIGHT_HP : hp
}

/** 纯计算的派生数值：传入候选词条不修改 run，用于界面预览。 */
export function statsOf(run: Run, affixId: string | null = run.affix): DerivedStats {
  const def = unit(run, 0)
  const extra = (name: keyof Upgrade['mods']) => run.upgrades.reduce((total, key) => total + (upgrades[key].mods[name] ?? 0), 0) +
    (affixId ? affixById.get(affixId)?.mods[name] ?? 0 : 0)
  return { atk: def.atk + extra('atk'), def: def.def + extra('def'), crit: def.crit + extra('crit'),
    maxHp: baseHeroHp(run, def.hp, def.id) + extra('maxHp'), haste: extra('haste'), leech: extra('leech') }
}

export interface UnitStats { maxHp: number; atk: number; def: number; crit: number }
/** 规则数值派生入口：英雄叠加强化/词条，敌人按 Run.rule 缩放生命与攻击后取整。 */
export function derivedStats(run: Run, id: number): UnitStats {
  const def = unit(run, id), rule = ruleOf(run.rule, run.ruleset), hero = id === 0
  const curve = hasCycleRules(run) ? CAMP_CURVE : ENDLESS_LIMITS
  const cycle = Math.min(Math.max(0, run.cycle), curve.cycleCap)
  const grow = (step: number, late: number, cap: number) => run.endless
    ? Math.min(cap, 1 + step * Math.min(cycle, curve.softCap) + late * Math.max(0, cycle - curve.softCap)) : 1
  const hpScale = rule.enemyHp * grow(curve.enemyHpStep, curve.lateHpStep, curve.enemyHpMax)
  const atkScale = rule.enemyAtk * grow(curve.enemyAtkStep, curve.lateAtkStep, curve.enemyAtkMax)
  return {
    maxHp: hero ? baseHeroHp(run, def.hp, def.id) + mod(run, 'maxHp') : Math.round(def.hp * hpScale),
    atk: hero ? def.atk + mod(run, 'atk') : Math.round(def.atk * atkScale),
    def: def.def + (hero ? mod(run, 'def') : 0),
    crit: def.crit + (hero ? mod(run, 'crit') : 0)
  }
}

export function previewAffix(run: Run, affixId: string | null) {
  const before = statsOf(run, run.affix), after = statsOf(run, affixId)
  const delta: DerivedStats = { atk: after.atk - before.atk, def: after.def - before.def, crit: after.crit - before.crit,
    maxHp: after.maxHp - before.maxHp, haste: after.haste - before.haste, leech: after.leech - before.leech }
  return { before, after, delta }
}

/** 冷却不得超过当前派生上限，换词条或强化后立刻夹紧，保证存档校验一致。 */
function clampCooldowns(run: Run) {
  if (!run.cooldowns.length) return
  run.cooldowns = run.cooldowns.map((c, i) => Math.min(c, cooldown(run, i)))
}

/**
 * 把派生属性写回英雄。强化获得生命上限时按增量补当前生命；
 * 词条试装/替换保持已损失生命，可逆且反复切换不能回血。
 */
function syncHero(run: Run, healGain = true) {
  const next = statsOf(run), hero = run.actors[0]
  if (!hero) return
  hero.atk = next.atk; hero.def = next.def; hero.crit = next.crit
  const oldMax = hero.maxHp, delta = next.maxHp - oldMax
  hero.maxHp = next.maxHp
  if (hero.hp > 0) {
    hero.hp = healGain
      ? Math.min(hero.maxHp, hero.hp + Math.max(0, delta))
      : Math.max(1, Math.min(hero.maxHp, hero.hp + delta))
  }
  clampCooldowns(run)
}

/** 替换单一武器槽的词条（null 卸下）。旧词条不会残留；返回是否发生变化。 */
export function setAffix(run: Run, affixId: string | null): boolean {
  if (affixId !== null && !affixById.has(affixId)) return false
  if (run.affix === affixId) return false
  run.affix = affixId
  syncHero(run, false)
  return true
}

/**
 * 与 run.rng 无关的稳定哈希：新规则的掉金、抽卡与货架按种子、轮、房、用途与标识取值，
 * 同种子改变击杀顺序、多打一击或切换倍速都不会改变结果。
 */
function stableHash(run: Run, salt: number, id = 0) {
  let h = (run.seed ^ Math.imul(run.cycle + 1, 0x85ebca6b) ^ Math.imul(run.room + 1, 0x9e3779b1) ^
    Math.imul(salt, 0xc2b2ae35) ^ Math.imul(id >>> 0, 0x27d4eb2f)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

function stableKey(run: Run, salt: number, id: string) {
  let h = (run.seed ^ Math.imul(run.cycle + 1, 0x85ebca6b) ^ Math.imul(run.room + 1, 0x9e3779b1) ^
    Math.imul(salt, 0xc2b2ae35)) >>> 0
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** 新规则随机流用途标识：掉金、抽卡、商店强化与商店词条各自独立。 */
export const STREAM = { gold: 0x676f6c64, choice: 0x63686f69, shopUpgrade: 0x73686f70, shopRune: 0x72756e65, camp: 0x63616d70 } as const

/** 新规则掉金：按种子、轮、房与敌人 ID 独立取值；首领固定 35。不读也不改 run.rng。 */
export function goldOf(run: Run, actorId: number) {
  if (run.actors[actorId]?.model === 'boss') return 35
  return 6 + Math.floor(stableHash(run, STREAM.gold, actorId) / 0x100000000 * 6)
}

/** 为候选 ID 排稳定顺序；调用方随后再过滤已持有、已满层或与当前相同的项。 */
export function stableOrder(run: Run, salt: number, ids: string[]) {
  return [...ids].sort((a, b) => stableKey(run, salt, a) - stableKey(run, salt, b) || a.localeCompare(b))
}

/** 新规则三选一的防护/续航优先池：有可用项时至少保留一个位置，尽量能立刻止损。 */
const DEFENSE_PRIORITY = ['plate', 'amber', 'bloodedge', 'blood']

/** 进入下一房时的实际入场生命公式；enter() 与界面预览共用。 */
export function entryHp(prevHp: number, prevMaxHp: number, nextMaxHp: number, roomHeal: number) {
  return Math.min(nextMaxHp, prevHp + roomHeal + nextMaxHp - prevMaxHp)
}

export interface EntryPreview { hp: number; maxHp: number; gain: number }
/** 下一房入场预览：按传入生命/上限（可用于商品购买后假设）套用换房恢复与上限截顶。 */
export function entryPreview(run: Run, hp = run.actors[0].hp, maxHp = run.actors[0].maxHp): EntryPreview {
  const after = Math.min(maxHp, hp + roomHealOf(run))
  return { hp: after, maxHp, gain: after - hp }
}

/** 幽泉或药剂的实际回复量（新规则幽泉替换药剂时取 events[0]）。 */
export function healAmountOf(o: ShopOffer) {
  return o.kind === 'heal' && o.spring ? events[0].heal : SHOP.heal
}

/** 新规则商品验价：幽泉/药剂各按自身价，预留强化按首店价，其余按当前房位价。返回价格是否合法。 */
export function offerPriceValid(run: Run, o: ShopOffer) {
  const shop = shopFor(run)
  if (o.kind === 'heal') return o.cost === (o.spring ? events[0].cost : shop.healCost)
  if (o.kind === 'affix') return o.cost === shop.affixCost
  if (o.reserved === true) return run.room === 1 && run.cycle === 0 && o.cost === shop.upgradeCost[0]
  return o.cost === shopPrice(run, o.kind)
}

/** 新规则：切换卡页选后安排（直接走/进店），只影响选卡后的商店进入。 */
export function setVisitShop(run: Run, visit: boolean): boolean {
  if (!latestRules(run) || run.phase !== 'choice' || run.visitShop === visit) return false
  run.visitShop = visit
  return true
}

export interface OfferPreview {
  hp: number
  maxHp: number
  netHeal: number
  entry: EntryPreview
  entryDelta: number
  goldAfter: number
  canBuy: boolean
  reason: 'ok' | 'sold' | 'gold' | 'full' | 'owned' | 'current' | 'unavailable'
}
/** 商店商品预览：净回血、购买后生命上限与实际入场血差额，与 shopBuy/enter 使用同一套规则。 */
export function previewOffer(run: Run, index: number): OfferPreview | null {
  if (run.phase !== 'shop' || !run.shop) return null
  const o = run.shop[index]
  if (!o) return null
  const hero = run.actors[0], base = entryPreview(run)
  let hp = hero.hp, maxHp = hero.maxHp, netHeal = 0
  // 售出的物品已计入当前面板。
  if (o.sold) return { hp, maxHp, netHeal, entry: base, entryDelta: 0, goldAfter: run.gold, canBuy: false, reason: 'sold' }
  if (o.kind === 'heal') {
    const after = Math.min(maxHp, hp + healAmountOf(o))
    netHeal = after - hp
    hp = after
  } else if (o.kind === 'upgrade') {
    const dm = upgrades[o.id]?.mods.maxHp ?? 0
    if (dm) { maxHp += dm; hp = Math.min(maxHp, hp + dm) }
  } else if (o.kind === 'affix') {
    const dm = previewAffix(run, o.id).delta.maxHp
    maxHp += dm
    hp = Math.max(1, Math.min(maxHp, hp + dm))
  }
  const entry = entryPreview(run, hp, maxHp)
  let reason: OfferPreview['reason'] = 'ok'
  if (o.kind === 'heal' && netHeal <= 0) reason = 'full'
  else if (o.kind === 'upgrade' && !upgradeAvailable(run, o.id)) reason = 'owned'
  else if (o.kind === 'affix' && (o.id === run.affix || !affixById.has(o.id))) reason = 'current'
  else if (run.gold < o.cost) reason = 'gold'
  const canBuy = reason === 'ok'
  return { hp, maxHp, netHeal, entry, entryDelta: entry.hp - base.hp, goldAfter: canBuy ? run.gold - o.cost : run.gold, canBuy, reason }
}

/** 有种子且不消耗 run.rng 的泉水抽签：同种子同房间恒定。 */
export function eventRoll(run: Run): boolean {
  let h = (run.seed ^ Math.imul(run.room + 1, 0x9e3779b1)) >>> 0
  if (run.cycle) h = (h ^ Math.imul(run.cycle, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) % 100 < 30
}

export function eventBuy(run: Run): boolean {
  if (run.phase !== 'event' || !run.event) return false
  const def = events.find(e => e.id === run.event)!
  if (run.gold < def.cost) return false
  run.gold -= def.cost
  const hero = run.actors[0]
  hero.hp = Math.min(hero.maxHp, hero.hp + def.heal)
  run.event = null
  reward(run)
  return true
}

export function eventSkip(run: Run): boolean {
  if (run.phase !== 'event' || !run.event) return false
  run.event = null
  reward(run)
  return true
}

/**
 * 冷却派生：旧规则保持全技能共享加速；新规则按技能效果类型分流——
 * 刹那沙漏只缩攻击技能（damage），回流晶石只缩防护/治疗技能（guard/heal），
 * 疾驰铭文仍对全部技能生效，三者共用同一冷却公式。
 */
export function cooldown(run: Run, index: number) {
  const skill = skillsFor(run.classId, run.ruleset)[index]
  let haste = 0
  if (!latestRules(run)) haste = mod(run, 'haste')
  else {
    const support = skill.effect.type === 'guard' || skill.effect.type === 'heal'
    for (const id of run.upgrades) {
      const h = upgrades[id].mods.haste ?? 0
      if (!h) continue
      if (id === 'hourglass') haste += support ? 0 : h
      else if (id === 'prism') haste += support ? h : 0
    }
    if (run.affix) haste += affixById.get(run.affix)?.mods.haste ?? 0
  }
  return skill.cooldown * Math.max(0.05, 1 - haste)
}

export function canUse(run: Run, index: number) {
  const effect = skillsFor(run.classId, run.ruleset)[index]?.effect
  if (run.phase !== 'battle' || run.clearedAt !== null || !effect || run.cooldowns[index] > 0) return false
  const hero = run.actors[0]
  if (effect.type === 'guard') return hero.shield < effect.amount * 2 * (1 + mod(run, 'ward'))
  if (effect.type === 'heal') return hero.hp < hero.maxHp
  return true
}

/** 由结构化关键结果或致死来源生成一条结算事实；没有相关内容时返回空串。 */
export function keyResultSentence(run: Run): string {
  const boss = run.room === SLOTS - 1 && run.actors[1]?.model === 'boss' ? unit(run, 1) : undefined
  const bossName = boss?.id === 'forge' ? '锻王' : boss?.id === 'frostguard' ? '冰晶守卫' : '首领'
  const threat = (move: string, phase: 1 | 2, fatal = false) => move === 'slam'
    ? (fatal && phase === 1 ? '第一锤' : bossName + '重锤')
    : move === 'cone' ? '冰扇' : bossName + '普攻'
  const k = run.keyResult
  if (k) {
    if (k.kind === 'parry') {
      const name = threat(k.move, k.phase)
      if (k.killed) return k.counter > 0 ? `接首招挡下${name} · 反击击倒${bossName}` : `接首招挡下${name} · 盾反击倒${bossName}`
      return `接首招挡下${name} · 减伤 ${k.saved}，反击 ${k.counter}`
    }
    if (k.kind === 'reserve') {
      const name = threat(k.move, k.phase)
      return k.shield > 0 ? `留招挡下${name} · 保住 ${k.shield} 盾` : `留招挡下${name} · 免伤 ${k.damage}`
    }
    const name = threat(k.move, k.phase, true)
    if (run.borrow) return `倒在${name} · 借招${run.borrowUsed ? '已触发' : '未触发'}`
    return `倒在${name} · ${k.plan === 'second' ? '留招' : '接招'}${k.used ? '已用' : '未用'}`
  }
  if (run.guard && run.phase === 'won' && boss?.boss?.parry) {
    return `${run.guard.plan === 'second' ? '留招' : '接招'}未触发 · ${bossName}已倒`
  }
  return ''
}

/** 切换首领房接招预设：仅未锁定、未兑现且不在预警中可以修改。 */
export function setGuardPlan(run: Run, plan: GuardPlan): boolean {
  if (!run.guard || run.guard.plan === plan) return false
  if (plan !== 'first' && plan !== 'second') return false
  if (run.guard.used || run.guard.lock !== null) return false
  if (borrowBlocksGuard(run)) return false
  if (!['ready', 'choice', 'event', 'shop', 'battle', 'camp'].includes(run.phase)) return false
  // 尚未锁定（lock 为 null）时允许修改；本招的结算方式在预警起手时已锁定，不会半途改变。
  run.guard.plan = plan
  return true
}

/** 输入只在下一次可行动时消费。后一次点击覆盖前一次等待。 */
export function useSkill(run: Run, index: number) {
  if (!canUse(run, index)) return false
  run.queued = index
  return true
}

function enter(run: Run) {
  run.roomTime = 0
  run.clearedAt = null
  run.bossPhase = 1
  run.queued = -1
  run.camp = null
  run.borrowUsed = false
  if (run.room === 1 && hasLantern(run)) run.lantern ??= { chase: false, result: 'lit', rerolled: false }
  else run.lantern = null
  run.cooldowns = skillsFor(run.classId, run.ruleset).map(() => 0)
  run.choices = []
  run.event = null
  run.spring = false
  // 每间房重置本场接招机会与预警锁定；预设保留到玩家修改或新冒险。
  if (run.guard) { run.guard.used = false; run.guard.lock = null; run.guard.phase2Start = false; run.guard.phase2Repeat = null }
  run.keyResult = null
  const previous = run.actors[0]
  const home = { x: -0.83, z: 2.07 }
  const room = roomOf(run)
  run.actors = [home, ...room.spawns].map(({ x, z }, id): Actor => {
    const def = unit(run, id), stats = derivedStats(run, id)
    const maxHp = stats.maxHp
    const hp = id === 0 && previous ? entryHp(previous.hp, previous.maxHp, maxHp, roomHealOf(run)) : maxHp
    const aim = id === 0 ? room.spawns[0] : home
    return {
      id, model: def.model, name: def.name, x, z, facing: Math.atan2(aim.x - x, aim.z - z),
      motion: 'idle', progress: 0, hp, maxHp, shield: 0, crit: stats.crit,
      atk: stats.atk, def: stats.def,
      chill: 0, duration: 1, target: id === 0 ? 1 : 0, action: '', aim: { x, z }, cooldown: 0, turns: 0, phase: 1
    }
  })
  // E16 护送：普通房最远敌人入场带一次盾；平距取小 ID，首领房不生效。
  if (hasCycleRules(run) && run.condition === 'escort' && run.room < SLOTS - 1) {
    const far = escortCarrier(run.actors)
    if (far) far.shield = ESCORT_SHIELD
  }
}

export function createRun(seed: number, classId = 'knight', outfit = 'default', rule: RuleId = 'normal', endless = false, plan: number[] = planOf(seed), ruleset: Ruleset = LATEST_RULESET): Run {
  if (!classes.some(c => c.id === classId)) throw new Error('职业不存在')
  if (!Object.hasOwn(outfits, outfit)) throw new Error('外观不存在')
  if (!validPlan(plan)) throw new Error('房间计划不存在')
  ruleOf(rule, ruleset)
  if (!validRuleset(ruleset)) throw new Error('规则版本不存在')
  const campEndless = ruleset >= BALANCE_RULESET && !!endless
  const run: Run = {
    version: 1, ruleset, classId, rule, endless: !!endless, cycle: 0, endlessCamp: campEndless,
    condition: null,
    borrow: null, borrowUsed: false, lantern: null, camp: null, plan: [...plan],
    guard: ruleset >= 2 ? { plan: 'first', used: false, lock: null, phase2Start: false, phase2Repeat: null } as GuardState : null,
    keyResult: null,
    outfit, rewarded: false, seed: seed >>> 0, rng: seed >>> 0, phase: 'ready', room: 0, actors: [],
    bossPhase: 1, time: 0, roomTime: 0, gold: 0, kills: 0, auto: true, cooldowns: [], queued: -1,
    upgrades: [], affix: null, event: null, visitShop: true, spring: false, reserve: null,
    shop: null, choices: [], clearedAt: null
  }
  enter(run)
  return run
}

/** 营地轮换会替换 plan。重试同一种子时从首轮重建，固定路线的历史档仍用原计划。 */
export function retryRun(run: Run) {
  const plan = isCampEndless(run) && run.cycle > 0 ? planOf(run.seed) : run.plan
  const retry = createRun(run.seed, run.classId, run.outfit, run.rule, run.endless, plan, run.ruleset)
  retry.auto = run.auto
  return retry
}

export function start(run: Run) {
  if (run.phase === 'ready') run.phase = 'battle'
}

function nextRoom(run: Run) {
  if (run.room + 1 === SLOTS) {
    run.room = 0
    if (run.endless) run.cycle++
  } else run.room++
}

/** 某强化已拥有次数（余烬增益可重复）。 */
export function ownedUpgradeCount(run: Run, id: string) {
  let count = 0
  for (const owned of run.upgrades) if (owned === id) count++
  return count
}

/** 货架/奖励池是否还能提供该强化：未拥有，且余烬增益未满层。 */
export function upgradeAvailable(run: Run, id: string) {
  if (!Object.hasOwn(upgrades, id)) return false
  if (Object.hasOwn(boonCaps, id)) return ownedUpgradeCount(run, id) < boonCaps[id]
  return !run.upgrades.includes(id)
}

/** 三选一候选是否还能出现：可提供且未在本次待选卡里重复。 */
export function upgradeOfferable(run: Run, id: string) {
  return upgradeAvailable(run, id) && !run.choices.includes(id)
}

export function reward(run: Run) {
  if (!latestRules(run)) {
    // 旧局保持原随机序列与未决动作：继续消耗 run.rng 逐张抽取。
    if (!run.endless) {
      const available = rewards.filter(r => upgradeOfferable(run, r.id))
      for (let i = 0; i < 3; i++) {
        const index = Math.floor(random(run) * available.length)
        run.choices.push(available.splice(index, 1)[0].id)
      }
      run.phase = 'choice'
      return
    }
    // 无尽模式：先抽未获得的常规强化，不足三张时以未达层数上限的余烬增益补足。
    const available = rewards.filter(r => upgradeOfferable(run, r.id)).map(r => r.id)
    for (const b of boons) {
      if (upgradeOfferable(run, b.id) && !available.includes(b.id)) available.push(b.id)
    }
    for (let i = 0; i < 3 && available.length; i++) {
      const index = Math.floor(random(run) * available.length)
      run.choices.push(available.splice(index, 1)[0])
    }
    if (run.choices.length) { run.phase = 'choice'; return }
    // 强化池耗尽且余烬增益均达上限：没有选卡，仍按正常流程经过商店或直接进入下一房。
    advance(run)
    return
  }
  // 新规则：把候选 ID 按稳定顺序排好后再过滤已持有/封顶项，不消耗 run.rng。
  // 有可用防护/续航项时保留最左一个位置，剩余仍按稳定顺序抽取（不同 ID）。
  // E15 新无尽的候选只来自常规强化；旧无尽（含旧档）才保留余烬增益。
  const pool = run.endless && !isCampEndless(run) ? [...rewards.map(r => r.id), ...boons.map(b => b.id)] : rewards.map(r => r.id)
  const ordered = stableOrder(run, STREAM.choice, pool).filter(id => upgradeOfferable(run, id))
  const guardIdx = ordered.findIndex(id => DEFENSE_PRIORITY.includes(id))
  if (guardIdx > 0) ordered.unshift(ordered.splice(guardIdx, 1)[0])
  for (let i = 0; i < 3 && i < ordered.length; i++) run.choices.push(ordered[i])
  if (run.choices.length) { run.phase = 'choice'; return }
  // 强化池耗尽且余烬增益均达上限：没有选卡，仍按正常流程经过商店或直接进入下一房。
  advance(run)
}

/** 关间商店：药剂固定，其余货架由种子、房号与轮次确定，不消耗随机序列。 */
export const SHOP = { heal: 35, healCost: 24, affixCost: 36, upgradeCost: [90, 110, 130] }
/** ruleset 1–2 的冻结价格：旧档商店里的标价与余额仍按当时规则校验。 */
export const LEGACY_SHOP = { heal: 35, healCost: 18, affixCost: 24, upgradeCost: [30, 40, 50] }
function shopFor(run: Run) {
  return balancedRules(run) ? SHOP : LEGACY_SHOP
}

/** 当前房位的商品应有价格；新规则存档校验与购买共同使用。 */
export function shopPrice(run: Run, kind: ShopOffer['kind']) {
  const shop = shopFor(run)
  if (kind === 'heal') return shop.healCost
  if (kind === 'affix') return shop.affixCost
  return shop.upgradeCost[Math.min(run.room, shop.upgradeCost.length - 1)]
}

function shopHash(run: Run, salt: number) {
  let h = (run.seed ^ Math.imul(run.room + 1, 0x9e3779b1) ^ Math.imul(run.cycle + 1, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

function shopOffers(run: Run): ShopOffer[] {
  const shop = shopFor(run)
  if (!latestRules(run)) {
    // 旧局保持原货架取法。
    const offers: ShopOffer[] = [{ kind: 'heal', cost: shop.healCost, sold: false }]
    const upgradeCost = shop.upgradeCost[Math.min(run.room, shop.upgradeCost.length - 1)]
    const pool = rewards.filter(r => upgradeAvailable(run, r.id))
    if (pool.length) offers.push({ kind: 'upgrade', id: pool[shopHash(run, 1) % pool.length].id, cost: upgradeCost, sold: false })
    const runes = affixes.filter(a => a.id !== run.affix)
    if (runes.length) offers.push({ kind: 'affix', id: runes[shopHash(run, 2) % runes.length].id, cost: shop.affixCost, sold: false })
    return offers
  }
  // 新规则：幽泉替换药剂；首店（第 1 房清场后的店）只卖恢复与词条，强化留到后续商店。
  const offers: ShopOffer[] = [
    run.spring ? { kind: 'heal', cost: events[0].cost, sold: false, spring: true } : { kind: 'heal', cost: shop.healCost, sold: false, spring: false },
  ]
  const firstShop = run.room === 0 && run.cycle === 0
  if (!firstShop) {
    const upgradeCost = shopPrice(run, 'upgrade')
    let upgradeId: string | undefined, cost = upgradeCost, reserved = false
    if (run.room === 1 && run.cycle === 0 && run.reserve && upgradeAvailable(run, run.reserve)) {
      // 第二店按首店价为预留卡保留货位；若已取得则走普通货架补位。
      upgradeId = run.reserve; cost = shop.upgradeCost[0]; reserved = true
    } else {
      upgradeId = stableOrder(run, STREAM.shopUpgrade, rewards.map(r => r.id)).find(id => upgradeAvailable(run, id))
    }
    if (upgradeId) offers.push({ kind: 'upgrade', id: upgradeId, cost, sold: false, reserved })
  }
  const rune = stableOrder(run, STREAM.shopRune, affixes.map(a => a.id)).find(id => id !== run.affix)
  if (rune) offers.push({ kind: 'affix', id: rune, cost: shop.affixCost, sold: false, reserved: false })
  return offers
}

/** 这件商品现在买得起且有用；治疗必须有实际净回血（过量截顶后为 0 时禁购）。 */
function affordable(run: Run, o: ShopOffer) {
  if (o.sold || run.gold < o.cost) return false
  if (o.kind === 'heal') {
    const hero = run.actors[0]
    return Math.min(hero.maxHp, hero.hp + healAmountOf(o)) > hero.hp
  }
  if (o.kind === 'upgrade') return upgradeAvailable(run, o.id)
  return o.id !== run.affix && affixById.has(o.id)
}

/** 选完强化后进入下一阶段：旧规则买得起就进商店；新规则按卡页安排直接走或进店。 */
function advance(run: Run) {
  if (!latestRules(run)) {
    const offers = shopOffers(run)
    run.shop = offers.some(o => affordable(run, o)) ? offers : null
    // 进商店时清空候选与冷却：冷却上限会随新强化变化，留着旧值会让读档校验失败。
    if (run.shop) { run.choices = []; run.cooldowns = run.cooldowns.map(() => 0); run.phase = 'shop'; return }
    nextRoom(run)
    enter(run)
    run.phase = 'battle'
    return
  }
  if (!run.visitShop) {
    // 选后直接走：不花时间逛店，第二房结束仍未进第二店则预留卡到期。
    if (run.room >= 1) run.reserve = null
    run.shop = null
    nextRoom(run)
    enter(run)
    run.phase = 'battle'
    return
  }
  const offers = shopOffers(run)
  // 到第二店即到期：预留卡已转为 reserved 货架或被普通货架补位。
  if (run.room >= 1) run.reserve = null
  run.shop = offers
  // 进商店时清空候选与冷却：冷却上限会随新强化变化，留着旧值会让读档校验失败。
  run.choices = []
  run.cooldowns = run.cooldowns.map(() => 0)
  run.phase = 'shop'
}

/** 购买一件商品。货架固定、每件限购一次；金币不足、已售出或当前无用时返回 false。 */
export function shopBuy(run: Run, index: number): boolean {
  if (run.phase !== 'shop' || !run.shop) return false
  const o = run.shop[index]
  if (!o || o.sold || !affordable(run, o)) return false
  // 新规则按商品类型验价（含幽泉与首店预留价）；旧局保留宽松验价。所有检查先于扣款，保证原子性。
  if (latestRules(run) && !offerPriceValid(run, o)) return false
  run.gold -= o.cost
  o.sold = true
  if (o.kind === 'heal') run.actors[0].hp = Math.min(run.actors[0].maxHp, run.actors[0].hp + healAmountOf(o))
  else if (o.kind === 'upgrade') { run.upgrades.push(o.id); syncHero(run) }
  else setAffix(run, o.id)
  return true
}

export function shopLeave(run: Run): boolean {
  if (run.phase !== 'shop') return false
  run.shop = null
  if (latestRules(run) && run.room >= 1) run.reserve = null
  nextRoom(run)
  enter(run)
  run.phase = 'battle'
  return true
}

/** E15：新无尽清场直进的下一个普通房（不抽卡、不进店，沿用换房恢复）。 */
export function advanceDirect(run: Run): boolean {
  if (run.phase !== 'battle' || !isCampEndless(run) || run.cycle === 0 || run.room >= SLOTS - 1) return false
  nextRoom(run)
  enter(run)
  run.phase = 'battle'
  return true
}

/** E15：首领倒下后的轮末休整入口。只在新无尽、首领房清场后调用一次。 */
export function beginCamp(run: Run): boolean {
  if (!isCampEndless(run) || run.room !== SLOTS - 1) return false
  const candidate = campPool(run)[0]
  if (!candidate) return false
  run.phase = 'camp'
  run.choices = []
  run.shop = null
  run.event = null
  run.spring = false
  run.reserve = null
  run.queued = -1
  run.clearedAt = run.clearedAt ?? run.roomTime
  // 借用只属于刚结束的轮次；进入营地即离轮清除，同时恢复接招选择。
  const clearedBorrow = run.borrow
  run.borrow = null
  run.borrowUsed = false
  run.camp = { candidate, rerolled: false, taken: false, healed: false, affixSold: false, borrow: null, clearedBorrow }
  // 上一轮的接招结果与锁定不带进休整：下一轮接招预设可立即重选。
  run.keyResult = null
  if (run.guard) { run.guard.used = false; run.guard.lock = null; run.guard.phase2Start = false; run.guard.phase2Repeat = null }
  run.cooldowns = run.cooldowns.map(() => 0)
  return true
}

function campPool(run: Run) {
  return stableOrder(run, STREAM.camp, rewards.map(r => r.id).filter(id => !run.upgrades.includes(id)))
}

/** E15：休整期一次付费换候选；已收下候选、已换过或金币不足时返回 false。 */
export function campReroll(run: Run): boolean {
  const c = run.camp
  if (run.phase !== 'camp' || !c || !isCampEndless(run) || c.rerolled || c.taken || run.gold < CAMP.rerollCost) return false
  const next = campPool(run).find(id => id !== c.candidate)
  if (!next) return false
  run.gold -= CAMP.rerollCost
  c.candidate = next
  c.rerolled = true
  return true
}

/** E15：休整期恢复一次；不提供净回血或金币不足时返回 false。 */
export function campHeal(run: Run): boolean {
  const c = run.camp
  if (run.phase !== 'camp' || !c || !isCampEndless(run) || c.healed || run.gold < SHOP.healCost) return false
  const hero = run.actors[0]
  if (hero.hp >= hero.maxHp) return false
  run.gold -= SHOP.healCost
  hero.hp = Math.min(hero.maxHp, hero.hp + SHOP.heal)
  c.healed = true
  return true
}

/** E15：休整期更换一次铭文；已经换过、已是当前铭文或金币不足时返回 false。 */
export function campAffix(run: Run, affixId: string): boolean {
  const c = run.camp
  if (run.phase !== 'camp' || !c || !isCampEndless(run) || c.affixSold || run.affix === affixId) return false
  if (!affixById.has(affixId) || run.gold < SHOP.affixCost) return false
  const before = run.gold
  run.gold -= SHOP.affixCost
  if (!setAffix(run, affixId)) { run.gold = before; return false }
  c.affixSold = true
  return true
}

export interface CampSwapPreview {
  index: number
  remove: string
  add: string
  before: DerivedStats
  after: DerivedStats
  lost: Evolution[]
  gained: Evolution[]
  /** 实际替换后的英雄生命（上限增量补血、下降截顶）。 */
  hp: number
  maxHp: number
}

/** E15：替换预览，纯函数，不读写 Run、不回血；供已满六件时先展示失效组合。 */
export function campSwapPreview(run: Run, index: number): CampSwapPreview | null {
  const c = run.camp
  if (run.phase !== 'camp' || !c || !isCampEndless(run) || c.taken || run.upgrades.length < CAMP.upgradeLimit) return null
  if (!Number.isInteger(index) || index < 0 || index >= run.upgrades.length) return null
  const before = statsOf(run)
  const next = [...run.upgrades]
  const remove = next[index]
  next[index] = c.candidate
  const after = statsOf({ ...run, upgrades: next })
  const oldEvo = evolutionsFor(run.classId, run.upgrades)
  const newEvo = evolutionsFor(run.classId, next)
  const hero = run.actors[0]
  const hp = Math.min(after.maxHp, hero.hp + Math.max(0, after.maxHp - before.maxHp))
  return {
    index, remove, add: c.candidate, before, after,
    lost: oldEvo.filter(e => !newEvo.some(n => n.id === e.id)),
    gained: newEvo.filter(e => !oldEvo.some(o => o.id === e.id)),
    hp, maxHp: after.maxHp,
  }
}

/** E15：收下候选。未满六件直接加入；已满必须点名替换一件。 */
export function campTake(run: Run, replaceIndex?: number): boolean {
  const c = run.camp
  if (run.phase !== 'camp' || !c || !isCampEndless(run) || c.taken) return false
  const add = c.candidate
  if (!rewards.some(r => r.id === add) || run.upgrades.includes(add)) return false
  if (run.upgrades.length < CAMP.upgradeLimit) {
    if (replaceIndex !== undefined) return false
    run.upgrades.push(add)
  } else {
    if (replaceIndex === undefined || !Number.isInteger(replaceIndex) || replaceIndex < 0 || replaceIndex >= run.upgrades.length) return false
    run.upgrades[replaceIndex] = add
  }
  syncHero(run)
  run.cooldowns = run.cooldowns.map(() => 0)
  c.taken = true
  return true
}

/** E16：在营地挑选或取消下轮借招。借用与接招互斥，离营时才随下一轮生效。 */
export function campBorrow(run: Run, kind: BorrowKind | null): boolean {
  const c = run.camp
  if (run.phase !== 'camp' || !c || !hasCycleRules(run)) return false
  if (kind !== null && kind !== campBorrowOffer(run)) return false
  if (c.borrow === kind) return false
  c.borrow = kind
  return true
}

/** E15：确认离营——下一轮计划与轮号只在这里提交一次。 */
export function campLeave(run: Run): boolean {
  if (run.phase !== 'camp' || !run.camp || !isCampEndless(run)) return false
  const upcoming = nextPlanOf(run.seed, run.cycle + 1, run.plan)
  const cycleRules = hasCycleRules(run)
  const nextBorrow = cycleRules ? run.camp.borrow : null
  run.plan = upcoming
  run.cycle += 1
  run.room = 0
  run.camp = null
  if (cycleRules) {
    run.condition = conditionForCycle(run.cycle)
    run.borrow = nextBorrow
  } else {
    run.condition = null
    run.borrow = null
  }
  run.borrowUsed = false
  enter(run)
  run.phase = 'battle'
  return true
}

export function choose(run: Run, index: number) {
  if (run.phase !== 'choice' || !Number.isInteger(index) || !run.choices[index]) return false
  // 新规则首店清场：免费保留最左未选卡到第二店（按首店价出售或补位），随存档持久化。
  if (latestRules(run) && run.room === 0 && run.cycle === 0 && run.reserve === null) {
    const left = run.choices.find((_, i) => i !== index)
    if (left) run.reserve = left
  }
  run.upgrades.push(run.choices[index])
  // 立即同步属性：商店阶段也会存档，属性不同步会让读档校验失败。
  syncHero(run)
  advance(run)
  return true
}

/** 熄灯后的一次免费换牌，保留新规则的防护位和独立随机流。 */
export function rerollLanternChoices(run: Run): boolean {
  if (run.phase !== 'choice' || run.room !== 1 || run.lantern?.result !== 'quenched' || run.lantern.rerolled) return false
  const available = stableOrder(run, STREAM.choice, rewards.map(r => r.id)).filter(id => !run.upgrades.includes(id))
  const fresh = available.filter(id => !run.choices.includes(id))
  const repeat = available.filter(id => run.choices.includes(id))
  const next = [...fresh, ...repeat]
  const defense = next.findIndex(id => DEFENSE_PRIORITY.includes(id))
  if (defense > 0) next.unshift(next.splice(defense, 1)[0])
  run.choices = next.slice(0, 3)
  run.lantern.rerolled = true
  return true
}
