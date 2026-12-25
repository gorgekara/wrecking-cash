// Collision-bearing fragments share their transforms with the renderer.
// Each piece has a yawed footprint, a vertical interval and angular velocity.
export const MAX_DEBRIS = 160
const { sin, cos, abs, hypot, max, min } = Math
export function fragment(source, kind, x, y, z, w, h, d, m, a, vx, vy, vz, spin, paint, life = 2.65) {
  const post = kind === 'timber' || kind === 'mast'
  const tilt = post ? -1.12 : 0,
    spinX = post ? 4.6 : spin * 0.81
  const height = 0.5 * (abs(cos(tilt)) * h + abs(sin(tilt)) * d)
  return {
    type: 'fragment',
    kind,
    source,
    x,
    y: max(height + 0.13, y),
    z,
    w: w * 0.5,
    h: height,
    d: 0.5 * (abs(cos(tilt)) * d + abs(sin(tilt)) * h),
    halfH: h * 0.5,
    halfD: d * 0.5,
    tilt,
    spinX,
    m,
    im: 1 / m,
    ii: 12 / (m * (w * w + d * d)),
    a,
    vx,
    vy,
    vz,
    omega: spin,
    paint,
    age: 0,
    life,
    contacts: new Set(),
    bounces: 0,
  }
}
export function keep(run, f) {
  const pieces = run.debris
  if (pieces.length >= MAX_DEBRIS) {
    // Recycle a distant or nearly settled fragment before a fresh projectile.
    let idx = 0,
      highest = -1
    for (let i = 0; i < pieces.length; i++) {
      let b = pieces[i],
        rank = (b.x - run.p.x) ** 2 + (b.z - run.p.z) ** 2 + 90 * b.age + 100 * b.bounces
      if (rank > highest) {
        highest = rank
        idx = i
      }
    }
    pieces[idx] = f
  } else pieces.push(f)
}
export function fracture(run, o, source, vx, vz, x, z) {
  const q = run.scatter,
    pole = o.type === 'pole' || o.type === 'light',
    tree = o.type === 'tree'
  function add(...args) {
    keep(run, fragment(source, ...args))
  }
  if (tree || pole) {
    // The base tips away and the mast breaks into two heavy rails.
    let a = Math.atan2(vx, -vz)
    for (let i = 0; i < 2; i++) {
      let length = tree ? 2.67 : 3.05
      add(
        tree ? 'timber' : 'mast',
        o.x + (i - 0.5) * sin(a),
        0.7 + i * 1.67,
        o.z - (i - 0.5) * cos(a),
        tree ? 0.64 : 0.36,
        tree ? 0.6 : 0.36,
        length,
        tree ? 285 : 190,
        a + (q() - 0.5) * 0.8,
        vx * (0.64 + i * 0.18) + (q() - 0.5) * 4,
        2.4 + i * 2,
        vz * (0.64 + i * 0.18) + (q() - 0.5) * 4,
        (q() - 0.5) * 10,
        0,
        2.25,
      )
    }
  } else {
    let mass = { hydrant: 176, barrier: 247, bin: 146, crate: 215 }[o.type] || 130
    add(
      o.type,
      o.x,
      0.68,
      o.z,
      max(0.65, o.w * 2),
      o.type === 'barrier' ? 0.69 : 1.11,
      max(0.64, o.d * 2),
      mass,
      o.a,
      vx * 0.85 + (q() - 0.5) * 6,
      2.3 + q() * 3,
      vz * 0.85 + (q() - 0.5) * 6,
      (q() - 0.5) * 12,
      o.style,
      2.55,
    )
  }
}
export function advanceDebris(run, dt, contact, kick, hitBuilding) {
  if (!run.debris.length) return
  let live = 0
  for (let f of run.debris) {
    f.age += dt
    f.life -= dt
    if (f.life <= 0 || abs(f.x - run.p.x) > 65 || abs(f.z - run.p.z) > 65) continue
    let oldBase = f.y - f.h,
      oldDepth = f.d
    // Project the rotating fragment onto its yaw-aligned footprint and
    // vertical interval. Ground impacts dissipate spin as well as translation.
    f.tilt += f.spinX * dt
    const sn = abs(sin(f.tilt)),
      cs = abs(cos(f.tilt))
    f.d = f.halfD * cs + f.halfH * sn
    f.h = f.halfD * sn + f.halfH * cs
    f.x += f.vx * dt
    f.z += f.vz * dt
    f.vy -= 18 * dt
    f.y += f.vy * dt
    f.a += f.omega * dt
    let speed = hypot(f.vx, f.vz)
    if (f.y < f.h + 0.11 || f.pivot) {
      f.y = f.h + 0.11
      let upright = f.kind === 'wall' && f.halfH > f.halfD && abs(Math.cos(f.tilt)) > 0.14
      if (!f.pivot && f.vy < -2.65) {
        f.bounces++
        f.vy *= -0.32
        f.vx *= 0.78
        f.vz *= 0.78
        f.omega *= 0.68
        f.spinX *= upright ? 0.76 : -0.52
        if (f.vy > 2.7 && f.m > 340) run.emit('stone', { x: f.x, z: f.z })
      } else {
        f.vy = 0
        let k = max(0, 1 - (10 * dt) / max(0.1, speed))
        f.vx *= k
        f.vz *= k
        f.omega *= 0.976
        if (upright) {
          // Hinge at the lower corner under gravity. A new car impact
          // may lift the piece off the ground again.
          f.pivot = true
          let sign = Math.sign(f.spinX || Math.sin(2 * f.tilt) || 1)
          f.spinX = sign * min(3.8, max(0.63, abs(f.spinX)) + dt * 5 * abs(Math.sin(f.tilt)))
        } else {
          f.pivot = false
          f.spinX *= 0.56
          const flat = f.halfH < f.halfD ? 0 : Math.PI / 2
          const rest = flat + Math.PI * Math.round((f.tilt - flat) / Math.PI)
          f.tilt += max(-dt * 1.8, min(dt * 1.8, (rest - f.tilt) * 0.12))
        }
      }
    }
    run.debris[live++] = f
    if (f.life > 0.18) hitBuilding(run, f, oldBase, oldDepth, dt, contact, kick)
    // Loose sheets lying flat can be driven over. A moving or tipping
    // fragment remains dangerous until it drops below the wheel hubs.
    if (f.part && f.y + f.h < 0.84 && speed < 4 && abs(f.spinX) < 0.55) continue
    if (f.y - f.h > 3.45 || f.life < 0.19 || f.age < 0.041) continue
    for (let b of run.bodies) {
      if (b.dead || abs(f.x - b.x) > 7.6 || abs(f.z - b.z) > 7.6 || f.contacts.has(b)) continue
      let player = b === run.p,
        safe = b.type === 'vault',
        height = safe ? (2.75 * b.d) / 1.43 : player ? 1.48 : b.heavy ? 2 : 1.62
      if (f.y - f.h > height || f.y + f.h < 0.17) continue
      let k = contact(f, b)
      if (!k) continue
      if (
        (player && run.time < b.protectedUntil) ||
        b === f.source ||
        (player && f.age < 0.33) ||
        (safe && f.age < 0.12)
      ) {
        // A car already crossing its own wall shouldn't be shot by it on spawn.
        f.contacts.add(b)
        continue
      }
      let { nx, nz, x, z, speed: closing } = k,
        rx = f.x + x - b.x,
        rz = f.z + z - b.z
      const top = oldBase >= height - 0.035 && f.vy < -0.5
      const vertical = top ? -f.vy : 0
      if (closing < 0.6 && !top) continue
      const eff = 1 / (f.im + b.im + (x * nz - z * nx) ** 2 * f.ii + (rx * nz - rz * nx) ** 2 * b.ii)
      let j = max(0, closing) * eff * (top ? 0.48 : 1.29)
      let roof = (vertical * 1.31) / (f.im + b.im)
      const impact = hypot(j, roof * 0.94),
        dv = impact * b.im
      // Crumpling absorbs energy. Only a fraction of a roof impact acts in-plane.
      let horizontal = min(j + roof * 0.13, player ? b.m * 2.75 : 15500)
      kick(b, rx, rz, nx * horizontal, nz * horizontal)
      kick(f, x, z, -nx * horizontal, -nz * horizontal)
      if (top) f.y = height + f.h + 0.005
      else {
        let correction = min(0.44, k.depth + 0.004)
        f.x -= nx * correction
        f.z -= nz * correction
      }
      f.spinX = max(-8, min(8, f.spinX + horizontal * f.im * 0.126))
      f.omega = max(-12, min(12, f.omega))
      f.vy = top ? max(1, f.vy + roof * f.im) : max(f.vy, min(5, 1 + dv * 0.57))
      if (f.vy > 1) f.pivot = false
      f.contacts.add(b)
      if (safe || dv < 0.52) continue
      if (player) b.protectedUntil = run.time + 0.24
      const liveImpact = top || !f.part || speed > 3.4 || f.y - f.h > 0.45 || abs(f.spinX) > 1.5
      let threshold = b.heavy ? 6.1 : b.type === 'cop' ? 4.15 : 3.75
      if (f.part && !top) threshold += b.heavy ? 2.7 : 2.15
      const fatal = !player && liveImpact && dv >= threshold
      if (!player) {
        b.stun = max(b.stun, min(0.91, 0.083 * dv + 0.06))
        b.paid = true
      }
      b.roll += max(-0.23, min(0.23, (nx * cos(b.a) + nz * sin(b.a)) * dv * 0.04))
      b.pitch -= min(0.16, roof * b.im * 0.026)
      if (fatal || !b.nextDebris || run.time > b.nextDebris) {
        b.nextDebris = run.time + 0.21
        run.emit('debrisHit', {
          x: f.x + x,
          y: min(f.y, height),
          z: f.z + z,
          b,
          kind: f.kind,
          dv,
          top,
          wreck: fatal,
        })
      }
      if (fatal) run.wreck(b, k, min(32, 10 + dv * 1.95), 'DEBRIS KO')
      else if (player && dv > 4.55 && f.source !== run.p && f.source?.type !== 'vault' && f.age > 0.47)
        run.hurt(5, 'Flying debris')
      if (fatal || dv > 3.5) f.life = min(0.52, f.life)
    }
  }
  run.debris.length = live
}
