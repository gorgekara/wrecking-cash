import { chromium } from 'playwright'
let browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  for (let [width, height] of [
    [1440, 900],
    [390, 844],
    [844, 390],
  ]) {
    let p = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900 })
    p.on('console', (msg) => console.log(msg.text().slice(0, 340)))
    p.on('pageerror', (e) => console.log(e))
    await p.goto('file://' + process.cwd() + '/Wrecking Cash.html#test')
    await p.waitForFunction(() => window.game)
    await p.waitForTimeout(480)
    async function shot(name) {
      await p.screenshot({ path: name + width + '.jpg', quality: 92 })
    }
    await shot('title')
    await p.locator('#classic').click()
    await p.waitForTimeout(650)
    await shot('play')
    await p.keyboard.down('ArrowRight')
    await p.keyboard.down('Space')
    await p.waitForTimeout(650)
    await shot('turn')
    await p.keyboard.up('ArrowRight')
    await p.keyboard.up('Space')
    await p.waitForTimeout(1200)
    await shot('swing')
    await p.keyboard.press('Escape')
    await shot('pause')
    await p.locator('#home').click()
    await p.locator('#bay').click()
    await shot('shop')
    await p.close()
  }
} finally {
  await browser.close()
}
