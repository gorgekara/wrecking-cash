// Load-bearing bays, hanging upper walls and a nine-plate roof.
// Panels use the same yaw and dimensions for contact, release and drawing.
import { fragment, keep } from './debris.js'
const { abs, sin, cos, PI, max, min, hypot, sqrt } = Math
const side = PI / 2
export function frame(o) {
  if (o.parts) return o.parts
  const parts = (o.parts = [])
  function panel(kind, x, y, z, a, w, h, d, bay, strength, m) {
    parts.push({
      kind,
      id: parts.length,
      bay,
      x: o.x + x,
      y,
      z: o.z + z,
      a,
      w: w / 2,
      h: h / 2,
      d: d / 2,
      vx: 0,
      vz: 0,
      omega: 0,
      im: 0,
      ii: 0,
      damage: 0,
      strength: strength * ([0, 2, 3, 8].includes(o.style) ? 1.38 : 1),
      m,
    })
  }
  let base = 4.42,
    upper = o.h - base - 0.2
  for (let level = 0; level < 2; level++)
    for (let i = 0; i < 4; i++) {
      let a = i * side
      for (let k = -1; k <= 1; k++) {
        let x = k * 3.9,
          z = 5.56,
          id = i * 3 + k + 1
        panel(
          level ? 'upper' : 'base',
          x * cos(a) - z * sin(a),
          level ? base + upper / 2 : base / 2,
          x * sin(a) + z * cos(a),
          a,
          3.88,
          level ? upper : base,
          0.57,
          id,
          level ? 38000 : 49000,
          level ? max(400, upper * 393) : 1560,
        )
      }
    }
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const supports = []
      if (j === 1) supports.push(i + 1)
      if (i === -1) supports.push(j + 4)
      if (j === -1) supports.push(7 - i)
      if (i === 1) supports.push(10 - j)
      panel('roof', i * 3.91, o.h, j * 3.91, 0, 3.89, 0.42, 3.89, supports, 68000, 1630)
    }
  return parts
}
const missing = (p) => !!(p.gone || p.yield)
function buckle(run, o, q, cause, vx, vz, delay, direct = false) {
  if (missing(q)) return
  q.yield = { cause, vx, vz, delay, total: delay, direct }
  q.damage = 1
  run.structures.add(o)
}
// Vary the failure time with lost bearing area and distance to the breach.
// A large hit can fracture its own lintel and adjacent columns immediately.
// Other buildings are never consulted here.
function support(run, o, cause) {
  const parts = o.parts
  let bases = 0,
    upper = 0,
    cracked = 0,
    plates = 0
  for (let i = 0; i < 12; i++) {
    let p = parts[i],
      q = parts[i + 12]
    if (missing(p)) {
      bases++
      buckle(run, o, q, p.yield?.cause || cause, 0, 0, 0.12 + 0.025 * (i % 3))
    }
    if (missing(q)) upper++
    cracked += p.damage
  }
  for (let i = 24; i < 33; i++) {
    let q = parts[i]
    if (q.bay.length && q.bay.every((j) => missing(parts[12 + j])))
      buckle(run, o, q, cause, 0, 0, 0.18 + 0.04 * q.bay.length)
    if (missing(q)) plates++
  }
  if (plates >= 3) buckle(run, o, parts[28], cause, 0, 0, 0.24)
  if (o.failing) return
  // Compare the remaining perimeter capacity with the gravity load.
  let loss = bases + 0.48 * (cracked - bases) + 0.54 * max(0, upper - bases) + 0.26 * plates
  if (loss < 3.34 - (o.h - 5) * 0.052) return
  o.failing = true
  o.cause = cause
  const { x, y, z, source, trail } = cause
  let depth = trail.length + 1
  run.collapses++
  run.longest = Math.max(run.longest, depth)
  if (source?.type === 'vault') run.demolitions++
  if (depth > 1) run.award(150 + depth * 150, 'CHAIN REACTION ×' + depth, o, false)
  else if (source?.type === 'vault') run.award(450, 'DEMOLITION', o)
  else if (source === run.p) run.award(100, 'BREACH', o, false)
  else run.award(350, 'RICOCHET', o)
  run.emit('collapse', { o, x, y, z, depth, trail })
  // Nearest overloaded columns go first. The roof briefly bridges the gap.
  for (let q of parts) {
    if (missing(q)) continue
    let dist = hypot(x - q.x, z - q.z)
    let delay = 0.066 + dist * 0.031 + (q.kind === 'upper' ? 0.137 : q.kind === 'roof' ? 0.285 : 0)
    buckle(run, o, q, cause, 0, 0, delay * (1 - 0.4 * q.damage))
  }
}
// Incoming energy in joules. A detached piece can only start a new branch
// by making contact with an actual intact bay at the appropriate height.
export function damage(run, o, q, energy, source, x, y, z, vx, vz, trail = []) {
  if (o.dead || missing(q) || energy < 2400 || trail.includes(o)) return false
  o.damaged = true
  const cause = { x, y, z, source, trail }
  let fraction = min(9, energy / q.strength)
  let before = q.damage
  q.damage = min(1, q.damage + fraction)
  if (q.damage >= 1) {
    buckle(run, o, q, cause, vx, vz, 0, true)
    // A bending wave spreads through this ring only, decaying rapidly at corners.
    if (q.kind !== 'roof') {
      for (let j of [-2, -1, 1, 2]) {
        let next = o.parts[(q.kind === 'upper' ? 12 : 0) + ((q.bay + j + 12) % 12)]
        if (missing(next)) continue
        let wave = fraction * (abs(j) === 1 ? 0.315 : 0.105)
        next.damage = min(1, next.damage + wave)
        if (next.damage >= 1) buckle(run, o, next, cause, vx * 0.44, vz * 0.44, 0.043 * abs(j), true)
      }
    }
    support(run, o, cause)
  } else if (q.kind === 'base' && q.damage > 0.38) support(run, o, cause)
  if (fraction > 0.16 && before < 1)
    run.emit('fracture', { o, x, y, z, energy, part: q.id, breached: !!q.yield })
  return !!q.yield
}
export function strike(run, o, b, contact, collide, wreck = false) {
  let player = b === run.p,
    v = b.type === 'vault'
  let height = wreck ? b.y + 1.8 : v ? (b === run.second?.v ? (2.9 * b.d) / 1.43 : 2.9) : 1.65
  let bottom = wreck ? b.y : 0
  let k,
    hit,
    best = -Infinity
  for (let q of frame(o)) {
    if (q.gone || q.y + q.h < bottom || q.y - q.h > height) continue
    let c = contact(b, q)
    if (!c) continue
    let rank = c.depth + max(0, c.speed) * 0.007
    if (rank > best) {
      best = rank
      k = c
      hit = q
    }
  }
  if (!hit) return
  if (!player && !v && !wreck) {
    collide(b, hit, k, 0.18)
    return
  }
  if (hit.yield) return
  let key = player ? 'carNext' : v ? (b === run.second?.v ? 'innerNext' : 'vaultNext') : 'wreckNext'
  let speed = hypot(b.vx, b.vz)
  if (o[key] > run.time || speed < 3.1 || k.speed < 0.45) {
    if (!wreck && k.speed > 0) collide(b, hit, k, 0.09)
    return
  }
  let closing = min(42, max(0, k.speed) * 0.88 + speed * 0.24)
  let energy = b.m * 0.5 * closing ** 2 * (v ? 1.14 : wreck ? 0.74 : 0.72)
  o[key] = run.time + 0.058
  let x = b.x + k.x,
    z = b.z + k.z,
    y = wreck ? b.y + 0.72 : 1.15
  let broken = damage(run, o, hit, energy, b, x, y, z, b.vx, b.vz)
  if (!broken) {
    if (!wreck) collide(b, hit, k, 0.18)
    if (player && closing > 5) run.hurt(8, 'Clipped a wall')
    return
  }
  if (wreck) {
    b.vx *= -0.39
    b.vz *= -0.39
    b.vy = 4
  } else {
    if (player) run.hurt(19, 'Smashed storefront')
    let speedCost = min(v ? 0.29 : 0.4, (hit.strength / max(1, energy)) * 0.74)
    b.vx *= 1 - speedCost
    b.vz *= 1 - speedCost
    b.omega += (k.x * k.nz - k.z * k.nx) * -min(1.9, closing * 0.065)
  }
}
function release(run, o, q) {
  let { cause, vx, vz, direct } = q.yield
  let { source, x, z, trail } = cause
  q.gone = true
  let roof = q.kind === 'roof',
    s = -sin(q.a),
    c = cos(q.a),
    a = q.a
  if (roof) {
    a = Math.atan2(o.x - q.x, q.z - o.z)
    s = -sin(a)
    c = cos(a)
  }
  let fall = sqrt(2 * 18 * max(0.85, q.y))
  // The unsupported upper face topples about its sill. As it breaks free,
  // vertical potential becomes lateral motion and angular momentum.
  let kick = fall * (roof ? 0.28 : q.kind === 'upper' ? 0.46 : 0.5)
  let dx = q.x - x,
    dz = q.z - z,
    denom = hypot(dx, dz) || 1
  let out = direct ? 1.15 : kick
  let px = vx * 0.51 + out * s + (dx / denom) * (direct ? 0.85 : 1.95)
  let pz = vz * 0.51 + out * c + (dz / denom) * (direct ? 0.85 : 1.95)
  let vy = direct ? min(4.2, hypot(vx, vz) * 0.139) : -0.85
  let f = fragment(
    source,
    roof ? 'roof' : 'wall',
    q.x,
    q.y,
    q.z,
    2 * q.w,
    2 * q.h,
    2 * q.d,
    q.m,
    a,
    px,
    vy,
    pz,
    (run.scatter() - 0.5) * (direct ? 3.15 : 1.18),
    o.style,
    roof ? 3.55 : 3.1,
  )
  f.part = q
  f.owner = o
  f.trail = [...trail, o]
  f.spinX = roof
    ? (run.scatter() - 0.5) * 2.1
    : Math.sign(px * s + pz * c || 1) * min(3.6, (0.79 * fall) / max(1.75, q.h * 1.6))
  f.tilt = q.lean || 0
  f.d = f.halfD * abs(cos(f.tilt)) + f.halfH * abs(sin(f.tilt))
  f.h = f.halfH * abs(cos(f.tilt)) + f.halfD * abs(sin(f.tilt))
  f.vy = vy
  keep(run, f)
  run.emit('drop', { o, q, x: q.x, y: q.y, z: q.z })
}
export function advanceStructures(run, dt) {
  for (let o of run.structures) {
    let count = 0,
      pending = false
    for (let q of o.parts) {
      if (q.gone) continue
      if (q.yield) {
        let f = q.yield
        f.delay -= dt
        if (f.delay <= 0) {
          release(run, o, q)
          continue
        }
        let u = 1 - f.delay / f.total
        q.lean = (q.kind === 'roof' ? 0.083 : 0.033) * u * u
        q.sag = (q.kind === 'roof' ? 0.39 : 0.11) * u * u
        pending = true
      }
      count++
    }
    if (!pending) run.structures.delete(o)
    if (count === 0 && !o.dead) {
      o.dead = true
      run.emit('break', { o, vx: 0, vz: 0, x: o.x, z: o.z })
    }
  }
}
// A block's entire building footprint is 16 m from the nearest grid seam.
// A moving fragment's bounding radius is < 5 m. One tile lookup suffices.
export function hitBuilding(run, f, oldBase, oldDepth, dt, contact, kick) {
  const i = Math.floor(f.x / 56),
    j = Math.ceil(f.z / 56)
  if (abs(f.x - 56 * i - 28) > 17 || abs(f.z - 56 * j + 28) > 17) return
  const tile = run.tiles.get(i + ',' + j)
  if (!tile?.shops) return
  const radius = hypot(f.w, f.d)
  for (let o of tile.shops) {
    if (
      o === f.owner ||
      o.dead ||
      abs(o.x - f.x) > 6 + radius ||
      abs(o.z - f.z) > 6 + radius ||
      f.y - f.h > o.h + 0.22
    )
      continue
    let best = -Infinity,
      q,
      k,
      top = false,
      closing = 0
    for (let part of frame(o)) {
      if (missing(part) || part.y - part.h > f.y + f.h || part.y + part.h < f.y - f.h) continue
      if (abs(f.x - part.x) > radius + part.w + part.d || abs(f.z - part.z) > radius + part.w + part.d)
        continue
      let c = contact(f, part)
      if (!c) continue
      let above = oldBase >= part.y + part.h - 0.015 && f.vy < 0
      // The advancing edge of a toppling panel can crush an adjacent
      // facade before the center of mass reaches it.
      let edge = 0.69 * min(12, max(0, (f.d - oldDepth) / dt)) * abs(-sin(f.a) * c.nx + cos(f.a) * c.nz)
      let speed = above ? -f.vy : max(0, c.speed + edge)
      let rank = above ? 100 + speed : speed + min(0.15, c.depth)
      if (rank > best) {
        q = part
        k = c
        best = rank
        top = above
        closing = speed
      }
    }
    if (!q) continue
    let x = f.x + k.x,
      z = f.z + k.z
    let y = min(q.y + q.h, max(q.y - q.h, f.y))
    let energy = 0.5 * f.m * min(32, closing) ** 2
    let first = !f.contacts.has(o),
      broken = false
    let px = f.vx,
      pz = f.vz
    if (first && energy >= 2400 && !o.failing) {
      f.contacts.add(o)
      broken = damage(run, o, q, energy, f.source, x, y, z, px, pz, f.trail)
      run.emit('structHit', { o, from: f.owner, f, x, y, z, part: q.id, energy, broken, top })
    }
    if (top) {
      f.y = q.y + q.h + f.h + 0.004
      f.pivot = false
      f.vy = abs(f.vy) * 0.24
      f.vx *= 0.72
      f.vz *= 0.72
      f.spinX *= -0.37
    } else {
      if (!broken) {
        f.x -= k.nx * (k.depth + 0.001)
        f.z -= k.nz * (k.depth + 0.001)
      }
      if (closing > 0) {
        let arm = k.x * k.nz - k.z * k.nx
        let j = (max(0, k.speed) * (broken ? 0.76 : 1.32)) / (f.im + arm * arm * f.ii)
        kick(f, k.x, k.z, -j * k.nx, -j * k.nz)
        f.vx *= 0.86
        f.vz *= 0.86
        f.omega *= 0.56
        f.spinX *= -0.28
      }
    }
  }
}
