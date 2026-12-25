import { StreetFX } from './chase-art.js'
import { panel } from './panels.js'
import * as T from 'three'
import {
  vehicle,
  billTexture,
  safe,
  link,
  street,
  environment,
  atlas,
  asphalt,
  radial,
  walls,
  dark,
  steel,
} from './art.js'
import { at, LINKS, TAU, clamp, rand } from './sim.js'
const { sin, cos, abs, min, max, PI, hypot } = Math
const temp = new T.Object3D(),
  vec = new T.Vector3(),
  color = new T.Color()
const matrix = (x, y, z, a = 0, roll = 0, pitch = 0, w = 1, h = 1, d = 1) => {
  temp.position.set(x, y, z)
  temp.rotation.set(pitch, -a, roll, 'YXZ')
  temp.scale.set(w, h, d)
  temp.updateMatrix()
  return temp.matrix
}
class Batch {
  constructor(scene, geometry, mat, n, shadow, tint) {
    let b = (this.mesh = new T.InstancedMesh(geometry, mat, n))
    b.count = 0
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    b.frustumCulled = false
    b.castShadow = shadow
    b.receiveShadow = true
    if (tint) b.setColorAt(0, color.set(0xffffff))
    scene.add(b)
    this.n = n
  }
  push(mat, col) {
    let b = this.mesh
    if (b.count >= this.n) return
    if (col !== undefined) b.setColorAt(b.count, color.set(col))
    b.setMatrixAt(b.count++, mat)
  }
  flush() {
    let b = this.mesh
    if ((b.visible = !!b.count)) {
      b.instanceMatrix.needsUpdate = true
      if (b.instanceColor) b.instanceColor.needsUpdate = true
    }
  }
}
function spriteMat(map, opacity, glow = false) {
  return new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map,
    opacity,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
  })
}
export class View {
  constructor(canvas) {
    let renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(45, 1, 0.42, 210)
    this.hem = new T.HemisphereLight(0xfffaff, 0xffdece, 1.75)
    let sun = (this.sun = new T.DirectionalLight(0xffe3bc, 2.39))
    sun.castShadow = true
    Object.assign(sun.shadow.camera, {
      left: -43,
      right: 43,
      bottom: -43,
      top: 43,
      near: 0.2,
      far: 178,
    })
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.00024
    sun.shadow.normalBias = 0.038
    sun.shadow.radius = 2
    this.scene.add(this.hem, sun, sun.target)
    this.batches = []
    this.models = new Map()
    let mat = (this.mat = {
      base: new T.MeshPhongMaterial({ vertexColors: true, shininess: 12, specular: 0x10131a }),
      leaf: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
      paint: new T.MeshPhongMaterial({
        vertexColors: true,
        shininess: 42,
        specular: 0x989591,
        reflectivity: 0.095,
        combine: T.AddOperation,
      }),
      glass: new T.MeshPhongMaterial({
        vertexColors: true,
        shininess: 80,
        specular: 0xffffff,
        reflectivity: 0.35,
        combine: T.MixOperation,
      }),
      chrome: new T.MeshPhongMaterial({
        vertexColors: true,
        shininess: 55,
        specular: 0xffffff,
        reflectivity: 0.49,
        combine: T.MixOperation,
      }),
      lit: new T.MeshBasicMaterial({ vertexColors: true }),
      sign: new T.MeshBasicMaterial({ vertexColors: true, map: atlas() }),
    })
    this.ground = new T.Mesh(
      new T.PlaneGeometry(336, 336),
      new T.MeshPhongMaterial({ shininess: 10, specular: 0x20232d }),
    )
    this.ground.rotation.x = -PI / 2
    this.ground.receiveShadow = true
    this.scene.add(this.ground)
    let flat = new T.PlaneGeometry(),
      fuzz = radial(true),
      flare = radial()
    this.shadows = this.batch(flat, spriteMat(fuzz, 0.79), 415, false, true)
    this.shadows.mesh.renderOrder = -1
    this.glow = this.batch(flat, spriteMat(flare, 0.86, true), 550, false, true)
    this.glow.mesh.renderOrder = 3
    this.bills = this.batch(
      flat,
      new T.MeshLambertMaterial({ map: billTexture(), side: T.DoubleSide }),
      180,
      true,
    )
    this.fog = this.batch(flat, spriteMat(fuzz, 0.29), 380, false, true)
    // Keep collidable pieces in reserved batches so particle load can't hide a hit.
    const solid = new T.BoxGeometry()
    this.rubble = this.batch(solid, new T.MeshPhongMaterial(), 3400, true, true)
    this.occluding = this.batch(
      solid,
      new T.MeshPhongMaterial({ transparent: true, opacity: 0.088, depthWrite: false }),
      6800,
      false,
      true,
    )
    this.sections = this.batch(solid, new T.MeshPhongMaterial(), 7000, true, true)
    this.chips = this.batch(new T.BoxGeometry(), new T.MeshPhongMaterial(), 740, true, true)
    this.sparks = this.batch(new T.BoxGeometry(), new T.MeshBasicMaterial(), 800, false, true)
    this.rubber = this.batch(
      flat,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.47, depthWrite: false, color: 0x0c0d19 }),
      1300,
      false,
    )
    this.rubber.mesh.renderOrder = -2
    this.lights = Array.from({ length: 4 }, () => {
      let l = new T.PointLight(0xff0050, 0, 7, 1.6)
      this.scene.add(l)
      return l
    })
    this.streetFX = new StreetFX(this)
    this.dpr = 2
    this.resize()
  }
  batch(...args) {
    let b = new Batch(this.scene, ...args)
    this.batches.push(b)
    return b
  }
  resize() {
    let w = innerWidth,
      h = innerHeight
    this.camera.aspect = w / h
    if (this.run && !this.title) this.run.camera.follow(this.run, 0, w / h)
    this.renderer.setPixelRatio(min(this.dpr, devicePixelRatio, Math.sqrt(3300000 / w / h)))
    this.renderer.setSize(w, h, false)
  }
  reset(run, title = false) {
    this.run = run
    this.title = title
    this.yaw = 0
    this.shake = 0
    this.effects = []
    this.wrecks = []
    this.skids = []
    this.time = 0
    this.tick = 0
    this.prev = null
    if (!title && run.camera.camera.aspect !== this.camera.aspect)
      run.camera.follow(run, 0, this.camera.aspect)
    let city = run.city
    if (city !== this.city) {
      this.city = city
      this.env?.dispose()
      this.env = environment(city)
      for (let m of [this.mat.paint, this.mat.glass, this.mat.chrome]) {
        m.envMap = this.env
        m.needsUpdate = true
      }
      let g = this.ground.material
      g.map?.dispose()
      g.map = asphalt(city)
      g.map.repeat.set(6, 6)
      let tint = [0xffe1af, 0xffb36d, 0x91aaff][city],
        sky = [0xffe9d8, 0xffc390, 0x344576][city]
      this.sun.color.set(tint)
      this.sun.intensity = [2.62, 2.21, 1.26][city]
      this.hem.color.set([0xe4f3ff, 0xffdae1, 0xa7bfff][city])
      this.hem.groundColor.set([0xffcebb, 0xe3bdd6, 0xa066b6][city])
      this.hem.intensity = [1.36, 1.37, 1.12][city]
      this.scene.background = new T.Color(sky)
      this.scene.fog = new T.FogExp2(sky, 0.0096)
    }
    if (title) this.poster()
  }
  model(kind, i = 0) {
    let local = !['hero', 'cop', 'heavy', 'traffic', 'link', 'vault'].includes(kind),
      key = kind + i + (local ? 'c' + this.city : '')
    if (this.models.has(key)) return this.models.get(key)
    let data = local
      ? street(kind, i, this.city)
      : kind === 'vault'
        ? safe(i)
        : kind === 'link'
          ? link(i)
          : vehicle(kind, i)
    let n = local ? (kind === 'shop' ? 26 : 110) : kind === 'link' ? 72 : 52
    let batches = Object.entries(data).map(([m, g]) => this.batch(g, this.mat[m], n, m !== 'sign'))
    this.models.set(key, batches)
    return batches
  }
  draw(kind, i, transform) {
    for (let b of this.model(kind, i)) b.push(transform)
  }
  shade(x, z, w, d, a = 0, y = 0.033) {
    this.shadows.push(matrix(x, y, z, a, 0, -PI / 2, w, d, 1), 0x0d0f1a)
  }
  flare(x, y, z, size, col, flat = false, smoke = false) {
    temp.position.set(x, y, z)
    if (flat) temp.rotation.set(-PI / 2, 0, 0)
    else temp.quaternion.copy(this.camera.quaternion)
    temp.scale.setScalar(size)
    temp.updateMatrix()
    ;(smoke ? this.fog : this.glow).push(temp.matrix, col)
  }
  spawn(type, x, y, z, vx, vy, vz, life, col, w, h = w, d = w) {
    if (this.effects.length > 980) this.effects.shift()
    this.effects.push({
      type,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life,
      start: life,
      col,
      w,
      h,
      d,
      rot: Math.random() * TAU,
    })
  }
  burst(x, y, z, count, force = 1, vx = 0, vz = 0) {
    for (let i = 0; i < count; i++) {
      let speed = (Math.random() * 19 + 5) * force,
        dir = Math.random() * TAU
      this.spawn(
        'spark',
        x,
        y,
        z,
        cos(dir) * speed + vx * 0.42,
        Math.random() * 11 * force,
        sin(dir) * speed + vz * 0.42,
        0.19 + Math.random() * 0.39,
        i % 3 ? 0xffaf28 : 0xfff2a3,
        0.024 + Math.random() * 0.035,
      )
    }
  }
  crumble(e) {
    let { x, y, z, o } = e
    let heavy = e.type === 'fracture',
      count = heavy ? 11 : 3
    for (let i = 0; i < count; i++) {
      let a = Math.random() * TAU,
        s = Math.random() * 6 + 0.5,
        w = Math.random() * 0.24 + 0.055
      this.spawn(
        'chip',
        x + Math.random() - 0.5,
        y,
        z + Math.random() - 0.5,
        s * cos(a),
        1 + Math.random() * 5,
        s * sin(a),
        0.62 + Math.random(),
        i % 2 ? walls[o.style] : 0xd8c4a8,
        w,
        w * 0.64,
        w * 1.48,
      )
    }
    this.spawn(
      'dust',
      x,
      y - 0.12,
      z,
      (Math.random() - 0.5) * 3,
      0.75 + Math.random(),
      (Math.random() - 0.5) * 3,
      0.91,
      0xe1cbb3,
      heavy ? 2.9 : 1.97,
    )
    if (heavy) this.burst(x, y, z, 8, 0.42)
  }
  smash(e) {
    let { o, vx, vz } = e,
      is = o.type === 'shop',
      tree = o.type === 'tree',
      size = is ? 11 : tree ? 3 : 1.2
    if (is) this.shake = max(this.shake, 0.113)
    let palette = is
      ? [walls[o.style], 0xf0d1a5, 0x3a5c7e, 0x74bbb9, 0xd5dcde]
      : tree
        ? [0x9b6d45, 0x719d43, 0x326f37]
        : [0x858791, 0x464959, 0xff9532, 0xe6d4b9]
    for (let i = 0; i < (is ? 16 : tree ? 26 : 13); i++) {
      let a = Math.random() * TAU,
        f = Math.random() * 10,
        h = Math.random() * (is ? 1.9 : tree ? 7 : 1.5),
        w = (Math.random() ** 2 + 0.16) * (is ? 0.61 : 0.305)
      this.spawn(
        'chip',
        o.x + (Math.random() - 0.5) * size,
        0.4 + h,
        o.z + (Math.random() - 0.5) * size,
        vx * 0.46 + sin(a) * f,
        Math.random() * 9,
        vz * 0.46 + cos(a) * f,
        0.85 + Math.random() * 1.9,
        palette[i % palette.length],
        w,
        w * 0.52,
        w * 1.45,
      )
    }
    for (let i = 0; i < (is ? 9 : 4); i++)
      this.spawn(
        'dust',
        o.x + (Math.random() - 0.5) * size,
        0.63,
        o.z + (Math.random() - 0.5) * size,
        vx * 0.13,
        Math.random() * 3,
        vz * 0.13,
        0.92,
        0xc7b5a2,
        is ? 3 : 1,
      )
    this.burst(e.x, 0.63, e.z, is ? 4 : 9)
  }
  explode(e, end = false) {
    let { b, power = 28, nx = 0, nz = 0 } = e
    this.shake = end ? 0.6 : 0.36
    let speed = clamp(power * 0.68, 9, 23)
    if (end)
      this.wrecks.push({
        ...b,
        y: 0.21,
        vy: 8 + speed * 0.21,
        vx: b.vx * 0.18 + nx * speed,
        vz: b.vz * 0.18 + nz * speed,
        vr: nx > 0 ? 5.8 : -6.9,
        vt: Math.random() * 5 - 2.5,
        life: 3,
        omega: 5,
      })
    this.burst(b.x, 0.72, b.z, 58, 1.3, nx * speed, nz * speed)
    for (let i = 0; i < 32; i++) {
      let a = Math.random() * TAU,
        f = Math.random() * 14
      this.spawn(
        'chip',
        b.x,
        0.86,
        b.z,
        sin(a) * f + nx * speed * 0.77,
        Math.random() * 13,
        cos(a) * f + nz * speed * 0.77,
        1.2 + Math.random(),
        [0x1a2436, 0xf3efed, steel, dark, 0x7cd4dd][i % 5],
        0.12 + Math.random() * 0.42,
        0.12,
        0.14 + Math.random() * 0.37,
      )
    }
    for (let i = 0; i < 19; i++)
      this.spawn(
        'bill',
        b.x,
        0.9,
        b.z,
        Math.random() * 17 - 8,
        5 + Math.random() * 8,
        Math.random() * 17 - 8,
        1.7 + Math.random() * 0.52,
        i % 2 ? 0x84cd77 : 0xceec9d,
        0.47,
        0.014,
        0.25,
      )
    for (let i = 0; i < 16; i++)
      this.spawn(
        'fire',
        b.x,
        0.62,
        b.z,
        Math.random() * 11 - 5,
        Math.random() * 10,
        Math.random() * 11 - 5,
        0.17 + Math.random() * 0.41,
        i % 3 ? 0xff701a : 0xffe575,
        2 + Math.random() * 3,
      )
  }
  advance(dt) {
    this.time += dt
    this.tick += dt
    let r = this.run,
      p = r.p
    this.shake = max(0, this.shake - dt * 1.59)
    for (let b of this.wrecks) {
      b.life -= dt
      b.x += b.vx * dt
      b.z += b.vz * dt
      b.y += b.vy * dt
      b.vy -= 24 * dt
      b.a += b.omega * dt
      b.roll += b.vr * dt
      b.pitch += b.vt * dt
      if (b.y < 0.16) {
        b.y = 0.16
        b.vy = abs(b.vy) * 0.44
        b.vx *= 0.66
        b.vz *= 0.66
        b.vr *= 0.63
        b.vt *= 0.65
        b.omega *= 0.68
        if (b.vy > 2) this.burst(b.x, 0.3, b.z, 9)
      }
    }
    this.wrecks = this.wrecks.filter((b) => b.life > 0)
    for (let f of this.effects) {
      f.life -= dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      if (f.type === 'bill') {
        f.vy = Math.max(-2.8, f.vy - 18 * dt)
        f.vx *= Math.exp(-dt * 1.57)
        f.vz *= Math.exp(-dt * 1.57)
        f.rot += dt * 6
      }
      if (f.type === 'chip' || f.type === 'spark') {
        f.vy -= 25 * dt
        f.rot += dt * 7
        if (f.y < 0.095) {
          f.y = 0.095
          f.vy = abs(f.vy) * 0.41
          f.vx *= 0.75
          f.vz *= 0.75
        }
      }
    }
    this.effects = this.effects.filter((f) => f.life > 0)
    if (this.tick < 0.016 || r.over) return
    if (r.hp < 39 && Math.random() < 0.55)
      this.spawn('dust', p.x, 0.94, p.z, 0, 2, 0, 0.85, 0x34323c, 1.03)
    this.tick %= 0.016
    if (r.tangle?.force > 54000 && Math.random() < 0.5)
      this.burst(r.tangle.x, 0.58, r.tangle.z, 2, 0.37)
    for (const tow of r.tows)
      for (const { pole, path } of tow.hooks) {
        let a = path.start + path.side * path.angle * 0.5
        this.burst(pole.x + 0.48 * cos(a), 0.58, pole.z + 0.48 * sin(a), 2, 0.38)
      }
    let slide = abs(r.slide) > 3.7 || r.drift > 0.34
    if (slide) {
      let points = [at(p, -0.947, -1.51), at(p, 0.947, -1.51)]
      for (let i = 0; i < 2; i++) {
        let a = points[i],
          old = this.prev?.[i]
        if (old) this.mark(a, old)
        this.spawn(
          'dust',
          a.x,
          0.33,
          a.z,
          Math.random() * 1.6 - 0.9,
          1.22,
          Math.random() * 1.6 - 0.9,
          0.72,
          0xf0f1ea,
          0.96,
        )
      }
      this.prev = points
    } else this.prev = null
    if (r.boost > 0)
      for (let i of [-1, 1]) {
        let a = at(p, i * 0.773, -2.65)
        this.spawn('fire', a.x, 0.37, a.z, -sin(p.a) * 5, 0.21, cos(p.a) * 5, 0.17, 0x68dfff, 0.957)
      }
    for (const { v } of r.tows)
      if (hypot(v.vx, v.vz) > 7) {
        let a = at(v, (Math.random() - 0.5) * 2, Math.random() > 0.5 ? v.d : -v.d)
        this.burst(
          a.x,
          0.121,
          a.z,
          abs(v.omega) > 2 || r.strain > 0.61 ? 6 : 3,
          0.45 + 0.18 * r.strain,
          -v.vx * 0.53,
          -v.vz * 0.53,
        )
      }
  }
  mark(a, b) {
    if (this.skids.length > 1140) this.skids.shift()
    this.skids.push([
      (a.x + b.x) / 2,
      (a.z + b.z) / 2,
      Math.atan2(a.x - b.x, b.z - a.z),
      hypot(a.x - b.x, a.z - b.z) + 0.075,
    ])
  }
  // Render the garage swatches once with the same geometry as the chase.
  fleetImages(cars) {
    if (this.swatches) return this.swatches
    const renderer = this.renderer,
      scene = new T.Scene(),
      cam = new T.OrthographicCamera(-3, 3, 1.65, -1.65, 0.1, 30)
    cam.position.set(5.4, 4.8, -8)
    cam.lookAt(0, 0.8, 0)
    let sun = new T.DirectionalLight(0xfffaed, 2.9)
    sun.position.set(4, 8, -3)
    scene.add(sun, new T.HemisphereLight(0xfffaff, 0xffdece, 1.99))
    const target = new T.WebGLRenderTarget(320, 176, { samples: 4 })
    target.texture.colorSpace = T.SRGBColorSpace
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    const pixels = new Uint8Array(320 * 176 * 4)
    this.swatches = cars.map((car, i) => {
      let group = new T.Group()
      for (let b of this.model('hero', i)) group.add(new T.Mesh(b.mesh.geometry, b.mesh.material))
      scene.add(group)
      renderer.render(scene, cam)
      renderer.readRenderTargetPixels(target, 0, 0, 320, 176, pixels)
      scene.remove(group)
      const c = document.createElement('canvas')
      c.width = 320
      c.height = 176
      const d = c.getContext('2d'),
        out = d.createImageData(320, 176)
      for (let y = 0; y < 176; y++)
        out.data.set(pixels.subarray(1280 * y, 1280 * (y + 1)), 1280 * (175 - y))
      d.putImageData(out, 0, 0)
      return c.toDataURL()
    })
    renderer.setRenderTarget(null)
    renderer.setClearColor(0, 1)
    target.dispose()
    return this.swatches
  }
  poster() {
    const r = this.run,
      q = rand(4246)
    Object.assign(r.p, { x: 0.68, z: 3.19, a: -2.31, roll: -0.052 })
    Object.assign(r.v, { x: 5.66, z: -3.35, a: 2.61 })
    let first = at(r.p, 0, -2.48),
      last = at(r.v, 0, -1.5)
    for (let j = 0; j <= LINKS; j++) {
      let f = j / LINKS
      Object.assign(r.rope[j], {
        x: first.x * (1 - f) + last.x * f + sin(PI * f) * 0.8,
        z: first.z * (1 - f) + last.z * f + 0.66 * sin(PI * f),
        y: 0.53 + f * 0.44 - 0.48 * sin(PI * f),
      })
    }
    if (r.opts.showroom) return
    this.wrecks.push({
      type: 'cop',
      x: 1.41,
      y: 1.86,
      z: -5.97,
      a: -1.13,
      roll: 0.68,
      pitch: -0.27,
      life: 1,
    })
    r.spawn('cop', -2.66, -8.19, 2.85, 0)
    r.spawn('traffic', -6.8, -16, PI, 0)
    for (let j = 0; j < 66; j++) {
      let x = 4.71 + (q() - 0.5) * 6.5,
        y = q() ** 1.8 * 4.4,
        z = -3 + q() * 2
      this.spawn(
        'chip',
        x,
        y,
        z,
        0,
        0,
        0,
        1,
        [dark, steel, 0xf7e6ba, 0x1c344e][j % 4],
        q() * 0.235 + 0.032,
        0.11,
        q() * 0.345,
      )
    }
    for (let j = 0; j < 16; j++)
      this.spawn(
        'bill',
        4.2 - q() * 5,
        0.14 + q() * 4.3,
        -3.3 + q(),
        0,
        0,
        0,
        1,
        j % 2 ? 0x6dbf71 : 0x98c66c,
        0.406,
        0.026,
        0.205,
      )
    for (let j = 0; j < 140; j++) {
      let f = q(),
        d = TAU * q(),
        l = q() ** 1.5
      let x = 5.8 + cos(d) * l * 4,
        y = 0.08 + f * f * 2.05,
        z = -2 + sin(d) * l * 3
      this.spawn(
        'spark',
        x,
        y,
        z,
        cos(d) * 19,
        f * 9,
        sin(d) * 16,
        1,
        j % 2 ? 0xff9421 : 0xffec91,
        0.035,
      )
    }
    for (let j = 0; j < 58; j++)
      this.spawn('dust', 1.8 + q() * 2.2, q() * 1.23, -q() * 4.5, 0, 0, 0, 1, 0xd7d7d7, 1.4 + q())
    for (let s of [-1, 1]) {
      let a = at(r.p, s, -1.52)
      for (let j = 0; j < 63; j++) {
        let f = j * 0.024,
          b = { x: a.x + cos(f) * 0.286, z: a.z - sin(f) * 0.286 - 0.062 }
        this.mark(a, b)
        a = b
      }
    }
  }
  aim(dt) {
    let r = this.run,
      p = r.p,
      v = r.v,
      cam = this.camera,
      w = cam.aspect,
      portrait = w < 0.85
    if (this.title && r.opts.showroom) {
      const t = performance.now() * 0.00044
      const tall = w < 0.92,
        short = innerHeight < 580 && !tall
      const width = tall ? 7.95 : 11.75
      const spread = max(width / w, tall ? 23.5 : short ? 7 : 5.7)
      cam.fov = (2 * Math.atan(spread / 21) * 180) / PI
      cam.position.set(p.x + 0.77 * sin(t), 4.68 + 0.49 * cos(t), p.z + 9.7)
      cam.lookAt(p.x, 0.88, p.z)
    } else if (this.title) {
      let t = performance.now() * 0.00041
      cam.fov = portrait ? 54 : 36
      let far = portrait ? max(16, 9.48 / w) : max(14.55, 22.58 / w)
      cam.position.set(
        (portrait ? 2.1 : 0) + sin(t) * 0.65,
        portrait ? 7.3 : 5.3 + sin(t * 0.71) * 0.34,
        far,
      )
      cam.lookAt(portrait ? 1.72 : -0.37, portrait ? 2.32 : 0.82, 0)
    } else {
      const follow = r.camera
      if (w !== follow.camera.aspect) follow.follow(r, 0, w)
      this.yaw = follow.yaw
      cam.position.copy(follow.camera.position)
      cam.quaternion.copy(follow.camera.quaternion)
      cam.fov = follow.camera.fov
      if (this.shake > 0) {
        cam.position.x += this.shake * (Math.random() - 0.5)
        cam.position.y += this.shake * (Math.random() - 0.5)
        cam.rotateZ(this.shake * 0.017 * (Math.random() - 0.5))
      }
    }
    cam.updateProjectionMatrix()
    if (this.title && r.opts.showroom) {
      const tall = w < 0.92
      cam.projectionMatrix.elements[8] = tall ? 0 : -0.385
      cam.projectionMatrix.elements[9] = tall ? -0.622 : -0.12
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }
    cam.updateMatrixWorld()
    let sx = Math.round(p.x * 2) / 2,
      sz = Math.round(p.z * 2) / 2
    this.sun.position.set(sx - 38, 54, sz + 28)
    this.sun.target.position.set(sx, 0, sz)
    this.ground.position.set(Math.round(p.x / 56) * 56 + 28, 0, Math.round(p.z / 56) * 56 + 28)
  }
  cityDraw(clearance) {
    let r = this.run,
      p = r.p,
      protectedBodies = [p, ...r.tows.map((t) => t.v)]
    for (let t of r.tiles.values()) {
      let tx = t.x + 28,
        tz = t.z - 28
      if (hypot(tx - p.x, tz - p.z) > (this.title ? 116 : 81)) continue
      this.draw('curb', 0, matrix(tx, 0, tz))
      if (t.park) this.draw('park', 0, matrix(tx, 0, tz))
      for (let o of t.items) {
        if (o.dead) continue
        let dx = o.x - p.x,
          dz = o.z - p.z,
          dist = dx * dx + dz * dz
        if (dist > (this.title ? 10800 : 4100)) continue
        vec.set(o.x, 2, o.z).project(this.camera)
        if (vec.z > 1.03 || abs(vec.x) > 1.75 || abs(vec.y) > 1.85) continue
        let h = 1
        if (
          !this.title &&
          dist < 700 &&
          (o.type === 'shop' || o.type === 'tree' || o.type === 'pole' || o.type === 'light')
        ) {
          // Lower only the obstacles between the camera and either end of the chain.
          let radius = o.type === 'shop' ? 8 : 3
          for (let b of protectedBodies) {
            let x = o.x - b.x,
              z = o.z - b.z,
              d = z * cos(this.yaw) - x * sin(this.yaw)
            if (d > 0 && d < radius + 9)
              h = min(h, clamp((abs(x * cos(this.yaw) + z * sin(this.yaw)) - radius) * 0.55, 0.12, 1))
          }
        }
        if (o.type === 'pole' || o.type === 'light') h = 1
        if (r.tows.some((t) => t.hooks.some((hook) => hook.pole === o))) {
          h = 1
          this.flare(o.x, 1.18, o.z, 1.27, 0xff8e18)
          this.flare(o.x, 0.27, o.z, 2.4, 0xffa434, true)
        }
        if (o.damaged) {
          for (let q of o.parts) {
            if (q.gone) continue
            let batch = clearance(q) < 0.97 ? this.occluding : this.sections
            panel(this, matrix(q.x, q.y - (q.sag || 0), q.z, q.a, 0, q.lean || 0), o, q, batch, false)
          }
        } else this.draw(o.type, o.style, matrix(o.x, 0, o.z, o.a, 0, 0, 1, h, 1))
        if (dist < 1024) {
          if (o.type === 'shop') this.shade(o.x, o.z, 19, 19, 0, 0.252)
          if (o.type === 'tree') this.shade(o.x, o.z, 3.52, 3.52, 0, 0.256)
          if (this.city === 2 && o.type === 'pole') this.flare(o.x, 0.238, o.z, 8, 0xff953e, true)
        }
      }
    }
  }
  automobile(b) {
    let hero = b.type === 'car',
      cop = b.type === 'cop',
      r = this.run
    let heavy = b.heavy,
      s = heavy ? 1.1 * (b.size || 1) : hero && r.opts.car === 1 ? 0.957 : 1
    let y = b.y || 0
    this.shade(b.x, b.z, 4.11 * s, 7.53 * s, b.a)
    this.shade(b.x, b.z, 3.44 * s, 5.99 * s, b.a, 0.041)
    let h = hero && r.opts.car === 2 ? 0.94 : b.size || 1
    this.draw(
      hero ? 'hero' : heavy ? 'heavy' : b.type,
      hero
        ? r.opts.car || 0
        : cop
          ? b.role === 'boss'
            ? 3
            : b.role === 'elite'
              ? 2
              : b.role === 'interceptor'
                ? 1
                : 0
          : b.skin,
      matrix(b.x, y + 0.72, b.z, b.a, b.roll, b.pitch, s, h, s).multiply(
        new T.Matrix4().makeTranslation(0, -0.72, 0),
      ),
    )
    if (cop) {
      let blink = sin(performance.now() * 0.019 + b.x)
      for (let i of [-1, 1]) {
        let v = at(b, i * 0.543, -0.139),
          col = i < 0 ? 0xff0938 : 0x096aff
        this.flare(
          v.x,
          (heavy ? 2.28 : 1.86) * (b.size || 1) + y,
          v.z,
          i * blink > 0.04 ? 2.87 : 0.92,
          col,
        )
        if (i * blink > 0 && this.lightCount < 4) {
          let l = this.lights[this.lightCount++]
          l.color.set(col)
          l.position.set(v.x, 2 + y, v.z)
          l.intensity = this.city === 2 ? 21 : 11
          this.flare(v.x, 0.045, v.z, 5.73, col, true)
        }
      }
    }
    if (!b.y && (hero || this.title || this.city === 2))
      for (let i of [-1, 1]) {
        let f = at(b, i * 0.788, 2.5 * s),
          rear = at(b, i * 0.74, -2.43 * s)
        this.flare(f.x, 0.844 + y, f.z, hero ? 1.09 : 0.66, 0xffdc92)
        this.flare(rear.x, 0.895 + y, rear.z, hero ? 1.04 : 0.58, 0xff301a)
        if (this.city === 2) {
          let l = at(b, i * 0.782, 4 * s)
          this.flare(l.x, 0.08, l.z, 5.7, 0xffda99, true)
        }
      }
  }
  render(dt) {
    let r = this.run
    for (let batch of this.batches) batch.mesh.count = 0
    this.lightCount = 0
    this.aim(dt)
    const carPos = vec.set(r.p.x, 0.9, r.p.z).project(this.camera).clone()
    const targets = r.tows.map(({ v, hooks }) => ({
      safePos: vec.set(v.x, 1.5, v.z).project(this.camera).clone(),
      hooks,
    }))
    const knotPos = r.tangle && vec.set(r.tangle.x, 0.56, r.tangle.z).project(this.camera).clone()
    const clearance = (f) => {
      if (this.title) return 1
      vec.set(f.x, f.y, f.z).project(this.camera)
      const w = this.camera.aspect
      let d = hypot((vec.x - carPos.x) * w, vec.y - carPos.y)
      if (knotPos) d = min(d, hypot((vec.x - knotPos.x) * w, vec.y - knotPos.y))
      for (const { safePos, hooks } of targets) {
        d = min(d, hypot((vec.x - safePos.x) * w, vec.y - safePos.y))
        // Keep the entire swing legible when rubble falls between the camera
        // and a wrapped chain, including the stretch between the two vehicles.
        if (f.part || f.bay != null || hooks.length) {
          const dx = (safePos.x - carPos.x) * w,
            dz = safePos.y - carPos.y
          const px = (vec.x - carPos.x) * w,
            pz = vec.y - carPos.y
          const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz || 1), 0, 1)
          d = min(d, hypot(px - t * dx, pz - t * dz))
          for (let h of hooks) {
            const post = temp.position.set(h.pole.x, 0.7, h.pole.z).project(this.camera)
            d = min(d, hypot((vec.x - post.x) * w, vec.y - post.y))
          }
        }
      }
      if (f.part || f.bay != null) d -= 0.039
      return clamp((d - 0.119) * 9, 0.055, 1)
    }
    this.cityDraw(clearance)
    for (let b of r.bodies)
      if (b.type !== 'vault' && !(r.over && !r.s?.win && b === r.p)) this.automobile(b)
    for (let b of this.wrecks) this.automobile(b)
    for (let b of r.wrecks) this.automobile(b)
    for (let j = this.lightCount; j < 4; j++) this.lights[j].intensity = 0
    for (const tow of r.tows) {
      const v = tow.v,
        inner = tow !== r
      let s = tow.load.r / 1.43
      this.draw(
        'vault',
        (inner ? 3 : r.opts.vault || 0) + 4 * (r.s?.rank.ballast || 0),
        matrix(
          v.x,
          0.022 +
            0.037 * abs(r.lateralPull) +
            (r.s ? 0.28 * Math.exp(-12 * v.age) * abs(cos(18 * v.age)) : 0),
          v.z,
          v.a,
          0.024 * r.lateralPull,
          0.012 * r.strain,
          s,
          s,
          s,
        ),
      )
      this.shade(v.x, v.z, 5.3 * s, 5.3 * s, v.a)
      this.shade(v.x, v.z, 4.1 * s, 4.1 * s, v.a, 0.035)
      let cable = tow.cable || tow.rope
      for (let i = 0; i < cable.length - 1; i++) {
        let a = cable[i],
          b = cable[i + 1],
          l = hypot(a.x - b.x, a.z - b.z)
        this.draw(
          'link',
          inner ? 1 : 0,
          matrix(
            (a.x + b.x) / 2,
            (a.y + b.y) / 2,
            (a.z + b.z) / 2,
            Math.atan2(b.x - a.x, a.z - b.z),
            i % 2 ? 1.33 : 0.11,
            Math.atan2(b.y - a.y, l),
            1,
            1,
            max(tow.snag?.path?.arc ? 0.28 : 0.5, hypot(l, b.y - a.y) / 0.576),
          ),
        )
        this.shade(a.x, a.z, 0.72, 0.73)
      }
    }
    for (let [x, z, a, l] of this.skids)
      this.rubber.push(matrix(x, 0.023, z, a, 0, -PI / 2, 0.292, l, 1))
    for (const f of r.debris) {
      const { x, y, z, a, w, halfH: h, halfD: d, kind, tilt } = f
      let batch = y + f.h > 0.94 && clearance(f) < 0.96 ? this.occluding : this.rubble
      let k = min(1, f.life / 0.18)
      let shade =
        kind === 'wall'
          ? walls[f.paint]
          : kind === 'roof'
            ? 0xb7a893
            : kind === 'timber'
              ? 0x96643a
              : kind === 'hydrant'
                ? 0xd83f22
                : kind === 'barrier'
                  ? 0xff7a22
                  : kind === 'bin'
                    ? 0x1e706d
                    : kind === 'crate'
                      ? 0xc58541
                      : 0x465366
      if (f.part) {
        panel(this, matrix(x, y, z, a, 0, tilt, k, k, k), f.owner, f.part, batch, true)
        this.shade(x, z, w * 3.16 * k, f.d * 3.16 * k, a, 0.052)
        continue
      }
      batch.push(matrix(x, y, z, a, 0, tilt, 2 * w * k, 2 * h * k, 2 * d * k), shade)
      if (kind === 'wall' || kind === 'roof') {
        let off = h * k * sin(tilt)
        batch.push(
          matrix(
            x - off * sin(a),
            y + h * k * cos(tilt),
            z + off * cos(a),
            a,
            0,
            tilt,
            w * 1.87 * k,
            0.055 * k,
            d * 1.82 * k,
          ),
          kind === 'wall' ? 0xffedd6 : 0x857e75,
        )
      } else {
        for (let side of [-1, 1]) {
          let off = d * 0.64 * side * k
          batch.push(
            matrix(
              x - off * sin(a) * cos(tilt),
              y - off * sin(tilt),
              z + off * cos(a) * cos(tilt),
              a,
              0,
              tilt,
              2.05 * w * k,
              2.06 * h * k,
              d * 0.17 * k,
            ),
            kind === 'mast' ? 0xffc329 : 0x353b4a,
          )
        }
      }
      this.shade(x, z, w * 3.24 * k, f.d * 3.24 * k, a, 0.051)
    }
    for (let f of this.effects) {
      let life = f.life / f.start
      if (f.type === 'bill') {
        let k = min(1, f.life * 3)
        this.bills.push(matrix(f.x, f.y, f.z, f.rot, f.rot * 1.56, f.rot * 0.77, f.w * k, f.d * k, 1))
      } else if (f.type === 'chip') {
        let k = min(1, f.life * 3) * (f.w > 0.48 ? clearance(f) : 1)
        this.chips.push(
          matrix(f.x, f.y, f.z, f.rot, f.rot * 1.56, f.rot * 0.77, f.w * k, f.h * k, f.d * k),
          f.col,
        )
      } else if (f.type === 'spark') {
        let l = hypot(f.vx, f.vz),
          k = min(1, f.life * 8)
        this.sparks.push(
          matrix(
            f.x,
            f.y,
            f.z,
            Math.atan2(f.vx, -f.vz),
            0,
            Math.atan2(f.vy, l),
            f.w * k,
            f.w * k,
            0.063 + l * 0.021,
          ),
          f.col,
        )
        this.flare(f.x, f.y, f.z, f.w * 9 * k, 0xff8024)
      } else if (f.type === 'fire') this.flare(f.x, f.y, f.z, f.w * life, f.col)
      else
        this.flare(
          f.x,
          f.y,
          f.z,
          f.w * (this.title ? 0.88 : ((1 - life) * 2.6 + 0.72) * (f.w > 1.8 ? clearance(f) : 1)),
          color.set(f.col).multiplyScalar(min(1, life * 4)),
          false,
          true,
        )
    }
    if (!this.title) this.streetFX.draw(r)
    for (let b of this.batches) b.flush()
    this.renderer.render(this.scene, this.camera)
  }
}
