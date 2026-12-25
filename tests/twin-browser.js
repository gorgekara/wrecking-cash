// Simulated pursuit time, real keyboard, mouse and touch interactions.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const base = process.env.GAME_URL || pathToFileURL(process.cwd() + '/Wrecking Cash.html').href
const folder = process.env.STILLS
if (folder) fs.mkdirSync(folder, { recursive: true })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [844, 390],
    [568, 320],
    [320, 568],
  ]) {
    const touch = width < 900,
      errors = []
    const p = await b.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: touch ? 2 : 1,
    })
    p.on('pageerror', (e) => errors.push(String(e)))
    if (base.startsWith('file:')) await p.context().setOffline(true)
    await p.goto(base + '#test')
    await p.waitForFunction(() => window.game)
    const shot = async (n) => {
      if (folder) await p.screenshot({ path: folder + '/' + n + '-' + width + '.png' })
    }
    await p.evaluate(() => {
      game.freeze()
      game.survive(1)
      window.ctrl = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
      window.state = () => {
        let r = game.r
        return [
          r.p.x,
          r.p.z,
          r.p.vx,
          r.p.vz,
          r.p.omega,
          r.time,
          r.s.xp,
          r.score,
          r.kills,
          r.v?.x,
          r.v?.z,
        ]
      }
    })
    for (const [i, key] of ['vault', 'reach', 'ballast', 'reach', 'twin'].entries()) {
      const before = await p.evaluate(() => {
        game.step(8200, ctrl)
        return state()
      })
      const card = p.locator('.pick').first()
      assert.equal(await card.getAttribute('data-mod'), key)
      await p.waitForTimeout(420)
      for (const selector of ['.pick:nth-child(1)', '.pick:nth-child(3)', '#draft footer']) {
        const q = await p.locator(selector).boundingBox()
        assert.ok(
          q && q.x >= -1 && q.y >= -1 && q.x + q.width <= width + 1 && q.y + q.height <= height + 1,
          selector + ' outside ' + width + ' ' + JSON.stringify(q),
        )
      }
      assert.deepEqual(await p.evaluate(() => state()), before)
      await shot('pick' + (i + 2))
      if (touch) await card.tap()
      else if (i === 2) await card.click()
      else await p.keyboard.press('Digit1')
      const after = await p.evaluate(() => state())
      assert.deepEqual(after.slice(0, i ? 11 : 9), before.slice(0, i ? 11 : 9))
      assert.ok(
        await p.evaluate(() => game.mode === 'run' && !game.control().turn && !game.control().hand),
      )
    }
    const stats = await p.evaluate(() => {
      game.step(760, ctrl)
      const r = game.r,
        shown = (k) => game.view.models.get(k)?.[0].mesh.count
      return [
        r.s.rank.twin,
        r.tows.length,
        r.load.len,
        r.load.mass,
        shown('link0'),
        shown('link1'),
        shown('vault4'),
        shown('vault7'),
        r.s.secondPicked,
      ]
    })
    assert.deepEqual(stats.slice(0, 4), [1, 2, 11, 2160])
    assert.ok(
      stats[4] >= 20 && stats[5] >= 14 && stats[6] === 1 && stats[7] === 1 && stats[8] > 0,
      JSON.stringify(stats),
    )
    await shot('swing')
    if (touch) await p.locator('#pause').tap()
    else await p.keyboard.press('Escape')
    assert.match(await p.locator('#detail').innerText(), /Double Tow/i)
    await shot('paused')
    if (touch) await p.locator('#again').tap()
    else await p.keyboard.press('KeyR')
    assert.ok(
      await p.evaluate(() => {
        game.advanceFrame(1 / 60, ctrl)
        return (
          game.r.s &&
          game.r.s.level === 1 &&
          !game.r.second &&
          !game.r.tows.length &&
          !game.r.s.rank.twin &&
          !game.view.models.get('link1')?.[0].mesh.count
        )
      }),
    )
    assert.deepEqual(errors, [])
    console.log('PASS', width, height, stats.join('/'), 'no stale tow after retry')
    await p.close()
  }
} finally {
  await b.close()
}
