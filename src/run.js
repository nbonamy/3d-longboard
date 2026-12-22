import { checkPass, coupe, carStart, passes } from './passes.js'
import { road, bends, smooth, clamp, LENGTH, WIDTH, LIMIT } from './road.js'

export const STEP = 1 / 120
export const PENALTY = 2
export const totalTime = a => a.time + a.penalty
const G = 9.81, LAUNCH = 24
const shift = (v, active, duration) => clamp(v + (active ? STEP : -STEP) / duration)
const approach = (v, goal, rate) => v + (goal - v) * (1 - Math.exp(-rate * STEP))

export function run() {
  return {
    status: 'riding', s: 0, x: 0, angle: 0, speed: LAUNCH, peak: LAUNCH, time: 0, penalty: 0, impactAt: -10,
    steer: 0, lean: 0, tuck: 0, slide: 0, slideSide: 0, slip: 0, drift: 0, longest: 0,
    carS: carStart, shoulder: 0, grip: 0, hooked: false, rush: 0, closest: Infinity, nearMiss: null, hit: null,
  }
}

// Keep distance, traffic and momentum. Pick an open lane and aim into
// the next few metres of road so a reset never drops you into a barrier.
function rejoin(a, hit) {
  const { s, carS } = a
  const tight = Math.abs(road(s + 10).curve) > .018
  a.speed = Math.min(a.speed, tight ? 18 : 27)
  // Allow for the last bit of turn as the rider releases the loaded trucks.
  a.angle = road(s + a.speed * .38).heading - road(s).heading - .65 * a.steer / a.speed
  a.penalty += PENALTY
  a.impactAt = a.time
  a.hit = hit
  // End the scoring streak but keep the rider in the current pose.
  a.drift = a.shoulder = a.rush = 0
  a.closest = Infinity
  a.nearMiss = null
  // Use the open lane at a closure, pass vehicles on the far side,
  // and stay on the centre line through the gallery.
  const next = passes.find(p => p === coupe
    ? carS >= s - 3 && carS < s + 53 : p.start <= s + 32 && p.end >= s - 2)
  a.x = next?.side ? -2.7 * next.side : next?.x ? -2.1 * Math.sign(next.x) : 0
}

export function corner(state) {
  return bends.find(b => (b.speed < 22 || state.speed > b.speed + .85)
    && b.start - state.s <= Math.max(85, 3.8 * state.speed) && state.s < b.end - 24)
}

export function step(a, { steer = 0, slide = false, tuck = false, carS, draft = 0 } = {}) {
  if (a.status !== 'riding') return
  const r = road(a.s)
  // Soft initial travel for short taps. Unweight the trucks quickly when
  // releasing the carve or transferring to the other edge.
  const loading = steer && steer * a.steer >= 0
  a.steer = approach(a.steer, clamp(steer, -1, 1), loading ? 7.5 : 17)
  a.hooked = slide && (a.hooked || a.speed < 7)
  const braking = slide && !a.hooked
  if (braking && !a.slideSide) {
    // When braking in a straight line, lead with the inside glove. Hand
    // selection has no influence on the direction of travel.
    const turn = corner(a) || bends.find(b => b.end > a.s + a.speed && b.start - a.s < 88)
    const weight = Math.abs(a.steer) > .22 ? a.steer : 0
    a.slideSide = Math.sign(steer || turn?.sign || weight || r.curve || 1)
  }
  a.slide = shift(a.slide, braking, braking ? .35 : .38)
  if (!braking && a.slide < .008) {
    a.slide = 0
    a.slideSide = 0
  }
  a.tuck = shift(a.tuck, tuck && !slide, .42)
  a.shoulder = clamp((Math.abs(a.x) - WIDTH) / (LIMIT - WIDTH))
  const slideLoad = a.steer * a.slideSide
  // At speed the rear wheels break loose into a wide speed check. As
  // speed falls, bring the deck round to a shallower, sustained drift.
  const check = smooth((a.speed - 16) / 10)
  a.slip = a.slideSide * smooth(a.slide) * (.575 + .2 * check + .155 * slideLoad)

  // Resolve gravity along and across the actual trajectory. The rider's
  // lean turns the trucks up to the lateral grip limit. With centred trucks
  // the board carries its heading, even when the road turns away from it.
  const scale = 1 - r.curve * a.x
  const grade = r.grade / scale, crossfall = Math.tan(r.bank)
  const normal = G / Math.hypot(1, grade, crossfall)
  const forward = Math.cos(a.angle), lateral = Math.sin(a.angle)
  const gravity = normal * (grade * forward + crossfall * lateral)
  const across = normal * (crossfall * forward - grade * lateral)
  const grip = normal * (1.31 - .29 * a.slide - .23 * a.tuck - .61 * a.shoulder)
  const lock = a.steer * (.51 + .49 * a.steer ** 2)
  const force = lock * Math.min(.058 * a.speed ** 2, grip)
  a.grip = Math.abs(force) / grip
  a.lean = approach(a.lean, .63 * a.steer + .37 * force / (1.3 * G), 10)
  const turn = (force + across) * STEP / a.speed

  // The sideways component of wheel travel dissipates energy in a slide.
  // Pushing farther across the fall line sheds more speed. Ease out to roll.
  const drag = (.00265 - .00169 * a.tuck - .00093 * a.slide) * a.speed ** 2 * (1 - .5 * draft)
  const scrub = .27 * a.grip ** 2 + Math.abs(Math.sin(a.slip)) * (1.74 + (4.9 + .8 * slideLoad) * check)
  a.speed = Math.max(4, a.speed + STEP * (gravity - drag - .118 - scrub - 6.7 * a.shoulder))
  a.peak = Math.max(a.peak, a.speed)

  // Convert the world-space heading to the new local road frame.
  const advance = a.speed * Math.cos(a.angle + turn * .5) / Math.hypot(scale, r.grade)
  a.s = Math.min(LENGTH, a.s + advance * STEP)
  const relative = turn + r.heading - road(a.s).heading
  a.x += a.speed * Math.sin(a.angle + relative * .5) * STEP
  a.angle += relative
  a.time += STEP
  if (a.slide > .72) {
    a.drift += a.speed * STEP
    a.longest = Math.max(a.longest, a.drift)
  } else a.drift = 0
  if (carS !== undefined) a.carS = carS
  else if (a.s >= 695 && a.carS > coupe.stop) {
    const lane = road(a.carS)
    a.carS = Math.max(coupe.stop, a.carS - coupe.speed * STEP / Math.hypot(1 - lane.curve * coupe.x, lane.grade))
  }
  const hit = checkPass(a) || (Math.abs(a.x) >= LIMIT ? 'edge' : null)
  if (hit) rejoin(a, hit)
  if (a.s >= LENGTH) a.status = 'finish'
}
