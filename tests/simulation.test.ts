import assert from 'node:assert/strict'
import test from 'node:test'
import { IMPACT } from '../src/contracts/visual'
import { classes, rewards } from '../src/content/dungeon'
import {
  canUse, createRun, choose, cooldown, DT, restore, rooms, save, skills, skillsFor, start, step, useSkill, validate,
  type GameEvent, type Run
} from '../src/game/index'

function play(seed: number, pick = 0) {
  const r = createRun(seed)
  const offers: string[][] = []
  const events: GameEvent[] = []
  start(r)
  while (r.phase === 'battle' && r.time < 120) {
    events.push(...step(r))
    if (r.choices.length) {
      assert.deepEqual(restore(save(r)), r)
      assert.equal(new Set(r.choices).size, 3)
      assert.ok(r.choices.every(id => !r.upgrades.includes(id)))
      offers.push(r.choices)
      assert.equal(choose(r, -1), false)
      assert.equal(choose(r, pick), true)
    }
  }
  assert.ok(r.time < 120, '战斗未能结束')
  assert.deepEqual(restore(save(r)), r)
  return { run: r, events, offers }
}

test('相同种子及输入重现所有结算与特效，改变种子改变奖励', () => {
  const a = play(1)
  assert.deepEqual(play(1), a)
  assert.notDeepEqual(play(2).offers, a.offers)
  assert.notDeepEqual(play(1, 1).run.upgrades, a.run.upgrades)
})

test('通关、转阶段、击杀奖励与战败结算', () => {
  const { run, events, offers } = play(2)
  assert.equal(run.phase, 'won')
  assert.equal(offers.length, rooms.length - 1)
  assert.equal(run.kills, rooms.reduce((n, room) => n + room.spawns.length, 0))
  assert.ok(run.gold > 0)
  assert.equal(run.bossPhase, 2)
  assert.ok(events.some(e => e.type === 'fx' && e.fx === 'warning'))
  assert.ok(events.some(e => e.type === 'text' && e.text === '熔心暴怒'))
  assert.equal(play(6).run.phase, 'lost')
  assert.deepEqual(step(run), [])
})

test('手动技能有前摇、命中点、连锁与冷却，保存恢复不丢失或重复伤害', () => {
  const r = createRun(2)
  r.auto = false
  assert.deepEqual(restore(save(r)), r)
  assert.equal(useSkill(r, 1), false)
  start(r)
  assert.equal(useSkill(r, 3), false) // 满血不浪费治疗
  assert.equal(useSkill(r, 1), true)
  step(r)
  assert.equal(r.cooldowns[1], cooldown(r, 1))
  assert.equal(useSkill(r, 1), false)
  while (r.actors[0].progress + DT / skills[1].duration < IMPACT) step(r)
  assert.ok(r.actors.every(a => a.hp === a.maxHp))
  const loaded = restore(save(r))
  const events = step(r)
  assert.deepEqual(step(loaded), events)
  assert.equal(events.filter(e => e.type === 'fx' && e.fx === 'bolt').length, 3)
  assert.equal(r.actors.filter(a => a.hp < a.maxHp).length, 3)
  const after = restore(save(r))
  for (let i = 0; i < 180; i++) assert.deepEqual(step(after), step(r))
  assert.deepEqual(after, r)
})

test('寒霜刻印由强化选择触发，已获强化不重复出现', () => {
  const result = play(1)
  assert.ok(result.run.upgrades.includes('ice'))
  assert.ok(result.events.some(e => e.type === 'fx' && e.fx === 'frost'))
})

test('导入拒绝损坏、非法属性、跨阵营动作和伪造强化', () => {
  const original = createRun(12)
  start(original)
  for (const edit of [
    (r: Run) => { r.actors[0].hp = -1 },
    (r: Run) => { r.actors[1].action = 'arc' },
    (r: Run) => { r.actors[0].name = '<script>' },
    (r: Run) => { r.room = 1; r.upgrades = ['__proto__'] },
    (r: Run) => { r.cooldowns = [] },
    (r: Run) => { r.phase = 'won' }
  ]) {
    const r = structuredClone(original)
    edit(r)
    assert.throws(() => restore(save(r)), /无效存档/)
  }
  assert.throws(() => restore('{'))
})

test('注册表拒绝 ID 冲突、无效引用、数值越界和空奖励池', () => {
  validate()
  assert.throws(() => validate({ skills: [...skills, skills[0]] }), /重复/)
  assert.throws(() => validate({ skills: [{ ...skills[0], cooldown: 0 }] }), /冷却/)
  assert.throws(() => validate({ skills: [{ ...skills[0], icon: 'missing' as never }] }), /图标/)
  assert.throws(() => validate({ rewards: rewards.slice(0, 2) }), /不足/)
  assert.throws(() => validate({ rooms: [{ ...rooms[0], spawns: [{ x: 0, z: 1, monster: 'missing' }] }] }), /怪物/)
})


test('职业技能栏按职业切换：默认骑士四槽不变，祭司四槽可切换，旧档恢复正确并拒绝坏栏位', () => {
  assert.deepEqual(skillsFor('knight').map(s => s.id), ['cleave', 'arc', 'bastion', 'mend'])
  assert.deepEqual(skillsFor('priest').map(s => s.id), ['frostburst', 'starlight', 'aegis', 'benediction'])
  const p = createRun(2, 'priest')
  assert.equal(p.classId, 'priest')
  assert.equal(p.cooldowns.length, 4)
  start(p)
  for (let i = 0; i < 30; i++) step(p)
  assert.deepEqual(restore(save(p)), p)
  assert.equal(restore(save(p)).classId, 'priest')
  assert.equal(cooldown(p, 0), skillsFor('priest')[0].cooldown)

  const badClass = JSON.parse(save(p)); badClass.classId = 'nobody'
  assert.throws(() => restore(JSON.stringify(badClass)), /无效存档/)
  const badCd = JSON.parse(save(p)); badCd.cooldowns = [0, 0, 0]
  assert.throws(() => restore(JSON.stringify(badCd)), /无效存档/)
  assert.throws(() => validate({ classes: [{ ...classes[0], skills: ['cleave', 'arc', 'bastion', 'cleave'] }] }), /四槽技能/)
  assert.throws(() => validate({ classes: [{ ...classes[0], skills: ['cleave', 'arc', 'bastion', 'nope'] }] }), /四槽技能/)
  assert.throws(() => validate({ classes: [{ ...classes[0], skills: ['cleave', 'arc', 'bastion'] }] }), /四槽技能/)
})

test('星辉祭司自动与手动都能跑完一轮，职业装束与栏位一致', () => {
  const auto = createRun(2, 'priest')
  start(auto)
  while (auto.phase === 'battle' && auto.time < 180) {
    step(auto)
    if (auto.choices.length) choose(auto, 0)
  }
  assert.equal(auto.phase, 'won')

  const manual = createRun(2, 'priest')
  manual.auto = false
  start(manual)
  let guard = 0
  while (manual.phase === 'battle' && manual.time < 300 && guard++ < 200000) {
    for (let i = 0; i < 4; i++) if (canUse(manual, i)) useSkill(manual, i)
    step(manual)
    if (manual.choices.length) choose(manual, 0)
  }
  assert.equal(manual.phase, 'won')
})
