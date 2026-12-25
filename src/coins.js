// Coin trails belong to world coordinates. Revisiting or streaming in an
// intersection cannot refill a collected lane. The pursuit RNG is independent.
const { abs, hypot, round, min, max } = Math
export class Coins {
  constructor() {
    this.items = []
    this.lanes = new Set()
    this.scan = 0
    this.cops = 0
  }
  drop(x, z, value = 1, lane = false) {
    if (this.items.length >= 96) {
      const i = this.items.findIndex((c) => !c.chase && !c.lane)
      if (i === -1) return
      this.items.splice(i, 1)
    }
    this.items.push({ x, z, value, lane, age: 0, chase: false })
  }
  lanesNear(p) {
    let gx = round(p.x / 56),
      gz = round(p.z / 56)
    for (let i = gx - 1; i <= gx + 1; i++)
      for (let j = gz - 1; j <= gz + 1; j++) {
        for (let axis of [0, 1]) {
          const sign = (i * 13 + j * 7 + axis) & 1 ? 1 : -1
          const x = 56 * i + (axis ? 28 : sign * 3.5),
            z = 56 * j + (axis ? -sign * 3.5 : 28)
          if (abs(x - p.x) > 46 || abs(z - p.z) > 46) continue
          let id = i + '/' + j + '/' + axis
          if (this.lanes.has(id)) continue
          this.lanes.add(id)
          for (let n = -4; n <= 4; n += 4) this.drop(x + (axis ? n : 0), z + (axis ? 0 : n), 1, true)
        }
      }
  }
  step(r, dt, first) {
    if (r.over) return
    if (!r.opts.empty && (this.scan -= dt) <= 0) {
      this.scan = 0.32
      this.lanesNear(r.p)
    }
    for (let i = first; i < r.events.length; i++) {
      const e = r.events[i]
      if (e.type === 'wreck' && e.b.type === 'cop') {
        const b = e.b
        this.cops++
        if (!r.s || b.leader || b.heavy || this.cops % 3 === 1)
          this.drop(b.x + 1.25, b.z - 1, b.leader ? 15 : r.s ? (b.heavy ? 4 : 2) : 5)
      }
      if (e.type === 'collapse' && e.depth > 1) this.drop(e.o.x, e.o.z, min(6, e.depth))
    }
    let w = 0,
      gain = 0
    const radius = 6 + (r.s?.rank.mag || 0) * 1.5
    for (const f of this.items) {
      f.age += dt
      let target = r.p,
        d = hypot(target.x - f.x, target.z - f.z)
      for (const t of r.tows) {
        let e = hypot(t.v.x - f.x, t.v.z - f.z)
        if (e < d) {
          d = e
          target = t.v
        }
      }
      if (f.age > 0.12 && (f.chase || d < radius)) {
        f.chase = true
        if (d < 1.65) {
          gain += f.value
          continue
        }
        const k = min(1, (dt * max(46, d * 7)) / d)
        f.x += (target.x - f.x) * k
        f.z += (target.z - f.z) * k
      }
      if (d < 96 && (f.lane || f.age < 17)) this.items[w++] = f
    }
    this.items.length = w
    if (gain) {
      r.coins += gain
      r.emit('coin', { gain })
    }
  }
}
