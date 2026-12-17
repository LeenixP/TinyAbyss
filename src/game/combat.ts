import { evolutions } from '../content/dungeon'
import type { FxId } from '../contracts/visual'
import { mod, random, skillsFor, unit } from './run'
import type { Actor, BossConfig, GameEvent, Point, Run } from './types'

export const point = ({ x, z }: Point): Point => ({ x, z })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const reach = (range: number, target: Actor) => range + (target.model === 'boss' ? 0.98 : 0)
/** 读取首领单位的配置；非首领单位返回 undefined。 */
export const bossOf = (run: Run, a: Actor): BossConfig | undefined => unit(run, a.id).boss
/** 当前首领阶段在配置元组中的下标：阶段 I 为 0，阶段 II 为 1。 */
export const phaseSlot = (run: Run) => run.bossPhase - 1
/** 蓄力砸地在当前阶段的地面预警与命中半径，来自首领配置。 */
export const blastRadius = (run: Run, a: Actor) => bossOf(run, a)!.slam.radius[phaseSlot(run)]

/** 在命中帧快照坐标，不向渲染系统传递可变实体引用。 */
export function fx(out: GameEvent[], id: FxId, from: Point, to: Point, radius = 1.2, duration = 0.42, extra?: { arc?: number; tint?: FxId }) {
  out.push(extra
    ? { type: 'fx', fx: id, from: point(from), to: point(to), radius, duration, ...extra }
    : { type: 'fx', fx: id, from: point(from), to: point(to), radius, duration })
}

/** 锥形范围判定：目标距顶点不超过 range，且与锁定方向的夹角不超过 arc 的一半。 */
export function inCone(origin: Point, aim: Point, target: Point, range: number, arc: number) {
  const dx = target.x - origin.x, dz = target.z - origin.z
  const d = Math.hypot(dx, dz)
  if (d > range + 1e-9) return false
  if (d < 1e-9) return true
  const ax = aim.x - origin.x, az = aim.z - origin.z
  const a = Math.hypot(ax, az)
  if (a < 1e-9) return true
  return (dx * ax + dz * az) / (d * a) >= Math.cos(arc / 2) - 1e-9
}

function label(out: GameEvent[], a: Actor, text: string, kind: Extract<GameEvent, { type: 'text' }>['kind']) {
  out.push({ type: 'text', at: point(a), actor: a.id, text, kind })
}

function heal(out: GameEvent[], a: Actor, amount: number, quiet = false) {
  const gain = Math.min(a.maxHp - a.hp, Math.round(amount))
  if (gain <= 0) return
  a.hp += gain
  if (!quiet) label(out, a, '+' + gain, 'heal')
}

function wound(run: Run, out: GameEvent[], a: Actor, amount: number, critical = false) {
  const damage = Math.min(a.hp, amount)
  if (damage <= 0) return 0
  a.hp -= damage
  label(out, a, '-' + damage, critical ? 'crit' : 'damage')
  if (a.hp === 0) {
    a.motion = 'death'
    a.progress = 0
    a.duration = a.model === 'boss' ? 1.24 : 0.63
    a.action = ''
    fx(out, 'kill', a, a)
    if (a.id !== 0) {
      const gold = a.model === 'boss' ? 35 : 6 + Math.floor(random(run) * 6)
      run.kills++
      run.gold += gold
      fx(out, 'loot', a, run.actors[0], 0.6, 0.68)
    }
  } else if (!a.action && a.model !== 'boss' && a.cooldown > 0.2) {
    a.motion = 'hit'
    a.duration = 0.16
    a.progress = 0
  }
  return damage
}

function hit(run: Run, out: GameEvent[], source: Actor, target: Actor, power: number, sword = false) {
  const crit = source.crit > 0 && random(run) < source.crit
  if (source.id === 0) {
    if (target.hp < target.maxHp * 0.5) power *= 1 + mod(run, 'execute')
    if (sword && target.chill > 0 && mod(run, 'freeze')) power *= 1.3
  }
  const damage = Math.max(1, Math.round(source.atk * power * (crit ? 2 : 1) - target.def))
  const absorbed = Math.min(target.shield, damage)
  target.shield -= absorbed
  if (absorbed) {
    fx(out, 'guard', target, target, 0.85, 0.28)
    if (damage === absorbed) label(out, target, '格挡', 'status')
  }
  const dealt = wound(run, out, target, damage - absorbed, crit)
  if (source.id === 0) heal(out, source, dealt * mod(run, 'leech'), true)
  if (absorbed && target.id === 0 && target.hp > 0 && mod(run, 'retaliate')) {
    fx(out, 'shot', target, source)
    wound(run, out, source, Math.round(absorbed * mod(run, 'retaliate')))
  }
}

