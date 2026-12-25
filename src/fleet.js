// Garage spec numbers are also the values used by the 120 Hz drive model.
// Keep the original three indices stable for pre-coin saves.
export const cars = [
  {
    name: 'Bandit 440',
    price: 0,
    role: 'All-rounder',
    desc: 'Steady grip and smooth, predictable slides.',
    speed: 24.1,
    turn: 1,
    grip: 1,
    mass: 1850,
    hull: 100,
    thrust: 1,
    boost: 1,
    color: 0xff3912,
    accent: '#ff7353',
  },
  {
    name: 'Switchback',
    price: 60,
    role: 'Street rally',
    desc: 'Quick steering and sharp recovery. Light armor.',
    speed: 22,
    turn: 1.23,
    grip: 1.22,
    mass: 1600,
    hull: 90,
    thrust: 1.18,
    boost: 1,
    color: 0x00d6c6,
    accent: '#52ffda',
  },
  {
    name: 'Hellion GT',
    price: 240,
    role: 'Interceptor',
    desc: 'Fastest on the straights. Brake early for turns.',
    speed: 27,
    turn: 0.94,
    grip: 0.9,
    mass: 2200,
    hull: 110,
    thrust: 0.94,
    boost: 0.94,
    color: 0xffc31a,
    accent: '#ffce42',
  },
  {
    name: 'Slipstream',
    price: 480,
    role: 'Drift special',
    desc: 'Loose rear tires. Boost lasts 45% longer.',
    speed: 25,
    turn: 1.11,
    grip: 0.78,
    mass: 1490,
    hull: 85,
    thrust: 1.04,
    boost: 1.45,
    color: 0x9142ff,
    accent: '#c39bff',
  },
  {
    name: 'Bulldog',
    price: 800,
    role: 'Armored tow',
    desc: 'Heavy armor and instant pull. Slow to turn.',
    speed: 20.5,
    turn: 0.86,
    grip: 1.13,
    mass: 2640,
    hull: 140,
    thrust: 1.32,
    boost: 0.82,
    color: 0x5493ce,
    accent: '#84d5ff',
  },
]
export function loadFleet(save) {
  // Only a pre-fleet file can inherit the old automatic unlocks.
  const old = !Object.prototype.hasOwnProperty.call(save, 'garageCars')
  const owned = old
    ? [0, ...(save.total >= 12500 ? [1] : []), ...(save.total >= 98000 ? [2] : [])]
    : Array.isArray(save.garageCars)
      ? save.garageCars
      : []
  save.garageCars = cars.flatMap((_, i) => (!i || owned.includes(i) ? [i] : []))
  if (!save.garageCars.includes(save.car)) save.car = 0
  if (!Number.isSafeInteger(save.coins) || save.coins < 0) save.coins = 0
}
export function purchase(save, index) {
  const c = cars[index]
  if (!Number.isInteger(index) || !c || save.garageCars.includes(index) || save.coins < c.price)
    return false
  save.coins -= c.price
  save.garageCars.push(index)
  return true
}
export function collect(save, r) {
  const delta = r.coins - (r.credited || 0)
  if (!(delta > 0)) return 0
  r.credited = r.coins
  save.coins += delta
  return delta
}
export function nextCar(save) {
  return cars.find((_, i) => !save.garageCars.includes(i))
}
