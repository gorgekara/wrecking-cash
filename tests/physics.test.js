import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, H, wrap } from '../src/sim.js'
function steerTest(hand, turn = 1, frames = 72, counter = 0) {
  const r = new Run({ empty: true })
  let maxSlip = 0,
    peak = 0,
    boost = false,
    peakSlack = 0,
    peakAngle = 0,
    hitchTorque = 0
  for (let i = 0; i < 480; i++) {
    let t = i - 100,
      active = t >= 0 && t < frames
    r.step({
      turn: active ? turn : t >= frames && t < frames + counter ? -turn : 0,
      hand: active && hand,
    })
    const { v, p, rope } = r
    let a = rope[0],
      b = rope.at(-1)
    let distance = Math.hypot(a.x - b.x, a.z - b.z)
    assert.ok(distance <= r.load.len + 0.18)
    peakSlack = Math.max(peakSlack, r.load.len - distance)
    peakAngle = Math.max(peakAngle, Math.abs(wrap(Math.atan2(p.x - v.x, v.z - p.z) - p.a)))
    maxSlip = Math.max(maxSlip, Math.abs(r.slide))
    if (t > frames + 24) hitchTorque = Math.max(hitchTorque, Math.abs(p.omega))
    boost ||= r.boost > 0
    peak = Math.max(peak, Math.hypot(v.vx, v.vz))
  }
  return { maxSlip, peak, yaw: r.p.a, boost, peakSlack, peakAngle, hitchTorque }
}
test('handbrake produces genuine slip, slack, a stronger swing and release boost', () => {
  const drift = steerTest(true),
    grip = steerTest(false)
  console.log('72 ticks with handbrake', drift)
  assert.ok(drift.maxSlip > grip.maxSlip * 2)
  assert.ok(drift.peakAngle > 1.1 && drift.peak > 30)
  assert.ok(drift.peakSlack > 0.6 && drift.hitchTorque > 0.015)
  assert.ok(drift.boost && !grip.boost)
  assert.ok(drift.yaw > 1.38 && drift.yaw < 1.9)
})
test('steering is mirrored and countersteering catches the slide', () => {
  let a = steerTest(true),
    b = steerTest(true, -1),
    c = steerTest(true, 1, 72, 26)
  assert.ok(Math.abs(a.yaw + b.yaw) < 0.001)
  assert.ok(c.yaw < a.yaw - 0.22)
})
test('momentum travels from the vault back through the hitch', () => {
  let r = new Run({ empty: true }),
    p = r.p,
    v = r.v
  v.vz = 12
  let momentum = () => [p, v, ...r.rope.slice(1, -1)].reduce((s, b) => s + b.vz / b.im, 0)
  let before = momentum()
  r.ropeStep()
  assert.ok(p.vz > -12 && v.vz < 0)
  assert.ok(Math.abs(momentum() - before) < 10)
})
test('a fast vault can strike three patrol cars in the same sweep', () => {
  let r = new Run({ empty: true })
  r.p.vz = 0
  r.v.vx = 48
  r.v.vz = 0
  for (let n = 0; n < 3; n++) r.spawn('cop', 3.1 + n * 2.45, r.v.z, 0, 0)
  for (let i = 0; i < 50; i++) r.step({})
  console.log('sweep', r.time, r.kills, r.score, r.bestCombo)
  assert.equal(r.kills, 3)
  assert.equal(r.multihit, 3)
  assert.ok(r.score >= 4000)
})
function drive(seed, steer = true, config = {}) {
  let r = new Run({ seed, ...config }),
    peak = 0,
    stalled = 0,
    maxStall = 0,
    maxStretch = 0,
    count = 0,
    fallout = 0
  for (let i = 0; !r.over && i < 120 * 90; i++) {
    let t = r.time
    r.step(steer ? { turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 } : {})
    let a = r.rope[0],
      b = r.rope.at(-1)
    maxStretch = Math.max(maxStretch, Math.hypot(a.x - b.x, a.z - b.z) - r.load.len)
    peak = Math.max(peak, Math.hypot(r.v.vx, r.v.vz))
    stalled = r.speed < 3 ? stalled + H : 0
    maxStall = Math.max(stalled, maxStall)
    for (let e of r.events) {
      if (e.type === 'break' && e.o.type === 'shop') count++
      if (e.label === 'RICOCHET') fallout++
    }
    r.events.length = 0
  }
  assert.ok(Number.isFinite(peak) && peak < 58)
  assert.ok(maxStretch < 0.48 && maxStall < 2)
  assert.ok(r.time > 8)
  return {
    seed,
    kills: r.kills,
    combo: r.bestCombo,
    seconds: r.time,
    score: r.score,
    multi: r.multihit,
    peak,
    maxStretch,
    maxStall,
    shops: count,
    fallout,
    heat: r.heat,
    over: r.over,
  }
}
test('seeded natural pursuits reward skill, escalate and end', () => {
  let straight = 0,
    active = 0
  for (let seed of [10, 23, 71]) {
    let idle = drive(seed, false),
      drift = drive(seed)
    console.log({ idle, drift })
    assert.ok(idle.over && drift.over && drift.heat >= 2)
    assert.ok(drift.shops >= 1 && drift.multi >= 2)
    straight += idle.score
    active += drift.score
  }
  assert.ok(straight * 4 < active)
})
test('a reproducible pursuit produces a triple takedown and secondary destruction', () => {
  let r = drive(2)
  console.log('seed 2', r)
  assert.deepEqual(r, drive(2))
  assert.ok(r.multi >= 3 && r.fallout >= 1)
})
test('every car, vault and district pairing remains stable under loaded turns', () => {
  for (let car = 0; car < 3; car++)
    for (let vault = 0; vault < 3; vault++)
      for (let city = 0; city < 3; city++) drive(10, true, { car, vault, city })
})
test('braking without steering slows down and recovers automatically', () => {
  let r = new Run({ empty: true })
  for (let i = 0; i < 120; i++) r.step({ hand: true })
  assert.ok(r.speed < 12)
  for (let i = 0; i < 360; i++) r.step({})
  assert.ok(r.speed > 19)
})
