import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { TAU, rand, cars } from './sim.js'
const { sin, cos, PI } = Math,
  half = PI / 2
export const dark = 0x141a26,
  rubber = 0x14141a,
  steel = 0x8293a2,
  silver = 0xdce7ee,
  gold = 0xffb125,
  glass = 0x0c1c2c
export const paints = [0xffc431, 0x64c2bc, 0xede6da, 0xe86652, 0x5e8cc7]
export const walls = [
  0xffb38b, 0x6ececf, 0xf1debc, 0xffddd2, 0xe6a072, 0x98cbc0, 0xff986e, 0x8cc3d3, 0xead7ca,
]
export const trims = [
  0xdf353a, 0x007576, 0xe84e27, 0xc84165, 0x16707c, 0xe95e29, 0x106477, 0xca3838, 0x2a7584,
]
const names = [
  'BURGER CLUB',
  'OCEAN VIEW',
  'SUNSET   •   MART',
  'PALMS  HOTEL',
  'CAFÉ   CALI',
  'AUTO  PARTS',
  'LUCKY   7',
  'VINYL  RECORDS',
  'COASTAL   BANK',
  'POLICE',
  'CITY  PD',
  'WRECK',
  '24H   PARK',
  'PORT   06',
  'CUSTOMS',
  'FREIGHT',
  'PIER   9',
  'BAY   CARGO',
  'MARINA',
]
function canvas(w, h) {
  let e = document.createElement('canvas')
  e.width = w
  e.height = h
  return e.getContext('2d')
}
function texture(c) {
  let t = new T.CanvasTexture(c.canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function atlas() {
  let c = canvas(1024, 2048)
  for (let i = 0; i < names.length; i++) {
    let x = (i % 2) * 512,
      y = Math.floor(i / 2) * 128
    c.fillStyle =
      i === 9 || i === 10
        ? '#f3f3ee'
        : i === 11
          ? '#ffb61f'
          : '#' + trims[(i < 13 ? i : i - 13) % 9].toString(16).padStart(6, '0')
    c.fillRect(x, y, 512, 128)
    c.fillStyle = i >= 9 && i <= 11 ? '#152136' : '#fff6db'
    c.font = i === 9 ? 'italic 105px Barlow' : '86px Barlow'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(names[i], x + 256, y + 60, 464)
    if (i !== 9 && i !== 10) {
      c.fillRect(x + 9, y + 6, 494, 4)
      c.fillRect(x + 9, y + 118, 494, 4)
    }
  }
  return texture(c)
}
export function environment(city) {
  let faces = []
  for (let side = 0; side < 6; side++) {
    const c = canvas(256, 256),
      g = c.createLinearGradient(0, 0, 0, 256)
    let sky =
      city === 2
        ? ['#162b59', '#4194c4', '#ffd2ee']
        : city === 1
          ? ['#604b94', '#ff8f65', '#ffe2a5']
          : ['#479ae2', '#b6e6ff', '#fff7ed']
    g.addColorStop(0, sky[0])
    g.addColorStop(0.38, sky[1])
    g.addColorStop(0.5, sky[2])
    g.addColorStop(0.52, '#677080')
    g.addColorStop(1, '#151821')
    c.fillStyle = side === 2 ? sky[0] : side === 3 ? '#222731' : g
    c.fillRect(0, 0, 256, 256)
    if (side !== 2 && side !== 3) {
      const random = rand(112 + side)
      for (let i = 0; i < 28; i++) {
        let x = random() * 256,
          h = random() ** 3 * 80
        c.fillStyle = ['#142538', '#30475d', '#5c7785', '#ffcf93'][i % 4]
        c.fillRect(x, 129 - h, random() * 22, 18 + h)
        c.fillStyle = '#ffeac9'
        c.fillRect(x, 129 - h, 1, h)
      }
      c.fillStyle = '#fff'
      c.fillRect(0, 104, 256, 4)
      if (side === 1) c.fillRect(55, 48, 35, 65)
    }
    faces.push(c.canvas)
  }
  let env = new T.CubeTexture(faces)
  env.colorSpace = T.SRGBColorSpace
  env.needsUpdate = true
  return env
}
// Baked road surface per intersection. The texture wraps exactly at block seams.
export function asphalt(city) {
  let c = canvas(2048, 2048),
    r = rand(4832),
    s = 2048 / 56
  c.fillStyle = ['#49505c', '#54525c', '#384255'][city]
  c.fillRect(0, 0, 2048, 2048)
  c.translate(1024, 1024)
  c.scale(s, s)
  function rect(x, y, w, h, color) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function line(x, y, X, Y, w, color) {
    c.lineWidth = w
    c.strokeStyle = color
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  for (let i = 0; i < 100; i++) {
    let x = r() * 56 - 28,
      y = r() * 56 - 28
    rect(x, y, 1 + r() * 8, 1 + r() * 7, 'rgba(24,30,46,.06)')
    for (let j = 0; j < 9; j++) {
      let X = x + r() * 0.83 - 0.3,
        Y = y + r() * 0.7 - 0.44
      line(x, y, X, Y, 0.023, '#30364380')
      x = X
      y = Y
    }
  }
  for (let k = 0; k < 4; k++) {
    c.rotate(half)
    let g = c.createLinearGradient(10, 0, 14, 0)
    g.addColorStop(0, '#0c122000')
    g.addColorStop(1, '#071129af')
    rect(10, 12, 4, 17, g)
    rect(0.107, 13.6, 0.121, 15, '#ffbb34')
    rect(-0.228, 13.6, 0.121, 15, '#ffbb34')
    for (let y = 14; y < 28; y += 2.4) rect(0.048, y, 0.06, 0.14, '#ffdb72')
    for (let y = 15; y < 28; y += 6) rect(5.35, y, 0.14, 3.3, '#ede8dc')
    rect(10.75, 13, 0.165, 15, '#dedbcc')
    rect(12.46, 13, 0.08, 16, '#b3b2b2')
    rect(13.44, 13, 0.42, 16, '#232532')
    for (let x = -9.9; x < 10; x += 1.18) rect(x, 10.05, 0.7, 2.18, '#ece9db')
    rect(-10.5, 12.87, 10.3, 0.31, '#e6e6dc')
    for (let x of [-8, -2.8]) {
      rect(x - 0.145, 17.2, 0.29, 2.35, '#eee9dc')
      c.fillStyle = '#eee9dc'
      c.beginPath()
      c.moveTo(x - 0.71, 17.7)
      c.lineTo(x, 15.95)
      c.lineTo(x + 0.71, 17.7)
      c.fill()
      if (x === -8) {
        line(x, 19.1, x - 1.1, 18.15, 0.24, '#eee9dc')
        rect(x - 1.25, 17.93, 0.27, 0.87, '#eee9dc')
      }
    }
    for (let l = 1.65; l < 11; l += 2.48) {
      let grad = c.createLinearGradient(l - 0.88, 0, l + 0.88, 0)
      grad.addColorStop(0, '#11131f00')
      grad.addColorStop(0.5, '#14172a26')
      grad.addColorStop(1, '#11131f00')
      rect(l - 0.88, 13, 1.76, 15, grad)
    }
    for (let i = 0; i < 2; i++) {
      c.lineWidth = 0.2
      c.strokeStyle = '#1c1a292a'
      c.beginPath()
      c.arc(17, 17, 14 + i * 1.8, PI, PI * 1.5)
      c.stroke()
    }
    rect(12.73, 16, 0.63, 1.2, '#303036')
    for (let i = 16; i < 17.1; i += 0.13) rect(12.77, i, 0.55, 0.034, '#84848a')
    for (let i = 0; i < 2; i++) {
      c.beginPath()
      c.arc(6.7, 23, 0.58 - i * 0.082, 0, TAU)
      c.fillStyle = i ? '#343947' : '#7a7980'
      c.fill()
    }
    for (let i = 0; i < 6; i++) line(6.43, 22.72 + i * 0.11, 6.97, 22.72 + i * 0.11, 0.045, '#626674')
  }
  c.resetTransform()
  let img = c.getImageData(0, 0, 2048, 2048),
    d = img.data
  for (let i = 0; i < d.length; i += 4) {
    let n = (r() + r() - 1) * 30
    if (d[i] > 120 && r() < 0.097) n -= 93
    for (let j = 0; j < 3; j++) d[i + j] += n
  }
  c.putImageData(img, 0, 0)
  let t = texture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export function billTexture() {
  let c = canvas(256, 128)
  c.fillStyle = '#e4efb3'
  c.fillRect(0, 0, 256, 128)
  c.strokeStyle = '#24604a'
  c.lineWidth = 6
  c.strokeRect(9, 9, 238, 110)
  c.fillStyle = '#28745a'
  c.beginPath()
  c.ellipse(128, 64, 44, 54, 0, 0, TAU)
  c.fill()
  c.font = '43px Barlow'
  c.textAlign = 'center'
  c.fillText('100', 49, 78)
  c.fillText('100', 207, 78)
  c.font = '81px Anton'
  c.fillStyle = '#e1e9bf'
  c.fillText('$', 128, 99)
  return texture(c)
}
export function radial(smoke = false) {
  let c = canvas(128, 128),
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#fff')
  g.addColorStop(smoke ? 0.56 : 0.18, smoke ? '#ffffffb0' : '#ffffff70')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return texture(c)
}
const cube = new T.BoxGeometry(),
  plane = new T.PlaneGeometry(),
  geos = new Map()
function cached(key, make) {
  if (!geos.has(key)) geos.set(key, make())
  return geos.get(key)
}
// Bake all rigid detail into one geometry per finish for each model.
class Model {
  constructor() {
    this.parts = {}
  }
  put(g, m, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, uv) {
    let p = (this.parts[m] ??= { position: [], color: [], normal: [], uv: [] })
    let mat = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
      new T.Vector3(w, h, d),
    )
    let normal = new T.Matrix3().getNormalMatrix(mat),
      v = new T.Vector3(),
      col = new T.Color(color),
      a = g.attributes
    for (let i = 0; i < (g.index?.count ?? a.position.count); i++) {
      let j = g.index ? g.index.getX(i) : i
      v.fromBufferAttribute(a.position, j).applyMatrix4(mat)
      p.position.push(v.x, v.y, v.z)
      v.fromBufferAttribute(a.normal, j).applyMatrix3(normal).normalize()
      p.normal.push(v.x, v.y, v.z)
      p.color.push(col.r, col.g, col.b)
      if (uv != null)
        p.uv.push(
          ((uv % 2) + 0.01 + a.uv.getX(j) * 0.98) * 0.5,
          1 - (Math.floor(uv / 2) + 0.99 - 0.98 * a.uv.getY(j)) / 16,
        )
    }
  }
  box(c, x, y, z, w, h, d, m = 'base', rx = 0, ry = 0, rz = 0) {
    this.put(cube, m, c, x, y, z, w, h, d, rx, ry, rz)
  }
  round(c, x, y, z, w, h, d, r, m = 'paint', rx = 0, ry = 0, rz = 0) {
    this.put(
      cached([w, h, d, r].join(), () => new RoundedBoxGeometry(w, h, d, 1, r)),
      m,
      c,
      x,
      y,
      z,
      1,
      1,
      1,
      rx,
      ry,
      rz,
    )
  }
  cyl(c, x, y, z, r, h, m = 'base', rx = 0, rz = 0, n = 12, taper = 1) {
    this.put(
      cached('c' + n + ',' + taper, () => new T.CylinderGeometry(taper, 1, 1, n)),
      m,
      c,
      x,
      y,
      z,
      r,
      h,
      r,
      rx,
      0,
      rz,
    )
  }
  ring(c, x, y, z, r, t, m = 'chrome', rx = 0, ry = 0) {
    this.put(
      cached('r' + t / r, () => new T.TorusGeometry(1, t / r, 6, 24)),
      m,
      c,
      x,
      y,
      z,
      r,
      r,
      r,
      rx,
      ry,
    )
  }
  sign(i, x, y, z, w, h, ry = 0, rx = 0) {
    this.put(plane, 'sign', 0xffffff, x, y, z, w, h, 1, rx, ry, 0, i)
  }
  finish() {
    let result = {}
    for (let [m, p] of Object.entries(this.parts)) {
      let g = new T.BufferGeometry()
      for (let [k, v] of Object.entries(p))
        if (v.length) g.setAttribute(k, new T.Float32BufferAttribute(v, k === 'uv' ? 2 : 3))
      g.computeBoundingSphere()
      result[m] = g
    }
    return result
  }
}
const both = [-1, 1]
export function vehicle(kind, i = 0) {
  let b = new Model(),
    hero = kind === 'hero',
    cop = kind === 'cop' || kind === 'heavy',
    heavy = kind === 'heavy'
  let paint = hero ? cars[i].color : cop ? [0x121b29, 0xc12528, 0xd79b06, 0x351733][i] : paints[i],
    trim = hero && i === 2 ? 0x311d29 : dark
  let cw = hero ? 2.28 : 2.17,
    roof = hero ? (i === 4 ? 1.78 : i === 3 ? 1.39 : 1.48) : heavy ? 2 : 1.62
  b.round(rubber, 0, 0.38, 0, cw - 0.18, 0.36, 4.57, 0.105, 'base')
  b.round(paint, 0, 0.78, 0, cw, 0.77, 4.74, 0.16)
  b.round(paint, 0, 1.03, -1.29, cw - 0.13, 0.31, 2.03, 0.1)
  b.round(paint, 0, 1.02, 1.59, cw - 0.1, 0.28, 1.35, 0.1)
  // Raked windshield and wraparound greenhouse.
  let sh = roof - 1.04
  b.round(glass, 0, 1.02 + sh * 0.48, 0.28, cw - 0.39, sh, 1.79, 0.125, 'glass')
  b.box(
    glass,
    0,
    1.04 + sh * 0.5,
    -0.77,
    cw - 0.51,
    0.07,
    Math.hypot(0.73, sh),
    'glass',
    -Math.atan2(sh, 0.73),
  )
  b.box(
    0x172135,
    0,
    1.052 + sh * 0.908,
    -0.491,
    cw - 0.516,
    0.089,
    0.143,
    'glass',
    -Math.atan2(sh, 0.73),
  )
  b.box(steel, 0, 1.127, -1.057, cw - 0.443, 0.024, 0.055, 'chrome', -Math.atan2(sh, 0.73))
  b.box(
    glass,
    0,
    1.04 + sh * 0.5,
    1.36,
    cw - 0.48,
    0.06,
    Math.hypot(0.67, sh),
    'glass',
    Math.atan2(sh, 0.67),
  )
  b.round(
    cop ? [0xf4f2e9, 0x26283b, 0xffc431, 0x1a1b2c][i] : paint,
    0,
    roof,
    0.302,
    cw - 0.435,
    0.13,
    1.63,
    0.059,
  )
  for (let s of both) {
    b.box(
      paint,
      s * (cw * 0.5 - 0.215),
      1.04 + sh * 0.5,
      -0.782,
      0.105,
      0.115,
      Math.hypot(0.8, sh),
      'paint',
      -Math.atan2(sh, 0.73),
    )
    b.box(
      paint,
      s * (cw * 0.5 - 0.215),
      1.04 + sh * 0.5,
      1.31,
      0.175,
      0.124,
      Math.hypot(0.83, sh),
      'paint',
      Math.atan2(sh, 0.67),
    )
    b.box(trim, s * (cw * 0.5 - 0.19), 1.04 + sh * 0.5, 0.42, 0.075, sh, 0.108)
    b.box(silver, s * (cw * 0.5 - 0.146), 1.122, 0.24, 0.067, 0.038, 2.49, 'chrome')
    b.box(trim, s * cw * 0.5, 0.48, 0.06, 0.044, 0.15, 2.58)
    b.box(cop ? 0xf1f1ed : paint, s * (cw * 0.5 - 0.01), 0.81, 0.055, 0.05, 0.6, 1.89, 'paint')
    if (cop) b.sign(9, s * (cw * 0.5 + 0.022), 0.82, 0.06, 1.64, 0.45, half * s)
    b.box(silver, s * (cw * 0.5 + 0.02), 1.023, 0.45, 0.04, 0.046, 0.21, 'chrome')
    b.round(paint, s * (cw * 0.5 + 0.05), 1.18, -0.61, 0.27, 0.14, 0.205, 0.05)
    b.box(glass, s * (cw * 0.5 + 0.055), 1.188, -0.499, 0.2, 0.092, 0.02, 'glass')
    if (hero) {
      for (let j = 0; j < 3; j++)
        b.box(trim, s * 1.16, 0.84, -0.83 + j * 0.12, 0.026, 0.225, 0.063, 'base', -0.26)
      if (i === 3) {
        // Off-centre pearl stripe with a narrow gold pinstripe.
        let u = s < 0 ? 0.18 : 0.47,
          stripe = s < 0 ? 0xfbf0f4 : 0xff9936,
          w = s < 0 ? 0.36 : 0.085
        b.box(stripe, u, 1.19, -1.353, w, 0.019, 1.765)
        b.box(stripe, u, roof + 0.069, 0.315, w, 0.017, 1.51)
        b.box(stripe, u, 1.165, 1.9, w, 0.014, 0.71)
        b.box(stripe, s * 1.17, 0.63, 0.055, 0.051, 0.155, 1.94)
        b.box(dark, s * 0.94, 1.43, 2.094, 0.064, 0.58, 0.28)
      } else if (i !== 4) {
        b.box(trim, s * 0.3, 1.19, -1.353, 0.44, 0.015, 1.765)
        b.box(trim, s * 0.3, roof + 0.068, 0.315, 0.44, 0.012, 1.51)
        b.box(trim, s * 0.3, 1.165, 1.9, 0.44, 0.014, 0.71)
        b.box(trim, s * 0.3, 1.11, -2.315, 0.44, 0.094, 0.022)
        b.box(trim, s * 0.82, 1.222, 2.04, 0.08, 0.23, 0.16)
      }
    }
    for (let j of both) {
      let z = j * 1.52,
        r = hero ? 0.48 : 0.448
      b.round(paint, s * (cw * 0.5 - 0.06), 0.768, z, 0.274, 0.56, 1.18, 0.122)
      b.cyl(rubber, s * (cw * 0.5 - 0.012), 0.49, z, r, 0.34, 'base', 0, half, 20)
      let x = s * (cw * 0.5 + 0.166)
      b.cyl(steel, x, 0.49, z, r * 0.71, 0.026, 'chrome', 0, half, 20)
      b.cyl(dark, x + s * 0.018, 0.49, z, r * 0.61, 0.03, 'base', 0, half, 16)
      if (hero)
        for (let l = 0; l < 5; l++)
          b.box(steel, x + s * 0.039, 0.49, z, 0.03, 0.53, 0.052, 'chrome', (l * PI) / 5)
      b.cyl(hero ? gold : silver, x + s * 0.054, 0.49, z, 0.103, 0.055, 'chrome', 0, half)
      if (hero) b.ring(0x44424a, x, 0.49, z, 0.406, 0.012, 'base', 0, half)
    }
  }
  b.round(trim, 0, 0.82, -2.344, cw - 0.11, 0.444, 0.112, 0.05, 'base')
  b.round(trim, 0, 0.874, 2.338, cw - 0.089, 0.35, 0.112, 0.051, 'base')
  for (let j = 0; j < 4; j++) b.box(steel, 0, 0.69 + j * 0.074, -2.406, 1, 0.022, 0.02, 'chrome')
  for (let s of both) {
    for (let k = 0; k < 2; k++) {
      b.cyl(steel, s * (0.675 + 0.272 * k), 0.865, -2.42, 0.148, 0.088, 'chrome', half)
      b.cyl(0xfff5c7, s * (0.675 + 0.272 * k), 0.865, -2.473, 0.122, 0.033, 'lit', half)
      b.cyl(dark, s * (0.68 + 0.223 * k), 0.345, 2.354, 0.099, 0.24, 'chrome', half)
      b.cyl(rubber, s * (0.68 + 0.223 * k), 0.345, 2.486, 0.073, 0.022, 'base', half)
    }
    for (let k = 0; k < 3; k++)
      b.box(0xff2715, s * (0.502 + 0.214 * k), 0.893, 2.408, 0.17, 0.195, 0.041, 'lit')
    b.box(0xff8a19, s * 1.01, 0.571, -2.37, 0.18, 0.076, 0.065, 'lit')
    b.round(silver, 0, 0.51, s * 2.343, cw + 0.03, 0.121, 0.204, 0.054, 'chrome')
  }
  b.sign(11, 0, 0.756, 2.413, 0.53, 0.193)
  b.box(trim, 0, 0.326, -2.37, cw + 0.075, 0.088, 0.34)
  if (hero) {
    if (i !== 4 && i !== 3) b.round(trim, 0, 1.34, 2.085, 2.24, 0.107, 0.324, 0.048, 'base', 0.15)
    if (i === 4) {
      // Plate armor, brush guard, tow hardware and roof bar.
      b.round(dark, 0, 1.215, -1.69, 1.65, 0.137, 0.99, 0.065)
      b.round(steel, 0, 1.298, -1.69, 1.45, 0.04, 0.8, 0.018, 'chrome')
      b.box(dark, 0, 1.91, -0.32, 1.82, 0.17, 0.22)
      b.round(dark, 0, 0.65, -2.546, 2.48, 0.29, 0.21, 0.07)
      for (let s of both) {
        b.box(trim, s * 0.51, 0.97, -2.55, 0.13, 0.64, 0.15)
        b.box(silver, s * 0.5, 1.31, -2.434, 0.11, 0.15, 0.48, 'chrome')
        b.box(trim, s * 1.174, 0.829, 0.016, 0.13, 0.57, 1.9)
        b.box(paint, s * 1.25, 0.812, 0, 0.07, 0.385, 1.66)
        for (let n = 0; n < 3; n++) {
          b.box(0xffac22, s * 1.294, 0.81, 0.33 * n - 0.24, 0.026, 0.381, 0.154, 'paint', -0.43)
          b.box(0xfff7c7, s * (0.149 + n * 0.295), 1.921, -0.44, 0.242, 0.127, 0.045, 'lit')
        }
        b.box(dark, s * 0.839, 1.885, 0.348, 0.097, 0.154, 1.43)
        for (let j of both) b.round(dark, s * 1.13, 1.003, 1.52 * j, 0.36, 0.21, 1.25, 0.08)
        b.cyl(steel, s * 0.91, 1.26, 1.82, 0.103, 0.6, 'chrome')
        b.cyl(dark, s * 0.91, 1.566, 1.82, 0.084, 0.06)
      }
      for (let i = 0; i < 4; i++) b.box(dark, 0, 1.882, 0.06 + i * 0.305, 1.62, 0.08, 0.113)
      b.box(trim, 0, 1.27, -2.55, 1.17, 0.098, 0.15)
      b.box(trim, 0, 1.231, 1.899, 1.53, 0.186, 0.53)
      b.cyl(gold, 0, 1.348, 1.92, 0.111, 1.23, 'chrome', 0, half)
    } else if (i === 3) {
      b.round(dark, 0, 1.704, 2.101, 2.45, 0.09, 0.438, 0.034, 'base', 0.16)
      b.box(0xfdf6ee, 0, 1.771, 2.026, 2.36, 0.02, 0.134, 'paint', 0.16)
      for (let u of both) {
        b.box(paint, u * 1.22, 1.716, 2.101, 0.055, 0.284, 0.542)
        b.box(dark, u * 0.66, 1.21, -1.57, 0.25, 0.061, 0.82)
        for (let j = 0; j < 4; j++)
          b.box(steel, u * 0.66, 1.259, -1.85 + j * 0.17, 0.255, 0.042, 0.074, 'chrome', 0.12)
        b.box(0xff50dd, u * 1.133, 0.287, 0, 0.089, 0.047, 2.19, 'lit')
      }
    } else if (i === 1) {
      b.box(dark, 0, 1.604, 0.04, 0.76, 0.16, 0.43)
      for (let u of both) {
        b.box(dark, u * 0.83, 1.329, 2.079, 0.079, 0.491, 0.46)
        b.box(trim, 0, 1.57, 2.056, 2.34, 0.097, 0.423, 'base', 0.117)
        for (let k = 0; k < 4; k++) b.box(dark, u * 0.497, 1.199, -1.44 - k * 0.16, 0.47, 0.053, 0.106)
      }
    } else {
      if (i === 2)
        for (let u of both) {
          b.cyl(steel, u * 1.178, 0.37, 0.05, 0.118, 2.017, 'chrome', half)
          b.box(steel, u * 0.905, 1.232, -1.683, 0.199, 0.103, 1.027, 'chrome')
          b.box(trim, u * 1.104, 1.334, 2.06, 0.063, 0.316, 0.463)
        }
      b.round(steel, 0, 1.266, -1.535, 0.67, 0.254, 0.674, 0.063, 'chrome')
      b.round(dark, 0, 1.366, -1.595, 0.606, 0.195, 0.68, 0.052, 'base')
      for (let i = -1; i <= 1; i++) {
        b.cyl(silver, 0.175 * i, 1.38, -1.933, 0.093, 0.15, 'chrome', half)
        b.cyl(0x1a1310, 0.175 * i, 1.38, -2.016, 0.07, 0.025, 'base', half)
      }
    }
    for (let k = 0; k < 4; k++)
      b.box(trim, 0, roof - 0.064 - k * 0.073, 1.15 + k * 0.117, 1.59, 0.036, 0.075)
    b.ring(silver, 0, 0.526, 2.514, 0.194, 0.07, 'chrome', half)
  }
  if (cop) {
    b.box(dark, 0, roof + 0.116, 0.14, 1.66, 0.12, 0.394)
    for (let s of both) {
      b.round(
        s < 0 ? 0xff1428 : 0x118dff,
        s * 0.47,
        roof + 0.223,
        0.14,
        0.76,
        0.176,
        0.34,
        0.046,
        'lit',
      )
      b.box(dark, 0.515 * s, 0.668, -2.561, 0.107, 0.81, 0.12)
    }
    b.cyl(steel, 0.74, 1.687, 1.824, 0.018, 1.295)
    b.box(dark, 0, 0.68, -2.588, 1.49, 0.111, 0.105)
    if (heavy) {
      b.box(steel, 0, 1.23, -1.57, 1.836, 0.135, 0.766)
      b.box(gold, 0, 0.52, -2.588, 2, 0.155, 0.135)
    }
  }
  return b.finish()
}
export function safe(model) {
  const i = model % 4,
    plates = Math.floor(model / 4)
  let b = new Model(),
    c = [0x4a5b72, 0x422f36, 0xe59322, 0x173444][i],
    rim = i >= 2 ? gold : steel
  // Riveted ballast, with one painted stripe per plate beside the top dial.
  for (let j = 0; j < plates; j++)
    for (let sign of both) {
      const z = (j - 1) * 0.76
      b.box(dark, sign * 1.13, 2.748, z, 0.48, 0.16, 0.72)
      b.box(i === 3 ? gold : 0xf47127, sign * 1.13, 2.845, z, 0.38, 0.063, 0.63, 'paint')
      for (let end of both)
        b.cyl(silver, sign * 1.13, 2.88, z + end * 0.22, 0.057, 0.045, 'chrome', 0, 0, 6)
    }
  if (i === 3)
    for (let side of both) {
      b.box(gold, 0, 2.776, side * 1.204, 1.98, 0.13, 0.28, 'paint')
      b.box(gold, side * 1.12, 1.39, 1.608, 0.17, 2.36, 0.11, 'paint')
    }
  b.round(c, 0, 1.37, 0, 2.84, 2.72, 2.84, 0.18, 'paint')
  for (let s of both) {
    b.round(dark, 0, 1.39, 1.387 * s, 2.65, 2.54, 0.138, 0.064, 'base')
    b.round(rim, 0, 1.39, 1.47 * s, 2.49, 2.38, 0.108, 0.05, 'chrome')
    b.round(c, 0, 1.39, 1.528 * s, 2.29, 2.18, 0.081, 0.04)
    for (let t of both) {
      b.box(rim, s * 1.338, 1.39, t * 1.337, 0.214, 2.708, 0.218, 'chrome')
      b.box(rim, s * 1.356, 1.35 + t * 1.219, 0, 0.183, 0.196, 2.694, 'chrome')
      b.box(rim, 0, 1.35 + t * 1.219, s * 1.409, 2.72, 0.202, 0.17, 'chrome')
      for (let j = 0; j < 5; j++) {
        b.cyl(silver, s * 1.464, 1.35 + t * 1.219, j * 0.515 - 1.03, 0.066, 0.048, 'chrome', 0, half, 6)
        b.cyl(silver, j * 0.47 - 0.94, 1.35 + t * 1.199, s * 1.514, 0.056, 0.048, 'chrome', half, 0, 6)
      }
    }
    b.box(dark, s * 1.432, 1.363, 0, 0.08, 1.91, 1.96)
    b.box(c, s * 1.478, 1.363, 0, 0.069, 1.744, 1.79, 'paint')
    for (let j = 0; j < 3; j++) b.box(rim, s * 1.528, 1.03 + j * 0.32, 0, 0.079, 0.131, 1.08, 'chrome')
    for (let j of both) b.cyl(rim, -1.168, 1.363 + j * 0.69, 1.564, 0.143, 0.513, 'chrome')
  }
  // The brass wheel reads from above and behind.
  for (let top of [false, true]) {
    let y = top ? 2.76 : 1.396,
      z = top ? 0 : 1.59
    function wheel(c, r, dist, h, m) {
      b.cyl(c, 0, y + (top ? dist : 0), z + (top ? 0 : dist), r, h, m, top ? 0 : half, 0, 24)
    }
    wheel(dark, 0.932, 0, 0.1, 'base')
    wheel(rim, 0.823, 0.07, 0.096, 'chrome')
    wheel(dark, 0.741, 0.134, 0.062, 'base')
    b.ring(gold, 0, y + (top ? 0.23 : 0), z + (top ? 0 : 0.23), 0.65, 0.09, 'paint', top ? half : 0)
    for (let j = 0; j < 3; j++)
      b.box(
        gold,
        0,
        y + (top ? 0.23 : 0),
        z + (top ? 0 : 0.23),
        1.413,
        0.097,
        0.103,
        'chrome',
        0,
        top ? (j * PI) / 3 : 0,
        top ? 0 : (j * PI) / 3,
      )
    wheel(gold, 0.29, 0.238, 0.221, 'chrome')
    wheel(silver, 0.171, 0.37, 0.067, 'chrome')
  }
  b.cyl(dark, 1.56, 1.38, 0, 0.873, 0.093, 'base', 0, half, 24)
  b.cyl(rim, 1.62, 1.38, 0, 0.778, 0.055, 'chrome', 0, half, 24)
  b.cyl(dark, 1.674, 1.38, 0, 0.712, 0.064, 'base', 0, half, 24)
  b.ring(gold, 1.764, 1.38, 0, 0.606, 0.082, 'paint', 0, half)
  for (let j = 0; j < 3; j++) b.box(gold, 1.754, 1.38, 0, 0.09, 1.28, 0.099, 'paint', (j * PI) / 3)
  b.cyl(gold, 1.787, 1.38, 0, 0.224, 0.198, 'paint', 0, half)
  b.ring(silver, 0, 0.963, -1.542, 0.26, 0.088, 'chrome', half)
  if (i === 1)
    for (let s of both)
      for (let k = -1; k <= 1; k++)
        b.cyl(silver, s * 1.68, 1.48, k * 0.758, 0.264, 0.5, 'chrome', 0, -s * half, 8, 0)
  return b.finish()
}
export function link(inner) {
  let b = new Model()
  b.put(
    new T.TorusGeometry(1, inner ? 0.31 : 0.27, 6, 16),
    inner ? 'paint' : 'chrome',
    inner ? 0xffa417 : silver,
    0,
    0,
    0,
    0.193,
    0.38,
    0.193,
    half,
  )
  return b.finish()
}
export function street(type, i, city) {
  let b = new Model(),
    r = rand(634 + i),
    lime = city === 2 ? 0x64ffff : 0xf9f3e1
  if (type === 'panelSign') {
    let index = Math.floor(i / 3),
      k = i % 3
    b.sign(index, 0, 0, 0, 1, 1)
    let result = b.finish(),
      uv = result.sign.attributes.uv
    let u0 = ((index % 2) + 0.01) * 0.5
    for (let j = 0; j < uv.count; j++) {
      let t = (uv.getX(j) - u0) / 0.49
      uv.setX(
        j,
        u0 + (0.49 * ((k === 0 ? 0 : k === 1 ? 2.85 : 6.75) + t * (k === 1 ? 3.9 : 2.85))) / 9.6,
      )
    }
    return result
  }
  if (type === 'shop') {
    let color = city === 1 ? [0x446a8a, 0xc96031, 0xb3ada4, 0x437f82, 0xd59e4d, 0x976659][i] : walls[i],
      accent = trims[i],
      h = (city === 1 ? 1 + (i % 2) : 1 + (i % 3)) * 3.45 + 1.6,
      windows = city === 2 ? 0x152046 : 0x245473
    b.box(color, 0, h / 2, 0, 11.89, h, 11.89)
    b.box(0xb3a796, 0, h + 0.03, 0, 11.96, 0.15, 11.96)
    for (let n = 0; n < 4; n++) {
      let a = n * half,
        s = sin(a),
        c = cos(a)
      function face(col, x, y, z, w, H, d, m) {
        b.box(col, x * c + z * s, y, z * c - x * s, w, H, d, m, 0, a)
      }
      face(0xffecd1, 0, h - 0.17, 5.977, 12.35, 0.37, 0.424)
      face(accent, 0, h - 0.48, 5.948, 12.2, 0.122, 0.25, city === 2 ? 'lit' : 'base')
      face(color, 0, h + 0.29, 5.86, 11.84, 0.484, 0.22)
      if (city === 1) {
        for (let x = -5.5; x < 6; x += 0.79) face(color, x, h * 0.48, 5.977, 0.118, h * 0.94, 0.151)
        face(0x374550, 0, 2.26, 6.12, 7.33, 4.33, 0.19)
        for (let j = 0; j < 12; j++) face(0x7f9298, 0, 0.38 + 0.28 * j, 6.241, 6.89, 0.201, 0.16)
        b.sign(13 + i, 6.292 * s, 3.981, 6.292 * c, 7.12, 0.89, a)
        for (let x of [-3.63, 3.63])
          for (let j = 0; j < 8; j++)
            face(j % 2 ? 0x151b27 : 0xffae12, x, 0.25 + j * 0.46, 6.308, 0.289, 0.467, 0.267)
        continue
      }
      if (n === 2 || (n === 3 && i % 2)) continue
      face(windows, 0, 1.6, 5.96, 10.83, 2.856, 0.105)
      face(0x48758b, 0, 2.48, 6.024, 10.81, 0.908, 0.03)
      face(0x273442, 0, 0.245, 6.028, 10.827, 0.321, 0.173)
      for (let j = -4; j <= 4; j++)
        face(
          j % 3 === 0 ? color : 0xb1d0ca,
          j * 1.28,
          1.62,
          6.06,
          j % 3 === 0 ? 0.24 : 0.082,
          2.844,
          0.14,
        )
      for (let j = 0; j < 5; j++) {
        let x = (j - 2) * 2.13
        for (let y = 5.97; y < h - 1; y += 3.45) {
          face(windows, x, y, 5.97, 1.52, 2.11, 0.09)
          face(
            city === 2 && r() < 0.45 ? 0xffc890 : 0x498198,
            x,
            y + 0.395,
            6.025,
            1.36,
            1.13,
            0.028,
            city === 2 ? 'lit' : 'base',
          )
          face(color, x, y, 6.062, 0.07, 2.09, 0.079)
          face(0xffeed1, x, y - 1.076, 6.057, 1.756, 0.167, 0.35)
        }
      }
      if (n === 0 || n === 1) {
        face(accent, 0, 3.96, 6.028, 11.1, 1.078, 0.313)
        b.sign(city === 1 ? 13 + i : i, 6.204 * s, 3.969, 6.204 * c, 9.6, 0.97, a)
        for (let j = -7; j <= 7; j++) {
          let col = j % 2 === 0 && i % 3 !== 1 ? 0xffedd6 : accent
          b.box(
            col,
            j * 0.725 * c + 6.543 * s,
            3.208,
            6.543 * c - j * 0.725 * s,
            0.73,
            0.209,
            1.235,
            'base',
            0.312,
            a,
          )
          face(col, j * 0.725, 2.919, 7.09, 0.73, 0.38, 0.118)
        }
        if (city === 2) face(i % 2 ? 0x00faff : 0xff3799, 0, 2.857, 7.19, 10.8, 0.068, 0.07, 'lit')
      }
    }
    for (let j = 0; j < (i % 3) + 1; j++) {
      let x = r() * 7 - 3.5,
        z = r() * 7 - 3.5
      b.box(0x686776, x, h + 0.42, z, 2.4, 0.73, 1.573)
      b.box(0xd7d6c9, x, h + 0.8, z, 2.51, 0.11, 1.64)
      for (let s of both) {
        b.cyl(0x444556, x + 0.607 * s, h + 0.868, z, 0.52, 0.062)
        b.cyl(0x888787, x + 0.607 * s, h + 0.903, z, 0.199, 0.051)
      }
    }
    if (city === 1) {
      for (let k = 0; k <= i % 3; k++) {
        let col = [0x238181, 0xb74e22, 0x406588, 0xe0ac49][(k + i) % 4],
          z = k * 3.12 - 3.14
        b.box(col, 0, h + 1.41, z, 8.86, 2.62, 2.8)
        for (let x = -4; x <= 4; x += 0.52) b.box(col, x, h + 1.53, z, 0.136, 2.61, 2.98)
        b.sign(13 + i, 0, h + 1.5, z + 1.516, 5.2, 1)
      }
    } else if (i % 3 === 1) {
      b.cyl(0x744739, 2, h + 1.75, 2, 1.326, 3.34, 'base', 0, 0, 14)
      b.cyl(0x425260, 2, h + 3.84, 2, 1.602, 0.97, 'base', 0, 0, 14, 0.039)
      for (let j = 0; j < 3; j++) b.cyl(dark, 2, h + 0.792 + j * 1.065, 2, 1.345, 0.086)
    }
    if (city === 2) {
      let neon = i % 2 ? 0xff39ac : 0x31f2ff
      for (let k = 0; k < 4; k++) {
        let a = k * half
        b.box(neon, 6.19 * sin(a), h - 0.32, 6.19 * cos(a), 12.41, 0.11, 0.135, 'lit', 0, a)
        b.box(
          neon,
          6.02 * sin(a) + 6.02 * cos(a),
          h * 0.5,
          6.02 * cos(a) - 6.02 * sin(a),
          0.147,
          h,
          0.147,
          'lit',
        )
      }
      b.box(dark, 4.5, h * 0.65, 6.78, 0.498, 4, 1.452)
      for (let k = 0; k < 3; k++) b.box(neon, 4.5, h * 0.65 + k - 1, 6.78, 0.57, 0.45, 1.4, 'lit')
    }
  } else if (type === 'curb') {
    b.box(0xb3a699, 0, 0.055, 0, 29.04, 0.176, 29.04)
    b.box(0xe2d4be, 0, 0.127, 0, 28.89, 0.071, 28.89)
    b.box(0xb0967f, 0, 0.164, 0, 23.68, 0.02, 23.68)
    for (let k = 0; k < 4; k++) {
      let a = k * half
      for (let j = -6; j <= 6; j++) {
        let x = j * 2.16
        b.box(
          0x968d88,
          x * cos(a) + 13.02 * sin(a),
          0.166,
          13.02 * cos(a) - x * sin(a),
          0.024,
          0.016,
          2.89,
          'base',
          0,
          a,
        )
      }
      b.box(0xf4dfc3, 14.37 * sin(a), 0.112, 14.37 * cos(a), 28.94, 0.222, 0.281, 'base', 0, a)
      for (let s of both)
        b.box(
          0xd7533a,
          11.23 * s * cos(a) + 14.4 * sin(a),
          0.116,
          14.4 * cos(a) - 11.23 * s * sin(a),
          5.99,
          0.235,
          0.287,
          'base',
          0,
          a,
        )
    }
  } else if (type === 'park') {
    b.box(0x88aa5c, 0, 0.21, 0, 23.5, 0.18, 23.5)
    for (let s of both) b.box(0xd4c8a7, 0, 0.313, 0, 2, 0.032, 31, 'base', 0, s * 0.784)
  } else if (type === 'tree') {
    let h = 6.7 + i * 0.83,
      lean = 0.44 + i * 0.15
    b.box(0x927966, 0, 0.196, 0, 1.63, 0.093, 1.73)
    b.cyl(0x926043, lean / 2, h * 0.5, 0, 0.373, h, 'base', 0, -lean / h, 9, 0.56)
    for (let j = 0; j < 9; j++)
      b.cyl(
        j % 2 ? 0x704532 : 0xb88c61,
        (lean * j) / 9,
        0.36 + (h * j) / 9,
        0,
        0.397 - j * 0.016,
        0.082,
        'base',
        0,
        -lean / h,
        9,
      )
    for (let j = 0; j < 13; j++) {
      let a = j * 2.4,
        dx = sin(a),
        dz = cos(a),
        l = 3.14 + r() * 0.81,
        up = j < 7 ? 0.62 : 1.67,
        col = [0x508d34, 0x609d39, 0x2d793c, 0x81ae3a, 0x286d37][j % 5]
      // Tapered, folded and notched palm fronds.
      let pos = []
      function point(f, d) {
        let side = d * Math.pow(Math.max(0, sin(f * PI)), 0.65) * 0.55
        return [
          lean + dx * f * l + dz * side,
          h + up * sin(f * 2.29) - f * f * 1.446 - Math.abs(side) * 0.69,
          dz * f * l - dx * side,
        ]
      }
      for (let k = 0; k < 7; k++)
        for (let s of both) {
          let f = k / 7,
            g = (k + 1) / 7,
            P = point(f, 0),
            Q = point(g, 0),
            A = point(f, s),
            B = point(g, s * 0.65)
          let list = s === 1 ? [P, Q, A, A, Q, B] : [P, A, Q, Q, A, B]
          for (let v of list) pos.push(...v)
        }
      let geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geo.computeVertexNormals()
      b.put(geo, 'leaf', col, 0, 0, 0, 1, 1, 1)
    }
  } else if (type === 'light' || type === 'pole') {
    let light = type === 'light',
      h = light ? 5.9 : 7.1
    b.cyl(0x43505b, 0, h / 2, 0, 0.122, h, 'base', 0, 0, 9, 0.72)
    b.cyl(0x343c4b, 0, 0.539, 0, 0.225, 1.06)
    for (let y of [0.38, 0.79, 1.11]) b.cyl(0xffba21, 0, y, 0, 0.232, 0.14, 'paint')
    b.cyl(0x454e5c, 0, 0.22, 0, 0.31, 0.15)
    if (light) {
      b.box(0x3b3d45, 0, h, 1.754, 0.137, 0.143, 3.8)
      b.box(0xffa920, 0, h - 0.74, 3.48, 0.674, 1.66, 0.374)
      b.box(0x242431, 0, h - 0.74, 3.685, 0.604, 1.54, 0.049)
      for (let j = 0; j < 3; j++)
        b.cyl(
          j === i * 2 ? (j ? 0x33ff87 : 0xff3320) : 0x59352b,
          0,
          h - 0.24 - j * 0.5,
          3.754,
          0.172,
          0.105,
          'lit',
          half,
        )
      b.box(0xf9cd2e, 0, 2.326, 0.192, 0.436, 0.787, 0.332)
    } else {
      b.box(steel, 0, h, 1.012, 0.126, 0.163, 2.35)
      b.box(dark, 0, h, 2.255, 0.53, 0.24, 1.23)
      b.box(lime, 0, h - 0.14, 2.255, 0.482, 0.052, 1.096, 'lit')
    }
  } else if (type === 'bollard') {
    b.cyl(0x354154, 0, 0.27, 0, 0.33, 0.21)
    b.cyl(0x242b36, 0, 0.88, 0, 0.225, 1.28)
    for (let y of [0.55, 1.1, 1.39]) b.cyl(0xffbe2f, 0, y, 0, 0.229, 0.205, 'paint')
    b.cyl(0xe1eaf4, 0, 1.55, 0, 0.2, 0.095, 'chrome')
  } else if (type === 'hydrant') {
    b.cyl(0xe23619, 0, 0.624, 0, 0.208, 1.08)
    b.cyl(0xf34b21, 0, 0.853, 0, 0.305, 0.39, 'base', 0, half)
    for (let j of [0.326, 1.012, 1.136]) b.cyl(j === 1.012 ? silver : 0xc93015, 0, j, 0, 0.25, 0.088)
  } else if (type === 'crate') {
    b.box(0xd3914a, 0, 0.786, 0, 1.274, 1.263, 1.274)
    for (let s of both) b.box(0x794c36, 0.399 * s, 0.786, 0, 0.133, 1.315, 1.307)
  } else if (type === 'bin') {
    b.box(i ? 0x18695a : 0x227e9e, 0, 0.79, 0, 1.39, 1.21, 1)
    b.box(dark, 0, 1.417, 0, 1.477, 0.187, 1.065)
    for (let s of both) b.box(0xf9d451, 0.545 * s, 0.892, 0.515, 0.122, 0.301, 0.049)
  } else {
    for (let s of both) b.box(dark, 0.834 * s, 0.45, 0, 0.113, 0.9, 0.557)
    b.box(0xff581b, 0, 0.891, 0, 2.54, 0.514, 0.188)
    for (let j = -2; j <= 2; j++)
      b.box(0xfff2d8, 0.467 * j, 0.891, 0, 0.217, 0.557, 0.191, 'base', 0, 0, -0.38)
  }
  return b.finish()
}
