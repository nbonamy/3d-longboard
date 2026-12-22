import test from 'node:test'
import assert from 'node:assert/strict'
import { line } from './line.js'
import { Race, HZ, result } from '../src/race.js'
import { passes, clearance } from '../src/passes.js'

const wire = data => JSON.parse(JSON.stringify(data))

test('a tucked rider in the slipstream gains speed, leaving the line restores drag', () => {
  function follow(gap, offset, tuck = 1) {
    const race = new Race(true)
    race.me.tuck = tuck
    Object.assign(race.rival(), { s: gap, x: race.me.x + offset })
    race.drive(12, { tuck: !!tuck })
    return race.me
  }
  const draft = follow(3, 0), wide = follow(3, 2)
  assert.ok(draft.draft > .9 && draft.speed > wide.speed)
  assert.equal(wide.draft, 0)
  assert.equal(follow(25, 0).draft, 0)
  assert.equal(follow(0, 0).draft, 0)
  assert.equal(follow(3, 0, 0).draft, 0)
})

test('two riders share a clock and traffic, even after an early crash', () => {
  const host = new Race(true), guest = new Race(false)
  assert.ok(host.me.x < 0 && guest.me.x > 0)
  let last = 0
  for (let tick = 12; tick <= 60 * HZ; tick += 12) {
    host.drive(tick, line(host.me))
    guest.drive(tick, { steer: -1, slide: true })
    assert.ok(guest.me.s >= last)
    last = guest.me.s
    host.accept(wire(guest.inputs()))
    assert.equal(guest.sync(wire(host.snapshot())), true)
    assert.equal(host.me.carS, guest.me.carS)
    assert.ok(guest.me.carS >= 620, 'uphill car entered the parked vans and lane closures')
    assert.equal(guest.me.time, tick / HZ)
    assert.deepEqual(host.other, guest.me)
  }
  assert.ok(guest.me.penalty > 0)
  assert.equal(host.me.penalty, 0)
  assert.ok(host.me.s > 800)
  assert.ok(host.me.carS < 820)
})

test('a crash keeps moving on a clear line and the penalty can change the winner', () => {
  for (const p of passes.filter(p => p.kind !== 'car')) {
    const race = new Race(true)
    Object.assign(race.me, { s: p.start, x: p.x ?? (p.kind === 'gallery' ? 3 : 0) })
    race.drive(1, {})
    assert.ok(race.me.s > p.start)
    assert.equal(race.me.penalty, 2)
    assert.ok(clearance(race.me, p) > .5)
    assert.equal(race.me.status, 'riding')
    const me = { ...race.me, status: 'finish', time: 65 }
    assert.equal(result(me, { ...me, time: 66, penalty: 0 }), 'Rival wins')
  }
})

test('authority reproduces two complete rides despite dropped and repeated inputs', () => {
  const host = new Race(true), guest = new Race(false)
  let gap = false, overtaken = false
  for (let tick = 12; tick < 95 * HZ; tick += 12) {
    host.drive(tick, line(host.me))
    guest.drive(tick, line(guest.me, true))
    if (tick % 60 === 0) continue
    const input = wire(guest.inputs())
    host.accept(input)
    host.accept(input)
    if (tick % 84 === 0) continue
    const snapshot = wire(host.snapshot())
    assert.equal(guest.sync(snapshot), true)
    assert.deepEqual(host.other, guest.me)
    assert.deepEqual(guest.other, host.me)
    if (host.me.s < guest.me.s) gap = true
    if (gap && host.me.s > guest.me.s) overtaken = true
    if (host.done) break
  }
  assert.ok(overtaken)
  assert.ok(guest.done && host.done)
  assert.equal(result(host.me, host.other), 'You win')
  assert.equal(result(guest.me, guest.other), 'Rival wins')
  assert.equal(result(host.me, host.me), 'Tie')
  assert.ok(host.me.time < guest.me.time && guest.me.time < 72)
})

test('replay starts at the last confirmed tick and prediction does not change it', () => {
  const host = new Race(true), guest = new Race(false)
  host.drive(8, { steer: 1 })
  guest.drive(8, { tuck: true })
  host.accept(guest.inputs())
  host.drive(20, { slide: true })
  guest.drive(22, { steer: -1 })
  const snapshot = wire(host.snapshot())
  const prediction = host.rival()
  assert.ok(prediction.s > host.other.s)
  assert.deepEqual(wire(host.snapshot()), snapshot)
  assert.equal(guest.sync(snapshot), true)
  assert.ok(guest.me.time > host.other.time)
  host.freeze()
  guest.freeze()
  assert.equal(host.tick, 8)
  assert.equal(guest.tick, host.tick)
  assert.deepEqual(guest.me, host.other)
  assert.deepEqual(host.me, guest.other)
  assert.equal(guest.inputs().keys.length, 0)
})

test('bad input, impossible snapshots and stale packets cannot move riders', () => {
  const host = new Race(true), guest = new Race(false)
  host.drive(12, {})
  guest.drive(12, {})
  const stale = wire(host.snapshot())
  for (const packet of [null, {}, { from: -1, keys: [1] }, { from: 1, keys: [1] },
    { from: 0, keys: [1, 123] }, { from: 0, keys: [true] }, { from: 0, keys: Array(500).fill(1) }]) {
    host.accept(packet)
    assert.equal(host.ack, 0)
  }
  host.accept(guest.inputs())
  assert.equal(host.ack, 12)
  const snapshot = wire(host.snapshot())
  assert.ok(guest.sync(snapshot))
  for (const bad of [null, {}, stale, { ...snapshot, tick: 888 }, { ...snapshot, host: { ...snapshot.host, x: Infinity } },
    { ...snapshot, guest: { ...snapshot.guest, slideSide: 17 } }]) assert.equal(guest.sync(bad), false)
  assert.deepEqual(guest.me, host.other)
  host.drive(1e6, {})
  assert.ok(host.tick <= host.ack + 2 * HZ)
})
