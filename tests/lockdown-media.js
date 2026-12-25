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
  // A single continuous pursuit. Simulate only the displayed frames, including
  // normal slowdowns. Hold the actual selection screen for reading.
  await p.evaluate(() => game.survive(1))
  let picked = false
  const captures = [
    [0.79, 'Solo'],
    [1.46, 'Sideways'],
    [3.67, 'Coupled'],
    [4.1, 'Loaded'],
    [5.55, 'Swing'],
    [7.4, 'Whip'],
  ]
  for (let i = 0; i < fps * 18; i++) {
    const [t, mode, level, mass] = await p.evaluate((now) => {
      timeline = now
      game.advanceFrame(1 / 30, inputs)
      return [game.r.time, game.mode, game.r.s.level, game.r.v?.m]
    }, count / fps)
    if (mode === 'draft') {
      if (picked) break
      if (mass || level !== 2) throw new Error('Expected first offer while solo')
      console.log('First choice at', t)
      await p.waitForTimeout(420)
      await still('Vault offer')
      await hold(46)
      await p.locator('[data-mod="vault"]').hover()
      await p.waitForTimeout(170)
      await hold(27)
      await p.evaluate((now) => {
        timeline = now
      }, count / fps)
      await p.keyboard.press('Digit1')
      await p.mouse.move(2, 2)
      picked = true
      continue
    }
    if (captures.length && t >= captures[0][0]) {
      let [_, name] = captures.shift()
      await still(name)
      console.log(name, t, mass)
    }
    await take()
    if (t >= 8.55) break
  }
  if (!picked || !(await p.evaluate(() => game.r.v && game.r.rope.length === 15)))
    throw new Error('Missing chain')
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
    'Vault upgrade.mp4',
  ],
  { stdio: 'inherit' },
)
if (result.error) throw result.error
if (result.status !== 0) throw new Error('ffmpeg encoding failed')
console.log('Encoded', count, 'frames from', folder)
