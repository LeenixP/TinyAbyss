import { IMPACT } from '../contracts/visual'
import { events, LANTERN, SLOTS } from '../content/dungeon'
import { distance, enrage, frostburstTargets, fx, guardedBoss, impact, phaseSlot, point, reach } from './combat'
import { advanceDirect, beginCamp, canUse, cooldown, DT, eventRoll, evolutionFor, isCampEndless, lanternActor, latestRules, reward, skillsFor, unit } from './run'
import type { Actor, GameEvent, Run } from './types'

function skillIndex(run: Run, enemy: Actor) {
  const hero = run.actors[0]
  if (run.queued >= 0) {
    if (canUse(run, run.queued)) return run.queued
    run.queued = -1
  }
  if (!run.auto) return -1
  // 足额治疗优先，随后依次检查范围和护盾余量。技能栏顺序决定同级优先级。
  let other = -1
  for (const [i, s] of skillsFor(run.classId, run.ruleset).entries()) {
    if (!canUse(run, i)) continue
    if (s.effect.type === 'heal') {
      if (hero.maxHp - hero.hp >= s.effect.amount) return i
      continue
    }
    if (s.effect.type === 'guard' && hero.shield > 0) continue
    if (s.range !== 0) {
      // 自动施放与实际命中目标共用查询：进化霜爆有带霜敌人即可施放，不要求最近目标在近身范围。
      const evolved = evolutionFor(run.classId, run.upgrades, s.id)
      const canHit = evolved?.targets === 'chilled'
        ? frostburstTargets(run, hero, s, true).length > 0
        : distance(hero, enemy) <= reach(s.range, enemy)
      if (!canHit) continue
    }
    if (other === -1) other = i
  }
  return other
}

/** 进入预警时锁定本招应对：接首招在任意阶段；留招仅在二阶段。 */
function lockGuard(run: Run, a: Actor) {
  const g = run.guard
  if (!g || run.borrow || !guardedBoss(run, a) || g.used || g.lock !== null) return
  if (a.action !== 'slam' && a.action !== 'cone') return
  if (g.plan === 'first') g.lock = 'parry'
  else if (run.bossPhase === 2) g.lock = 'reserve'
}

function act(run: Run, a: Actor, target: Actor, out: GameEvent[], dt: number) {
  const spec = unit(run, a.id)
  const index = a.id === 0 ? skillIndex(run, target) : -1
  const skill = skillsFor(run.classId, run.ruleset)[index]
  const range = reach(skill?.range ?? spec.reach, target)
  const d = distance(a, target)
  a.facing = Math.atan2(target.x - a.x, target.z - a.z)
  if (d > range && skill?.range !== 0) {
    const step = Math.min(spec.speed * dt, d - range + 0.001)
    a.x += (target.x - a.x) / d * step
    a.z += (target.z - a.z) / d * step
    a.motion = a.id === 0 ? 'run' : 'walk'
    return
  }
  if (!skill && a.cooldown > 0) {
    a.motion = 'idle'
    return
  }
  a.turns++
  a.progress = 0
  a.aim = point(target)
  a.target = target.id
  a.motion = skill?.motion ?? 'attack'
  a.duration = skill?.duration ?? spec.swing
  a.action = skill?.id ?? 'basic'
  if (skill) {
    run.queued = -1
    run.cooldowns[index] = cooldown(run, index)
    if (skill.range === 0) a.target = a.id
  } else if (spec.boss) {
    const slot = phaseSlot(run)
    const boss = spec.boss
    const opening = guardedBoss(run, a) && run.bossPhase === 2 && run.guard && !run.guard.phase2Start ? boss.parry?.opening : undefined
    if (opening) {
      // 二阶段首个动作固定（锻王重锤 / 冰卫开扇），预警形状从头到尾不中途变化。
      if (run.guard) {
        run.guard.phase2Start = true
        // 仅开扇开场记录待检查标记：若下一招按节奏仍是开扇，则改为普攻避免接连重复。
        run.guard.phase2Repeat = opening === 'cone' ? 'cone' : null
      }
      a.phase = run.bossPhase
      if (opening === 'slam') {
        a.action = 'slam'
        a.duration = boss.slam.duration[slot]
        fx(out, 'warning', a, a.aim, boss.slam.radius[slot], a.duration * IMPACT)
      } else if (boss.cone) {
        a.action = 'cone'
        a.motion = 'cast'
        a.duration = boss.cone.duration[slot]
        fx(out, 'warning', a, a.aim, boss.cone.range[slot], a.duration * IMPACT, { arc: boss.cone.arc[slot], tint: 'frost' })
      }
      lockGuard(run, a)
    } else {
      let move: 'slam' | 'cone' | null = null
      if (a.turns % boss.slam.every[slot] === 1) move = 'slam'
      else if (boss.cone && a.turns % boss.cone.every[slot] === 0) move = 'cone'
      const pending = guardedBoss(run, a) ? (run.guard?.phase2Repeat ?? null) : null
      if (pending && run.guard) run.guard.phase2Repeat = null
      if (pending && move === pending) move = null
      if (move === 'slam') {
        // 蓄力锁定地面，预警与撞击共用首领配置的半径与时钟。
        a.phase = run.bossPhase
        a.action = 'slam'
        a.duration = boss.slam.duration[slot]
        fx(out, 'warning', a, a.aim, boss.slam.radius[slot], a.duration * IMPACT)
        lockGuard(run, a)
      } else if (move === 'cone' && boss.cone) {
        // 锥形吐息锁定施放瞬间的朝向，预警扇形与结算共用配置。
        a.phase = run.bossPhase
        a.action = 'cone'
        a.motion = 'cast'
        a.duration = boss.cone.duration[slot]
        fx(out, 'warning', a, a.aim, boss.cone.range[slot], a.duration * IMPACT, { arc: boss.cone.arc[slot], tint: 'frost' })
        lockGuard(run, a)
      }
    }
  }
}

