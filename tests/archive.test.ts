import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ARCHIVE_KEY, ACHIEVEMENTS, FIRST_WIN, FIRST_WIN_OUTFIT, emptyArchive, loadArchive, saveArchive, parseArchive,
  defeatedMonsters, recordKills, settleEndless, settleRun, emptyArchiveDelta, hasArchiveDelta, loadSession, persist, type Store
} from '../src/session'
import { outfits } from '../src/content/landscapes'
import { screen } from '../src/ui/screens'
import { CLASSIC_PLAN, createRun, start, step, choose, eventSkip, restore, save, shopBuy, shopLeave, type Run } from '../src/game'

function memoryStore(initial: Record<string,string> = {}) {
  const map = new Map(Object.entries(initial))
  const store: Store = { getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value) } }
  return { map, store }
}

test('META-01 独立图鉴档案：独立版本键、首次击杀、合并写入与未知版本拒绝', () => {
  const { map, store } = memoryStore()
  assert.deepEqual(loadArchive(store), emptyArchive())

  // 种子 2 清空首房：复用既有击杀状态得到怪物 ID，按首次出现去重入库。
  const run = createRun(2, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(run)
  let guard = 0
  while (run.room === 0 && (run.phase === 'battle' || run.phase === 'event') && guard++ < 50000) {
    step(run)
    if (run.phase === 'event') eventSkip(run)
  }
  assert.equal(run.phase, 'choice')
  const first = defeatedMonsters(run)
  assert.ok(first.includes('bones') && first.includes('gel'))
  const archive = emptyArchive()
  assert.equal(recordKills(archive, first), true)
  assert.equal(recordKills(archive, first), false)
  assert.deepEqual(archive.kills, ['bones', 'gel'])
  assert.equal(saveArchive(archive, store), true)
  assert.equal(map.has('tiny-abyss.v1'), false, '档案写入独立键，不触碰本局存档键')
  assert.deepEqual(JSON.parse(map.get(ARCHIVE_KEY)!), { ...emptyArchive(), kills: ['bones', 'gel'] })

  // 另一窗口以较旧档案写入：合并并集，不丢已记录首次击杀。
  const other = { ...emptyArchive(), kills: ['veteran'] }
  assert.equal(saveArchive(other, store), true)
  assert.deepEqual(other.kills, ['bones', 'gel', 'veteran'])
  assert.deepEqual(loadArchive(store).kills, ['bones', 'gel', 'veteran'])

  // 最远轮次：旧档案缺省为 0，非法值被拒绝，合并取较大值。
  assert.equal(parseArchive(JSON.stringify({ version: 1, kills: [], wins: 0, outfits: [], achievements: [] }))!.best, 0)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), best: -1 })), null)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), best: 1.5 })), null)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), best: 'x' })), null)
  assert.equal(saveArchive({ ...emptyArchive(), best: 12 }, store), true)
  assert.equal(saveArchive({ ...emptyArchive(), best: 3 }, store), true)
  assert.equal(loadArchive(store).best, 12)

  // 通关时能够记录全部房间的怪物（含首领）。E10 随机流变更后经典路线改用种子 3。
  const full = createRun(3, 'knight', 'default', 'normal', false, CLASSIC_PLAN); start(full)
  guard = 0
  while (full.phase !== 'won' && full.phase !== 'lost' && full.time < 180 && guard++ < 200000) {
    step(full)
    if (full.phase === 'event') eventSkip(full)
    if (full.phase === 'shop' && full.shop) {
      shopBuy(full, full.shop.findIndex(o => o.kind === 'upgrade'))
      if (full.actors[0].hp <= full.actors[0].maxHp * 0.6) shopBuy(full, full.shop.findIndex(o => o.kind === 'heal'))
      shopLeave(full)
    }
    if (full.choices.length) choose(full, 0)
  }
  assert.equal(full.phase, 'won')
  const all = defeatedMonsters(full)
  assert.deepEqual([...new Set(all)], ['bones', 'gel', 'veteran', 'forge'])
  assert.equal(recordKills(archive, all), true)
  assert.deepEqual(archive.kills, ['bones', 'gel', 'veteran', 'forge'])

  // 损坏/未知版本：解析拒绝，读取回退为空档案，保存不覆盖原存储。
  assert.equal(parseArchive('not json'), null)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), version: 2 })), null)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), kills: ['nope'] })), null)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), kills: ['bones', 'bones'] })), null)
  const future = JSON.stringify({ version: 2, kills: ['bones'], wins: 9, outfits: [], achievements: [] })
  const guarded = memoryStore({ [ARCHIVE_KEY]: future })
  assert.deepEqual(loadArchive(guarded.store), emptyArchive())
  assert.equal(saveArchive(emptyArchive(), guarded.store), false)
  assert.equal(guarded.map.get(ARCHIVE_KEY), future)

  // 存储不可用时不抛异常。
  const broken: Store = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.deepEqual(loadArchive(broken), emptyArchive())
  assert.equal(saveArchive(emptyArchive(), broken), false)
  assert.deepEqual(loadArchive(null), emptyArchive())
  assert.equal(saveArchive(emptyArchive(), null), false)
})

