import type { Affix, BossConfig, BorrowKind, CycleCondition, EventDef, Evolution, Room, Skill, Unit, Upgrade } from '../game/types'

export const knight: Unit = {
  id: 'knight', model: 'hero', name: '余烬骑士', hp: 131, atk: 14, def: 3, crit: 0.12,
  speed: 2.6, reach: 1.68, recovery: 0.31, swing: 0.63, fx: 'slash',
  skills: ['cleave', 'arc', 'bastion', 'mend'], blurb: '近战全能 · 烬风斩与连环雷'
}

export const priest: Unit = {
  id: 'priest', model: 'hero', name: '星辉祭司', hp: 128, atk: 14, def: 3, crit: 0.1,
  speed: 2.5, reach: 1.62, recovery: 0.32, swing: 0.6, fx: 'shot',
  skills: ['frostburst', 'starlight', 'aegis', 'benediction'], blurb: '星辉法术 · 近身霜爆与祷言'
}

const bones: Unit = {
  id: 'bones', model: 'skeleton', name: '朽骨剑士', hp: 131, atk: 13, def: 1, crit: 0,
  speed: 1.03, reach: 1.6, recovery: 1, swing: 0.87, fx: 'slash'
}

const gel: Unit = {
  id: 'gel', model: 'slime', name: '碧凝胶', hp: 100, atk: 11, def: 0, crit: 0,
  speed: 0.86, reach: 1.45, recovery: 1.45, swing: 0.9, fx: 'shock'
}

/** 棘刺凝胶：复用 gel 数值与 spikes 装束的变种。 */
export const thorn: Unit = { ...gel, id: 'thorn', name: '棘刺凝胶', hp: 108, atk: 12, speed: 0.94 }

/** 熔火锻王：阶段 I 每 3 次出手蓄力，生命降至一半进入阶段 II，蓄力更快更广。 */
export const forgeBoss: BossConfig = {
  phaseAt: 0.5,
  parry: { opening: 'slam' },
  slam: { every: [3, 2], duration: [2.32, 1.82], radius: [1.65, 2.18], power: [1.65, 1.95], recovery: 0.62 },
  enrage: { label: '熔心暴怒', fx: 'fire', radius: 2.65, duration: 0.72 }
}

/** 冰晶守卫：在锻王蓄力之外新增一招寒霜锥形吐息，阶段 I 每 6 次、阶段 II 每 4 次出手触发。 */
export const frostguardBoss: BossConfig = {
  phaseAt: 0.5,
  parry: { opening: 'cone' },
  slam: { every: [3, 2], duration: [2.2, 1.72], radius: [1.55, 2.05], power: [1.55, 1.85], recovery: 0.68 },
  cone: { every: [6, 4], duration: [1.58, 1.28], range: [3.15, 3.75], arc: [Math.PI * 0.52, Math.PI * 0.66], power: [1.45, 1.7] },
  enrage: { label: '寒核觉醒', fx: 'frost', radius: 2.45, duration: 0.7 }
}

export const classes: Unit[] = [knight, priest]

/** E16 轮换条件：按轮次交替，与首领和计划无关。 */
export const cycleConditions: { id: CycleCondition; name: string; description: string }[] = [
  { id: 'drought', name: '枯泉', description: '换房恢复减半：标准 15 / 困难 12。' },
  { id: 'escort', name: '护送', description: '每间普通房最远敌人入场自带 24 护盾（平距取小 ID）。' },
]
export const ESCORT_SHIELD = 24

/** E16 借用招式：借用当轮放弃接招，换来每房首次有效普攻后的追加群攻或控场。 */
export interface BorrowMove {
  id: BorrowKind
  name: string
  source: 'forge' | 'frostguard'
  sourceName: string
  icon: 'flame' | 'frost'
  fx: 'fire' | 'frost'
  description: string
  power: number
  radius?: number
  range?: number
  arc?: number
  chill?: number
}
export const borrowMoves: Record<BorrowKind, BorrowMove> = {
  hammer: {
    id: 'hammer', name: '熔火余震', source: 'forge', sourceName: '熔火锻王', icon: 'flame', fx: 'fire',
    description: '首次有效普攻命中后，在目标落点追加 80% 攻击的范围伤害（半径 1.45）。', power: 0.8, radius: 1.45,
  },
  frost: {
    id: 'frost', name: '寒霜回响', source: 'frostguard', sourceName: '冰晶守卫', icon: 'frost', fx: 'frost',
    description: '首次有效普攻命中后，沿锁定方向喷出 70% 攻击的寒扇（长度 3.2、张角 108°），并施加 3 秒迟缓。',
    power: 0.7, range: 3.2, arc: Math.PI * 0.6, chill: 3,
  },
}
export const borrowKinds = Object.keys(borrowMoves) as BorrowKind[]

