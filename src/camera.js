import { Vector3 } from 'three'
import { road, clamp, mix, smooth, LENGTH } from './road.js'
import { offset, passes } from './passes.js'
import { PUCK, SIDES, WHEEL, TRUCK } from './pose.js'

const up = new Vector3(0, 1, 0)
const local = new Vector3()

export function contacts(scene, rider, board, state) {
  const { base, level } = board
  const matrices = scene.uniforms.groundTransforms.value
  matrices[0].makeRotationFromQuaternion(level).setPosition(base)
  const palm = rider.bone('hand' + (state.slideSide || 1))
  matrices[1].copy(palm.matrixWorld).setPosition(local.set(...PUCK).applyMatrix4(palm.matrixWorld))
}

export function wheelContacts(scene, rider, state) {
  const matrices = scene.uniforms.groundTransforms.value
  const heading = road(state.s).heading + state.angle
  scene.uniforms.uSkid.value.set(Math.sin(heading), state.slide ** 2, -Math.cos(heading))
  let k = 2
  for (const i of SIDES) for (const j of SIDES) {
    const axle = rider.bone('truck' + i)
    matrices[k++].copy(axle.matrixWorld).setPosition(local.set(TRUCK * j, -WHEEL, 0).applyMatrix4(axle.matrixWorld))
  }
}

// A single tracking shot that eases into a hold instead of jumping back
// to the start of the bend. The simulation clock stays stopped in the menu.
export function opening(seconds) {
  const travel = 89 * (1 - Math.exp(-seconds / 17))
  const phase = travel / 13
  return {
    s: 1410 + travel, time: travel / 21, x: .21 - .67 * Math.sin(phase),
    angle: -.052 * Math.cos(phase), lean: -.69 - .23 * Math.sin(phase * 1.56),
    slide: 1, slideSide: -1, slip: -.847 - .068 * Math.sin(phase * 1.39),
  }
}

export function cover(camera, board, a, seconds) {
  const r = road(a.s)
  const place = (x, y, back) => board.base.clone().addScaledVector(r.right, x)
    .addScaledVector(r.up, y).addScaledVector(r.forward, -back)
  const aspect = camera.aspect
  const portrait = aspect <= 1
  const drift = Math.sin(seconds * .189) * Math.exp(-seconds / 27)
  if (portrait) {
    const square = clamp((aspect - .5) * 2)
    camera.position.copy(place(-.15 - .46 * square + drift * .065, .96 - .18 * square, 2.13 + .21 * square + .08 * drift))
    camera.lookAt(place(-.57 + .97 * square, 1.12 - .92 * square, -4.7))
    camera.fov = 2 * Math.atan(.566 / aspect) * 180 / Math.PI
  } else {
    const size = clamp(1.74 / aspect, .98, 1.74)
    camera.position.copy(place(.145 + .12 * drift, (.71 + .063 * drift) * size, 2.75 * size + .091 * drift))
    const pan = 1.52 * Math.min(aspect, 2.15) + .68 * clamp((1.74 - aspect) / .74)
    camera.lookAt(place(-pan - .17 * drift, (.035 - .05 * drift) * size, -3.58))
    camera.fov = 42
  }
  camera.updateProjectionMatrix()
}

// A short telephoto shot of the speed check beyond the line. The official
// ride stops at LENGTH and remains available for an immediate restart.
export const RUNOUT_SECONDS = 6
export function runout(state, seconds) {
  const t = 1 - (1 - clamp(seconds / RUNOUT_SECONDS)) ** 2
  const distance = 4 + 19 * t
  const brake = smooth(t / .72), side = state.slideSide || 1
  return {
    ...state, s: LENGTH + distance, x: .23 * state.x * (1 - t),
    angle: -.012 * state.x, time: state.time + distance / state.speed,
    speed: mix(state.speed, 13, t), lean: mix(state.lean, .58 * side, brake),
    tuck: state.tuck * (1 - brake), steer: state.steer * (1 - brake),
    slide: mix(state.slide, 1, brake), slideSide: side, slip: mix(state.slip, .81 * side, brake),
  }
}

