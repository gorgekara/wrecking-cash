import { entry, hidden } from './entry.js'
// Lockdown runs on the same 120 Hz clock as the tow and destruction solver.
// Random draws for the garage draft never advance the pursuit or fracture RNG.
const { sin, cos, hypot, min, max, PI, atan2, floor } = Math
const near = (p, b) => hypot(p.x - b.x, p.z - b.z)
const clamp = (v, a, b) => max(a, min(b, v))
export const LIMIT = 300,
  BOSS = 240
export const waves = ['Hot pursuit', 'Crossfire', 'Heavy patrol', 'Lockdown', 'Iron Crown']
export const rigs = [
  { name: 'Stock', key: 'wire', cost: 0, text: 'Start with 12 extra hull.' },
  { name: 'Torched', key: 'fire', cost: 12, text: 'Start with Burnout I.' },
  { name: 'Scrapper', key: 'saw', cost: 35, text: 'Start with Flywheel I.' },
  { name: 'Quake', key: 'quake', cost: 65, text: 'Start with Aftershock I.' },
  { name: 'Blackout', key: 'coil', cost: 110, text: 'Start with Live Wire II and Dynamo I.' },
]
export const innerLength = (len) => Math.round(len * 6.5) / 10
export const innerMass = (kg) => Math.round(kg * 0.064) * 10
export const gear = {
  vault: {
    tow: true,
    name: 'Vault',
    color: '#78e4ff',
    max: 1,
    desc: () => 'Swing through police. Both ends collect XP and coins.',
  },
  reach: {
    name: 'Long Chain',
    color: '#73e2ff',
    max: 3,
    tow: true,
    desc: (_, tow, r) =>
      '+1.5 m of chain. Sweep a wider arc at ' + (r.load.len + 1.5).toFixed(1) + ' m.',
  },
  ballast: {
    name: 'Ballast',
    color: '#ffaa67',
    max: 3,
    tow: true,
    desc: (_, tow, r) =>
      '+400 kg. Hit harder with ' + (r.load.mass + 400).toLocaleString('en-US') + ' kg of steel.',
  },
  twin: {
    name: 'Double Tow',
    color: '#ffda54',
    max: 1,
    tow: true,
    desc: () => 'Swing a second vault. Both collect XP and coins.',
  },
  wire: {
    name: 'Live Wire',
    color: '#4beaff',
    max: 5,
    desc: (n, tow, r) =>
      (tow ? 'Vault' : 'Car') +
      ' lightning hits ' +
      (n + 1) +
      ' targets every ' +
      ((1.9 - 0.15 * n) * (r?.s?.cooldown || 1)).toFixed(2) +
      's.',
    pair: 'coil',
    evo: 'Gridlock',
    bonus: 'Live chain damage. Repair 1 hull per 12 KOs.',
  },
  fire: {
    name: 'Burnout',
    color: '#ff8748',
    max: 4,
    desc: (n) => 'Drifts leave burning tracks for ' + (1.5 + n * 0.7).toFixed(1) + 's.',
    pair: 'tank',
    evo: 'Firestorm',
    bonus: 'Always burn. Charged boosts repair 2 hull.',
  },
  saw: {
    name: 'Flywheel',
    color: '#ffe252',
    max: 4,
    desc: (n) =>
      n +
      ' steel ' +
      (n === 1 ? 'blade orbits' : 'blades orbit') +
      ' your car at ' +
      (5 + n * 0.55).toFixed(1) +
      ' m.',
    pair: 'mag',
    evo: 'Twin Vortex',
    bonus: 'A second set orbits the vault.',
  },
  quake: {
    name: 'Aftershock',
    color: '#f39eff',
    max: 4,
    desc: (n, tow) =>
      (tow ? 'Vault' : 'Car') + ' hits and boosts blast a ' + (7 + n * 2) + ' m shockwave.',
    pair: 'armor',
    evo: 'Fault Line',
    bonus: 'A second wave erupts at the car.',
  },
  shield: {
    name: 'Pulse Guard',
    color: '#88f9c8',
    max: 4,
    desc: (n, tow, r) =>
      'Block a hit and repel police. Recharges in ' +
      +((24 - 3 * n) * (r?.s?.cooldown || 1)).toFixed(2) +
      's.',
  },
  mag: {
    name: 'Vacuum',
    color: '#46fac6',
    max: 3,
    desc: (n, tow) =>
      'Collect XP from ' + (8 + 3 * n) + (tow ? ' m at both ends.' : ' m around your car.'),
  },
  coil: {
    name: 'Dynamo',
    color: '#80baff',
    max: 3,
    desc: (n) => 'Cut weapon cooldowns by ' + n * 12 + '%.',
  },
  tank: {
    name: 'Nitro Kit',
    color: '#ffb463',
    max: 3,
    desc: (n) => 'Boost lasts ' + n * 25 + '% longer. Ramming deals extra damage.',
  },
  armor: {
    name: 'Rivet Plate',
    color: '#bcaeff',
    max: 4,
    desc: (n) => 'Add 20 max hull and repair 22 now.',
  },
  repair: {
    name: 'Pit Crew',
    color: '#96ee71',
    max: 4,
    desc: (n) => 'Repair ' + (1 + n) + ' hull every 10s, even while drifting.',
  },
  patch: {
    name: 'Patch Job',
    color: '#b6ff84',
    max: Infinity,
    desc: () => 'Repair 28 hull immediately.',
  },
  stash: { name: 'Side Job', color: '#ffe254', max: Infinity, desc: () => 'Add $2,000 to this run.' },
  parts: {
    name: 'Toolbox',
    color: '#73e4ff',
    max: Infinity,
    desc: () => 'Add 3 workshop bolts to the payout.',
  },
}
export const keys = Object.keys(gear)
export function eligible(s, key) {
  let g = gear[key]
  return g.pair && s.rank[key] >= 3 && s.rank[g.pair] > 0
}
export function buyRig(save, i) {
  const rig = rigs[i]
  if (!rig) return false
  if (!save.owned.includes(i)) {
    if (save.bolts < rig.cost) return false
    save.bolts -= rig.cost
    save.owned.push(i)
  }
  save.rig = i
  return true
}
export function bankRun(save, r) {
  if (r.banked || !r.over) return false
  r.banked = true
  if (r.s) {
    save.bolts += r.s.bolts
    save.runs++
    save.wins += r.s.win ? 1 : 0
    save.highest = max(save.highest, r.s.level)
    save.sBest = max(save.sBest, r.score)
  } else save.best = max(save.best, r.score)
  save.total += r.score
  return true
}
export class Lockdown {
  constructor(r, rand) {
    this.r = r
    this.roll = rand((r.opts.seed ?? 19) ^ 0xf3a5)
    this.rng = rand((r.opts.seed ?? 19) ^ 0x2f45)
    this.variant = floor(rand(Math.imul(r.opts.seed ?? 19, 0x85ebca6b) ^ 0x1973)() * 16)
    this.tick = 0
    this.xp = 0
    this.level = 1
    this.need = 15
    this.wave = 0
    this.next = 1.18
    this.eliteAt = 42
    this.pack = 0
    this.at = { wire: 0.73, quake: 0, heal: 10, guard: 0, fire: 0 }
    this.bolts = 0
    this.rank = Object.fromEntries(keys.map((k) => [k, 0]))
    this.rank.wire = 1
    this.effects = []
    this.loot = []
    this.trail = []
    this.blades = []
    this.zones = []
    this.maxHP = r.car.hull
    this.win = false
    this.elites = 0
    this.evolutions = []
    this.picked = 0
    this.vaultPicked = this.secondPicked = this.outerKOs = this.innerKOs = this.pairKOs = 0
    this.autoKills = 0
    let rig = rigs[r.opts.rig] || rigs[0]
    if (!rig.cost) this.maxHP += 12
    else {
      this.rank[rig.key]++
      if (rig.key === 'coil') this.rank.wire++
    }
    r.hp = this.maxHP
    for (let b of r.bodies) if (b.type === 'cop') this.unit(b, 'patrol')
  }
  get cooldown() {
    return 1 - this.rank.coil * 0.12
  }
  get guard() {
    return !!this.rank.shield && this.r.time >= this.at.guard
  }
  get remaining() {
    return max(0, LIMIT - this.tick / 120)
  }
  unit(b, role) {
    b.role = role
    b.leader = role === 'boss' || role === 'elite'
    b.shell = b.maxShell = {
      patrol: 1 + this.wave,
      interceptor: 1 + floor(this.wave * 0.75),
      ram: 3 + this.wave,
      elite: 13 + this.wave * 5,
      boss: 190,
    }[role]
    b.attack = this.r.time + (b.leader ? 2.6 : 1.8 + this.rng() * 2)
    if (b.leader) {
      let boss = role === 'boss',
        size = boss ? 1.53 : 1.18
      b.w *= size
      b.d *= size
      b.m *= size * size
      b.im = 1 / b.m
      b.ii /= size ** 4
      b.size = size
      b.limit = boss ? Infinity : this.r.time + 29
      if (boss) this.boss = b
      this.leader = b
    }
    return b
  }
  spawn(role, side, d) {
    const r = this.r,
      heavy = ['ram', 'elite', 'boss'].includes(role)
    const pos = entry(r, r.p.a + side, d, heavy, role === 'boss' ? 1.53 : role === 'elite' ? 1.18 : 1)
    if (!pos) return null
    const a = atan2(r.p.x - pos.x, pos.z - r.p.z)
    return this.unit(r.spawn('cop', pos.x, pos.z, a, role === 'boss' ? 28 : 23, heavy), role)
  }
  before() {
    let r = this.r,
      t = r.time,
      p = r.p
    this.tick++
    let wave = min(4, floor(this.tick / 7200))
    r.heat = wave + 1
    if (wave !== this.wave) {
      this.wave = wave
      this.bolts += 3
      this.heal(22)
      r.emit('wave', { wave })
      this.next = t
    }
    if (wave === 4 && !this.boss) this.spawn('boss', 0, 29)
    if (t >= this.eliteAt && wave < 4 && this.spawn('elite', 0.4, 28)) {
      this.eliteAt += 60
      r.emit('captain')
    }
    if (t >= r.nextTraffic) {
      const axis = Math.round(p.a / (PI / 2)) * (PI / 2) + PI
      r.enter('traffic', p.a, 40, 12, false, axis)
      r.nextTraffic = t + 5 + this.rng() * 3
    }
    let count = 0
    for (let b of r.bodies)
      if (!b.dead && b.type === 'cop') {
        count++
        if (!b.leader) continue
        if (t > b.limit) {
          b.departing = true
          continue
        }
        // Never move a visible captain or boss. Rejoin the pursuit from
        // beyond another edge only if the chase has really left them behind.
        if (b.age > 2 && near(p, b) > 60 && hidden(r, b)) {
          const pos = entry(r, p.a + 0.22, 31, true, b.size)
          if (pos) {
            const a = atan2(p.x - pos.x, pos.z - p.z)
            Object.assign(b, pos, {
              a,
              vx: 25 * sin(a),
              vz: -25 * cos(a),
              omega: 0,
              age: 0,
              wind: 0,
              dash: 0,
              attack: t + 1.9,
            })
          }
        }
        if (t >= b.attack) {
          let boss = b.role === 'boss'
          let vx = p.vx,
            vz = p.vz
          let radius = boss ? 5.4 : 4.6
          let period = boss ? (b.shell < b.maxShell * 0.5 ? 2.9 : 3.8) : 5.3
          b.attack = t + period
          for (let lead of boss ? [0.26, 0.83, 1.39] : [0.74]) {
            this.zones.push({ x: p.x + vx * lead, z: p.z + vz * lead, radius, end: t + 1.38 })
          }
          r.emit('warning')
        }
      }
    if (r.straight > 3.8 && t > (this.linedAt || 0)) {
      this.linedAt = t + 3.65

      for (let lead of [0.44, 0.96, 1.39])
        this.zones.push({
          x: p.x + p.vx * lead,
          z: p.z + p.vz * lead,
          radius: 5.7,
          end: t + 1.16,
          duration: 1.16,
        })
      r.emit('straight')
    }
    for (let q of this.zones)
      if (!q.hit && t >= q.end) {
        q.hit = true
        if (near(q, p) < q.radius + 1) r.hurt(27, 'Police mortar')
        this.fx('blast', q, q.radius, 0xff483a, 0.31)
        r.emit('grenade', { x: q.x, z: q.z })
      }
    this.zones = this.zones.filter((q) => !q.hit)
    if (t >= this.next) {
      let stage = min(1, t / 225)
      let desired = min(22, 5 + floor(t / 15) + r.city)
      let pack = min(desired - count, 1 + floor(stage * 2.9) + (this.pack % 5 === 4 ? 2 : 0))
      let pattern = this.pack++ % 4
      for (let i = 0; i < pack; i++) {
        let role =
          wave >= 2 && this.rng() < 0.26 ? 'ram' : t > 18 && this.rng() < 0.4 ? 'interceptor' : 'patrol'
        let side =
          pattern === 0
            ? PI
            : pattern === 1
              ? i % 2
                ? 1.33
                : -1.33
              : pattern === 2
                ? 0
                : this.rng() * PI * 2
        this.spawn(role, side + (this.rng() - 0.5) * 0.85, (pattern === 0 ? 23 : 27) + i * 3.4)
      }
      this.next = t + max(0.58, 1.56 - stage * 0.88) * (pack > 0 ? 1 : 0.5)
    }
  }
  steer(b) {
    let r = this.r,
      p = r.p,
      t = r.time,
      dist = near(b, p)
    if (b.role === 'interceptor') {
      if (t >= b.attack && dist < 23 && dist > 9 && !b.wind && !b.dash) {
        b.wind = t + 0.84
        b.line = atan2(p.x + p.vx * 0.52 - b.x, b.z - p.z - p.vz * 0.52)
        b.attack = t + 5.5
      }
      if (b.wind && t >= b.wind) {
        b.wind = 0
        b.dash = t + 0.72
      }
      if (b.dash && t >= b.dash) b.dash = 0
      if (b.wind || b.dash) {
        b.a = b.line
        b.omega = 0
        let k = b.wind ? 3 : 34
        b.vx = sin(b.line) * k
        b.vz = -cos(b.line) * k
        return true
      }
    }
    if (!b.leader && b.role !== 'ram') return false
    const a = atan2(p.x + p.vx * 0.22 - b.x, b.z - p.z - p.vz * 0.22)
    let delta = atan2(sin(a - b.a), cos(a - b.a))
    b.omega = clamp(delta * 4, -2.9, 2.9)
    let thrust = clamp(10 + dist * 0.91, 14, b.leader ? 32 : 26)
    let dx = thrust * sin(a) - b.vx,
      dz = -thrust * cos(a) - b.vz
    let w = min(0.053, (b.leader ? 0.42 : 0.27) / max(0.1, hypot(dx, dz)))
    b.vx += w * dx
    b.vz += w * dz
    return true
  }
  fx(kind, o, size, col, life = 0.36, to = null) {
    if (this.effects.length >= 100) this.effects.shift()
    this.effects.push({
      kind,
      x: o.x,
      z: o.z,
      size,
      col,
      life,
      start: life,
      to: to && { x: to.x, z: to.z },
    })
  }
  heal(amount) {
    let r = this.r
    r.hp = min(this.maxHP, r.hp + amount)
  }
  absorb(n, what) {
    let r = this.r
    if (this.guard) {
      this.at.guard = r.time + (24 - this.rank.shield * 3) * this.cooldown
      r.damageTime = 1.1
      this.pulse(r.p, 10, 1, 0x78ffba)
      r.emit('guard')
      return 0
    }
    return max(
      1,
      Math.round(
        n *
          (r.straight > 3.8 ? 1.8 : 1) *
          (what === 'Smashed storefront'
            ? 0.2
            : what === 'Clipped a wall'
              ? 0.32
              : what === 'Police mortar'
                ? 0.85
                : 0.38 + this.wave * 0.025),
      ),
    )
  }
  harm(b, damage, from, label, physical = false) {
    if (b.dead || b.type !== 'cop' || this.r.over) return
    let r = this.r,
      d = near(b, from) || 1,
      nx = (b.x - from.x) / d,
      nz = (b.z - from.z) / d
    if (physical && b.nextRam > r.time) return
    if (physical) b.nextRam = r.time + 0.39
    b.shell -= damage
    if (b.shell <= 0) {
      b.fatal = true
      if (!physical) this.autoKills++
      r.wreck(b, { nx, nz }, min(31, 16 + damage * 2), label, physical ? from : undefined)
    } else {
      b.vx += nx * 3
      b.vz += nz * 3
      b.stun = b.leader ? 0.066 : 0.25
      this.fx('flash', b, 1.5, 0xffefb1, 0.15)
    }
  }
  killed(b, source) {
    let r = this.r
    if (b.type === 'cop' && source?.type === 'vault') {
      if (source === r.v) this.outerKOs++
      else this.innerKOs++
      if (r.second?.v && ++this.pairKOs % 2 === 0) this.heal(1)
    }
    if (b.role === 'boss') {
      this.win = true
      r.over = true
      r.cause = 'Iron Crown destroyed'
      this.bolts += 18
      r.award(12000, 'EXTRACTION', r.p, false)
      r.emit('escaped')
      return
    }
    if (b.leader) {
      this.elites++
      this.bolts += 4
      r.award(1200, 'CAPTAIN', b, false)
    }
    if (b.type === 'cop') {
      if (r.kills % 17 === 0) this.bolts++
      if (eligible(this, 'wire') && r.kills % 12 === 0) this.heal(1)
    }
    this.drop(b, b.leader ? 32 : b.type === 'cop' ? (b.heavy ? 8 : 5) : 2, !!b.leader)
  }
  drop(b, n, gold = false) {
    if (this.loot.length >= 180)
      this.loot.splice(
        this.loot.findIndex((p) => !p.gold),
        1,
      )
    // Opening police rewards home to the car. Ordinary street drops always need proximity.
    this.loot.push({ x: b.x, z: b.z, n, gold, age: 0, chase: this.level === 1 && b.type === 'cop' })
  }
  pulse(origin, radius, power, col) {
    this.fx('pulse', origin, radius, col, 0.47)
    this.r.emit('pulse')
    for (let b of this.r.bodies)
      if (b.type === 'cop' && !b.dead && near(origin, b) < radius) {
        this.harm(b, power, origin, 'SHOCKWAVE')
      }
  }
  choose(index) {
    let key = this.options?.[index]
    if (!key || this.r.over || this.rank[key] >= gear[key].max) return false
    if (gear[key].tow && key !== 'vault' && !this.r.v) return false
    if (key === 'twin' && (!this.rank.reach || !this.rank.ballast || this.level < 6)) return false
    this.options = null
    this.rank[key]++
    if (key === 'vault') this.r.deploy()
    else if (gear[key].tow) this.r.upgradeTow(key)
    if (key === 'armor') {
      this.maxHP += 20
      this.heal(22)
    }
    if (key === 'patch') this.heal(28)
    if (key === 'stash') this.r.award(2000, 'SIDE JOB', this.r.p, false)
    if (key === 'parts') this.bolts += 3
    this.heal(6)
    for (let k of keys)
      if (eligible(this, k) && !this.evolutions.includes(k)) {
        this.evolutions.push(k)
        this.r.emit('evolution', { key: k })
      }
    this.r.damageTime = max(this.r.damageTime, 1)
    return true
  }
  draft() {
    const rank = this.rank,
      options = [],
      pool = keys.filter((k) => !gear[k].tow && gear[k].max < Infinity && rank[k] < gear[k].max)
    function add(k) {
      if (!options.includes(k)) options.push(k)
    }
    if (this.level === 2) {
      // Lead with active gear. Mix in a direct lightning upgrade on some starts.
      let weapons = ['fire', 'saw', 'quake']
      if (this.variant < 3) weapons[this.variant] = 'wire'
      while (weapons.length) add(weapons.splice(floor(this.roll() * weapons.length), 1)[0])
    } else {
      const want = keys
        .map((k) => (rank[k] >= 2 && gear[k].pair && !rank[gear[k].pair] ? gear[k].pair : null))
        .filter(Boolean)
      if (want.length && this.roll() < 0.61) add(want[floor(this.roll() * want.length)])
      let owned = pool.filter((k) => rank[k] > 0)
      if (owned.length && this.roll() < 0.85) add(owned[floor(this.roll() * owned.length)])
      if (this.r.hp < this.maxHP * 0.37 && this.roll() < 0.59) add(rank.armor < 4 ? 'armor' : 'patch')
      while (options.length < 3 && pool.length) add(pool.splice(floor(this.roll() * pool.length), 1)[0])
      for (let k of ['patch', 'stash', 'parts']) if (options.length < 3) add(k)
    }
    // Guaranteed first offer, then level 4 and every third level after that.
    // Keep both remaining slots useful even when the player skips the tow.
    if (!rank.vault && (this.level === 2 || (this.level >= 4 && (this.level - 4) % 3 === 0))) {
      options.pop()
      options.unshift('vault')
    } else if (this.r.v) {
      // Reserve the first slot for a build path. The two ordinary rolls keep
      // the original priorities, including healing and evolution partners.
      let pick
      if (!rank.reach || !rank.ballast) {
        pick = rank.reach ? 'ballast' : rank.ballast ? 'reach' : this.level % 2 ? 'reach' : 'ballast'
      } else if (!rank.twin && this.level >= 6 && this.level >= (this.nextTwin || 0)) {
        pick = 'twin'
        this.nextTwin = this.level + 3
      } else if (!rank.twin || this.level % 2) {
        pick =
          rank.reach < rank.ballast
            ? 'reach'
            : rank.reach > rank.ballast
              ? 'ballast'
              : this.level % 2
                ? 'reach'
                : 'ballast'
      }
      if (pick && rank[pick] < gear[pick].max) {
        options.pop()
        options.unshift(pick)
      }
    }
    this.options = options
    this.r.emit('level')
  }
  gather(dt) {
    let r = this.r,
      range = 8 + 3 * this.rank.mag,
      write = 0
    for (let f of this.loot) {
      f.age += dt
      let a = near(f, r.p),
        c = r.second?.v ? near(f, r.second.v) : Infinity,
        primary = r.v ? near(f, r.v) : Infinity,
        b = min(primary, c),
        d = min(a, b)
      if (
        f.age > 0.12 &&
        (d < range || (f.gold && d < range + 7) || f.chase || this.pullUntil > r.time)
      ) {
        f.chase = true
        const target = a < b ? r.p : c < primary ? r.second.v : r.v
        const w = min(1, (dt * max(42, d * 4.7)) / (d || 1))
        f.x += (target.x - f.x) * w
        f.z += (target.z - f.z) * w
        if (d < 1.7) {
          this.picked++
          if (b < a) this.vaultPicked++
          if (target === r.second?.v) this.secondPicked++
          this.xp += f.n
          if (f.gold) {
            this.pullUntil = r.time + 1.8
            this.heal(26)
            r.emit('cache')
          }
          r.emit('xp', { gold: f.gold })
          continue
        }
      }
      if (f.age < 24 && d < 105) this.loot[write++] = f
    }
    this.loot.length = write
    if (this.xp >= this.need) {
      this.xp -= this.need
      this.level++
      this.need = 14 + this.level * 16
      this.draft()
    }
  }
  after(dt, first) {
    let r = this.r,
      p = r.p,
      v = r.v || p,
      inner = r.second?.v,
      t = r.time,
      rank = this.rank
    if (r.over) return
    if (this.tick >= LIMIT * 120) {
      r.over = true
      r.cause = 'Lockdown sealed'
      r.emit('end', { b: p })
      return
    }
    let shock = false
    for (let i = first; i < r.events.length; i++) {
      let e = r.events[i]
      if (e.type === 'collapse') {
        this.drop(e.o, e.depth > 1 ? 3 : 5)
        shock = true
      }
      if (e.type === 'wrap') {
        this.drop(e.pole, 3)
        shock = true
      }
      if (e.type === 'boost') {
        if (r.boost > 0.47) this.heal(eligible(this, 'fire') ? 2 : 1)
        r.boost *= 1 + rank.tank * 0.25
        shock = true
      }
      if (
        e.type === 'break' &&
        e.o.type !== 'shop' &&
        (near(v, e.o) < 3.2 || (inner && near(inner, e.o) < 3.2))
      ) {
        shock = true
        if (!this.smallAt || t > this.smallAt) {
          this.drop(e.o, 2)
          this.smallAt = t + 0.28
        }
      }
      if (e.type === 'wreck' && (near(v, e.b) < 5 || (inner && near(inner, e.b) < 5))) shock = true
      if (!r.v && e.type === 'hit') shock = true
    }
    for (let e of this.effects) e.life -= dt
    this.effects = this.effects.filter((e) => e.life > 0)
    if (rank.quake && shock && t >= this.at.quake) {
      this.at.quake = t + (3.7 - 0.45 * rank.quake) * this.cooldown
      this.pulse(v, 7 + 2 * rank.quake, rank.quake + 1, 0xd283ff)
      if (inner) this.pulse(inner, 7 + 2 * rank.quake, rank.quake + 1, 0xffb245)
      if (eligible(this, 'quake')) this.pulse(p, r.v ? 13 : 10 + 2 * rank.quake, 3, 0xffc5f9)
    }
    if (t >= this.at.heal) {
      this.at.heal = t + 10
      if (rank.repair) this.heal(1 + rank.repair)
    }
    if (t >= this.at.wire) {
      let from = inner && this.innerZap ? inner : v,
        hit = new Set(),
        triedOther = false,
        n = rank.wire + 1
      for (let j = 0; j < n; j++) {
        let target,
          range = j === 0 ? 16 + rank.wire : 11
        for (let b of r.bodies)
          if (!b.dead && b.type === 'cop' && !hit.has(b)) {
            let d = near(from, b)
            if (d < range) {
              target = b
              range = d
            }
          }
        if (!target && !j && inner && !hit.size && !triedOther) {
          from = from === inner ? v : inner
          triedOther = true
          j--
          continue
        }
        if (!target) break
        if (!j && inner) this.innerZap = from === v
        hit.add(target)
        this.fx('arc', from, 1, 0x69efff, 0.23, target)
        this.harm(target, 1 + floor(rank.wire / 3), from, 'LIVE WIRE')
        from = target
      }
      this.at.wire = t + (hit.size ? (1.9 - rank.wire * 0.15) * this.cooldown : 0.13)
      if (hit.size) r.emit('zap')
    }
    if (
      rank.fire &&
      t >= this.at.fire &&
      (eligible(this, 'fire') || r.drift > 0.42 || Math.abs(r.slide) > 3.8)
    ) {
      this.trail.push({
        x: p.x - sin(p.a) * 2,
        z: p.z + cos(p.a) * 2,
        a: p.a,
        end: t + 1.5 + 0.7 * rank.fire,
      })
      this.at.fire = t + 0.09
    }
    while (this.trail[0]?.end < t) this.trail.shift()
    let count = 0
    for (let orbit = 0; orbit < (eligible(this, 'saw') ? (inner ? 3 : 2) : 1); orbit++) {
      const origin = orbit === 2 ? inner : orbit ? v : p
      for (let j = 0; j < rank.saw; j++) {
        let a = ((t * 3.3) / this.cooldown + (2 * PI * j) / rank.saw) * (orbit ? -1 : 1),
          rad = orbit === 2 || (orbit && !r.v) ? 3.7 : 5 + 0.55 * rank.saw
        let f = (this.blades[count] ??= {})
        f.x = origin.x + rad * cos(a)
        f.z = origin.z + rad * sin(a)
        f.a = a
        count++
      }
    }
    this.blades.length = count
    if (this.tick % 4 === 0)
      for (let b of r.bodies) {
        if (b.dead || b.type !== 'cop') continue
        if (rank.saw && !(b.bladeAt > t) && this.blades.some((q) => near(q, b) < 2.54)) {
          b.bladeAt = t + 0.48
          this.harm(b, 2, p, 'FLYWHEEL')
        }
        if (
          rank.fire &&
          !(b.fireAt > t) &&
          this.trail.some((q) => Math.abs(q.x - b.x) < 3.25 && near(q, b) < 3.2)
        ) {
          b.fireAt = t + 0.34
          this.harm(b, 2 + floor(rank.fire / 2), p, 'BURNOUT')
        }
        if (
          eligible(this, 'wire') &&
          !(b.zapAt > t) &&
          (r.v
            ? r.tows.some((tow) => (tow.cable || tow.rope).some((q) => near(q, b) < 2.45))
            : near(p, b) < 4.5)
        ) {
          b.zapAt = t + 0.39
          this.harm(b, 3, inner && near(inner, b) < near(v, b) ? inner : v, 'GRIDLOCK')
        }
      }
    if (!r.over) this.gather(dt)
  }
}
