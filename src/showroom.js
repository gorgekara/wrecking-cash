import { cars, nextCar } from './fleet.js'

export const token =
  '<svg class="coin" aria-hidden="true" viewBox="0 0 32 32"><use href="#token"/></svg>'
const format = (n) => n.toLocaleString('en-US')
export function coinSummary(save, r) {
  const next = nextCar(save)
  return (
    '<div class="income">' +
    token +
    ' +' +
    format(r.coins) +
    ' coins saved &nbsp; · &nbsp; ' +
    (next
      ? next.price > save.coins
        ? format(next.price - save.coins) + ' to ' + next.name
        : next.name + ' available in Garage'
      : format(save.coins) + ' in garage') +
    '</div>'
  )
}
const metrics = [
  ['Top speed', (c) => Math.round(3.6 * c.speed), ' km/h'],
  ['Base hull', (c) => c.hull, ''],
  ['Steering', (c) => Math.round(c.turn * 100), '%'],
  ['Tire grip', (c) => Math.round(c.grip * 100), '%'],
  ['Thrust', (c) => Math.round(c.thrust * 100), '%'],
  ['Boost time', (c) => Math.round(c.boost * 100), '%'],
]
export function specSheet(i, active) {
  const car = cars[i],
    base = cars[active]
  return (
    '<section class="stats">' +
    metrics
      .map(([label, get, unit]) => {
        const val = get(car),
          orig = get(base),
          high = Math.max(...cars.map(get)),
          low = Math.min(...cars.map(get)) * 0.66
        const pct = (x) => Math.round(((x - low) * 100) / (high - low))
        return (
          '<div><div>' +
          label +
          '<span>' +
          (val === orig
            ? ''
            : '<em class="' +
              (val > orig ? 'plus' : 'minus') +
              '">' +
              (val > orig ? '+' : '') +
              (val - orig) +
              '</em>') +
          '<b>' +
          val +
          unit +
          '</b></span></div><div class="bar"><i style="width:' +
          pct(val) +
          '%"></i></div></div>'
        )
      })
      .join('') +
    '</section>'
  )
}
export function showroomHTML(save, preview, images) {
  return cars
    .map((c, i) => {
      const own = save.garageCars.includes(i)
      const msg = i === save.car ? 'Equipped' : own ? 'Owned' : format(c.price) + ' coins'
      return (
        '<button data-car="' +
        i +
        '" aria-pressed="' +
        (i === preview) +
        '" aria-label="' +
        c.name +
        ', ' +
        msg +
        '" style="--hue:' +
        c.accent +
        '"><img alt="" src="' +
        images[i] +
        '"><strong>' +
        c.name +
        '</strong><span>' +
        (own ? msg : token + format(c.price)) +
        '</span></button>'
      )
    })
    .join('')
}
