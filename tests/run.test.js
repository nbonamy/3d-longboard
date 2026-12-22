import test from 'node:test'
import { line } from './line.js'
import { Vector3 } from 'three'
import assert from 'node:assert/strict'
import { LENGTH, DROP, WIDTH, LIMIT, road, bends, surface } from '../src/road.js'
import { run, step, STEP } from '../src/run.js'

function ride(state, seconds, steer = 0, tuck = false, slide = false) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(state, { steer, tuck, slide })
  return state
}

test('the course descends continuously, with metres, grade and bend rate in agreement', () => {
  let tight = 0
  for (let s = 1; s <= LENGTH; s++) {
    const a = road(s - 1), b = road(s)
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 1) < .001)
    assert.ok(a.y > b.y && Math.abs(a.y - b.y - b.grade) < .004)
    assert.ok(Math.abs(b.heading - a.heading - b.curve) < .002)
    assert.ok(b.curve * b.bank >= 0)
    if (Math.abs(b.curve) > .024) tight++
  }
  assert.ok(tight > 60 && DROP > 150 && bends.length >= 8)
  assert.ok(WIDTH < LIMIT)
})

test('the sampled road includes banking and grade on both sides of every bend', () => {
  for (let s = 0; s <= LENGTH; s += 3.125) {
    const r = road(s)
    for (const x of [-5, -2.25, 0, 3.15, 5]) {
      const p = r.at(x)
      const normal = surface(p, s).up
      assert.ok(Math.abs(surface(p, s).y - p.y) < .002)
      const tangent = road(s + .5).at(x).sub(road(s - .5).at(x))
      const expected = new Vector3().crossVectors(r.right, tangent).normalize()
      assert.ok(normal.dot(expected) > .9999)
    }
  }
})

test('gravity builds speed, drag drops in a tuck and returns on release', () => {
  const standing = ride({ ...run(), speed: 15 }, 3.5)
  const tucked = ride({ ...run(), speed: 15 }, 3.5, 0, true)
  assert.ok(standing.speed > 18)
  assert.ok(tucked.speed > standing.speed + 1)
  assert.ok(tucked.tuck > .99)
  ride(tucked, .6)
  assert.ok(tucked.tuck < .03)
})

test('a short carve is responsive in both directions and levels out without recentering', () => {
  for (const sign of [-1, 1]) {
    const a = ride(run(), .6, sign)
    assert.ok(sign * a.x > .55 && sign * a.lean > .6)
    const here = a.x
    ride(a, .52)
    assert.ok(sign * a.angle > .11 && Math.abs(a.lean) < .05)
    assert.ok(sign * (a.x - here) > .5)
  }
})

test('a slide scrubs speed and yaw recovers progressively without a hand swap', () => {
  for (const sign of [-1, 1]) {
    const a = { ...run(), speed: 23, x: -2.8 * sign }
    ride(a, .23, sign)
    ride(a, .65, sign, true, true)
    assert.ok(a.slide > .96 && a.slideSide === sign && a.tuck < .01)
    assert.ok(a.speed > 20 && a.speed < 22 && a.longest > 5)
    ride(a, .4, -sign, false, true)
    assert.equal(a.slideSide, sign)
    ride(a, .08, -sign)
    assert.ok(a.slide > .15 && a.slide < .98)
    ride(a, .6, -sign)
    assert.equal(a.status, 'riding')
    assert.ok(a.slide < .01)
  }
})

test('throwing away grip on a fast hairpin forces a run wide', () => {
  const bend = bends.find(b => b.speed < 18)
  const a = Object.assign(run(), { s: bend.start, speed: 28 })
  assert.ok(road(bend.start + bend.length / 2).curve * a.speed ** 2 > 10)
  while (a.status === 'riding' && !a.penalty && a.time < 5) step(a, { steer: bend.sign, tuck: true })
  assert.equal(a.status, 'riding')
  assert.equal(a.penalty, 2)
  assert.ok(Math.abs(a.x) < WIDTH)
  const back = a.s
  ride(a, .5, bend.sign)
  assert.ok(a.s > back + 7 && Math.abs(a.x) < LIMIT)
})