/** 显式注入的单房试验。正常 step、读取的存档和其他房位均不会创建它。 */
export interface Encounter {
  decide(actor: Actor, nearest: Actor, dt: number): Actor | null
  pinned(actor: Actor): boolean
  strike(actor: Actor, out: GameEvent[]): boolean
  flight(out: GameEvent[]): void
}

function tick(run: Run, a: Actor, out: GameEvent[], encounter?: Encounter) {
  if (a.hp === 0) {
    a.progress = Math.min(1, a.progress + DT / a.duration)
    return
  }
  if (run.clearedAt !== null) {
    a.motion = a.id === 0 ? 'victory' : 'idle'
    a.progress = Math.min(1, run.roomTime - run.clearedAt)
    return
  }
  const spec = unit(run, a.id)
  const boss = spec.boss
  // 蓄力与锥形前摇不受减速与转阶段影响，保证预警持续时间准确。
  const dt = a.chill && a.action !== 'slam' && a.action !== 'cone' ? DT * 0.75 : DT
  a.chill = Math.max(0, a.chill - DT)
  a.cooldown = Math.max(0, a.cooldown - dt)
  if (a.action || a.motion === 'hit') {
    const before = a.progress
    a.progress = Math.min(1, a.progress + dt / a.duration)
    if (a.action && before < IMPACT && a.progress >= IMPACT && !encounter?.strike(a, out)) impact(run, out, a)
    if (a.progress < 1 || !a.hp) return
    if (a.action === 'basic' || a.action === 'slam' || a.action === 'cone') {
      a.cooldown = spec.recovery * (boss && run.bossPhase === 2 ? boss.slam.recovery : 1)
    }
    a.action = ''
    a.progress = 0
  }
  if (boss && a.hp <= a.maxHp * boss.phaseAt && run.bossPhase === 1) enrage(run, out, a)
  const lamp = a.id === 0 && run.lantern?.chase && run.lantern.result === 'lit' ? lanternActor(run) : undefined
  const nearest = a.id ? run.actors[0] : run.actors.slice(1).filter(b => b.hp)
    .sort((b, c) => distance(a, b) - distance(a, c))[0]
  // 已排队的手动技能保留近敌规则，追灯只引导其余自动行动。
  const target = lamp?.hp && run.queued < 0 ? lamp : nearest
  if (!target?.hp) return
  const next = encounter && (a.id || run.queued < 0) && !lamp?.hp && !run.guard?.lock
    ? encounter.decide(a, target, dt) : target
  if (next?.hp) act(run, a, next, out, dt)
}

