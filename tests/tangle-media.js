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
  // Three actual pursuits. Omit the time between the opening, a loaded
  // left-hand drift and a right-hand drift. All camera motion is in-game.
  const cuts = [
    [1, 0, 3.62, []],
    [
      14,
      70.4,
      76.7,
      [
        [73.24, 'Tangled'],
        [74.89, 'Unwound'],
      ],
    ],
    [
      5,
      107.2,
      113.4,
      [
        [110.14, 'Countersteer'],
        [111.55, 'Released'],
      ],
    ],
  ]
  for (const [seed, from, to, stills] of cuts) {
    await p.evaluate(
      ([seed, target, now]) => {
        timeline = now
        game.survive(seed)
        game.mix(false)
        let s = game.r.s
        while (s.tick < target && !game.r.over) {
          if (s.options) game.pick(0)
          game.step(target - s.tick, inputs)
        }
        game.mix(true)
      },
      [seed, Math.round(from * 120), count / fps],
    )
    let unwound = false
    while (count < 38 * fps) {
      const [t, mode, wind, release] = await p.evaluate((now) => {
        timeline = now
        game.advanceFrame(1 / 30, inputs)
        return [game.r.time, game.mode, game.r.tangle?.wind, game.r.time - game.r.releaseTime]
      }, count / fps)
      if (mode !== 'run' || t >= to) break
      if (release < 0.1) unwound = true
      if (stills.length && t >= stills[0][0]) {
        const [, name] = stills.shift()
        console.log(name, t, count, wind, release)
        await p.screenshot({ path: name + '.png' })
      }
      await take()
    }
    if (stills.length || (seed !== 1 && !unwound)) throw Error('Missing release ' + seed)
    console.log('End cut', seed, count)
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
    'Crossed Chains.mp4',
  ],
  { stdio: 'inherit' },
)
if (result.error) throw result.error
if (result.status !== 0) throw new Error('ffmpeg encoding failed')
console.log('Encoded', count, 'frames from', folder)
