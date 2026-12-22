import test from 'node:test'
import assert from 'node:assert/strict'
import { run, step, retry } from '../src/run.js'
import { passes, clearance, offset } from '../src/passes.js'
import { WIDTH } from '../src/road.js'

test('each obstacle blocks a real line and leaves a rideable gap', () => {
  for (const p of passes) {
    const s = .5 * (p.start + p.end)
    let free = 0, width = 0, blocked = false
    for (let x = -WIDTH; x <= WIDTH; x += .05) {
      const a = { ...run(), s, x }
      step(a)
      if (a.status === 'out') {
        assert.equal(a.hit, p.kind)
        blocked = true
        free = 0
      } else {
        free += .05
        width = Math.max(width, free)
      }
    }
    assert.ok(blocked, 'no collision at ' + s)
    assert.ok(width >= 2.95, 'too narrow at ' + s)
  }
})

test('the centre line is blocked in both directions and a close pass is measured on exit', () => {
  for (const p of passes.filter(p => p.kind === 'works')) {
    const fail = { ...run(), s: p.start - 2 }
    const ride = { ...run(), s: p.start - 2, x: -p.side * 1.17 }
    for (let i = 0; i < 145; i++) {
      step(fail)
      step(ride)
    }
    assert.equal(fail.status, 'out')
    assert.equal(fail.hit, p.kind)
    assert.equal(ride.status, 'riding')
    assert.ok(ride.nearMiss && ride.nearMiss.gap > 0 && ride.nearMiss.gap < .65)
  }
})

test('bailouts never drop the player inside a hazard or on a blind approach', () => {
  for (let s = 90; s < 1640; s++) {
    const a = retry({ ...run(), s, time: 37, longest: 20, peak: 33 })
    assert.ok(a.s <= s - 36 && a.s > s - 215, 'retry at ' + s)
    assert.equal(a.status, 'riding')
    for (const p of passes) assert.ok(a.s < p.start + offset(a, p) - 26 || a.s > p.end + offset(a, p) + 4)
    if (a.s > 0) assert.deepEqual([a.time, a.peak, a.longest], [37, 33, 20])
    for (let i = 0; i < 120; i++) step(a)
    assert.equal(a.status, 'riding', 'no setup time at ' + s)
  }
})

test('a tucked rider fits closer to a van than a planted inside glove', () => {
  const van = passes.find(p => p.kind === 'van')
  const a = { ...run(), s: van.start + 1, x: van.x - 1.56, tuck: 1 }
  assert.ok(clearance(a, van) > 0)
  assert.ok(clearance({ ...a, tuck: 0, slideSide: 1, slide: 1 }, van) < 0)
})

test('the approaching car stays in the uphill lane and closes at its own speed', () => {
  const car = passes.find(p => p.kind === 'car')
  assert.ok(car && car.x + car.half < -1)
  for (const speed of [16, 29]) {
    const a = { ...run(), s: 792, speed, carS: 826, x: car.x }
    const clear = { ...a, x: 1.6 }
    for (let i = 0; i < 145; i++) {
      step(a)
      step(clear)
    }
    assert.equal(a.hit, 'car')
    assert.ok(a.s < 817 && a.carS < 817)
    assert.equal(clear.status, 'riding')
    assert.ok(clear.carS < clear.s)
    const reset = retry(a)
    assert.ok(reset.carS - reset.s > 90)
  }
})
