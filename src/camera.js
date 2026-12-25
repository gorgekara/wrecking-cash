import { PerspectiveCamera, Frustum, Matrix4, Vector3 } from 'three'
const { abs, sin, cos, max, min } = Math
const clamp = (n, l, h) => max(l, min(n, h))
const wrap = (a) => Math.atan2(sin(a), cos(a))
const vec = new Vector3()
// Fixed-step optical pose. The renderer and the road-entry scheduler use the
// same projection, including hitch weight, lateral motion and phone zoom.
export class ChaseCamera {
  constructor(r, aspect = 1.6) {
    this.camera = new PerspectiveCamera(45, aspect, 0.42, 210)
    this.planes = new Frustum()
    this.matrix = new Matrix4()
    this.yaw = this.zoom = this.lean = this.lurch = this.reachZoom = this.closeUp = this.margin = 0
    this.follow(r, 0)
  }
  follow(r, dt, aspect = this.camera.aspect) {
    const cam = this.camera,
      p = r.p,
      v = r.v,
      w = (cam.aspect = aspect),
      portrait = w < 0.85,
      move = 1 - Math.exp(-dt * 6)
    // Follow the course with a limited turn rate so the scenery remains legible.
    let course = r.speed > 5 ? Math.atan2(p.vx, -p.vz) : p.a
    let target = p.a + wrap(course - p.a) * 0.47
    this.yaw += clamp(wrap(target - this.yaw) * move, -2.35 * dt, 2.35 * dt)
    let forward = sin(this.yaw),
      back = cos(this.yaw)
    this.zoom += (clamp((r.speed - 14) / 13, 0, 1) + (r.boost > 0 ? 0.36 : 0) - this.zoom) * move * 0.62
    // Ease from a car-only camera into the extra space needed for a swinging load.
    const t = v ? (r.s ? min(1, v.age / 0.42) : 1) : 0,
      tow = t * t * (3 - 2 * t)
    let height =
      (portrait ? max(34, 19 / w) : 28.6) +
      this.zoom * 2.6 +
      (v && r.load.len - 1.5 * (r.s?.rank.reach || 0) > 8 ? 3 * tow : 0)
    let offset = portrait ? 20.3 + this.zoom * 2 : 21.3 + this.zoom * 5.4,
      lead = portrait ? 3.8 : 1.52 + this.zoom * 0.76
    let x = p.x + forward * lead + (v ? (v.x - p.x) * 0.135 * tow : 0),
      z = p.z - back * lead + (v ? (v.z - p.z) * 0.135 * tow : 0)
    if (portrait && v) {
      // Center a little farther along the chain as the arm swings across the screen.
      let lateral = (v.x - p.x) * back + (v.z - p.z) * forward
      x += lateral * back * 0.255 * tow
      z += lateral * forward * 0.255 * tow
    }
    this.lean += (r.lateralPull * 0.019 - this.lean) * move
    this.lurch += (r.strain * -0.58 + r.surge * 3.65 - this.lurch) * move
    this.closeUp += ((r.tows.some((t) => t.hooks.length > 1) ? 1 : 0) - this.closeUp) * move
    cam.fov = (portrait ? 54 : 50 + 2 * this.zoom) + this.lurch - (portrait ? 1.4 : 4.2) * this.closeUp
    if (r.opts.survival) {
      this.reachZoom += ((r.s?.rank.reach || 0) - this.reachZoom) * move * 0.6
      const scale = 1.01 + 0.11 * tow + this.reachZoom * (portrait ? 0.045 : 0.022)
      height *= scale
      offset *= scale
      const u = r.second?.v
      if (u) {
        const k = min(1, u.age / 0.48) * (portrait ? 0.078 : 0.06)
        x += (u.x - p.x) * k
        z += (u.z - p.z) * k
      }
    }
    cam.position.set(x - forward * offset, height, z + back * offset)
    cam.lookAt(x, 0, z)
    cam.rotateZ(this.lean)

    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    // A wide split on a narrow phone can put a vault outside the frame.
    // Back along the optical axis just enough to fit both bounding volumes,
    // then ease back in. This keeps steering and the vanishing point stable.
    if (v) {
      let extra = 0
      const cot = cam.projectionMatrix.elements[5]
      for (const { v } of r.tows) {
        const radius = v.w * 1.51
        for (const y of [0, v.w * 2.1]) {
          vec.set(v.x, y, v.z).applyMatrix4(cam.matrixWorldInverse)
          extra = max(
            extra,
            vec.z +
              radius * 0.51 +
              cot * max((abs(vec.x) + radius) / (w * 0.94), (abs(vec.y) + radius * 0.9) / 0.91),
          )
        }
      }
      this.margin = max(extra, this.margin * (1 - move * 0.56))
      if (this.margin > 0) {
        cam.translateZ(this.margin)
        cam.updateMatrixWorld()
      }
    }

    this.planes.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    )
  }
  // Distance beyond the nearest screen border, in world metres. Positive
  // values mean at least one side plane excludes this point.
  outside(x, z, y = 1.3) {
    const a = this.planes.planes
    vec.set(x, y, z)
    return -min(
      a[0].distanceToPoint(vec),
      a[1].distanceToPoint(vec),
      a[2].distanceToPoint(vec),
      a[3].distanceToPoint(vec),
    )
  }
}
