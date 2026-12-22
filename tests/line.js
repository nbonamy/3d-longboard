import { road, bends, smooth } from '../src/road.js'
import { passes, offset } from '../src/passes.js'
import { corner } from '../src/run.js'

// A test rider anticipates lane closures and steers with digital inputs.
// Change the side passed on split lines to take a different route on touch.
export function line(a, alternate = false, obstacles = passes) {
  const turn = corner(a)
  const bend = bends.find(b => b.end - 18 > a.s)
  const speed = bend && bend.start - a.s < 49 ? bend.speed : 37
  const to = turn && turn.start - a.s
  const brake = turn && a.speed > turn.speed + .85 && to > -.48 * turn.length
    && to < a.speed * .88 + (a.speed ** 2 - turn.speed ** 2) / 6.8
  const slide = turn && (brake || (a.slide > .05 && a.speed > turn.speed))
  const p = obstacles.find(p => p.end + offset(a, p) + 8 > a.s)
  let x = 0
  if (p && p.kind !== 'gallery') {
    const sign = p.kind === 'works' ? -p.side : -Math.sign(p.x)
    const split = p.kind === 'van' && Math.abs(p.x) < 1
    const target = split && alternate ? -3.2 * sign : (p.kind === 'works' ? 2.48 : split ? 2 : .8) * sign
    x = target * smooth((a.s - p.start - offset(a, p) + 81) / 56)
  }
  const r = road(a.s + a.speed * .28)
  const aim = r.curve * a.speed ** 2 * .64 + (x - a.x) * 2.75 - a.angle * a.speed * 1.85
  const steer = Math.abs(aim) > 2 ? Math.sign(aim) : 0
  // Wait for the rider to unwind the previous turn before dropping the
  // glove. A held direction at slide entry picks that side for the drift.
  const plant = slide && (a.slide > 0 || steer * turn.sign >= 0)
  return { steer, tuck: !slide && a.speed < speed - .6, slide: !!plant }
}