test('META-02 首胜成就与外观解锁：同局只发一次，读档/重复渲染不重复发奖，开局可装备新配色', () => {
  assert.ok(outfits.default && outfits[FIRST_WIN_OUTFIT])
  assert.ok(outfits[FIRST_WIN_OUTFIT].colors && outfits[FIRST_WIN_OUTFIT].name !== outfits.default.name)

  // 旧 v1 胜利存档缺省 rewarded=false：首次结算发放首胜成就与外观解锁。
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8')) as { samples: { name: string; run: Run }[] }
  const won = restore(JSON.stringify(fixture.samples.find(s => s.name === 'won')!.run))
  assert.equal(won.rewarded, false); assert.equal(won.outfit, 'default')
  const archive = emptyArchive()
  const resultDelta = settleRun(archive, won)
  assert.deepEqual(resultDelta, {...emptyArchiveDelta(), wins: 1, winsByClass: {knight:1}, achievements: [FIRST_WIN], outfits: [FIRST_WIN_OUTFIT], emblems: ['win-knight']})
  assert.equal(won.rewarded, true); assert.equal(archive.wins, 1)
  assert.deepEqual(archive.achievements, [FIRST_WIN])
  assert.deepEqual(archive.outfits, [FIRST_WIN_OUTFIT])

  // 重复读取胜利界面/存档不重复发奖。
  const session = { run: won, paused: true, low: false, speed: 1 as const, panel: null, storage: 'local' as const, revision: 0, conflict: false, archive, imported: false, sound: false }
  const html = screen({...session, resultDelta})
  assert.ok(html.includes('首胜成就已达成') && html.includes(outfits[FIRST_WIN_OUTFIT].name))
  assert.ok(!screen(session).includes('首胜成就已达成'))
  assert.equal(archive.wins, 1); assert.deepEqual(archive.outfits, [FIRST_WIN_OUTFIT]); assert.deepEqual(archive.achievements, [FIRST_WIN])
  const again = restore(save(won))
  assert.equal(again.rewarded, true)
  assert.deepEqual(settleRun(archive, again), emptyArchiveDelta()); assert.equal(archive.wins, 1)
  const codex = screen({ ...session, panel: 'codex' })
  assert.ok(codex.includes('首胜') && codex.includes(outfits[FIRST_WIN_OUTFIT].name) && codex.includes('已解锁'))

  // 第二次通关：次数累加，成就与外观仍只记一次。
  const second = createRun(3, 'priest'); second.phase = 'won'
  assert.deepEqual(settleRun(archive, second), {...emptyArchiveDelta(), wins:1, winsByClass:{priest:1}, emblems:['win-priest']})
  assert.equal(archive.wins, 2)
  assert.deepEqual(archive.outfits, [FIRST_WIN_OUTFIT]); assert.deepEqual(archive.achievements, [FIRST_WIN])

  // 开局装备外观：存取一致；非法外观/非法结算标记被拒绝。
  const owned = createRun(5, 'knight', FIRST_WIN_OUTFIT); start(owned)
  const loaded = restore(save(owned))
  assert.equal(loaded.outfit, FIRST_WIN_OUTFIT); assert.equal(loaded.rewarded, false)
  assert.throws(() => createRun(5, 'knight', 'nope'), /外观不存在/)
  assert.throws(() => restore(JSON.stringify({ ...owned, outfit: 'nope' })), /无效存档/)
  assert.throws(() => restore(JSON.stringify({ ...owned, rewarded: 'yes' })), /无效存档/)
  assert.throws(() => restore(JSON.stringify({ ...owned, outfit: 7 })), /无效存档/)

  // 独立档案存取往返，未知外观/成就被拒绝。
  const { store } = memoryStore()
  assert.equal(saveArchive(archive, store), true)
  assert.deepEqual(loadArchive(store), archive)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), outfits: ['nope'] })), null)
  assert.equal(parseArchive(JSON.stringify({ ...emptyArchive(), achievements: ['nope'] })), null)
})


