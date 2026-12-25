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
  // Highlights of a single stock pursuit. Cut out the gaps between levels.
  // Every frame of action uses ordinary controls, slowdown and simulation.
  await p.evaluate(() => game.survive(1))
  const cuts = [
    [10.8, 13.03, 3, 'Long Chain', 'reach'],
    [25.25, 27.2, 4, 'Ballast', 'ballast'],
    [48, 61.92, 6, 'Double Tow', 'twin'],
  ]
  const captures = [
    [49.28, 'Hitch'],
    [50.0, 'Corner'],
    [51.37, 'Split A'],
    [51.41, 'Double swing'],
    [51.45, 'Split B'],
    [58.73, 'Sweep'],
  ]
  for (const [from, to, level, name, key] of cuts) {
    await p.evaluate(
      ([stop, now]) => {
        timeline = now
        const s = game.r.s
        game.mix(false)
        while (s.tick < stop && !game.r.over) {
          if (s.options) game.pick(0)
          game.step(stop - s.tick, inputs)
        }
        game.mix(true)
      },
      [Math.round(from * 120), count / fps],
    )
    let picked = false
    while (count < 39 * fps) {
      const [t, mode, lv, option] = await p.evaluate((now) => {
        timeline = now
        game.advanceFrame(1 / 30, inputs)
        return [game.r.time, game.mode, game.r.s.level, game.r.s.options?.[0]]
      }, count / fps)
      if (mode === 'draft') {
        if (level !== lv || key !== option || picked) throw Error('wrong draft ' + lv)
        console.log(name, t, count)
        await p.waitForTimeout(420)
        await still(name)
        await hold(level === 6 ? 48 : 33)
        await p.locator('.pick').first().hover()
        await p.waitForTimeout(170)
        await hold(16)
        await p.evaluate((now) => {
          timeline = now
        }, count / fps)
        await p.keyboard.press('Digit1')
        await p.mouse.move(2, 2)
        picked = true
        continue
      }
      if (captures.length && t >= captures[0][0]) {
        const [, shot] = captures.shift()
        await still(shot)
        console.log(shot, t, count)
      }
      await take()
      if (t >= to) break
    }
    if (!picked) throw Error('Missing ' + key)
  }
  if (!(await p.evaluate(() => game.r.tows.length === 2 && game.r.s.secondPicked > 0)))
    throw Error('Missing twin')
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
    'Double Tow.mp4',
  ],
  { stdio: 'inherit' },
)
if (result.error) throw result.error
if (result.status !== 0) throw new Error('ffmpeg encoding failed')
console.log('Encoded', count, 'frames from', folder)
