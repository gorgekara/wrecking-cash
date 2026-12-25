// Full Garage flow with ordinary inputs in a disposable browser profile.
// The longer drives use the production fixed steps with accelerated steering.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const url = process.env.GAME_URL || pathToFileURL(process.cwd() + '/Wrecking Cash.html').href
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
const folder = process.env.STILLS
if (folder) fs.mkdirSync(folder, { recursive: true })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [844, 390],
  ]) {
    const touch = width < 900,
      errors = []
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: touch ? 2 : 1,
    })
    p.setDefaultTimeout(9000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('request', (r) => {
      if (!r.url().startsWith(url) && !r.url().startsWith('data:')) errors.push(r.url())
    })
    if (url.startsWith('file:')) await p.context().setOffline(true)
    const input = (q) => (touch ? p.locator(q).tap() : p.locator(q).click())
    const shot = async (name) => {
      if (folder) {
        await p.mouse.move(1, 1)
        await p.waitForTimeout(300)
        await p.screenshot({ path: folder + '/' + name + '-' + width + '.png' })
      }
    }
    const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('wrecking-cash-v1')))
    await p.goto(url)
    await input('#bay')
    assert.deepEqual((await save()).garageCars, [0])
    if (touch) await input('[data-car="1"]')
    else await p.keyboard.press('ArrowRight')
    assert.equal(
      await p
        .locator('#option-car label')
        .innerText()
        .then((t) => t.toLowerCase()),
      'switchback',
    )
    assert.equal(await p.locator('.stats .bar').count(), 6)
    assert.ok(await p.locator('#save').isDisabled())
    assert.match(await p.locator('#deal').innerText(), /60 more coins/)
    await input('#back')
    await input('#start')
    await p.waitForFunction(() => Number(document.querySelector('#purse span').textContent) >= 2)
    await input('#pause')
    const balance = (await save()).coins
    await input('#again')
    assert.ok((await save()).coins >= balance)
    await p.goto(url + '#test')
    await p.reload()
    await p.waitForFunction(() => window.game)
    assert.ok((await save()).coins >= balance)
    const start = (await save()).coins
    const result = await p.evaluate((touch) => {
      game.freeze()
      game.mix(false)
      if (touch) game.start(2)
      else game.survive(1)
      const r = game.r
      const route = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
      while (!r.over) {
        if (r.s?.options) game.pick(0)
        game.step(36000, route)
      }
      game.advanceFrame(1.2)
      game.freeze(false)
      return {
        t: r.time,
        coins: r.coins,
        score: r.score,
        win: r.s?.win,
        level: r.s?.level,
        wallet: game.save.coins,
      }
    }, touch)
    console.log('Run', width, result)
    assert.equal(result.coins + start, result.wallet)
    assert.ok(result.wallet >= 60)
    await p.waitForSelector('.income')
    assert.deepEqual((await save()).garageCars, [0])
    await shot('result')
    await input('#again')
    const buy = touch ? 1 : 3,
      price = touch ? 60 : 480
    await input('[data-car="' + buy + '"]')
    await shot('garage')
    assert.ok(await p.locator('#save').isEnabled())
    const before = await save()
    await input('#save')
    assert.match(await p.locator('#record').innerText(), /UNLOCKED/)
    await p.reload()
    await p.waitForFunction(() => window.game)
    const after = await save()
    assert.equal(after.coins, before.coins - price)
    assert.equal(after.total, before.total)
    assert.equal(after.bolts, before.bolts)
    assert.deepEqual(after.garageCars, [0, buy])
    assert.equal(after.car, buy)
    await input('#bay')
    await input('[data-car="0"]')
    await input('#save')
    await input('#bay')
    await input('[data-car="' + buy + '"]')
    await input('#save')
    assert.equal((await save()).coins, after.coins)
    await input('#classic')
    await p.waitForFunction(() => game.mode === 'run')
    assert.equal(await p.evaluate(() => game.r.car.hull), touch ? 90 : 85)
    await input('#pause')
    await input('#home')
    await input('#start')
    await p.waitForFunction(() => game.mode === 'run')
    assert.equal(await p.evaluate(() => game.r.s.maxHP), touch ? 102 : 97)
    await input('#pause')
    await input('#home')
    await input('#bay')
    await input('[data-car="4"]')
    assert.ok(await p.locator('#save').isDisabled())
    if (!touch) {
      for (let [w, h] of [
        [1440, 900],
        [390, 844],
        [844, 390],
        [320, 568],
        [568, 320],
        [360, 800],
        [768, 1024],
        [1024, 768],
        [970, 1050],
        [1280, 720],
        [2560, 1080],
      ]) {
        await p.setViewportSize({ width: w, height: h })
        const failures = await p.evaluate(() => {
          const failures = []
          for (const item of document.querySelectorAll('[data-car]')) {
            item.click()
            for (const q of document.querySelectorAll(
              '#options,#back,#save,#lineup,#shop>header,.stats',
            )) {
              const rect = q.getBoundingClientRect()
              if (
                rect.x < 0 ||
                rect.y < 0 ||
                rect.bottom > innerHeight ||
                rect.right > innerWidth ||
                q.scrollWidth > q.clientWidth + 2
              )
                failures.push([
                  q.id || q.tagName,
                  Math.floor(rect.top),
                  Math.floor(rect.bottom),
                  q.scrollWidth,
                  q.clientWidth,
                ])
            }
            if (
              innerWidth / innerHeight < 0.92 &&
              document.querySelector('#lineup').getBoundingClientRect().bottom >
                document.querySelector('#options').getBoundingClientRect().top
            )
              failures.push('overlap')
          }
          return failures
        })
        assert.deepEqual(failures, [], w + ' ' + JSON.stringify(failures))
      }
    }
    assert.deepEqual(errors, [])
    console.log('PASS', width, 'purchase, re-equip, reload, both modes, insufficient funds')
    await p.close()
  }
} finally {
  await browser.close()
}
