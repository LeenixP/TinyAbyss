import type { FxId } from '../contracts/visual'
import { borrowMoves } from '../content/dungeon'
import { cooldown, RESERVE_RECOVERY, evolutionFor, goldOf, latestRules, mod, random, skillsFor, unit } from './run'
import type { Actor, BossConfig, GameEvent, HitOutcome, Point, Run } from './types'

export const point = ({ x, z }: Point): Point => ({ x, z })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const reach = (range: number, target: Actor) => range + (target.model === 'boss' ? 0.98 : 0)
/** 读取首领单位的配置；非首领单位返回 undefined。 */
export const bossOf = (run: Run, a: Actor): BossConfig | undefined => unit(run, a.id).boss
/** 当前首领阶段在配置元组中的下标：阶段 I 为 0，阶段 II 为 1。 */
export const phaseSlot = (run: Run) => run.bossPhase - 1
/** 本次首领动作锁定的阶段下标：起手时写入 a.phase，预警与命中判定共用同一组参数。 */
export const attackSlot = (run: Run, a: Actor) => (a.phase ?? run.bossPhase) - 1
/** 蓄力砸地在动作锁定阶段的地面预警与命中半径，来自首领配置。 */
export const blastRadius = (run: Run, a: Actor) => bossOf(run, a)!.slam.radius[attackSlot(run, a)]

/** 在命中帧快照坐标，不向渲染系统传递可变实体引用。 */
export function fx(out: GameEvent[], id: FxId, from: Point, to: Point, radius = 1.2, duration = 0.42, extra?: { arc?: number; tint?: FxId }) {
  out.push(extra
    ? { type: 'fx', fx: id, from: point(from), to: point(to), radius, duration, ...extra }
    : { type: 'fx', fx: id, from: point(from), to: point(to), radius, duration })
}

/** 霜爆类范围伤害的实际目标：近身范围与（进化后）带霜敌人取并集，每个敌人只返回一次。 */
export function frostburstTargets(run: Run, a: Actor, skill: { range: number }, evolved: boolean) {
  const targets: Actor[] = []
  for (const enemy of run.actors.slice(1)) {
    if (!enemy.hp) continue
    if (distance(enemy, a) <= reach(skill.range, enemy) + 0.18 || (evolved && enemy.chill > 0)) targets.push(enemy)
  }
  return targets
}

/** 锥形范围判定：目标距顶点不超过 range，且与锁定方向的夹角不超过 arc 的一半。 */
/** 新规则下带接招配置的首领（熔火锻王与冰晶守卫）。 */
export function guardedBoss(run: Run, a: Actor) {
  return latestRules(run) && !!run.guard && a.model === 'boss' && !!bossOf(run, a)?.parry
}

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

function result(out: GameEvent[], source: number, target: number, move: string, outcome: HitOutcome,
  damage = 0, absorbed = 0, hpLoss = 0, crit = false, tactic?: 'parry' | 'reserve') {
  out.push({ type: 'hit-result', source, target, move, outcome, damage, absorbed, hpLoss, crit, ...(tactic ? { tactic } : {}) })
}

