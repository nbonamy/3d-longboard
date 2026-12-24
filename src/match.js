import { HZ, Race } from './race.js'

const cadence = HZ / 20
let attempt = 0

export async function connect(code, name) {
  const url = '/api/multiplayer.js' + (attempt ? '?retry=' + attempt : '')
  attempt++
  const { multiplayer } = await import(/* @vite-ignore */ url)
  attempt = 0
  const rooms = multiplayer('sundive')
  return code ? rooms.join(code, { name }) : rooms.create({ name, maxPlayers: 2 })
}

// Each change of phase invalidates in-flight controls. A pause, reconnect
// or rematch can never consume steering from a previous countdown.
export class Match {
  round = 0
  epoch = 0
  phase = 'lobby'
  race = null
  ride = null

  constructor(room, changed, onRide = () => {}) {
    this.room = room
    this.host = room.isHost
    this.onRide = onRide
    this.changed = () => {
      this.updateRide()
      changed()
    }
    room.addEventListener('players', () => this.roster())
    room.addEventListener('reconnecting', () => this.roster())
    room.addEventListener('reconnected', () => {
      if (this.host) {
        this.write(() => room.lock(this.phase !== 'lobby'))
        this.publish()
      } else this.receive(room.snapshot)
      this.roster()
    })
    room.addEventListener('close', ({ detail }) => {
      clearTimeout(this.retry)
      this.phase = 'closed'
      this.reason = detail
      this.changed()
    })
    if (this.host) {
      room.addEventListener('message', ({ detail }) => this.message(detail))
      this.publish()
    } else {
      room.addEventListener('snapshot', ({ detail }) => this.receive(detail))
      this.receive(room.snapshot)
    }
  }

  get peer() { return this.room.players.find(p => p.id !== this.room.id) }
  get connected() { return this.room.connected && !!this.peer?.connected }
  get countdown() {
    return this.phase === 'racing' ? Math.max(0, Math.ceil((this.at - this.room.now()) / 1000)) : 0
  }

  // The local finish is final even if the room stays in the race to
  // follow the rival. Only a confirmed crossing counts.
  updateRide() {
    if (!this.ride) return
    const finished = this.race?.confirmed.status === 'finish'
    if (finished || !this.race || this.phase === 'closed') {
      this.onRide(finished ? 'finish' : 'quit')
      this.ride = null
    } else if (this.ride === 'playing' && (this.phase === 'paused' || !this.connected)) {
      this.onRide('pause')
      this.ride = 'paused'
    }
  }

  roster() {
    if (this.host && this.phase !== 'lobby') {
      if (!this.peer) {
        this.race = null
        this.write(() => this.room.lock(false))
        return this.transition('lobby')
      }
      if (!this.connected && this.phase === 'racing') return this.pause()
    }
    this.changed()
  }

  transition(phase) {
    this.phase = phase
    this.epoch++
    this.publish()
    this.changed()
  }

  start() {
    if (!this.host || !this.connected || !['lobby', 'finished'].includes(this.phase)) return
    this.write(() => this.room.lock(true))
    this.race = new Race(true, ++this.round)
    this.launch()
  }

  launch() {
    this.at = this.room.now() + 3000
    this.last = this.base = this.race.tick
    this.transition('racing')
  }

  resume() {
    if (this.host && this.connected && this.phase === 'paused') this.launch()
  }

  pause() {
    if (this.phase !== 'racing') return
    if (!this.host) return this.send('pause')
    this.race.freeze()
    this.transition('paused')
  }

  write(fn, critical = true) {
    if (!this.room.connected) return
    try { fn() } catch (error) {
      if (!['disconnected', 'unavailable', 'backpressure'].includes(error.message)) throw error
      // Superseded frames can be dropped. A blocked transition needs a retry.
      if (!critical || this.retry || error.message !== 'backpressure') return
      const epoch = this.epoch
      this.retry = setTimeout(() => {
        this.retry = null
        if (this.host) {
          this.write(() => this.room.lock(this.phase !== 'lobby'))
          this.publish()
        } else if (epoch === this.epoch) this.pause()
      }, 180)
    }
  }

  send(action, inputs) {
    this.write(() => this.room.send({ action, epoch: this.epoch, ...inputs }, this.room.hostId), action !== 'input')
  }

  message({ from, data }) {
    if (this.phase !== 'racing' || !this.connected || from !== this.peer.id || data?.epoch !== this.epoch) return
    if (data.action === 'pause') this.pause()
    if (data.action === 'input') {
      this.race.accept(data)
      this.updateRide()
    }
  }

  publish(critical = true) {
    const { phase, epoch, round, at, base } = this
    this.write(() => this.room.publish({ phase, epoch, round, at, base, state: this.race?.snapshot() }), critical)
  }

  receive(packet) {
    const d = packet?.data
    if (!d || packet.from !== this.room.hostId || this.phase === 'closed'
      || !Number.isSafeInteger(d.epoch) || d.epoch < this.epoch
      || (d.epoch === this.epoch && this.phase !== d.phase)
      || !Number.isSafeInteger(d.round) || d.round < this.round
      || !['lobby', 'racing', 'paused', 'finished'].includes(d.phase)) return
    if (d.phase === 'lobby') this.race = null
    else {
      if (!d.round || !Number.isFinite(d.at) || Math.abs(d.at - this.room.now()) > 3600000
        || !Number.isSafeInteger(d.base) || d.base < 0 || d.base > d.state?.tick) return
      if (d.phase === 'finished' && (d.state?.host?.status !== 'finish' || d.state?.guest?.status !== 'finish')) return
      const race = this.race && this.round === d.round ? this.race : new Race(false, d.round)
      if (!race.sync(d.state)) return
      if (d.phase !== 'racing') race.freeze()
      this.race = race
      this.at = d.at
      this.base = d.base
    }
    if (this.epoch === d.epoch && this.phase === d.phase) return this.updateRide()
    this.epoch = d.epoch
    this.phase = d.phase
    this.round = d.round
    this.last = this.base
    this.changed()
  }

  frame(input) {
    if (this.phase !== 'racing' || !this.connected || this.countdown) return
    const target = this.base + Math.floor((this.room.now() - this.at) * HZ / 1000)
    if (this.host && target - this.race.ack > 2 * HZ) return this.pause()
    // A reconnect can restore the roster before the paused snapshot.
    // Wait for the first step after Go, including on a resumed countdown.
    const waiting = this.race.tick === this.base
    this.race.drive(target, input)
    if (waiting && this.race.tick > this.base && this.race.confirmed.status === 'riding') {
      this.onRide(this.ride ? 'resume' : 'start')
      this.ride = 'playing'
    }
    if (this.host && this.race.done) {
      this.race.freeze()
      return this.transition('finished')
    }
    if (target - this.last < cadence) return
    this.last = target - target % cadence
    if (this.host) this.publish(false)
    else this.send('input', this.race.inputs())
  }
}
