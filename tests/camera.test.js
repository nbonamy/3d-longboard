import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { chaseCamera, opening, cover, runout, finishCamera } from '../src/camera.js'
import { step, run, STEP } from '../src/run.js'
import { poseRider, PUCK } from '../src/pose.js'
import { line } from './line.js'
import { LENGTH, END, road } from '../src/road.js'
import { offset, passes } from '../src/passes.js'

test('opening shot clears the title and keeps the slide in frame as it slows', () => {
  const rider = poseRider()
  for (const aspect of [390 / 844, 1, 1.15, 4 / 3, 16 / 9, 21 / 9]) {
    const camera = new PerspectiveCamera(60, aspect, .08, 2700)
    let previous = 0
    for (let seconds = 0; seconds < 70; seconds += .5) {
      const a = { ...run(), ...opening(seconds) }
      assert.ok(a.s > previous && a.s < 1500)
      previous = a.s
      cover(camera, rider.pose(a), a, seconds)
      camera.updateMatrixWorld()
      const point = (name, ...xyz) => new Vector3(...xyz).applyMatrix4(rider.bone(name).matrixWorld).project(camera)
      const hand = point('hand-1', 0, 0, -.17)
      const tail = point('deck', 0, 0, .506)
      const top = point('head', 0, .26, 0)
      assert.ok(Math.max(Math.abs(hand.x), tail.x, -tail.y, top.y) < .94)
      if (aspect > 1) {
        assert.ok(hand.x > -.09 && top.x > .07)
      } else {
        assert.ok(tail.x - hand.x > 1.13 && top.y < .28 && tail.y > -.54)
      }
    }
  }
})

test('the finish shot rides out past the line without advancing the result', () => {
  const rider = poseRider()
  for (const aspect of [390 / 844, 1, 4 / 3, 16 / 9]) for (const side of [-1, 0, 1]) {
    const camera = new PerspectiveCamera(60, aspect, .08, 2700)
    const state = Object.freeze({ ...run(), status: 'finish', s: LENGTH, time: 70, x: 4 * side,
      slide: Math.abs(side), slideSide: side, slip: .78 * side, tuck: +!side })
    let s = LENGTH
    for (let t = 0; t <= 6; t += .1) {
      const a = runout(state, t)
      assert.ok(a.s >= s && a.s < END)
      s = a.s
      finishCamera(camera, rider.pose(a), a)
      camera.updateMatrixWorld()
      const project = (part, y) => new Vector3(0, y, 0).applyMatrix4(rider.bone(part).matrixWorld).project(camera)
      const helmet = project('head', .26), tail = project('truck1', -.041)
      assert.ok(Math.max(Math.abs(helmet.x), helmet.y, Math.abs(tail.x), -tail.y) < .96)
      if (aspect > 1) assert.ok(helmet.x > 0 && tail.x > 0)
    }
    assert.ok(s > LENGTH + 12)
    assert.deepEqual(runout(state, 6), runout(state, 60))
  }
})

test('vehicles stay in view past the shoulders on the approach', () => {
  const camera = new PerspectiveCamera(60, 16/9, .08, 2500)
  const rider = poseRider(), chase = chaseCamera(), a = run()
  const seen = new Set()
  let input
  for (let n = 0; a.status === 'riding' && n < 18000; n++) {
    if (!(n % 12)) input = line(a)
    step(a, input)
    if (n % 2) continue
    chase(camera, a, STEP * 2, false)
    for (const p of passes) {
      const front = p.start + offset(a, p)
      if (!p.x || front - a.s < 6 || front - a.s > 30) continue
      camera.updateMatrixWorld()
      rider.pose(a)
      const vehicle = road(front).at(p.x, 1).project(camera)
      assert.ok(Math.abs(vehicle.x) < .85)
      for (const name of ['head', 'arm1', 'arm-1']) {
        const shoulder = new Vector3().setFromMatrixPosition(rider.bone(name).matrixWorld).project(camera)
        assert.ok((vehicle.x - shoulder.x) * Math.sign(p.x) > .09, p.kind + ' at ' + a.s)
      }
      seen.add(p)
    }
  }
  assert.equal(seen.size, 4)
})

