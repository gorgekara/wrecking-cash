// Local integration test. Use a fresh Wrangler development instance, never production.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright'
const origin = 'http://127.0.0.1:' + Number(process.env.WEB_PORT || 8789)
const base = origin + '/wrecking-cash/'
const key = fs.readFileSync('.dev.vars', 'utf8').match(/DASHBOARD_KEY=([\w-]{43})/)[1]
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const errors = []
const shots = process.env.STILLS
if (shots) fs.mkdirSync(shots, { recursive: true })
const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: shots + '/' + name + '.jpg', quality: 85, fullPage: true })
}
try {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      console.log(m.text().slice(0, 140))
  })
  const plays = []
  page.on('response', (r) => {
    if (r.url() === base + 'api/plays') {
      const p = JSON.parse(r.request().postData())
      plays.push(p)
      console.log('Run event', p.state, p.rev, p.mode, p.level, p.vaults, r.status())
      if (r.status() !== 204) errors.push('Event rejected')
    }
  })
  const api = async () => {
    const resp = await ctx.request.get(base + 'api/report?days=7')
    assert.equal(resp.status(), 200)
    return resp.json()
  }
  assert.equal((await ctx.request.get(base + 'api/report')).status(), 401)
  assert.equal((await ctx.request.get(base + 'dashboard/app.js')).status(), 401)
  assert.equal(
    (await ctx.request.post(base + 'api/plays', { headers: { Origin: origin }, data: {} })).status(),
    400,
  )
  assert.equal(
    (
      await ctx.request.post(base + 'api/plays', { headers: { Origin: 'https://example.org' }, data: {} })
    ).status(),
    403,
  )
  await page.goto(base + 'dashboard/')
  await shot(page, 'login')
  await page.fill('#key', 'no')
  await page.click('button[type=submit]')
  await page.waitForSelector('[role=alert]')
  await page.fill('#key', key)
  await page.click('button[type=submit]')
  await page.waitForSelector('.metrics', { timeout: 5000 })
  const before = await api()
  await page.goto(base + '?src=x')
  await page.waitForSelector('#start', { timeout: 10000 })
  await shot(page, 'front')
  await page.click('#classic')
  await page.waitForTimeout(300)
  await page.keyboard.press('Escape')
  await page.click('#home')
  await page.waitForTimeout(250)
  assert.equal(plays.length, 0)
  await page.click('#moreStats')
  await shot(page, 'privacy')
  await page.click('#settings [data-choice=yes]')
  await page.click('#start')
  await page.waitForSelector('#draft', { timeout: 30000 })
  await page.waitForTimeout(500)
  await page.keyboard.press('Digit1')
  await page.waitForTimeout(650)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  await page.click('#resume')
  await page.waitForTimeout(200)
  await page.keyboard.press('r')
  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await page.click('#home')
  await page.waitForTimeout(400)
  const after = await api()
  assert.ok(plays.some((p) => p.state === 'paused'))
  assert.ok(plays.some((p) => p.vaults === 1))
  assert.ok(plays.every((p) => p.source === 'x'))
  assert.equal(after.totals.runs - before.totals.runs, 2)
  assert.equal(after.totals.xRuns - before.totals.xRuns, 2)
  assert.equal(after.totals.players - before.totals.players, 1)
  const previous = plays.length
  await page.click('#moreStats')
  await page.click('#settings [data-choice=no]')
  await page.click('#classic')
  await page.waitForTimeout(400)
  assert.equal(plays.length, previous)
  await page.goto(base + 'dashboard/')
  await page.waitForSelector('.metrics')
  await shot(page, 'data')
  await page.click('[data-period="30"]')
  await page.waitForSelector('.metrics')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot(page, 'mobile-data')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  const cookie = await ctx.cookies()
  await page.click('header form button')
  await page.waitForSelector('#key')
  await ctx.addCookies(cookie)
  assert.equal((await ctx.request.get(base + 'api/report')).status(), 401)
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    const m = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true })
    m.on('pageerror', (e) => errors.push(e.message))
    await m.goto(base)
    await m.waitForSelector('#start')
    await shot(m, 'title' + width)
    await m.tap('#privacy [data-choice=no]')
    await m.tap('#start')
    await m.waitForSelector('#hud')
    await m.tap('#pause')
    await m.tap('#home')
    await m.close()
  }
  assert.deepEqual(errors, [])
  console.log('PASS • key login, logout, report, consent, upgrades, retries, game and phone layout')
} finally {
  await browser.close()
}
