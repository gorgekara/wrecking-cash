// Contact between the moving links creates a temporary braid. Its centre is
// a moving contact connecting four tension-only spans.
// Heights determine whether a real crossover occurs and which strand is on top.
const { abs, atan2, sin, cos, hypot, max, min, PI, sign, sqrt } = Math
const clamp = (v, l, h) => max(l, min(h, v))
const norm = (a) => atan2(sin(a), cos(a))
const dist = (a, b) => hypot(b.x - a.x, b.z - a.z)
function sample(tow, t) {
  const points = (tow.sweepPoints ??= [])
  const rope = tow.rope
  for (let i = 0; i < rope.length; i++) {
    let q = rope[i],
      a = (points[i] ??= {})
    a.x = q.x + ((q.oldX ?? q.x) - q.x) * t
    a.z = q.z + ((q.oldZ ?? q.z) - q.z) * t
    a.y = q.y + ((q.lastY ?? q.y) - q.y) * t
  }
  points.length = rope.length
  return points
}
export function crossover(run) {
  const second = run.second
  // Sweep at a fraction of a link, not just once per rendered frame.
  let motion = 0
  for (const tow of run.tows)
    for (const q of tow.rope)
      motion = max(motion, abs(q.x - (q.oldX ?? q.x)), abs(q.z - (q.oldZ ?? q.z)))
  const steps = clamp(Math.ceil(motion / 0.19), 1, 6)
  for (let step = 0; step < steps; step++) {
    const t = step / steps,
      a = sample(run, t),
      b = sample(second, t)
    for (let i = a.length - 3; i >= 2; i--) {
      const x = a[i],
        dx = a[i + 1].x - x.x,
        dz = a[i + 1].z - x.z
      for (let j = b.length - 3; j >= 2; j--) {
        let y = b[j],
          ex = b[j + 1].x - y.x,
          ez = b[j + 1].z - y.z
        const rx = y.x - x.x,
          rz = y.z - x.z
        if (abs(rx) > abs(dx) + abs(ex) || abs(rz) > abs(dz) + abs(ez)) continue
        const cross = dx * ez - dz * ex
        if (abs(cross) < 0.017) continue
        const u = (rx * ez - rz * ex) / cross,
          v = (rx * dz - rz * dx) / cross
        if (u < 0 || v < 0 || u > 1 || v > 1) continue
        const dy = x.y + u * (a[i + 1].y - x.y) - y.y - v * (b[j + 1].y - y.y)
        if (abs(dy) > 0.37) continue
        const hit = { x: x.x + u * dx, z: x.z + u * dz, over: dy >= 0 ? 1 : -1, along: [i + u, j + v] }
        if (dist(hit, a[0]) < 2.0 || dist(hit, b[0]) < 1.88) continue
        if (dist(hit, run.v) < run.v.d + 0.42 || dist(hit, second.v) < second.v.d + 0.42) continue
        if (
          run.tows.some(
            (tow) => dist(tow.rope[0], hit) + dist(hit, tow.rope.at(-1)) > tow.load.len + 0.32,
          )
        )
          continue
        return hit
      }
    }
  }
}
function engage(r, c) {
  const p = r.p
  const k = (r.tangle = {
    x: c.x,
    z: c.z,
    vx: 0,
    vz: 0,
    im: 1 / 128,
    age: 0,
    slack: 0,
    force: 0,
    direction: sign(abs(p.omega) > 0.25 ? p.omega : r.steer) || 1,
    yaw: p.a,
    bearing: atan2(c.x - p.x, p.z - c.z),
    over: c.over,
    wind: 0.52,
    arms: [],
    spans: [],
  })
  for (const [side, tow] of r.tows.entries()) {
    const rope = tow.rope,
      a = rope[0],
      b = rope.at(-1),
      j = clamp(Math.round(c.along[side]), 2, rope.length - 3)
    const len = tow.load.len
    const lead = clamp((len * c.along[side]) / (rope.length - 1), dist(a, k), len - dist(k, b))
    const arm = { tow, j, lead, tail: len - lead }
    k.arms.push(arm)
    k.spans.push({ arm, anchor: a, front: true }, { arm, anchor: b, front: false })
    k.vx += rope[j].vx * 0.5
    k.vz += rope[j].vz * 0.5
  }
  r.tangles++
  r.emit('tangle', { x: k.x, z: k.z, direction: k.direction })
  return k
}
function release(r, why) {
  let k = r.tangle
  if (why === 'reverse') r.unwinds++
  r.emit('untangle', { x: k.x, z: k.z, why })
  r.tangle = null
  r.lastRelease = why
  r.releaseTime = r.time
  r.tieReady = r.time + (why === 'reverse' ? 3.15 : 2.05)
}
function prepare(k, s, dt) {
  const a = s.anchor,
    b = a.b,
    dx = k.x - a.x,
    dz = k.z - a.z
  const d = hypot(dx, dz) || 0.001
  s.x = dx / d
  s.z = dz / d
  s.torque = a.dx * s.z - a.dz * s.x
  s.inv = k.im + b.im + s.torque * s.torque * b.ii
  const slack = (s.front ? s.arm.lead - k.takeup : s.arm.tail) - d
  // Bias only a stretched span, with a low speed limit under sudden shock.
  s.bias = clamp((slack > 0 ? slack : slack * 0.18) / dt, -4, 55)
  s.impulse = 0
  return slack
}
function pull(k, s) {
  const b = s.anchor.b
  const rate = (k.vx - b.vx) * s.x + (k.vz - b.vz) * s.z - b.omega * s.torque
  const total = clamp(s.impulse + (rate - s.bias) / s.inv, 0, 3600)
  const j = total - s.impulse
  if (!j) return
  s.impulse = total
  k.vx -= j * s.x * k.im
  k.vz -= j * s.z * k.im
  b.vx += j * s.x * b.im
  b.vz += j * s.z * b.im
  b.omega += j * s.torque * b.ii
}
// Reconstruct the actual link centres along the tightened span and the
// two free tails. Velocities survive release, so the loads coast apart.
function lay(k, arm, side) {
  const rope = arm.tow.rope,
    n = rope.length - 1,
    a = rope[0],
    b = rope[n],
    j = arm.j
  const dx = k.x - a.x,
    dz = k.z - a.z,
    len = hypot(dx, dz) || 0.01
  const sx = dz / len,
    sz = -dx / len
  const tdx = b.x - k.x,
    tdz = b.z - k.z,
    tail = hypot(tdx, tdz) || 0.01
  const bow = min(0.85, sqrt(max(0, arm.tail ** 2 - tail ** 2)) * 0.38)
  const phase = k.direction * (0.84 * PI + k.wind * 1.24)
  const hand = side ? 1 : -1
  const entrance = clamp(k.age * 8, 0, 1)
  for (let i = 1; i < n; i++) {
    const q = rope[i],
      front = i <= j
    const u = front ? i / j : (i - j) / (n - j)
    const t = front ? u : 1 - u
    const end = front ? a : b
    const angle = phase * (front ? u : 1)
    const width = hand * 0.225 * min(1, 3 * t)
    let split = width * sin(angle) * k.over
    let x = end.x + (k.x - end.x) * t + sx * split,
      z = end.z + (k.z - end.z) * t + sz * split
    if (!front) {
      x += (hand * bow * sin(PI * u) * tdz) / tail
      z -= (hand * bow * sin(PI * u) * tdx) / tail
    }
    const y = max(
      0.16,
      end.y + (0.54 - end.y) * t + width * cos(angle) - (!front ? min(0.36, bow) * sin(PI * t) : 0),
    )
    q.x += (x - q.x) * entrance
    q.z += (z - q.z) * entrance
    q.y += (y - q.y) * entrance
    q.vx = (end.b.vx - end.b.omega * end.dz) * (1 - t) + k.vx * t
    q.vz = (end.b.vz + end.b.omega * end.dx) * (1 - t) + k.vz * t
    q.vy = 0
  }
}
export function couple(r, dt) {
  const u = r.second,
    p = r.p
  if (!u?.v) return
  // A street anchor is a hard constraint. It peels the braid open rather
  // than letting an inter-chain catch pull a strand through a lamp.
  if (r.snag || u.snag) {
    if (r.tangle) release(r, 'post')
    return
  }
  let k = r.tangle
  if (!k) {
    if (r.time < r.tieReady || u.v.age < 0.38 || abs(p.omega) < 0.55 || r.speed < 5) return
    const hit = crossover(r)
    if (!hit) return
    k = engage(r, hit)
  }
  k.age += dt
  const bearing = atan2(k.x - p.x, p.z - k.z)
  // Integrate physical yaw, not a button. Reverse slip pays the chain out
  // faster. Idle steering can also release a loose or unloaded bundle.
  const yaw = norm(p.a - k.yaw),
    sweep = norm(bearing - k.bearing)
  const spin = (yaw - 0.17 * sweep) * k.direction
  k.yaw = p.a
  k.bearing = bearing
  k.wind = min(1.52, k.wind + spin * (spin < 0 ? 1.15 + 1.55 * r.drift : 0.75))
  if (k.wind <= 0.035) return release(r, 'reverse')
  if (k.slack > 0.74 || dist(k, p) < 1.24) return release(r, 'slack')
  k.takeup = min(k.age * 2, 0.15 + 0.28 * k.wind)
  let gap = Infinity
  for (let s of k.spans) gap = min(gap, prepare(k, s, dt))
  k.slack = gap > 0.1 || r.speed < 3 || abs(p.omega) < 0.18 ? k.slack + dt : max(0, k.slack - dt)
  if (gap < -0.94) return release(r, 'overload')
  for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) pull(k, k.spans[i % 2 ? 3 - j : j])
  k.force = 0
  for (const s of k.spans) {
    s.arm.tow.tension = max(s.arm.tow.tension, s.impulse / dt)
    k.force += s.impulse / dt
  }
  const speed = hypot(k.vx, k.vz)
  if (speed > 52) {
    k.vx *= 52 / speed
    k.vz *= 52 / speed
  }
  k.x += k.vx * dt
  k.z += k.vz * dt
  for (let i = 0; i < 2; i++) lay(k, k.arms[i], i)
}
