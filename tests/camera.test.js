import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { chaseCamera } from '../src/camera.js'
import { step, run, STEP } from '../src/run.js'
import { poseRider, PUCK } from '../src/pose.js'
import { line } from './line.js'

test('chase holds rider, wheels and planted glove in frame on desktop and phones', t => {
  const rider = poseRider()
  for (const [w, h, touch] of [[1440, 900, false], [844, 390, true], [375, 812, true]]) {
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
      const points = [['head', 0, .26, 0], ['truck1', .12, -.04, 0], ['truck1', -.12, -.04, 0]]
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
