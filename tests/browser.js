import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const url = process.env.GAME_URL || pathToFileURL(process.cwd() + '/Wrecking Cash.html').href
const browser = await chromium.launch({
  channel: process.env.CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const errors = [],
  network = []
async function setup(width, height, hasTouch = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch,
    isMobile: hasTouch,
    deviceScaleFactor: hasTouch ? 2 : 1,
  })
  p.on('pageerror', (err) => errors.push(String(err)))
  p.on('request', (req) => {
    if (!req.url().startsWith(url) && !req.url().startsWith('data:')) network.push(req.url())
  })
  if (url.startsWith('file:')) await p.context().setOffline(true)
  await p.goto(url + '#test')
  await p.waitForFunction(() => window.game)
  await p.waitForTimeout(400)
  return p
}
async function check(p, selector) {
  const rect = await p.locator(selector).boundingBox()
  const { width, height } = p.viewportSize()
  assert.ok(
    rect &&
      rect.x >= -2 &&
      rect.x + rect.width <= width + 2 &&
      rect.y >= -2 &&
      rect.y + rect.height <= height + 2,
    selector + ' off screen ' + JSON.stringify(rect),
  )
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}
try {
  const p = await setup(1440, 900)
  await check(p, '#classic')
  await p.locator('#classic').click()
  assert.equal(await p.evaluate(() => !!game.r.s), false)
  await p.keyboard.down('ArrowRight')
  await p.keyboard.down('Space')
  await p.waitForFunction(() => game.r.drift > 0.7 && game.r.charge > 0.25)
  const steer = await p.evaluate(() => ({ turn: game.control(), yaw: game.r.p.a, slip: game.r.slide }))
  console.log('Steer and handbrake', steer)
  assert.ok(steer.turn.turn === 1 && steer.turn.hand && steer.yaw > 0.2 && steer.slip < -5)
  await p.keyboard.up('Space')
  await p.keyboard.up('ArrowRight')
  await p.waitForFunction(() => game.r.boost > 0)
  await p.keyboard.press('Escape')
  assert.equal(await p.evaluate(() => game.mode), 'modal')
  const t = await p.evaluate(() => game.r.time)
  await p.waitForTimeout(210)
  assert.equal(await p.evaluate(() => game.r.time), t)
  await p.keyboard.press('KeyM')
  assert.equal(await p.evaluate(() => game.save.mute), true)
  await p.keyboard.press('Escape')
  await p.keyboard.press('KeyR')
  assert.ok(await p.evaluate(() => game.r.time < 0.3 && game.r.hp === 100))
  await p.keyboard.press('KeyM')
  const perf = await p.evaluate(async () => {
    game.start(2)
    const begin = performance.now(),
      intervals = []
    let prev = begin
    function key(code, on) {
      document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }))
    }
    let r = game.r
    while (performance.now() - begin < 5600) {
      await new Promise(requestAnimationFrame)
      let t = performance.now()
      if (t - begin > 600) intervals.push(t - prev)
      prev = t
      key('ArrowRight', Math.sin(r.time * 1.7) > 0)
      key('ArrowLeft', Math.sin(r.time * 1.7) <= 0)
      key('Space', r.time % 2.4 < 0.86)
    }
    intervals.sort((a, b) => a - b)
    const renderer = game.view.renderer,
      ctx = renderer.getContext()
    return {
      gpu: ctx.getParameter(
        ctx.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || ctx.RENDERER,
      ),
      fps: (1000 * intervals.length) / intervals.reduce((a, b) => a + b),
      p95: intervals[Math.floor(intervals.length * 0.95)],
      frames: intervals.length,
      kills: r.kills,
      cash: r.score,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    }
  })
  console.log('Desktop 1440×900 real-time gameplay', perf)
  // Play the opening with real keyboard events. Only the initial seed is
  // selected so the traffic is repeatable. Measure the busiest frames.
  await p.evaluate(() => {
    game.freeze()
    game.start(1)
  })
  await p.keyboard.down('ArrowRight')
  await p.keyboard.down('Space')
  await p.evaluate(() => game.freeze(false))
  await p.waitForFunction(() => game.r.time > 0.78)
  await p.keyboard.up('Space')
  const result = await p.evaluate(async () => {
    const intervals = [],
      busy = []
    let now = performance.now(),
      peak = 0,
      angle = [],
      active = 0,
      labels = [],
      tick = 0
    let r = game.r
    while (r.time < 4.95) {
      await new Promise(requestAnimationFrame)
      const t = performance.now(),
        dt = t - now
      now = t
      if (r.collapses) intervals.push(dt)
      if (r.debris.length >= 100) busy.push(dt)
      peak = Math.max(peak, r.debris.length)
      let h = r.hooks.filter((h) => h.hooked && h.angle > 0.16 && h.force > 0)
      if (h.length > active) {
        active = h.length
        angle = h.map((h) => +h.angle.toFixed(2))
        tick = r.time
      }
      labels.push(document.querySelector('#reaction').textContent)
    }
    function summary(samples) {
      samples.sort((a, b) => a - b)
      return {
        n: samples.length,
        fps: (1000 * samples.length) / samples.reduce((a, b) => a + b, 0),
        p95: samples[Math.floor(0.95 * samples.length)],
      }
    }
    return {
      active,
      angle,
      tick,
      peak,
      collapses: r.collapses,
      depth: r.longest,
      reward: labels.some((t) => t.includes('CHAIN REACTION')),
      collapse: summary(intervals),
      busy: summary(busy),
    }
  })
  console.log('Keyboard chain and destruction', result)
  assert.ok(
    result.active >= 2 && result.peak > 100 && result.depth >= 3 && result.reward && result.busy.n > 0,
  )
  await p.keyboard.up('ArrowRight')
  const upgrade = await p.evaluate(() => {
    game.freeze()
    game.start(1)
    const inputs = (t) => ({ turn: 1, hand: t < 0.958 })
    game.step(278, inputs)
    const r = game.r
    const moment = {
      posts: r.hooks.map((h) => h.pole.type),
      loads: r.hooks.map((h) => Math.round(h.force)),
      live: r.debris.length,
      label: document.querySelector('#notice').textContent,
    }
    game.step(160, inputs)
    const cascades = r.collapses
    game.start(1)
    return {
      ...moment,
      cascades,
      clean: !game.r.snag && !game.r.debris.length && !game.r.hooks.length && !game.r.structures.size,
    }
  })
  console.log('Live corner wrap, chain reaction and restart', upgrade)
  assert.ok(
    upgrade.clean &&
      upgrade.posts.length === 3 &&
      upgrade.loads.every((x) => x > 0) &&
      upgrade.live > 0 &&
      upgrade.label.includes('3×') &&
      upgrade.cascades === 4,
  )
  const progression = await p.evaluate(() => {
    game.freeze()
    game.start(2)
    game.step(12000, (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 }))
    let r = game.r
    game.freeze(false)
    return {
      kills: r.kills,
      multi: r.multihit,
      score: r.score,
      shops: r.demolitions,
      over: r.over,
      heat: r.heat,
      save: game.save,
    }
  })
  console.log('Natural slalom and progression', progression)
  assert.ok(
    progression.over && progression.kills >= 7 && progression.multi >= 3 && progression.shops > 0,
  )
  assert.ok(progression.save.total >= progression.score && progression.save.best === progression.score)
  await p.waitForFunction(() => game.mode === 'modal')
  await check(p, '#resume')
  await p.locator('#again').click()
  assert.equal(await p.evaluate(() => game.mode), 'shop')
  for (let key of ['car', 'vault', 'city'])
    await p.locator('#option-' + key + ' [data-dir="1"]').click()
  await p.locator('#save').click()
  await p.reload()
  await p.waitForFunction(() => window.game)
  const save = await p.evaluate(() => game.save)
  assert.equal(save.best, progression.score)
  assert.equal(save.car + save.vault + save.city, 3)
  await p.keyboard.press('KeyC')
  await p.waitForFunction(() => game.r?.time > 0.5)
  assert.ok(
    await p.evaluate(() => game.r.city === 1 && game.r.load.mass === 2260 && game.r.car.mass === 1600),
  )
  await p.evaluate(() => {
    game.freeze()
    game.step(12000, (t) => ({ turn: Math.sign(Math.cos(t)), hand: t % 2 < 0.72 }))
    game.freeze(false)
  })
  await p.waitForFunction(() => game.mode === 'modal')
  await p.locator('#resume').click()
  assert.ok(await p.evaluate(() => game.mode === 'run' && game.r.hp === 90 && game.r.time < 0.5))
  // Existing v1 browser storage. This fixture only runs inside Playwright's temporary context.
  await p.evaluate(() =>
    localStorage.setItem(
      'wrecking-cash-v1',
      JSON.stringify({
        best: 77700,
        total: 280500,
        plays: 31,
        seen: 200000,
        mute: true,
        car: 2,
        vault: 2,
        city: 2,
      }),
    ),
  )
  await p.reload()
  await p.waitForFunction(() => window.game)
  await p.keyboard.press('KeyC')
  assert.ok(
    await p.evaluate(
      () =>
        game.r.city === 2 &&
        game.r.load.mass === 1320 &&
        game.r.car.mass === 2200 &&
        game.save.mute &&
        game.save.best === 77700 &&
        game.save.total === 280500,
    ),
  )
  await p.goto('about:blank')
  await p.goto(url)
  await p.locator('#classic').click()
  await p.waitForFunction(() => parseInt(document.querySelector('#dial b').textContent) > 20)
  await p.keyboard.press('Escape')
  await p.locator('#resume').waitFor({ state: 'visible' })
  await p.close()
  for (let [w, h] of [
    [390, 844],
    [844, 390],
  ]) {
    const phone = await setup(w, h, true)
    for (let id of ['#classic', '#bay', 'h1', '#mute']) await check(phone, id)
    await phone.locator('#classic').tap()
    let left = await check(phone, '[data-key="ArrowLeft"]'),
      drift = await check(phone, '[data-key="Space"]')
    let dev = await phone.context().newCDPSession(phone)
    let touchPoints = [
      { ...left, id: 1 },
      { ...drift, id: 2 },
    ]
    await dev.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    await phone.waitForFunction(() => game.r.charge > 0.28)
    assert.ok(await phone.evaluate(() => game.control().turn === -1 && game.control().hand))
    await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await phone.waitForFunction(() => game.r.boost > 0)
    const fps = await phone.evaluate(async () => {
      let t = performance.now()
      for (let i = 0; i < 100; i++) await new Promise(requestAnimationFrame)
      return 100000 / (performance.now() - t)
    })
    console.log('Touch ' + w + '×' + h + ' DPR 2, 100 RAFs', fps)
    await phone.evaluate(() => {
      game.freeze()
      game.start(1)
    })
    let right = await check(phone, '[data-key="ArrowRight"]')
    await dev.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { ...right, id: 1 },
        { ...drift, id: 2 },
      ],
    })
    await phone.evaluate(() => game.step(96, game.control()))
    await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await dev.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...right, id: 1 }],
    })
    const touchPlay = await phone.evaluate(() => {
      const held = game.control()
      let peak = 0
      for (let i = 0; i < 160; i++) {
        game.step(2, held)
        peak = Math.max(peak, game.r.hooks.filter((h) => h.hooked && h.force > 0).length)
      }
      return { held, peak, depth: game.r.longest, collapses: game.r.collapses }
    })
    console.log('Two-finger corner entry', touchPlay)
    assert.ok(
      touchPlay.held.turn === 1 && !touchPlay.held.hand && touchPlay.peak >= 2 && touchPlay.depth >= 3,
    )
    await check(phone, '#reaction')
    await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await phone.evaluate(() => game.freeze(false))
    await phone.locator('#pause').tap()
    await check(phone, '#resume')
    await phone.locator('#home').tap()
    await phone.locator('#bay').tap()
    await phone.locator('#option-city [data-dir="-1"]').tap()
    assert.ok(await phone.locator('#save').isDisabled())
    for (let id of ['#save', '#back', '#options']) await check(phone, id)
    await phone.close()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(network, [])
  console.log('PASS', url, 'No runtime errors or external requests')
} finally {
  await browser.close()
}
