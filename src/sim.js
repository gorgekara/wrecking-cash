import { cars } from './fleet.js'
import { Coins } from './coins.js'
import { couple } from './tangle.js'
import { ChaseCamera } from './camera.js'
import { entry, hidden } from './entry.js'
import { Lockdown, innerLength, innerMass } from './lockdown.js'
import { strike, advanceStructures, hitBuilding } from './structure.js'
import { advanceDebris, fracture } from './debris.js'
import { solvePost, detach } from './wrap.js'
// SI units. Positive yaw turns a car from north (-z) toward east (+x).
export const H = 1 / 120,
  BLOCK = 56,
  LINKS = 14,
  TAU = 2 * Math.PI
export { cars }
export const vaults = [
  {
    name: 'Federal',
    cost: 0,
    desc: 'Eight meters of chain. Punch through patrol cars.',
    mass: 1760,
    len: 8,
    r: 1.43,
    bounce: 0.24,
  },
  {
    name: 'The Meteor',
    cost: 6000,
    desc: 'Short chain. Heavy armored ram for close quarters.',
    mass: 2260,
    len: 6.8,
    r: 1.68,
    bounce: 0.14,
  },
  {
    name: 'Gold Reserve',
    cost: 54000,
    desc: 'Long reach and extra rebound for trick shots.',
    mass: 1320,
    len: 10,
    r: 1.49,
    bounce: 0.56,
  },
]
export const cities = [
  { name: 'Palm Heights', cost: 0, desc: 'Sunlit boulevards and the city police.' },
  { name: 'Port Aurora', cost: 22000, desc: 'Sunset at the docks. More traffic and heavy units.' },
  { name: 'Neon Mile', cost: 180000, desc: 'Midnight downtown. The pursuit starts at heat 3.' },
]
export const clamp = (n, l, h) => Math.max(l, Math.min(h, n)),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const rand = (seed) => () =>
  ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
