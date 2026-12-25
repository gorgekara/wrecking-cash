import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  mkdirSync('stills', { recursive: true })
  let w = Number(process.env.WIDTH || 1920)
  let page = await browser.newPage({ viewport: { width: w, height: Math.round(w * 0.625) } })
  page.on('pageerror', console.log)
  await page.goto('file://' + process.cwd() + '/Wrecking Cash.html#test')
  await page.waitForFunction(() => window.game)
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'stills/title.png' })
  for (let [seed, frame] of [
    [1, 278],
    [1, 296],
    [1, 1940],
    [1, 3342],
    [11, 279],
    [11, 443],
    [11, 464],
  ]) {
    if (process.env.FRAME && String(frame) !== process.env.FRAME) continue
    let res = await page.evaluate(
      ([seed, frame]) => {
        game.freeze()
        game.start(seed)
        game.step(frame, (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 }))
        let r = game.r
        return {
          kills: r.kills,
          multi: r.multihit,
          score: r.score,
          heat: r.heat,
          steer: r.steer,
          slide: r.slide,
        }
      },
      [seed, frame],
    )
    console.log(seed, frame, res)
    await page.screenshot({ path: 'stills/' + seed + '-' + frame + '.png' })
  }
} finally {
  await browser.close()
}