test('a full run can be ridden with keyboard inputs and a clean finish freezes the result', () => {
  const a = run()
  let max = 0
  while (a.status === 'riding' && a.time < 140) {
    const { steer, slide, tuck } = line(a)
    ride(a, .1, steer, tuck, slide)
    max = Math.max(max, Math.abs(a.x))
  }
  assert.equal(a.status, 'finish', JSON.stringify(a))
  assert.equal(a.s, LENGTH)
  assert.equal(a.penalty, 0)
  assert.ok(max < WIDTH && a.time > 50 && a.time < 115)
  assert.ok(a.peak > 21 && a.longest > 10)
  const stopped = { ...a }
  ride(a, 3)
  assert.deepEqual(a, stopped)
})

test('braking before turn-in drops the glove on the side of the next tight corner', () => {
  for (const b of bends.filter(b => b.speed < 20)) {
    const a = { ...run(), s: b.start - 42, speed: 20 }
    ride(a, .4, 0, false, true)
    assert.equal(a.slideSide, b.sign, 'turn starting at ' + b.start)
    ride(a, .25, -b.sign, false, true)
    assert.equal(a.slideSide, b.sign)
    ride(a, .65)
    ride(a, .35, -b.sign, false, true)
    assert.equal(a.slideSide, -b.sign)
  }
})

test('after the wheels grip at low speed a fresh press starts the next slide', () => {
  const a = ride({ ...run(), speed: 6.9 }, .3, 0, false, true)
  assert.ok(a.hooked && a.slide === 0 && !a.slideSide)
  const longest = a.longest, speed = a.speed
  ride(a, 1.6, 0, false, true)
  assert.equal(a.longest, longest)
  assert.ok(a.speed > speed)
  ride(a, .15)
  ride(a, .5, 1, false, true)
  assert.equal(a.slide, 1)
  assert.equal(a.slideSide, 1)
})

test('picking up the glove ends a slide even if the same hand goes straight back down', () => {
  const a = { ...run(), speed: 22 }
  ride(a, .66, 0, false, true)
  const first = a.longest
  assert.ok(first > 4)
  ride(a, .24)
  const best = a.longest
  assert.equal(a.drift, 0)
  ride(a, .38, 0, false, true)
  assert.ok(a.drift > 0 && a.drift < first)
  assert.equal(a.longest, best)
})

test('both routes remain rideable with steering and slide inputs at 400 ms intervals', () => {
  for (const alternate of [true, false]) {
    const a = run()
    while (a.status === 'riding' && a.time < 140) {
      const { steer, slide, tuck } = line(a, alternate)
      ride(a, .4, steer, tuck, slide)
    }
    assert.equal(a.status, 'finish', JSON.stringify(a))
    assert.ok(a.time < 74 && a.peak > 30)
  }
})

test('one continuous glove slide can carry both tight hairpins through the exit', () => {
  for (const bend of bends.filter(b => b.speed < 19)) {
    for (const speed of [19, 26]) {
      const a = { ...run(), s: bend.start - (speed === 19 ? 13 : 60), speed }
      while (a.status === 'riding' && a.time < 10 && a.s < bend.end + 5) {
        const input = line(a)
        ride(a, .2, a.time ? input.steer : 0, false, true)
        if (a.time > .39) {
          assert.equal(a.slide, 1)
          assert.equal(a.slideSide, bend.sign)
          assert.ok(!a.hooked)
        }
        assert.ok(a.speed * 3.6 > 52)
      }
      assert.equal(a.status, 'riding', JSON.stringify(a))
      assert.ok(a.s > bend.end)
      assert.ok(a.longest > 90, a.longest)
      ride(a, .4, 0, true)
      assert.equal(a.slide, 0)
    }
  }
})
