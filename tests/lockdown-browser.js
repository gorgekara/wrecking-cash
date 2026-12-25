import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const base = process.env.GAME_URL || pathToFileURL(process.cwd() + '/Wrecking Cash.html').href
const b = await chromium.launch({
  channel: process.env.CHANNEL || 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const errors = [],
  network = []
async function open(width, height, touch = false) {
  const p = await b.newPage({
    viewport: { width, height },
    deviceScaleFactor: touch ? 2 : 1,
    isMobile: touch,
    hasTouch: touch,
  })
  p.on('pageerror', (err) => errors.push(String(err)))
  p.on('request', (q) => {
    if (!q.url().startsWith(base) && !q.url().startsWith('data:')) network.push(q.url())
  })
  if (base.startsWith('file:')) await p.context().setOffline(true)
  await p.goto(base + '#test')
  await p.waitForFunction(() => window.game)
  return p
}
async function point(p, q) {
  let r = await p.locator(q).boundingBox(),
    { width, height } = p.viewportSize()
  assert.ok(
    r && r.x >= -2 && r.x + r.width <= width + 2 && r.y >= -2 && r.y + r.height <= height + 2,
    'bounds ' + q + ' ' + JSON.stringify(r),
  )
  return { x: r.x + r.width * 0.5, y: r.y + r.height * 0.5 }
}
const checkRun = async (p) =>
  p.evaluate(() => [
    game.mode,
    game.r.s?.level,
    game.r.s?.tick,
    game.r.time,
    game.r.hp,
    game.r.score,
    game.r.p.x,
    game.r.v?.z,
    game.r.s?.xp,
  ])
try {
  const p = await open(1440, 900)
  await point(p, '#start')
  await p.locator('#start').click()
  await p.keyboard.down('ArrowRight')
  await p.keyboard.down('Space')
  await p.waitForFunction(() => game.r.charge > 0.32)
  assert.ok(
    await p.evaluate(
      () =>
        game.r.s && !game.r.v && game.r.rope.length === 0 && game.r.drift > 0.72 && game.control().hand,
    ),
  )
  await p.keyboard.up('Space')
  await p.waitForFunction(() => game.r.boost > 0)
  await p.waitForFunction(() => game.mode === 'draft')
  const frozen = await checkRun(p)
  await p.keyboard.press('Digit1')
  assert.deepEqual(await checkRun(p), frozen)
  await p.waitForTimeout(500)
  assert.deepEqual(await checkRun(p), frozen)
  assert.equal(await p.locator('.pick').count(), 3)
  assert.equal(await p.locator('.pick').first().getAttribute('data-mod'), 'vault')
  await p.keyboard.press('Digit2')
  assert.ok(
    await p.evaluate(
      () =>
        game.mode === 'run' &&
        game.control().turn === 0 &&
        !game.r.v &&
        !game.control().hand &&
        Object.values(game.r.s.rank).reduce((x, y) => x + y, 0) === 2,
    ),
  )
  await p.keyboard.up('ArrowRight')
  await p.keyboard.press('KeyM')
  await p.keyboard.press('Escape')
  let stop = await checkRun(p)
  await p.waitForTimeout(240)
  assert.deepEqual(await checkRun(p), stop)
  assert.ok(await p.evaluate(() => game.save.mute && game.mode === 'modal'))
  await p.keyboard.press('KeyP')
  await p.keyboard.press('KeyR')
  assert.ok(
    await p.evaluate(
      () =>
        game.mode === 'run' &&
        !game.r.v &&
        game.r.s.level === 1 &&
        game.r.s.xp === 0 &&
        game.save.runs === 0,
    ),
  )
  await p.keyboard.press('KeyM')
  console.log(
    'Keyboard, boost, held input cleared, guarded pick, pause, mute, retry, first draft at',
    frozen[3],
  )
  // Confirm both zero draw counts and a stationary tow mixer, then attach on a
  // later draft. All XP here comes from driving, attacks and street impacts.
  await p.evaluate(() => {
    game.freeze()
    game.survive(1)
    window.route = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
    window.frameInfo = () => {
      let r = game.r,
        models = game.view.models
      let count = (k) => models.get(k)?.[0].mesh.count || 0
      return {
        bare: !r.v,
        links: count('link0'),
        model: count('vault0'),
        hitch: game.towGain,
        level: r.s.level,
        points: r.s.xp,
        x: r.p.x,
        z: r.p.z,
        tick: r.s.tick,
        speed: r.speed,
        cash: r.score,
      }
    }
    game.step(54, route)
    game.advanceFrame(1 / 60, route)
  })
  await p.waitForTimeout(125)
  let soloView = await p.evaluate(() => frameInfo())
  assert.ok(soloView.bare && soloView.model === 0 && soloView.links === 0 && soloView.hitch === 0)
  for (let level = 2; level <= 4; level++) {
    const draft = await p.evaluate(() => {
      game.step(7200, route)
      return frameInfo()
    })
    assert.ok(draft.level === level && draft.bare && draft.links === 0 && draft.model === 0)
    assert.equal(await p.locator('[data-mod=vault]').count(), level === 3 ? 0 : 1)
    await p.waitForTimeout(370)
    if (level === 4) {
      await p.locator('[data-mod=vault]').click()
      const after = await p.evaluate(() => frameInfo())
      for (let k of ['x', 'z', 'tick', 'speed', 'points', 'cash']) assert.equal(after[k], draft[k])
    } else await p.keyboard.press('Digit2')
  }
  await p.evaluate(() => {
    game.step(8, route)
    game.advanceFrame(1 / 60, route)
  })
  await p.waitForTimeout(110)
  const hooked = await p.evaluate(() => frameInfo())
  assert.ok(!hooked.bare && hooked.links >= 14 && hooked.model === 1 && hooked.hitch > 0)
  await p.keyboard.press('KeyR')
  await p.evaluate(() => game.advanceFrame(0.016, route))
  await p.waitForTimeout(100)
  const again = await p.evaluate(() => frameInfo())
  assert.ok(
    again.level === 1 && again.bare && again.links === 0 && again.model === 0 && again.hitch === 0,
  )
  console.log('First offer skipped, level four attached, retry solo', soloView, hooked, again)
  // Progress only by normal steering, braking and choosing available cards.
  // Accelerate the first four minutes, sample actual wall-clock frames at Iron Crown.
  let pre = await p.evaluate(() => {
    game.freeze()
    game.survive(5)
    window.policy = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
    window.best = () => {
      let choices = game.r.s.options
      const order =
        'vault twin reach ballast saw mag shield quake armor wire repair coil tank fire patch parts stash'.split(
          ' ',
        )
      return choices.indexOf(order.find((k) => choices.includes(k)))
    }
    window.drive = (t) => {
      let r = game.r,
        s = r.s
      while (s.tick < t * 120 && !r.over) {
        if (s.options) game.pick(best())
        game.mix(false)
        game.step(t * 120 - s.tick, policy)
      }
      if (s.options) game.pick(best())
      game.mix(true)
      return {
        time: r.time,
        hp: r.hp,
        level: s.level,
        elites: s.elites,
        boss: s.boss?.shell,
        wave: s.wave,
      }
    }
    return drive(240)
  })
  console.log('Accelerated pursuit', pre)
  assert.ok(pre.boss && pre.level > 15 && pre.wave === 4)
  let results = await p.evaluate(async () => {
    let r = game.r,
      s = r.s,
      dts = [],
      peak = 0,
      rubble = 0,
      zones = 0,
      picks = 0,
      begin = performance.now(),
      prev = begin
    while (performance.now() - begin < 6200 && !r.over) {
      await new Promise(requestAnimationFrame)
      let now = performance.now(),
        delta = now - prev
      prev = now
      if (now - begin > 550) dts.push(delta)
      if (s.options) {
        game.pick(best())
        picks++
      }
      game.advanceFrame(Math.min(0.083, delta / 1000), policy)
      peak = Math.max(peak, r.bodies.length)
      rubble = Math.max(rubble, r.debris.length)
      zones = Math.max(zones, s.zones.length)
    }
    dts.sort((x, y) => x - y)
    let ctx = game.view.renderer.getContext()
    return {
      frames: dts.length,
      fps: (1000 * dts.length) / dts.reduce((x, y) => x + y, 0),
      p95: dts[Math.floor(0.95 * dts.length)],
      hw: ctx.getParameter(
        ctx.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || ctx.RENDERER,
      ),
      peak,
      rubble,
      zones,
      picks,
      boss: s.boss?.shell,
      time: r.time,
      hp: r.hp,
    }
  })
  console.log('Wall-clock boss sequence at 1440×900', results)
  assert.ok(results.zones >= 3 && results.boss < pre.boss && results.peak >= 9)
  let win = await p.evaluate(() => {
    let state = drive(301),
      s = game.r.s
    game.advanceFrame(1.2)
    return {
      ...state,
      win: s.win,
      kills: game.r.kills,
      cash: game.r.score,
      evolutions: s.evolutions,
      bank: game.save.total,
      bolts: game.save.bolts,
      best: game.save.sBest,
      wins: game.save.wins,
      pickups: s.picked,
      vault: s.vaultPicked,
      outerKOs: s.outerKOs,
      innerKOs: s.innerKOs,
      innerXP: s.secondPicked,
    }
  })
  console.log('Result after accelerated finish', win)
  assert.ok(
    win.win &&
      win.innerKOs > 20 &&
      win.outerKOs > 20 &&
      win.innerXP > 20 &&
      win.time < 300 &&
      win.cash === win.bank &&
      win.best === win.cash &&
      win.bolts >= 12 &&
      win.wins === 1,
  )
  assert.equal(await p.locator('#heading').innerText(), 'ESCAPED!')
  for (let [width, height] of [
    [390, 844],
    [844, 390],
    [568, 320],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await point(p, '#home')
    await point(p, '#heading')
    await point(p, '#resume')
  }
  await p.locator('#again').click()
  await p.locator('#workshop').click()
  await p.locator('[data-rig="1"]').click()
  await p.reload()
  await p.waitForFunction(() => window.game)
  await p.keyboard.press('Enter')
  let rig = await p.evaluate(() => [
    game.r.s.rank.fire,
    game.r.s.rank.saw,
    game.save.bolts,
    game.save.rig,
    game.save.wins,
    game.r.s.level,
  ])
  assert.deepEqual(rig, [1, 0, win.bolts - 12, 1, 1, 1])
  let lost = await p.evaluate(() => {
    game.freeze()
    let r = game.r
    while (!r.over) {
      if (r.s.options) game.pick(0)
      game.mix(false)
      game.step(36000, {})
    }
    game.advanceFrame(1.2)
    return [r.s.win, r.time, r.cause, game.save.wins, game.save.runs, game.save.total, game.save.bolts]
  })
  console.log('Equipped rig after reload, idle loss', rig, lost)
  assert.ok(!lost[0] && lost[1] < 120 && lost[3] === 1 && lost[4] === 2 && lost[5] > win.cash)
  await p.locator('#resume').click()
  assert.ok(
    await p.evaluate(
      () =>
        game.r.s.rank.fire === 1 &&
        game.r.s.level === 1 &&
        game.r.s.xp === 0 &&
        game.r.s.bolts === 0 &&
        !game.r.v &&
        !game.r.hooks.length &&
        game.r.rope.length === 0 &&
        !game.r.s.boss &&
        game.r.s.loot.length === 0 &&
        game.r.s.evolutions.length === 0,
    ),
  )
  await p.keyboard.press('Escape')
  await p.locator('#home').click()
  await p.keyboard.press('KeyC')
  assert.ok(await p.evaluate(() => !game.r.s && game.r.hp === 100 && game.save.wins === 1))
  // Verify an actual legacy storage payload in this isolated test profile.
  await p.evaluate(() =>
    localStorage.setItem(
      'wrecking-cash-v1',
      JSON.stringify({
        total: 199000,
        best: 60000,
        car: 2,
        vault: 2,
        city: 2,
        plays: 91,
        seen: 100200,
        job: 10,
        mute: true,
      }),
    ),
  )
  await p.reload()
  await p.waitForFunction(() => window.game)
  await p.keyboard.press('Enter')
  assert.ok(
    await p.evaluate(
      () =>
        game.r.s.level === 1 &&
        game.r.v === null &&
        game.r.city === 2 &&
        game.r.car.mass === 2200 &&
        game.r.load.mass === 1320 &&
        game.save.total === 199000 &&
        game.save.best === 60000 &&
        game.save.plays === 92 &&
        game.save.job === 10 &&
        game.save.owned.join() === '0' &&
        game.save.mute,
    ),
  )
  await p.waitForFunction(() => game.mode === 'draft')
  assert.match(await p.locator('[data-mod=vault]').innerText(), /GOLD RESERVE/)
  await p.waitForTimeout(375)
  await p.keyboard.press('Digit1')
  await p.waitForFunction(() => game.r.v?.m === 1320)
  assert.ok(await p.evaluate(() => game.r.rope.length === 15 && game.r.v.age < 1.5))
  await p.keyboard.press('KeyR')
  assert.ok(await p.evaluate(() => !game.r.v && game.save.vault === 2 && !game.r.rope.length))
  await p.goto('about:blank')
  await p.goto(base)
  await p.locator('#start').click()
  await p.locator('.pick').first().waitFor()
  await p.waitForTimeout(410)
  await p.locator('.pick').first().click()
  await p.locator('#pause').click()
  await p.locator('#resume').waitFor()
  assert.ok(await p.evaluate(() => !window.game))
  await p.close()
  for (let [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    const m = await open(width, height, true)
    for (let q of ['#start', '#classic', '#bay']) await point(m, q)
    await m.locator('#start').tap()
    let dev = await m.context().newCDPSession(m)
    let points = [
      { ...(await point(m, '[data-key=ArrowRight]')), id: 1 },
      { ...(await point(m, '[data-key=Space]')), id: 2 },
    ]
    await dev.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    await m.waitForFunction(() => game.r.charge > 0.23)
    assert.ok(await m.evaluate(() => game.control().turn === 1 && game.control().hand))
    await m.waitForFunction(() => game.mode === 'draft')
    let first = await checkRun(m)
    await m.waitForTimeout(460)
    await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    for (let q of ['.pick:nth-child(1)', '.pick:nth-child(2)', '.pick:nth-child(3)', '#draft footer'])
      await point(m, q)
    assert.deepEqual(await checkRun(m), first)
    assert.ok(await m.evaluate(() => !game.r.v))
    await m.locator('[data-mod=vault]').tap()
    await m.waitForFunction(() => game.r.v?.m === 1760)
    assert.ok(await m.evaluate(() => game.r.rope.length === 15))
    assert.ok(
      await m.evaluate(
        () =>
          game.mode === 'run' &&
          !game.control().hand &&
          game.control().turn === 0 &&
          game.r.s.level === 2,
      ),
    )
    await m.locator('#pause').tap()
    await point(m, '#detail')
    await m.locator('#home').tap()
    await m.locator('#bay').tap()
    await m.locator('#workshop').tap()
    for (let q of ['#rigs', '#back', '[data-rig="4"]']) await point(m, q)
    assert.ok(await m.locator('[data-rig="1"]').isDisabled())
    console.log(
      'DPR 2 touch steering, drift, protected pick, pause and garage',
      width,
      height,
      first[3],
    )
    await m.close()
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(network, [])
  console.log('PASS', base, 'No external loads, no browser errors')
} finally {
  await b.close()
}
