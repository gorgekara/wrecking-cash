import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, H } from '../src/sim.js'
import { crossover, couple } from '../src/tangle.js'
function fit(r, ...keys) {
  for (const k of keys) {
    r.s.options = [k]
    assert.ok(r.s.choose(0))
  }
}
function course(car = 0, vault = 0) {
  const r = new Run({ car, vault, survival: true, empty: true })
  r.s.level = 6
  r.s.next = r.nextTraffic = Infinity
  fit(r, 'vault', 'reach', 'ballast', 'twin')
  return r
}
const steer = (i, direction = 1) => ({ turn: i < 96 ? 0 : direction, hand: i >= 96 })
const sep = (r) => Math.hypot(r.v.x - r.second.v.x, r.v.z - r.second.v.z)
test('only crossing material at comparable heights catches, including a fast sweep between ticks', () => {
  const r = course(),
    u = r.second
  for (const [i, q] of r.rope.entries())
    Object.assign(q, { x: 0, z: i * 0.55, y: 0.36, oldX: 0, oldZ: i * 0.55 })
  for (const [i, q] of u.rope.entries())
    Object.assign(q, { x: i * 0.5 - 3, z: 4.07, y: 1.2, oldX: i * 0.5 - 3, oldZ: 4.07 })
  assert.equal(crossover(r), undefined)
  for (const q of u.rope) q.y = 0.55
  assert.ok(crossover(r))
  for (const q of u.rope) q.x = q.oldX = 1
  assert.equal(crossover(r), undefined)
  for (const [i, q] of u.rope.entries()) {
    // A folded free loop sweeps past the standing strand in one tick.
    q.x = 0.118 + 0.052 * i
    q.oldX = q.x - 0.86
    q.z = q.oldZ = 2 + i * 0.39
  }
  assert.ok(crossover(r))
})
test('same turn winds and holds, opposite drift releases by real yaw. The shared joint changes both loads and the car', () => {
  const hold = course(),
    counter = course(),
    free = course()
  free.tieReady = Infinity
  let start,
    release,
    avg = 0,
    control = 0,
    peak = 0
  for (let i = 0; i < 550; i++) {
    hold.step(steer(i))
    counter.step(steer(i, i < 360 ? 1 : -1))
    free.step(steer(i))
    if (hold.tangle) {
      start ??= i
      peak = Math.max(peak, hold.tangle.force)
    }
    if (counter.unwinds) release ??= i
    if (i >= 250 && i < 360) {
      avg += sep(hold) / 110
      control += sep(free) / 110
    }
    if (i === 359) {
      assert.ok(hold.tangle.wind > 1.45)
      assert.ok(Math.abs(hold.v.x - free.v.x) > 1 && Math.abs(hold.second.v.x - free.second.v.x) > 1)
      assert.ok(Math.abs(hold.p.x - free.p.x) > 1)
      assert.equal(counter.tangle.wind, hold.tangle.wind)
    }
    if (i === 360) assert.ok(counter.tangle, 'switching input alone must not unlock the joint')
  }
  assert.ok(hold.tangle && hold.tangles === 1 && hold.unwinds === 0)
  assert.ok(!counter.tangle && counter.unwinds === 1 && counter.lastRelease === 'reverse')
  assert.ok(start > 100 && release > 365 && release < 485 && avg + 1 < control && peak > 10000)
  console.log('Same heading vs opposite drift', {
    start,
    reverseTick: 360,
    release,
    seconds: (release - 360) * H,
    avg,
    control,
  })
})
test('both winding directions work, including all nine stock car and vault pairings', () => {
  for (let car = 0; car < 3; car++)
    for (let vault = 0; vault < 3; vault++)
      for (let dir of car === 1 ? [-1, 1] : [1]) {
        const r = course(car, vault)
        for (let i = 0; i < 860 && !r.tangle; i++) r.step(steer(i, dir))
        assert.equal(r.tangle?.direction, dir)
        for (let i = 0; i < 100 && r.tangle; i++) r.step({ turn: -dir, hand: true })
        assert.equal(r.lastRelease, 'reverse')
        assert.equal(r.unwinds, 1)
      }
})
test('draft freezes a live braid, refitting preserves material contact and a post peels it free', () => {
  const r = course()
  for (let i = 0; i < 265; i++) r.step(steer(i))
  let k = r.tangle
  assert.ok(k)
  const snapshot = () => [k.x, k.z, k.age, k.wind, r.p.x, r.v.x, r.second.v.z, r.time]
  const before = snapshot(),
    indices = k.arms.map((a) => a.j)
  r.s.options = ['reach', 'ballast', 'shield']
  for (let i = 0; i < 60; i++) r.step({ turn: -1, hand: true })
  assert.deepEqual(snapshot(), before)
  assert.ok(r.s.choose(0))
  assert.deepEqual(
    k.arms.map((a) => a.j),
    [indices[0] + 3, indices[1] + 2],
  )
  assert.deepEqual(snapshot(), before)
  r.step({ turn: 1, hand: true })
  assert.ok(Number.isFinite(k.force))
  r.second.snag = { pole: { x: k.x, z: k.z } }
  couple(r, H)
  assert.ok(!r.tangle && r.lastRelease === 'post' && r.second.snag)
  assert.ok(!new Run({ survival: true }).tangle)
})
test('the ordinary pursuit can catch and reverse both chains, then earn new levels', () => {
  const r = new Run({ survival: true, seed: 1 })
  let caught = 0,
    held = 0,
    post = 0,
    maxLoad = 0
  while (r.time < 114 && !r.over) {
    let t = r.time
    r.step({ turn: Math.sign(Math.sin(1.7 * t)), hand: t % 2.4 < 0.86 })
    if (r.s.options) r.s.choose(0)
    if (r.tangle) {
      assert.ok(!r.snag && !r.second.snag)
      assert.ok(r.tangle.arms.every(({ j, tow }) => j > 0 && j < tow.rope.length - 1))
      maxLoad = Math.max(maxLoad, r.tangle.force)
      held++
    }
    for (let e of r.events) {
      if (e.type === 'tangle') caught++
      if (e.type === 'untangle' && e.why === 'post') post++
    }
    r.events = []
  }
  assert.ok(r.s.level >= 8 && caught >= 3 && held > 180 && r.unwinds >= 2 && maxLoad > 20000)
  assert.equal(caught, r.tangles)
  console.log('Active pursuit', { caught, held, post, unwinds: r.unwinds })
})
