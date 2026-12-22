import test from 'node:test'
import assert from 'node:assert/strict'
import { road } from '../src/road.js'
import { run, step, STEP } from '../src/run.js'

function after(a, seconds, input) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(a, input)
  return a
}

test('launch into the first right at speed, and miss it without steering', () => {
  for (const tuck of [false, true]) {
    const a = after(run(), 2, { tuck })
    assert.ok(a.s > 46, 'launch at least 83 km/h')
    if (tuck) assert.ok(a.speed * 3.6 > 94)
    while (a.status === 'riding' && !a.penalty && a.time < 6) step(a, { tuck })
    assert.equal(a.status, 'riding')
    assert.equal(a.hit, 'edge')
    assert.equal(a.penalty, 2)
    assert.ok(a.s > 70 && a.s < 115, JSON.stringify(a))
    const entry = a.s
    after(a, .6, { tuck })
    assert.ok(a.s > entry + 10)
    assert.equal(a.penalty, 2)
  }
})

test('releasing a carve keeps the new heading, countersteering changes it', () => {
  for (const steer of [1,-1]) {
    const a = after(run(), .38, { steer })
    after(a, .28)
    const heading = road(a.s).heading + a.angle
    assert.ok(a.angle * steer > .068)
    after(a, .57)
    assert.ok(Math.abs(heading - road(a.s).heading - a.angle) < .007)
    after(a, .51, { steer: -steer })
    assert.ok(steer * a.angle < .025)
  }
})

test('a tucked rider accelerates out of a slide and can carve across the whole road', () => {
  const a = after({ ...run(), x: -3.4 }, .78, { steer: 1 })
  after(a, .76, { steer: -1 })
  assert.ok(a.x > 1.1 && a.x < 4.3)
  assert.ok(Math.abs(a.angle) < .08)
  const upright = after({ ...run(), speed: 30 }, 1.5)
  const tuck = after({ ...run(), speed: 30 }, 1.5, { tuck: true })
  assert.ok(tuck.speed > upright.speed + 1.55)
  const exit = after({ ...run(), speed: 18 }, 2, { tuck: true })
  assert.ok(exit.speed > 21)
})

test('loading a slide increases deck yaw and scrub, then the wheels progressively hook up', () => {
  const coast = after(run(), .58, { slide: true })
  const load = after(run(), .58, { slide: true, steer: 1 })
  assert.ok(load.slip > coast.slip && coast.slip > .5)
  assert.ok(coast.speed - load.speed > .28)
  assert.ok(load.speed > run().speed - 2 && load.speed < run().speed - 1)
  after(load, .11)
  assert.ok(load.slip > 0 && load.slip < coast.slip)
  after(load, .35)
  assert.equal(load.slip, 0)
})

test('a brief speed check trims pace without killing the run', () => {
  const a = after(run(), 1, { slide: true })
  assert.ok(a.speed > 21 && a.speed < 23.8, a.speed * 3.6 + ' km/h')
  const before = a.speed
  after(a, .5)
  assert.ok(a.slide < .01)
  assert.ok(before - a.speed < 1)
})
