import test from 'node:test'
import assert from 'node:assert/strict'
import { line } from './line.js'
import { Vector3, Quaternion } from 'three'
import { run, step, STEP } from '../src/run.js'
import { passes } from '../src/passes.js'
import { poseRider, SOLE, WHEEL, TRUCK, PUCK } from '../src/pose.js'
import { ridingKit } from '../src/kit.js'
import { LENGTH, surface } from '../src/road.js'

const point = (bone, ...xyz) => new Vector3(...xyz).applyMatrix4(bone.matrixWorld)

test('a loaded carve carries the hips inside the turn and counterbalances with the outside arm', () => {
  const { pose, bone } = poseRider()
  for (const sign of [-1, 1]) {
    const { base, ride } = pose({ ...run(), s: 208, lean: sign, steer: sign })
    const inverse = ride.clone().invert()
    const local = name => point(bone(name)).sub(base).applyQuaternion(inverse)
    const hips = local('pelvis'), helmet = local('head')
    assert.ok(hips.x * sign > .34 && helmet.x * sign > .69)
    const outside = local('hand' + -sign), inside = local('hand' + sign)
    assert.ok(outside.y > helmet.y && inside.y < hips.y)
    assert.ok((inside.x - outside.x) * sign > .78)
    for (const i of [-1, 1]) {
      const heel = point(bone('foot' + i), 0, -SOLE, 0)
      assert.ok(Math.abs(bone('deck').worldToLocal(heel).y) < .00001)
    }
  }
})

test('the raised arm folds smoothly through a tuck, slide and change of edge', () => {
  const { pose, bone } = poseRider()
  for (const side of [-1, 1]) {
    const a = { ...run(), s: 16, angle: -.27 * side, lean: side, steer: side }
    const joints = ['arm', 'forearm', 'hand'].map(name => bone(name + -side))
    const rotations = joints.map(() => new Quaternion())
    for (let tick = 0; tick < 170; tick++) {
      if (tick) step(a, { steer: tick < 110 ? side : -side, tuck: tick < 57, slide: tick >= 57 && tick < 104 })
      pose(a)
      joints.forEach((joint, i) => {
        const q = joint.getWorldQuaternion(new Quaternion())
        if (tick) assert.ok(q.angleTo(rotations[i]) < Math.PI / 18, joint.name + ' on tick ' + tick)
        rotations[i].copy(q)
      })
    }
    assert.equal(a.penalty, 0)
  }
})

test('both soles, inside puck and all four wheels stay planted through either slide', t => {
  const { pose, bone } = poseRider()
  let sole = 0, puck = 0, wheel = 0
  for (const sign of [-1, 1]) for (let i = 0; i <= 420; i++) {
    const s = i * LENGTH / 420
    const a = { ...run(), s, x: Math.sin(s * .063) * 4.8, lean: Math.cos(s * .03),
      angle: Math.sin(s * .047) * .32, slideSide: sign, slide: 1, slip: sign * (.77 + .18 * Math.sin(s * .073)) }
    pose(a)
    for (const side of [-1, 1]) {
      const foot = bone('foot' + side)
      const deck = bone('deck').matrixWorld.clone().invert()
      for (const z of [-.14, 0, .04]) {
        const boot = point(foot, 0, -SOLE, z).applyMatrix4(deck)
        sole = Math.max(sole, Math.abs(boot.y))
        assert.ok(Math.abs(boot.x) <= .13 && Math.abs(boot.z) < .44)
      }
      for (const x of [-TRUCK, TRUCK]) {
        const p = point(bone('truck' + side), x, -WHEEL, 0)
        wheel = Math.max(wheel, Math.abs(surface(p, s).y - p.y))
      }
    }
    const p = point(bone('hand' + sign), ...PUCK)
    puck = Math.max(puck, Math.abs(p.y - surface(p, s).y))
    const offset = bone('deck').getWorldPosition(new Vector3()).distanceTo(p)
    assert.ok(offset > .67 && offset < 1.25, offset)
  }
  t.diagnostic('Max gaps in mm ' + JSON.stringify({ sole: sole * 1e3, wheel: wheel * 1e3, puck: puck * 1e3 }))
  assert.ok(sole < .00001 && wheel < .001 && puck < .0001)
})

test('loading a long drift lowers the hips and opens the free arm with the puck still planted', () => {
  const { pose, bone } = poseRider()
  for (const side of [-1, 1]) {
    const height = load => {
      const a = { ...run(), s: 710, slide: 1, slideSide: side, lean: side * load, slip: side * (.68 + .155 * load) }
      const { base, ride } = pose(a)
      const inv = ride.invert()
      const local = name => point(bone(name)).sub(base).applyQuaternion(inv)
      const p = point(bone('hand' + side), ...PUCK)
      assert.ok(Math.abs(surface(p, a.s).y - p.y) < .0001)
      return { seat: local('pelvis').y, hand: local('hand' + -side).y }
    }
    const out = height(-1), into = height(1)
    assert.ok(out.seat - into.seat > .055)
    assert.ok(into.hand - out.hand > .26)
  }
})

