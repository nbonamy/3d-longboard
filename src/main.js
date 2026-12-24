import './style.css'
import { createEngine } from '@nbonamy/3d'
import { chaseCamera, contacts, cover } from './camera.js'
import { poseRider } from './pose.js'
import { traffic } from './obstacles.js'
import { world } from './world.js'
import { run, step, STEP } from './run.js'
import { clamp, smooth } from './road.js'
import { controls } from './input.js'
import { display } from './hud.js'
import { soundscape } from './audio.js'
import { wheelDust } from './dust.js'
import { multiplayer } from './multiplayer.js'
import { rivalView } from './rival.js'
import { HZ } from './race.js'
import { track } from './analytics.js'

const el = id => document.getElementById(id)
const body = document.body

async function boot() {
  const basic = new URLSearchParams(location.search).has('basic')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const engine = createEngine(el('view'), { mode: basic ? 'basic' : 'auto' })
  const rider = poseRider(), ui = display(), audio = soundscape(), dust = wheelDust()
  await document.fonts.load('italic 900 60px "Barlow Condensed"')
  const opponent = poseRider()
  const scene = await engine.load(world(rider, opponent))
  const rival = rivalView(scene, opponent)
  const follow = chaseCamera()
  const hero = { ...run(), s: 587, x: .45, lean: -.68, angle: -.08, slide: 1, slideSide: -1, slip: -.83 }
  let station
  let state = run(), mode = 'menu', last = null, debt = 0, cut = true, idle = 0
  let watching = false, previous, lastPenalty
  const mp = multiplayer({ switchTo, audio })
  const input = controls({
    status: () => mode,
    start, resume, menu: () => switchTo('menu'), roomKey: mp.roomKey,
    pause: () => mode === 'race' ? mp.match.pause() : switchTo('paused'),
    audio: () => {
      const muted = audio.toggle()
      el('sound').querySelector('use').setAttribute('href', muted ? '#mute' : '#audio')
      el('sound').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute')
    },
    fullscreen: async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen?.()
      } catch { /* Embedded views may deny fullscreen. */ }
    },
  })
  el('fullscreen').hidden = !document.fullscreenEnabled
  document.addEventListener('fullscreenchange', () => {
    const full = !!document.fullscreenElement
    el('fullscreen').querySelector('use').setAttribute('href', full ? '#shrink' : '#expand')
    el('fullscreen').setAttribute('aria-label', full ? 'Exit full screen' : 'Full screen')
  })

  function switchTo(next, resetView = next === 'menu') {
    if (next === 'paused') track('pause')
    if (next === 'finish') track('finish')
    if (next === 'menu' && mode === 'paused') track('quit')
    mode = next
    input.clear()
    if (next === 'riding' || next === 'race') audio.enable()
    else audio.stop(next)
    last = null
    if (resetView) {
      debt = 0
      cut = true
      watching = false
      previous = null
      lastPenalty = null
      dust.reset()
      if (!mp.match?.race) rival.hide()
    }
    ui.screen(next, state)
  }

  function start() {
    if (mode === 'riding' || mode === 'paused') track('quit')
    track('start')
    state = run()
    switchTo('riding', true)
  }
  function resume() {
    if (mode !== 'paused') return start()
    track('resume')
    switchTo('riding')
  }

  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight)
    const ratio = Math.min(Math.max(1, devicePixelRatio), 2, Math.sqrt(2560000 / (w*h)))
    scene.resize(w, h, ratio)
    cut = true
  }
  addEventListener('resize', resize)
  resize()

  function onCover() {
    return mode === 'menu' || (mode === 'room' && !mp.match?.race)
  }

  function render(dt) {
    const menu = onCover(), race = mp.match?.race
    const a = menu ? hero : race ? race.me : state
    const peer = race?.rival()
    const spectate = !!race && a.status === 'finish' && race.tick > (a.time + .75) * HZ && peer.status !== 'finish'
    const target = spectate ? peer : a
    if (watching !== spectate || (lastPenalty != null && target.penalty !== lastPenalty)) {
      if (watching === spectate && target.penalty > lastPenalty) audio.impact()
      cut = true
      dust.reset()
    }
    lastPenalty = target.penalty
    watching = spectate
    const board = rider.pose(a)
    const { base } = board
    contacts(scene, rider, board, a)
    if (station !== target.carS) {
      station = target.carS
      traffic(scene, station)
    }
    if (menu) {
      idle += dt
      cover(scene.camera, board, a, reduced ? 0 : idle)
      scene.setSprites([])
    } else {
      const grid = race ? 1 - smooth((race.tick / HZ - .3) / 1.65) : 0
      follow(scene.camera, target, dt, body.hasAttribute('data-touch'), cut, grid)
      if (race) {
        scene.camera.updateMatrixWorld()
        rival.show(a, peer, mp.rivalName(), watching)
      }
      if (mode === 'riding' || mode === 'race') {
        ui.update(target, watching ? null : peer)
        if (race) mp.hud(a, peer, watching)
        if (!race || (!mp.match.countdown && target.status === 'riding')) {
          audio.play(target, watching ? null : peer)
          dust.emit(scene, watching ? opponent : rider, target, dt)
        } else {
          if (previous !== target.status) audio.stop(target.status)
          scene.setSprites([])
        }
        previous = target.status
      }
    }
    const center = watching ? scene.camera.position : base
    scene.setShadowCenter(center.x, center.y, center.z - 7)
    scene.uniforms.motionBlur.value = reduced || menu || !dt ? 0 : clamp((.0035 + .008 * clamp((target.speed - 13) / 18)) / dt, .05, .72)
    if (cut) scene.reset()
    scene.render(menu ? idle : target.time)
    if (body.dataset.render !== scene.mode) body.dataset.render = scene.mode
    cut = false
  }

  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    if (!cut && mode !== 'riding' && mode !== 'race') {
      if (!onCover() || reduced || now - last < 1000 / 24) return
    }
    const dt = last == null ? 0 : clamp((now - last) * .001, 0, .1)
    last = now
    if (mode === 'race') mp.match.frame(input.read())
    else if (mode === 'riding') {
      const actions = input.read()
      debt += dt
      while (debt + 1e-10 >= STEP) {
        step(state, actions)
        debt -= STEP
      }
    }
    render(dt)
    if (mode === 'riding' && state.status !== 'riding') switchTo(state.status)
  }

  render(0)
  switchTo('menu')
  requestAnimationFrame(frame)
}

boot().catch(error => {
  console.error(error)
  body.dataset.state = 'error'
})
