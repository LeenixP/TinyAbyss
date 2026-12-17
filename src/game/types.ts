import type { FxId, IconId, ModelId, Motion } from '../contracts/visual'

export interface Point { x: number; z: number }
export interface Actor extends Point {
  id: number
  model: ModelId
  name: string
  facing: number
  /** 动作进度 0..1，死亡后保留到换房。 */
  motion: Motion
  progress: number
  hp: number
  maxHp: number
  shield: number
  atk: number
  def: number
  crit: number
  /** 减速剩余秒数 */
  chill: number
  /** 当前动作总时长、目标和预定技能 */
  duration: number
  target: number
  action: string
  aim: Point
  cooldown: number
  turns: number
}

export interface Run {
  version: 1
  classId: string
  seed: number
  rng: number
  phase: 'ready' | 'battle' | 'choice' | 'event' | 'won' | 'lost'
  /** 房间索引从 0 开始，当前房间配置见 rooms[run.room] */
  room: number
  /** actors[0] 固定为英雄 */
  actors: Actor[]
  bossPhase: 1 | 2
  /** 游戏内秒数 */
  time: number
  roomTime: number
  gold: number
  kills: number
  auto: boolean
  /** 对应当前职业技能栏的剩余冷却秒数 */
  cooldowns: number[]
  /** 待释放技能的索引，-1 为空 */
  queued: number
  upgrades: string[]
  /** 单一武器槽的当前词条 ID，null 为无词条。换词条只替换、不叠加。 */
  affix: string | null
  /** 当前待决的泉水事件 ID；非 event 阶段为 null。 */
  event: string | null
  choices: string[]
  clearedAt: number | null
}

export type GameEvent =
  | { type: 'fx'; fx: FxId; from: Point; to: Point; radius: number; duration: number }
  | { type: 'text'; at: Point; actor: number; text: string; kind: 'damage' | 'crit' | 'heal' | 'gold' | 'status' }

export interface Skill {
  id: string
  name: string
  description: string
  icon: IconId
  cooldown: number
  motion: Motion
  duration: number
  range: number
  fx: FxId
  effect: Effect
}

export interface Unit {
  id: string
  name: string
  model: ModelId
  hp: number
  atk: number
  def: number
  crit: number
  speed: number
  reach: number
  /** 两次攻击间的休息时间 */
  recovery: number
  /** 普通攻击的前后摇总时长 */
  swing: number
  fx: FxId
  /** 职业的四个技能 ID，按 1–4 栏位顺序；怪物不使用 */
  skills?: string[]
  /** 开局职业选择的一行说明 */
  blurb?: string
}

export type Effect =
  | { type: 'damage'; power: number; jumps?: number }
  | { type: 'heal' | 'guard'; amount: number }

export interface Upgrade {
  id: string
  name: string
  description: string
  icon: IconId
  kind: '装备' | '遗物' | '技艺'
  mods: Partial<Record<'atk' | 'def' | 'maxHp' | 'crit' | 'chain' | 'leech' | 'retaliate' | 'haste' | 'freeze' | 'execute', number>>
}

export type Mods = Upgrade['mods']
export interface Affix {
  id: string
  name: string
  description: string
  icon: IconId
  mods: Mods
}

export interface Evolution {
  id: string
  name: string
  skill: string
  requires: [string, string]
  description: string
  power: number
  decay: number
}

export interface EventDef {
  id: string
  name: string
  description: string
  cost: number
  heal: number
}

export interface Room {
  id: string
  name: string
  spawns: (Point & { monster: string })[]
}