export function finishCamera(camera, board, a) {
  const portrait = camera.aspect <= 1
  // Start ahead of the board and let it pass the lens, revealing the
  // lighthouse. Keep the outside arm clear of the visor on a heel slide.
  const t = (a.s - LENGTH - 4) / 19
  const angle = mix(1.13, a.slideSide > 0 ? -.73 : .63, t)
  const x = Math.cos(angle), z = Math.sin(angle)
  const lens = Math.max(.345, (portrait ? .41 : .624) / camera.aspect)
  const radius = 3.93 - .69 * a.slide
  const pan = portrait ? 0 : .38 * lens * Math.min(camera.aspect, 2.5) * radius
  const height = mix(.76 - .28 * a.tuck, .45, a.slide)
  const focus = height + (portrait ? radius * lens * (.17 - .11 * smooth((camera.aspect - .6) / .4)) : 0)
  const p = board.base
  camera.position.set(p.x + x * radius, p.y + .63, p.z - z * radius)
  camera.lookAt(p.x + z * pan, p.y + focus, p.z + x * pan)
  camera.fov = 2 * Math.atan(lens) * 180 / Math.PI
  camera.updateProjectionMatrix()
}

// Frame the vehicle over the matching shoulder, then clear the rear camera
// of its path as the board draws alongside. The coupe travels toward us.
function passBy(a, swing) {
  for (const p of passes) {
    if (p.x == null) continue
    const gap = p.start + offset(a, p) - a.s
    if (gap < -6 || gap > 84) continue
    const weight = smooth((84 - gap) / 43) * smooth((gap + 6) / 18)
    return mix(swing, Math.sign(p.x) * (.32 - .17 * a.slide) + .07 * a.lean, weight)
  }
  return swing
}

// Follow the path of travel, independent of truck roll and deck yaw. Fit the
// rear wheels to a stable screen height even as speed opens up the lens.
export function chaseCamera() {
  let yaw, bank, pitch, height, look, back, lens, slide
  return function follow(camera, a, dt, touch, cut = false, grid = 0) {
    const ease = (v, goal, rate) => cut || v === undefined ? goal : mix(v, goal, 1 - Math.exp(-dt * rate))
    const r = road(a.s)
    const portrait = clamp((1.42 - camera.aspect) * 1.22)
    const pace = smooth((a.speed - 13) / 21)
    const ahead = r.heading + a.angle
    const wide = smooth((camera.aspect - .89) / .86)
    const exit = road(a.s + .86 * a.speed)
    const curve = exit.heading - r.heading
    // Ease down along the rail on a held slide. Lift the eye sooner on
    // recovery so the counterbalancing arm can clear the top of the frame.
    slide = ease(slide, smooth(a.slide), a.slide > slide ? 5.2 : 10)
    const open = smooth((exit.grade - .16) / .123)
    // Swing inside the bend so the road ahead clears the rider's outline.
    // Keep a small over-the-shoulder offset on a straight.
    const shoulder = .235 * (1 - a.lean ** 2) + .245 * a.lean
    const swing = passBy(a, mix(clamp(shoulder + .77 * curve, -.39, .44), .28 * curve, slide))
    back = ease(back, 2.32 + portrait * 1.58 - .305 * slide + .31 * open * a.tuck + grid * 1.35, 5)

    // Place the eye behind the actual velocity vector. A small delay in
    // the boom lets the rider cut across the frame on a change of edge.
    yaw = ease(yaw, ahead - swing * wide * (1 - grid), 5.2)
    look = ease(look, ahead + .23 * curve * wide, 7)
    bank = ease(bank, -.06 * a.lean - .19 * r.bank, 4.8)
    const boom = mix(1.21 - .24 * a.tuck - .068 * pace, .79, slide)
    height = ease(height, boom + portrait * .89 + grid * .67 + .18 * open * a.tuck, 7)
    const lane = a.x * (1 - .54 * grid)
    const shift = lane - Math.sin(yaw - r.heading) * back - .5 * r.curve * back ** 2
    const ground = road(a.s - back)
    camera.position.copy(ground.at(clamp(shift, -4.87, 4.87))).addScaledVector(up, height)

    lens = ease(lens, 52.5 + 6.2 * pace + 6.8 * a.tuck + portrait * 21, 4.1)
    const down = touch ? mix(.58, .415, portrait) : .63 - .065 * (1 - pace)
    const target = r.at(lane + .21 * a.slide * a.slideSide)
    const bearing = Math.atan2(target.x - camera.position.x, camera.position.z - target.z)
    const azimuth = mix(look, bearing, portrait)
    const depth = Math.hypot(target.x - camera.position.x, target.z - camera.position.z) * Math.cos(bearing - azimuth)
    const aim = Math.atan2(camera.position.y - target.y - .032, depth) - Math.atan(down * Math.tan(lens * Math.PI / 360))
    pitch = ease(pitch, aim + bank * Math.sin(bearing - azimuth), 19)
    camera.rotation.set(-pitch, -azimuth, bank, 'YXZ')
    camera.fov = lens
    camera.updateProjectionMatrix()
    if (!cut && a.shoulder) camera.position.y += .017 * Math.sin(a.time * 68) * a.shoulder
  }
}