function miss(out: GameEvent[], source: number, target: number, move: string) {
  result(out, source, target, move, 'miss')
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
      // 新规则掉金按种子/轮/房/敌人 ID 独立取值；旧局继续从 run.rng 抽取。
      const gold = a.model === 'boss' ? 35 : latestRules(run) ? goldOf(run, a.id) : 6 + Math.floor(random(run) * 6)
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

export interface HitOptions {
  /** 覆盖招式名；缺省读取来源当前动作。 */
  move?: string
  /** 不掷暴击随机数（接招反击等固定非暴击结算）。 */
  noCrit?: boolean
  /** 是否触发吸血，缺省按原规则英雄造成伤害才吸血。 */
  leech?: boolean
  /** 是否触发护盾反伤。 */
  retaliate?: boolean
  /** 扣防后伤害减半并向上取整（接首招）。 */
  halve?: boolean
  tactic?: 'parry' | 'reserve'
}

function hit(run: Run, out: GameEvent[], source: Actor, target: Actor, power: number, sword = false, opts: HitOptions = {}) {
  const crit = opts.noCrit ? false : source.crit > 0 && random(run) < source.crit
  if (source.id === 0) {
    if (target.hp < target.maxHp * 0.5) power *= 1 + mod(run, 'execute')
    if (sword && target.chill > 0 && mod(run, 'freeze')) power *= 1.3
  }
  let damage = Math.max(1, Math.round(source.atk * power * (crit ? 2 : 1) - target.def))
  if (opts.halve) damage = Math.max(1, Math.ceil(damage / 2))
  const absorbed = Math.min(target.shield, damage)
  target.shield -= absorbed
  if (absorbed) {
    fx(out, 'guard', target, target, 0.85, 0.28)
    if (damage === absorbed) label(out, target, '格挡', 'status')
  }
  const dealt = wound(run, out, target, damage - absorbed, crit)
  const outcome: HitOutcome = dealt === 0 && absorbed > 0 ? 'blocked' : target.hp === 0 ? 'lethal' : 'hit'
  const move = opts.move ?? (source.action || 'basic')
  result(out, source.id, target.id, move, outcome, damage, absorbed, dealt, crit, opts.tactic)
  if (target.id === 0 && target.hp === 0 && run.guard && latestRules(run) &&
    source.model === 'boss' && bossOf(run, source)?.parry) {
    run.keyResult = { kind: 'fatal', move: move === 'slam' || move === 'cone' ? move : 'basic',
      phase: source.phase ?? run.bossPhase, plan: run.guard.plan, used: run.guard.used }
  }
  if (source.id === 0 && opts.leech !== false) heal(out, source, dealt * mod(run, 'leech'), true)
  if (absorbed && target.id === 0 && target.hp > 0 && opts.retaliate !== false && mod(run, 'retaliate')) {
    // 反伤单列一条结果，不与主攻击合并。
    fx(out, 'shot', target, source)
    const amount = Math.round(absorbed * mod(run, 'retaliate'))
    const lost = wound(run, out, source, amount)
    result(out, target.id, source.id, 'retaliate', source.hp === 0 ? 'lethal' : 'hit', amount, 0, lost, false)
  }
}

/** 单房实验的弩矢与近战共用防御、吸收、反伤、掉落及真实损失结算。 */
export function resolveQuarrel(run: Run, out: GameEvent[], shooter: Actor, landed: boolean) {
  const target = run.actors[0]
  if (!target.hp) return
  if (!landed) return miss(out, shooter.id, target.id, 'quarrel')
  hit(run, out, shooter, target, 1, false, {move:'quarrel', retaliate:shooter.hp > 0})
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

/** 预警落空：释放锁定，未兑现机会保留。 */
function attackMiss(run: Run, out: GameEvent[], a: Actor, target: Actor, move: string, locked = false) {
  const g = run.guard
  if (g?.lock) {
    if (locked) label(out, target, g.lock === 'parry' ? '接招落空' : '留招落空', 'status')
    g.lock = null
  }
  miss(out, a.id, target.id, move)
}

/** 本招命中时是否已有接招锁定（预警起手时锁定，跨 IMPACT 仍有效）。 */
const guarded = (run: Run, a: Actor) => !run.borrow && run.guard?.lock != null && guardedBoss(run, a)

/**
 * E16 借招：每房第一次有效普攻后追加一次群体余震或寒扇，不触发自身、不消耗额外随机数。
 * 落点/方向取普攻起手快照，首击击杀目标仍以原落点生效；同一次追加内的多个目标各自独立结算。
 */
function borrowStrike(run: Run, out: GameEvent[], a: Actor, aim: Point) {
  const kind = run.borrow
  if (!kind || run.borrowUsed) return
  const cfg = borrowMoves[kind]
  run.borrowUsed = true
  const center = point(aim)
  if (kind === 'hammer') {
    const radius = cfg.radius!
    fx(out, 'fire', a, center, radius, 0.58)
    fx(out, 'shock', center, center, radius, 0.64)
    label(out, a, '熔火余震', 'status')
    for (const enemy of run.actors.slice(1)) {
      if (enemy.hp > 0 && distance(enemy, center) <= radius + 1e-9) {
        hit(run, out, a, enemy, cfg.power, false, { move: 'borrow-hammer', noCrit: true, leech: false })
      }
    }
    return
  }
  const range = cfg.range!, arc = cfg.arc!
  fx(out, 'rebound', a, center, range, 0.42, { arc, tint: 'frost' })
  label(out, a, '寒霜回响', 'status')
  for (const enemy of run.actors.slice(1)) {
    if (enemy.hp > 0 && inCone(a, center, enemy, range, arc)) {
      hit(run, out, a, enemy, cfg.power, false, { move: 'borrow-frost', noCrit: true, leech: false })
      if (enemy.hp > 0) {
        enemy.chill = Math.max(enemy.chill, cfg.chill!)
        fx(out, 'frost', enemy, enemy, 0.87, 0.85)
      }
    }
  }
}

/** 首领危险招命中：先验存活与范围，再按锁定结果兑现接首招/留招。 */
function landed(run: Run, out: GameEvent[], a: Actor, target: Actor, power: number, move: 'slam' | 'cone') {
  const g = run.guard
  const lock = g?.lock ?? null
  const phase = a.phase ?? run.bossPhase
  if (lock && guardedBoss(run, a)) {
    if (lock === 'reserve') {
      g!.used = true; g!.lock = null
      const raw = Math.max(1, Math.round(a.atk * power - target.def))
      // 留招只在真正挡下重招时占用支援技能。保留已起手的动作，冷缩构筑按自身上限封顶。
      if (run.ruleset >= 6) {
        for (const [i, skill] of skillsFor(run.classId, run.ruleset).entries()) {
          if (skill.effect.type === 'damage') continue
          run.cooldowns[i] = Math.max(run.cooldowns[i], Math.min(RESERVE_RECOVERY, cooldown(run, i)))
          if (run.queued === i) run.queued = -1
        }
      }
      run.keyResult = { kind: 'reserve', move, phase, damage: raw, shield: target.shield }
      label(out, target, '留招截下', 'status')
      result(out, a.id, target.id, move, 'negated', raw, 0, 0, false, 'reserve')
      return
    }
    if (lock === 'parry') {
      g!.used = true; g!.lock = null
      const full = Math.max(1, Math.round(a.atk * power - target.def))
      const saved = full - Math.max(1, Math.ceil(full / 2))
      label(out, target, '接首招', 'status')
      hit(run, out, a, target, power, false, { move, halve: true, tactic: 'parry' })
      // 英雄存活时记录接招结果；英雄倒下则交由 hit 记录致死来源。
      if (target.hp > 0) {
        if (a.hp > 0) {
          const bossHpBefore = a.hp
          // 反向落锤：金色锤体沿弧线打回首领脚下，轮廓与首领的砸地预警区分。
          if (move === 'cone') fx(out, 'rebound', target, a, 1.25, 0.42, { tint: 'frost' })
          else fx(out, 'rebound', target, a, 1.1, 0.3)
          // 反击只结算一次：按一次非暴击普攻计，不吸血、不连锁、不反伤、不消耗随机数。
          hit(run, out, target, a, 1, true, { move: 'counter', noCrit: true, leech: false, retaliate: false })
          run.keyResult = { kind: 'parry', move, phase, saved,
            counter: bossHpBefore - a.hp, killed: a.hp === 0 }
        } else {
          // 盾反先杀：首领已倒，不再追击。
          run.keyResult = { kind: 'parry', move, phase, saved, counter: 0, killed: true }
        }
      }
      return
    }
  }
  hit(run, out, a, target, power, false, { move })
}

/** 普攻、首领动作及技能在同一命中时刻结算。 */
export function impact(run: Run, out: GameEvent[], a: Actor) {
  const target = run.actors[a.target]
  if (!target.hp) { if (run.guard?.lock) run.guard.lock = null; return }
  if (a.action === 'cone') {
    const cone = bossOf(run, a)!.cone!
    const slot = attackSlot(run, a)
    const inside = inCone(a, a.aim, target, cone.range[slot], cone.arc[slot])
    // 被接住的冰扇不喷出扇形吐息：由盾面弧光与折返冰扇表达；落空时照常在原方向展开。
    if (inside && guarded(run, a)) fx(out, 'ward', target, a, 1.28, 0.44, { tint: run.guard!.lock === 'reserve' ? 'guard' : 'ward' })
    else fx(out, 'frost', a, a.aim, cone.range[slot] * 0.72, 0.62)
    if (inside) landed(run, out, a, target, cone.power[slot], 'cone')
    else attackMiss(run, out, a, target, 'cone', true)
    return
  }
  if (a.action === 'slam') {
    const boss = bossOf(run, a)!
    const slot = attackSlot(run, a)
    const radius = boss.slam.radius[slot]
    const inside = distance(a.aim, target) <= radius
    // 被接招截下的重击不炸开：命中时由盾面弧光表达；落空时照常砸在原落点。
    if (inside && guarded(run, a)) fx(out, 'ward', target, a, 1.28, 0.44, { tint: run.guard!.lock === 'reserve' ? 'guard' : 'ward' })
    else if (unit(run, a.id).fx === 'frost') {
      // 冰卫冰锤落点是冰裂：碎冰四溅加寒霜震环，不冒火。
      fx(out, 'frost', a, a.aim, radius, 0.58)
      fx(out, 'shock', a.aim, a.aim, radius, 0.64, { tint: 'frost' })
    } else {
      fx(out, 'fire', a, a.aim, radius, 0.58)
      fx(out, 'shock', a.aim, a.aim, radius, 0.64)
    }
    if (inside) landed(run, out, a, target, boss.slam.power[slot], 'slam')
    else attackMiss(run, out, a, target, 'slam', true)
    return
  }
  if (a.action === 'basic') {
    const spec = unit(run, a.id)
    fx(out, spec.fx, a, target, a.id === 0 ? 1.64 : 1.03, 0.32)
    if (distance(a, target) <= reach(spec.reach, target) + 0.5) {
      hit(run, out, a, target, 1, true, { move: 'basic' })
      if (a.id === 0 && run.borrow && !run.borrowUsed) borrowStrike(run, out, a, a.aim)
    } else miss(out, a.id, target.id, 'basic')
    return
  }
  const skill = skillsFor(run.classId, run.ruleset).find(s => s.id === a.action)!
  const effect = skill.effect
  if (effect.type === 'damage' && effect.jumps) {
    const evolved = evolutionFor(run.classId, run.upgrades, skill.id)
    if (evolved) chain(run, out, a, target, evolved.power, effect.jumps, skill.fx, evolved.decay)
    else chain(run, out, a, target, effect.power, effect.jumps, skill.fx)
    return
  }
  fx(out, skill.fx, a, target, skill.range || 1.3, 0.55)
  if (effect.type === 'damage') {
    const evolved = evolutionFor(run.classId, run.upgrades, skill.id)
    const power = evolved ? evolved.power : effect.power
    if (evolved?.targets === 'chilled') {
      // 霜华新星：范围内与带霜敌人取并集，每敌只结算一次。
      for (const enemy of frostburstTargets(run, a, skill, true)) hit(run, out, a, enemy, power, true)
      return
    }
    for (const enemy of run.actors.slice(1)) {
      if (enemy.hp > 0 && distance(enemy, a) <= reach(skill.range, enemy) + 0.18) {
        hit(run, out, a, enemy, power, true)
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
  if (run.guard) { run.guard.phase2Start = false; run.guard.phase2Repeat = null }
  if (!boss) return
  label(out, a, boss.enrage.label, 'status')
  fx(out, boss.enrage.fx, a, a, boss.enrage.radius, boss.enrage.duration)
}
