import { Vector3 } from 'three'
import { road, clamp, mix, smooth } from './road.js'
import { PUCK, SIDES, WHEEL, TRUCK } from './pose.js'

const up = new Vector3(0, 1, 0)
const local = new Vector3()

export function contacts(scene, rider, board, state) {
  const { base, level } = board
  const matrices = scene.uniforms.groundTransforms.value
  matrices[0].makeRotationFromQuaternion(level).setPosition(base)
  const palm = rider.bone('hand' + (state.slideSide || 1))
  matrices[1].copy(palm.matrixWorld).setPosition(local.set(...PUCK).applyMatrix4(palm.matrixWorld))
  let k = 2
  for (const i of SIDES) for (const j of SIDES) {
    const axle = rider.bone('truck' + i)
    matrices[k++].copy(axle.matrixWorld).setPosition(local.set(TRUCK * j, -WHEEL, 0).applyMatrix4(axle.matrixWorld))
  }
}

export function cover(camera, board, a, seconds) {
  const r = road(a.s)
  const place = (x, y, back) => board.base.clone().addScaledVector(r.right, x)
    .addScaledVector(r.up, y).addScaledVector(r.forward, -back)
  const aspect = camera.aspect
  const portrait = aspect <= 1
  const drift = Math.sin(seconds * .31)
  if (portrait) {
    camera.position.copy(place(.02 + drift * .073, 1.27, 3.21 + .12 * drift))
    camera.lookAt(place(-.15, 1.52 - 1.62 * clamp((aspect - .5) * 2), -4.7))
    camera.fov = Math.max(55, 2 * Math.atan(.576 / aspect) * 180 / Math.PI)
  } else {
    const size = clamp(1.74 / aspect, .98, 1.74)
    camera.position.copy(place(.145 + .085 * drift, .72 * size, 2.45 * size + .068 * drift))
    const pan = 1.37 * Math.min(aspect, 2.35) + .52 * clamp((1.7 - aspect) / .7)
    camera.lookAt(place(-pan, .035 * size, -3.58))
    camera.fov = 42
  }
  camera.updateProjectionMatrix()
}

// Follow the path of travel, independent of truck roll and deck yaw. Fit the
// rear wheels to a stable screen height even as speed opens up the lens.
export function chaseCamera() {
  let yaw, bank, pitch, height, look
  return function follow(camera, a, dt, touch, cut = false, grid = 0) {
    const ease = (v, goal, rate) => cut || v === undefined ? goal : mix(v, goal, 1 - Math.exp(-dt * rate))
    const r = road(a.s)
    const portrait = clamp((1.1 - camera.aspect) * 1.85)
    const pace = smooth((a.speed - 13) / 21)
    const ahead = r.heading + a.angle
    const back = 3.03 + portrait * .72 - a.tuck * .21 + .12 * pace + grid * .75

    // Place the eye behind the actual velocity vector. A small delay in
    // the boom lets the rider cut across the frame on a change of edge.
    yaw = ease(yaw, ahead, 11)
    look = ease(look, ahead + .105 * a.lean, 8)
    bank = ease(bank, -.052 * a.lean + .11 * r.bank, 5.5)
    height = ease(height, 1.96 - .49 * a.tuck - .57 * a.slide - .124 * pace + portrait * .33, 7.5)
    const lane = a.x * (1 - .54 * grid)
    const shift = lane - Math.sin(yaw - r.heading) * back - .5 * r.curve * back ** 2
    const ground = road(a.s - back)
    camera.position.copy(ground.at(clamp(shift, -4.87, 4.87))).addScaledVector(up, height)

    const fov = 57.5 + 10.8 * pace + 4.4 * a.tuck + portrait * 13.5
    const down = touch ? (portrait > .5 ? .415 : .585) : .691
    const target = r.at(lane + .21 * a.slide * a.slideSide)
    const aim = Math.atan((camera.position.y - target.y - .032) / back) - Math.atan(down * Math.tan(fov * Math.PI / 360))
    pitch = ease(pitch, aim, 10.5)
    const bearing = Math.atan2(target.x - camera.position.x, camera.position.z - target.z)
    camera.rotation.set(-pitch, -mix(look, bearing, portrait), bank, 'YXZ')
    camera.fov = fov
    camera.updateProjectionMatrix()
    if (!cut && a.shoulder) camera.position.y += .017 * Math.sin(a.time * 68) * a.shoulder
  }
}