export const monsters: Unit[] = [
  bones,
  { ...bones, id: 'veteran', name: '守誓剑士', hp: 190, atk: 16, def: 2 },
  gel,
  thorn,
  {
    id: 'forge', model: 'boss', name: '熔火锻王', hp: 681, atk: 33, def: 2, crit: 0,
    speed: 1.6, reach: 2.7, recovery: 1.0, swing: 1.08, fx: 'fire', boss: forgeBoss
  },
  {
    id: 'frostguard', model: 'boss', name: '冰晶守卫', hp: 685, atk: 31, def: 2, crit: 0,
    speed: 1.48, reach: 2.6, recovery: 1.02, swing: 1.04, fx: 'frost', boss: frostguardBoss
  }
]

/** 近身冰爆模板：复用 cleave 的范围伤害结算与 frost 特效。独立导出，不强制占 HUD 槽位。 */
export const frostburst: Skill = {
  id: 'frostburst', name: '霜爆', icon: 'frost', description: '冰霜在近身炸裂，范围内敌人受到 150% 攻击伤害。',
  cooldown: 3.8, motion: 'cast', duration: 0.62, range: 2.06, fx: 'frost',
  effect: { type: 'damage', power: 1.5 }
}

export const skills: Skill[] = [
  {
    id: 'cleave', name: '烬风斩', icon: 'slash', description: '挥剑横扫，近身群敌受到 165% 攻击伤害。',
    cooldown: 3.4, motion: 'attack', duration: 0.68, range: 2.06, fx: 'slash',
    effect: { type: 'damage', power: 1.65 }
  },
  {
    id: 'arc', name: '连环雷', icon: 'bolt', description: '雷击造成 140% 攻击伤害，弹射 2 次，每跳衰减 20%。',
    cooldown: 5.6, motion: 'cast', duration: 0.61, range: 6.4, fx: 'bolt',
    effect: { type: 'damage', power: 1.4, jumps: 2 }
  },
  {
    id: 'bastion', name: '钢铁壁垒', icon: 'guard', description: '获得 34 点护盾，最多累积 68 点，换房消散。',
    cooldown: 6.3, motion: 'block', duration: 0.52, range: 0, fx: 'guard',
    effect: { type: 'guard', amount: 34 }
  },
  {
    id: 'mend', name: '治愈术', icon: 'heal', description: '回复 37 点生命。自动模式下损失足够生命时施放。',
    cooldown: 8, motion: 'cast', duration: 0.58, range: 0, fx: 'heal',
    effect: { type: 'heal', amount: 37 }
  },
  frostburst,
  {
    id: 'starlight', name: '星辉迸射', icon: 'bolt', description: '星辉弹射 2 次，每次造成 130% 攻击伤害并衰减 20%。',
    cooldown: 4.8, motion: 'cast', duration: 0.6, range: 6.4, fx: 'bolt',
    effect: { type: 'damage', power: 1.3, jumps: 2 }
  },
  {
    id: 'aegis', name: '星幕', icon: 'guard', description: '获得 32 点星辉护盾，最多累积 64 点，换房消散。',
    cooldown: 6.4, motion: 'block', duration: 0.5, range: 0, fx: 'guard',
    effect: { type: 'guard', amount: 32 }
  },
  {
    id: 'benediction', name: '祈愿', icon: 'heal', description: '回复 40 点生命。自动模式下损失足够生命时施放。',
    cooldown: 7.4, motion: 'cast', duration: 0.58, range: 0, fx: 'heal',
    effect: { type: 'heal', amount: 40 }
  }
]

/**
 * E14 调平前的技能数值：只服务于 ruleset 1–2 的旧存档续战与旧规则对照。
 * 新局使用上面的 skills；改平衡时不得再改这里，否则旧存档校验会失败。
 */
export const legacySkills: Skill[] = [
  {
    id: 'bastion', name: '钢铁壁垒', icon: 'guard', description: '获得 24 点护盾，最多累积 48 点，换房消散。',
    cooldown: 8, motion: 'block', duration: 0.52, range: 0, fx: 'guard',
    effect: { type: 'guard', amount: 24 }
  },
  {
    id: 'mend', name: '治愈术', icon: 'heal', description: '回复 28 点生命。自动模式下损失足够生命时施放。',
    cooldown: 9.5, motion: 'cast', duration: 0.58, range: 0, fx: 'heal',
    effect: { type: 'heal', amount: 28 }
  },
  {
    id: 'aegis', name: '星幕', icon: 'guard', description: '获得 24 点星辉护盾，最多累积 48 点，换房消散。',
    cooldown: 7.6, motion: 'block', duration: 0.5, range: 0, fx: 'guard',
    effect: { type: 'guard', amount: 24 }
  },
  {
    id: 'benediction', name: '祈愿', icon: 'heal', description: '回复 30 点生命。自动模式下损失足够生命时施放。',
    cooldown: 8.5, motion: 'cast', duration: 0.58, range: 0, fx: 'heal',
    effect: { type: 'heal', amount: 30 }
  }
]

