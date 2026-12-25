import { Run, cars } from '../src/sim.js'
for (const survival of [true, false])
  for (let car = 0; car < cars.length; car++) {
    let rows = []
    for (let seed = 1; seed <= 5; seed++) {
      let r = new Run({ car, survival, seed })
      const row = { seed, car: cars[car].name, survival }
      for (let i = 0; i < 36100 && !r.over; i++) {
        r.events.length = 0
        r.step({ turn: Math.sign(Math.sin(r.time * 1.7)), hand: r.time % 2.4 < 0.86 })
        if (r.s?.options) r.s.choose(0)
        if ([5, 15, 30, 60, 90, 120, 180, 240].includes((i + 1) / 120)) row[(i + 1) / 120] = r.coins
      }
      rows.push({ ...row, end: Math.round(r.time), k: r.kills, c: r.coins, win: r.s?.win })
    }
    console.table(rows)
  }
