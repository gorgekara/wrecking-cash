import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, H, vaults, LINKS } from '../src/sim.js'
import { gear, innerLength, innerMass } from '../src/lockdown.js'
import { choiceHTML, summary } from '../src/gear-ui.js'
function empty(vault = 0, car = 0) {
  const r = new Run({ survival: true, vault, car, empty: true, seed: 1 })
  r.nextTraffic = r.s.next = Infinity
  r.s.level = 6
  return r
}
const base = ['vault', 'reach', 'ballast']
function equip(r, ...mods) {
  for (const key of mods) {
    r.s.options = [key]
    assert.ok(r.s.choose(0), key)
  }
}
const pose = (b) => [b.x, b.z, b.vx, b.vz, b.a, b.omega]
const steer = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
test('solo gate, first available twin at level 6, decline, reoffer, caps and no duplicates', () => {
  for (let seed = 1; seed <= 16; seed++) {
    let r = new Run({ survival: true, seed }),
      s = r.s
    for (let level = 2; level <= 26; level++) {
      s.level = level
      s.draft()
      assert.equal(s.options.length, 3)
      assert.equal(new Set(s.options).size, 3)
      assert.ok(s.options.every((k) => s.rank[k] < gear[k].max))
      if (level <= 5) assert.equal(s.options[0], base[level - 2] || 'reach')
      assert.equal(s.options.includes('twin'), [6, 9].includes(level))
      if (level === 6) assert.match(choiceHTML(s), /DOUBLE TOW/)
      if (level === 4) assert.match(choiceHTML(s), /2,160 kg/)
      s.choose(level === 6 ? 1 : 0)
    }
    assert.equal(r.tows.length, 2)
    assert.deepEqual([s.rank.reach, s.rank.ballast, s.rank.twin], [3, 3, 1])
    assert.match(summary(r, true), /2,960 kg/)
    let solo = empty()
    for (let level = 2; level <= 32; level++) {
      solo.s.level = level
      solo.s.draft()
      assert.ok(!solo.s.options.some((k) => gear[k].tow && k !== 'vault'))
      solo.s.choose(1)
    }
    assert.ok(!solo.v && !solo.second && !solo.tows.length)
  }
})
test('late build needs both parts and level 6. Earlier picks can be skipped', () => {
  let r = empty()
  for (const k of ['reach', 'ballast', 'twin']) {
    r.s.options = [k]
    assert.ok(!r.s.choose(0))
  }
  equip(r, 'vault')
  r.s.draft()
  assert.equal(r.s.options[0], 'ballast')
  r.s.choose(0)
  r.s.level++
  r.s.draft()
  assert.equal(r.s.options[0], 'reach')
  r.s.choose(0)
  r.s.level++
  r.s.draft()
  assert.equal(r.s.options[0], 'twin')
  let u = empty()
  equip(u, ...base)
  u.s.level = 5
  u.s.options = ['twin']
  assert.ok(!u.s.choose(0))
})
test('live upgrades keep pose, momentum direction and scores, add material links and inertia, and never edit garage data', () => {
  for (let i = 0; i < 3; i++) {
    const original = { ...vaults[i] },
      r = empty(i)
    equip(r, 'vault')
    for (let j = 0; j < 210; j++) r.step(steer(r.time))
    const snapshot = () => [...pose(r.p), ...pose(r.v), r.time, r.s.xp, r.score, r.dist]
    let before = snapshot(),
      ii = r.v.ii
    equip(r, 'reach', 'ballast', 'twin')
    assert.deepEqual(snapshot(), before)
    assert.equal(r.v.m, original.mass + 400)
    assert.ok(r.v.ii < ii && Math.abs(r.v.ii * r.v.m - ii * original.mass) < 1e-10)
    assert.deepEqual([r.second.v.vx, r.second.v.vz], [r.p.vx, r.p.vz])
    const other = pose(r.second.v)
    equip(r, 'reach', 'reach', 'ballast', 'ballast')
    assert.deepEqual(pose(r.second.v), other)
    assert.deepEqual(snapshot(), before)
    assert.equal(r.load.len, original.len + 4.5)
    assert.equal(r.second.load.len, innerLength(r.load.len))
    assert.equal(r.second.v.m, innerMass(original.mass + 1200))
    assert.equal(r.rope.length - 1, 23)
    assert.equal(r.second.rope.length - 1, 16)
    assert.deepEqual(vaults[i], original)
    let classic = new Run({ vault: i }),
      next = empty(i)
    assert.equal(classic.tows.length, 1)
    assert.equal(classic.rope.length - 1, LINKS)
    assert.deepEqual(classic.load, original)
    assert.deepEqual(next.load, original)
    assert.ok(!next.v && !next.second && !next.s.rank.reach && !next.s.rank.ballast)
  }
})
test('clearance interlock defers the inner body alone and permits later upgrades', () => {
  let r = empty()
  equip(r, ...base)
  let obstacle = r.spawn('cop', 0, 10, 0, 0)
  obstacle.w = obstacle.d = 22
  const first = r.v
  equip(r, 'twin', 'ballast')
  assert.ok(r.second.docking && !r.second.v && !r.second.rope.length && r.tows.length === 1)
  obstacle.dead = true
  for (let i = 0; i < 12; i++) r.step({})
  assert.ok(r.second.v && r.second.v.m === innerMass(r.v.m) && r.v === first)
  assert.equal(r.tows.length, 2)
  assert.equal(r.kills, 0)
})
test('longer physical sweep, less recoil with ballast and a stronger direct hit', () => {
  function sample(...mods) {
    const r = empty()
    equip(r, 'vault', ...mods)
    let reach = 0
    for (let i = 0; i < 550; i++) {
      r.step(i >= 120 && i < 200 ? { turn: 1, hand: true } : {})
      reach = Math.max(reach, Math.hypot(r.v.x - r.p.x, r.v.z - r.p.z))
    }
    const b = r.v
    Object.assign(b, { x: 10, z: 20, a: 0, omega: 0, vx: 28, vz: 0 })
    const target = r.spawn('cop', 12.4, 20, 0, 0)
    r.crash(b, target)
    return { reach, hit: r.events.find((e) => e.type === 'wreck').power, vx: b.vx }
  }
  let stock = sample(),
    long = sample('reach', 'reach', 'reach'),
    heavy = sample('ballast', 'ballast', 'ballast')
  console.log('Sweep radius and impact power on a stationary patrol', { stock, long, heavy })
  assert.ok(long.reach > stock.reach + 4)
  assert.ok(heavy.hit > stock.hit * 1.25 && heavy.vx > stock.vx)
})
test('each vault can hit, repair only on a second police KO, and collect XP only once', () => {
  let r = empty()
  equip(r, ...base, 'twin')
  r.hp = 55
  for (const [i, tow] of r.tows.entries()) {
    let b = tow.v
    Object.assign(b, { x: i === 0 ? -12 : 12, z: 0, a: 0, omega: 0, vx: 25, vz: 0 })
    let cop = r.spawn('cop', b.x + 2, 0, 0, 0)
    r.crash(b, cop)
    r.crash(b, cop)
    assert.ok(cop.dead)
    assert.equal(r.hp, 55 + i)
    assert.equal(r.kills, i + 1)
    r.s.drop(b, 3)
  }
  for (let i = 0; i < 40; i++) r.s.gather(H)
  assert.deepEqual([r.s.picked, r.s.vaultPicked, r.s.secondPicked], [4, 4, 2])
  assert.deepEqual([r.s.outerKOs, r.s.innerKOs, r.s.pairKOs], [1, 1, 2])
})
test('inner chain conducts, both vaults pulse and each carries evolved blades', () => {
  const r = empty()
  equip(
    r,
    ...base,
    'twin',
    'wire',
    'wire',
    'coil',
    'quake',
    'quake',
    'quake',
    'armor',
    'saw',
    'saw',
    'saw',
    'saw',
    'mag',
  )
  r.s.at.wire = Infinity
  r.s.at.quake = 0
  r.s.tick = 4
  r.events = [{ type: 'boost' }]
  r.s.after(H, 0)
  assert.equal(r.s.blades.length, 12)
  assert.equal(r.s.effects.filter((f) => f.kind === 'pulse').length, 3)
  r.s.rank.saw = 0
  const q = r.second.rope.at(-2)
  assert.ok(Math.abs(q.x) > 2.5)
  const cop = r.s.unit(r.spawn('cop', q.x, q.z, 0, 0), 'patrol')
  r.s.after(H, r.events.length)
  assert.ok(cop.dead)
  assert.equal(r.s.pairKOs, 0)
})
test('nine full-weight pairings, repeated hard steering, stable independent lines and contacts', () => {
  let peak = 0,
    split = 0,
    loaded = [0, 0]
  for (let car = 0; car < 3; car++)
    for (let vault = 0; vault < 3; vault++) {
      const r = empty(vault, car)
      equip(r, ...base, 'twin', 'ballast', 'reach', 'ballast', 'reach')
      for (let i = 0; i < 3000; i++) {
        r.step(steer(r.time))
        for (const [i, tow] of r.tows.entries()) {
          const { rope, v, tension, load } = tow
          assert.ok(Number.isFinite(tension) && Number.isFinite(v.omega))
          if (tension > 1000) loaded[i]++
          const a = rope[0],
            b = rope.at(-1)
          peak = Math.max(peak, Math.hypot(a.x - b.x, a.z - b.z) - load.len)
        }
        const [a, b] = r.tows.map((t) => Math.atan2(t.v.x - r.p.x, t.v.z - r.p.z))
        if (Math.cos(a - b) < 0.5) split++
        assert.equal(r.tows.length, 2)
        r.events = []
      }
    }
  console.log(
    'Split over 60 degrees (ticks), both tension counts, peak extension (m)',
    split,
    loaded,
    peak,
  )
  assert.ok(split > 100 && loaded.every((n) => n > 300) && peak < 0.65)
})
test('normal stock run earns the pair, wraps both at once, and extracts', () => {
  const r = new Run({ seed: 1, survival: true }),
    s = r.s
  const plan =
    'vault twin reach ballast saw mag shield quake armor wire repair coil tank fire patch parts stash'.split(
      ' ',
    )
  let both = 0,
    at = 0,
    wraps = [0, 0],
    separation = 0,
    samples = 0
  while (!r.over) {
    r.step(steer(r.time))
    if (s.options) {
      const key = plan.find((k) => s.options.includes(k))
      assert.ok(key && s.choose(s.options.indexOf(key)))
    }
    if (r.second?.v) {
      at ||= r.time
      both += Number(!!r.snag && !!r.second.snag)
      for (const e of r.events) if (e.type === 'wrap') wraps[e.secondary ? 1 : 0]++
      separation += Math.hypot(r.v.x - r.second.v.x, r.v.z - r.second.v.z)
      samples++
    }
    r.events = []
  }
  console.log('Stock Lockdown', {
    at,
    both,
    wraps,
    meanSeparation: separation / samples,
    outer: s.outerKOs,
    inner: s.innerKOs,
    pickups: s.secondPicked,
    hp: r.hp,
    kills: r.kills,
    win: s.win,
    time: r.time,
  })
  assert.ok(s.win && at > 30 && at < 70 && both > 0 && wraps.every((n) => n > 0))
  assert.ok(s.outerKOs > 50 && s.innerKOs > 50 && s.secondPicked > 100)
})
test('vault bodies exchange momentum and release shared contacts without disturbing other anchors', () => {
  const r = empty()
  equip(r, ...base, 'twin')
  const b = r.v,
    u = r.second.v
  Object.assign(b, { x: 10, z: 1, a: 0, vx: 15, vz: 0 })
  Object.assign(u, { x: 12, z: 1, a: 0, vx: -8, vz: 0 })
  let momentum = b.vx * b.m + u.vx * u.m
  r.crash(b, u)
  assert.ok(b.vx < 15 && u.vx > -8 && !b.dead && !u.dead && !r.kills)
  assert.ok(Math.abs(b.vx * b.m + u.vx * u.m - momentum) < 0.001)
  let shared = { type: 'pole', x: 0, z: 9, style: 0 },
    a = { type: 'light', x: -1, z: 9 },
    c = { type: 'pole', x: 1, z: 9 }
  r.hooks.push({ pole: shared }, { pole: a })
  r.second.hooks.push({ pole: c }, { pole: shared })
  equip(r, 'reach')
  assert.deepEqual([r.hooks.length, r.second.hooks.length], [2, 2])
  r.breakProp(shared, r.p, 8, 0, 0, 9)
  assert.ok(shared.dead && r.snag.pole === a && r.second.snag.pole === c)
  assert.deepEqual([r.hooks.length, r.second.hooks.length], [1, 1])
})
