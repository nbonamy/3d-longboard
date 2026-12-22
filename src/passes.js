import { clamp, smooth } from './road.js'

// The scenery, collision envelope and warning signs share these dimensions.
// The work crews close alternating lanes. The coupe travels uphill.
const van = (s, x, paint) => ({ kind: 'van', start: s - 2.26, end: s + 2.26, x, half: .96, paint })
const works = (s, side) => ({ kind: 'works', start: s, end: s + 15, side, inset: .42 })
export const coupe = { kind: 'car', start: 892.8, end: 897.2, x: -2.35, half: .935, speed: 13.6 }
export const carStart = (coupe.start + coupe.end) / 2
export const offset = (a, p) => p === coupe ? a.carS - carStart : 0
export const passes = [
  van(154, 2.14, [.98, .125, .019, 8]),
  works(320, -1),
  van(496, .74, [.022, .415, .394, 8]),
  coupe,
  { kind: 'gallery', start: 924, end: 954, half: 2.21 },
  works(1203, 1),
  van(1596, -.73, [.804, .078, .019, 8]),
]

export function clearance(a, p) {
  // Allow the leading shoulder to lean into the gap. A slide needs room
  // for the turned deck and the inside arm on the side of the planted hand.
  const side = p.x != null ? Math.sign(p.x - a.x)
    : p.kind === 'works' ? p.side : Math.sign(a.x)
  const space = p.x != null ? Math.abs(a.x - p.x) - p.half
    : p.kind === 'works' ? -a.x * p.side - p.inset : p.half - Math.abs(a.x)
  const arm = side === a.slideSide ? .55 : .13
  const reach = .41 - .09 * a.tuck + .12 * a.lean * side + arm * smooth(a.slide)
  // The concrete feet of the side barriers are wider than the rails at
  // shoulder height. The front gate extends to the full width.
  if (p.kind === 'works' && a.s > p.start + .72) {
    const wheel = .15 + .32 * Math.abs(Math.sin(a.angle + a.slip))
    return space - Math.max(wheel, reach - .125)
  }
  return space - reach
}

export function checkPass(a) {
  a.rush = 0
  for (const p of passes) {
    const delta = offset(a, p)
    const start = p.start + delta - .47, end = p.end + delta + .42
    if (a.s < start - 9 || a.s > end + 5) continue
    const gap = clearance(a, p)
    const along = Math.max(start - a.s, a.s - end, 0)
    a.rush = clamp(1 - Math.hypot(along * .64, Math.max(0, gap)) / 3.8)
    if (along === 0) {
      if (gap <= 0) {
        a.hit = p.kind
        a.status = 'out'
      }
      a.closest = Math.min(a.closest, gap)
    } else if (a.s > end) {
      if (a.closest < .65) a.nearMiss = { time: a.time, gap: a.closest }
      a.closest = Infinity
    }
    break
  }
}
