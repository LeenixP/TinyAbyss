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
  /** 本次首领动作锁定的阶段（1/2）：预警起手时写入，跨半血仍按锁定阶段结算。 */
  phase: 1 | 2
}

export type RuleId = 'normal' | 'hard'
/** 1：旧规则；2：E07–E13；3：E14–E15；4：E16 无尽；5：E18 执灯者；6：留招共用防护与治疗冷却。旧档缺省 1。 */
export type Ruleset = 1 | 2 | 3 | 4 | 5 | 6

export interface LanternState {
  chase: boolean
  result: 'lit' | 'quenched' | 'shielded'
  rerolled: boolean
}

/** E16 每轮条件：枯泉减半换房恢复，护送给普通房最远敌人一次护盾。 */
export type CycleCondition = 'drought' | 'escort'
/** E16 借用的首领招式：熔火锻王的重锤余震与冰晶守卫的寒霜回响。 */
export type BorrowKind = 'hammer' | 'frost'

/** 首领接招预设：first=接首招，second=留给狂暴。 */
export type GuardPlan = 'first' | 'second'
/** 当前预警招锁定的结算方式。 */
export type GuardLock = 'parry' | 'reserve'
/** 结算用的一条结构化关键结果或致死来源。 */
export type KeyResult =
  | { kind: 'parry'; move: 'slam' | 'cone'; phase: 1 | 2; saved: number; counter: number; killed: boolean }
  | { kind: 'reserve'; move: 'slam' | 'cone'; phase: 1 | 2; damage: number; shield: number }
  | { kind: 'fatal'; move: 'slam' | 'cone' | 'basic'; phase: 1 | 2; plan: GuardPlan; used: boolean }

/** 首领决斗的接招状态：每场首领房一次机会。 */
export interface GuardState {
  plan: GuardPlan
  /** 本场机会是否已兑现（成功接招或留招截断）。 */
  used: boolean
  /** 进入预警时锁定本招应对；落空或结算后清空。 */
  lock: GuardLock | null
  /** 二阶段首个动作是否已起手（用于固定开场）。 */
  phase2Start: boolean
  /** 开扇开场后待检查的下一招：若配置节奏会立刻再接开扇则改为普攻。 */
  phase2Repeat: 'slam' | 'cone' | null
}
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

/** 商店货架上的一件商品：药剂（或替换药剂的幽泉）、强化或词条。 */
export type ShopOffer =
  | { kind: 'heal'; cost: number; sold: boolean; /** 新规则幽泉替换药剂时为 true。 */ spring?: boolean }
  | { kind: 'upgrade' | 'affix'; id: string; cost: number; sold: boolean; /** 第二店按首店价出售的首店预留卡。 */ reserved?: boolean }

/** E15 新无尽的轮末休整：一张待选候选 + 本轮各项服务是否已用。 */
export interface CampState {
  /** 当前首领战后给出的未持有常规强化候选。 */
  candidate: string
  /** 本轮是否已付费换过候选。 */
  rerolled: boolean
  /** 是否已收下候选（未满直接收下，已满则替换一件）。 */
  taken: boolean
  /** 本轮药剂是否已购买。 */
  healed: boolean
  /** 本轮词条是否已更换。 */
  affixSold: boolean
  /** E16 选择的下轮借招；出营后生效，借用期间本轮接招锁定。 */
  borrow: BorrowKind | null
  /** 击败本轮首领时携带的借招，用于休整战报与档案。 */
  clearedBorrow: BorrowKind | null
}

