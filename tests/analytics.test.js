import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { init, report, valid, prune, record, day } from '../server/stats.js'
const zero = day * 20000
function setup() {
  const db = new DatabaseSync(':memory:')
  const q = (sql, ...args) => db.prepare(sql).all(...args)
  init(q)
  return q
}
const player = crypto.randomUUID()
const run = (s = {}) => ({
  id: crypto.randomUUID(),
  player,
  rev: 1,
  state: 'driving',
  source: 'x',
  mode: 'lockdown',
  car: 0,
  elapsed: 0,
  level: 1,
  coins: 0,
  kills: 0,
  vaults: 0,
  reach: 0,
  ballast: 0,
  tangles: 0,
  cause: '',
  ...s,
})
test('accepts only bounded game snapshots and known enumerations', () => {
  assert.ok(valid(run()))
  for (const p of [
    null,
    42,
    run({ id: 'name' }),
    run({ rev: 0 }),
    run({ car: 6 }),
    run({ elapsed: -1 }),
    run({ level: 0.5 }),
    run({ cause: 'user text' }),
    run({ state: 'html' }),
    run({ source: 'referrer' }),
  ])
    assert.equal(valid(p), false)
})
test('retries, pause and out-of-order updates only count once and preserve totals', () => {
  const q = setup(),
    a = run()
  record(q, a, zero)
  assert.equal(report(q, 1, zero + 60000).totals.live, 0)
  assert.equal(report(q, 1, zero + 50000).totals.live, 1)
  record(q, { ...a, state: 'paused', elapsed: 1000, rev: 2 }, zero + 1000)
  assert.equal(report(q, 1, zero + 2000).totals.live, 0)
  const b = {
    ...a,
    state: 'lost',
    elapsed: 60000,
    rev: 4,
    cause: 'Ram by police',
    level: 8,
    kills: 11,
    coins: 42,
    reach: 1,
    ballast: 1,
    vaults: 2,
    tangles: 3,
  }
  record(q, b, zero + 70000)
  record(q, { ...a, rev: 3 }, zero + 71000)
  record(q, { ...b, state: 'retry', rev: 5 }, zero + 72000)
  record(q, { ...b, rev: 6, kills: 500, player: crypto.randomUUID() }, zero + 73000)
  record(q, { ...b, rev: 7, kills: 800 }, zero + 74000)
  record(q, run(), zero + 75000)
  const { totals: t, crashes } = report(q, 1, zero + 76000)
  assert.deepEqual(
    [
      t.players,
      t.runs,
      t.sessions,
      t.few,
      t.kills,
      t.coins,
      t.tangles,
      t.twin,
      t.losses,
      t.retries,
      t.duration,
      t.xRuns,
    ],
    [1, 2, 1, 1, 11, 42, 3, 1, 1, 1, 60000, 2],
  )
  assert.equal(crashes[0].bucket, 2)
})
test('midnight does not create a session and retention requires a separate visit', () => {
  const q = setup()
  record(q, run({ elapsed: 2000 }), zero - 15000)
  record(q, run({ elapsed: 1000 }), zero + 1000)
  const today = report(q, 1, zero + 2000)
  assert.deepEqual([today.totals.sessions, today.totals.players, today.cohorts[0].back], [0, 1, 0])
  record(q, run({ elapsed: 7000 }), zero + 1801000)
  const later = report(q, 7, zero + day)
  assert.deepEqual(
    [later.totals.sessions, later.totals.median, later.totals.mean, later.cohorts[0].back],
    [2, 5000, 5000, 1],
  )
  assert.ok(!JSON.stringify(later).includes(player))
  prune(q, zero + 29 * day)
  assert.equal(q('select count(*) n from runs')[0].n, 2)
  prune(q, zero + 30 * day)
  assert.equal(q('select count(*) n from runs')[0].n, 0)
})
