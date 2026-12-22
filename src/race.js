import { run, step, STEP, totalTime, PENALTY } from './run.js'
import { carStart, coupe } from './passes.js'
import { LENGTH, LIMIT, smooth } from './road.js'

export const HZ = 1 / STEP
const buffer = 2 * HZ
const controls = Array.from({ length: 12 }, (_, key) => ({
  steer: key % 3 - 1, tuck: !!(Math.floor(key / 3) & 1), slide: key >= 6,
}))
const encode = ({ steer = 0, tuck, slide }) => steer + 1 + (tuck ? 3 : 0) + (slide ? 6 : 0)
const validKey = key => Number.isInteger(key) && key >= 0 && key < controls.length
const start = left => ({ ...run(), x: left ? -.85 : .85, draft: 0 })

function slipstream(a, leader) {
  const gap = leader.s - a.s
  if (!a.tuck || gap <= 0 || gap >= 15 || leader.status !== 'riding') return 0
  const offset = Math.abs(leader.x - a.x - gap * Math.sin(leader.angle))
  return a.tuck * smooth(gap / 1.4) * smooth((15 - gap) / 11) * smooth((1.45 - offset) / 1.1)
}

function advance(a, tick, key, draft = 0) {
  if (a.status === 'finish') return
  const time = tick / HZ
  // Both screens see the same car, even when one rider is recovering.
  const carS = Math.max(coupe.stop, carStart - coupe.speed * Math.max(0, time - 26))
  a.draft = draft
  step(a, { ...controls[key], carS, draft })
  a.time = time
}

function advancePair(a, b, tick, key, otherKey) {
  // Sample both slipstreams before either board moves.
  const behind = slipstream(b, a)
  advance(a, tick, key, slipstream(a, b))
  advance(b, tick, otherKey, behind)
}

export function result(me, other) {
  if (me.status !== 'finish' || other.status !== 'finish') return null
  const gap = Math.round(totalTime(other) * HZ) - Math.round(totalTime(me) * HZ)
  return gap === 0 ? 'Tie' : gap > 0 ? 'You win' : 'Rival wins'
}

// Restore only known simulation fields. JSON carries the initial infinite
// clearance as null. No guest can send a position, a time or a result.
const numeric = Object.entries(start(true)).filter(([, v]) => Number.isFinite(v)).map(([k]) => k)
function unpack(data, tick) {
  if (!data || !numeric.every(k => Number.isFinite(data[k]) && Math.abs(data[k]) < 1e6)
    || !['riding', 'finish'].includes(data.status) || typeof data.hooked !== 'boolean'
    || ![null, 'edge', 'car', 'works', 'van', 'gallery'].includes(data.hit)
    || data.s < 0 || data.s > LENGTH || Math.abs(data.x) > LIMIT + 1
    || data.speed <= 0 || data.speed > 100 || ![-1, 0, 1].includes(data.slideSide)
    || data.slide < 0 || data.slide > 1 || data.tuck < 0 || data.tuck > 1 || data.draft < 0 || data.draft > 1
    || data.penalty < 0 || data.penalty % PENALTY !== 0 || data.impactAt > data.time + STEP
    || (data.status === 'finish' ? data.s !== LENGTH || data.time > tick / HZ : data.time !== tick / HZ)
    || data.time < 0 || (data.closest != null && !Number.isFinite(data.closest))
    || (data.nearMiss != null && !(Number.isFinite(data.nearMiss.time) && Number.isFinite(data.nearMiss.gap)))) return
  const { status, hooked, hit, closest, nearMiss } = data
  const a = { status, hooked, hit, closest: closest ?? Infinity, nearMiss: nearMiss && { time: nearMiss.time, gap: nearMiss.gap } }
  for (const k of numeric) a[k] = data[k]
  return a
}

// Local input is immediate. The host runs both boards again at the most
// recent tick for which both inputs are known. That pair decides the race.
export class Race {
  tick = 0
  ack = 0
  pending = []
  lastKey = 1
  peerKey = 1

  constructor(host, round = 1) {
    this.host = host
    const left = host === (round % 2 === 1)
    this.me = start(left)
    this.confirmed = { ...this.me }
    this.other = start(!left)
    this.preview = { ...this.other }
  }

  get done() {
    return this.confirmed.status === 'finish' && this.other.status === 'finish'
  }

  drive(target, actions) {
    const key = encode(actions)
    const end = Math.min(target, this.ack + buffer)
    while (this.tick < end) {
      this.pending.push(key)
      this.predict(key)
    }
  }

  inputs() {
    return { from: this.ack, keys: this.pending.slice() }
  }

  accept(packet) {
    if (!this.host || !packet) return
    const { from, keys } = packet
    if (!Number.isSafeInteger(from) || from < 0 || from > this.ack ||
      !Array.isArray(keys) || keys.length > buffer || !keys.every(validKey)) return
    const end = Math.min(this.tick, from + keys.length)
    let count = 0
    while (this.ack < end) {
      this.peerKey = keys[this.ack - from]
      this.lastKey = this.pending[count++]
      this.ack++
      advancePair(this.confirmed, this.other, this.ack, this.lastKey, this.peerKey)
    }
    if (count) {
      this.pending.splice(0, count)
      this.replay()
    }
  }

  snapshot() {
    return { tick: this.ack, key: this.lastKey, host: this.confirmed, guest: this.other }
  }

  sync(data) {
    if (this.host || !data || !validKey(data.key) || !Number.isSafeInteger(data.tick)
      || data.tick < this.ack || data.tick > this.tick) return false
    const host = unpack(data.host, data.tick), guest = unpack(data.guest, data.tick)
    if (!host || !guest) return false
    this.pending.splice(0, data.tick - this.ack)
    this.ack = data.tick
    this.peerKey = data.key
    this.other = host
    this.confirmed = guest
    this.replay()
    return true
  }

  // Draw up to 150 ms beyond the last received pose. Never score a prediction.
  predict(key) {
    this.tick++
    if (this.tick - this.ack <= 18) advancePair(this.me, this.preview, this.tick, key, this.peerKey)
    else advance(this.me, this.tick, key)
  }

  replay() {
    this.tick = this.ack
    this.me = { ...this.confirmed }
    this.preview = { ...this.other }
    for (const key of this.pending) this.predict(key)
  }

  rival() { return this.preview }

  freeze() {
    this.pending = []
    this.replay()
  }
}
