// Signed offset circles give the common external tangent on a C bend
// and the common internal tangent on an S bend. The sign is the winding.
const { hypot, sin, cos, atan2, max, min, abs, ceil, PI } = Math
export const RADIUS = 0.51,
  MAX_HOOKS = 4
const norm = (a) => atan2(sin(a), cos(a))
export function route(a, b, hooks) {
  const legs = [],
    arcs = []
  let prev = a,
    offset = 0,
    length = 0
  for (let i = 0; i <= hooks.length; i++) {
    let h = hooks[i],
      next = h ? h.pole : b,
      off = h ? h.side * RADIUS : 0
    let dx = next.x - prev.x,
      dz = next.z - prev.z,
      d = hypot(dx, dz)
    if (d <= abs(offset - off) + 1e-6) return { invalid: h ? i : i - 1 }
    let angle = atan2(dz, dx) + Math.asin((offset - off) / d)
    let ux = cos(angle),
      uz = sin(angle),
      len = Math.sqrt(d * d - (offset - off) ** 2)
    let leg = { x: prev.x + offset * uz, z: prev.z - offset * ux, ux, uz, len, angle }
    if (i) {
      let hook = hooks[i - 1],
        side = hook.side,
        incoming = legs[i - 1]
      let start = incoming.angle - (side * PI) / 2
      let wrap = hook.angle + norm(side * (leg.angle - incoming.angle) - hook.angle)
      if (wrap < -0.0001) return { invalid: i - 1 }
      wrap = max(0, wrap)
      let arc = wrap * RADIUS
      arcs.push({ start, side, angle: wrap, arc, pole: hook.pole })
      length += arc
    }
    legs.push(leg)
    length += len
    prev = next
    offset = off
  }
  return { length, legs, arcs }
}
function sweep(a, b, o) {
  // Subdivide each moving segment by the larger endpoint displacement.
  let ax = a.oldX ?? a.x,
    az = a.oldZ ?? a.z,
    bx = b.oldX ?? b.x,
    bz = b.oldZ ?? b.z
  let dx = a.x - ax,
    dz = a.z - az,
    ex = b.x - bx,
    ez = b.z - bz
  let steps = max(1, ceil(max(hypot(dx, dz), hypot(ex, ez)) / 0.11))
  for (let j = 0; j <= steps; j++) {
    let t = j / steps,
      x = ax + t * dx - o.x,
      z = az + t * dz - o.z,
      l = bx + t * ex - o.x - x,
      k = bz + t * ez - o.z - z
    let u = min(1, max(0, -(x * l + z * k) / (l * l + k * k || 1)))
    if ((x + u * l) ** 2 + (z + u * k) ** 2 <= RADIUS ** 2)
      return { side: Math.sign(x * k - z * l) || 1, t, u }
  }
  return 0
}
function insert(run, a, b, g) {
  let hooks = run.hooks,
    r = run.rope
  if (run.opts.empty || hooks.length >= MAX_HOOKS) return g
  let minX = min(a.x, b.x) - 4,
    maxX = max(a.x, b.x) + 4,
    minZ = min(a.z, b.z) - 4,
    maxZ = max(a.z, b.z) + 4
  let nearby = []
  for (let t of run.tiles.values()) {
    if (t.x + 10 > maxX || t.x + 46 < minX || t.z - 46 > maxZ || t.z - 10 < minZ) continue
    for (let o of t.items) {
      if (
        o.dead ||
        !['pole', 'light', 'bollard'].includes(o.type) ||
        o.x < minX ||
        o.x > maxX ||
        o.z < minZ ||
        o.z > maxZ ||
        hooks.some((h) => h.pole === o)
      )
        continue
      nearby.push(o)
    }
  }
  // A fast whip may cross several obstacles in the same tick. Capture all
  // incident sides before redirecting any of the links and order by material
  // distance, independently of the order in which the city provided them.
  const crossed = new Map()
  if (!g) {
    for (let o of nearby) {
      for (let j = 1; j < r.length; j++) {
        let hit = sweep(r[j - 1], r[j], o)
        if (hit && (!crossed.has(o) || hit.t < crossed.get(o).t))
          crossed.set(o, { ...hit, along: j - 1 + hit.u })
      }
    }
    if (crossed.size > 1) {
      let all = [...crossed].sort((a, b) => a[1].along - b[1].along)
      let batch = all
        .slice(0, MAX_HOOKS)
        .map(([pole, hit]) => ({ pole, side: hit.side, angle: 0, age: 0, stress: 0, hooked: false }))
      let trial = route(a, b, batch)
      if (trial.invalid == null && trial.length <= run.load.len + 0.45) {
        hooks.push(...batch)
        nearby = nearby.filter((o) => !crossed.has(o))
        g = trial
      } else nearby.sort((a, b) => (crossed.get(a)?.t ?? 2) - (crossed.get(b)?.t ?? 2))
    }
  }
  // Consider both the swept free links and every span of the routed cable.
  // Adding a support can expose a second one in the same fixed step.
  for (let pass = 0; pass < MAX_HOOKS && hooks.length < MAX_HOOKS && nearby.length; pass++) {
    let added = false
    outer: for (let o of nearby) {
      if (o.dead) continue
      let side = 0
      if (!g) {
        side = crossed.get(o)?.side
        if (!side) continue
      }
      for (let i = 0; i <= hooks.length; i++) {
        if (g) {
          let l = g.legs[i],
            x = l.x - o.x,
            z = l.z - o.z,
            t = -x * l.ux - z * l.uz
          let cross = x * l.uz - z * l.ux
          if (t <= 0 || t >= l.len || abs(cross) > RADIUS) continue
          // Retain the incident side even on a very fast moving end span.
          let old = i === 0 ? a : b
          if ((i === 0 || i === hooks.length) && old.oldX != null) {
            let q = i === 0 ? hooks[0].pole : hooks.at(-1).pole
            let ox = old.oldX - o.x,
              oz = old.oldZ - o.z
            let before = (i === 0 ? 1 : -1) * (ox * (q.z - o.z) - oz * (q.x - o.x))
            if (before * cross < 0 && abs(cross) < 0.18) cross = before
          }
          side = Math.sign(cross) || 1
        }
        let h = { pole: o, side, angle: 0, age: 0, stress: 0, hooked: false }
        let candidate = hooks.slice()
        candidate.splice(i, 0, h)
        let trial = route(a, b, candidate)
        if (trial.invalid != null) continue
        // A loose folded loop can catch at full extension. If even the
        // shortest route is impossibly long, the new support tears out
        // instead of projecting the hitch to a distant location.
        if (trial.length > run.load.len + 0.45) {
          let prev = trial.legs[i],
            next = trial.legs[i + 1]
          run.emit('shear', { pole: o })
          run.breakProp(o, run.p, 8 * (next.ux - prev.ux), 8 * (next.uz - prev.uz), o.x, o.z)
          continue outer
        }
        hooks.splice(i, 0, h)
        nearby.splice(nearby.indexOf(o), 1)
        added = true
        g = trial
        break outer
      }
    }
    if (!added) break
  }
  return g
}
// A small arc gets its own visible link. Split tight arcs further whenever
// necessary to keep even the chords clear of the post. Keep the
// material chain for the free solver, resampling only on an extreme bend.
function lay(run, g, slack, dt) {
  const r = run.rope,
    a = r[0],
    b = r.at(-1),
    n = r.length - 1
  const pieces = []
  let used = 0
  for (let i = 0; i < g.legs.length; i++) {
    let l = g.legs[i]
    pieces.push({ l, count: 1 })
    used++
    let arc = g.arcs[i]
    if (arc && arc.angle > 0) {
      let count = ceil(arc.angle / 0.67)
      pieces.push({ arc, count })
      used += count
    }
  }
  while (used < n) {
    let best = null,
      ratio = -1
    for (let p of pieces)
      if (p.l && p.l.len / p.count > ratio) {
        best = p
        ratio = p.l.len / p.count
      }
    best.count++
    used++
  }
  let points = used === n ? r : [a, ...Array.from({ length: used - 1 }, () => ({ y: 0.43 })), b]
  run.cable = points
  const bow = min(0.58, 0.58 * Math.sqrt(max(0, slack - 0.09) / max(1, g.length)))
  let start = 0,
    k = 0,
    span = 0
  for (let { arc, l, count } of pieces) {
    const length = arc ? arc.arc : l.len
    for (let j = 1; j <= count; j++) {
      let q = points[++k],
        t = j / count
      if (q === b) continue
      if (arc) {
        let angle = arc.start + arc.side * arc.angle * t
        q.x = arc.pole.x + RADIUS * cos(angle)
        q.z = arc.pole.z + RADIUS * sin(angle)
      } else {
        let side = span ? g.arcs[span - 1].side : g.arcs[0].side
        if (span && span < g.arcs.length && side !== g.arcs[span].side) side *= cos(PI * t)
        let offset = side * bow * l.len * sin(PI * t)
        q.x = l.x + t * length * l.ux + offset * l.uz
        q.z = l.z + t * length * l.uz - offset * l.ux
      }
      let u = (start + t * length) / g.length
      let y = max(0.24, a.y + (b.y - a.y) * u - min(0.52, Math.sqrt(max(0, slack))) * sin(PI * u))
      q.vx = (1 - u) * (a.b.vx - a.dz * a.b.omega) + u * (b.b.vx - b.dz * b.b.omega)
      q.vz = (1 - u) * (a.b.vz + a.dx * a.b.omega) + u * (b.b.vz + b.dx * b.b.omega)
      q.vy = max(-3, min(3, (y - q.y) / dt))
      q.y = y
    }
    if (l) span++
    start += length
  }
  if (used > n) for (let i = 1; i < n; i++) Object.assign(r[i], points[Math.round((i * used) / n)])
}
export function detach(run, o) {
  let i = run.hooks.findIndex((h) => h.pole === o)
  if (i >= 0) run.hooks.splice(i, 1)
  run.snag = run.hooks[0] ?? null
}
export function solvePost(run, dt) {
  let r = run.rope,
    a = r[0],
    b = r.at(-1),
    hooks = run.hooks
  run.cable = null
  for (let i = hooks.length - 1; i >= 0; i--) {
    let o = hooks[i].pole
    if (o.dead || hypot(o.x - a.x, o.z - a.z) > run.load.len + 2) detach(run, o)
  }
  let g
  while (hooks.length) {
    let trial = route(a, b, hooks)
    if (trial.invalid == null) {
      g = trial
      break
    }
    let [lost] = hooks.splice(trial.invalid, 1)
    if (lost.hooked) run.emit('unwrap', { pole: lost.pole })
  }
  g = insert(run, a, b, g)
  run.snag = hooks[0] ?? null
  if (!g) {
    for (let q of r) {
      q.oldX = q.x
      q.oldZ = q.z
    }
    return false
  }
  let p = run.p,
    v = run.v
  const slack = Math.sqrt(run.load.len ** 2 - (a.y - b.y) ** 2) - g.length
  const { ux, uz } = g.legs[0],
    vx = -g.legs.at(-1).ux,
    vz = -g.legs.at(-1).uz
  const m = a.dx * uz - a.dz * ux,
    n = b.dx * vz - b.dz * vx
  const into = p.vx * ux + p.vz * uz + p.omega * m + v.vx * vx + v.vz * vz + v.omega * n
  const speed = max(0, -into - min(65, max(-10, (slack * (slack > 0 ? 1 : 0.32)) / dt)))
  const j = speed / (p.im + v.im + p.ii * m * m + v.ii * n * n)
  p.vx += j * p.im * ux
  p.vz += j * p.im * uz
  p.omega += j * p.ii * m
  v.vx += j * v.im * vx
  v.vz += j * v.im * vz
  v.omega += j * v.ii * n
  run.tension = j / dt
  let failures = []
  for (let i = 0; i < hooks.length; i++) {
    let h = hooks[i],
      arc = g.arcs[i],
      left = g.legs[i],
      right = g.legs[i + 1]
    h.age += dt
    h.angle = arc.angle
    h.path = { ...arc, length: g.length }
    h.slack = slack
    // Each base takes its own vector difference of the two adjacent pulls.
    let dx = right.ux - left.ux,
      dz = right.uz - left.uz
    h.force = run.tension * hypot(dx, dz)
    h.stress = max(0, h.stress + dt * (min(3, h.force / 47000) - 0.43))
    if (!h.hooked && h.angle > 0.16 && h.age > 0.024) {
      h.hooked = true
      run.emit('wrap', { pole: h.pole, count: hooks.filter((q) => q.hooked).length })
    }
    if (
      h.stress > (h.pole.type === 'bollard' ? 0.53 : 0.46) ||
      h.angle > 3.75 ||
      (h.age > 1.7 && slack < 0.15) ||
      (run.stall > 0.23 && h.angle > 0.45)
    ) {
      failures.push({ o: h.pole, dx, dz })
    }
  }
  lay(run, g, slack, dt)
  for (let q of r) {
    q.oldX = q.x
    q.oldZ = q.z
  }
  for (let { o, dx, dz } of failures) {
    run.emit('shear', { pole: o })
    run.breakProp(o, p, dx * 8, dz * 8, o.x, o.z)
  }
  return true
}
