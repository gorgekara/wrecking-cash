import { gear, rigs, keys, eligible, waves, innerLength, innerMass } from './lockdown.js'
const icons = {
  reach:
    'M18 20l-8 8a7 7 0 0 0 10 10l8-8M30 28l8-8A7 7 0 1 0 28 10l-8 8M17 31l14-14M4 15V5h10M34 43h10V33',
  ballast: 'M17 16v-4a7 7 0 1 1 14 0v4M12 16h24l7 25H5ZM15 29h18M24 21v16',
  twin: 'M5 6h24v24H5ZM17 12a6 6 0 1 1-.01 0M34 18h9v24H19v-7M34 25a6 6 0 0 1-7 10',
  vault:
    'M6 5h36v36H6Z M10 41v3m28-3v3M7 13h4M7 33h4 M25 11a12 12 0 1 0 .01 0 M25 20a3 3 0 1 1-.01 0 M25 12v8m0 6v8m-11-11h8m6 0h8',
  wire: 'M28 3 9 26h14l-4 19 20-26H25Z',
  fire: 'M21 4c12 10-1 13 9 18l4-10c14 15 7 31-10 31S4 28 12 16l3 9c8-10 2-11 6-21ZM24 27c-1 6-7 8-4 15m4-15q8 9 4 15',
  saw: 'M23 4l5 6 9-2v9l7 6-6 6 2 9-10-1-6 7-6-7-9 2 1-10-7-6 7-6-1-9 9 2ZM24 17a7 7 0 1 1-.01 0Z',
  quake: 'M5 25h9l5-12 7 23 6-16 4 5h7M7 18a18 18 0 0 1 34 0M7 31a18 18 0 0 0 34 0',
  shield: 'M24 4 7 11v10q2 15 17 23 15-8 17-23V11ZM15 23l7 7 11-13',
  mag: 'M7 7h10v20a7 7 0 0 0 14 0V7h10v20a17 17 0 0 1-34 0ZM7 17h10m14 0h10',
  coil: 'M24 6a18 18 0 1 1-17 12M6 7v11h11M24 13v11l8 6',
  tank: 'M5 12l11 12L5 36M18 12l11 12-11 12m13-24 11 12-11 12',
  armor: 'M7 11l17-7 17 7v21l-17 12-17-12ZM14 17l10-5 10 5v11l-10 7-10-7Z',
  repair: 'M18 6h12v12h12v12H30v12H18V30H6V18h12Z',
  stash: 'M4 12h40v24H4zM24 17a7 7 0 1 1-.01 0ZM10 24h1m26 0h1',
  parts: 'M24 4l17 10v20L24 44 7 34V14ZM24 17a7 7 0 1 1-.01 0Z',
}
export const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 48 48"><path stroke-width="3.3" stroke-linecap="round" d="' +
  icons[k === 'patch' ? 'repair' : k] +
  '"/></svg>'
