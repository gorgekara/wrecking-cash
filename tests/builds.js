// Balance probes, not guarantees. All cars and enemies use the normal 120 Hz physics.
import { Run } from '../src/sim.js'
const priorities = {
  double: 'vault twin reach ballast saw mag shield quake armor wire repair coil tank fire',
  solo: 'saw mag shield quake armor wire repair coil tank fire',
  blades: 'vault saw mag shield quake armor wire repair coil tank fire',
  fire: 'vault fire tank shield wire coil armor repair saw mag quake',
  quake: 'vault quake armor wire coil saw mag shield repair tank fire',
  defense: 'vault repair shield armor wire coil fire tank saw mag quake',
}
function chase(seed, build, pattern) {
  const r = new Run({ seed, survival: true }),
    s = r.s
  const order = (priorities[build] + ' patch parts stash').split(' ')
  let first = 0
  while (!r.over) {
    const t = r.time
    r.step(
      pattern === 'idle'
        ? {}
        : pattern === 'one turn'
          ? { turn: 1 }
          : pattern === 'hold drift'
            ? { turn: 1, hand: true }
            : { turn: Math.sign(Math.sin(t * 1.7)), hand: t % 2.4 < 0.86 },
    )
    if (s.options) {
      first ||= +r.time.toFixed(2)
      s.choose(s.options.indexOf(order.find((k) => s.options.includes(k))))
    }
    r.events = []
  }
  return {
    build,
    pattern,
    seed,
    first,
    seconds: Math.round(r.time),
    result: s.win ? 'escaped' : r.cause,
    level: s.level,
    kills: r.kills,
    innerKOs: s.innerKOs,
    outerKOs: s.outerKOs,
    hp: r.hp,
    cash: r.score,
    bolts: s.bolts,
    evolved: s.evolutions.join(' '),
  }
}
const results = []
for (let build in priorities)
  for (let seed = 1; seed <= 6; seed++) results.push(chase(seed, build, 'slalom'))
for (let pattern of ['idle', 'one turn', 'hold drift'])
  for (let seed = 1; seed <= 3; seed++) results.push(chase(seed, 'blades', pattern))
console.table(results)
