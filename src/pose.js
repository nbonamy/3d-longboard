import { createRig, solveTwoBoneIK } from '@nbonamy/3d'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { road, surface, smooth, mix } from './road.js'

const V = (...xyz) => new Vector3(...xyz)
const Q = (x, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'ZXY'))
const frame = (x, y, z) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
const pos = bone => bone.getWorldPosition(V())
const transform = (p, q, x, y, z) => V(x, y, z).applyQuaternion(q).add(p)

export const SOLE = .091, WHEEL = .041, TRUCK = .113, BASE = .363, DECK = .11
export const PUCK = [0, -.048, -.054]
export const THIGH = .431, SHIN = .427, ARM = .325, FOREARM = .295
export const SIDES = [-1, 1]

function joints() {
  const list = [
    { name: 'deck' }, { name: 'pelvis' },
    { name: 'torso', parent: 'pelvis', position: [0, .118, 0] },
    { name: 'head', parent: 'torso', position: [0, .488, -.041] },
  ]
  for (const i of SIDES) {
    list.push(
      { name: 'truck' + i },
      { name: 'thigh' + i, parent: 'pelvis', position: [.095 * i, 0, 0] },
      { name: 'shin' + i, parent: 'thigh' + i, position: [0, -THIGH, 0] },
      { name: 'knee' + i, parent: 'thigh' + i, position: [0, -THIGH, 0] },
      { name: 'foot' + i, parent: 'shin' + i, position: [0, -SHIN, 0] },
      { name: 'arm' + i, parent: 'torso', position: [.201 * i, .369, 0] },
      { name: 'forearm' + i, parent: 'arm' + i, position: [0, -ARM, 0] },
      { name: 'elbow' + i, parent: 'arm' + i, position: [0, -ARM, 0] },
      { name: 'hand' + i, parent: 'forearm' + i, position: [0, -FOREARM, 0] },
    )
  }
  return list
}

// Both hanger pivots track the actual road, independently of deck roll.
function carriage(bone, state, side, slide) {
  const r = road(state.s)
  const center = r.at(state.x)
  const yaw = r.heading + state.angle
  const forward = V(Math.sin(yaw), 0, -Math.cos(yaw))
  const { up } = surface(center, state.s)
  const right = V().crossVectors(forward, up).normalize()
  const ride = frame(right, up, V().crossVectors(right, up))
  const twist = state.slip + state.lean * (1 - slide) * .045
  const roll = mix(.162 * state.lean, side * .095, slide)
  const platform = ride.clone().multiply(Q(0, -twist))
  const contacts = []
  for (const axle of SIDES) {
    const truck = bone('truck' + axle)
    const hub = transform(center, platform, 0, 0, axle * BASE)
    const steer = platform.clone().multiply(Q(0, axle * roll * .64))
    const [left, right] = SIDES.map(sign => {
      const p = transform(hub, steer, sign * TRUCK, 0, 0)
      p.y = surface(p, state.s).y
      return p
    })
    const x = V().subVectors(right, left).normalize()
    const z = V().crossVectors(x, up).normalize()
    const y = V().crossVectors(z, x)
    const contact = V().lerpVectors(left, right, .5)
    truck.position.copy(contact).addScaledVector(y, WHEEL)
    truck.quaternion.copy(frame(x, y, z))
    contacts.push(contact)
  }
  const back = V().subVectors(contacts[1], contacts[0]).normalize()
  const across = V().crossVectors(up, back).normalize()
  const normal = V().crossVectors(back, across)
  const deck = bone('deck')
  const base = V().lerpVectors(...contacts, .5)
  deck.position.copy(base).addScaledVector(normal, DECK)
  const level = frame(across, normal, back)
  deck.quaternion.copy(level).multiply(Q(0, 0, -roll))
  return { base, level, deck, ride }
}

function orient(bone, rotation) {
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion())).invert().multiply(rotation)
}

