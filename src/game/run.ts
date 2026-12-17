import { affixes, boonCaps, boons, classes, events, monsters, plans, rewards, rooms, skills, SLOTS } from '../content/dungeon'
import { outfits } from '../content/landscapes'
import type { Actor, Rule, RuleId, Run, ShopOffer, Skill, Unit, Upgrade } from './types'

export const DT = 1 / 60
export const rules: Record<RuleId, Rule> = {
  normal: { id: 'normal', name: '标准', description: '默认规则：敌人与换房恢复保持基础数值。', enemyHp: 1, enemyAtk: 1, roomHeal: 30 },
  hard: { id: 'hard', name: '困难', description: '敌人生命 +4%、攻击 +4%，换房仅恢复 25 生命。', enemyHp: 1.04, enemyAtk: 1.04, roomHeal: 25 }
}

export function ruleOf(id: RuleId): Rule {
  if (!Object.hasOwn(rules, id)) throw new Error('规则不存在')
  return rules[id]
}
/**
 * 无尽模式敌人轮次成长与上限：前 10 轮每轮生命 +10%、攻击 +8%；之后加速，第 40 轮封顶（9.5× / 5.4×）。
 * 封顶值按满配英雄的实测极限设定：100 种子自然推进全部在第 33 轮内结束，满配约在第 31 轮被击败。
 */
export const ENDLESS_LIMITS = { softCap: 10, cycleCap: 40, enemyHpStep: 0.1, enemyAtkStep: 0.08, lateHpStep: 0.25, lateAtkStep: 0.12, enemyHpMax: 9.5, enemyAtkMax: 5.4 }
export const upgrades: Record<string, Upgrade> = Object.fromEntries([...rewards, ...boons].map(item => [item.id, item]))
const roster = new Map([...classes, ...monsters].map(unit => [unit.id, unit]))
const skillById = new Map(skills.map(skill => [skill.id, skill]))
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

/** 房间计划必须恰好四个房位，且每个下标指向的模板房位与槽位一致。 */
export function validPlan(plan: unknown): plan is number[] {
  return Array.isArray(plan) && plan.length === SLOTS && plan.every((i, slot) => Number.isInteger(i) && rooms[i]?.tier === slot + 1)
}

export function roomOf(run: Run) {
  return rooms[run.plan[run.room]]
}

