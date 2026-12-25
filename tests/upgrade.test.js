import assert from 'node:assert/strict'
import test from 'node:test'
import { Run, LINKS } from '../src/sim.js'
import { fragment, MAX_DEBRIS } from '../src/debris.js'
function fixture() {
  const r = new Run()
  const lamp = { type: 'pole', x: 0, z: 0, style: 0, dead: false }
  r.tiles = new Map([['fixture', { x: -28, z: 28, items: [lamp] }]])
  r.bodies = [r.p, r.v]
  function pose(z, travel = 0) {
    r.p.x = -3
    r.v.x = 3
    r.p.z = z - r.p.d
    r.v.z = z + r.v.d
    r.p.vz = r.v.vz = r.p.omega = r.v.omega = 0
    r.p.vx = -travel
    r.v.vx = travel
    for (let i = 0; i <= LINKS; i++)
      Object.assign(r.rope[i], { x: -3 + (6 * i) / LINKS, z, vx: 0, vz: 0 })
    r.ropeStep()
  }
  return { r, lamp, pose }
}
test('continuous sweep catches a mast even when neither sample overlaps', () => {
  const { r, pose } = fixture()
  pose(0.72)
  assert.equal(r.snag, null)
  pose(-0.72)
  assert.ok(r.snag)
  assert.equal(r.tension, 0)
  assert.ok(r.snag.slack > 1)
  assert.ok(r.snag.angle > 0.77)
})
test('loaded wrap follows the circumference and changes both velocities and rear yaw', () => {
  const { r, pose } = fixture()
  pose(0.72)
  pose(-0.72)
  pose(-2.1, 12)
  const g = r.snag.path
  assert.ok(
    g.length > 8 && Math.hypot(r.rope[0].x - r.rope.at(-1).x, r.rope[0].z - r.rope.at(-1).z) < 6.1,
  )
  assert.ok(r.p.vx > -12 && r.p.vz > 0 && r.v.vx < 12 && r.v.vz > 0)
  assert.ok(Math.abs(r.p.omega) > 0.2 && Math.abs(r.v.omega) > 0.2)
  let min = 100
  for (let i = 1; i <= LINKS; i++) {
    let a = r.rope[i - 1],
      b = r.rope[i]
    for (let j = 0; j <= 50; j++)
      min = Math.min(min, Math.hypot(a.x + ((b.x - a.x) * j) / 50, a.z + ((b.z - a.z) * j) / 50))
  }
  assert.ok(min > 0.47 && min <= 0.511)
  console.log('Wrapped route, chord and nearest link centerline in meters', g.length, 6, min)
})
test('reversing a slack wrap releases an intact lamp, overload shears exactly once', () => {
  let { r, lamp, pose } = fixture()
  pose(0.72)
  for (let i = 0; i < 8; i++) pose(-1.4)
  assert.equal(r.tension, 0)
  assert.ok(r.snag.hooked)
  pose(0.9)
  assert.equal(r.snag, null)
  assert.ok(!lamp.dead)
  assert.equal(r.events.filter((e) => e.type === 'unwrap').length, 1)
  for (let i = 0; i < 30; i++) pose(-2.1, 9)
  assert.equal(r.snag, null)
  assert.ok(lamp.dead)
  assert.equal(r.events.filter((e) => e.type === 'shear').length, 1)
  assert.equal(r.events.filter((e) => e.type === 'break').length, 1)
  assert.equal(r.debris.filter((e) => e.kind === 'mast').length, 2)
})
test('direct destruction clears an active support, and a new pursuit starts clean', () => {
  const { r, pose, lamp } = fixture()
  pose(0.72)
  pose(-0.72)
  r.breakProp(lamp, r.v, 11, 3, 0, 0)
  assert.equal(r.snag, null)
  pose(-0.32)
  assert.equal(r.snag, null)
  const fresh = new Run()
  assert.equal(fresh.snag, null)
  assert.equal(fresh.debris.length, 0)
})
function launch(type, kind, mass, vx, y = 0.75, vy = 0, x = 15) {
  const r = new Run({ empty: true }),
    b = r.spawn(type, 20, 0, -Math.PI / 2, 9)
  const f = fragment(r.v, kind, x, y, 0, 1.22, 0.62, 0.73, mass, 0, vx, vy, 0, 0, 1)
  r.debris.push(f)
  for (let i = 0; i < 23; i++) r.step()
  return { r, b, f, events: r.events.filter((e) => e.type === 'debrisHit') }
}
test('mass and closing velocity affect the impulse on moving cars, with distinct KO thresholds', () => {
  const light = launch('traffic', 'bin', 125, 12)
  const heavy = launch('traffic', 'barrier', 250, 12)
  const slow = launch('traffic', 'barrier', 250, 6)
  assert.ok(light.events.length === 1 && heavy.events.length === 1 && slow.events.length === 1)
  assert.ok(heavy.events[0].dv > light.events[0].dv && heavy.events[0].dv > slow.events[0].dv)
  assert.ok(light.b.stun > 0 && light.b.vx > -9 && light.f.vx < 12)
  for (let type of ['cop', 'traffic']) {
    let { r, b, events } = launch(type, 'wall', 465, 26)
    assert.ok(b.dead && events[0].wreck)
    assert.equal(r.events.filter((e) => e.label === 'DEBRIS KO').length, 1)
    assert.equal(r.wrecks.length, 1)
  }
})
test('high debris clears a car, a descending roof panel hits it, ground contact rebounds', () => {
  const high = launch('cop', 'wall', 500, 23, 6)
  assert.equal(high.events.length, 0)
  assert.ok(!high.b.dead)
  let fall = launch('cop', 'roof', 535, 0, 4.1, -17, 19.2)
  assert.ok(fall.events[0]?.top && fall.events[0].wreck)
  const r = new Run({ empty: true })
  const f = fragment(r.p, 'mast', 22, 3, 0, 0.37, 0.37, 3, 190, 0, 6, -8, 0, 2, 0)
  r.debris.push(f)
  for (let i = 0; i < 120 && !f.bounces; i++) r.step()
  assert.ok(f.vy > 0 && f.bounces === 1 && f.vx < 6)
})
test('a barrage cannot instantly kill the player, the source is protected and cost is bounded', () => {
  const r = new Run({ empty: true })
  r.time = 5
  for (let i = 0; i < 8; i++) {
    let f = fragment({}, 'wall', -3, 0.67, 1, 1.38, 0.9, 1.2, 550, 0, 34, 0, 0, 0, 0)
    f.age = 0.6
    r.debris.push(f)
  }
  for (let i = 0; i < 13; i++) r.step()
  assert.ok(r.hp >= 95 && r.p.vx > 0)
  assert.equal(r.events.filter((e) => e.type === 'debrisHit').length, 1)
  for (let i = 0; i < MAX_DEBRIS + 20; i++)
    r.breakProp(
      { type: 'crate', w: 0.65, d: 0.65, a: 0, style: i % 9, h: 1.2, x: 16 + (i % 2), z: 0 },
      r.p,
      10,
      -8,
      17,
      0,
    )
  assert.equal(r.debris.length, MAX_DEBRIS)
  for (let i = 0; i < 400; i++) r.step()
  assert.equal(r.debris.length, 0)
})
test('the opening half-second drift catches a corner signal in a live city', () => {
  for (let seed = 1; seed <= 10; seed++) {
    let r = new Run({ seed }),
      angle = 0
    for (let i = 0; i < 400; i++) {
      r.step({ turn: i < 60 ? 1 : 0, hand: i < 60 })
      angle = Math.max(angle, r.snag?.angle || 0)
    }
    assert.ok(angle > 0.65, 'seed ' + seed + ' angle ' + angle)
  }
})
test('the recorded pursuit delivers live lamp wraps, police debris KOs and chain reactions', () => {
  const r = new Run({ seed: 5 })
  let poles = 0,
    roof = 0,
    wall = 0,
    wraps = 0,
    force = 0,
    ricochet = 0
  for (let i = 0; i < 120 * 33 && !r.over; i++) {
    r.step({ turn: Math.sign(Math.sin(r.time * 1.7)), hand: r.time % 2.4 < 0.86 })
    for (let e of r.events) {
      if (e.type === 'wrap') {
        wraps++
        if (e.pole.type === 'pole') poles++
      }
      if (e.type === 'debrisHit' && e.wreck && e.b.type === 'cop') {
        if (e.kind === 'roof') roof++
        if (e.kind === 'wall') wall++
      }
      if (e.label === 'RICOCHET') ricochet++
    }
    if (r.snag) force = Math.max(force, r.snag.force)
    assert.ok(r.debris.length <= MAX_DEBRIS)
    r.events = []
  }
  console.log('Seed 5 ordinary chase', { poles, wraps, roof, wall, ricochet })
  assert.ok(force > 10000 && poles && wraps >= 2 && roof && wall && ricochet)
})
test('the Meteor pulls harder and turns slower than the long, lighter Gold Reserve', () => {
  let stats = [0, 1, 2].map((vault) => {
    let r = new Run({ empty: true, vault }),
      loss = 0,
      tug = 0,
      start = 0,
      spin = 0,
      surge = 0
    for (let i = -100; i < 375; i++) {
      if (!i) start = r.speed
      r.step({ turn: i >= 0 && i < 72 ? 1 : 0, hand: i >= 0 && i < 72 })
      if (i > 96) tug = Math.max(tug, Math.abs(r.p.omega))
      if (i > 0) loss = Math.max(loss, start - r.speed)
      spin = Math.max(spin, Math.abs(r.v.omega))
      surge = Math.max(surge, r.surge)
    }
    return { loss, tug, spin, surge }
  })
  const [a, b, c] = stats
  assert.ok(a.loss > 7.7 && a.tug > 0.28 && a.surge > 0.2)
  assert.ok(b.loss > a.loss && a.loss > c.loss && b.tug > c.tug && b.spin < c.spin)
})
test('a street lamp can survive a reversing chain sweep during an ordinary pursuit', () => {
  const r = new Run({ seed: 18 })
  let caught, t
  for (let i = 0; i < 3400 && !r.over; i++) {
    r.step({ turn: Math.sign(Math.sin(r.time * 1.7)), hand: r.time % 2.4 < 0.86 })
    for (const e of r.events) {
      if (e.type === 'wrap' && e.pole.type === 'pole') {
        caught = e.pole
        t = r.time
      }
      if (e.type === 'unwrap' && e.pole === caught && !e.pole.dead) {
        assert.ok(!caught.dead && r.time > t)
        assert.ok(!r.hooks.some((h) => h.pole === caught))
        return
      }
    }
    r.events = []
  }
  assert.fail('No live street lamp released the chain')
})
