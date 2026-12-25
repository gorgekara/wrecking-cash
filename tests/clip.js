// Record exact frames from ordinary pursuits while rendering the game's own
// Web Audio graph offline on the same clock. ffmpeg is only used for encoding.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const folder = fs.mkdtempSync('capture-'),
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
  for (let i = 0; i < 26; i++) {
    await p.evaluate(() => game.advanceFrame(1 / 30))
    await take()
  }
  for (let [seed, skip, end] of [
    [11, 0, 6.25],
    [1, 14.08, 17.98],
    [1, 25.25, 29.92],
  ]) {
    await p.evaluate(
      ([seed, skip, t]) => {
        timeline = t
        game.start(seed)
        if (skip) {
          game.mix(false)
          game.step(Math.round(skip * 120), inputs)
          game.mix(true)
        }
      },
      [seed, skip, count / fps],
    )
    let simTime = 0
    while (simTime < end && count < fps * 38) {
      simTime = await p.evaluate((t) => {
        timeline = t
        game.advanceFrame(1 / 30, inputs)
        return game.r.time
      }, count / fps)
      await take()
      if (count % 120 === 0) console.log('Frame', count, 'seed', seed, 'time', simTime.toFixed(2))
    }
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
    'Cascades.mp4',
  ],
  { stdio: 'inherit' },
)
if (result.error) throw result.error
if (result.status !== 0) throw new Error('ffmpeg encoding failed')
console.log('Encoded', count, 'frames from', folder)
