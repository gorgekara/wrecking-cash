import { playStats } from '../online/plays.js'
import { loadFleet, purchase, collect, nextCar } from './fleet.js'
import { token, coinSummary, specSheet, showroomHTML } from './showroom.js'
import { gear, rigs, waves, buyRig, bankRun } from './lockdown.js'
import { clock, choiceHTML, buildHTML, rigHTML, summary } from './gear-ui.js'
import { Run, H, cars, vaults, cities, clamp } from './sim.js'
import { View } from './view.js'
import { Sound } from './audio.js'
import { Vector3 } from 'three'
const $ = (s) => document.querySelector(s),
  ui = (id) => $('#' + id),
  visible = (id, value) => (ui(id).hidden = !value)
const store = 'wrecking-cash-v1',
  cash = (n) => '$' + Math.round(n).toLocaleString('en-US')
const equipment = { vault: vaults, city: cities }
const sets = { car: cars, ...equipment }
const defaults = {
  bolts: 0,
  rig: 0,
  owned: [0],
  wins: 0,
  runs: 0,
  sBest: 0,
  highest: 1,
  best: 0,
  total: 0,
  car: 0,
  vault: 0,
  city: 0,
  mute: false,
  seen: 0,
  plays: 0,
}
let save = { ...defaults }
try {
  Object.assign(save, JSON.parse(localStorage.getItem(store)) || {})
} catch {}
loadFleet(save)
if (!Array.isArray(save.owned) || !save.owned.includes(0)) save.owned = [0]
if (!rigs[save.rig] || !save.owned.includes(save.rig)) save.rig = 0
let survival = true,
  unseal = 0,
  workshop = false
for (let [key, items] of Object.entries(equipment))
  if (!items[save[key]] || items[save[key]].cost > save.total) save[key] = 0
// One rotating, local-calendar challenge, with a single payout per date.
const jobs = [
  ['multihit', 3, 'Take down 3 cops in one second'],
  ['demolitions', 4, 'Flatten 4 buildings with the vault'],
  ['kills', 12, 'Take down 12 cops'],
  ['bestCombo', 7, 'Land a 7× combo'],
  ['time', 40, 'Survive 40 seconds'],
  ['score', 20000, 'Earn $20,000 in one run'],
  ['nearMisses', 3, 'Pull off 3 near misses'],
]
function today() {
  const now = new Date(),
    day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000)
  const [key, goal, label] = jobs[day % jobs.length]
  return { day, key, goal, label }
}
function persist() {
  try {
    localStorage.setItem(store, JSON.stringify(save))
  } catch {}
}
const sound = new Sound(),
  keys = new Set(),
  taps = new Map(),
  v3 = new Vector3()
let manual = false,
  testMuted = false,
  view,
  run,
  selection,
  mode = 'load',
  slow = 0,
  acc = 0,
  last = 0,
  endTime = 0,
  flash = 0,
  notice = 0,
  intermission = '',
  newBest = false,
  pays = [],
  lastScore = 0,
  totalTime = 0,
  frames = 0,
  miss = 0
