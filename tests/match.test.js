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
  const guest = new Match(b, () => {})
  const host = new Match(a, () => {})
  function tick(ms = 100) {
    time += ms
    for (const match of [host, guest]) match.frame(match.race ? line(match.race.me, !match.host) : {})
  }
  return { host, guest, tick, a, b }
}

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
