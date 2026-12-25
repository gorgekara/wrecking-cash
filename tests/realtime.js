// Unaccelerated browser game with real key presses. No direct game or clock writes.
// The automatic route can win or lose because input timing, traffic and the draft vary.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  let p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  let url = process.env.GAME_URL || pathToFileURL(process.cwd() + '/Wrecking Cash.html').href
  if (url.startsWith('file:')) await p.context().setOffline(true)
  const errors = []
  p.on('pageerror', (err) => errors.push(String(err)))
  await p.goto(url + '#test')
  await p.waitForFunction(() => window.game)
  await p.keyboard.press('Enter')
  let held = new Set(),
    begin = Date.now(),
    watch = 0
  async function key(k, on) {
    if (on === held.has(k)) return
    if (on) {
      await p.keyboard.down(k)
      held.add(k)
    } else {
      await p.keyboard.up(k)
      held.delete(k)
    }
  }
  let info
  while (Date.now() - begin < 590000) {
    info = await p.evaluate(async () => {
      await new Promise(requestAnimationFrame)
      let r = game.r,
        s = r.s
      return {
        mode: game.mode,
        time: +r.time.toFixed(3),
        hp: r.hp,
        level: s.level,
        tow: r.v?.m || 0,
        inner: r.second?.v?.m,
        innerKOs: s.innerKOs,
        outerKOs: s.outerKOs,
        wraps: r.hooks.length,
        picks: s.options,
        elites: s.elites,
        kills: r.kills,
        gear: s.evolutions,
        boss: s.boss?.shell,
        win: s.win,
        cause: r.cause,
        cash: r.score,
        bolts: s.bolts,
      }
    })
    if (info.time >= watch || info.mode !== 'run') {
      console.log(Math.round((Date.now() - begin) / 1000), JSON.stringify(info))
      watch = info.time + 20
    }
    if (info.mode === 'draft') {
      for (let k of held) await key(k, false)
      let pick = 'vault twin reach ballast '
        .concat('saw mag shield quake armor wire repair coil tank fire patch parts stash')
        .split(' ')
        .find((k) => info.picks.includes(k))
      await p.waitForTimeout(425)
      await p.keyboard.press('Digit' + (info.picks.indexOf(pick) + 1))
      continue
    }
    if (info.mode !== 'run') break
    let right = Math.sin(info.time * 1.7) >= 0
    await key('ArrowLeft', !right)
    await key('ArrowRight', right)
    await key('Space', info.time % 2.4 < 0.86)
  }
  assert.deepEqual(errors, [])
  assert.ok(info.mode === 'end' || info.mode === 'modal')
  await p.locator('#resume').waitFor()
  assert.ok(await p.evaluate(() => game.save.runs === 1 && game.save.bolts === game.r.s.bolts))
  console.log('PASS banked unaccelerated pursuit')
} finally {
  await b.close()
}