const { sin, cos, hypot, abs, sign, min, max } = Math
export function body(type, x, z, a, w, d, m) {
  return {
    type,
    x,
    z,
    a,
    w,
    d,
    m,
    im: 1 / m,
    ii: 3 / (m * (w * w + d * d)),
    vx: 0,
    vz: 0,
    omega: 0,
    age: 0,
    dead: false,
    roll: 0,
    pitch: 0,
  }
}
export function at(b, l, f) {
  return { x: b.x + l * cos(b.a) + f * sin(b.a), z: b.z + l * sin(b.a) - f * cos(b.a) }
}
function kick(b, x, z, jx, jz) {
  b.vx += jx * b.im
  b.vz += jz * b.im
  b.omega += (x * jz - z * jx) * b.ii
}
export function tile(i, j, city) {
  const random = rand((i * 1792811) ^ (j * 1276313) ^ (city * 4217 + 289)),
    x = i * BLOCK,
    z = j * BLOCK,
    items = []
  function add(type, dx, dz, a, w, d, style, h = 1) {
    items.push({ ...body(type, x + dx, z + dz, a, w, d, Infinity), style, h, index: items.length })
  }
  // One parcel northeast of each intersection, accessible from all four roads.
  const park = random() < 0.13,
    styles = city === 1 ? 6 : 9
  for (let r = 0; r < 2; r++)
    for (let t = 0; t < 2; t++) {
      let angle = r ? Math.PI : 0,
        dx = 22 + 12 * t,
        dz = -22 - 12 * r
      if (park || random() < 0.08) {
        for (let k = -1; k <= 1; k += 2)
          add(city === 1 ? 'crate' : 'tree', dx + 3 * k, dz + 3 * k, random(), 0.65, 0.65, k + 1)
      } else {
        let style = ~~(random() * styles)
        if (random() < 0.43) angle = t ? -Math.PI / 2 : Math.PI / 2
        let h = city === 1 ? 1 + (style % 2) : 1 + (style % 3)
        add('shop', dx, dz, angle, 5.96, 5.96, style, h * 3.45 + 1.6)
      }
    }
  for (let side = 0; side < 4; side++) {
    let a = (side * Math.PI) / 2,
      c = cos(a),
      s = sin(a)
    function along(type, u, v, w, d, style = 0) {
      add(type, 28 + c * u - s * v, -28 + s * u + c * v, a, w, d, style)
    }
    along('light', -14.62, 14.62, 0.225, 0.225, side % 2)
    along(city === 1 ? 'pole' : 'tree', -9.1, 14.7, 0.38, 0.38, ~~(random() * 3))
    along('pole', 4.7, 14.45, 0.225, 0.225)
    along('bollard', 2.87, 14.95, 0.225, 0.225)
    along('bollard', 6.49, 14.88, 0.225, 0.225)
    // Curved corner protection, close enough for the standard eight metre tow.
    along('bollard', -13.45, 14.31, 0.225, 0.225)
    along('bollard', -12.45, 14.79, 0.225, 0.225)
    along('hydrant', 11.6, 14.7, 0.3, 0.3)
    if (random() < 0.8) along(city === 1 ? 'crate' : 'bin', -0.2, 14, 0.66, 0.53, ~~(random() * 2))
    if (random() < 0.5) along('crate', -2.6, 14, 0.63, 0.63)
    if (random() < 0.5) along('barrier', -6, 12.8, 1.24, 0.3)
  }
  return { i, j, x, z, items, park, shops: items.filter((o) => o.type === 'shop') }
}
// OBB separating axes. Choose a support point on the incident face and clamp
// the opposite contact to avoid a torque spike on nearly parallel faces.
function contact(b, o) {
  const dx = o.x - b.x,
    dz = o.z - b.z
  if (abs(dx) > b.w + b.d + o.w + o.d || abs(dz) > b.w + b.d + o.w + o.d) return
  let depth = 1e9,
    nx = 0,
    nz = 0,
    ax = cos(b.a),
    az = sin(b.a),
    bx = cos(o.a),
    bz = sin(o.a)
  let c = abs(ax * bx + az * bz),
    s = abs(ax * bz - az * bx)
  function test(x, z, r) {
    let l = x * dx + z * dz,
      h = r - abs(l)
    if (h <= 0) return false
    if (h < depth) {
      depth = h
      nx = l >= 0 ? x : -x
      nz = l >= 0 ? z : -z
    }
    return true
  }
  if (
    !test(ax, az, b.w + c * o.w + s * o.d) ||
    !test(-az, ax, b.d + s * o.w + c * o.d) ||
    !test(bx, bz, o.w + c * b.w + s * b.d) ||
    !test(-bz, bx, o.d + s * b.w + c * b.d)
  )
    return
  function support(x, z, w, d, p, q) {
    let u = nx * x + nz * z,
      v = -nx * z + nz * x
    let l = abs(u) < 0.03 ? clamp(p * x + q * z, -w, w) : sign(u) * w,
      f = abs(v) < 0.03 ? clamp(-p * z + q * x, -d, d) : sign(v) * d
    return [x * l - z * f, z * l + x * f]
  }
  let [rx, rz] = support(ax, az, b.w, b.d, dx * 0.5, dz * 0.5),
    [sx, sz] = support(bx, bz, o.w, o.d, dx * 0.5, dz * 0.5)
  let x = (rx + dx - sx) * 0.5,
    z = (rz + dz - sz) * 0.5
  const vrx = b.vx - z * b.omega - o.vx + (z - dz) * o.omega,
    vrz = b.vz + x * b.omega - o.vz - (x - dx) * o.omega
  const speed = vrx * nx + vrz * nz
  return { nx, nz, x, z, speed, depth, slide: -vrx * nz + vrz * nx }
}
function collide(b, o, k, e) {
  let { nx, nz, x, z, speed, depth, slide } = k,
    l = x + b.x - o.x,
    f = z + b.z - o.z
  let sep = (max(0, depth - 0.003) * 0.85) / (b.im + o.im)
  b.x -= nx * sep * b.im
  b.z -= nz * sep * b.im
  o.x += nx * sep * o.im
  o.z += nz * sep * o.im
  if (speed <= 0) return
  let imp =
    ((1 + e) * speed) / (b.im + o.im + (x * nz - z * nx) ** 2 * b.ii + (l * nz - f * nx) ** 2 * o.ii)
  let drag = clamp((slide * 0.18) / (b.im + o.im), -imp * 0.36, imp * 0.36),
    ix = nx * imp - nz * drag,
    iz = nz * imp + nx * drag
  kick(b, x, z, -ix, -iz)
  kick(o, l, f, ix, iz)
}
export class Run {
  constructor(opts = {}) {
    this.opts = opts
    this.city = opts.city || 0
    this.car = cars[opts.car || 0]
    this.load = { ...vaults[opts.vault || 0] }
    this.tows = []
    this.second = this.tangle = null
    this.tieReady = this.tangles = this.unwinds = 0
    this.random = rand(opts.seed ?? 19)
    this.events = []
    this.tiles = new Map()
    this.wrecks = []
    this.structures = new Set()
    this.collapses = this.longest = 0
    this.debris = []
    this.scatter = rand((opts.seed ?? 19) ^ 0x1eab)
    this.snag = null
    this.hooks = []
    this.demolitions = this.multihit = this.nearMisses = 0
    this.hitTimes = []
    this.time =
      this.score =
      this.kills =
      this.combo =
      this.bestCombo =
      this.drift =
      this.boost =
      this.charge =
      this.dist =
      this.steer =
      this.slide =
      this.driftCash =
      this.damageTime =
      this.slow =
      this.burst =
      this.stall =
        0
    this.speed = 17
    this.heat = 1 + this.city
    this.hp = this.car.hull
    this.coins = 0
    this.gold = new Coins()
    if (!opts.empty) for (let z of [-8, -13, -18]) this.gold.drop(0, z, 1, true)
    this.nextCop = 2
    this.nextTraffic = 2.6
    this.chainTime = 0
    this.goal = 3
    this.bonus = 0
    this.straight = 0
    let p = (this.p = body('car', 0, 2, 0, 1.1, 2.34, this.car.mass))
    p.ii *= 0.46
    this.strain = this.surge = this.reserve = this.lateralPull = this.clankTime = 0
    this.tension = 0
    p.vz = -17
    this.bodies = [p]
    this.v = null
    this.rope = []
    this.cable = null
    this.docking = false
    if (!opts.survival) this.installTow(0, this.load.len)
    this.map()
    this.camera = new ChaseCamera(this, opts.aspect)
    if (!opts.empty) {
      this.enter('cop', Math.PI + 0.22, 19, 29)
      this.enter('cop', Math.PI - 0.24, 21, 29)
      this.enter('traffic', -0.13, 34, 9, false, Math.PI)
      this.enter('traffic', 0.14, 46, 10, false, 0)
    }
    if (opts.survival) this.s = new Lockdown(this, rand)
  }
  // Rear hitch, chain, and load are created together. Classic starts taut at
  // heading zero. A live pickup inherits the car's translation with some slack.
  installTow(a, length, tow = this) {
    if (tow.v) return
    const p = this.p,
      hitch = at(p, tow.offset || 0, -p.d),
      dx = -sin(a),
      dz = cos(a)
    const { r, mass, links = LINKS } = tow.load
    const v = (tow.v = body(
      'vault',
      hitch.x + dx * (length + r),
      hitch.z + dz * length + dz * r,
      a,
      r,
      r,
      mass,
    ))
    v.ii *= [0.53, 0.42, 0.64][this.opts.vault || 0]
    v.vx = p.vx
    v.vz = p.vz
    this.bodies.splice(1 + this.tows.length, 0, v)
    this.tows.push(tow)
    tow.rope = Array.from({ length: links + 1 }, (_, i) => ({
      x: hitch.x + (dx * length * i) / links,
      z: hitch.z + (dz * length * i) / links,
      y: 0.52 + (0.44 * i) / links - (this.opts.survival ? 0.4 * sin((Math.PI * i) / links) : 0),
      vx: p.vx,
      vz: p.vz,
      vy: 0,
      im: 1 / 8,
    }))
    if (this.opts.survival) {
      this.damageTime = max(this.damageTime, 0.8)
      tow.emit('attached', { b: v })
    }
    tow.docking = false
    this.camera?.follow(this, 0)
  }
  // A shorter inside arc and an outboard hitch separate the two swing periods.
  // Share the car and street, never the rope's momentum or obstacle contacts.
  upgradeTow(key) {
    const run = this
    if (key === 'twin') {
      if (!this.v || this.second) return
      const right = (this.v.x - this.p.x) * cos(this.p.a) + (this.v.z - this.p.z) * sin(this.p.a)
      this.second = {
        offset: right > 0 ? -0.82 : 0.82,
        p: this.p,
        opts: this.opts,
        tiles: this.tiles,
        load: { ...this.load, r: this.load.r * 0.79 },
        rope: [],
        hooks: [],
        cable: null,
        snag: null,
        v: null,
        tension: 0,
        get stall() {
          return run.stall
        },
        emit: (type, props) => run.emit(type, { ...props, secondary: true }),
        breakProp: (...args) => run.breakProp(...args),
      }
    }
    const { reach, ballast } = this.s.rank,
      base = vaults[this.opts.vault || 0]
    for (const tow of this.second ? [this, this.second] : [this]) {
      const secondary = tow !== this,
        { load, v, rope } = tow
      const len = base.len + 1.5 * reach,
        mass = base.mass + 400 * ballast
      load.mass = secondary ? innerMass(mass) : mass
      load.len = secondary ? innerLength(len) : len
      load.links = secondary ? 10 + 2 * reach : LINKS + 3 * reach
      if (!v) continue
      // Weld on plates in the body's moving frame. Keep linear and angular speeds.
      v.ii *= v.m / load.mass
      v.m = load.mass
      v.im = 1 / v.m
      // Pay out slack at the hitch. Preserve downstream motion and active wraps.
      const extra = load.links + 1 - rope.length
      if (extra > 0) {
        const arm = this.tangle?.arms.find((q) => q.tow === tow)
        if (arm) {
          arm.j += extra
          arm.lead = load.len - arm.tail
        }
        const a = rope[0],
          b = rope[1]
        for (let i = 1; i <= extra; i++) {
          const t = i / (extra + 1)
          rope.splice(i, 0, {
            x: a.x + (b.x - a.x) * t,
            z: a.z + (b.z - a.z) * t,
            y: a.y + (b.y - a.y) * t,
            vx: this.p.vx,
            vz: this.p.vz,
            vy: 0,
            im: 1 / 8,
          })
        }
      }
    }
    if (key === 'twin') this.deploy(this.second)
    else this.emit('refit', { key })
  }
  deploy(tow = this) {
    if (tow.v) return
    const p = this.p,
      h = at(p, tow.offset || 0, -p.d),
      load = tow.load
    // Reject occupied footprints, including the first few frames of travel.
    // Never push existing props/cars away or materialize a stretched cable.
    const nearby = this.bodies.filter((b) => b !== p && !b.dead)
    for (let t of this.tiles.values()) {
      if (abs(t.x + 28 - h.x) > 52 || abs(t.z - 28 - h.z) > 52) continue
      for (let o of t.items) {
        if (o.dead || abs(o.x - h.x) > 24 || abs(o.z - h.z) > 24) continue
        if (o.damaged && o.parts) nearby.push(...o.parts.filter((q) => !q.gone && q.y - q.h <= 3.2))
        else nearby.push(o)
      }
    }
    for (let f of this.debris) if (f.y - f.h < 3.4 && f.life > 0.18) nearby.push(f)
    const drift = clamp(wrap(Math.atan2(p.vx, -p.vz) - p.a), -1, 1)
    for (let factor of [0.86, 0.68, 0.49, 0.34]) {
      const len = load.len * factor
      for (let offset of [
        ...(tow.offset ? [-sign(tow.offset) * 0.73, -sign(tow.offset) * 0.42] : []),
        drift * 0.65,
        0,
        0.31,
        -0.31,
        0.63,
        -0.63,
        0.92,
        -0.92,
        1.22,
        -1.22,
      ]) {
        const a = p.a + offset,
          dx = -sin(a),
          dz = cos(a)
        const box = body(
          'space',
          h.x + dx * (len + load.r),
          h.z + dz * (len + load.r),
          a,
          load.r + 0.19,
          load.r + 0.19,
          1,
        )
        const line = body('space', h.x + dx * len * 0.5, h.z + dz * len * 0.5, a, 0.51, len * 0.5, 1)
        if (contact(box, p)) continue
        if (
          nearby.some(
            (o) =>
              contact(box, o) ||
              (['pole', 'light', 'bollard', 'shop', 'vault'].includes(o.type) && contact(line, o)) ||
              contact(box, {
                ...o,
                x: o.x + ((o.vx || 0) - p.vx) * 0.067,
                z: o.z + ((o.vz || 0) - p.vz) * 0.067,
              }),
          )
        )
          continue
        this.installTow(a, len, tow)
        return
      }
    }
    // A completely boxed-in car can clear the space by continuing to drive.
    tow.docking = true
    tow.retryDock = this.time + 0.06
  }
  emit(type, props = {}) {
    this.events.push({ type, ...props })
  }
  map() {
    let i = Math.floor(this.p.x / BLOCK),
      j = Math.ceil(this.p.z / BLOCK)
    if (i === this.i && j === this.j) return
    this.i = i
    this.j = j
    for (const [key, t] of this.tiles)
      if (abs(t.i - i) > 3 || abs(t.j - j) > 3) {
        for (let o of t.items) {
          for (const tow of this.tows) detach(tow, o)
          this.structures.delete(o)
        }
        this.tiles.delete(key)
      }
    for (let u = i - 2; u <= i + 2; u++)
      for (let w = j - 2; w <= j + 2; w++) {
        let key = u + ',' + w
        if (!this.tiles.has(key)) this.tiles.set(key, tile(u, w, this.city))
      }
  }
  spawn(type, x, z, a, s, heavy = false) {
    let b = body(type, x, z, a, heavy ? 1.24 : 1.1, heavy ? 2.62 : 2.33, heavy ? 2480 : 1610)
    b.vx = s * sin(a)
    b.vz = -s * cos(a)
    b.cruise = s
    b.heavy = heavy
    b.skin = ~~(this.random() * 5)
    b.stun = 0
    b.side = (x - this.p.x) * cos(this.p.a) + (z - this.p.z) * sin(this.p.a) > 0 ? 1 : -1
    this.random()
    b.tactic = ~~(this.random() * 4)
    this.bodies.push(b)
    return b
  }
  enter(type, heading, d, speed, heavy = false, axis = null) {
    const pos = entry(this, heading, d, heavy, 1, axis)
    if (!pos) return null
    const a = axis ?? Math.atan2(this.p.x - pos.x, pos.z - this.p.z)
    return this.spawn(type, pos.x, pos.z, a, speed, heavy)
  }
  director() {
    const p = this.p,
      t = this.time
    this.heat = min(5, 1 + this.city + Math.floor((t + this.kills * 2) / 23))
    this.nextCop -= H
    this.nextTraffic -= H
    const count = this.bodies.filter((b) => b.type === 'cop' && !b.dead).length
    if (this.nextCop <= 0 && count < min(9, 3 + this.heat)) {
      this.nextCop = max(0.88, 3.4 - 0.44 * this.heat) * (0.78 + this.random() * 0.55)
      let a = Math.atan2(p.vx, -p.vz),
        side = this.random() < 0.5 ? -1 : 1
      let ahead = (this.random() < 0.28 || this.straight > 4) && t > 5
      const heading = a + (ahead ? 0 : Math.PI) + side * 0.21
      const b = this.enter(
        'cop',
        heading,
        ahead ? 48 : 24,
        ahead ? 15 : 27,
        this.heat >= 2 && this.random() < 0.1 * this.heat,
      )
      if (b && ahead) b.tactic = 3
      if (b && this.heat > 1 && this.random() < 0.42)
        this.enter('cop', heading - side * 0.48, ahead ? 51 : 27, b.cruise)
    }
    if (this.nextTraffic <= 0) {
      this.nextTraffic = (1.8 + this.random() * 1.5) / (this.city === 1 ? 1.6 : 1)
      let ahead = at(p, 0, 52),
        ns = abs(cos(p.a)) > 0.7,
        parallel = this.random() < 0.49,
        same = this.random() < 0.5
      let a = parallel
        ? Math.round(p.a / (TAU / 4)) * (TAU / 4) + (same ? 0 : Math.PI)
        : (ns ? Math.PI / 2 : 0) + (same ? 0 : Math.PI)
      let lane = 4 + this.random() * 5
      let pos = at(
        {
          a,
          x: abs(sin(a)) < 0.5 ? Math.round(ahead.x / BLOCK) * BLOCK : ahead.x,
          z: abs(cos(a)) < 0.5 ? Math.round(ahead.z / BLOCK) * BLOCK : ahead.z,
        },
        lane,
        parallel ? 0 : -24,
      )
      if (hypot(pos.x - p.x, pos.z - p.z) > 24)
        this.enter(
          'traffic',
          Math.atan2(pos.x - p.x, p.z - pos.z),
          Math.min(52, hypot(pos.x - p.x, pos.z - p.z)),
          9 + this.random() * 5,
          false,
          a,
        )
    }
  }
  drive(ctrl) {
    const p = this.p,
      c = this.car
    let turn = ctrl.turn || 0,
      hand = ctrl.hand && abs(turn) > 0.05
    this.steer += (turn - this.steer) * (turn ? 0.14 : 0.18)
    this.drift += ((hand ? 1 : 0) - this.drift) * (hand ? 0.11 : 0.042)
    const s = sin(p.a),
      f = cos(p.a),
      vx = p.vx,
      vz = p.vz
    let forward = vx * s - vz * f,
      side = vx * f + vz * s,
      speed = hypot(vx, vz)
    this.slide = side
    this.speed = speed
    let slip = Math.atan2(side, max(4, forward))
    if (abs(this.steer) > 0.1) this.straight = 0
    else this.straight += H
    let yaw = this.steer * c.turn * (1.5 + this.drift * 1.21) * clamp(speed / 11, 0.42, 1.02)
    // Beyond the slip limit, stop adding steering lock and let the nose recover.
    if (yaw * slip < 0) yaw *= clamp((1.64 - abs(slip)) * 1.9, 0.06, 1)
    const catchSlide = turn * side > 1.5
    p.omega +=
      (yaw - p.omega) *
      (catchSlide ? 0.255 : turn ? 0.15 : this.straight > 0.75 ? 0.52 : 0.33 - 0.09 * this.strain)
    if (abs(side) > 6 && this.drift > 0.26 && speed > 10) {
      this.charge = min(1.25, this.charge + H)
      this.driftCash += H * 220
      if (this.driftCash >= 100) {
        this.award(100, 'DRIFT', p, false)
        this.driftCash -= 100
      }
    }
    if (!ctrl.hand && this.charge > 0.23) {
      this.boost = (0.26 + this.charge * 0.51) * c.boost
      this.emit('boost')
      this.charge = 0
    }
    if (!ctrl.hand) this.charge = max(0, this.charge - H)
    this.boost = max(0, this.boost - H)
    // Lateral tire force is grip-limited. Throttle has extra reserve out of a slide.
    let grip = (6.7 - 5.69 * this.drift) * c.grip * (catchSlide ? 1.25 : 1 - 0.18 * this.strain)
    let lateral = clamp(-side * grip, -46, 46)
    this.surge = max(0, this.surge - H)
    let target = c.speed + (this.boost > 0 ? 7 : 0) - this.drift * 2.4 + 4 * (this.surge / 0.38)
    let engine = clamp(
      (target - forward) * 2.5,
      -16,
      this.boost > 0 ? 44 - 15 * this.strain : this.surge > 0 ? 35 : 26 - 5 * this.strain,
    )
    // More available low-end torque when hauling the pair. The target speed,
    // tire grip, countersteering and constraint response stay unchanged.
    if (engine > 0) engine *= c.thrust
    if (this.second?.v && engine > 0) engine *= 1.35
    if (ctrl.hand && !turn) engine = clamp((8 - forward) * 3, -24, 18)
    p.vx += (engine * s + lateral * f) * H
    p.vz += (-engine * f + lateral * s) * H
    p.roll += (-clamp(lateral * 0.003 + this.lateralPull * 0.078, -0.175, 0.175) - p.roll) * 0.09
    p.pitch += (-engine * 0.003 + 0.04 * this.strain - p.pitch) * 0.09
    this.dist += speed * H
    this.stall = speed < 5 ? this.stall + H : 0
    if (this.stall > 0.28) {
      p.vx = s * 14
      p.vz = -f * 14
      this.stall = 0
    }
  }
  ai(b) {
    let p = this.p
    b.pitch *= 0.936
    b.roll *= 0.965
    b.stun = max(0, b.stun - H)
    if (b.stun > 0) {
      b.omega *= 0.989
      return
    }
    if (b.departing) {
      const target = Math.atan2(b.x - p.x, p.z - b.z)
      b.omega = clamp(wrap(target - b.a) * 3, -2.5, 2.5)
      b.vx += (sin(b.a) * 31 - b.vx) * 0.047
      b.vz += (-cos(b.a) * 31 - b.vz) * 0.047
      return
    }
    if (this.s && b.type === 'cop' && this.s.steer(b)) return
    let tx = b.cruise * sin(b.a),
      tz = -b.cruise * cos(b.a)
    if (b.type === 'cop') {
      let dx = p.x - b.x,
        dz = p.z - b.z,
        dist = hypot(dx, dz)
      let offset = b.tactic === 3 ? 0 : clamp((dist - 3) * 0.84, 0, 6) * b.side
      let lead = clamp(dist * 0.025, 0.04, 0.62)
      dx += p.vx * lead + cos(p.a) * offset
      dz += p.vz * lead + sin(p.a) * offset
      let dir = Math.atan2(dx, -dz),
        da = wrap(dir - b.a)
      let speed =
        min(
          this.car.speed + 2 + this.heat * 1.25,
          max(12, dist * 1.35 + (this.straight > 3.5 ? 20 : 9)),
        ) *
        (1 - 0.53 * min(abs(da) / 2, 1))
      b.omega += (clamp(da * 4, -2.72, 2.72) - b.omega) * 0.09
      tx = sin(b.a) * speed
      tz = -cos(b.a) * speed
    }
    let k = clamp((30 * H) / max(0.01, hypot(tx - b.vx, tz - b.vz)), 0, 0.045)
    b.vx += (tx - b.vx) * k
    b.vz += (tz - b.vz) * k
    b.roll += (-0.04 * b.omega - b.roll) * 0.07
  }
  ropeStep(tow = this) {
    let r = tow.rope,
      p = this.p,
      v = tow.v,
      n = r.length - 1,
      seg = tow.load.len / n
    // Each end moves with a material point on a rotating rigid body.
    function anchor(b, i, d, y, l = 0) {
      let a = r[i]
      a.dx = -d * sin(b.a) + l * cos(b.a)
      a.dz = d * cos(b.a) + l * sin(b.a)
      a.x = b.x + a.dx
      a.z = b.z + a.dz
      a.y = y
      a.vy = 0
      a.im = b.im
      a.b = b
    }
    anchor(p, 0, p.d, 0.52, tow.offset)
    anchor(v, n, -v.d, 0.96)
    if (solvePost(tow, H)) return
    for (let i = 1; i < n; i++) {
      let a = r[i]
      a.lastY = a.y
      a.vy -= H * 19
      a.vx *= 0.9996
      a.vz *= 0.9996
      if (a.y <= 0.14) {
        a.vy = max(0, a.vy)
        a.vx *= 0.994
        a.vz *= 0.994
      }
    }
    function solve(a, b, length, stiff) {
      let x = b.x - a.x,
        y = b.y - a.y,
        z = b.z - a.z,
        l = Math.sqrt(x * x + y * y + z * z) || 0.01
      if (l < length - 0.48) return 0
      x /= l
      y /= l
      z /= l
      let ma = a.b ? a.dx * z - a.dz * x : 0,
        mb = b.b ? b.dx * z - b.dz * x : 0
      let av = a.b ? a.b.vx * x + a.b.vz * z + a.b.omega * ma : a.vx * x + a.vz * z + a.vy * y
      let bv = b.b ? b.b.vx * x + b.b.vz * z + b.b.omega * mb : b.vx * x + b.vz * z + b.vy * y
      let dl = bv - av + clamp(((l - length) * stiff) / H, -60, 11)
      if (dl <= 0) return 0
      let j = dl / (a.im + b.im + (a.b ? ma * ma * a.b.ii : 0) + (b.b ? mb * mb * b.b.ii : 0))
      if (a.b) kick(a.b, a.dx, a.dz, x * j, z * j)
      else {
        a.vx += x * j * a.im
        a.vy += y * j * a.im
        a.vz += z * j * a.im
      }
      if (b.b) kick(b.b, b.dx, b.dz, -x * j, -z * j)
      else {
        b.vx -= x * j * b.im
        b.vy -= y * j * b.im
        b.vz -= z * j * b.im
      }
      return j
    }
    // A redundant end-to-end limit handles the high mass ratio under sudden loads.
    tow.tension = solve(r[0], r[n], tow.load.len, 0.32) / H
    for (let k = 0; k < 12; k++)
      for (let j = 0; j < n; j++) {
        let i = k % 2 ? j : n - 1 - j
        solve(r[i], r[i + 1], seg, 0.24)
      }
    for (let i = 1; i < n; i++) {
      let a = r[i]
      a.x += a.vx * H
      a.z += a.vz * H
      a.y = max(0.125, a.y + a.vy * H)
    }
  }
  loadResponse(oldX, oldZ) {
    const p = this.p
    const dvx = p.vx - oldX,
      dvz = p.vz - oldZ
    const drag = -(dvx * sin(p.a) - dvz * cos(p.a))
    const lateral = dvx * cos(p.a) + dvz * sin(p.a)
    const previous = this.strain
    const strength = clamp(hypot(dvx, dvz) / (H * 45), 0, 1)
    this.strain += (strength - this.strain) * (strength > this.strain ? 0.135 : 0.066)
    this.lateralPull += (clamp(lateral / (H * 34), -1, 1) - this.lateralPull) * 0.11
    this.clankTime = max(0, this.clankTime - H)
    if (strength > 0.86 && previous < 0.46 && !this.clankTime) {
      this.clankTime = 0.51
      this.emit('taut', { force: strength })
    }
    // Throttle reserve builds only when the hitch resists forward travel.
    // It comes back as tire force while unwinding, separately from player boost.
    if (
      this.strain > 0.48 &&
      (abs(this.slide) > 2.5 || this.snag || this.second?.snag || abs(this.lateralPull) > 0.26)
    )
      this.reserve = min(1, this.reserve + max(0, drag) * 0.165)
    if (this.strain < 0.485 && this.reserve > 0.49 && !this.surge && !this.snag && !this.second?.snag) {
      this.surge = 0.38 * this.reserve
      this.reserve = 0
      this.emit('surge')
    }
    this.reserve = max(0, this.reserve - H * 0.13)
  }
  award(value, label, b, chain = true) {
    if (chain) {
      this.combo = this.chainTime > 0 ? this.combo + 1 : 1
      this.chainTime = 2.25
      this.bestCombo = max(this.combo, this.bestCombo)
      value *= min(this.combo, 6)
    }
    if (this.s && value < 12000 && label !== 'SIDE JOB' && label !== 'CAPTAIN')
      value = Math.max(5, Math.round(value / 177) * 5)
    this.score += value
    this.emit('pay', { value, label, x: b.x, z: b.z, combo: chain ? this.combo : 0 })
  }
  hurt(n, what) {
    if (this.damageTime > 0 || this.time < 2.4 || this.over) return
    if (this.s) {
      n = this.s.absorb(n, what)
      if (!n) return
    }
    this.hp = max(0, this.hp - Math.round(n))
    this.damageTime = 1.48
    this.emit('damage', { what })
    if (!this.hp) {
      this.over = true
      this.cause = what
      this.emit('end', { b: this.p })
    }
  }
  wreck(b, k, power, label, source) {
    if (b.dead) return
    if (this.s && b.leader && !b.fatal) {
      let ram = label !== 'DEBRIS KO'
      this.s.harm(
        b,
        ram
          ? min(18, Math.ceil(power * 0.46)) + (source?.type === 'vault' ? 2 * this.s.rank.ballast : 0)
          : 3,
        source || this.p,
        label,
        true,
      )
      return
    }
    b.dead = true
    let cop = b.type === 'cop'
    const speed = clamp(power * 0.68, 9, 23)
    this.wrecks.push({
      ...b,
      y: 0.21,
      vy: 8 + speed * 0.21,
      vx: b.vx * 0.18 + k.nx * speed,
      vz: b.vz * 0.18 + k.nz * speed,
      vr: k.nx > 0 ? 5.8 : -6.9,
      vt: sin(b.x * 7) * 2.5,
      life: 3,
      omega: 5,
    })
    this.emit('wreck', { b, power, nx: k.nx, nz: k.nz })
    if (cop) {
      this.kills++
      this.hitTimes = this.hitTimes.filter((t) => this.time - t < 1)
      this.hitTimes.push(this.time)
      this.multihit = max(this.multihit, this.hitTimes.length)
      if (this.hitTimes.length > 1) this.emit('multi', { count: this.hitTimes.length })
      const aimed = this.straight < 2
      this.award(
        aimed ? (b.heavy ? 1000 : 500) : 150,
        label || (b.heavy ? 'ENFORCER' : 'TAKEDOWN'),
        b,
        aimed,
      )
      if (!this.s && this.kills >= this.goal) {
        this.goal += 3 + min(4, ++this.bonus)
        // Chain reactions can wipe out an entire pursuit wave. At high heat
        // the shrinking repair window keeps the next wave a threat.
        let hp = min(this.car.hull - this.hp, this.heat >= 5 ? 12 : this.heat >= 4 ? 18 : 25)
        this.hp += hp
        this.award(this.bonus * 1000, 'BOUNTY', this.p, false)
        this.emit('repair', { hp })
      }
    } else this.award(150, label || 'WRECK', b)
    this.s?.killed(b, source)
  }
  crash(b, o) {
    let k = contact(b, o)
    if (!k) return
    let { nx, nz, speed, slide } = k
    let v = b.type === 'vault',
      player = b === this.p
    let power = max(0, speed) + abs(slide) * 0.45
    if (v && (o.type === 'cop' || o.type === 'traffic')) {
      let hit = (power + min(7, hypot(b.vx, b.vz) * 0.28)) * Math.sqrt(v ? b.m / 1500 : 1)
      let swing = abs(b.vx * cos(this.p.a) + b.vz * sin(this.p.a)) + abs(b.omega) * 1.5
      if (hit > (o.heavy ? 15 : 9) + (swing < 5 ? 10 : 0)) {
        this.wreck(o, k, hit, undefined, b)
        let j = min(hit, 37) * 1100 * (o.heavy ? 0.27 : 0.16)
        kick(b, k.x, k.z, -nx * j, -nz * j)
        return
      }
    }
    if (player && this.s?.rank.tank && o.type === 'cop' && this.boost > 0 && power > 8) {
      this.s.harm(o, 2 + this.s.rank.tank * 2, b, 'NITRO RAM', true)
      if (o.dead) return
    }
    if (player && o.type === 'cop' && this.boost > 0 && power > 17 && !o.heavy) {
      this.wreck(o, k, power)
      return
    }
    collide(b, o, k, v ? this.load.bounce : 0.19)
    if (player && o.type !== 'vault') {
      if (o.type === 'cop' && o.stun <= 0 && o.age > 0.55) {
        this.hurt((o.heavy ? 24 : 15) + min(6, power * 0.14), 'Ram by police')
        o.stun = 0.67
        o.vx += nx * 9
        o.vz += nz * 9
      } else if (o.type === 'traffic' && power > 7) {
        this.hurt(13, 'Traffic collision')
        o.stun = 1.45
        o.paid = true
      }
    }
    if (player && power > 6 && speed > 1) this.emit('hit', { x: b.x + k.x, z: b.z + k.z, power })
  }
  breakProp(o, source, vx, vz, x, z) {
    if (o.dead || o.type === 'shop') return
    o.dead = true
    for (const tow of this.tows) detach(tow, o)
    fracture(this, o, source, vx, vz, x, z)
    this.emit('break', { o, vx, vz, x, z })
  }
  scenery(b, o) {
    if (o.type === 'shop') return strike(this, o, b, contact, collide)
    let k = contact(b, o)
    if (!k || hypot(b.vx, b.vz) < 2) return
    this.breakProp(o, b, b.vx, b.vz, b.x + k.x, b.z + k.z)
    b.vx *= 0.977
    b.vz *= 0.977
    if (b.type === 'vault') this.award(50, 'SMASH', o, false)
  }
  tumble() {
    for (let b of this.wrecks) {
      b.life -= H
      b.x += b.vx * H
      b.z += b.vz * H
      b.y += b.vy * H
      b.vy -= 24 * H
      b.a += b.omega * H
      b.roll += b.vr * H
      b.pitch += b.vt * H
      if (b.y < 0.16) {
        b.y = 0.16
        b.vy = abs(b.vy) * 0.44
        b.vx *= 0.66
        b.vz *= 0.66
        b.vr *= 0.63
        b.vt *= 0.65
        b.omega *= 0.68
        if (b.vy > 2) this.emit('bounce', { x: b.x, z: b.z })
      }
      if (this.opts.empty) continue
      for (let t of this.tiles.values())
        if (abs(t.x + 28 - b.x) < 16 && abs(t.z - 28 - b.z) < 16) {
          for (let o of t.items)
            if (!o.dead && abs(o.x - b.x) < o.w + 2.9 && abs(o.z - b.z) < o.d + 2.9 && b.y < o.h + 1) {
              if (o.type === 'shop') strike(this, o, b, contact, collide, true)
              else if (abs(o.x - b.x) < o.w + 1 && abs(o.z - b.z) < o.d + 1)
                this.breakProp(o, b, b.vx, b.vz, b.x, b.z)
            }
        }
    }
    this.wrecks = this.wrecks.filter((b) => b.life > 0)
  }
  step(ctrl = {}) {
    if (this.over || this.s?.options) return
    const first = this.events.length
    this.time += H
    this.damageTime = max(0, this.damageTime - H)
    this.chainTime = max(0, this.chainTime - H)
    if (!this.chainTime) this.combo = 0
    if (this.docking && this.time >= this.retryDock) this.deploy()
    if (this.second?.docking && this.time >= this.second.retryDock) this.deploy(this.second)
    let p = this.p,
      v = this.v
    if (this.s) this.s.before()
    else if (!this.opts.empty) this.director()
    this.tumble()
    this.drive(ctrl)
    for (const { v } of this.tows) {
      let friction = max(0, 1 - ((3.82 - 2.57 * this.strain) * H) / max(0.1, hypot(v.vx, v.vz)))
      v.vx *= friction
      v.vz *= friction
      v.omega *= 0.981
    }
    for (let b of this.bodies) if (b !== p && b.type !== 'vault') this.ai(b)
    const oldX = p.vx,
      oldZ = p.vz
    if (v) {
      for (const tow of this.tows) this.ropeStep(tow)
      couple(this, H)
      this.loadResponse(oldX, oldZ)
    }
    for (let b of this.bodies) {
      b.age += H
      b.omega = clamp(b.omega, b === p ? -3.8 : -8, b === p ? 3.8 : 8)
      let limit = b.type === 'vault' ? 55 : 37,
        scale = min(1, limit / (hypot(b.vx, b.vz) || 1))
      b.vx *= scale
      b.vz *= scale
      b.x += b.vx * H
      b.z += b.vz * H
      b.a = wrap(b.a + b.omega * H)
      if (b !== p && b.type !== 'vault' && (!b.leader || b.departing)) {
        const dist = hypot(b.x - p.x, b.z - p.z)
        if (b.departing || (dist > 70 && b.age > 1) || b.age > (b.type === 'cop' ? 22 : 9)) {
          if (hidden(this, b)) b.dead = true
          else if (b.type === 'cop') b.departing = true
        }
      }
    }
    for (let i = 0; i < this.bodies.length; i++) {
      let b = this.bodies[i]
      if (b.dead) continue
      for (let j = i + 1; j < this.bodies.length; j++) {
        let o = this.bodies[j]
        if (o.dead) continue
        if (i === 0 && o.type !== 'vault') {
          let d = hypot(p.x - o.x, p.z - o.z)
          if (d < 5) o.near = true
          if (o.near && d > 5.8 && !o.paid && o.type === 'traffic' && !o.stun) {
            o.paid = true
            this.nearMisses++
            this.award(250, 'NEAR MISS', p, false)
          }
          for (const tow of this.tows) if (!o.dead && contact(tow.v, o)) this.crash(tow.v, o)
        }
        if (!o.dead) this.crash(b, o)
      }
      if (this.opts.empty) continue
      for (let t of this.tiles.values()) {
        if (abs(b.x - t.x - 28) > 20 || abs(b.z - t.z + 28) > 20) continue
        for (let o of t.items)
          if (!o.dead && abs(o.x - b.x) < o.w + 4 && abs(o.z - b.z) < o.d + 4) this.scenery(b, o)
      }
    }
    advanceDebris(this, H, contact, kick, hitBuilding)
    advanceStructures(this, H)
    if (this.s) this.s.after(H, first)
    this.gold.step(this, H, first)
    this.bodies = this.bodies.filter((b) => !b.dead)
    this.map()
    this.camera.follow(this, H)
  }
}
