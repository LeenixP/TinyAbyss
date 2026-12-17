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

export type RuleId = 'normal' | 'hard'
/** 单档规则配置：难度只通过数值派生入口作用，不改基础内容表。 */
export interface Rule {
  id: RuleId
  name: string
  description: string
  /** 敌人生命倍率 */
  enemyHp: number
  /** 敌人攻击倍率 */
  enemyAtk: number
  /** 换房时英雄恢复的生命 */
  roomHeal: number
}

/** 商店货架上的一件商品：药剂、强化或词条。 */
export type ShopOffer =
  | { kind: 'heal'; cost: number; sold: boolean }
  | { kind: 'upgrade' | 'affix'; id: string; cost: number; sold: boolean }

export interface Run {
  version: 1
  classId: string
  /** 本局规则 ID，旧档缺省 normal。 */
  rule: RuleId
  /** 是否无尽模式：四房循环且不产生 won，旧档缺省 false。 */
  endless: boolean
  /** 无尽模式已完成的四房轮次数（从 0 开始）；标准模式恒为 0。 */
  cycle: number
  seed: number
  rng: number
  phase: 'ready' | 'battle' | 'choice' | 'event' | 'shop' | 'won' | 'lost'
  /** 房位索引从 0 开始，当前房间模板见 rooms[run.plan[run.room]] */
  room: number
  /** 本局四个房位各自选用的房间模板下标；旧档缺省为经典顺序。 */
  plan: number[]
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
  /** 商店阶段的固定货架；其他阶段为 null，旧档缺省 null。 */
  shop: ShopOffer[] | null
  /** 开局外观 ID，对应 content/landscapes.ts 的 outfits；旧档缺省为 default。 */
  outfit: string
  /** 胜利结算是否已计入独立档案，避免重复读取或读档重复发奖。 */
  rewarded: boolean
  choices: string[]
  clearedAt: number | null
}

export type GameEvent =
  | { type: 'fx'; fx: FxId; from: Point; to: Point; radius: number; duration: number; arc?: number; tint?: FxId }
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

export interface BossConfig {
  /** 阶段 II 触发阈值：首领生命不高于 maxHp * phaseAt 时转阶段。 */
  phaseAt: number
  /** 蓄力砸地节奏：半径、周期与时长按阶段 I / II 配置。 */
  slam: {
    /** 阶段 I / II 每隔几次出手蓄力一次。 */
    every: [number, number]
    /** 阶段 I / II 蓄力总时长（秒）。 */
    duration: [number, number]
    /** 阶段 I / II 地面预警与命中半径。 */
    radius: [number, number]
    /** 阶段 I / II 伤害倍率。 */
    power: [number, number]
    /** 阶段 II 蓄力后的后摇倍率（阶段 I 为 1）。 */
    recovery: number
  }
  /** 锥形预警招式：仅部分首领拥有，朝锁定方向释放扇形。 */
  cone?: {
    /** 阶段 I / II 每隔几次出手释放一次（出手次数能被该值整除时触发，且须与蓄力周期不冲突）。 */
    every: [number, number]
    /** 阶段 I / II 前摇总时长（秒）。 */
    duration: [number, number]
    /** 阶段 I / II 扇形半径（长度）。 */
    range: [number, number]
    /** 阶段 I / II 扇形总张角（弧度，须小于整圆）。 */
    arc: [number, number]
    /** 阶段 I / II 伤害倍率。 */
    power: [number, number]
  }
  /** 转阶段提示文字与演出。 */
  enrage: { label: string; fx: FxId; radius: number; duration: number }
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
  /** 首领（model 为 boss 的怪物必填）的蓄力节奏与转阶段配置 */
  boss?: BossConfig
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
  mods: Partial<Record<'atk' | 'def' | 'maxHp' | 'crit' | 'chain' | 'leech' | 'retaliate' | 'haste' | 'freeze' | 'execute' | 'ward', number>>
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
  /** 房位：1–3 为普通房，4 为首领房。 */
  tier: 1 | 2 | 3 | 4
  spawns: (Point & { monster: string })[]
}
