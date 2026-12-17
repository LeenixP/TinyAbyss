import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ARCHIVE_KEY, emptyArchive, loadArchive, saveArchive, parseArchive, defeatedMonsters, recordKills, type Store
} from '../src/session'
import { createRun, start, step, choose, eventSkip } from '../src/game'

function memoryStore(initial: Record<string,string> = {}) {
  const map = new Map(Object.entries(initial))
  const store: Store = { getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value) } }
  return { map, store }
}

test('META-01 独立图鉴档案：独立版本键、首次击杀、合并写入与未知版本拒绝', () => {
  const { map, store } = memoryStore()
  assert.deepEqual(loadArchive(store), emptyArchive())

  // 种子 2 清空首房：复用既有击杀状态得到怪物 ID，按首次出现去重入库。
  const run = createRun(2); start(run)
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
  assert.deepEqual(JSON.parse(map.get(ARCHIVE_KEY)!), { version: 1, kills: ['bones', 'gel'], wins: 0, outfits: [], achievements: [] })

  // 另一窗口以较旧档案写入：合并并集，不丢已记录首次击杀。
  const other = { ...emptyArchive(), kills: ['veteran'] }
  assert.equal(saveArchive(other, store), true)
  assert.deepEqual(other.kills, ['bones', 'gel', 'veteran'])
  assert.deepEqual(loadArchive(store).kills, ['bones', 'gel', 'veteran'])

  // 通关时能够记录全部房间的怪物（含首领）。
  const full = createRun(2); start(full)
  guard = 0
  while (full.phase !== 'won' && full.phase !== 'lost' && full.time < 180 && guard++ < 200000) {
    step(full)
    if (full.phase === 'event') eventSkip(full)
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
