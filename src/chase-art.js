import * as T from 'three'
import { eligible } from './lockdown.js'
const { sin, cos, PI, hypot, min, max, floor } = Math
const cyan = 0x4feaff,
  amber = 0xffbc26,
  mint = 0x5affbe
const t = new T.Object3D()
function mat(x, y, z, a = 0, w = 1, h = w, d = w, tilt = 0) {
  t.position.set(x, y, z)
  t.rotation.set(tilt, -a, 0, 'YXZ')
  t.scale.set(w, h, d)
  t.updateMatrix()
  return t.matrix
}
export class StreetFX {
  constructor(v) {
    this.v = v
    const basic = new T.MeshBasicMaterial()
    this.beam = v.batch(new T.BoxGeometry(), basic, 1550, false, true)
    this.steel = v.batch(
      new T.BoxGeometry(),
      new T.MeshPhongMaterial({ specular: 0x667788 }),
      480,
      true,
      true,
    )
    this.drop = v.batch(
      new T.OctahedronGeometry(1),
      new T.MeshPhongMaterial({ emissive: 0x124436, shininess: 60, specular: 0xffffff }),
      200,
      false,
      true,
    )
    this.ring = v.batch(
      new T.RingGeometry(0.959, 1, 60),
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
      190,
      false,
      true,
    )
    this.pool = v.batch(
      new T.CircleGeometry(1, 44),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.23,
        side: T.DoubleSide,
        depthWrite: false,
      }),
      120,
      false,
      true,
    )
    const mintMetal = new T.MeshPhongMaterial({ emissive: 0x482000, shininess: 55, specular: 0xffdf87 })
    this.tokens = v.batch(new T.CylinderGeometry(1, 1, 0.32, 20), mintMetal, 240, false, true)
    this.stamps = v.batch(new T.CylinderGeometry(0.45, 0.45, 0.45, 4), basic, 100, false, true)
    this.teeth = v.batch(
      new T.CylinderGeometry(1, 1, 0.19, 20),
      new T.MeshPhongMaterial({ shininess: 60, specular: 0xaabbaa }),
      36,
      true,
      true,
    )
  }
  circle(x, z, y, r, color, fill = false) {
    const m = mat(x, y, z, 0, r, r, 1, -PI / 2)
    this.ring.push(m, color)
    if (fill) this.pool.push(m, color)
  }
  line(ax, az, bx, bz, y, w, color, dy = 0) {
    let dx = bx - ax,
      dz = bz - az,
      l = hypot(dx, dz)
    this.beam.push(
      mat(
        (ax + bx) / 2,
        y + dy / 2,
        (az + bz) / 2,
        Math.atan2(-dx, dz),
        w,
        w,
        hypot(l, dy),
        -Math.atan2(dy, l),
      ),
      color,
    )
  }
  draw(r) {
    let s = r.s,
      p = r.p,
      v = r.v,
      time = r.time,
      view = this.v
    for (let f of r.gold.items) {
      if (hypot(p.x - f.x, p.z - f.z) > 45) continue
      const { x, z } = f,
        y = 1.05 + 0.17 * sin(time * 4 + x + z),
        size = (f.value >= 4 ? 0.95 : 0.74) * min(1, (f.lane ? 1 : 0.1) + f.age * 7),
        turn = sin(time * 2.9 + z * 0.44) * 1.04,
        tilt = 1.03 + 0.16 * sin(time * 3)
      this.tokens.push(mat(x, y, z, turn, size, size, size, tilt), 0xffe557)
      this.tokens.push(mat(x, y, z, turn, size * 0.77, size * 1.17, size * 0.77, tilt), 0xff9414)
      this.stamps.push(mat(x, y, z, turn, size, size, size, tilt), 0xfff5a8)
      view.flare(x, y, z, size * 3.7, 0xffb020)
      view.flare(x, 0.15, z, size * 3, amber, true)
      view.shade(x, z, 1.9, 1.55)
    }
    if (!s) return
    if (r.tangle) {
      const k = r.tangle,
        load = min(1, k.force / 90000)
      // Amber marker at the actual material crossing, with two travelling glints.
      const tint = k.wind < 0.38 ? mint : amber
      this.circle(k.x, k.z, 0.29, 0.83 + 0.09 * sin(time * 11), tint)
      view.flare(k.x, 0.57, k.z, 1.2 + load * 0.9, tint)
      for (let side of [-1, 1]) {
        const a = time * k.direction * 6 + side * PI * 0.5
        this.beam.push(mat(k.x + 0.86 * cos(a), 0.41, k.z + 0.86 * sin(a), a, 0.16, 0.13, 0.4), tint)
      }
    }
    for (let f of s.loot) {
      let { x, z, age, gold } = f
      if (hypot(p.x - x, p.z - z) > 43) continue
      let y = 0.86 + 0.19 * sin(time * 5 + x),
        k = min(1, 0.12 + age * 6) * (gold ? 0.87 : f.n >= 5 ? 0.51 : 0.37),
        col = gold ? amber : mint
      this.drop.push(mat(x, y, z, time * 2.9, k, k * 1.49, k), col)
      view.flare(x, y, z, k * 4.9, col)
      view.flare(x, 0.27, z, k * 3.84, col, true)
      this.beam.push(mat(x, y + k * 1.1, z, time, 0.16), 0xf8ffe1)
      if (gold) {
        this.circle(x, z, 0.31, 1.43, amber)
        this.beam.push(mat(x, 2, z, 0, 0.073, 3.6, 0.073), amber)
      }
    }
    if (s.guard) {
      this.circle(p.x, p.z, 0.39, 3.1 + 0.11 * sin(time * 4), mint)
      for (let j = 0; j < 4; j++) {
        let a = time * 2 + (j * PI) / 2
        this.beam.push(mat(p.x + 3.09 * sin(a), 0.49, p.z - 3.09 * cos(a), a, 0.92, 0.19, 0.17), mint)
      }
    }
    for (const { v } of r.tows)
      if (v.age < 0.43) {
        const fade = 1 - v.age / 0.43
        view.flare(v.x, 1.4, v.z, 5 * fade, amber)
        this.circle(v.x, v.z, 0.29, 1.8 + v.age * 4, amber)
      }
    if (!v && eligible(s, 'wire')) {
      this.circle(p.x, p.z, 0.29, 4.5, cyan)
      for (let i = 0; i < 14; i++) {
        const a = (i * PI) / 7 + time * 2
        let x = p.x + sin(a) * 4.5,
          z = p.z - cos(a) * 4.5
        this.beam.push(mat(x, 0.38, z, a, 0.72, 0.1, 0.19), cyan)
        view.flare(x, 0.45, z, 1.34, cyan)
      }
    }
    if (v && eligible(s, 'wire'))
      for (const tow of r.tows) {
        let c = tow.cable || tow.rope
        for (let i = 1; i < c.length; i++) {
          let a = c[i - 1],
            b = c[i]
          this.line(a.x, a.z, b.x, b.z, a.y + 0.11, 0.092, cyan, b.y - a.y)
          view.flare(a.x, a.y + 0.14, a.z, 1.08, cyan)
        }
      }
    for (let j = 0; j < s.trail.length; j++) {
      let { x, z, end, a } = s.trail[j],
        life = min(1, (end - time) * 1.8)
      for (let k of [-1, 1]) {
        let px = x + k * 0.89 * cos(a),
          pz = z + k * 0.89 * sin(a)
        let h = life * (0.35 + 0.75 * (0.5 + 0.5 * sin(time * 15 + j * k)))
        this.beam.push(mat(px, 0.31, pz, a, 0.55 * life, 0.12, 1.83), 0xff4b18)
        this.beam.push(mat(px, 0.35 + h * 0.5, pz, a, 0.25, h, 0.46, 0.5), 0xffc03c)
        view.flare(px, 0.51, pz, 2.15 * life, 0xff5d13)
      }
    }
    for (let b of s.blades) {
      let { x, z } = b
      this.teeth.push(mat(x, 1.08, z, 0, 0.96, 1, 0.96), 0x374151)
      this.teeth.push(mat(x, 1.22, z, 0, 0.57, 1, 0.57), amber)
      this.teeth.push(mat(x, 1.34, z, 0, 0.28, 0.65, 0.28), 0x647482)
      for (let i = 0; i < 9; i++) {
        let a = time * 11 + (i * PI * 2) / 9
        this.steel.push(
          mat(x + sin(a) * 0.88, 1.1, z - cos(a) * 0.88, a + 0.54, 0.37, 0.17, 0.69),
          0xd9efe7,
        )
      }
      this.circle(x, z, 1.25, 0.81, 0xffef7a)
      view.flare(x, 0.31, z, 2.3, amber, true)
    }
    for (let q of s.zones) {
      let f = max(0.02, (q.end - time) / (q.duration || 1.38))
      this.circle(q.x, q.z, 0.29, q.radius, 0xff3022, true)
      this.circle(q.x, q.z, 0.32, q.radius * f, 0xffc555)
      for (let a = 0; a < 6.2; a += PI / 2)
        this.beam.push(
          mat(q.x + sin(a) * q.radius, 0.36, q.z - cos(a) * q.radius, a, 0.23, 0.11, 1.62),
          0xffdb8c,
        )
    }
    for (let b of r.bodies) {
      if (b.wind) {
        let a = b.line
        for (let i = 3; i < 26; i += 2) {
          this.beam.push(mat(b.x + sin(a) * i, 0.32, b.z - cos(a) * i, a, 0.32, 0.08, 1.58), 0xff5036)
        }
      }
      if (!b.leader) continue
      let boss = b.role === 'boss',
        col = boss ? 0xff3678 : amber
      let size = b.size * 1.1
      this.circle(b.x, b.z, 0.32, size * 3.12, col)
      function part(batch, c, x, y, z, w, h, d) {
        batch.push(
          mat(
            b.x + size * (cos(b.a) * x - sin(b.a) * z),
            y * size,
            b.z + size * (sin(b.a) * x + cos(b.a) * z),
            b.a,
            w * size,
            h * size,
            d * size,
          ),
          c,
        )
      }
      for (let k of [-1, 1]) {
        part(this.steel, 0x2d3446, k * 1.05, 1.04, 0, 0.25, 0.84, 3.3)
        part(this.beam, col, k * 1.17, 1.29, 0, 0.059, 0.16, 3.27)
        part(this.steel, 0x24222f, k * 0.86, 1.74, 1.5, 0.32, 1.6, 0.4)
        part(this.beam, col, k * 0.86, 2.53, 1.5, 0.29, 0.13, 0.35)
      }
      if (boss) {
        part(this.steel, 0x202237, 0, 0.76, -2.48, 2.72, 1.05, 0.39)
        for (let j = -2; j <= 2; j++) part(this.beam, amber, j * 0.51, 0.78, -2.69, 0.19, 0.99, 0.12)
        part(this.steel, 0x141623, 0, 2.17, 0.31, 1.69, 0.28, 1.56)
        for (let j = -1; j <= 1; j++)
          part(this.beam, col, j * 0.46, 2.37, 0.2, 0.21, 0.19, j === 0 ? 1.31 : 0.85)
      }
    }
    for (let e of s.effects) {
      let k = e.life / e.start,
        t = 1 - k
      if (e.kind === 'arc') {
        let x = e.x,
          z = e.z
        for (let j = 1; j <= 8; j++) {
          let u = j / 8,
            d = j === 8 ? 0 : sin(j * 145 + floor(time * 22)) * 0.47
          let nx = (1 - u) * e.x + u * e.to.x + d,
            nz = (1 - u) * e.z + u * e.to.z - d
          this.line(x, z, nx, nz, 1.79, 0.193 * k, cyan)
          this.line(x, z, nx, nz, 1.86, 0.101 * k, 0xf5ffff)
          view.flare(x, 1.77, z, 1.64 * k, cyan)
          x = nx
          z = nz
        }
      } else if (e.kind === 'flash') view.flare(e.x, 1.56, e.z, 3 * k, e.col)
      else {
        let rad = e.size * (1 - k * k)
        this.circle(e.x, e.z, 0.43, rad, e.col, t < 0.47)
        this.circle(e.x, e.z, 0.66, rad * 0.91, 0xfff7cd)
        view.flare(e.x, 1, e.z, e.size * 1.14 * k, e.col)
      }
    }
  }
}
