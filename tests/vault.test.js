import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, H, LINKS, vaults } from '../src/sim.js'
import { rigs } from '../src/lockdown.js'
import { choiceHTML, summary } from '../src/gear-ui.js'
const fresh = (extra = {}) => {
  let r = new Run({ survival: true, empty: true, seed: 1, ...extra })
  r.nextTraffic = r.s.next = Infinity
  return r
}
const drive = (t) => ({ turn: Math.sign(Math.sin(1.7 * t)), hand: t % 2.4 < 0.86 })
function kit(r, ...keys) {
  for (let key of keys) {
    r.s.options = [key]
    assert.ok(r.s.choose(0))
  }
}
function noTow(r) {
  assert.equal(r.v, null)
  assert.equal(r.rope.length, 0)
  assert.ok(!r.cable && !r.hooks.length && !r.snag)
  assert.equal(
    r.bodies.some((b) => b.type === 'vault'),
    false,
  )
  assert.equal(r.strain + r.surge + r.tension + Math.abs(r.lateralPull), 0)
  assert.equal(r.s.vaultPicked, 0)
}
function cop(r, x, z) {
  return r.s.unit(r.spawn('cop', x, z, 0, 0), 'patrol')
}
test('every rig and garage model starts solo and steering is independent of the selected reward', () => {
  for (let rig = 0; rig < rigs.length; rig++) {
    let reference
    for (let vault = 0; vault < 3; vault++) {
      const r = fresh({ rig, vault })
      noTow(r)
      assert.equal(r.s.rank.vault, 0)
      for (let i = 0; i < 400; i++) r.step(drive(r.time))
      noTow(r)
      let state = [r.p.x, r.p.z, r.p.vx, r.p.vz, r.p.a, r.p.omega, r.speed]
      if (reference) assert.deepEqual(state, reference)
      reference = state
      const classic = new Run({ rig, vault })
      assert.equal(classic.v.m, vaults[vault].mass)
      assert.equal(classic.rope.length, LINKS + 1)
      assert.ok(!classic.s)
    }
  }
})
test('an empty hitch cannot smash a prop, wreck a vehicle, tag XP or fire from the old load position', () => {
  const r = fresh()
  const ghost = { x: 0, z: 2 + 2.34 + 8 + 1.43 }
  let b = cop(r, 0, ghost.z)
  const pole = { type: 'pole', x: 0, z: 8, w: 0.3, d: 0.3, a: 0, im: 0, ii: 0, vx: 0, vz: 0, omega: 0 }
  const tile = r.tiles.get('0,1')
  tile.items.push(pole)
  r.opts.empty = false
  r.step({})
  noTow(r)
  assert.ok(!b.dead && !pole.dead && !r.kills && !r.score)
  r.s.drop(ghost, 7)
  for (let i = 0; i < 90; i++) r.s.gather(H)
  assert.equal(r.s.picked, 0)
  r.s.at.wire = 0
  r.s.after(H, 0)
  const arc = r.s.effects.find((e) => e.kind === 'arc')
  assert.deepEqual([arc.x, arc.z], [r.p.x, r.p.z])
  assert.ok(b.dead)
  noTow(r)
})
test('solo movement has no hitch drag and keeps more speed through the same slide', () => {
  const a = fresh(),
    b = fresh()
  kit(b, 'vault')
  for (let i = 0; i < 240; i++) {
    let input = i >= 100 && i < 172 ? { turn: 1, hand: true } : {}
    a.step(input)
    b.step(input)
  }
  noTow(a)
  console.log('Speed after identical charge and release, m/s', { solo: a.speed, tow: b.speed })
  assert.ok(a.speed > b.speed + 3 && b.strain > 0.3 && b.tension > 1000)
})
test('offer at 2, 4 and 7, three distinct choices, then never again once taken', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const r = fresh({ seed, vault: seed % 3 }),
      s = r.s
    for (let level = 2; level < 17; level++) {
      s.level = level
      s.draft()
      assert.equal(new Set(s.options).size, 3)
      assert.equal(s.options.length, 3)
      assert.equal(s.options.includes('vault'), [2, 4, 7].includes(level))
      if (level === 2) assert.ok(choiceHTML(s).includes(r.load.name.toUpperCase()))
      s.choose(level === 7 ? 0 : 1)
    }
    assert.ok(r.v && s.rank.vault === 1)
    assert.equal(r.bodies.filter((b) => b.type === 'vault').length, 1)
    assert.ok(summary(r, true).includes(r.load.name))
  }
})
test('choosing the garage reward in a loaded slide preserves both velocities, heading, progress and load inertia', () => {
  for (let vault = 0; vault < 3; vault++) {
    let r = fresh({ vault })
    for (let i = 0; i < 64; i++) r.step({ turn: 1, hand: true })
    let s = r.s
    s.level = 4
    s.xp = 13
    s.bolts = 6
    s.draft()
    const state = () => [
      r.time,
      r.score,
      r.speed,
      r.charge,
      r.drift,
      r.boost,
      { ...r.p },
      s.level,
      s.xp,
      s.bolts,
      s.picked,
      s.tick,
    ]
    const snapshot = state()
    s.choose(0)
    assert.deepEqual(state(), snapshot)
    assert.deepEqual([r.v.vx, r.v.vz], [r.p.vx, r.p.vz])
    assert.equal(r.v.m, r.load.mass)
    assert.equal(r.v.ii, new Run({ vault }).v.ii)
    assert.equal(r.bodies[1], r.v)
    assert.ok(r.rope.length === 15 && !r.tension)
    assert.equal(r.events.filter((e) => e.type === 'attached').length, 1)
    let pos = { ...r.p }
    r.step({ turn: 1, hand: true })
    assert.ok(Math.hypot(r.p.x - pos.x, r.p.z - pos.z) < 0.32)
    assert.equal(r.kills, 0)
    assert.equal(r.tension, 0)
  }
})
test('occupied landing zones delay deployment without moving or hitting other bodies', () => {
  let r = fresh(),
    blocker = cop(r, 0, 10)
  blocker.w = 25
  blocker.d = 25
  let before = { ...blocker }
  kit(r, 'vault')
  assert.ok(r.docking)
  noTow(r)
  assert.deepEqual(blocker, before)
  assert.equal(r.score, 0)
  r.bodies.pop()
  for (let i = 0; i < 12; i++) r.step({})
  assert.ok(r.v && !r.docking && r.v.m === 1760 && !r.kills)
})
test('solo evolutions have real car-centered damage and transfer to the load on acquisition', () => {
  const r = fresh(),
    s = r.s
  kit(r, 'wire', 'wire', 'coil', 'saw', 'saw', 'saw', 'mag', 'quake', 'quake', 'quake', 'armor')
  let near = cop(r, -4.38, r.p.z)
  let old = cop(r, 0, r.p.z + 12)
  s.after(H, 0)
  assert.ok(near.dead && !old.dead)
  assert.equal(s.blades.length, 6)
  assert.ok(s.blades.every((q) => Math.hypot(q.x - r.p.x, q.z - r.p.z) < 7))
  r.emit('boost')
  s.after(H, 0)
  assert.equal(s.effects.filter((e) => e.kind === 'pulse' && e.x === r.p.x && e.z === r.p.z).length, 2)
  assert.ok(old.dead)
  noTow(r)
  kit(r, 'vault')
  s.after(H, 0)
  assert.ok(
    s.blades.slice(3).every((q) => Math.abs(Math.hypot(q.x - r.v.x, q.z - r.v.z) - 6.65) < 0.001),
  )
})
test('late acquisition still enables genuine multi-post contacts, physical KOs and secondary pickups', () => {
  let wraps = 0,
    physical = 0,
    remote = 0
  for (let [car, vault] of [
    [0, 2],
    [2, 0],
    [1, 1],
  ]) {
    let r = new Run({ survival: true, seed: 1, car, vault })
    for (let i = 0; i < 3000 && !r.over; i++) {
      r.step(drive(r.time))
      if (r.s.options) r.s.choose(r.s.options.includes('vault') ? 0 : 1)
      if (r.v) {
        wraps = Math.max(wraps, r.hooks.filter((h) => h.hooked && h.force > 0).length)
        physical += r.events.filter((e) => e.type === 'pay' && e.label === 'TAKEDOWN').length
        assert.ok(Number.isFinite(r.v.x + r.v.z + r.v.omega))
      }
      r.events = []
    }
    remote += r.s.vaultPicked
  }
  console.log('Post-pick maximum loaded wraps, physical takedowns and remote pickups', {
    wraps,
    physical,
    remote,
  })
  assert.ok(wraps >= 2 && physical > 0 && remote > 0)
})
test('the boss is beatable with no vault, no wraps and only car pickups', () => {
  let wins = 0
  for (let seed of [1, 3]) {
    let r = new Run({ survival: true, seed }),
      s = r.s
    while (!r.over) {
      r.step(drive(r.time))
      if (s.options) {
        let k = 'saw mag shield quake armor wire repair coil tank fire patch parts stash'
          .split(' ')
          .find((x) => s.options.includes(x))
        assert.ok(k)
        s.choose(s.options.indexOf(k))
      }
      if (s.tick % 30 === 0) noTow(r)
      r.events = []
    }
    noTow(r)
    console.log('Solo', seed, r.time, s.level, s.win, r.hp, s.picked)
    if (s.win) wins++
  }
  assert.ok(wins)
})