export const rewards: Upgrade[] = [
  { id: 'blade', name: '烬铁长剑', kind: '装备', icon: 'sword', description: '攻击 +4，斩击和雷电同步提升。', mods: { atk: 4 } },
  { id: 'plate', name: '磐石重盾', kind: '装备', icon: 'shield', description: '防御 +2，生命上限与当前生命 +20。', mods: { def: 2, maxHp: 20 } },
  { id: 'ruby', name: '焚心戒', kind: '遗物', icon: 'ring', description: '敌人生命低于一半时，伤害翻倍。', mods: { execute: 1 } },
  { id: 'amber', name: '琥珀吊坠', kind: '遗物', icon: 'amulet', description: '护盾获取量 +50%。护盾吸收伤害时，向攻击者反弹 1.5 倍伤害。', mods: { retaliate: 1.5, ward: 0.5 } },
  { id: 'bloodedge', name: '啜血长刃', kind: '装备', icon: 'sword', description: '攻击 +3，造成的伤害 4% 转化为生命。', mods: { atk: 3, leech: 0.04 } },
  { id: 'echo', name: '雷鸣回响', kind: '技艺', icon: 'bolt', description: '雷电额外弹射 2 次。没有新目标时，追加两次等伤雷击。', mods: { chain: 2 } },
  { id: 'ice', name: '寒霜刻印', kind: '技艺', icon: 'frost', description: '雷电使行动减缓 25%，持续 4 秒。对寒霜目标的剑伤 +30%。', mods: { freeze: 4 } },
  { id: 'hourglass', name: '刹那沙漏', kind: '遗物', icon: 'gem', description: '攻击类技能冷却时间缩短 20%（霜爆、斩击、雷电等）。', mods: { haste: 0.2 } },
  { id: 'blood', name: '汲血石', kind: '遗物', icon: 'heart', description: '剑击和雷电伤害的 7% 转化为生命。', mods: { leech: 0.07 } },
  { id: 'spark', name: '赤焰之心', kind: '技艺', icon: 'flame', description: '暴击率 +28 个百分点，暴击造成双倍伤害。', mods: { crit: 0.28 } },
  { id: 'prism', name: '回流晶石', kind: '遗物', icon: 'gem', description: '防护与治疗技能冷却时间缩短 28%（护盾与回复技能）。', mods: { haste: 0.28 } }
]

/** 单个随机泉水事件：花金币回血，用于关间持久事件阶段。 */
export const events: EventDef[] = [
  { id: 'spring', name: '幽泉', description: '岩缝间涌出一汪温热的泉水。花费 15 金币，回复 40 点生命。', cost: 15, heal: 40 }
]

/** 无尽模式强化池耗尽后的可重复余烬增益，不进入标准关间奖励池。 */
export const boons: Upgrade[] = [
  { id: 'ember-edge', name: '余烬锋芒', kind: '技艺', icon: 'sword', description: '攻击 +2，可重复叠加（最多 4 层）。', mods: { atk: 2 } },
  { id: 'ember-ward', name: '余烬壁垒', kind: '技艺', icon: 'shield', description: '防御 +1，可重复叠加（最多 4 层）。', mods: { def: 1 } },
  { id: 'ember-vital', name: '余烬心火', kind: '遗物', icon: 'heart', description: '生命上限 +12，可重复叠加（最多 4 层）。', mods: { maxHp: 12 } },
  { id: 'ember-siphon', name: '余烬汲能', kind: '遗物', icon: 'amulet', description: '吸血 +3%，可重复叠加（最多 3 层）。', mods: { leech: 0.03 } }
]
export const boonCaps: Record<string, number> = { 'ember-edge': 4, 'ember-ward': 4, 'ember-vital': 4, 'ember-siphon': 3 }

/** 单一武器槽可选词条。同一时间只装一条；换词条是替换，不叠加。 */
export const affixes: Affix[] = [
  { id: 'edge', name: '锋刃铭文', description: '武器攻击 +2。', icon: 'sword', mods: { atk: 2 } },
  { id: 'keen', name: '锐眼铭文', description: '暴击率 +8 个百分点。', icon: 'ring', mods: { crit: 0.08 } },
  { id: 'ward', name: '守御铭文', description: '防御 +1，生命上限 +10。', icon: 'shield', mods: { def: 1, maxHp: 10 } },
  { id: 'siphon', name: '汲能铭文', description: '造成的伤害 4% 转化为生命。', icon: 'heart', mods: { leech: 0.04 } },
  { id: 'tempo', name: '疾驰铭文', description: '所有技能冷却时间缩短 10%。', icon: 'gem', mods: { haste: 0.1 } }
]

