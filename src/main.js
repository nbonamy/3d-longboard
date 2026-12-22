import './style.css'
import { createEngine } from '@nbonamy/3d'
import { chaseCamera, contacts, cover } from './camera.js'
import { poseRider } from './pose.js'
import { traffic } from './obstacles.js'
import { world } from './world.js'
import { run, step, retry, STEP } from './run.js'
import { clamp } from './road.js'
import { controls } from './input.js'
import { display } from './hud.js'
import { soundscape } from './audio.js'
import { wheelDust } from './dust.js'

const el = id => document.getElementById(id)
const body = document.body

async function boot() {
  const basic = new URLSearchParams(location.search).has('basic')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const engine = createEngine(el('view'), { mode: basic ? 'basic' : 'auto' })
  const rider = poseRider(), ui = display(), audio = soundscape(), dust = wheelDust()
  await document.fonts.load('italic 900 60px "Barlow Condensed"')
  const scene = await engine.load(world(rider))
  const follow = chaseCamera()
  const hero = { ...run(), s: 587, x: .45, lean: -.68, angle: -.08, slide: 1, slideSide: -1, slip: -.83 }
  let station
  let state = run(), mode = 'menu', last = null, debt = 0, cut = true, idle = 0
  const input = controls({
    status: () => mode,
    start, resume, menu: () => switchTo('menu'), pause: () => switchTo('paused'),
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
    mode = next
    input.clear()
    if (next === 'riding') audio.enable()
    else audio.stop(next)
    last = null
    if (resetView) {
      debt = 0
      cut = true
    }
    ui.screen(next, state)
  }

  function start(checkpoint = false) {
    state = checkpoint ? retry(state) : run()
    dust.reset()
    switchTo('riding', true)
  }
  function resume() {
    if (mode === 'paused') switchTo('riding')
    else start(mode === 'out')
  }

  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight)
    const ratio = Math.min(Math.max(1, devicePixelRatio), 2, Math.sqrt(2560000 / (w*h)))
    scene.resize(w, h, ratio)
    cut = true
  }
  addEventListener('resize', resize)
  resize()

  function render(dt) {
    const menu = mode === 'menu', a = menu ? hero : state
    const board = rider.pose(a)
    const { base } = board
    contacts(scene, rider, board, a)
    if (station !== a.carS) {
      station = a.carS
      traffic(scene, station)
    }
    if (menu) {
      idle += dt
      cover(scene.camera, board, a, reduced ? 0 : idle)
      scene.setSprites([])
    } else {
      follow(scene.camera, a, dt, body.hasAttribute('data-touch'), cut)
      if (mode === 'riding') {
        ui.update(a)
        audio.play(a)
        dust.emit(scene, rider, a, dt)
      }
    }
    scene.setShadowCenter(base.x, base.y, base.z - 7)
    scene.uniforms.motionBlur.value = reduced || menu || !dt ? 0 : clamp((.0035 + .008 * clamp((a.speed - 13) / 18)) / dt, .05, .72)
    if (cut) scene.reset()
    scene.render(menu ? idle : a.time)
    if (body.dataset.render !== scene.mode) body.dataset.render = scene.mode
    cut = false
  }

  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    if (!cut && mode !== 'riding') {
      if (mode !== 'menu' || reduced || now - last < 1000 / 24) return
    }
    const dt = last == null ? 0 : clamp((now - last) * .001, 0, .1)
    last = now
    if (mode === 'riding') {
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
