import { coupe } from './passes.js'
import { clamp } from './road.js'

// Share a loop of white noise between the trucks, the wind and the slide.
// Each filter has its own resonant band and follows wheel speed or load.
export function soundscape() {
  let ctx, output, wheels, wind, scrape, rumble, whoosh, motor, silent = false
  function noise(buffer, type, hz, q, rate) {
    const source = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), level = ctx.createGain()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = rate
    tone.type = type
    tone.frequency.value = hz
    tone.Q.value = q
    level.gain.value = 0
    source.connect(tone).connect(level).connect(output)
    source.start()
    return (gain, frequency) => {
      tone.frequency.setTargetAtTime(frequency, ctx.currentTime, .052)
      level.gain.setTargetAtTime(gain, ctx.currentTime, .039)
    }
  }

  function enable() {
    if (silent || !window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      output = ctx.createGain()
      output.connect(ctx.destination)
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let k = 0; k < data.length; k++) data[k] = Math.random() * 2 - 1
      wind = noise(buffer, 'lowpass', 380, -.12, .66)
      wheels = noise(buffer, 'bandpass', 340, 3.4, .94)
      rumble = noise(buffer, 'bandpass', 120, 1.7, .78)
      scrape = noise(buffer, 'bandpass', 2100, 1.91, 1.1)
      whoosh = noise(buffer, 'bandpass', 460, 1.2, .92)
      motor = noise(buffer, 'bandpass', 185, 13, .6)
    }
    ctx.resume().catch(() => {})
  }
  function toggle() {
    silent = !silent
    if (ctx) output.gain.setTargetAtTime(silent ? 0 : 1, ctx.currentTime, .012)
    enable()
    return silent
  }
  function play(a) {
    if (!ctx) return
    const speed = clamp(a.speed / 35)
    const pulses = .93 + .07 * Math.sin(a.time * 17.26) + .11 * Math.sin(a.time * 22.1)
    const scrub = Math.abs(Math.sin(a.slip)) * speed
    wheels((.09 + .43 * speed) * (1 - .54 * a.slide) * pulses, 76 + 566 * speed)
    rumble(.32 * speed + .45 * a.shoulder + .12 * a.grip, 81 + 175 * speed)
    wind(speed ** 2 * (.96 - .095 * a.tuck), 148 + speed ** 2 * 1120 + 34 * Math.sin(4.5 * a.time))
    whoosh(.82 * speed * a.rush ** 2, 231 + 608 * speed * a.rush)
    const separation = a.carS - a.s
    const doppler = separation / Math.hypot(separation, 3) * (a.speed + coupe.speed) / 343
    motor(1.37 / (1 + (separation / 13) ** 2), 184 * (1 + doppler))
    scrape((.71 * scrub + .15 * a.shoulder + .046 * a.grip ** 3) * pulses, 1350 + 1012 * speed + 140 * Math.sin(12 * a.time))
  }
  function stop(mode) {
    if (!ctx) return
    for (const voice of [wind, wheels, scrape, rumble, whoosh, motor]) voice(0, 200)
    if (mode === 'out') {
      const impact = ctx.createOscillator(), envelope = ctx.createGain(), start = ctx.currentTime
      impact.type = 'triangle'
      impact.frequency.setValueAtTime(158, start)
      impact.frequency.exponentialRampToValueAtTime(39, start + .15)
      envelope.gain.setValueAtTime(.32, start)
      envelope.gain.exponentialRampToValueAtTime(.0001, start + .32)
      impact.connect(envelope).connect(output)
      impact.start(start)
      impact.stop(start + .32)
    }
    if (mode !== 'finish') return
    for (const [i, hz] of [392, 494, 587, 784].entries()) {
      const bell = ctx.createOscillator(), envelope = ctx.createGain(), start = ctx.currentTime + i * .093
      bell.frequency.value = hz
      envelope.gain.setValueAtTime(0, start)
      envelope.gain.linearRampToValueAtTime(.052, start + .012)
      envelope.gain.exponentialRampToValueAtTime(.0001, start + .75)
      bell.connect(envelope).connect(output)
      bell.start(start)
      bell.stop(start + .75)
    }
  }
  return { enable, toggle, play, stop }
}
