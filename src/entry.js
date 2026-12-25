// Keep the whole vehicle, lights and shadow beyond a side plane. The extra
// gap gives the chase camera room to pan during the next few fixed steps.
const { cos, sin, abs, hypot, PI, min, round } = Math
export function clearance(heavy = false, size = 1) {
  return 4.3 * (heavy ? 1.1 : 1) * size + 4.8
}
const grid = (x) => x - 56 * round(x / 56)
export function entry(run, heading, distance, heavy = false, size = 1, axis = null) {
  const p = run.p,
    gap = clearance(heavy, size)
  // Keep the requested approach when possible. Search nearer lanes first
  // and rotate toward a different edge when an avenue fills the screen.
  let best,
    cost = Infinity
  const step = PI / 18
  for (let j = 0; j <= 36; j++) {
    const index = (j % 2 ? -1 : 1) * Math.ceil(j / 2)
    const a = heading + step * index,
      dx = sin(a),
      dz = -cos(a)
    const bias = abs(index) * 2.15
    if (bias >= cost) break
    for (let d = distance; d <= 100 && d - distance + bias < cost; d += 2.5) {
      let x = p.x + d * dx,
        z = p.z + d * dz
      const rx = abs(grid(x)),
        rz = abs(grid(z))
      if ((axis == null ? min(rx, rz) : abs(cos(axis)) > 0.7 ? rx : rz) > (size > 1 ? 7.9 : 9.35))
        continue
      if (run.camera.outside(x, z, 1.25 * size) < gap) continue
      if (run.bodies.some((b) => !b.dead && hypot(x - b.x, z - b.z) < 2.9 * size + 2.9 * (b.size || 1)))
        continue
      best = { x, z }
      cost = d - distance + bias
      break
    }
  }
  return best
}
export function hidden(run, b) {
  return run.camera.outside(b.x, b.z, 1.25 * (b.size || 1)) > clearance(b.heavy, b.size)
}
