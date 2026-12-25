import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, cars, H } from '../src/sim.js'
import { loadFleet, purchase, collect, nextCar } from '../src/fleet.js'
import { gear, bankRun } from '../src/lockdown.js'
import { specSheet } from '../src/showroom.js'
import { choiceHTML, nextStat } from '../src/gear-ui.js'

const inputs = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
function solo(car = 0) {
  const r = new Run({ empty: true, survival: true, car })
  r.nextTraffic = r.s.next = Infinity
  return r
}
function equip(r, ...keys) {
  r.s.level = 6
  for (let key of keys) {
    r.s.options = [key]
    assert.ok(r.s.choose(0))
  }
}
test('legacy cash ownership migrates once, keeping garage selection and rig purchases', () => {
  for (let [total, car, expected] of [
    [0, 0, [0]],
    [12499, 1, [0]],
    [12500, 1, [0, 1]],
    [97999, 2, [0, 1]],
    [98000, 2, [0, 1, 2]],
  ]) {
    const s = { total, car, rig: 3, owned: [0, 3], city: 1, bolts: 90, vault: 1 }
    loadFleet(s)
    assert.deepEqual(s.garageCars, expected)
    assert.equal(s.car, expected.includes(car) ? car : 0)
    s.total = 1e6
    loadFleet(s)
    assert.deepEqual(s.garageCars, expected)
    assert.deepEqual([s.rig, s.owned, s.city, s.bolts, s.vault], [3, [0, 3], 1, 90, 1])
  }
})
test('affordability, independent purchases, reload and repeated attempts cannot double-charge', () => {
  let save = { coins: 59 }
  loadFleet(save)
  assert.equal(nextCar(save), cars[1])
  for (let index of [1, -1, 0, 0.5, '1', 8, 2]) assert.equal(purchase(save, index), false)
  assert.equal(save.coins, 59)
  save.coins = cars.reduce((v, c) => v + c.price, 0)
  for (let index of [4, 2, 1, 3]) {
    let pre = save.coins
    assert.ok(purchase(save, index))
    save = JSON.parse(JSON.stringify({ ...save, car: index }))
    loadFleet(save)
    assert.equal(save.car, index)
    assert.ok(!purchase(save, index))
    assert.equal(save.coins, pre - cars[index].price)
  }
  assert.equal(save.coins, 0)
  assert.equal(nextCar(save), undefined)
})
test('both vaults and the driver attract coins independently. No credit for an uncollected drop or a frozen level', () => {
  const r = solo()
  equip(r, 'vault', 'reach', 'ballast', 'twin')
  Object.assign(r.v, { x: -12, z: 0 })
  Object.assign(r.second.v, { x: 12, z: 0 })
  for (const [x, n] of [
    [0, 1],
    [-12, 2],
    [12, 5],
    [25, 8],
  ])
    r.gold.drop(x, 0, n)
  r.s.options = ['mag']
  for (let i = 0; i < 40; i++) r.step()
  assert.equal(r.coins, 0)
  for (let i = 0; i < 40; i++) r.gold.step(r, H, 0)
  assert.equal(r.coins, 8)
  assert.equal(r.gold.items.length, 1)
  let s = { coins: 2, best: 0, total: 0 }
  assert.equal(collect(s, r), 8)
  assert.equal(collect(s, r), 0)
  assert.equal(s.coins, 10)
  const classic = new Run()
  classic.coins = 8
  collect(s, classic)
  classic.over = true
  assert.ok(bankRun(s, classic))
  assert.ok(!bankRun(s, classic))
  assert.equal(s.coins, 18)
})
test('Vacuum increases the actual coin radius. A spent trail stays empty, and the item cap holds', () => {
  const r = solo()
  r.gold.drop(r.p.x + 7, r.p.z)
  for (let i = 0; i < 50; i++) r.gold.step(r, H, 0)
  assert.equal(r.coins, 0)
  equip(r, 'mag')
  for (let i = 0; i < 50; i++) r.gold.step(r, H, 0)
  assert.equal(r.coins, 1)
  r.gold.lanesNear(r.p)
  assert.ok(r.gold.items.length)
  r.gold.items.length = 0
  r.gold.lanesNear(r.p)
  assert.equal(r.gold.items.length, 0)
  for (let i = 0; i < 400; i++) r.gold.drop(i, i, 1)
  assert.equal(r.gold.items.length, 96)
})
test('each garage spec maps to a measured driving difference in both modes', () => {
  let table = []
  for (let [car, c] of cars.entries()) {
    const r = solo(car),
      classic = new Run({ car })
    assert.equal(r.hp, c.hull + 12)
    assert.equal(classic.hp, c.hull)
    assert.equal(r.p.m, c.mass)
    const stats = specSheet(car, 0)
    assert.ok(stats.includes(Math.round(c.speed * 3.6) + ' km/h'))
    assert.equal((stats.match(/class="bar"/g) || []).length, 6)
    for (let i = 0; i < 600; i++) r.drive({})
    assert.ok(Math.abs(r.speed - c.speed) < 0.01)
    const speed = r.speed
    r.p.vx = 0
    r.p.vz = -5
    r.drive({})
    assert.ok(Math.abs((-r.p.vz - 5) / H - 26 * c.thrust) < 0.001)
    r.p.vx = 3
    r.p.vz = -20
    r.drive({})
    assert.ok(Math.abs((3 - r.p.vx) / H - 3 * 6.7 * c.grip) < 0.001)
    r.steer = 1
    r.p.vx = 0
    r.p.vz = -20
    r.drive({ turn: 1 })
    assert.ok(Math.abs(r.p.omega - 1.5 * 1.02 * c.turn * 0.15) < 0.001)
    r.charge = 1.25
    r.drive({})
    assert.ok(Math.abs(r.boost + H - 0.8975 * c.boost) < 0.0001)
    table.push([c.name, speed.toFixed(1), r.hp, r.boost.toFixed(2)])
  }
  console.log('Car, cruise m/s, Stock hull, charged boost after one step', table)
})
test('all mod cards show numbers from the current car, rig, load and cooldown settings', () => {
  const r = solo(3)
  const s = r.s
  for (let k in gear) {
    s.options = [k]
    const html = choiceHTML(s)
    assert.match(html, /nextStat/)
    assert.doesNotMatch(html, /undefined|NaN/)
  }
  equip(r, 'coil', 'coil')
  assert.equal(nextStat(s, 'quake')[1], '2.47 s')
  assert.equal(nextStat(s, 'armor')[1], '97 → 117')
  assert.equal(nextStat(s, 'tank')[1], '1.3 → 1.63 s')
  equip(r, 'vault', 'reach', 'ballast')
  assert.equal(nextStat(s, 'twin')[1], '6.2 m · 1380 kg')
})
test('all 45 car, vault and city combinations earn a draft, see coin trails and support a double swing', () => {
  for (let car = 0; car < cars.length; car++)
    for (let vault = 0; vault < 3; vault++)
      for (let city = 0; city < 3; city++) {
        const r = new Run({ seed: 1, car, vault, city, survival: true })
        while (!r.s.options && !r.over && r.time < 12) r.step(inputs(r.time))
        assert.ok(r.s.options && r.coins > 0, cars[car].name)
        equip(r, 'vault', 'reach', 'ballast', 'twin')
        for (let i = 0; i < 600 && !r.over; i++) {
          if (r.s.options) r.s.choose(0)
          r.step(inputs(r.time))
        }
        assert.equal(r.tows.length, 2)
        for (let t of r.tows) assert.ok(Number.isFinite(t.v.x + t.v.z + t.tension))
      }
})
test('stock runs in both modes pay enough to afford the Switchback through pickups alone', () => {
  for (let survival of [true, false]) {
    const r = new Run({ survival, seed: 2 })
    let wallet = {}
    loadFleet(wallet)
    while (!r.over && r.time < 90 && wallet.coins < cars[1].price) {
      r.events.length = 0
      if (r.s?.options) r.s.choose(0)
      r.step(inputs(r.time))
      collect(wallet, r)
    }
    console.log(
      survival ? 'Lockdown' : 'Classic',
      'First car affordable',
      r.time.toFixed(2),
      wallet.coins,
    )
    assert.ok(purchase(wallet, 1))
    assert.equal(wallet.coins, r.coins - cars[1].price)
  }
})
