import { chromium } from 'playwright'
import assert from 'node:assert/strict'
let browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (err) => console.log(err))
  await page.goto('file://' + process.cwd() + '/Wrecking Cash.html#test')
  await page.waitForFunction(() => window.game)
  const results = await page.evaluate(() => {
    let v = game.view,
      cam = v.camera,
      Run = v.run.constructor,
      results = []
    for (let variant of ['classic', 'lockdown', 'double'])
      for (let [w, h] of [
        [1440, 900],
        [390, 844],
        [844, 390],
        [360, 812],
        [768, 1024],
        [970, 1050],
      ]) {
        const survival = variant !== 'classic'
        cam.aspect = w / h
        let xPeak = 0,
          yPeak = 0,
          out = 0,
          n = 0,
          stats = []
        for (let vault of [0, 1, 2])
          for (let car of [0, 1, 2, 3, 4]) {
            let r = new Run({ vault, car, seed: 10, survival })
            v.reset(r)
            if (variant === 'double') {
              r.s.level = 12
              for (let key of [
                'vault',
                'reach',
                'ballast',
                'twin',
                'reach',
                'ballast',
                'reach',
                'ballast',
              ]) {
                r.s.options = [key]
                r.s.choose(0)
              }
              if (r.tows.length !== 2) throw Error('missing inner load')
            }
            for (let i = 0; i < 4000 && !r.over; i++) {
              let t = r.time
              r.step({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
              if (r.s?.options) r.s.choose(0)
              r.events = []
              if (i % 2) continue
              v.aim(1 / 60)
              let oob = false
              for (let u of [r.p, ...r.tows.map((t) => t.v)])
                for (let a of [-1, 1])
                  for (let b of [-1, 1])
                    for (let y of [0, u === r.p ? 2.06 : u.w * 2.12]) {
                      let c = Math.cos(u.a),
                        s = Math.sin(u.a),
                        radius = u.w
                      let x = u.x + a * c * radius - b * s * u.d,
                        z = u.z + a * s * radius + b * c * u.d
                      let vec = cam.position.clone().set(x, y, z).project(cam)
                      xPeak = Math.max(xPeak, Math.abs(vec.x))
                      yPeak = Math.max(yPeak, Math.abs(vec.y))
                      if (Math.abs(vec.x) > 1 || Math.abs(vec.y) > 1) oob = true
                    }
              if (oob) out++
              n++
            }
          }
        for (let car of [0, 1, 2, 3, 4]) {
          let r = new Run({ empty: true, car, survival })
          if (r.s) r.s.next = r.nextTraffic = Infinity
          v.reset(r)
          for (let i = 0; i < 720; i++) {
            r.step({})
            if (i % 2 === 0) v.aim(1 / 60)
          }
          function sight(y) {
            let dir = cam.position.clone().set(0, y, 0.95).unproject(cam).sub(cam.position)
            let far = cam.position.clone().addScaledVector(dir, -cam.position.y / dir.y)
            return r.p.z - far.z
          }
          stats.push({
            car,
            speed: r.speed.toFixed(2),
            ahead: sight(1).toFixed(2),
            seconds: (sight(1) / r.speed).toFixed(2),
            belowHud: (sight(0.76) / r.speed).toFixed(2),
          })
        }
        results.push({ variant, w, h, xPeak, yPeak, out, n, stats })
      }
    return results
  })
  for (let row of results) {
    console.log(
      row.variant,
      row.w + 'x' + row.h,
      row.n,
      'samples, outside',
      row.out,
      'max xy',
      row.xPeak,
      row.yPeak,
      row.stats,
    )
    assert.equal(row.out, 0)
    assert.ok(row.stats.every((car) => Number(car.seconds) > 1.35))
  }
} finally {
  await browser.close()
}
