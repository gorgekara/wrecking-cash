// Real inputs at the tangle. Before that, drive a reproducible route using
// the normal fixed-step loop. Check vehicle footprints against the actual
// rendered projection every four ticks, including camera shake.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [844, 390],
  ]) {
    const touch = width < 900,
      errors = []
    const p = await b.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch })
    p.on('pageerror', (e) => errors.push(String(e)))
    const base = process.env.GAME_URL || pathToFileURL(process.cwd() + '/Wrecking Cash.html').href
    if (base.startsWith('file:')) await p.context().setOffline(true)
    await p.goto(base + '#test')
    await p.waitForFunction(() => window.game)
    const results = await p.evaluate(() => {
      game.freeze()
      const route = (t) => ({ turn: Math.sign(Math.sin(1.7 * t)), hand: t % 2.4 < 0.86 })
      const camera = game.view.camera,
        vec = camera.position.clone()
      const stats = { created: 0, visibleOnSpawn: 0, entered: 0 }
      for (let survival of [false, true]) {
        if (survival) game.survive(1)
        else game.start(1)
        game.mix(false)
        const r = game.r,
          history = new Map()
        // Sample camera shake on the same render path, independent of frame rate.
        for (let i = 0; i < 450 && !r.over; i++) {
          game.step(i ? 4 : 0, route)
          for (const b of r.bodies) {
            if (b.type !== 'traffic' && b.type !== 'cop') continue
            let mask = 15
            for (const u of [-1.48, 1.48])
              for (const v of [-3.08, 3.08])
                for (const h of [0, 2.5]) {
                  const k = (b.heavy ? 1.1 : 1) * (b.size || 1),
                    c = Math.cos(b.a),
                    s = Math.sin(b.a)
                  vec.set(b.x + (u * c + v * s) * k, h * k, b.z + (u * s - v * c) * k).project(camera)
                  mask &=
                    (vec.x < -1 ? 1 : 0) |
                    (vec.x > 1 ? 2 : 0) |
                    (vec.y < -1 ? 4 : 0) |
                    (vec.y > 1 ? 8 : 0)
                }
            if (!history.has(b)) {
              stats.created++
              if (!mask) stats.visibleOnSpawn++
            }
            if (history.get(b) === false && !mask) stats.entered++
            history.set(b, history.get(b) || !mask)
          }
          if (r.s?.options) game.pick(0)
        }
      }
      return stats
    })
    console.log('Rendered chase', width, height, results)
    assert.ok(results.created > 12 && results.entered > 6 && !results.visibleOnSpawn)
    const dev = touch ? await p.context().newCDPSession(p) : null
    const point = async (key) => {
      const rect = await p.locator('[data-key=' + key + ']').boundingBox()
      return { x: rect.x + rect.width * 0.5, y: rect.y + rect.height * 0.5 }
    }
    let success = false
    for (let seed = 1; seed <= 5 && !success; seed++) {
      const active = await p.evaluate((seed) => {
        game.survive(seed)
        game.mix(false)
        const r = game.r,
          s = r.s
        const ctrl = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
        while (!r.over && !r.second?.v && r.time < 90) {
          if (s.options) game.pick(0)
          else game.step(3200, ctrl)
        }
        while (!r.over && r.time < 100) {
          if (s.options) game.pick(0)
          game.step(10, ctrl)
          let k = r.tangle
          if (k && k.age > 0.19 && k.wind > 0.58 && !s.options) {
            return {
              side: k.direction,
              wind: k.wind,
              t: r.time,
              prior: r.unwinds,
              visible: !document.getElementById('binding').hidden,
            }
          }
        }
      }, seed)
      if (!active) continue
      assert.ok(active.visible)
      const key = active.side === 1 ? 'ArrowLeft' : 'ArrowRight'
      assert.match(
        await p.locator('#binding').innerText(),
        key === 'ArrowLeft' ? /DRIFT LEFT/ : /DRIFT RIGHT/,
      )
      if (touch) {
        const a = await point(key),
          drift = await point('Space')
        await dev.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [
            { ...a, id: 1 },
            { ...drift, id: 2 },
          ],
        })
      } else {
        await p.keyboard.down(key)
        await p.keyboard.down('Space')
      }
      const end = await p.evaluate(() => {
        let r = game.r,
          control = game.control(),
          start = r.time
        for (let i = 0; i < 60 && r.tangle && !r.s.options; i++) game.step(3, game.control())
        return {
          control,
          elapsed: r.time - start,
          unwinds: r.unwinds,
          why: r.lastRelease,
          tip: document.getElementById('binding').innerText,
        }
      })
      if (touch) await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      else {
        await p.keyboard.up(key)
        await p.keyboard.up('Space')
      }
      assert.ok(end.control.turn === -active.side && end.control.hand)
      success = end.unwinds > active.prior && end.why === 'reverse'
      if (success) {
        assert.match(end.tip, /CHAINS FREE/)
        console.log('Real reverse drift', width, height, seed, active, end)
      }
    }
    assert.ok(success)
    await p.keyboard.press('KeyR')
    assert.ok(
      await p.evaluate(
        () =>
          !game.r.tangle &&
          !game.r.tangles &&
          !game.r.unwinds &&
          !game.r.second &&
          document.getElementById('binding').hidden,
      ),
    )
    assert.deepEqual(errors, [])
    await p.close()
  }
} finally {
  await b.close()
}
