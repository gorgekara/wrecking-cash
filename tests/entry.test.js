import { Run } from '../src/sim.js'
import { entry, clearance, hidden } from '../src/entry.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
const aspects = [1.6, 390 / 844, 844 / 390, 3440 / 1440, 768 / 1024, 360 / 900]
const drive = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
const order =
  'vault twin reach ballast saw mag shield quake armor wire repair coil tank fire patch parts stash'.split(
    ' ',
  )
// Independently project an oversized box onto the actual camera, including
// both roof and ground. The entire box must be beyond one common edge.
function projectedOutside(cam, b) {
  const v = new Vector3()
  const scale = (b.heavy ? 1.1 : 1) * (b.size || 1)
  let mask = 15
  for (const side of [-1.55, 1.55])
    for (const front of [-3.14, 3.14])
      for (const y of [0, 2.55]) {
        const x = b.x + scale * (side * Math.cos(b.a) + front * Math.sin(b.a))
        const z = b.z + scale * (side * Math.sin(b.a) - front * Math.cos(b.a))
        v.set(x, y * scale, z).project(cam)
        mask &= (v.x < -1 ? 1 : 0) | (v.x > 1 ? 2 : 0) | (v.y < -1 ? 4 : 0) | (v.y > 1 ? 8 : 0)
      }
  return !!mask
}
test('gameplay entries clear all four edges for all roles, including portrait, ultrawide, chase and boss waves', () => {
  let seen = 0,
    passes = 0,
    min = Infinity,
    roles = {},
    rejoins = 0
  for (const aspect of aspects)
    for (const survival of [true, false]) {
      const r = new Run({ seed: 1, aspect, survival }),
        s = r.s
      let previous = new Map()
      for (let tick = 0; tick <= (s ? 300 : 90) * 120 && !r.over; tick++) {
        if (tick) {
          // Keep the test driver alive through every wave.
          r.damageTime = 1
          r.step(drive(r.time))
          if (s?.options) s.choose(s.options.indexOf(order.find((k) => s.options.includes(k))))
          r.events = []
        }
        let current = new Map()
        for (const b of r.bodies) {
          if (b === r.p || b.type === 'vault') continue
          const last = previous.get(b)
          const moved = last && Math.hypot(last.x - b.x, last.z - b.z) > 3
          if (!last || moved) {
            if (moved) {
              assert.ok(last.hidden)
              rejoins++
            }
            assert.ok(
              projectedOutside(r.camera.camera, b),
              'visible entry ' + [aspect, tick, b.role || b.type],
            )
            const gap =
              r.camera.outside(b.x, b.z, 1.25 * (b.size || 1)) -
              3.55 * (b.heavy ? 1.1 : 1) * (b.size || 1)
            min = Math.min(min, gap)
            assert.ok(gap > 0)
            seen++
            let role = b.role || b.type
            roles[role] = (roles[role] || 0) + 1
          } else if (!last.entered && last.hidden && !hidden(r, b)) passes++
          current.set(b, {
            x: b.x,
            z: b.z,
            off:
              r.camera.outside(b.x, b.z, 1.25 * (b.size || 1)) >
              3.55 * (b.heavy ? 1.1 : 1) * (b.size || 1),
            hidden: hidden(r, b),
            entered: last?.entered || !hidden(r, b),
          })
        }
        for (let [b, old] of previous) {
          if (current.has(b) || old.off) continue
          assert.ok(
            r.wrecks.some((w) => w.x === b.x && w.z === b.z),
            'visible retirement',
          )
        }
        previous = current
      }
    }
  console.log('Excluded entry boxes', { seen, passes, rejoins, min, roles })
  assert.ok(seen > 2800 && passes > 2000)
  for (const role of ['cop', 'traffic', 'patrol', 'interceptor', 'ram', 'elite', 'boss'])
    assert.ok(roles[role])
})
test('a full lane search defers rather than creating a visible vehicle. Resizing changes the accepted road', () => {
  const r = new Run({ empty: true, survival: true, aspect: 2.4 })
  const p = entry(r, Math.PI / 2, 25)
  assert.ok(p && r.camera.outside(p.x, p.z, 1.25) >= clearance())
  r.camera.follow(r, 0, 0.42)
  const q = entry(r, Math.PI / 2, 25)
  assert.ok(q && Math.abs(q.x - p.x) > 10 && r.camera.outside(q.x, q.z, 1.25) > clearance())
  r.camera.outside = () => -1
  const n = r.bodies.length
  assert.equal(r.enter('traffic', 0, 30, 10), null)
  assert.equal(r.s.spawn('elite', 0, 29), null)
  assert.equal(r.bodies.length, n)
})
test('a far visible boss stays put until both old and new positions are hidden', () => {
  const r = new Run({ empty: true, survival: true, aspect: 3.8 }),
    s = r.s
  const b = s.spawn('boss', 0, 29)
  assert.ok(b && hidden(r, b))
  Object.assign(b, { x: 61, z: -15, age: 4 })
  assert.ok(!hidden(r, b))
  s.before()
  assert.equal(b.x, 61)
  b.x = 140
  assert.ok(hidden(r, b))
  s.before()
  assert.ok(b.x !== 140 && hidden(r, b) && projectedOutside(r.camera.camera, b))
  assert.equal(s.boss, b)
})
test('visible units do not vanish on their expiry tick', () => {
  const r = new Run({ empty: true }),
    b = r.spawn('cop', 7, 0, 0, 12)
  b.age = 23
  r.step({})
  assert.ok(r.bodies.includes(b) && !b.dead && b.departing)
  b.x += 120
  r.step({})
  assert.ok(b.dead && !r.bodies.includes(b))
})
