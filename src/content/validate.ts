import { effects, icons, models, motions } from '../contracts/visual'
import { affixes, boonCaps, boons, classes, events, evolutions, monsters, plans, rewards, rooms, skills, SLOTS } from './dungeon'

const catalog = { classes, monsters, rewards, boons, rooms, skills, affixes, evolutions, events }
const statKeys = ['atk', 'def', 'maxHp', 'crit', 'chain', 'leech', 'retaliate', 'haste', 'freeze', 'execute', 'ward']
const whole = (v: number) => Number.isInteger(v) && v >= 0
const positive = (v: number) => Number.isFinite(v) && v > 0

function check(test: unknown, where: string) {
  if (!test) throw new Error('内容校验失败 · ' + where)
}

const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a

function identities(list: { id: string; name: string }[], kind: string) {
  const seen = new Set<string>()
  check(list.length > 0, '缺少' + kind)
  for (const item of list) {
    check(/^[a-z][a-z0-9_-]*$/.test(item.id) && item.name.trim(), kind + ' ID 或名称 ' + item.id)
    check(!seen.has(item.id), kind + ' ID 重复 ' + item.id)
    seen.add(item.id)
  }
}

/** 替换单个分类可在不修改全局注册表的情况下校验草稿。 */
export function validate(custom: Partial<typeof catalog> = {}) {
  const c = { ...catalog, ...custom }
  const units = [...c.classes, ...c.monsters]
  identities(units, '单位')
  identities(c.skills, '技能')
  identities(c.rewards, '强化')
  identities(c.boons, '余烬增益')
  identities(c.affixes, '词条')
  identities(c.evolutions, '进化')
  identities(c.events, '事件')
  identities(c.rooms, '房间')
  check(c.rooms.every(r => [1, 2, 3, 4].includes(r.tier)) && (c.rooms.length < SLOTS || [1, 2, 3, 4].every(t => c.rooms.some(r => r.tier === t))), '房间房位')
  check(plans.length > 0 && plans.every(p => p.length === SLOTS && p.every((i, slot) => rooms[i]?.tier === slot + 1)), '房间计划')
  check(c.classes.some(u => u.id === 'knight') && c.classes.every(u => u.model === 'hero') &&
    c.monsters.every(u => u.model !== 'hero'), '职业与怪物')
  for (const u of units) {
    check(models.includes(u.model) && effects.includes(u.fx), u.id + ' 模型或特效')
    check(whole(u.hp) && u.hp > 0 && whole(u.atk) && u.atk > 0 && whole(u.def) &&
      [u.reach, u.speed, u.recovery].every(positive) && u.crit >= 0 && u.crit <= 1 &&
      u.swing >= 0.001 && u.swing <= 60, u.id + ' 单位数值')
    const b = u.boss
    if (u.model === 'boss') {
      if (!b) throw new Error('内容校验失败 · ' + u.id + ' 缺少首领配置')
      const pair = (v: [number, number], int = false) => Array.isArray(v) && v.length === 2 &&
        v.every(n => positive(n) && (!int || (whole(n) && n >= 2)))
      check(positive(b.phaseAt) && b.phaseAt < 1, u.id + ' 首领转阶段阈值')
      check(pair(b.slam.every, true) && pair(b.slam.duration) && pair(b.slam.radius) && pair(b.slam.power) &&
        positive(b.slam.recovery), u.id + ' 首领蓄力配置')
      check(b.enrage.label.trim() && effects.includes(b.enrage.fx) &&
        positive(b.enrage.radius) && positive(b.enrage.duration), u.id + ' 首领转阶段演出')
      if (b.cone) {
        const c = b.cone
        check(pair(c.every, true) && pair(c.duration) && pair(c.range) && pair(c.power) &&
          Array.isArray(c.arc) && c.arc.length === 2 && c.arc.every(a => positive(a) && a < Math.PI * 2),
          u.id + ' 首领锥形配置')
        check([0, 1].every(i => gcd(b.slam.every[i], c.every[i]) > 1), u.id + ' 首领招式周期冲突')
      }
      if (b.parry) {
        check(typeof b.parry === 'object' && ['slam', 'cone'].includes(b.parry.opening), u.id + ' 首领接招配置')
        if (b.parry.opening === 'cone') check(!!b.cone, u.id + ' 首领接招开场')
      }
    } else check(!b, u.id + ' 非首领不能携带首领配置')
  }
  for (const s of c.skills) {
    check(!['basic', 'slam', 'cone'].includes(s.id), s.id + ' 保留动作')
    check(icons.includes(s.icon) && effects.includes(s.fx) && motions.includes(s.motion) &&
      ['attack', 'block', 'cast'].includes(s.motion), s.id + ' 图标、特效或动作')
    check(s.description.trim() && positive(s.cooldown) && s.duration >= 0.001 && s.duration <= 60, s.id + ' 冷却或持续时间')
    const e = s.effect
    if (e.type === 'damage') {
      check(positive(s.range) && positive(e.power) && (e.jumps === undefined || whole(e.jumps)), s.id + ' 伤害')
    } else {
      check(['guard', 'heal'].includes(e.type) && s.range === 0 && whole(e.amount) && e.amount > 0, s.id + ' 自身效果')
    }
  }
  const skillIds = new Set(c.skills.map(s => s.id))
  for (const u of c.classes) {
    check(Array.isArray(u.skills) && u.skills.length === 4 && new Set(u.skills).size === 4 &&
      u.skills.every(id => skillIds.has(id)), u.id + ' 职业四槽技能')
  }
  for (const a of c.affixes) {
    check(icons.includes(a.icon) && a.description.trim(), a.id + ' 词条外观')
    const fields = Object.entries(a.mods)
    check(fields.length && fields.every(([key, v]) => statKeys.includes(key) && positive(v) &&
      (!['maxHp', 'def', 'atk', 'chain'].includes(key) || whole(v))), a.id + ' 词条属性')
  }
  for (const ev of c.events) check(ev.description.trim() && whole(ev.cost) && whole(ev.heal) && ev.cost > 0 && ev.heal > 0, ev.id + ' 事件数值')
  // 最后一次三选一时需仍有三个未获得的强化。
  check(c.rewards.length >= Math.min(c.rooms.length, SLOTS), '可选强化不足')
  const checkUpgrade = (r: { id: string; icon: any; description: string; kind: string; mods: Record<string, number> }, label: string) => {
    check(icons.includes(r.icon) && r.description.trim() && ['装备', '遗物', '技艺'].includes(r.kind), r.id + ' ' + label + '外观')
    const fields = Object.entries(r.mods)
    check(fields.length && fields.every(([key, v]) => statKeys.includes(key) && positive(v) &&
      (!['maxHp', 'def', 'atk', 'chain'].includes(key) || whole(v))), r.id + ' ' + label + '属性')
  }
  for (const r of c.rewards) checkUpgrade(r, '强化')
  const rewardIds = new Set(c.rewards.map(r => r.id))
  for (const b of c.boons) {
    checkUpgrade(b, '余烬增益')
    check(!rewardIds.has(b.id) && whole(boonCaps[b.id] ?? -1) && (boonCaps[b.id] ?? 0) >= 1 && (boonCaps[b.id] ?? 0) <= 99, b.id + ' 余烬增益上限')
  }
  check(c.boons.every(b => Object.keys(boonCaps).includes(b.id)), '余烬增益上限表')
  for (const e of c.evolutions) {
    check(c.skills.some(s => s.id === e.skill) && e.requires.length === 2 && e.requires.every(id => c.rewards.some(r => r.id === id)) &&
      e.requires[0] !== e.requires[1] && e.description.trim() && positive(e.power) && e.decay > 0 && e.decay <= 1, e.id + ' 进化条件')
    if (e.targets !== undefined) check(e.targets === 'chilled', e.id + ' 进化目标')
  }
  // 只统计单局最多能同时获得的增益。
  const sum = (stat: 'crit' | 'haste') => c.rewards.map(r => r.mods[stat] ?? 0).sort((a, b) => b - a)
    .slice(0, Math.min(c.rooms.length, SLOTS) * 2).reduce((total, value) => total + value, 0)
  check(sum('haste') < 1 && c.classes.every(u => u.crit + sum('crit') <= 1), '冷却或暴击叠加越界')
  for (const room of c.rooms) {
    check(room.spawns.length > 0, room.id + ' 空房间')
    for (const spawn of room.spawns) {
      check(c.monsters.some(u => u.id === spawn.monster), room.id + ' 怪物 ' + spawn.monster)
      check(Math.abs(spawn.x) <= 3.8 && Math.abs(spawn.z) <= 3.8, room.id + ' 出生点')
    }
  }
}