/** 命中已结算，卡在第六秒杀灯也算及时。 */
export function tickLantern(run: Run, elapsed: number, out: GameEvent[] = []) {
  const lamp = lanternActor(run), state = run.lantern
  if (!lamp || state?.result !== 'lit') return
  if (!lamp.hp) {
    state.result = 'quenched'
    return state.result
  }
  if (elapsed + 1e-9 < LANTERN.deadline) return
  state.result = 'shielded'
  for (const ally of run.actors.slice(1)) {
    if (ally !== lamp && ally.hp > 0) {
      ally.shield += LANTERN.shield
      fx(out, 'guard', ally, ally, .85, .5)
    }
  }
  return state.result
}

/** 让近战怪沿圆周散开。只旋转相对位置，不让分离推力把已经就位的怪推出攻击范围。 */
function separate(actors: Actor[], encounter?: Encounter) {
  const clamp = (v: number) => Math.max(-3.8, Math.min(3.8, v))
  const hero=actors[0]
  function orbit(actor:Actor,angle:number) {
    if (encounter?.pinned(actor)) return
    const x=actor.x-hero.x,z=actor.z-hero.z
    actor.x=clamp(hero.x+x*Math.cos(angle)-z*Math.sin(angle))
    actor.z=clamp(hero.z+x*Math.sin(angle)+z*Math.cos(angle))
    if(actor.action&&actor.action!=='slam'&&actor.action!=='cone') actor.facing=Math.atan2(hero.x-actor.x,hero.z-actor.z)
  }
  for (let i = 1; i < actors.length; i++) {
    const a = actors[i]
    if (!a.hp) continue
    for (let j = i + 1; j < actors.length; j++) {
      const b = actors[j]
      if (!b.hp) continue
      const d = distance(a, b)
      if (d >= 1.98) continue
      const side=(a.x-hero.x)*(b.z-hero.z)-(b.x-hero.x)*(a.z-hero.z)
      const angle=Math.min(.021,(1.98-d)*.1)*(side<0?-1:1)
      orbit(a,-angle)
      orbit(b,angle)
    }
  }
}

/** 一次只推进 1 个固定帧。局外阶段保持静止，不产生事件。 */
export function step(run: Run): GameEvent[] {
  return advanceBattle(run)
}

export function advanceBattle(run: Run, trial?: Encounter): GameEvent[] {
  const encounter = trial && run.ruleset === 6 && !run.room && !run.cycle && !run.endless ? trial : undefined
  const out: GameEvent[] = []
  if (run.phase !== 'battle') return out
  run.time += DT
  run.roomTime += DT
  run.cooldowns = run.cooldowns.map(c => Math.max(0, c - DT))
  for (const a of run.actors) tick(run, a, out, encounter)
  if (encounter && run.clearedAt === null) encounter.flight(out)
  if (run.clearedAt === null) tickLantern(run, run.roomTime, out)
  separate(run.actors, encounter)
  const hero = run.actors[0]
  if (run.clearedAt === null && (!hero.hp || run.actors.slice(1).every(a => !a.hp))) {
    run.queued = -1
    run.clearedAt = run.roomTime
    for (const a of run.actors) a.action = ''
    if (run.guard?.lock) run.guard.lock = null
  }
  if (run.clearedAt !== null && run.roomTime - run.clearedAt >= 1.28) {
    if (!hero.hp) run.phase = 'lost'
    else if (!run.endless && run.room + 1 === SLOTS) run.phase = 'won'
    else if (isCampEndless(run)) {
      // E15 新无尽：首轮前三房沿用选卡/商店；击败首领进轮末休整，此后清场直进。
      if (run.room + 1 === SLOTS) beginCamp(run)
      else if (run.cycle === 0) {
        run.spring = eventRoll(run)
        reward(run)
      } else advanceDirect(run)
    }
    else if (latestRules(run)) {
      // 新规则：清场直接选卡；幽泉命中改为替换后续商店药剂，不再单独占一屏事件。
      run.spring = eventRoll(run)
      reward(run)
    }
    else if (eventRoll(run)) { run.phase = 'event'; run.event = events[0].id }
    else reward(run)
  }
  return out
}
