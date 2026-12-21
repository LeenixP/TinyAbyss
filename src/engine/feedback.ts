import type { GameEvent, HitResultEvent } from '../game/types'
import type { Cue } from './sound'

/** 普攻的接触特效紧邻落空结果。只在表现副本去掉它，保留已挥出的动作。 */
export function contactEvents(events: GameEvent[]) {
  const missed=(e?:GameEvent)=>e?.type==='hit-result' && e.move==='basic' && e.outcome==='miss'
  if(!events.some(missed)) return events
  return events.filter((e,i)=>e.type!=='fx'||!missed(events[i+1]))
}

/** 受击闪白的色调：受伤红、盾挡蓝、普攻暖白、金色（暴击与反击）。 */
export type Glow = 'hurt' | 'ward' | 'warm' | 'gold'

/** 表现层从命中结果派生的受击反馈：不读取飘字文本、特效名或伤害阈值。 */
export interface HitFeedback {
  flash: number
  shove: number
  shake: number
  sound: Cue | null
  glow: Glow
}

const quiet: HitFeedback = { flash: 0, shove: 0, shake: 0, sound: null, glow: 'warm' }
const tier = (flash: number, shove: number, shake: number, sound: Cue | null, glow: Glow): HitFeedback => ({ flash, shove, shake, sound, glow })

export function hitFeedback(e: HitResultEvent, sourceIsBoss = false): HitFeedback {
  if (e.outcome === 'miss') return quiet
  const heroTarget = e.target === 0
  // 接招与留招是英雄主动化解：闪白很轻、不击退。留招零伤用护幕音，接首招用金属接招音。
  if (e.tactic === 'reserve' || e.outcome === 'negated') return tier(0.2, 0, 0, 'ward', 'ward')
  if (e.tactic === 'parry') return tier(0.4, 0.1, 0.05, 'parry', 'hurt')
  if (e.outcome === 'blocked') return tier(heroTarget ? 0.35 : 0.5, 0, e.move === 'slam' && heroTarget ? 0.07 : 0, null, heroTarget ? 'ward' : 'warm')
  if (e.move === 'slam') {
    // 未被化解的重锤：最强的一档，击退与震屏都随伤害略增。
    if (heroTarget) return tier(1, 0.58, 0.14 + Math.min(0.1, e.damage * 0.0025), 'slam', 'hurt')
    return tier(0.8, 0.14, 0.06, e.crit ? 'crit' : 'hit', 'gold')
  }
  if (e.move === 'cone') {
    return heroTarget
      ? tier(1, 0.18, 0.06, 'hurt', 'hurt')
      : tier(0.8, 0.1, 0.03, e.crit ? 'crit' : 'hit', 'gold')
  }
  if (e.move === 'retaliate') {
    return tier(0.6, e.hpLoss > 0 ? 0.12 : 0, e.outcome === 'lethal' ? 0.08 : 0.02,
      e.outcome === 'lethal' ? null : 'hit', 'warm')
  }
  // 反击：金色闪白；同一步里已有接招音，这里不再叠一次命中音。
  if (e.move === 'counter') return tier(0.75, 0.16, 0.07, null, 'gold')
  if (heroTarget) {
    if (sourceIsBoss && e.move === 'basic') return tier(1, 0.16, 0.05, 'hurt', 'hurt')
    // 普通小怪普攻（包括凝胶）：只有受击音与闪白，不触发首领重击的强震与击退。
    return tier(1, 0, 0, 'hurt', 'hurt')
  }
  // 英雄打敌人：普攻轻、暴击金色、技能略重；致死不播命中音，留给击杀演出。
  return tier(e.crit ? 0.85 : e.move === 'basic' ? 0.45 : 0.55, e.crit ? 0.2 : 0, e.crit ? 0.05 : 0,
    e.outcome === 'lethal' ? null : e.crit ? 'crit' : 'hit', e.crit ? 'gold' : 'warm')
}

/** 同一步的 shot 也可能来自祭司，按紧随的真实命中识别，不改写原事件。 */
export function responseCues(events: readonly GameEvent[]) {
  const cues = new Map<number, { tint?: 'slash'; delay: number }>()
  let shot = -1, rebound = -1, reflected = -1
  events.forEach((e, i) => {
    if (e.type === 'fx') {
      if (e.fx === 'shot') shot = i
      if (e.fx === 'rebound') rebound = i
    }
    if (e.type !== 'hit-result') return
    if (e.move === 'retaliate' && shot >= 0) {
      cues.set(shot, { tint: 'slash', delay: 0 })
      reflected = e.outcome === 'lethal' ? -1 : e.target
    }
    if (e.move === 'counter' && reflected === e.target && rebound >= 0)
      cues.set(rebound, { delay: e.outcome === 'lethal' ? 0 : 6 / 60 })
    shot = rebound = -1
  })
  return cues
}
