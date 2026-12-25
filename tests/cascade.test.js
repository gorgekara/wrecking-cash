import assert from 'node:assert/strict'
import test from 'node:test'
import { Run, LINKS, H } from '../src/sim.js'
import { MAX_DEBRIS, fragment } from '../src/debris.js'
import { advanceStructures } from '../src/structure.js'

function fixture(supports, half = 3.25) {
  const r = new Run()
  const lamps = supports.map(([x, z]) => ({ type: 'pole', x, z, style: 0, dead: false }))
  r.tiles = new Map([['fixture', { x: -28, z: 28, items: lamps }]])
  r.bodies = [r.p, r.v]
  function pose(a, b = a, s = 0) {
    r.p.x = -half
    r.v.x = half
    r.p.z = a - r.p.d
    r.v.z = b + r.v.d
    r.p.vz = r.v.vz = r.p.omega = r.v.omega = 0
    r.p.vx = -s
    r.v.vx = s
    if (!r.hooks.length)
      for (let i = 0; i <= LINKS; i++)
        Object.assign(r.rope[i], {
          x: -half + (2 * half * i) / LINKS,
          z: a + ((b - a) * i) / LINKS,
          vx: 0,
          vz: 0,
        })
    r.ropeStep()
  }
  return { r, lamps, pose }
}
function clearance(r) {
  let low = Infinity,
    points = r.cable || r.rope
  for (let { pole: o } of r.hooks)
    for (let i = 1; i < points.length; i++) {
      let a = points[i - 1],
        b = points[i],
        dx = b.x - a.x,
        dz = b.z - a.z
      let t = Math.min(1, Math.max(0, ((o.x - a.x) * dx + (o.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
      low = Math.min(low, Math.hypot(a.x + t * dx - o.x, a.z + t * dz - o.z))
    }
  return low
}
function loaded() {
  let f = fixture([
    [1.28, 0],
    [0, -0.4],
    [-1.28, 0],
  ])
  f.pose(-1.1)
  f.pose(0.86)
  assert.equal(f.r.tension, 0)
  f.pose(1.24, 1.24, 12)
  return f
}
test('a swept chain sorts three posts spatially and pulls both ends along the two end tangents', () => {
  const { r } = loaded()
  assert.deepEqual(
    r.hooks.map((h) => h.pole.x),
    [-1.28, 0, 1.28],
  )
  assert.ok(r.tension > 0 && r.hooks.every((h) => h.force > 0))
  assert.ok(r.hooks[1].force > r.hooks[0].force)
  assert.ok(r.p.vx > -12 && r.v.vx < 12 && r.p.vz < 0 && r.v.vz < 0)
  assert.ok(r.snag.path.length > 8 && r.snag.path.length < 8.03 && clearance(r) > 0.47)
  console.log(
    '3 supports, 6.50 m between anchors, route length',
    r.snag.path.length,
    'clearance',
    clearance(r),
  )
})
test('an S bend uses opposite windings and an internal tangent', () => {
  const { r, pose } = fixture(
    [
      [-1.25, 0.71],
      [1.25, -0.71],
    ],
    3.71,
  )
  pose(0, 0)
  pose(1.32, -1.32, 22)
  assert.deepEqual(
    r.hooks.map((h) => h.side),
    [1, -1],
  )
  assert.ok(r.p.vz < 0 && r.v.vz > 0 && r.tension > 0)
  assert.ok(clearance(r) > 0.47)
})
test('reversal unwinds only the exposed end, removing a post keeps the others', () => {
  let { r, pose } = loaded()
  const [left, center, right] = r.hooks
  pose(-0.6, 1.24)
  assert.ok(!left.pole.dead)
  assert.equal(r.hooks[0], center)
  assert.equal(r.hooks[1], right)
  r.breakProp(center.pole, r.v, 7, 0, 0, 0)
  assert.equal(r.hooks.length, 1)
  assert.equal(r.snag, right)
  pose(-0.6, 1.24)
  assert.equal(r.snag, right)
})
test('overload shears only the fatigued support and leaves two taut branches', () => {
  const { r, pose } = loaded()
  let [l, c, h] = r.hooks
  c.stress = 0.459
  pose(1.24, 1.24, 9)
  assert.ok(c.pole.dead && !l.pole.dead && !h.pole.dead)
  assert.equal(r.events.filter((e) => e.type === 'shear').length, 1)
  pose(1.43, 1.43, 12)
  assert.equal(r.hooks.length, 2)
  assert.ok(r.hooks.every((a) => a.force > 0) && clearance(r) > 0.47)
})
test('street streaming and retry discard all stale contacts and pending failures', () => {
  const r = new Run({ seed: 1 })
  for (let i = 0; i < 278; i++)
    r.step({ turn: Math.sign(Math.sin(r.time * 1.7)), hand: r.time % 2.4 < 0.86 })
  assert.equal(r.hooks.length, 3)
  assert.ok(r.structures.size && r.debris.length)
  r.p.x += 560
  r.map()
  assert.equal(r.hooks.length + r.structures.size, 0)
  const fresh = new Run()
  assert.equal(fresh.snag, null)
  assert.equal(fresh.debris.length + fresh.hooks.length + fresh.structures.size, 0)
})
function breach(speed) {
  const r = new Run({ empty: true, seed: 1 }),
    o = r.tiles.get('0,0').shops[0]
  let projectile = { ...r.v }
  Object.assign(r.v, { x: 22, z: -14.89, vz: -speed, vx: 0 })
  r.scenery(r.v, o)
  Object.assign(r.v, projectile)
  return { r, o }
}
test('a glancing impact leaves a crack, a harder strike loses one column, its upper wall then its roof plate', () => {
  let light = breach(6)
  assert.ok(light.o.parts[1].damage > 0 && light.o.parts[1].damage < 1)
  assert.ok(light.o.parts.every((q) => !q.yield))
  const { r, o } = breach(8)
  assert.ok(!o.failing && o.parts[1].yield && o.parts[13].yield && o.parts[31].yield)
  assert.equal(r.debris.length, 0)
  advanceStructures(r, H)
  assert.ok(o.parts[1].gone && !o.parts[13].gone && !o.parts[31].gone)
  for (let i = 0; i < 12; i++) r.step()
  assert.ok(o.parts[13].lean > 0 && o.parts[31].sag > 0)
  for (let i = 0; i < 120; i++) r.step()
  assert.equal(o.parts.filter((q) => q.gone).length, 3)
  assert.equal(r.collapses, 0)
  assert.ok(!o.dead && o.parts.length === 33)
})
test('one vault strike propagates to a third structure through real debris impacts, each collapse paid once', () => {
  const { r, o } = breach(24)
  assert.ok(o.failing && !o.dead)
  let parents = new Map(),
    stages = []
  for (let i = 0; i < 350; i++) {
    r.step()
    for (let e of r.events) {
      if (e.type === 'structHit') {
        assert.notEqual(e.from, e.o)
        assert.ok(e.energy > 0)
        if (e.broken) parents.set(e.o, e.from)
      }
      if (e.type === 'collapse') stages.push([i, e.o, e.depth])
    }
    r.events = []
  }
  let last = stages.find(([i, q, d]) => d >= 3)
  assert.ok(last && last[0] > 20 && parents.get(parents.get(last[1])) === o)
  assert.equal(new Set(stages.map((s) => s[1])).size, stages.length)
  assert.equal(stages.length, 4)
  assert.equal(r.collapses, 4)
  assert.ok(o.dead && r.structures.size === 0 && r.demolitions === 4)
  console.log(
    'Isolated hit, collapse tick, location and depth',
    stages.map(([i, o, d]) => [i, o.x, o.z, d]),
  )
})
test('removing projectiles stops all neighbor damage even after the initial building fails completely', () => {
  const { r, o } = breach(24)
  for (let i = 0; i < 330; i++) {
    r.debris.length = 0
    r.step()
  }
  assert.ok(o.dead && r.collapses === 1)
  assert.ok(
    r.tiles
      .get('0,0')
      .shops.filter((b) => b !== o)
      .every((b) => !b.damaged),
  )
  assert.equal(r.events.filter((e) => e.type === 'structHit').length, 0)
})
test('only overlapping debris damages a bay, rebounds lose energy and each fragment gets one strike per shop', () => {
  function shot(y, speed, mass = 425) {
    const r = new Run({ empty: true }),
      o = r.tiles.get('0,0').shops[0]
    const f = fragment(r.v, 'wall', 22, y, -14, 1.7, 1, 0.65, mass, 0, 0, 0, -speed, 0, 2)
    r.debris = [f]
    for (let i = 0; i < 25; i++) r.step()
    return { hits: r.events.filter((e) => e.type === 'structHit' && e.o === o), o, f }
  }
  const low = shot(2, 11),
    high = shot(9, 23),
    hard = shot(2, 24)
  assert.equal(high.hits.length, 0)
  assert.equal(low.hits.length, 1)
  assert.equal(low.hits[0].part, 1)
  assert.ok(low.f.vz > 0 && low.f.vz < 11)
  assert.ok(low.o.parts[1].damage < 1 && hard.o.parts[1].damage === 1)
})
test('the starter route gives actual simultaneous tension and a debris cascade across 15 traffic seeds', () => {
  let triples = 0,
    doubles = 0,
    full = 0
  for (let seed = 1; seed <= 15; seed++) {
    const r = new Run({ seed })
    let peak = 0
    for (let i = 0; i < 410; i++) {
      r.step({ turn: 1, hand: i < 104 })
      let k = r.hooks.filter((h) => h.angle > 0.16 && h.hooked && h.force > 0).length
      if (k > peak) peak = k
      assert.ok(r.debris.length <= MAX_DEBRIS && clearance(r) > 0.47)
      r.events = []
    }
    triples += peak >= 3
    doubles += peak >= 2
    full += r.collapses >= 4 && r.longest >= 3
  }
  console.log('Starter route 15 seeds', { doubles, triples, full })
  assert.ok(triples >= 11 && doubles === 15 && full === 15)
})
test('sustained loaded turns maintain clearance, finite tension, fragment limits and bounded stretch', () => {
  let low = 10,
    stretch = 0,
    wrapped = 0,
    sBend = 0,
    peak = 0
  for (let seed = 1; seed <= 25; seed++) {
    const r = new Run({ seed, car: seed % 3, vault: Math.floor(seed / 3) % 3, city: seed % 3 })
    for (let i = 0; i < 6200 && !r.over; i++) {
      r.step({ turn: Math.sign(Math.sin(r.time * 1.7)), hand: r.time % 2.4 < 0.86 })
      r.events = []
      peak = Math.max(peak, r.debris.length)
      assert.ok(Number.isFinite(r.tension) && r.tension >= 0 && r.hooks.every((h) => !h.pole.dead))
      if (!r.hooks.length) continue
      low = Math.min(low, clearance(r))
      stretch = Math.max(stretch, r.snag.path.length - r.load.len)
      wrapped++
      if (r.hooks[0].side !== r.hooks.at(-1).side) sBend++
    }
  }
  console.log('25 pursuits', { low, stretch, wrapped, sBend, peak })
  assert.ok(wrapped > 1000 && sBend > 0 && low > 0.47 && stretch < 0.5 && peak <= MAX_DEBRIS)
})