// The reward art uses the same steel, recessed dial and brass wheel as the load.
const vaultArt = `<svg aria-hidden="true" viewBox="0 0 64 64" stroke="#121d33" stroke-width="1.8" stroke-linejoin="round">
<path fill="#384763" d="M5 12 17 5h40l3 3v39l-9 9H6z"/>
<path fill="#afc8d9" d="M5 12 17 5h41l-9 7z"/>
<rect x="4" y="11" width="46" height="45" rx="4" fill="#809ab6"/>
<rect x="9" y="16" width="36" height="35" rx="3" fill="#465675"/>
<path fill="#e4f4ff" d="M4 19h8v8H4zm0 21h8v8H4z"/>
<circle cx="28" cy="34" r="14.7" fill="#172339"/>
<circle cx="28" cy="34" r="11.5" stroke="#ffbb31" fill="none" stroke-width="3"/>
<path d="M28 22v24m-10-18 20 12m0-12L18 40" stroke="#ffbd37" stroke-width="2.9"/>
<circle cx="28" cy="34" r="4.2" fill="#ffcf5c"/>
<path d="M55 1v12m-6-6h12" stroke="#f4fcff" stroke-width="3.3" stroke-linecap="round"/></svg>`
const safeBody = vaultArt.slice(vaultArt.indexOf('<path'), vaultArt.lastIndexOf('<path'))
const twinArt = `<svg aria-hidden="true" viewBox="0 0 86 66" stroke="#121d33" stroke-width="1.9" stroke-linejoin="round">
<g transform="translate(34,1) scale(.87)">${safeBody.replace('#384763', '#9c5313').replace('#afc8d9', '#fff3a1').replace('#809ab6', '#ffb934').replace('#465675', '#513414')}</g>
<g transform="translate(1,11) scale(.94)">${safeBody}</g>
<path d="M68 51v12m-6-6h12M22 3v7m-3.5-3.5h7" stroke="#fff6cc" stroke-width="3.3" stroke-linecap="round"/></svg>`
export function clock(s) {
  let t = Math.ceil(s)
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
}
const cap = (t) => t.toUpperCase()
function synergy(s, key) {
  if (key === 'vault')
    return (
      '<b>' +
      s.r.load.name.toUpperCase() +
      ' · ' +
      s.r.load.len +
      ' M CHAIN</b>' +
      s.r.load.mass.toLocaleString('en-US') +
      ' kg · More drag'
    )
  if (key === 'twin')
    return '<b class="lit">TWIN REPAIR</b>2 vault KOs heal 1. Reverse drifts untangle.'
  if (key === 'reach' || key === 'ballast') {
    if (s.rank.twin)
      return key === 'reach'
        ? '<b>BOTH CHAINS</b>Inner chain grows to ' + innerLength(s.r.load.len + 1.5).toFixed(1) + ' m.'
        : '<b>BOTH VAULTS</b>Inner vault rises to ' +
            innerMass(s.r.load.mass + 400).toLocaleString('en-US') +
            ' kg.'
    if (s.rank.reach && s.rank.ballast)
      return (
        '<b class="lit">DOUBLE TOW · READY</b>Look for it at Lv ' + Math.max(6, s.nextTwin || 0) + '.'
      )
    const ready = (s.rank.reach || key === 'reach') && (s.rank.ballast || key === 'ballast')
    return (
      '<b' +
      (ready ? ' class="lit"' : '') +
      '>DOUBLE TOW · LV 6+</b>' +
      (ready ? 'Completes the pair for a second vault.' : 'Long Chain 1 + Ballast 1')
    )
  }
  let g = gear[key],
    main = g.pair ? key : keys.find((k) => gear[k].pair === key)
  if (!main)
    return key === 'shield'
      ? '<b>IMPACT SHIELD</b>Absorbs the entire hit.'
      : key === 'repair'
        ? '<b>PASSIVE REPAIR</b>Stops at full hull.'
        : 'Instant payout'
  let weapon = gear[main],
    extra = gear[weapon.pair],
    after = { rank: { ...s.rank, [key]: s.rank[key] + 1 } }
  if (eligible(after, main))
    return (
      '<b class="lit">' +
      (eligible(s, main) ? 'ACTIVE' : 'EVOLVE') +
      ' / ' +
      cap(weapon.evo) +
      '</b> ' +
      (s.r.v
        ? s.r.second?.v && main === 'saw'
          ? 'Blades orbit both vaults.'
          : weapon.bonus
        : {
            saw: 'A second orbit spins close to the car.',
            quake: 'A wider shockwave hits twice.',
            wire: 'Electric field. Heal 1 hull per 12 KOs.',
          }[main] || weapon.bonus)
    )
  return '<b>' + cap(weapon.evo) + '</b> ' + weapon.name + ' 3 + ' + extra.name + ' 1'
}
// A compact comparison with the live build, including the car and Dynamo.
export function nextStat(s, k) {
  const n = s.rank[k] + 1,
    r = s.r,
    load = r.load,
    factor = s.cooldown
  const format = (x) => Math.round(x * 100) / 100
  const change = (a, b, suffix = '') => format(a) + ' → ' + format(b) + suffix
  const delay = (x) => format(x * factor) + ' s'
  const hp = (x) => change(r.hp, Math.min(s.maxHP + (k === 'armor' ? 20 : 0), r.hp + x + 6))
  const mult = r.car.boost * (0.26 + 1.25 * 0.51)
  switch (k) {
    case 'vault':
      return ['Collectors', '1 → 2']
    case 'reach':
      return ['Chain links', change(14 + 3 * (n - 1), 14 + 3 * n)]
    case 'ballast':
      return ['Boss hit bonus', change(2 * (n - 1), 2 * n) + ' dmg']
    case 'twin':
      return ['Inner vault', innerLength(load.len) + ' m · ' + innerMass(load.mass) + ' kg']
    case 'wire':
      return ['First strike', change(15 + n, 16 + n, ' m')]
    case 'fire':
      return ['Damage / 0.34 s', n === 1 ? '0 → 2' : 2 + Math.floor(n / 2) + ' per hit']
    case 'saw':
      return ['Blade count', change(n - 1, n)]
    case 'quake':
      return [
        'Cooldown',
        n === 1
          ? delay(3.7 - 0.45 * n)
          : change((4.15 - 0.45 * n) * factor, (3.7 - 0.45 * n) * factor, ' s'),
      ]
    case 'shield':
      return ['Repel radius', '10 m']
    case 'mag':
      return ['Coin pickup', change(6 + (n - 1) * 1.5, 6 + n * 1.5, ' m')]
    case 'tank':
      return ['Full boost', change(mult * (1 + (n - 1) * 0.25), mult * (1 + n * 0.25), ' s')]
    case 'coil':
      return [
        'Wire delay',
        change((1.9 - 0.15 * s.rank.wire) * factor, (1.9 - 0.15 * s.rank.wire) * (1 - n * 0.12), ' s'),
      ]
    case 'armor':
      return ['Max hull', change(s.maxHP, s.maxHP + 20)]
    case 'repair':
      return ['Hull / 10 s', change(n === 1 ? 0 : n, n + 1)]
    case 'patch':
      return ['Hull after pick', hp(28)]
    case 'stash':
      return ['Run cash', '$' + (r.score + 2000).toLocaleString('en-US')]
    case 'parts':
      return ['Run bolts', change(s.bolts, s.bolts + 3)]
  }
}
export function choiceHTML(s) {
  return s.options
    .map((k, i) => {
      let g = gear[k],
        rank = s.rank[k] + 1
      const [label, value] = nextStat(s, k)
      const pips =
        g.max > 1 && isFinite(g.max)
          ? '<span class="pips" aria-hidden="true">' +
            Array.from(
              { length: g.max },
              (_, j) => '<u class="' + (j < rank - 1 ? 'on' : j === rank - 1 ? 'now' : '') + '"></u>',
            ).join('') +
            '</span>'
          : ''
      return (
        '<button class="pick" style="--tint:' +
        g.color +
        '" data-mod="' +
        k +
        '" data-choice="' +
        i +
        '"><i>' +
        (i + 1) +
        '</i>' +
        pips +
        '<div class="art">' +
        (k === 'vault' ? vaultArt : k === 'twin' ? twinArt : icon(k)) +
        '</div><div class="inside"><div class="tier">' +
        (k === 'vault'
          ? 'OPTIONAL  /  THIS RUN'
          : k === 'twin'
            ? 'VAULT  /  EVOLUTION'
            : g.max === Infinity
              ? 'BONUS'
              : (rank === 1 ? 'NEW  /  ' : '') + 'RANK ' + rank + ' OF ' + g.max) +
        '</div><h3>' +
        cap(g.name) +
        '</h3><div class="benefit">' +
        g.desc(rank, !!s.r.v, s.r) +
        '</div></div><div class="nextStat"><span>' +
        label +
        '</span><strong>' +
        value +
        '</strong></div><small>' +
        synergy(s, k) +
        '</small></button>'
      )
    })
    .join('')
}
export function buildHTML(s, full = false) {
  return keys
    .filter((k) => s.rank[k] && gear[k].max !== Infinity)
    .map((k) => {
      let g = gear[k],
        evo = eligible(s, k),
        name =
          k === 'vault'
            ? s.r.docking
              ? 'Hitch pending'
              : s.r.load.name
            : k === 'twin' && s.r.second.docking
              ? 'Hitch pending'
              : evo
                ? g.evo
                : g.name
      return (
        '<span class="part ' +
        (evo || k === 'twin' ? 'evolved' : '') +
        '" style="--tint:' +
        g.color +
        '" title="' +
        name +
        ' ' +
        s.rank[k] +
        '">' +
        icon(k) +
        (full ? name + ' ' : '') +
        (g.max === 1 ? '' : '<strong>' + s.rank[k] + '</strong>') +
        '</span>'
      )
    })
    .join('')
}
export function rigHTML(save) {
  return rigs
    .map((g, i) => {
      let own = save.owned.includes(i)
      return (
        '<button class="rig" data-rig="' +
        i +
        '" style="--tint:' +
        gear[g.key].color +
        '" ' +
        (!own && save.bolts < g.cost ? 'disabled' : '') +
        '>' +
        icon(g.key) +
        '<span>' +
        g.name +
        '<small>' +
        g.text +
        '</small></span><b>' +
        (save.rig === i ? 'Equipped' : own ? 'Equip' : 'Buy · ' + g.cost) +
        '</b></button>'
      )
    })
    .join('')
}
export function summary(r, paused) {
  let s = r.s
  return (
    '<b>LV ' +
    s.level +
    ' &nbsp; / &nbsp; ' +
    r.kills +
    ' KOs &nbsp; / &nbsp; ' +
    clock(r.time) +
    '</b><div class="loadout">' +
    buildHTML(s, true) +
    '</div>' +
    (r.v
      ? '<div class="towStats">' +
        r.load.len +
        ' m · ' +
        r.load.mass.toLocaleString('en-US') +
        ' kg' +
        (r.second?.v
          ? ' &nbsp; + &nbsp; ' +
            r.second.load.len +
            ' m · ' +
            r.second.load.mass.toLocaleString('en-US') +
            ' kg'
          : '') +
        '</div>'
      : '') +
    (paused
      ? s.wave === 4
        ? 'Destroy Iron Crown before lockdown.'
        : 'Iron Crown arrives with 1:00 left.<br>' +
          (r.v
            ? r.second?.v
              ? r.tangle
                ? 'Unwind the chains · Drift ' + (r.tangle.direction > 0 ? 'left' : 'right')
                : 'Vault KOs · Outer ' + s.outerKOs + ' / Inner ' + s.innerKOs
              : r.second?.docking
                ? 'Keep moving to attach the second vault.'
                : 'Double Tow · Long Chain 1 + Ballast 1 at Lv 6+'
            : r.docking
              ? 'Drive into space to hook up the vault.'
              : 'Car only · Vault offered at Lv ' +
                (s.level === 1 ? 2 : s.level < 4 ? 4 : 4 + 3 * Math.ceil((s.level - 3) / 3)))
      : s.win
        ? '<strong>Iron Crown down · $12,000 extraction bonus</strong>'
        : '<strong>' + r.cause + '</strong> · ' + waves[s.wave]) +
    '<em>' +
    (paused ? 'Carrying ' : 'Banked ') +
    '$' +
    r.score.toLocaleString('en-US') +
    ' &nbsp; +' +
    s.bolts +
    ' bolts' +
    (paused ? ' · Run gear resets on retry' : ' · Saved to garage') +
    '</em>' +
    (r.unlocks ? '<small>Unlocked ' + r.unlocks + '</small>' : '')
  )
}