function chain(run: Run, out: GameEvent[], source: Actor, first: Actor, power: number, jumps: number, effect: FxId, decay = 0.8) {
  const seen = new Set<Actor>()
  const extra = mod(run, 'chain')
  let prev = source
  let to = first
  for (let i = 0; i <= jumps + extra; i++) {
    fx(out, effect, prev, to)
    hit(run, out, source, to, power)
    seen.add(to)
    if (to.hp && mod(run, 'freeze')) {
      to.chill = mod(run, 'freeze')
      fx(out, 'frost', to, to, 0.87, 0.85)
    }
    const alive = run.actors.slice(1).filter(a => a.hp && !seen.has(a))
    if (!alive.length) {
      // 雷鸣回响：没有新目标时，最后一道雷在原目标上再落两次。
      for (let k = 0; k < extra && to.hp; k++) {
        fx(out, effect, source, to, 1.1, 0.68)
        hit(run, out, source, to, power)
      }
      break
    }
    prev = to
    to = alive.sort((a, b) => distance(a, prev) - distance(b, prev))[0]
    power *= decay
  }
}

/** 普攻、首领动作及技能在同一命中时刻结算。 */
export function impact(run: Run, out: GameEvent[], a: Actor) {
  const target = run.actors[a.target]
  if (!target.hp) return
  if (a.action === 'cone') {
    const cone = bossOf(run, a)!.cone!
    const slot = phaseSlot(run)
    fx(out, 'frost', a, a.aim, cone.range[slot] * 0.72, 0.62)
    if (inCone(a, a.aim, target, cone.range[slot], cone.arc[slot])) hit(run, out, a, target, cone.power[slot])
    return
  }
  if (a.action === 'slam') {
    const boss = bossOf(run, a)!
    const radius = boss.slam.radius[phaseSlot(run)]
    fx(out, 'fire', a, a.aim, radius, 0.58)
    fx(out, 'shock', a.aim, a.aim, radius, 0.64)
    if (distance(a.aim, target) <= radius) hit(run, out, a, target, boss.slam.power[phaseSlot(run)])
    return
  }
  if (a.action === 'basic') {
    const spec = unit(run, a.id)
    fx(out, spec.fx, a, target, a.id === 0 ? 1.64 : 1.03, 0.32)
    if (distance(a, target) <= reach(spec.reach, target) + 0.5) hit(run, out, a, target, 1, true)
    return
  }
  const skill = skillsFor(run.classId).find(s => s.id === a.action)!
  const effect = skill.effect
  if (effect.type === 'damage' && effect.jumps) {
    const evolved = evolutions.find(e => e.skill === skill.id && e.requires.every(id => run.upgrades.includes(id)))
    if (evolved) chain(run, out, a, target, evolved.power, effect.jumps, skill.fx, evolved.decay)
    else chain(run, out, a, target, effect.power, effect.jumps, skill.fx)
    return
  }
  fx(out, skill.fx, a, target, skill.range || 1.3, 0.55)
  if (effect.type === 'damage') {
    for (const enemy of run.actors.slice(1)) {
      if (enemy.hp > 0 && distance(enemy, a) <= reach(skill.range, enemy) + 0.18) {
        hit(run, out, a, enemy, effect.power, true)
      }
    }
  } else if (effect.type === 'heal') {
    heal(out, a, effect.amount)
  } else {
    const amount = Math.round(effect.amount * (1 + mod(run, 'ward')))
    a.shield = Math.min(2 * amount, a.shield + amount)
  }
}

export function enrage(run: Run, out: GameEvent[], a: Actor) {
  const boss = bossOf(run, a)
  run.bossPhase = 2
  if (!boss) return
  label(out, a, boss.enrage.label, 'status')
  fx(out, boss.enrage.fx, a, a, boss.enrage.radius, boss.enrage.duration)
}
