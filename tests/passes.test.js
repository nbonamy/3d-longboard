import test from 'node:test'
import assert from 'node:assert/strict'
import { run, step, totalTime, STEP } from '../src/run.js'
import { passes, clearance, offset } from '../src/passes.js'
import { WIDTH } from '../src/road.js'

test('each obstacle blocks a real line and leaves a rideable gap', () => {
  for (const p of passes) {
    const s = .5 * (p.start + p.end)
    let free = 0, width = 0, blocked = false
    for (let x = -WIDTH; x <= WIDTH; x += .05) {
      const a = { ...run(), s, x }
      step(a)
      if (a.penalty) {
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
    assert.equal(fail.status, 'riding')
    assert.equal(fail.penalty, 2)
    assert.equal(ride.penalty, 0)
    assert.equal(fail.hit, p.kind)
    assert.equal(ride.status, 'riding')
    assert.ok(ride.nearMiss && ride.nearMiss.gap > 0 && ride.nearMiss.gap < .65)
  }
})

test('every road exit returns to a clear line at the same distance and costs two seconds', () => {
  for (let s = 0; s < 1639; s++) {
    const a = { ...run(), s, x: 5.2, time: 37, penalty: 2, longest: 20, peak: 33 }
    step(a)
    assert.equal(a.status, 'riding')
    assert.ok(a.s >= s && a.s < s + .25)
    for (const p of passes) {
      if (s >= p.start + offset(a, p) - 25 && s <= p.end + offset(a, p))
        assert.ok(clearance(a, p) > .5, p.kind + ' at ' + s)
    }
    assert.deepEqual([a.penalty, a.peak, a.longest], [4, 33, 20])
    assert.equal(totalTime(a), 41 + STEP)
    for (let i = 0; i < 72; i++) step(a)
    assert.equal(a.penalty, 4, 'repeated impact at ' + s)
    assert.ok(a.s > s)
  }
})

test('a late steering release on rejoin leaves room to clear the next obstacle', () => {
  for (const [s, steer, slide = false] of [[138, 1], [312, -1], [879, -1], [888, -1, true], [912, -1, true], [1197, 1]]) {
    const a = { ...run(), s, x: 5.2 * steer, angle: .31 * steer, steer, lean: .9 * steer,
      slide: +slide, slideSide: slide ? steer : 0, tuck: +!slide }
    // Let the player take a quarter second to release the held direction.
    for (let i = 0; i < 72; i++) step(a, { steer: i < 30 ? steer : 0, tuck: !slide, slide })
    assert.equal(a.penalty, 2, 'second impact at ' + s)
    assert.equal(a.hit, 'edge')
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
    assert.equal(a.penalty, 2)
    assert.ok(a.s > a.carS && a.carS < 817)
    assert.equal(clear.status, 'riding')
    assert.ok(clear.carS < clear.s)
    assert.ok(Math.abs(a.carS - clear.carS) < 1e-8)
  }
})