test('desktop chase frames the whole lean and leaves a sightline through the bend', () => {
  const rider = poseRider()
  for (const side of [-1, 1]) {
    const camera = new PerspectiveCamera(60, 16/9, .08, 2500)
    const a = { ...run(), s: side > 0 ? 93 : 220, speed: 28, lean: side, steer: side }
    chaseCamera()(camera, a, STEP, false, true)
    camera.updateMatrixWorld()
    rider.pose(a)
    const project = (name, ...xyz) => new Vector3(...xyz).applyMatrix4(rider.bone(name).matrixWorld).project(camera)
    const wheel = project('truck1', 0, -.041, 0), head = project('head', 0, .26, 0)
    assert.ok(head.y - wheel.y > 1.07)
    assert.ok(wheel.x * side < -.21 && Math.abs(head.x) < .25)
    for (const i of [-1, 1]) {
      const hand = project('hand' + i, 0, 0, -.17)
      assert.ok(Math.abs(hand.x) < .87 && Math.abs(hand.y) < .91)
    }
  }
})

test('chase holds rider, wheels and planted glove in frame on desktop and phones', t => {
  const rider = poseRider()
  for (const [w, h, touch] of [[1440, 900, false], [1024, 900, false], [844, 390, true], [375, 812, true]]) {
    const camera = new PerspectiveCamera(60, w/h, .08, 2500)
    const a = run(), chase = chaseCamera()
    let x = 0, y = 0, jump = 0, input
    for (let n = 0; a.status === 'riding' && n < 18000; n++) {
      if (!(n % 12)) input = line(a)
      step(a, input)
      if (n % 2) continue
      const previous = camera.quaternion.clone()
      chase(camera, a, STEP * 2, touch)
      if (n) jump = Math.max(jump, previous.angleTo(camera.quaternion))
      camera.updateMatrixWorld()
      rider.pose(a)
      const points = [['head', 0, .26, 0], ['truck1', .12, -.04, 0], ['truck1', -.12, -.04, 0],
        ['hand1', 0, 0, -.17], ['hand-1', 0, 0, -.17]]
      if (a.slideSide) points.push(['hand' + a.slideSide, ...PUCK])
      for (const [bone, ...xyz] of points) {
        const pos = new Vector3(...xyz).applyMatrix4(rider.bone(bone).matrixWorld).project(camera)
        x = Math.max(x, Math.abs(pos.x))
        y = Math.max(y, Math.abs(pos.y))
      }
    }
    t.diagnostic(JSON.stringify({w, h, x, y, degrees: jump * 180/Math.PI}))
    assert.equal(a.status, 'finish')
    assert.ok(x < .96 && y < .93)
    assert.ok(jump < .047)
  }
})

test('a hard carve into a slide keeps both gloves inside a narrow phone', t => {
  const rider = poseRider()
  let worst = 0, at
  for (const s of [0, 670, 692, 1358]) for (const side of [-1, 1]) {
    const camera = new PerspectiveCamera(60, 360 / 800, .08, 2500)
    const a = { ...run(), s, speed: s ? 18 : 11 }
    const chase = chaseCamera()
    for (let i = 0; i < 145 && a.status === 'riding'; i++) {
      const input = { steer: side, slide: i > 18 && i < 101 }
      step(a, input)
      step(a, input)
      chase(camera, a, STEP * 2, true)
      camera.updateMatrixWorld()
      rider.pose(a)
      for (const j of [-1, 1]) {
        const pos = new Vector3(0, -.02, -.174).applyMatrix4(rider.bone('hand' + j).matrixWorld).project(camera)
        if (Math.abs(pos.x) > worst) {
          worst = Math.abs(pos.x)
          at = { s: a.s, side, x: a.x, slide: a.slide, i, j }
        }
      }
    }
  }
  t.diagnostic(JSON.stringify({worst, at}))
  assert.ok(worst < .93)
})
