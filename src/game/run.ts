import { classes, monsters, rewards, rooms, skills } from '../content/dungeon'
import type { Actor, Run, Skill, Unit, Upgrade } from './types'

export const DT = 1 / 60
export const upgrades: Record<string, Upgrade> = Object.fromEntries(rewards.map(item => [item.id, item]))
const roster = new Map([...classes, ...monsters].map(unit => [unit.id, unit]))
const skillById = new Map(skills.map(skill => [skill.id, skill]))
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
  return run.upgrades.reduce((sum, key) => sum + (upgrades[key].mods[name] ?? 0), 0)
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
  const previous = run.actors[0]
  const home = { x: -0.83, z: 2.07 }
  run.actors = [home, ...rooms[run.room].spawns].map(({ x, z }, id): Actor => {
    const def = unit(run, id)
    const maxHp = def.hp + (id === 0 ? mod(run, 'maxHp') : 0)
    const hp = id === 0 && previous ? Math.min(maxHp, previous.hp + 30 + maxHp - previous.maxHp) : maxHp
    const aim = id === 0 ? rooms[run.room].spawns[0] : home
    return {
      id, model: def.model, name: def.name, x, z, facing: Math.atan2(aim.x - x, aim.z - z),
      motion: 'idle', progress: 0, hp, maxHp, shield: 0, crit: def.crit + (id ? 0 : mod(run, 'crit')),
      atk: def.atk + (id ? 0 : mod(run, 'atk')), def: def.def + (id ? 0 : mod(run, 'def')),
      chill: 0, duration: 1, target: id === 0 ? 1 : 0, action: '', aim: { x, z }, cooldown: 0, turns: 0
    }
  })
}

export function createRun(seed: number, classId = 'knight'): Run {
  if (!classes.some(c => c.id === classId)) throw new Error('职业不存在')
  const run: Run = {
    version: 1, classId, seed: seed >>> 0, rng: seed >>> 0, phase: 'ready', room: 0, actors: [],
    bossPhase: 1, time: 0, roomTime: 0, gold: 0, kills: 0, auto: true, cooldowns: [], queued: -1,
    upgrades: [], choices: [], clearedAt: null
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