test('no foot leaves the deck or puck digs into the road as the athlete changes posture', () => {
  const { pose, bone } = poseRider()
  for (const sign of [-1, 1]) for (let i = 0; i <= 90; i++) {
    const k = i / 90
    const a = { ...run(), s: 680 + i, x: sign * 2, angle: -.28, lean: sign * .9,
      tuck: (1 - k) ** 2, slide: k, slideSide: sign, slip: sign * k * .95 }
    pose(a)
    for (const side of [-1, 1]) {
      const boot = point(bone('foot' + side), 0, -SOLE, 0)
      const local = bone('deck').worldToLocal(boot)
      assert.ok(Math.abs(local.y) < .00001)
      const p = point(bone('hand' + side), ...PUCK)
      assert.ok(p.y - surface(p, a.s).y > -.0001)
    }
  }
})

test('all world-space rotations stay continuous during a full keyboard run', t => {
  const { pose, rig } = poseRider()
  const a = run()
  const prev = new Map()
  let input, worst = 0, event
  for (let n = 0; a.status === 'riding' && a.time < 140; n++) {
    if (n % Math.round(.1 / STEP) === 0) input = line(a)
    step(a, input)
    pose(a)
    for (const joint of rig.skeleton.bones) {
      const q = new Quaternion().setFromRotationMatrix(joint.matrixWorld)
      if (prev.has(joint)) {
        const angle = q.angleTo(prev.get(joint)) * 180 / Math.PI
        if (angle > worst) {
          worst = angle
          event = joint.name + ' at ' + a.time.toFixed(3) + ' s'
        }
      }
      prev.set(joint, q)
    }
  }
  t.diagnostic('Largest rotation ' + worst.toFixed(2) + '° per tick, ' + event)
  assert.equal(a.status, 'finish')
  assert.ok(worst < 10)
})

test('returning to the road preserves a tuck or planted slide through impact', () => {
  const { pose, rig, bone } = poseRider()
  const van = passes.at(-1)
  for (const side of [-1, 0, 1]) {
    const a = { ...run(), s: van.start - .75, x: van.x, tuck: side ? 0 : 1,
      slide: side ? 1 : 0, slideSide: side }
    const input = { tuck: !side, slide: !!side }
    step(a, input)
    assert.equal(a.penalty, 0)
    pose(a)
    const before = rig.skeleton.bones.map(b => b.getWorldQuaternion(new Quaternion()))
    step(a, input)
    assert.equal(a.hit, 'van')
    pose(a)
    rig.skeleton.bones.forEach((b, i) => {
      const degrees = before[i].angleTo(b.getWorldQuaternion(new Quaternion())) * 180 / Math.PI
      assert.ok(degrees < 10, b.name + ' jumped ' + degrees + '°')
    })
    if (side) {
      const puck = point(bone('hand' + side), ...PUCK)
      assert.ok(Math.abs(surface(puck, a.s).y - puck.y) < .0001)
    }
  }
})

test('the skinned shoe soles, wheels and pucks make contact at the mesh surface', t => {
  const { rig, bone, pose } = poseRider()
  const kit = new Map(ridingKit(rig).map(mesh => [mesh.name, mesh]))
  function lowest(name, height) {
    const mesh = kit.get(name)
    const attr = mesh.geometry.attributes.position
    const p = new Vector3()
    let min = Infinity
    for (let i = 0; i < attr.count; i++) {
      mesh.applyBoneTransform(i, p.fromBufferAttribute(attr, i))
      min = Math.min(min, height(p))
    }
    return min
  }
  let worst = 0
  for (const side of [-1, 1]) for (const s of [0, 180, 680, 693, 1104, 1358, 1510]) {
    pose({ ...run(), s, x: -3 * side, lean: .8 * side, slide: 1, slideSide: side, slip: .95 * side })
    const ground = p => p.y - surface(p, s).y
    const gap = lowest('hand' + side, ground)
    const deck = bone('deck').matrixWorld.clone().invert()
    for (const i of [-1, 1]) {
      const heel = lowest('foot' + i, p => {
        p.applyMatrix4(deck)
        return Math.abs(p.x) < .11 && Math.abs(p.z) < .29 ? p.y : Infinity
      })
      const tire = lowest('truck' + i, ground)
      worst = Math.max(worst, Math.abs(heel), Math.abs(tire), Math.abs(gap))
    }
  }
  t.diagnostic('Largest mesh offset ' + (worst * 1000).toFixed(3) + ' mm')
  assert.ok(worst < .001)
})

test('both arms stay continuous when a partial tuck goes straight into a slide', t => {
  const { pose, bone } = poseRider()
  let worst = 0
  for (const side of [-1, 1]) {
    // At tick 11 the tuck crosses .63 as the slide comes through .26.
    // Reproduce that blend even if the course or test rider changes.
    const a = { ...run(), s: 483.5, x: -1.65, speed: 27, tuck: .85 }
    const previous = new Map()
    for (let tick = 0; tick <= 42; tick++) {
      if (tick) step(a, { steer: side, slide: true })
      pose(a)
      for (const name of ['arm', 'forearm', 'hand']) for (const i of [-1, 1]) {
        const joint = bone(name + i)
        const q = joint.getWorldQuaternion(new Quaternion())
        if (tick) worst = Math.max(worst, q.angleTo(previous.get(joint)) * 180 / Math.PI)
        previous.set(joint, q)
      }
    }
    assert.equal(a.slide, 1)
    assert.equal(a.slideSide, side)
    const puck = point(bone('hand' + side), ...PUCK)
    assert.ok(Math.abs(surface(puck, a.s).y - puck.y) < .0001)
  }
  t.diagnostic('Largest arm or glove change ' + worst.toFixed(2) + '° per tick')
  assert.ok(worst < 10)
})
