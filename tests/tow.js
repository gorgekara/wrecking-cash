const { Run } = await import(process.argv[2] || '../src/sim.js')
function run(vault, hand, frames = 72) {
  let r = new Run({ empty: true, vault }),
    min = 99,
    peak = 0,
    speed,
    lag = 0,
    force = 0,
    pull = 0,
    spin = 0,
    trough = 0,
    yaw,
    peakSurge = 0,
    tug = 0,
    turnSpeed = 0
  for (let i = -100; i < 375; i++) {
    if (i === 0) speed = r.speed
    let active = i >= 0 && i < frames
    r.step({ turn: active ? 1 : 0, hand: active && hand })
    let { p, v } = r
    if (i === frames) turnSpeed = r.speed
    if (i >= 0) {
      if (r.speed < min) {
        min = r.speed
        trough = i
      }
      if (i > frames + 24) {
        pull = Math.max(pull, Math.abs(p.omega))
        tug = Math.max(tug, Math.abs(r.slide))
      }
      if (i >= frames) {
        force += r.tension / 120
        spin = Math.max(spin, Math.abs(v.omega))
      }

      peakSurge = Math.max(peakSurge, r.surge || 0)
      lag = Math.max(
        lag,
        (Math.abs(
          Math.atan2(Math.sin(p.a - Math.atan2(v.vx, -v.vz)), Math.cos(p.a - Math.atan2(v.vx, -v.vz))),
        ) *
          180) /
          Math.PI,
      )
      peak = Math.max(peak, Math.hypot(v.vx, v.vz))
    }
    if (i === frames + 180) yaw = (p.a * 180) / Math.PI
  }
  let result = {
    vault: r.load.name,
    mass: r.load.mass,
    speed,
    turnSpeed,
    min,
    loss: speed - min,
    pull,
    tug,
    peak,
    spin,
    lag,
    yaw,
    troughAfterRelease: (trough - frames) / 120,
    peakSurge,
    impulse: force / 1000,
  }
  return Object.fromEntries(
    Object.entries(result).map(([k, v]) => [k, typeof v === 'number' ? Number(v.toFixed(2)) : v]),
  )
}
console.table([0, 1, 2].map((i) => run(i, true)))
