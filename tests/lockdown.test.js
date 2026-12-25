import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, H } from '../src/sim.js'
import { LIMIT, BOSS, gear, keys, eligible, rigs, bankRun, buyRig } from '../src/lockdown.js'
const stock = (seed = 1, empty = true) => new Run({ survival: true, seed, empty })
const pilot = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
const plan = 'vault saw mag shield quake armor wire repair coil tank fire patch parts stash'.split(' ')
function pick(s, order = plan) {
  let k = order.find((key) => s.options.includes(key))
  assert.equal(new Set(s.options).size, 3)
  assert.equal(s.options.length, 3)
  assert.ok(s.options.every((x) => s.rank[x] < gear[x].max))
  assert.ok(s.choose(s.options.indexOf(k)))
  return k
}
function install(s, ...list) {
  for (let key of list) {
    s.options = [key]
    assert.ok(s.choose(0))
  }
}
function unit(r, x, z, role = 'patrol') {
  return r.s.unit(r.spawn('cop', x, z, 0, 0, role === 'boss' || role === 'elite'), role)
}
test('opening attack, solo eligibility, first pickup and protected choice freeze', () => {
  const drafts = new Set()
  for (let seed = 1; seed <= 12; seed++) {
    let r = stock(seed, false),
      s = r.s,
      wrap = false,
      arc = false
    while (!s.options && r.time < 12) {
      r.step(pilot(r.time))
      if (r.events.some((e) => e.type === 'zap')) arc = true
      if (r.hooks.length >= 2) wrap = true
      r.events = []
    }
    assert.ok(arc && s.picked && r.time < 7)
    assert.ok(!wrap && !r.v && !r.rope.length && s.options[0] === 'vault')
    assert.equal(s.level, 2)
    const fingerprint = () => [
      r.time,
      r.p.x,
      r.v?.z,
      s.tick,
      r.debris.length,
      r.kills,
      r.hp,
      r.score,
      s.loot.length,
      s.options.join(),
      s.remaining,
      s.xp,
    ]
    const before = fingerprint()
    drafts.add(s.options.join())
    for (let i = 0; i < 1000; i++) r.step(pilot(r.time))
    assert.deepEqual(fingerprint(), before)
    assert.equal(s.choose(3), false)
    let k = pick(s)
    assert.ok(s.rank[k] >= 1)
    assert.equal(s.choose(0), false)
    r.step(pilot(r.time))
    assert.ok(r.time > before[0])
  }
  assert.ok(drafts.size >= 4)
})
test('loot attracts to both endpoints, far drops wait, gold repairs and vacuums', () => {
  let r = stock(),
    s = r.s
  install(s, 'vault')
  s.level = 3
  s.need = 100
  s.drop(r.p, 4)
  s.drop(r.v, 7)
  s.drop({ x: 23, z: 0 }, 8)
  for (let i = 0; i < 120; i++) s.gather(H)
  assert.deepEqual([s.xp, s.loot.length, s.picked, s.vaultPicked], [11, 1, 2, 1])
  r.hp = 21
  s.drop(r.v, 32, true)
  for (let i = 0; i < 120; i++) s.gather(H)
  assert.deepEqual([s.xp, s.loot.length, r.hp], [51, 0, 47])
  for (let i = 0; i < 350; i++) s.drop(r.p, 1)
  assert.equal(s.loot.length, 180)
})
test('Flywheel evolves in either order and hits near the vault with the second orbit', () => {
  for (let order of [
    ['mag', 'saw', 'saw', 'saw'],
    ['saw', 'saw', 'saw', 'mag'],
  ]) {
    let r = stock(),
      s = r.s
    install(s, 'vault', ...order.slice(0, 3))
    assert.ok(!eligible(s, 'saw'))
    install(s, order[3])
    assert.ok(eligible(s, 'saw'))
    let b = unit(r, r.v.x + 6.65, r.v.z)
    s.after(H, 0)
    assert.ok(b.dead)
    assert.deepEqual([s.blades.length, s.autoKills, s.evolutions.length], [6, 1, 1])
    install(s, 'saw')
    s.after(H, 0)
    assert.equal(s.blades.length, 8)
    assert.equal(s.evolutions.length, 1)
  }
})
test('Firestorm starts on straight roads, Gridlock damages along the cable and Fault Line adds a pulse', () => {
  let r = stock(),
    s = r.s
  install(s, 'fire', 'fire', 'fire')
  s.after(H, 0)
  assert.equal(s.trail.length, 0)
  install(s, 'tank')
  let target = unit(r, r.p.x, r.p.z + 2)
  s.after(H, 0)
  assert.equal(s.trail.length, 1)
  assert.ok(target.dead)
  r = stock()
  s = r.s
  install(s, 'vault', 'coil', 'wire', 'wire')
  let link = r.rope[7]
  target = unit(r, link.x, link.z)
  s.after(H, 0)
  assert.ok(target.dead && r.events.some((e) => e.label === 'GRIDLOCK'))
  r = stock()
  s = r.s
  install(s, 'vault', 'quake', 'quake', 'quake', 'armor')
  r.emit('boost')
  target = unit(r, r.p.x, r.p.z - 9)
  s.after(H, 0)
  assert.ok(target.dead && s.effects.filter((f) => f.kind === 'pulse').length === 2)
  assert.ok(s.at.quake > 0)
})
test('defensive mod consumes a charge, recharge and boost timers scale with gear', () => {
  let r = stock(),
    s = r.s
  r.time = 3
  install(s, 'shield', 'armor', 'coil', 'tank')
  r.damageTime = 0
  let hp = r.hp
  r.hurt(16, 'Ram by police')
  assert.equal(r.hp, hp)
  assert.ok(!s.guard)
  assert.ok(Math.abs(s.at.guard - 3 - 21 * 0.88) < 0.001)
  r.damageTime = 0
  r.hurt(16, 'Ram by police')
  assert.ok(r.hp < hp)
  r.boost = 0.6
  r.emit('boost')
  s.after(H, 0)
  assert.equal(r.boost, 0.75)
})
test('captains drop a single cache, interceptors wind up, barrage has warning time and deadline is hard', () => {
  let r = stock(),
    s = r.s
  let leader = unit(r, 12, 0, 'elite')
  s.harm(leader, 100, r.p, 'LIVE WIRE')
  s.harm(leader, 100, r.p, 'LIVE WIRE')
  assert.deepEqual([s.elites, s.loot.length, s.loot[0].gold, s.bolts], [1, 1, true, 4])
  let dash = unit(r, 15, 0, 'interceptor')
  r.time = dash.attack
  assert.ok(s.steer(dash) && dash.wind)
  assert.ok(Math.hypot(dash.vx, dash.vz) < 4)
  r.time = dash.wind + 0.001
  s.steer(dash)
  assert.ok(dash.dash && Math.hypot(dash.vx, dash.vz) > 30)
  r = stock()
  s = r.s
  r.time = BOSS
  s.tick = BOSS * 120 - 1
  s.before()
  assert.equal(s.boss.maxShell, 190)
  r.time = s.boss.attack
  s.before()
  assert.equal(s.zones.length, 3)
  assert.ok(s.zones.every((z) => z.end - r.time >= 1.37))
  s.tick = LIMIT * 120
  s.after(H, 0)
  assert.ok(r.over && !s.win)
  assert.equal(r.cause, 'Lockdown sealed')
})
test('overflow draft remains distinct and correctly pays bonus cash', () => {
  let r = stock(),
    s = r.s
  for (let k of keys) if (isFinite(gear[k].max)) s.rank[k] = gear[k].max
  s.level = 40
  s.draft()
  assert.deepEqual(s.options, ['patch', 'stash', 'parts'])
  s.choose(1)
  assert.equal(r.score, 2000)
})
test('idle steering loses, unfinished runs forfeit, bolt purchases persist separately from run gear and Classic', () => {
  let r = stock(1, false),
    s = r.s
  let save = {
    owned: [0],
    rig: 0,
    total: 100,
    best: 10,
    sBest: 0,
    runs: 0,
    wins: 0,
    highest: 1,
    bolts: 12,
  }
  assert.ok(!bankRun(save, r))
  while (!r.over && r.time < 100) {
    r.step()
    if (s.options) pick(s)
    r.events = []
  }
  assert.ok(r.over && !s.win)
  assert.ok(bankRun(save, r))
  assert.ok(!bankRun(save, r))
  assert.equal(save.best, 10)
  assert.equal(save.total, 100 + r.score)
  assert.equal(save.runs, 1)
  assert.ok(!buyRig(save, 4))
  assert.ok(buyRig(save, 1) && buyRig(save, 0) && buyRig(save, 1))
  assert.equal(save.bolts, s.bolts)
  let next = new Run({ ...save, survival: true }),
    classic = new Run({ ...save })
  assert.equal(next.s.level, 1)
  assert.equal(next.s.rank.fire, 1)
  assert.equal(next.s.rank.saw, 0)
  assert.equal(next.s.xp, 0)
  assert.equal(next.hp, 100)
  assert.ok(!classic.s && classic.hp === 100)
  for (let rig = 0; rig < rigs.length; rig++) {
    let load = new Run({ survival: true, rig })
    assert.ok(load.s.rank[rigs[rig].key] >= 1)
  }
})
test('complete stock pursuit with steering and drafted gear reaches the boss under pressure and extracts', () => {
  let wins = 0
  for (let seed of [1, 2]) {
    let r = stock(seed, false),
      s = r.s,
      peak = 0,
      dmg = 0,
      late = 0,
      tookBoss = 0,
      old = 112,
      first = 0
    const waves = new Set()
    for (let i = 0; i <= 36000 && !r.over; i++) {
      r.step(pilot(r.time))
      waves.add(s.wave)
      if (s.options) {
        first ||= r.time
        pick(s)
      }
      peak = Math.max(peak, r.bodies.length)
      if (s.wave >= 3) {
        dmg += Math.max(0, old - r.hp)
        late = Math.max(late, r.bodies.length)
      }
      if (s.boss && !s.boss.dead && s.boss.shell < 190) tookBoss++
      old = r.hp
      assert.ok(r.debris.length <= 160 && s.loot.length <= 180 && s.effects.length <= 100)
      assert.ok(Number.isFinite((r.v?.x || 0) + r.p.z + r.p.omega))
      r.events = []
    }
    console.log({
      seed,
      first,
      win: s.win,
      seconds: r.time,
      level: s.level,
      hp: r.hp,
      kills: r.kills,
      bolts: s.bolts,
      cash: r.score,
      elite: s.elites,
      peak,
      late,
      dmg,
      pickups: s.picked,
      vault: s.vaultPicked,
      evolved: s.evolutions,
    })
    assert.ok(r.over && s.level >= 12 && peak < 38)
    if (s.win) {
      wins++
      assert.ok(s.boss.dead && tookBoss > 120 && waves.size === 5 && r.time >= BOSS && r.time < LIMIT)
      assert.ok(
        late >= 12 &&
          dmg > 50 &&
          s.level >= 18 &&
          s.picked > 300 &&
          s.vaultPicked > 100 &&
          s.evolutions.length >= 1,
      )
      assert.ok(s.bolts >= rigs[1].cost)
    }
  }
  assert.ok(wins >= 1)
})
test('all 27 legacy garage combinations earn draft choices in Lockdown', () => {
  let slow = 0,
    early = Infinity
  for (let car of [0, 1, 2])
    for (let vault of [0, 1, 2])
      for (let city of [0, 1, 2]) {
        const r = new Run({ survival: true, seed: 1, car, vault, city })
        while (!r.over && !r.s.options && r.time < 20) {
          r.step(pilot(r.time))
          r.events = []
        }
        early = Math.min(early, r.time)
        slow = Math.max(slow, r.time)
        assert.ok(r.s.options && r.s.picked > 0)
        assert.equal(r.s.level, 2)
      }
  console.log('Earliest and latest opening draft for 27 loadouts', early, slow)
})
test('two repair evolutions reward a charged drift and a streak separately', () => {
  let r = stock(),
    s = r.s
  install(s, 'fire', 'fire', 'fire', 'tank', 'wire', 'wire', 'coil')
  r.hp = 30
  r.boost = 0.63
  r.emit('boost')
  s.after(H, 0)
  assert.equal(r.hp, 32)
  for (let i = 1; i <= 12; i++) {
    const target = unit(r, 0, 14 + i)
    s.harm(target, 10, r.p, 'GRIDLOCK')
    assert.equal(r.hp, i === 12 ? 33 : 32)
  }
})