test('META-03 成就、最远轮次与外观解锁：困难通关、无尽轮次阈值、幂等与档案合并', () => {
  assert.ok(ACHIEVEMENTS.every(a => a.name && a.description && (!a.outfit || Object.hasOwn(outfits, a.outfit))))

  // 困难通关：首胜与淬火同时发放；同一局只结算一次。
  const hard = createRun(2, 'knight', 'default', 'hard'); hard.phase = 'won'
  const archive = emptyArchive()
  assert.ok(hasArchiveDelta(settleRun(archive, hard)))
  assert.deepEqual(archive.achievements, [FIRST_WIN, 'hard-win'])
  assert.deepEqual(archive.outfits, [FIRST_WIN_OUTFIT, 'embergold'])
  assert.deepEqual(settleRun(archive, hard), emptyArchiveDelta())
  assert.deepEqual(archive.achievements, [FIRST_WIN, 'hard-win'])

  // 无尽：进入第 5 / 10 / 20 轮发放成就与外观；最远轮次只增不减；重复调用幂等。
  const endless = createRun(3, 'knight', 'default', 'normal', true)
  assert.deepEqual(settleEndless(archive, endless), emptyArchiveDelta())
  start(endless)
  assert.ok(hasArchiveDelta(settleEndless(archive, endless)))
  assert.equal(archive.best, 1)
  endless.cycle = 3
  assert.ok(hasArchiveDelta(settleEndless(archive, endless)))
  assert.equal(archive.best, 4); assert.ok(!archive.achievements.includes('endless-5'))
  endless.cycle = 4
  assert.ok(hasArchiveDelta(settleEndless(archive, endless)))
  assert.equal(archive.best, 5)
  assert.ok(archive.achievements.includes('endless-5') && archive.outfits.includes('voidviolet'))
  assert.deepEqual(settleEndless(archive, endless), emptyArchiveDelta())
  endless.cycle = 9
  assert.ok(hasArchiveDelta(settleEndless(archive, endless)))
  assert.ok(archive.achievements.includes('endless-10') && archive.outfits.includes('verdant'))
  endless.cycle = 2
  assert.deepEqual(settleEndless(archive, endless), emptyArchiveDelta())
  assert.equal(archive.best, 10)
  endless.cycle = 19
  assert.ok(hasArchiveDelta(settleEndless(archive, endless)))
  assert.ok(archive.achievements.includes('endless-20'))
  // 标准模式不记录轮次。
  assert.deepEqual(settleEndless(archive, createRun(3)), emptyArchiveDelta())

  // 档案往返与合并：最远轮次取较大值。
  const { store } = memoryStore()
  assert.equal(saveArchive(archive, store), true)
  assert.deepEqual(loadArchive(store), archive)
  assert.equal(saveArchive({ ...emptyArchive(), best: 25 }, store), true)
  assert.equal(loadArchive(store).best, 25)

  // 档案页列出成就、外观与最远轮次。
  const session = { run: endless, paused: true, low: false, speed: 1 as const, panel: 'codex' as const, storage: 'local' as const, revision: 0, conflict: false, archive, imported: false, sound: false }
  const html = screen(session)
  assert.ok(html.includes('无尽最远') && html.includes('第 20 轮') && html.includes('尽头回望') && html.includes(outfits.voidviolet.name))
})

test('E17 导入标记、旧窗口、部分写入后重载及未知档案', () => {
  const { map, store } = memoryStore()
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8'))
  const win = () => restore(JSON.stringify(fixture.samples.find((s:{name:string}) => s.name === 'won').run))
  const load = () => loadSession(new URLSearchParams(), store)
  const imported = load()
  imported.run = win(); imported.imported = true
  assert.deepEqual(persist(imported, store), emptyArchiveDelta())
  const stale = load(), local = load()
  assert.ok(stale.imported && !stale.run.rewarded)
  assert.deepEqual(persist(local, store), emptyArchiveDelta())
  assert.ok(!map.has(ARCHIVE_KEY))
  stale.run = win(); stale.imported = false
  assert.deepEqual(persist(stale, store), emptyArchiveDelta())
  assert.ok(stale.conflict && !map.has(ARCHIVE_KEY))
  local.run = win(); local.imported = false
  const denied: Store = {...store, setItem(key, value) {
    if(key === ARCHIVE_KEY) throw new Error('档案暂不可写')
    store.setItem(key, value)
  }}
  assert.deepEqual(persist(local, denied), emptyArchiveDelta())
  const retry = load()
  assert.ok(!retry.run.rewarded)
  assert.equal(persist(retry, store).wins, 1)
  const reloaded = load()
  assert.ok(reloaded.run.rewarded)
  assert.deepEqual(persist(reloaded, store), emptyArchiveDelta())
  assert.equal(loadArchive(store).wins, 1)
  const future = JSON.stringify({version: 9})
  map.set(ARCHIVE_KEY, future)
  reloaded.run = win()
  assert.deepEqual(persist(reloaded, store), emptyArchiveDelta())
  assert.equal(map.get(ARCHIVE_KEY), future)
})

test('E17 无尽战败仅记录到达，带招击败后才解锁门徽', () => {
  const archive = emptyArchive()
  const r = createRun(2, 'knight', 'default', 'normal', true)
  r.room = 3; r.cycle = 4; r.phase = 'lost'; r.borrow = 'hammer'
  assert.deepEqual(settleEndless(archive, r), {...emptyArchiveDelta(), best:5, cleared:4, achievements:['endless-5'], outfits:['voidviolet']})
  assert.deepEqual(archive.emblems, [])
  r.phase = 'camp'; r.borrow = null
  r.camp = {candidate:'plate', rerolled:false, taken:false, healed:false, affixSold:false, borrow:null, clearedBorrow:'hammer'}
  assert.deepEqual(settleEndless(archive, r), {...emptyArchiveDelta(), cleared:5, emblems:['borrow-hammer']})
  assert.deepEqual(settleEndless(archive, r), emptyArchiveDelta())
})
