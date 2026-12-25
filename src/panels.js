// Local geometry for damaged storefronts. Decorations travel with their
// individual support, including slices of the original sign atlas.
import * as T from 'three'
import { walls, trims } from './art.js'
const cache = new Map()
const { PI } = Math
function details(city, o, q, loose) {
  let i = o.style
  const n = (Math.round(o.a / (PI / 2)) - Math.floor((q.id % 12) / 3) + 4) % 4
  const side = q.id % 3
  const key = [city, i, q.id, n, +loose].join('.')
  let data = cache.get(key)
  if (data) return data
  data = []
  let tint = city === 1 ? [0x446a8a, 0xc96031, 0xb3ada4, 0x437f82, 0xd59e4d, 0x976659][i] : walls[i],
    trim = trims[i],
    H = q.h,
    D = q.d,
    cream = 0xffecd1,
    steel = 0x414457
  function box(col, x, y, z, w, h, d, rx = 0, rz = 0, sign = -1) {
    let m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, 0, rz))
    m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
    data.push({ m, col, sign })
  }
  if (q.kind === 'roof') {
    box(0xb3a796, 0, 0, 0, 3.895, 0.418, 3.895)
    box(0xa99c91, 0, 0.212, 0, 3.82, 0.02, 3.82)
    let dx = ((q.id - 24) % 3) - 1,
      dz = Math.floor((q.id - 24) / 3) - 1
    if (dx) box(cream, dx * 1.81, 0.37, 0, 0.2, 0.36, 3.91)
    if (dz) box(cream, 0, 0.37, dz * 1.81, 3.91, 0.36, 0.2)
    if (q.id === 28) {
      box(0x646775, 0, 0.55, 0, 2.4, 0.73, 1.57)
      box(0xe2e2d4, 0, 0.96, 0, 2.51, 0.11, 1.64)
      for (let s of [-1, 1]) {
        box(steel, 0.61 * s, 1.04, 0, 0.86, 0.06, 0.86)
        for (let m = 0; m < 4; m++) box(0x919192, 0.61 * s, 1.08, -0.33 + 0.22 * m, 0.77, 0.035, 0.053)
      }
    }
    if (loose) {
      box(0x786857, 0, -0.24, 0.6, 3.91, 0.14, 0.42)
      box(0x766b62, 0.8, -0.235, 0, 0.29, 0.12, 3.91)
    }
  } else {
    box(tint, 0, 0, 0, 3.89, 2 * H, 2 * D)
    const front = n < 2
    if (q.kind === 'upper') {
      if (city !== 1 && (front || (n === 3 && i % 2 === 0))) {
        for (let y = 1.55; y < 2 * H - 0.62; y += 3.45)
          for (let x of [-0.92, 0.92]) {
            box(0x203d54, x, y - H, 0.31, 1.44, 2.08, 0.095)
            box(
              city === 2 && (q.id + i) % 2 ? 0xffd494 : 0x498198,
              x,
              y + 0.36 - H,
              0.38,
              1.33,
              1.11,
              0.05,
            )
            box(cream, x, y - 1.05 - H, 0.38, 1.69, 0.16, 0.28)
          }
      }
      box(cream, 0, H - 0.035, 0.42, 3.91, 0.29, 0.46)
      box(trim, 0, H - 0.28, 0.36, 3.91, 0.135, 0.24)
    } else {
      if (front || (n === 3 && i % 2 === 0) || city === 1) {
        box(city === 1 ? steel : 0x245473, 0, -0.61, 0.345, 3.59, 2.85, 0.12)
        box(0x48758b, 0, 0.27, 0.421, 3.59, 0.9, 0.055)
        for (let j = -1; j <= 1; j++) box(0xb1d0ca, j * 1.28, -0.59, 0.444, 0.089, 2.89, 0.112)
        box(0x273442, 0, -1.91, 0.42, 3.59, 0.32, 0.14)
        if (front || city === 1) {
          box(trim, 0, 1.71, 0.388, 3.895, 1.08, 0.34)
          let w = side === 1 ? 3.9 : 2.85
          box(
            0xffffff,
            side === 1 ? 0 : side === 0 ? 0.525 : -0.525,
            1.72,
            0.57,
            w,
            0.95,
            1,
            0,
            0,
            ((city === 1 ? 13 : 0) + i) * 3 + side,
          )
          if (city !== 1)
            for (let k = 0; k < 5; k++) {
              let col = i % 3 !== 1 && (k + side) % 2 === 0 ? cream : trim
              box(col, (k - 2) * 0.771, 0.99, 0.93, 0.773, 0.21, 1.26, 0.31)
            }
        }
      }
      if (!front || loose) box(0xb4a18c, 0, -1.95, -0.025, 3.91, 0.35, 0.608)
      if (loose) {
        // Expose the dark backing, snapped reinforcement and remaining glass.
        box(0x675d54, 0, 0, -0.292, 3.18, 3.58, 0.033)
        for (let x of [-1.23, 1.23]) box(steel, x, 0.04, -0.326, 0.08, 4.72, 0.064)
      }
    }
  }
  cache.set(key, data)
  return data
}
const pose = new T.Matrix4(),
  combined = new T.Matrix4(),
  crack = new T.Matrix4()
export function panel(view, transform, o, q, batch, loose) {
  pose.copy(transform)
  for (let { m, col, sign } of details(view.city, o, q, loose)) {
    combined.multiplyMatrices(pose, m)
    if (sign < 0) batch.push(combined, col)
    else if (batch !== view.occluding) view.draw('panelSign', sign, combined)
  }
  if (q.damage > 0.16 && q.kind !== 'roof' && !loose) {
    for (let j = -1; j <= 1; j++) {
      crack.makeRotationZ(j === 0 ? 0.59 : -0.49).scale(new T.Vector3(0.055, q.h * 0.8, 0.04))
      crack.setPosition(0.4 + j * 0.09, j * q.h * 0.635, 0.587)
      batch.push(combined.multiplyMatrices(pose, crack), 0x322c33)
    }
  }
}
