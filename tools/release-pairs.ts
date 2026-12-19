import assert from 'node:assert/strict'
import { choose, createRun, DT, monsters, roomOf, rules, setGuardPlan, shopBuy, shopLeave, skillsFor, start, step, type Run } from '../src/game'

// 不改战斗、不补资源。验证扰动只影响首领后，从相同的前三房结算复制两条后续路线。
const scale = rules.hard.enemyAtk
assert.equal(scale,rules.normal.enemyAtk)
const levels = [-2, 0, .5, .6, 1, 2]
const attack = (base:number, pct:number) => Math.round(base * scale * (1 + pct / 100))
for (const enemy of monsters) {
  const values = levels.map(p=>attack(enemy.atk,p))
  console.log(enemy.id, '敌攻扰动 -2/0/+0.5/+0.6/+1/+2%', values.join('/'))
  if (!enemy.boss) assert.equal(new Set(values).size,1)
}

function entry(seed:number, id:string, rule:'normal'|'hard') {
  const r = createRun(seed,id,'default',rule)
  start(r)
  while (r.room < 3 && r.phase !== 'lost') {
    if (r.phase === 'battle' && r.time < 180) step(r)
    else if (r.phase === 'choice') assert.ok(choose(r,0))
    else if (r.phase === 'shop') {
      const find = (kind:string)=>r.shop!.findIndex(o=>o.kind===kind)
      shopBuy(r,find('upgrade'))
      if (r.actors[0].hp <= r.actors[0].maxHp*.6) shopBuy(r,find('heal'))
      if (!r.affix) shopBuy(r,find('affix'))
      assert.ok(shopLeave(r))
    } else throw Error('前三房未能结束 ' + seed)
  }
  return r
}
function duel(initial:Run, reserve:boolean, pct:number) {
  const r = structuredClone(initial)
  if (reserve) assert.ok(setGuardPlan(r,'second'))
  const [hero,boss] = r.actors, spec = monsters.find(m=>m.id===roomOf(r).spawns[0].monster)!
  assert.equal(boss.atk,attack(spec.atk,0))
  boss.atk = attack(spec.atk,pct)
  const bar = skillsFor(r.classId,r.ruleset)
  const wait = (type:string)=>Math.ceil(r.cooldowns[bar.findIndex(s=>s.effect.type===type)]/DT-1e-9)
  let incoming=0, hits=0, absorbed=0
  while (hero.hp && boss.hp && r.time<180) {
    for (const e of step(r)) if (e.type==='hit-result' && e.target===0 && (e.hpLoss||e.absorbed)) {
      hits++
      incoming+=e.damage
      absorbed+=e.absorbed
    }
  }
  assert.ok(!boss.hp || !hero.hp)
  return { win:hero.hp>0, hp:hero.hp, boss:spec.id, heal:wait('heal'), guard:wait('guard'), hits, incoming, absorbed }
}
for (const rule of ['normal','hard'] as const) for (const begin of [1,301]) for (const id of ['knight','priest']) {
  const pairs=[]
  for (let seed=begin;seed<begin+300;seed++){
    const initial = entry(seed,id,rule)
    if (initial.phase==='lost') continue
    const base = duel(initial,false,0), plus = duel(initial,false,2)
    const reserve = duel(initial,true,0), reservePlus = duel(initial,true,2)
    // 版本 5 与 6 的普通房、数值、开局和随机流完全相同，仅留招兑现规则不同。
    const legacy = duel({...initial,ruleset:5},true,0)
    pairs.push({seed,base,plus,reserve,reservePlus,legacy})
  }
  const flips = pairs.filter(p=>p.base.win&&!p.plus.win)
  const median = (v:number[]) => v.sort((a,b)=>a-b)[Math.floor(v.length/2)]
  console.log(rule,'v5 留招胜数 / 接招独胜 / 留招独胜',pairs.filter(p=>p.legacy.win).length,pairs.filter(p=>p.base.win&&!p.legacy.win).length,pairs.filter(p=>!p.base.win&&p.legacy.win).length)
  console.log(begin+'–'+(begin+299),id,'入首领',pairs.length,'接首招胜数 / +2%',pairs.filter(p=>p.base.win).length,pairs.filter(p=>p.plus.win).length,
    '留招胜数 / +2%',pairs.filter(p=>p.reserve.win).length,pairs.filter(p=>p.reservePlus.win).length)
  console.log('接招独胜 / 留招独胜',pairs.filter(p=>p.base.win&&!p.reserve.win).length,pairs.filter(p=>!p.base.win&&p.reserve.win).length,
    '加攻胜转败 / 败转胜',flips.length,pairs.filter(p=>!p.base.win&&p.plus.win).length)
  console.log('胜转败中锻王 / 冰卫',flips.filter(p=>p.base.boss==='forge').length,flips.filter(p=>p.base.boss==='frostguard').length,
    'v6 改留招可救',flips.filter(p=>p.reservePlus.win).length,'致死步盾/疗冷却≤30帧',flips.filter(p=>p.plus.guard<=30).length,flips.filter(p=>p.plus.heal<=30).length)
  console.log('胜转败中基准剩血中位(上中位)',median(flips.map(p=>p.base.hp)),
    '相同受击次数',flips.filter(p=>p.plus.hits===p.base.hits).length,
    '样本',JSON.stringify(flips[0]))
}
