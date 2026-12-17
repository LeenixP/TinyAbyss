import { affixes, classes, events, monsters, rewards, rooms, skills } from '../content/dungeon'
import { outfits } from '../content/landscapes'
import type { Actor, Rule, RuleId, Run, Skill, Unit, Upgrade } from './types'

export const DT = 1 / 60
export const rules: Record<RuleId, Rule> = {
  normal: { id: 'normal', name: '标准', description: '默认规则：敌人与换房恢复保持基础数值。', enemyHp: 1, enemyAtk: 1, roomHeal: 30 },
  hard: { id: 'hard', name: '困难', description: '敌人生命 +15%、攻击 +10%，换房仅恢复 20 生命。', enemyHp: 1.15, enemyAtk: 1.1, roomHeal: 20 }
}

export function ruleOf(id: RuleId): Rule {
  if (!Object.hasOwn(rules, id)) throw new Error('规则不存在')
  return rules[id]
}
export const upgrades: Record<string, Upgrade> = Object.fromEntries(rewards.map(item => [item.id, item]))
const roster = new Map([...classes, ...monsters].map(unit => [unit.id, unit]))
const skillById = new Map(skills.map(skill => [skill.id, skill]))
const affixById = new Map(affixes.map(affix => [affix.id, affix]))
const bars = new Map<string, Skill[]>()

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
  return roster.get(id ? rooms[run.room].spawns[id - 1].monster : run.classId)!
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
  return {
    maxHp: hero ? def.hp + mod(run, 'maxHp') : Math.round(def.hp * rule.enemyHp),
    atk: hero ? def.atk + mod(run, 'atk') : Math.round(def.atk * rule.enemyAtk),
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

/** 替换单一武器槽的词条（null 卸下）。旧词条不会残留；返回是否发生变化。 */
export function setAffix(run: Run, affixId: string | null): boolean {
  if (affixId !== null && !affixById.has(affixId)) return false
  if (run.affix === affixId) return false
  const next = statsOf(run, affixId)
  run.affix = affixId
  const hero = run.actors[0]
  if (hero) {
    hero.atk = next.atk; hero.def = next.def; hero.crit = next.crit
    if (hero.hp > 0) {
      const gain = Math.max(0, next.maxHp - hero.maxHp)
      hero.maxHp = next.maxHp
      hero.hp = Math.min(hero.maxHp, hero.hp + gain)
    } else hero.maxHp = next.maxHp
  }
  return true
}

/** 有种子且不消耗 run.rng 的泉水抽签：同种子同房间恒定。 */
export function eventRoll(run: Run): boolean {
  let h = (run.seed ^ Math.imul(run.room + 1, 0x9e3779b1)) >>> 0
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
  if (effect.type === 'guard') return hero.shield < effect.amount * 2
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
  run.actors = [home, ...rooms[run.room].spawns].map(({ x, z }, id): Actor => {
    const def = unit(run, id), stats = derivedStats(run, id)
    const maxHp = stats.maxHp
    const hp = id === 0 && previous ? Math.min(maxHp, previous.hp + rule.roomHeal + maxHp - previous.maxHp) : maxHp
    const aim = id === 0 ? rooms[run.room].spawns[0] : home
    return {
      id, model: def.model, name: def.name, x, z, facing: Math.atan2(aim.x - x, aim.z - z),
      motion: 'idle', progress: 0, hp, maxHp, shield: 0, crit: stats.crit,
      atk: stats.atk, def: stats.def,
      chill: 0, duration: 1, target: id === 0 ? 1 : 0, action: '', aim: { x, z }, cooldown: 0, turns: 0
    }
  })
}

export function createRun(seed: number, classId = 'knight', outfit = 'default', rule: RuleId = 'normal'): Run {
  if (!classes.some(c => c.id === classId)) throw new Error('职业不存在')
  if (!Object.hasOwn(outfits, outfit)) throw new Error('外观不存在')
  ruleOf(rule)
  const run: Run = {
    version: 1, classId, rule, outfit, rewarded: false, seed: seed >>> 0, rng: seed >>> 0, phase: 'ready', room: 0, actors: [],
    bossPhase: 1, time: 0, roomTime: 0, gold: 0, kills: 0, auto: true, cooldowns: [], queued: -1,
    upgrades: [], affix: null, event: null, choices: [], clearedAt: null
  }
  enter(run)
  return run
}

export function start(run: Run) {
  if (run.phase === 'ready') run.phase = 'battle'
}

export function reward(run: Run) {
  const available = rewards.filter(r => !run.upgrades.includes(r.id))
  for (let i = 0; i < 3; i++) {
    const index = Math.floor(random(run) * available.length)
    run.choices.push(available.splice(index, 1)[0].id)
  }
  run.phase = 'choice'
}

export function choose(run: Run, index: number) {
  if (run.phase !== 'choice' || !Number.isInteger(index) || !run.choices[index]) return false
  run.upgrades.push(run.choices[index])
  run.room++
  enter(run)
  run.phase = 'battle'
  return true
}