/** 两次指定强化的技能进化：取得顺序无关，按集合判定。 */
export const evolutions: Evolution[] = [
  { id: 'judgment', name: '天罚雷暴', skill: 'arc', requires: ['echo', 'ice'],
    description: '连环雷进化为天罚：伤害 170%，每次弹射不再衰减。', power: 1.7, decay: 1 },
  { id: 'frostnova', name: '霜华新星', skill: 'frostburst', requires: ['echo', 'ice'],
    description: '霜爆进化为霜华新星，造成 170% 攻击伤害。同时击中近身敌人与所有带霜敌人，每个敌人只结算一次。', power: 1.7, decay: 1, targets: 'chilled' }
]

function at(monster: string, x: number, z: number) { return { monster, x, z } }

/** 一局的房位数：前三间普通房加一间首领房。rooms 是模板目录，plan 决定本局各房位用哪个模板。 */
export const SLOTS = 4
export const LANTERN = { room: 't2-vault', actor: 2, deadline: 6, shield: 10 } as const

/** 非默认进度表的试装房间：供工坊/测试验收废弃庭院主题与出生点。 */
export const trialRooms: Room[] = [
  { id: 'courtyard', name: '废弃庭院', tier: 1, spawns: [at('thorn', 1.8, 1.4), at('veteran', -1.45, -2.3), at('gel', 2.8, -0.9)] }
]

export const rooms: Room[] = [
  { id: 'crypt', name: '幽烬地牢', tier: 1, spawns: [
    at('bones', 1.78, 2.05), at('gel', -2.95, 0.18), at('bones', -0.94, -2.65), at('gel', 2.18, -1.48)
  ] },
  { id: 'bell', name: '沉钟回廊', tier: 2, spawns: [
    at('veteran', 1.6, 1.6), at('gel', 2.75, -1.2), at('bones', -1.36, -2.9), at('bones', -3, 0.2)
  ] },
  { id: 'oath', name: '守誓者厅', tier: 3, spawns: [
    at('veteran', 2.2, 1.92), at('gel', -2.98, 0.77), at('veteran', -1.55, -2.56),
    at('bones', 0.85, -2.86), at('gel', 3.26, -0.68)
  ] },
  { id: 'forge', name: '熔火王座', tier: 4, spawns: [at('forge', 0.91, -1.55)] },
  { id: 't1-garden', name: '苔痕庭院', tier: 1, spawns: [
    at('bones', 1.78, 2.05), at('thorn', -2.95, 0.18), at('bones', -0.94, -2.65), at('gel', 2.18, -1.48)
  ] },
  { id: 't1-vault', name: '紫晶前厅', tier: 1, spawns: [
    at('bones', 1.78, 2.05), at('gel', -2.95, 0.18), at('thorn', -0.94, -2.65), at('bones', 2.18, -1.48)
  ] },
  { id: 't2-garden', name: '荆棘庭院', tier: 2, spawns: [
    at('veteran', 1.6, 1.6), at('thorn', 2.75, -1.2), at('bones', -1.36, -2.9), at('bones', -3, 0.2)
  ] },
  { id: 't2-vault', name: '紫晶回廊', tier: 2, spawns: [
    at('veteran', 1.6, 1.6), at('bones', 2.75, -1.2), at('thorn', -1.36, -2.9), at('bones', -3, 0.2)
  ] },
  { id: 't3-crypt', name: '誓约回廊', tier: 3, spawns: [
    at('veteran', 2.2, 1.92), at('thorn', -2.98, 0.77), at('veteran', -1.55, -2.56),
    at('bones', 0.85, -2.86), at('gel', 3.26, -0.68)
  ] },
  { id: 't3-garden', name: '荆棘圣所', tier: 3, spawns: [
    at('veteran', 2.2, 1.92), at('gel', -2.98, 0.77), at('veteran', -1.55, -2.56),
    at('bones', 0.85, -2.86), at('thorn', 3.26, -0.68)
  ] },
  { id: 'frost', name: '冰晶王座', tier: 4, spawns: [at('frostguard', 0.91, -1.55)] }
]

/** 可用的房间计划：前三房的主题互不重复，首领在熔火锻王与冰晶守卫之间。 */
export const plans: number[][] = []
const byTheme = [[0, 5, 4], [1, 7, 6], [8, 2, 9]]
for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
  for (const boss of [3, 10]) plans.push([byTheme[0][order[0]], byTheme[1][order[1]], byTheme[2][order[2]], boss])
}