export interface Run {
  version: 1
  /** 规则版本：旧档缺省 1，新局为最新版本 2；未知值拒绝读取。 */
  ruleset: Ruleset
  classId: string
  /** 本局规则 ID，旧档缺省 normal。 */
  rule: RuleId
  /** 是否无尽模式：四房循环且不产生 won，旧档缺省 false。 */
  endless: boolean
  /** 无尽模式已完成的四房轮次数（从 0 开始）；标准模式恒为 0。 */
  cycle: number
  /** E15 新无尽：轮末休整、六件上限、无永久余烬；旧档缺省 false 沿旧无尽规则。 */
  endlessCamp: boolean
  /** E16 当前轮条件；仅 ruleset 4 的新无尽非空。 */
  condition: CycleCondition | null
  /** E16 本轮借用的首领招式；仅 ruleset 4 的新无尽、出营后生效。 */
  borrow: BorrowKind | null
  /** E16 本轮借用是否已在当前房间触发；每房重置一次。 */
  borrowUsed: boolean
  /** E18 第二房执灯者及换牌状态。 */
  lantern: LanternState | null
  /** E15 轮末休整状态；仅新无尽的 camp 阶段非空。 */
  camp: CampState | null
  seed: number
  rng: number
  phase: 'ready' | 'battle' | 'choice' | 'event' | 'shop' | 'camp' | 'won' | 'lost'
  /** 房位索引从 0 开始，当前房间模板见 rooms[run.plan[run.room]] */
  room: number
  /** 本局四个房位各自选用的房间模板下标；旧档缺省为经典顺序。 */
  plan: number[]
  /** 锻王接招状态；旧规则为 null。 */
  guard: GuardState | null
  /** 本场首领战的关键结果或致死来源；旧规则为 null。 */
  keyResult: KeyResult | null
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
  /** 当前待决的泉水事件 ID；非 event 阶段为 null（旧规则事件页使用）。 */
  event: string | null
  /** 新规则：清场直接选卡后是否进店（true=进店，false=选后直接走）；旧规则不使用，缺省 true。 */
  visitShop: boolean
  /** 新规则：本次清场触发幽泉（替换商店药剂，不在单独事件页结算）；进入下一房清空。 */
  spring: boolean
  /** 新规则：首店最左未选卡的免费预留卡，到第二店按首店价出售或补位后到期；旧规则恒 null。 */
  reserve: string | null
  /** 商店阶段的固定货架；其他阶段为 null，旧档缺省 null。 */
  shop: ShopOffer[] | null
  /** 开局外观 ID，对应 content/landscapes.ts 的 outfits；旧档缺省为 default。 */
  outfit: string
  /** 胜利结算是否已计入独立档案，避免重复读取或读档重复发奖。 */
  rewarded: boolean
  choices: string[]
  clearedAt: number | null
}

/** 命中结算结果分类：命中/全盾/落空/致死/被接招截断。 */
export type HitOutcome = 'hit' | 'blocked' | 'miss' | 'lethal' | 'negated'

/** 一次命中结算的只读结果；音画、统计只读此结果，不再从飘字或特效猜测。 */
export interface HitResultEvent {
  type: 'hit-result'
  readonly source: number
  readonly target: number
  /** 招式：basic / slam / cone / 技能 ID / retaliate / counter 等。 */
  readonly move: string
  readonly outcome: HitOutcome
  /** 抵扣护盾前的伤害（已计入防御、暴击与接招修正）。 */
  readonly damage: number
  /** 护盾实际吸收量。 */
  readonly absorbed: number
  /** 目标实际失去的生命。 */
  readonly hpLoss: number
  readonly crit: boolean
  /** 接招策略标记（接首招/留招）。 */
  readonly tactic?: 'parry' | 'reserve'
}

export type GameEvent =
  | { type: 'fx'; fx: FxId; from: Point; to: Point; radius: number; duration: number; arc?: number; tint?: FxId }
  | { type: 'text'; at: Point; actor: number; text: string; kind: 'damage' | 'crit' | 'heal' | 'gold' | 'status' }
  | HitResultEvent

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
  /** 开启接招决斗与第二阶段固定开场招式（仅新规则）。 */
  parry?: { opening: 'slam' | 'cone' }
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
  /** 进化后的非连锁范围伤害目标：'chilled' 表示近身范围与带霜敌人取并集。 */
  targets?: 'chilled'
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
