// Only the hosted build includes this module. A run either starts with consent or stays private.
export function playStats() {
  const choice = 'wc-share-v1',
    identity = 'wc-observer-v1'
  const blocked = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'
  const disabled = blocked || location.hash === '#test'
  const dialog = document.querySelector('#settings'),
    more = document.querySelector('#moreStats')
  const launched = new URLSearchParams(location.search).get('src') === 'x'
  let selected, active
  function apply(value) {
    selected = disabled ? 'no' : value
    if (selected !== 'yes') {
      active = null
      try {
        localStorage.removeItem(identity)
      } catch {}
    }
    more.textContent = selected ? 'Stats · ' + (selected === 'yes' ? 'On' : 'Off') : 'Share play stats?'
    document.querySelectorAll('#privacy [data-choice]').forEach((b) => (b.hidden = Boolean(selected)))
    document.querySelector('#signal').hidden = !blocked
    dialog.querySelector('[data-choice=yes]').hidden = disabled
  }
  function restore() {
    try {
      apply(localStorage.getItem(choice))
    } catch {
      apply(null)
    }
  }
  restore()
  more.onclick = () => dialog.showModal()
  document.querySelector('#dismiss').onclick = () => dialog.close()
  for (const b of document.querySelectorAll('[data-choice]'))
    b.onclick = () => {
      apply(b.dataset.choice)
      try {
        localStorage.setItem(choice, selected)
      } catch {}
      dialog.close()
      b.blur()
    }
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === choice) restore()
  })
  function browserId() {
    try {
      const saved = JSON.parse(localStorage.getItem(identity))
      if (saved?.until > Date.now() && saved.id) return saved.id
    } catch {}
    const id = crypto.randomUUID()
    try {
      localStorage.setItem(identity, JSON.stringify({ id, until: Date.now() + 30 * 86400000 }))
    } catch {}
    return id
  }
  function send(state) {
    if (!active || selected !== 'yes') return
    const { run: r, id, player } = active
    active.state = state
    const body = JSON.stringify({
      id,
      player,
      rev: ++active.rev,
      state,
      source: launched ? 'x' : 'other',
      mode: r.s ? 'lockdown' : 'classic',
      car: r.opts.car || 0,
      elapsed: Math.round(r.time * 1000),
      kills: r.kills,
      coins: r.coins,
      level: r.s?.level || 0,
      vaults: r.s ? (r.s.rank.twin ? 2 : r.s.rank.vault ? 1 : 0) : 1,
      reach: r.s?.rank.reach || 0,
      ballast: r.s?.rank.ballast || 0,
      tangles: r.tangles || 0,
      cause: r.over ? r.cause || '' : '',
    })
    fetch('/wrecking-cash/api/plays', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => {})
  }
  function leave(restart) {
    if (active?.state === 'lost' && restart) send('retry')
    else if (active && !['lost', 'won'].includes(active.state)) send('left')
    active = null
  }
  setInterval(() => {
    if (active?.state === 'driving' && !document.hidden) send('driving')
  }, 30000)
  window.addEventListener('pagehide', () => {
    if (active?.state === 'driving') send('paused')
  })
  return {
    start(run) {
      if (selected !== 'yes' || !crypto.randomUUID) return
      active = { run, player: browserId(), id: crypto.randomUUID(), rev: 0 }
      send('driving')
    },
    leave,
    transition(next) {
      if (!active) return
      if (next === 'front' || next === 'shop') leave(false)
      else if (next === 'end') send(active.run.s?.win ? 'won' : 'lost')
      else if (next === 'run') send('driving')
      else if (next === 'draft' || (next === 'modal' && active.state !== 'lost' && active.state !== 'won'))
        send('paused')
    },
  }
}