const touch = matchMedia('(pointer:coarse)').matches
const stats = ONLINE ? playStats() : null
function audio() {
  sound.enable((mode === 'run' || mode === 'end') && !save.mute && !testMuted)
  $('nav use').setAttribute('href', save.mute ? '#quiet' : '#sound')
  ui('mute').setAttribute('aria-label', save.mute ? 'Unmute' : 'Mute')
}
function switchTo(next) {
  stats?.transition(next)
  mode = next
  document.body.dataset.mode = mode
  for (let part of ['shop', 'front', 'modal', 'load', 'draft']) visible(part, part === mode)
  $('nav').hidden = mode === 'load'
  visible('pause', mode === 'run')
  visible('guide', mode === 'front')
  visible('lineup', mode === 'shop' && !workshop)
  visible('hud', mode === 'run' || mode === 'end')
  keys.clear()
  taps.clear()
  document.querySelectorAll('.pressed').forEach((b) => b.classList.remove('pressed'))
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
  audio()
}
function poster(opts) {
  const r = new Run({ ...opts, empty: true })
  view.reset(r, true)
}
function front(unlocked = false) {
  survival = true
  switchTo('front')
  poster(save)
  ui('record').innerHTML =
    '<b>5 MIN</b> &nbsp; Vault optional at Lv 2. Beat Iron Crown.' +
    (save.runs
      ? '<small>Best level ' +
        save.highest +
        ' &nbsp; / &nbsp; ' +
        save.wins +
        (save.wins === 1 ? ' escape' : ' escapes') +
        ' &nbsp; / &nbsp; ' +
        save.bolts +
        ' bolts</small>'
      : save.best
        ? '<small>Classic best ' + cash(save.best) + '</small>'
        : '')
  if (unlocked === true)
    ui('record').innerHTML =
      '<b>' +
      cars[save.car].name.toUpperCase() +
      ' UNLOCKED</b> &nbsp; Equipped · ' +
      save.coins.toLocaleString('en-US') +
      ' coins left'
  $('#bay i').hidden =
    !(save.coins >= nextCar(save)?.price) &&
    (save.seen >= save.total ||
      !Object.values(equipment)
        .flat()
        .some((x) => x.cost > save.seen && x.cost <= save.total))
}
function garageTab(flag) {
  workshop = flag
  visible('lineup', !flag)
  visible('deal', !flag)
  ui('shop').classList.toggle('rigTab', flag)
  visible('options', !flag)
  visible('rigs', flag)
  visible('save', !flag)
  ui('fleet').classList.toggle('selected', !flag)
  ui('workshop').classList.toggle('selected', flag)
  ui('bank').innerHTML = flag
    ? save.bolts + ' bolts'
    : token + save.coins.toLocaleString('en-US') + ' coins'
  ui('career').textContent = 'Career ' + cash(save.total)
  ui('back').textContent = flag ? 'Done' : 'Cancel'
  if (!flag) {
    preview()
    return
  }
  ui('rigs').innerHTML = '<div>Permanent · Lockdown only. Buy to equip.</div>' + rigHTML(save)
  for (let btn of document.querySelectorAll('[data-rig]'))
    btn.onclick = () => {
      if (buyRig(save, +btn.dataset.rig)) {
        persist()
        garageTab(true)
      }
    }
}
ui('fleet').onclick = () => garageTab(false)
ui('workshop').onclick = () => garageTab(true)
function garage() {
  selection = { ...save }
  save.seen = save.total
  persist()
  switchTo('shop')
  const thumbnails = view.fleetImages(cars)
  ui('lineup').innerHTML = showroomHTML(save, selection.car, thumbnails)
  for (const b of ui('lineup').querySelectorAll('button'))
    b.onclick = () => {
      selection.car = Number(b.dataset.car)
      preview()
    }
  let html = ''
  for (const key of Object.keys(sets))
    html +=
      '<article id="option-' +
      key +
      '"><header>' +
      { car: 'Getaway car', vault: 'Vault upgrade', city: 'District' }[key] +
      '<span></span></header><div><button aria-label="Previous ' +
      key +
      '" data-dir="-1"><svg><use href="#left"/></svg></button><label></label><button aria-label="Next ' +
      key +
      '" data-dir="1"><svg><use href="#right"/></svg></button></div><small></small></article>'
  ui('options').innerHTML = html
  for (let key of Object.keys(sets))
    ui('option-' + key)
      .querySelectorAll('button')
      .forEach(
        (btn) =>
          (btn.onclick = () => {
            selection[key] =
              (selection[key] + Number(btn.dataset.dir) + sets[key].length) % sets[key].length
            preview()
          }),
      )
  garageTab(false)
}
function available() {
  return Object.entries(equipment).every(([key, items]) => items[selection[key]]?.cost <= save.total)
}
function preview() {
  const index = selection.car,
    c = cars[index],
    own = save.garageCars.includes(index)
  const car = ui('option-car')
  car.style.setProperty('--accent', c.accent)
  car.querySelector('header').innerHTML =
    '<b>0' +
    (index + 1) +
    ' / 0' +
    cars.length +
    ' &nbsp; ' +
    c.role +
    '</b><span>' +
    c.mass.toLocaleString('en-US') +
    ' kg</span>'
  car.querySelector('label').textContent = c.name
  car.querySelector('small').textContent = c.desc
  car.querySelector('section')?.remove()
  car.insertAdjacentHTML('beforeend', specSheet(index, save.car))
  for (const b of ui('lineup').children) b.setAttribute('aria-pressed', Number(b.dataset.car) === index)
  for (let [key, items] of Object.entries(equipment)) {
    let pick = items[selection[key]],
      a = ui('option-' + key)
    a.querySelector('label').textContent = pick.name
    a.querySelector('span').textContent =
      pick.cost > save.total
        ? 'Unlock at ' + cash(pick.cost)
        : save[key] === selection[key]
          ? 'Equipped'
          : 'Owned'
    a.querySelector('small').textContent =
      key === 'vault'
        ? 'Lv 2 pick · ' + pick.len + ' m · ' + pick.mass.toLocaleString('en-US') + ' kg · Classic tows'
        : pick.desc
  }
  const gap = c.price - save.coins
  ui('save').disabled = !available() || (!own && gap > 0)
  ui('save').textContent = !available() ? 'Gear locked' : own ? 'Equip' : 'Unlock & equip · ' + c.price
  ui('deal').innerHTML = !available()
    ? 'Select an unlocked vault and district.'
    : own
      ? (index === save.car ? 'Equipped' : 'Owned') +
        ' &nbsp; / &nbsp; Pick up gold coins to unlock cars.'
      : token +
        (gap > 0 ? gap + ' more coins to unlock' : 'Ready to unlock permanently') +
        ' &nbsp; · &nbsp; ' +
        Math.min(save.coins, c.price) +
        ' / ' +
        c.price
  poster({ ...selection, showroom: true })
}
function start(seed, choice = survival) {
  stats?.leave(true)
  survival = choice
  sound.init()
  sound.resetTow()
  switchTo('run')
  run = new Run({
    ...save,
    survival,
    aspect: view.camera.aspect,
    seed: seed ?? Math.floor(Math.random() * 1e7),
  })
  run.job = today()
  stats?.start(run)
  document.body.classList.toggle('survival', survival)
  visible('survivalHUD', survival)
  $('#combo span').textContent = survival ? 'STREAK' : 'COMBO'
  if (run.s) ui('rack').innerHTML = buildHTML(run.s)
  ui('mission').dataset.id = ''
  ui('purse').classList.remove('ping')
  $('#purse span').textContent = '0'
  view.reset(run)
  acc = slow = notice = flash = lastScore = 0
  ui('notice').textContent = ''
  ui('reaction').textContent = ''
  ui('payouts').replaceChildren()
  pays = []
  ui('flash').style.opacity = 0
  save.plays++
  persist()
  refresh(0)
  last = performance.now()
}
function notify(text, duration = 1.38) {
  ui('notice').textContent = text
  notice = duration
}
function pause() {
  if (mode === 'run') {
    intermission = 'pause'
    switchTo('modal')
    ui('heading').textContent = 'PAUSED'
    ui('detail').innerHTML =
      '<b>' +
      cash(run.score) +
      '</b>Slide around striped posts to hook the chain.<br>Knock out storefronts to start a collapse.<em>Daily job • ' +
      (save.job === run.job.day || run.jobDone ? 'Complete' : run.job.label) +
      '</em>'
    if (run.s) ui('detail').innerHTML = summary(run, true)
    ui('detail').insertAdjacentHTML('beforeend', coinSummary(save, run))
    ui('resume').textContent = 'Resume'
    ui('again').textContent = 'Restart'
  } else if (mode === 'modal' && intermission === 'pause') {
    switchTo('run')
    last = performance.now()
  }
}
function jobCheck() {
  const j = run.job
  if (!run.jobDone && save.job !== j.day && run[j.key] >= j.goal) {
    run.score += 5000
    run.jobDone = true
    sound.money(5)
    notify('DAILY JOB  +$5,000', 1.85)
  }
}
function bank() {
  if (run.jobDone) save.job = run.job.day
  newBest = run.score > (run.s ? save.sBest : save.best)
  let old = save.total
  if (!bankRun(save, run)) return
  let unlocked = Object.values(equipment)
    .flat()
    .filter((p) => p.cost > old && p.cost <= save.total)
  run.unlocks = unlocked.map((u) => u.name).join(' • ')
  persist()
}
function finish() {
  intermission = 'over'
  switchTo('modal')
  ui('heading').textContent = 'WRECKED'
  ui('detail').innerHTML =
    '<b>' +
    cash(run.score) +
    (newBest ? '  &nbsp; NEW BEST' : '') +
    '</b>' +
    run.kills +
    ' takedowns &nbsp; · &nbsp; ' +
    run.bestCombo +
    '× combo &nbsp; · &nbsp; ' +
    Math.floor(run.time) +
    ' s<br>' +
    run.cause +
    ' &nbsp; · &nbsp; Best ' +
    cash(save.best) +
    (run.jobDone ? '<em>Daily job paid $5,000</em>' : '') +
    (run.unlocks ? '<em>Unlocked ' + run.unlocks + '</em>' : '')
  if (run.s) {
    ui('heading').textContent = run.s.win ? 'ESCAPED!' : 'BUSTED'
    ui('detail').innerHTML =
      summary(run, false) +
      '<small>' +
      (newBest ? 'NEW BEST' : 'Best') +
      ' ' +
      cash(save.sBest) +
      ' &nbsp; / &nbsp; ' +
      save.wins +
      (save.wins === 1 ? ' escape' : ' escapes') +
      '</small>'
  }
  ui('detail').insertAdjacentHTML('beforeend', coinSummary(save, run))
  ui('resume').textContent = 'Retry'
  ui('again').textContent = 'Garage'
}
function pay(e) {
  if (e.label === 'BOUNTY') return
  if (e.label === 'SMASH' && run.tows.some((t) => t.hooks.length)) return
  if (e.label.startsWith('CHAIN REACTION')) e = { ...e, label: 'COLLAPSE' }
  const small = e.value <= 100
  if (small && pays.some((f) => f.label === e.label && f.life < 0.3)) return
  let div = document.createElement('div')
  div.innerHTML = '+' + cash(e.value) + '<small>' + e.label + '</small>'
  ui('payouts').append(div)
  pays.push({ ...e, div, life: 0, duration: small ? 0.61 : 1.14 })
  if (pays.length > 6) pays.shift().div.remove()
  if (!small) sound.money(e.combo)
}
function draft() {
  switchTo('draft')
  ui('level').textContent = 'LEVEL ' + run.s.level + '  /  LOCKDOWN'
  ui('installed').innerHTML =
    '<b style="color:' +
    (run.hp < 33 ? '#ff9165' : '#90ffdb') +
    '">HULL ' +
    run.hp +
    ' / ' +
    run.s.maxHP +
    '</b>' +
    buildHTML(run.s)
  ui('cards').innerHTML = choiceHTML(run.s)
  ui('pickhow').textContent = touch ? 'Tap to fit' : 'Press 1, 2 or 3'
  unseal = performance.now() + 310
  for (let b of document.querySelectorAll('.pick')) {
    let ready = false
    b.onpointerdown = () => {
      ready = performance.now() >= unseal
    }
    b.onclick = (e) => {
      if (!e.detail || ready) choose(+b.dataset.choice)
    }
  }
}
function choose(index) {
  if (mode !== 'draft' || performance.now() < unseal || !run.s.choose(index)) return
  switchTo('run')
  ui('rack').innerHTML = buildHTML(run.s)
  sound.money(4)
  acc = slow = 0
  last = performance.now()
  refresh(0)
}
function handleEvents() {
  for (let e of run.events) {
    switch (e.type) {
      case 'level':
        sound.money(6)
        draft()
        break
      case 'coin': {
        const gain = collect(save, run)
        if (!gain) break
        persist()
        const next = nextCar(save)
        if (next && save.coins >= next.price && save.coins - gain < next.price)
          notify(next.name.toUpperCase() + '  •  AVAILABLE IN GARAGE', 1.8)
        $('#purse span').textContent = run.coins.toLocaleString('en-US')
        ui('purse').classList.add('ping')
        run.goldUntil = run.time + 0.24
        if (!(run.chimeAt > run.time)) {
          sound.note(1250, 1430, 0.098, 0.097, 'sine')
          sound.note(1860, 1930, 0.13, 0.062, 'sine', 0.06)
          run.chimeAt = run.time + 0.1
        }
        break
      }
      case 'xp':
        if (!(run.ping > run.time)) {
          sound.note(e.gold ? 1500 : 830, 1430, 0.112, 0.082, 'triangle')
          run.ping = run.time + 0.103
        }
        break
      case 'zap':
        sound.note(2300, 370, 0.136, 0.152, 'noise')
        sound.note(435, 61, 0.124, 0.099, 'triangle')
        break
      case 'pulse':
        sound.note(149, 31, 0.42, 0.26)
        break
      case 'guard':
        sound.note(820, 180, 0.32, 0.17, 'triangle')
        break
      case 'straight':
        notify('TURN!  •  INCOMING', 0.96)
        sound.note(220, 780, 0.32, 0.2, 'triangle')
        break
      case 'warning':
        sound.note(255, 525, 0.48, 0.09, 'triangle')
        break
      case 'grenade':
        sound.hit(0.32)
        view.burst(e.x, 0.36, e.z, 14, 0.69)
        break
      case 'cache':
        sound.money(6)
        notify('SUPPLY CACHE  +26 HP')
        break
      case 'wave':
        notify(
          e.wave === 4
            ? 'FINAL  •  IRON CROWN'
            : 'WAVE ' + (e.wave + 1) + '  /  ' + waves[e.wave].toUpperCase(),
          1.7,
        )
        sound.boost()
        break
      case 'captain':
        notify('CAPTAIN INBOUND', 1.1)
        sound.note(280, 590, 0.44, 0.19, 'triangle')
        break
      case 'refit':
        sound.chain(true)
        if (e.key === 'ballast') sound.note(132, 33, 0.43, 0.23)
        notify(
          e.key === 'ballast'
            ? 'BALLAST  /  ' + run.load.mass.toLocaleString('en-US') + ' KG'
            : 'LONG CHAIN  /  ' + run.load.len + ' M',
          1.15,
        )
        for (const tow of run.tows) view.burst(tow.v.x, 1.5, tow.v.z, 14, 0.48)
        break
      case 'attached':
        ui('rack').innerHTML = buildHTML(run.s)
        notify(
          e.secondary ? 'DOUBLE TOW  /  ONLINE' : run.load.name.toUpperCase() + '  /  HITCHED',
          1.24,
        )
        view.burst(e.b.x, 0.58, e.b.z, 22, 0.62)
        if (e.secondary) {
          sound.note(330, 494, 0.19, 0.13, 'triangle', 0.08)
          sound.note(494, 660, 0.27, 0.16, 'triangle', 0.23)
        }
        sound.chain(true)
        sound.note(99, 41, 0.32, 0.26)
        break
      case 'evolution':
        notify(gear[e.key].evo.toUpperCase() + ' ONLINE', 1.8)
        sound.boost()
        break
      case 'escaped': {
        notify('BLOCKADE BROKEN', 2)
        let p = run.p
        for (let i = 0; i < 68; i++) {
          let a = i * 2.41
          view.spawn(
            'bill',
            p.x,
            1.1,
            p.z,
            Math.sin(a) * 15,
            7 + Math.random() * 18,
            Math.cos(a) * 15,
            1.9,
            i % 2 ? 0xffca26 : 0x6effca,
            0.74,
            0.03,
            0.37,
          )
        }
        for (let [i, hz] of [330, 415, 494, 660, 830, 988, 1320].entries())
          sound.note(hz, hz, 0.44, 0.23, 'triangle', i * 0.101)
        endTime = 0
        slow = 0.8
        bank()
        switchTo('end')
        break
      }
      case 'fracture':
        view.crumble(e)
        if (!(run.crackAt > run.time)) {
          sound.note(3200, 202, 0.26, e.breached ? 0.32 : 0.16, 'noise')
          sound.note(198, 58, 0.22, 0.24)
          run.crackAt = run.time + 0.083
        }
        break
      case 'drop':
        view.crumble(e)
        break
      case 'collapse':
        sound.collapse(e.depth)
        view.shake = Math.max(view.shake, 0.19)
        slow = Math.max(slow, run.s ? 0.06 : e.depth > 1 ? 0.22 : 0.127)
        if (e.depth > 1) {
          if (!(run.reactionUntil > run.time) || e.depth >= run.lastDepth) {
            ui('reaction').textContent = 'CHAIN REACTION ×' + e.depth
            run.lastDepth = e.depth
          }
          run.reactionUntil = run.time + 1.32
        }
        break
      case 'tangle':
        sound.chain(true)
        sound.note(928, 342, 0.29, 0.13, 'triangle', 0.07)
        view.burst(e.x, 0.58, e.z, 15, 0.49)
        view.shake = Math.max(view.shake, 0.083)
        break
      case 'untangle':
        if (e.why === 'reverse') {
          sound.note(290, 728, 0.19, 0.15, 'triangle')
          sound.note(728, 1100, 0.22, 0.11, 'triangle', 0.07)
          view.burst(e.x, 0.58, e.z, 18, 0.48)
        }
        break
      case 'wrap':
        notify(e.count > 1 ? e.count + '× CHAIN WRAP' : 'CHAIN WRAP', e.count > 1 ? 1.05 : 0.71)
        view.burst(e.pole.x, 0.65, e.pole.z, 14, 0.53)
        slow = Math.max(slow, e.count > 1 ? 0.53 : 0.29)
        sound.chain(true)
        break
      case 'shear':
        sound.hit(0.68)
        view.shake = Math.max(view.shake, 0.16)
        view.burst(e.pole.x, 0.42, e.pole.z, 27, 0.72)
        break
      case 'taut':
        sound.chain(false)
        view.shake = Math.max(view.shake, 0.069)
        break
      case 'surge':
        sound.note(61, 113, 0.37, 0.153, 'triangle')
        break
      case 'stone':
        if (!(run.stoneAt > run.time)) {
          sound.note(124, 32, 0.21, 0.149)
          sound.note(1140, 110, 0.18, 0.117, 'noise')
          run.stoneAt = run.time + 0.14
        }
        view.burst(e.x, 0.26, e.z, 3, 0.38)
        view.spawn('dust', e.x, 0.31, e.z, 0, 1.87, 0, 0.55, 0xd4bc9c, 1.96)
        break
      case 'debrisHit':
        view.burst(e.x, e.y, e.z, e.wreck ? 27 : 10, 0.62)
        if (!e.wreck && e.dv > 1.2) {
          sound.note(125, 41, 0.25, 0.21)
          sound.note(3400, 265, 0.18, 0.15, 'noise')
        }
        break
      case 'bounce':
        view.burst(e.x, 0.3, e.z, 9)
        break
      case 'multi':
        if (run.s && (e.count < 5 || notice > 0.25)) break
        notify(
          e.count === 2
            ? 'DOUBLE TAKEDOWN'
            : e.count === 3
              ? 'TRIPLE TAKEDOWN'
              : e.count + ' IN ONE SECOND!',
        )
        break
      case 'wreck':
        view.explode(e)
        if (!run.s || !(run.hitSound > run.time)) {
          sound.hit(run.s ? 0.43 : 1)
          run.hitSound = run.time + 0.113
        }
        slow = Math.max(slow, run.s ? 0.034 : 0.145)
        break
      case 'hit':
        view.burst(e.x, 0.46, e.z, 14)
        view.shake = Math.max(view.shake, 0.112)
        sound.hit(0.34)
        break
      case 'break':
        view.smash(e)
        if (e.o.type === 'shop') {
          sound.note(93, 40, 0.51, 0.19)
        } else sound.hit(0.24)
        break
      case 'boost':
        sound.boost()
        break
      case 'pay':
        if (
          !run.s ||
          e.value >= 1000 ||
          (e.value >= 155 && pays.length < 2) ||
          (e.value >= 80 && !pays.length)
        )
          pay(e)
        break
      case 'repair':
        if (notice < 0.9)
          notify('BOUNTY  +' + cash(run.bonus * 1000) + (e.hp ? '   •   +' + e.hp + ' HP' : ''), 1.79)
        break
      case 'damage':
        flash = 0.82
        sound.hit(0.7)
        break
      case 'end':
        view.explode({ b: run.p, power: 31, nx: Math.sin(run.p.a), nz: -Math.cos(run.p.a) }, true)
        sound.hit(1.4)
        endTime = 0
        slow = 0.48
        bank()
        switchTo('end')
        break
    }
  }
  run.events.length = 0
}
function refresh(dt) {
  let r = run
  if (lastScore !== r.score || !dt) {
    ui('cash').textContent = cash(r.score)
    lastScore = r.score
  }
  if (r.goldUntil < r.time) {
    ui('purse').classList.remove('ping')
    r.goldUntil = undefined
  }
  let health = $('#health b')
  health.style.transform = 'scaleX(' + r.hp / (r.s?.maxHP || r.car.hull) + ')'
  if (r.s) {
    let s = r.s,
      enemy = s.leader
    ui('wave').textContent = s.win
      ? 'EXTRACTED'
      : s.wave === 4
        ? 'FINAL  /  DEFEAT IRON CROWN'
        : 'WAVE ' + (s.wave + 1) + '  /  ' + waves[s.wave].toUpperCase()
    ui('timer').textContent = clock(s.remaining)
    $('#experience i').style.transform = 'scaleX(' + Math.min(1, s.xp / s.need) + ')'
    $('#experience strong').textContent = 'LV ' + s.level + '    •    ' + s.xp + ' / ' + s.need + ' XP'
    visible('hunt', enemy && !enemy.dead)
    if (enemy && !enemy.dead) {
      $('#hunt span').textContent =
        (enemy.role === 'boss' ? 'IRON CROWN' : 'CAPTAIN') +
        '  ' +
        Math.ceil((100 * enemy.shell) / enemy.maxShell) +
        '%'
      $('#hunt i').style.transform = 'scaleX(' + enemy.shell / enemy.maxShell + ')'
    }
  }
  health.style.background = r.hp < 32 ? '#ff5336' : r.hp < 60 ? '#ffca25' : '#79ffbb'
  for (let i = 0; i < 5; i++) ui('heat').children[i].classList.toggle('hot', i < r.heat)
  let goal = ui('mission')
  if (goal.dataset.id !== r.kills + '/' + r.goal) {
    goal.dataset.id = r.kills + '/' + r.goal
    goal.innerHTML = 'Bounty &nbsp;<b>' + goal.dataset.id + '</b> cops'
  }
  visible('combo', r.combo > 1)
  if (r.combo > 1) {
    $('#combo strong').textContent = '×' + r.combo
    $('#combo div').style.transform = 'scaleX(' + r.chainTime / 2.25 + ')'
  }
  $('#dial b').textContent = Math.round(r.speed * 3.6)
  $('#charge i').style.transform =
    'scaleX(' +
    (r.boost > 0
      ? Math.min(1, r.boost / (0.91 * r.car.boost * (1 + (r.s?.rank.tank || 0) * 0.25)))
      : r.charge / 1.25) +
    ')'
  ui('drive').textContent =
    r.boost > 0 ? 'BOOST' : r.charge > 0.23 ? 'RELEASE' : r.surge > 0.07 ? 'SURGE' : ''
  ui('tip').textContent =
    save.plays < 4 && r.time < 4
      ? r.time < 2
        ? 'Swing the vault into police'
        : touch
          ? 'Hold Drift in a turn. Release to boost.'
          : 'Hold Space in a turn. Release to boost.'
      : ''
  if (r.s)
    ui('tip').textContent =
      r.time < 5
        ? r.v
          ? 'Swing the vault to collect XP and wreck police'
          : r.s.level === 1
            ? 'Green XP levels up · Gold coins unlock cars'
            : 'Gold coins unlock cars in the garage'
        : r.time < 10
          ? 'Drift around police. Release to boost.'
          : r.time < 14
            ? 'Beat Iron Crown before the clock expires.'
            : ''
  if (r.docking || r.second?.docking)
    ui('tip').textContent = 'Keep moving · Waiting for hitch clearance'
  const tie = r.tangle,
    tip = ui('binding')
  const cleared = r.lastRelease === 'reverse' && r.time - r.releaseTime < 0.68
  tip.hidden = !(tie || cleared) || r.over
  if (!tip.hidden) {
    const left = tie?.direction > 0
    tip.className = cleared ? 'free' : left ? 'left' : 'right'
    tip.querySelector('b').textContent = cleared ? 'CHAINS FREE' : 'TANGLED'
    tip.querySelector('span').textContent = cleared ? '' : left ? 'DRIFT LEFT' : 'DRIFT RIGHT'
    tip.querySelector('i').style.transform =
      'scaleX(' + (cleared ? 1 : Math.min(1, tie.wind / 1.52)) + ')'
  }
  if (r.reactionUntil && r.time > r.reactionUntil) {
    ui('reaction').textContent = ''
    r.reactionUntil = 0
  }
  if (notice > 0) {
    notice -= dt
    if (notice <= 0) ui('notice').textContent = ''
  }
  if (flash > 0) {
    flash = Math.max(0, flash - 2.61 * dt)
    ui('flash').style.opacity = flash
  }
  let occupied = []
  for (let f of pays) {
    f.life += dt
    if (f.life >= f.duration) {
      f.div.remove()
      continue
    }
    v3.set(f.x, 2.8, f.z).project(view.camera)
    // Keep payout labels out of the driver's sight line and off the vault.
    const sep = Math.min(0.36, Math.max(0.171, 132 / innerWidth))
    if (Math.abs(v3.x) < sep && Math.abs(v3.y) < 0.32) v3.x = (v3.x < 0 ? -1 : 1) * sep
    for (const { v } of r.tows) {
      const projected = v3.clone().set(v.x, 1.7, v.z).project(view.camera)
      if (projected && Math.abs(projected.x - v3.x) < sep && Math.abs(projected.y - v3.y) < 0.29) {
        v3.x = projected.x + (projected.x < 0 ? -1 : 1) * sep
      }
    }
    const left = clamp(50 + v3.x * 50, 11, 89)
    let top = clamp(50 - v3.y * 50, 21, 90)
    if (left < 22)
      top = Math.max(
        top,
        (100 * (Math.min(242, Math.max(157, innerHeight * 0.214)) + 52 + f.life * 70)) / innerHeight,
      )
    if (notice > 0 && Math.abs(left - 50) < Math.max(18, 14900 / innerWidth) && top < 36)
      top = Math.max(top, 28 + (f.life * 10000) / innerHeight)
    let gap = Math.min(11, Math.max(5, 3800 / innerHeight))
    for (
      let j = 0;
      j < 4 &&
      occupied.some(
        ([x, y]) => Math.abs(x - left) < Math.max(9, 7900 / innerWidth) && Math.abs(y - top) < gap,
      );
      j++
    )
      top += gap
    if (Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.16) occupied.push([left, top])
    f.div.style.left = left + '%'
    f.div.style.top = Math.min(94, top) + '%'
    f.div.style.opacity =
      Math.abs(v3.x) > 1.15 || Math.abs(v3.y) > 1.16 ? 0 : clamp((f.duration - f.life) * 4, 0, 1)
    f.div.style.transform =
      'translate(-50%,' +
      (-70 - f.life * 119) +
      '%) skew(-7deg) scale(' +
      (1 + 0.33 * Math.exp(-11 * f.life)) +
      ')'
  }
  pays = pays.filter((f) => f.life < f.duration)
}
function down(k) {
  return keys.has(k) || Array.from(taps.values()).includes(k)
}
function control() {
  return {
    turn: Number(down('ArrowRight') || down('KeyD')) - Number(down('ArrowLeft') || down('KeyA')),
    hand: down('Space') || down('ShiftLeft') || down('ShiftRight'),
  }
}
function frame(t) {
  let dt = clamp((t - last) / 1000, 0, 0.083)
  last = t
  requestAnimationFrame(frame)
  if (mode === 'load' || mode === 'modal' || mode === 'draft' || document.hidden || manual) return
  advanceFrame(dt)
  if (dt > 0.03) miss++
  totalTime += dt
  frames++
  if (totalTime > 3) {
    if (miss > frames * 0.45 && view.dpr > 0.8) {
      view.dpr = Math.max(0.8, view.renderer.getPixelRatio() * 0.8)
      view.resize()
    }
    miss = frames = totalTime = 0
  }
}
function advanceFrame(dt, policy) {
  if (mode === 'run' || mode === 'end') {
    let delta =
      dt *
      (slow > 0
        ? mode === 'end'
          ? 0.39
          : run.snag?.hooked || run.second?.snag?.hooked
            ? 0.33
            : 0.45
        : 1)
    slow = Math.max(0, slow - dt)
    if (mode === 'run') {
      let ctrl = control()
      acc += delta
      while (acc >= H && !run.over && mode === 'run') {
        run.step(policy ? policy(run.time) : ctrl)
        if (!run.s) jobCheck()
        handleEvents()
        acc -= H
      }
      sound.tick(run)
    } else {
      endTime += dt
      if (endTime > 1.13) {
        finish()
        return
      }
    }
    view.advance(delta)
    view.render(delta)
    refresh(dt)
  } else view.render(dt)
}
function mute() {
  ui('mute').blur()
  save.mute = !save.mute
  persist()
  audio()
}
ui('mute').onclick = mute
ui('start').onclick = () => start(undefined, true)
ui('classic').onclick = () => start(undefined, false)
ui('bay').onclick = garage
ui('save').onclick = () => {
  if (mode !== 'shop' || workshop || !available()) return
  const buying = !save.garageCars.includes(selection.car)
  if (buying && !purchase(save, selection.car)) return
  for (let key in sets) save[key] = selection[key]
  persist()
  front(buying)
}
ui('back').onclick = front
ui('pause').onclick = pause
ui('home').onclick = front
ui('resume').onclick = () => (intermission === 'pause' ? pause() : start())
ui('again').onclick = () => (intermission === 'pause' ? start() : garage())
for (let b of document.querySelectorAll('#touch button')) {
  b.onpointerdown = (e) => {
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    taps.set(e.pointerId, b.dataset.key)
    b.classList.add('pressed')
  }
  b.onlostpointercapture =
    b.onpointercancel =
    b.onpointerup =
      (e) => {
        taps.delete(e.pointerId)
        b.classList.remove('pressed')
      }
}
document.addEventListener('keydown', (e) => {
  if (ONLINE && ui('settings').open) return
  if (e.ctrlKey || e.metaKey || e.altKey || mode === 'load') return
  const k = e.code
  if (
    (k === 'Space' || k === 'Enter') &&
    e.target instanceof HTMLButtonElement &&
    !e.target.closest('#touch')
  )
    return
  if (['Space', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape'].includes(k)) e.preventDefault()
  if (e.repeat) return
  if (mode === 'shop' && !workshop && (k === 'ArrowLeft' || k === 'ArrowRight')) {
    selection.car = (selection.car + (k === 'ArrowLeft' ? -1 : 1) + cars.length) % cars.length
    preview()
    return
  }
  if (k === 'KeyM') {
    mute()
    return
  }
  if (mode === 'draft') {
    if (['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(k))
      choose(Number(k.slice(-1)) - 1)
    return
  }
  if (k === 'KeyC' && mode === 'front') {
    start(undefined, false)
    return
  }
  if (k === 'KeyR' && ['run', 'end', 'modal'].includes(mode)) {
    start()
    return
  }
  if (k === 'Escape' || k === 'KeyP') {
    if (mode === 'shop') front()
    else pause()
    return
  }
  if (k === 'KeyG' && mode === 'front') {
    garage()
    return
  }
  if (k === 'Space' || k === 'Enter') {
    if (mode === 'front' || mode === 'end' || (mode === 'modal' && intermission === 'over')) {
      start()
      return
    }
    if (mode === 'modal') {
      pause()
      return
    }
  }
  if (mode === 'front' && ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(k)) start()
  keys.add(k)
})
document.addEventListener('keyup', (e) => keys.delete(e.code))
function blur() {
  if (mode === 'run') pause()
  if (mode === 'end') finish()
}
window.addEventListener('blur', blur)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) blur()
})
window.addEventListener('resize', () => {
  if (view) {
    view.resize()
    view.render(0)
  }
})
async function boot() {
  await Promise.all(['Anton', 'Barlow'].map((f) => document.fonts.load('20px ' + f)))
  ui('heat').innerHTML = '<svg><use href="#star"/></svg>'.repeat(5)
  view = new View(ui('scene'))
  front()
  last = performance.now()
  requestAnimationFrame(frame)
  // A test harness can step the same production simulation without wall-clock jitter.
  if (location.hash === '#test')
    window.game = {
      get towGain() {
        return sound.loops?.[2].v.gain.value || 0
      },
      get view() {
        return view
      },
      get r() {
        return run
      },
      get mode() {
        return mode
      },
      get save() {
        return save
      },
      control,
      start(seed) {
        start(seed, false)
      },
      survive(seed) {
        start(seed, true)
      },
      choose,
      pick(i) {
        unseal = 0
        choose(i)
      },
      pause,
      advanceFrame,
      mix(enabled) {
        testMuted = !enabled
        audio()
      },
      freeze(flag = true) {
        manual = flag
        last = performance.now()
      },
      step(n, ctrl) {
        for (let i = 0; i < n && !run.over && !run.s?.options; i++) {
          run.step(typeof ctrl === 'function' ? ctrl(run.time) : ctrl)
          if (!run.s) jobCheck()
          handleEvents()
          if (i % 2) {
            view.advance(H * 2)
            view.aim(H * 2)
            refresh(H * 2)
          }
        }
        view.render(0)
        refresh(0)
      },
    }
}
boot().catch((e) => {
  ui('load').textContent = 'Could not start 3D. Enable WebGL 2 and reload.'
  console.error(e)
})