export function poseRider() {
  const rig = createRig(joints())
  const { bone } = rig
  function solve(i, names, target, pole, rotation) {
    const [root, mid, end, fold] = names.map(name => bone(name + i))
    // Preserve the bind twist at the start of every reach. The extra joint
    // at the fold rounds the fabric through a deep knee/elbow bend.
    root.quaternion.identity()
    mid.quaternion.identity()
    solveTwoBoneIK(root, mid, end, target, pole)
    // Keep the hinge axis in the plane selected by the pole. Otherwise
    // reaching across the torso can twist the sleeve around a straight arm.
    const upper = pos(root).sub(pos(mid)).normalize()
    const lower = pos(mid).sub(pos(end)).normalize()
    const axis = V().crossVectors(upper, lower).normalize()
    if (names[0] === 'thigh') axis.negate()
    orient(root, frame(axis, upper, V().crossVectors(axis, upper)))
    orient(mid, frame(axis, lower, V().crossVectors(axis, lower)))
    fold.quaternion.identity().slerp(mid.quaternion, .5)
    orient(end, rotation)
  }

  function pose(a) {
    const slide = smooth(a.slide / .9), side = a.slideSide
    const tuck = smooth(Math.min(a.tuck, 1 - a.slide / .9)), lean = a.lean * (1 - slide)
    const board = carriage(bone, a, side, slide)
    const { deck, ride } = board
    const toe = side > 0 ? slide : 0
    // Load the inside arm progressively and lift the free hand to balance
    // the carve. The road solve below runs again after this weight shift.
    const load = slide * (.82 * a.lean * side + .18 * Math.sin(a.time * 3.8))
    const onDeck = (x, y, z) => transform(deck.position, deck.quaternion, x, y, z)
    const hip = bone('pelvis')
    const sway = .01 * Math.sin(a.time * 2.45) + .004 * Math.sin(a.time * 6.7)
    // Let the legs carry the turn. The hips cross the rail before the
    // shoulder drops, while the ankles stay fixed in board space.
    const edge = lean * (1 - .55 * tuck)
    const across = -.095 - .105 * tuck + .38 * edge + .045 * edge ** 2
    const height = mix(.777 - .204 * tuck - .026 * edge ** 2 + sway, .347, slide) - .043 * load
    hip.position.copy(onDeck(mix(across, -.197, slide) + .156 * toe, height,
      .03 + .026 * tuck - .083 * slide + .078 * toe + .054 * load))
    hip.quaternion.copy(deck.quaternion).multiply(Q(-.16 - .17 * tuck, -1.02 + .12 * tuck - .14 * slide,
      -.27 * edge - .16 * slide * side - .39 * toe))
    const pitch = -.42 - .89 * tuck + .17 * edge ** 2 + .14 * slide + .25 * toe + .6 * sway - .107 * load
    const roll = -.69 * edge - (1.148 * slide + .075 * load) * side - .032 * toe
    const yaw = -.28 + .24 * tuck + .23 * edge ** 2 + .15 * slide - .385 * toe - .103 * load * side
    const torso = ride.clone().multiply(Q(pitch, yaw, roll))
    orient(bone('torso'), torso)
    const look = road(a.s + a.speed * .63).heading - road(a.s).heading
    orient(bone('head'), ride.clone().multiply(Q(-.12 - .12 * tuck + .18 * toe, -look - .13 * a.steer, roll * .46)))

    for (const i of SIDES) {
      // Left foot leads, rear shoe is nearly perpendicular to the rail.
      const front = i < 0
      const ankle = onDeck(front ? -.032 : -.038, SOLE, front ? -.237 : .268)
      const knee = onDeck((front ? .46 : .68) - .24 * tuck + .49 * edge,
        .36, front ? -.89 - .18 * toe : -.074 - .02 * tuck)
      solve(i, ['thigh', 'shin', 'foot', 'knee'], ankle, knee,
        deck.quaternion.clone().multiply(Q(0, front ? -.66 : -1.13)))

      const shoulder = pos(bone('arm' + i))
      const reach = (x, y, z) => transform(shoulder, ride, x * i, y, z)
      // Swing in an arc so the outside elbow stays open as the hand
      // rises past shoulder height. The other glove hangs below the knee.
      const outside = Math.max(0, -lean * i), inside = Math.max(0, lean * i)
      const swing = .42 + outside * (1.84 - 1.15 * tuck) - .31 * inside + sway * 3
      const wrist = reach(.584 * Math.sin(swing), -.584 * Math.cos(swing),
        .14 * i + .068 * inside - .043 * outside)
      wrist.lerp(reach(-.138, .071 + .025 * i, .466 + .017 * i), tuck)
      wrist.addScaledVector(V(i, 0, .35).applyQuaternion(ride), .31 * tuck * (1 - tuck))
      // Flare the elbows before folding the hands behind the back. This
      // keeps the pole away from the reach axis along the entire arc.
      const elbow = reach(.27 - .12 * outside, .33 + .32 * outside, .56 - .12 * outside)
        .lerp(reach(.74, .57, -.15), tuck).lerp(reach(.53, -.085, .28), tuck ** 5)
      // Unfold fingers through the same arc on entry and recovery. Chaining
      // shortest-path slerps can change hemispheres halfway through a blend.
      const free = 1 - tuck - slide
      const glove = ride.clone().multiply(Q(
        -1.16 * free - .13 * tuck - (i === side ? 0 : .64 * slide),
        -i * (.54 * free + 3.73 * tuck + (i === side ? 1.71 : 2.05) * slide),
        i * (1.41 * outside - .16) * free))
      // Rotate the palm inward around the length of the fingers without
      // changing where they point. Unroll the wrist before planting.
      glove.multiply(Q(0, 0, -i * 1.39 * free))
      if (i === side) {
        // Solve for the wrist from the puck, including its thickness and the
        // offset along the palm. The sole of the puck sits flush to the bank.
        const palm = reach(.342 + .089 * load, -.52, .032 + .061 * load)
        const floor = surface(palm, a.s)
        palm.y = floor.y
        const fingers = V(i, 0, .14).applyQuaternion(ride)
        const across = V().crossVectors(fingers, floor.up).normalize()
        const flat = frame(across, floor.up, V().crossVectors(across, floor.up))
        const goal = palm.clone().sub(V(...PUCK).applyQuaternion(flat))
        wrist.lerp(reach(.22, -.46, .05), slide)
        wrist.lerp(goal, smooth((slide - .77) / .23))
        glove.slerp(flat, smooth((slide - .50) / .50))
        // During the blend the puck can still be on a different triangle
        // from the plant point, especially when crossing the bank transition.
        if (slide > .55 && slide < 1) {
          const puck = V(...PUCK).applyQuaternion(glove).add(wrist)
          wrist.y += Math.max(0, surface(puck, a.s).y - puck.y)
        }
        elbow.lerp(reach(.24, -.16, .6), slide)
      } else {
        wrist.lerp(reach(.532 - .079 * load ** 2, -.089 + .259 * load, .211 - .061 * load), slide)
        elbow.lerp(reach(.23, .25, .5), slide * slide)
      }
      wrist.sub(shoulder).clampLength(.15, ARM + FOREARM - .009).add(shoulder)
      solve(i, ['arm', 'forearm', 'hand', 'elbow'], wrist, elbow, glove)
    }
    rig.root.updateMatrixWorld(true)
    return board
  }
  return { rig, bone, pose }
}
