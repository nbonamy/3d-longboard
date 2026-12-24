import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/match.js'
import { line } from './line.js'

function pair() {
  let time = 0
  const room = host => Object.assign(new EventTarget(), {
    connected: true, isHost: host, hostId: 'p1', id: host ? 'p1' : 'p2',
    players: [{ id: 'p1', connected: true }, { id: 'p2', connected: true }],
    now: () => time, lock(value) { this.locked = value },
    emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })) },
  })
  const a = room(true), b = room(false)
  a.publish = data => {
    b.snapshot = { from: a.id, data: JSON.parse(JSON.stringify(data)) }
    b.emit('snapshot', b.snapshot)
  }
  b.send = (data, id) => {
    assert.equal(id, a.id)
    a.emit('message', { from: b.id, data })
  }
  const rides = { guest: [], host: [] }
  const guest = new Match(b, () => {}, event => rides.guest.push(event))
  const host = new Match(a, () => {}, event => rides.host.push(event))
  function tick(ms = 100) {
    time += ms
    for (const match of [host, guest]) match.frame(match.race ? line(match.race.me, !match.host) : {})
  }
  return { host, guest, tick, a, b, rides }
}

test('cancelling a countdown never starts a ride, even after pause and resume', () => {
  const { host, guest, tick, a, b, rides } = pair()
  host.start()
  tick(2500)
  guest.pause()
  host.resume()
  tick(3000)
  a.players.pop()
  a.emit('players')
  b.emit('close', 'left')
  assert.deepEqual(rides, { host: [], guest: [] })
})

test('a disconnect before the first acknowledgement resumes the same ride on both screens', () => {
  const { host, tick, a, b, rides } = pair()
  host.start()
  tick(3020)
  assert.equal(host.race.ack, 0)
  a.players[1].connected = false
  a.emit('players')
  b.emit('reconnecting')
  a.players[1].connected = true
  a.emit('players')
  b.emit('reconnected')
  host.resume()
  tick(2700)
  for (const events of Object.values(rides)) assert.deepEqual(events, ['start', 'pause'])
  tick(400)
  a.players.pop()
  a.emit('players')
  b.emit('close', 'left')
  for (const events of Object.values(rides)) assert.deepEqual(events, ['start', 'pause', 'resume', 'quit'])
})

test('a returning host can appear in the roster before its pause reaches the guest', () => {
  const { host, tick, a, b, rides } = pair()
  host.start()
  tick(3100)
  tick()
  a.connected = b.players[0].connected = false
  a.emit('reconnecting')
  b.emit('players')
  a.connected = b.players[0].connected = true
  b.emit('players')
  tick()
  a.emit('reconnected')
  host.resume()
  tick(2900)
  assert.deepEqual(rides.guest, ['start', 'pause'])
  tick(200)
  assert.deepEqual(rides.guest, ['start', 'pause', 'resume'])
})

test('the first finisher stops at the confirmed line, before spectating and the rematch', () => {
  const { host, guest, tick, rides } = pair()
  host.start()
  for (let i = 0; i < 900 && host.race.confirmed.status !== 'finish'; i++) tick()
  assert.equal(host.phase, 'racing')
  assert.deepEqual(rides.host, ['start', 'finish'])
  assert.deepEqual(rides.guest, ['start'])
  guest.pause()
  host.resume()
  for (let i = 0; i < 160 && host.phase !== 'finished'; i++) tick()
  assert.equal(host.phase, 'finished')
  assert.deepEqual(rides.host, ['start', 'finish'])
  assert.deepEqual(rides.guest, ['start', 'pause', 'resume', 'finish'])
  host.start()
  tick(3100)
  for (const events of Object.values(rides)) assert.deepEqual(events.slice(-2), ['finish', 'start'])
})

test('only the host starts a synchronized run. Either player can pause it', () => {
  const { host, guest, tick, a } = pair()
  guest.start()
  assert.equal(guest.phase, 'lobby')
  host.start()
  assert.equal(a.locked, true)
  tick(2000)
  assert.equal(guest.countdown, 1)
  assert.equal(host.race.tick, 0)
  tick(1100)
  tick()
  const previous = guest.race.inputs()
  guest.pause()
  assert.equal(host.phase, 'paused')
  assert.equal(guest.phase, 'paused')
  assert.equal(guest.race.tick, host.race.tick)
  const frozen = host.race.tick
  guest.resume()
  tick(5000)
  assert.equal(host.race.tick, frozen)
  host.resume()
  tick(3200)
  assert.ok(host.race.tick > frozen)
  assert.equal(host.race.tick, guest.race.tick)
  const ack = host.race.ack
  a.emit('message', { from: 'p2', data: { action: 'input', epoch: 1, ...previous } })
  assert.equal(host.race.ack, ack)
})

test('temporary disconnection pauses both. Guest departure releases the room', () => {
  const { host, guest, tick, a, b } = pair()
  host.start()
  tick(3100)
  a.players[1].connected = false
  a.emit('players')
  assert.equal(host.phase, 'paused')
  host.resume()
  assert.equal(host.phase, 'paused')
  a.players[1].connected = true
  a.emit('players')
  b.emit('reconnected')
  host.resume()
  tick(3150)
  assert.equal(guest.race.tick, host.race.tick)
  a.players.pop()
  a.emit('players')
  assert.equal(host.phase, 'lobby')
  assert.equal(a.locked, false)
  b.emit('close', 'host-left')
  assert.equal(guest.phase, 'closed')
})

test('confirmed times agree. Rematch swaps starting sides without stale results', () => {
  const { host, guest, tick, b } = pair()
  host.start()
  const original = host.race.me.x
  for (let i = 0; i < 900 && host.phase !== 'finished'; i++) tick()
  assert.equal(host.phase, 'finished')
  assert.equal(guest.phase, 'finished')
  assert.equal(host.race.me.time, guest.race.other.time)
  assert.equal(guest.race.me.time, host.race.other.time)
  const old = b.snapshot
  host.start()
  b.emit('snapshot', old)
  assert.equal(guest.phase, 'racing')
  assert.equal(host.race.me.x, -original)
  assert.equal(guest.race.me.x, original)
  assert.equal(guest.race.other.time, 0)
})
