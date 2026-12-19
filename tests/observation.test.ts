import { test } from 'node:test'
import assert from 'node:assert/strict'
import { observe, totals } from '../tools/observe'

test('P01 规则 6 自动首项，保留两批逐房观战基线', () => {
  const samples = [1, 101].map(first => ['knight','priest'].flatMap(hero =>
    Array.from({length:100}, (_,i) => observe(first+i, hero, 6))))
  assert.deepEqual(totals(samples[0]), {
    ordinary:600, stationary:600, sameOpening:599, danger:968, missed:0, stops:1200
  })
  assert.deepEqual(totals(samples[1]), {
    ordinary:600, stationary:600, sameOpening:597, danger:1006, missed:0, stops:1196
  })
  assert.deepEqual(samples.flat().filter(g => [42,49,55,185].includes(g.seed)).map(g => {
    const r = g.rooms[0]
    return [g.seed,g.hero,r.frames,r.output,r.loss,r.shield,r.gain,r.hp,g.stops,g.result]
  }), [
    [42,'knight',753,474,100,68,37,68,6,'won'], [49,'knight',791,474,100,68,37,68,6,'won'],
    [55,'knight',714,474,81,67,37,87,6,'won'], [42,'priest',775,474,115,64,40,53,6,'won'],
    [49,'priest',951,474,115,75,80,93,6,'won'], [55,'priest',739,474,84,64,40,84,6,'won'],
    [185,'knight',753,466,89,68,37,79,6,'won'], [185,'priest',737,466,82,64,40,86,6,'won']
  ])
  for (const batch of samples) for (const game of batch) {
    for (const room of game.rooms) {
      assert.equal(room.start + room.gain - room.loss, room.hp)
      assert.ok(room.still <= room.frames)
    }
  }
})
