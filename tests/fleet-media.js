// Record exact frames from ordinary pursuits while rendering the game's own
// Web Audio graph offline on the same clock. ffmpeg is only used for encoding.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const folder = fs.mkdtempSync('vault-run-'),
  fps = 30
let count = 0
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('pageerror', console.error)
  await p.addInitScript(() => {
    window.timeline = 0
    window.AudioContext = class {
      constructor() {
        let c = (window.mix = new OfflineAudioContext(1, 48000 * 40, 48000))
        Object.defineProperty(c, 'currentTime', {
          get() {
            return window.timeline
          },
        })
        Object.defineProperty(c, 'resume', { value() {} })
        return c
      }
    }
    window.inputs = (t) => ({ turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 })
  })
  await p.goto(pathToFileURL(process.cwd() + '/Wrecking Cash.html').href + '#test')
  await p.waitForFunction(() => window.game)
  await p.evaluate(() => game.freeze())
  async function take() {
    await p.screenshot({ path: folder + '/' + String(count).padStart(5, '0') + '.jpg', quality: 95 })
    count++
  }
  const jpg = (i) => folder + '/' + String(i).padStart(5, '0') + '.jpg'
  async function hold(frames) {
    await take()
    for (let n = 1; n < frames; n++) {
      fs.copyFileSync(jpg(count - 1), jpg(count))
      count++
    }
  }
  const still = async (name) => p.screenshot({ path: name + '.png' })
  // Three excerpts from a normal Bandit run followed by purchasing the
  // Slipstream with the actual balance and driving it in Classic.
  const sync = async () =>
    p.evaluate((now) => {
      timeline = now
    }, count / fps)
  await p.evaluate(() => game.survive(1))
  const frame = async () =>
    p.evaluate((now) => {
      timeline = now
      game.advanceFrame(1 / 30, inputs)
      return game.mode
    }, count / fps)
  const skipTo = async (at) =>
    p.evaluate((stop) => {
      game.mix(false)
      let s = game.r.s
      while (s.tick < stop && !game.r.over) {
        if (s.options) game.pick(0)
        game.step(stop - s.tick, inputs)
      }
      game.mix(true)
    }, at * 120)
  for (const [at, until] of [
    [0, 1.98],
    [48, 51],
    [252, 300],
  ]) {
    await skipTo(at)
    let done = false
    while (!done && count < 30 * 23) {
      const mode = await frame()
      if (mode === 'draft') {
        const level = await p.evaluate(() => game.r.s.level)
        if (level !== 6) {
          await p.evaluate(() => game.pick(0))
          continue
        }
        await p.waitForTimeout(464)
        await still('Mod stats')
        await hold(61)
        await sync()
        await p.keyboard.press('Digit1')
        continue
      }
      if (mode === 'modal') {
        await hold(50)
        break
      }
      if (count === 6) await still('First gold')
      await take()
      done = (await p.evaluate(() => game.r.time)) >= until
    }
    console.log('Cut', at, count, await p.evaluate(() => [game.r.time, game.mode, game.r.coins]))
  }
  const coins = await p.evaluate(() => game.save.coins)
  if (coins < 480) throw Error('Not enough coins earned')
  await p.locator('#again').click()
  await p.mouse.move(2, 2)
  for (let i of [0, 1, 2, 4, 3]) {
    await p.locator('[data-car="' + i + '"]').click()
    await p.mouse.move(2, 2)
    await p.waitForTimeout(240)
    await p.evaluate(() => game.view.render(0))
    if (i === 3) await still('Fleet')
    await hold(i === 3 ? 56 : 14)
  }
  await p.locator('#save').click()
  await p.mouse.move(2, 2)
  await p.evaluate(() => game.view.render(0))
  if (!(await p.evaluate((n) => game.save.car === 3 && game.save.coins === n - 480, coins)))
    throw Error('Purchase')
  await hold(39)
  await sync()
  await p.evaluate(() => game.start(2))
  for (let i = 0; i < 132; i++) {
    await frame()
    if (i === 67) await still('Slipstream')
    await take()
  }
  let pcm = await p.evaluate(async (duration) => {
    let buffer = await mix.startRendering()
    const data = buffer.getChannelData(0).slice(0, Math.round(duration * 48000))
    let src = new Uint8Array(data.buffer),
      s = ''
    for (let i = 0; i < src.length; i += 8192) s += String.fromCharCode(...src.subarray(i, i + 8192))
    return btoa(s)
  }, count / fps)
  fs.writeFileSync(folder + '/sound.f32', Buffer.from(pcm, 'base64'))
} finally {
  await b.close()
}
let result = spawnSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    String(fps),
    '-i',
    folder + '/%05d.jpg',
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-i',
    folder + '/sound.f32',
    '-vf',
    'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-c:v',
    'libx264',
    '-crf',
    '22',
    '-maxrate',
    '12M',
    '-bufsize',
    '20M',
    '-preset',
    'medium',
    '-af',
    'afade=t=out:st=' + (count / fps - 0.33) + ':d=0.33',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    'Fleet.mp4',
  ],
  { stdio: 'inherit' },
)
if (result.error) throw result.error
if (result.status !== 0) throw new Error('ffmpeg encoding failed')
console.log('Encoded', count, 'frames from', folder)