/** 按职业取四槽技能栏。栏位顺序决定 HUD 的 1–4 与自动施放顺序。 */
export function skillsFor(classId: string): Skill[] {
  const cached = bars.get(classId)
  if (cached) return cached
  const cls = classes.find(c => c.id === classId)
  if (!cls) throw new Error('职业不存在')
  const bar = (cls.skills ?? []).map(id => skillById.get(id)!)
  bars.set(classId, bar)
  return bar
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

/** 纯计算的派生数值：传入候选词条不修改 run，用于界面预览。 */
export function statsOf(run: Run, affixId: string | null = run.affix): DerivedStats {
  const def = unit(run, 0)
  const extra = (name: keyof Upgrade['mods']) => run.upgrades.reduce((total, key) => total + (upgrades[key].mods[name] ?? 0), 0) +
    (affixId ? affixById.get(affixId)?.mods[name] ?? 0 : 0)
  return { atk: def.atk + extra('atk'), def: def.def + extra('def'), crit: def.crit + extra('crit'),
    maxHp: def.hp + extra('maxHp'), haste: extra('haste'), leech: extra('leech') }
}

export interface UnitStats { maxHp: number; atk: number; def: number; crit: number }
/** 规则数值派生入口：英雄叠加强化/词条，敌人按 Run.rule 缩放生命与攻击后取整。 */
export function derivedStats(run: Run, id: number): UnitStats {
  const def = unit(run, id), rule = ruleOf(run.rule), hero = id === 0
  const cycle = Math.min(Math.max(0, run.cycle), ENDLESS_LIMITS.cycleCap)
  const grow = (step: number, late: number, cap: number) => run.endless
    ? Math.min(cap, 1 + step * Math.min(cycle, ENDLESS_LIMITS.softCap) + late * Math.max(0, cycle - ENDLESS_LIMITS.softCap)) : 1
  const hpScale = rule.enemyHp * grow(ENDLESS_LIMITS.enemyHpStep, ENDLESS_LIMITS.lateHpStep, ENDLESS_LIMITS.enemyHpMax)
  const atkScale = rule.enemyAtk * grow(ENDLESS_LIMITS.enemyAtkStep, ENDLESS_LIMITS.lateAtkStep, ENDLESS_LIMITS.enemyAtkMax)
  return {
    maxHp: hero ? def.hp + mod(run, 'maxHp') : Math.round(def.hp * hpScale),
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

/** 把派生属性写回英雄：生命上限提高时按增量补生命。 */
function syncHero(run: Run) {
  const next = statsOf(run), hero = run.actors[0]
  if (!hero) return
  hero.atk = next.atk; hero.def = next.def; hero.crit = next.crit
  if (hero.hp > 0) {
    const gain = Math.max(0, next.maxHp - hero.maxHp)
    hero.maxHp = next.maxHp
    hero.hp = Math.min(hero.maxHp, hero.hp + gain)
  } else hero.maxHp = next.maxHp
}

/** 替换单一武器槽的词条（null 卸下）。旧词条不会残留；返回是否发生变化。 */
export function setAffix(run: Run, affixId: string | null): boolean {
  if (affixId !== null && !affixById.has(affixId)) return false
  if (run.affix === affixId) return false
  run.affix = affixId
  syncHero(run)
  return true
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

export function cooldown(run: Run, index: number) {
  return skillsFor(run.classId)[index].cooldown * (1 - mod(run, 'haste'))
}

export function canUse(run: Run, index: number) {
  const effect = skillsFor(run.classId)[index]?.effect
  if (run.phase !== 'battle' || run.clearedAt !== null || !effect || run.cooldowns[index] > 0) return false
  const hero = run.actors[0]
  if (effect.type === 'guard') return hero.shield < effect.amount * 2 * (1 + mod(run, 'ward'))
  if (effect.type === 'heal') return hero.hp < hero.maxHp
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
  run.cooldowns = skillsFor(run.classId).map(() => 0)
  run.choices = []
  run.event = null
  const previous = run.actors[0]
  const rule = ruleOf(run.rule)
  const home = { x: -0.83, z: 2.07 }
  const room = roomOf(run)
  run.actors = [home, ...room.spawns].map(({ x, z }, id): Actor => {
    const def = unit(run, id), stats = derivedStats(run, id)
    const maxHp = stats.maxHp
    const hp = id === 0 && previous ? Math.min(maxHp, previous.hp + rule.roomHeal + maxHp - previous.maxHp) : maxHp
    const aim = id === 0 ? room.spawns[0] : home
    return {
      id, model: def.model, name: def.name, x, z, facing: Math.atan2(aim.x - x, aim.z - z),
      motion: 'idle', progress: 0, hp, maxHp, shield: 0, crit: stats.crit,
      atk: stats.atk, def: stats.def,
      chill: 0, duration: 1, target: id === 0 ? 1 : 0, action: '', aim: { x, z }, cooldown: 0, turns: 0
    }
  })
}

export function createRun(seed: number, classId = 'knight', outfit = 'default', rule: RuleId = 'normal', endless = false, plan: number[] = planOf(seed)): Run {
  if (!classes.some(c => c.id === classId)) throw new Error('职业不存在')
  if (!Object.hasOwn(outfits, outfit)) throw new Error('外观不存在')
  if (!validPlan(plan)) throw new Error('房间计划不存在')
  ruleOf(rule)
  const run: Run = {
    version: 1, classId, rule, endless: !!endless, cycle: 0, plan: [...plan], outfit, rewarded: false, seed: seed >>> 0, rng: seed >>> 0, phase: 'ready', room: 0, actors: [],
    bossPhase: 1, time: 0, roomTime: 0, gold: 0, kills: 0, auto: true, cooldowns: [], queued: -1,
    upgrades: [], affix: null, event: null, shop: null, choices: [], clearedAt: null
  }
  enter(run)
  return run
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

export function reward(run: Run) {
  if (!run.endless) {
    // 标准模式：固定抽三张未获得的强化，保持旧随机序列。
    const available = rewards.filter(r => !run.upgrades.includes(r.id))
    for (let i = 0; i < 3; i++) {
      const index = Math.floor(random(run) * available.length)
      run.choices.push(available.splice(index, 1)[0].id)
    }
    run.phase = 'choice'
    return
  }
  // 无尽模式：先抽未获得的常规强化，不足三张时以未达层数上限的余烬增益补足。
  const available = rewards.filter(r => !run.upgrades.includes(r.id)).map(r => r.id)
  for (const b of boons) {
    const owned = run.upgrades.filter(id => id === b.id).length
    if (owned < (boonCaps[b.id] ?? 0) && !available.includes(b.id)) available.push(b.id)
  }
  for (let i = 0; i < 3 && available.length; i++) {
    const index = Math.floor(random(run) * available.length)
    run.choices.push(available.splice(index, 1)[0])
  }
  if (run.choices.length) { run.phase = 'choice'; return }
  // 强化池耗尽且余烬增益均达上限：没有选卡，仍按正常流程经过商店或直接进入下一房。
  advance(run)
}

/** 关间商店：药剂固定，其余货架由种子、房号与轮次确定，不消耗随机序列。 */
export const SHOP = { heal: 35, healCost: 18, affixCost: 24, upgradeCost: [30, 40, 50] }

function shopHash(run: Run, salt: number) {
  let h = (run.seed ^ Math.imul(run.room + 1, 0x9e3779b1) ^ Math.imul(run.cycle + 1, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

function shopOffers(run: Run): ShopOffer[] {
  const offers: ShopOffer[] = [{ kind: 'heal', cost: SHOP.healCost, sold: false }]
  const pool = rewards.filter(r => !run.upgrades.includes(r.id))
  if (pool.length) offers.push({ kind: 'upgrade', id: pool[shopHash(run, 1) % pool.length].id, cost: SHOP.upgradeCost[Math.min(run.room, SHOP.upgradeCost.length - 1)], sold: false })
  const runes = affixes.filter(a => a.id !== run.affix)
  if (runes.length) offers.push({ kind: 'affix', id: runes[shopHash(run, 2) % runes.length].id, cost: SHOP.affixCost, sold: false })
  return offers
}

/** 这件商品现在买得起且有用。 */
function affordable(run: Run, o: ShopOffer) {
  if (run.gold < o.cost) return false
  if (o.kind === 'heal') return run.actors[0].hp < run.actors[0].maxHp
  if (o.kind === 'upgrade') return !run.upgrades.includes(o.id)
  return o.id !== run.affix
}

/** 选完强化后：买得起任何一件就进商店，否则直接进入下一房。 */
function advance(run: Run) {
  const offers = shopOffers(run)
  run.shop = offers.some(o => affordable(run, o)) ? offers : null
  // 进商店时清空候选与冷却：冷却上限会随新强化变化，留着旧值会让读档校验失败。
  if (run.shop) { run.choices = []; run.cooldowns = run.cooldowns.map(() => 0); run.phase = 'shop'; return }
  nextRoom(run)
  enter(run)
  run.phase = 'battle'
}

/** 购买一件商品。货架固定、每件限购一次；金币不足、已售出或当前无用时返回 false。 */
export function shopBuy(run: Run, index: number): boolean {
  if (run.phase !== 'shop' || !run.shop) return false
  const o = run.shop[index]
  if (!o || o.sold || !affordable(run, o)) return false
  run.gold -= o.cost
  o.sold = true
  if (o.kind === 'heal') run.actors[0].hp = Math.min(run.actors[0].maxHp, run.actors[0].hp + SHOP.heal)
  else if (o.kind === 'upgrade') { run.upgrades.push(o.id); syncHero(run) }
  else setAffix(run, o.id)
  return true
}

export function shopLeave(run: Run): boolean {
  if (run.phase !== 'shop') return false
  run.shop = null
  nextRoom(run)
  enter(run)
  run.phase = 'battle'
  return true
}

export function choose(run: Run, index: number) {
  if (run.phase !== 'choice' || !Number.isInteger(index) || !run.choices[index]) return false
  run.upgrades.push(run.choices[index])
  // 立即同步属性：商店阶段也会存档，属性不同步会让读档校验失败。
  syncHero(run)
  advance(run)
  return true
}
