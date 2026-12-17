import { IMPACT } from '../contracts/visual'
import { events, rooms } from '../content/dungeon'
import { distance, enrage, fx, impact, phaseSlot, point, reach } from './combat'
import { canUse, cooldown, DT, eventRoll, reward, skillsFor, unit } from './run'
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
  for (const [i, s] of skillsFor(run.classId).entries()) {
    if (!canUse(run, i)) continue
    if (s.effect.type === 'heal') {
      if (hero.maxHp - hero.hp >= s.effect.amount) return i
      continue
    }
    if (s.effect.type === 'guard' && hero.shield > 0) continue
    if (s.range !== 0 && distance(hero, enemy) > reach(s.range, enemy)) continue
    if (other === -1) other = i
  }
  return other
}

function act(run: Run, a: Actor, target: Actor, out: GameEvent[], dt: number) {
  const spec = unit(run, a.id)
  const index = a.id === 0 ? skillIndex(run, target) : -1
  const skill = skillsFor(run.classId)[index]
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
  } else if (spec.boss && (a.turns % spec.boss.slam.every[phaseSlot(run)] === 1)) {
    // 蓄力锁定地面，预警与撞击共用首领配置的半径与时钟。
    const slot = phaseSlot(run)
    a.action = 'slam'
    a.duration = spec.boss.slam.duration[slot]
    fx(out, 'warning', a, a.aim, spec.boss.slam.radius[slot], a.duration * IMPACT)
  } else if (spec.boss?.cone && (a.turns % spec.boss.cone.every[phaseSlot(run)] === 0)) {
    // 锥形吐息锁定施放瞬间的朝向，预警扇形与结算共用配置。
    const slot = phaseSlot(run)
    const cone = spec.boss.cone
    a.action = 'cone'
    a.motion = 'cast'
    a.duration = cone.duration[slot]
    fx(out, 'warning', a, a.aim, cone.range[slot], a.duration * IMPACT, { arc: cone.arc[slot], tint: 'frost' })
  }
}

function tick(run: Run, a: Actor, out: GameEvent[]) {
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
  const dt = a.chill && a.action !== 'slam' && a.action !== 'cone' ? DT * 0.65 : DT
  a.chill = Math.max(0, a.chill - DT)
  a.cooldown = Math.max(0, a.cooldown - dt)
  if (a.action || a.motion === 'hit') {
    const before = a.progress
    a.progress = Math.min(1, a.progress + dt / a.duration)
    if (a.action && before < IMPACT && a.progress >= IMPACT) impact(run, out, a)
    if (a.progress < 1 || !a.hp) return
    if (a.action === 'basic' || a.action === 'slam' || a.action === 'cone') {
      a.cooldown = spec.recovery * (boss && run.bossPhase === 2 ? boss.slam.recovery : 1)
    }
    a.action = ''
    a.progress = 0
  }
  if (boss && a.hp <= a.maxHp * boss.phaseAt && run.bossPhase === 1) enrage(run, out, a)
  const target = a.id ? run.actors[0] : run.actors.slice(1).filter(b => b.hp)
    .sort((b, c) => distance(a, b) - distance(a, c))[0]
  if (target?.hp) act(run, a, target, out, dt)
}

/** 让近战怪沿圆周散开。只旋转相对位置，不让分离推力把已经就位的怪推出攻击范围。 */
function separate(actors: Actor[]) {
  const clamp = (v: number) => Math.max(-3.8, Math.min(3.8, v))
  const hero=actors[0]
  function orbit(actor:Actor,angle:number) {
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
  const out: GameEvent[] = []
  if (run.phase !== 'battle') return out
  run.time += DT
  run.roomTime += DT
  run.cooldowns = run.cooldowns.map(c => Math.max(0, c - DT))
  for (const a of run.actors) tick(run, a, out)
  separate(run.actors)
  const hero = run.actors[0]
  if (run.clearedAt === null && (!hero.hp || run.actors.slice(1).every(a => !a.hp))) {
    run.queued = -1
    run.clearedAt = run.roomTime
    for (const a of run.actors) a.action = ''
  }
  if (run.clearedAt !== null && run.roomTime - run.clearedAt >= 1.28) {
    if (!hero.hp) run.phase = 'lost'
    else if (!run.endless && run.room + 1 === rooms.length) run.phase = 'won'
    else if (eventRoll(run)) { run.phase = 'event'; run.event = events[0].id }
    else reward(run)
  }
  return out
}
