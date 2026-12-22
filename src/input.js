const keys = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'tuck', KeyW: 'tuck', ArrowDown: 'slide', KeyS: 'slide', Space: 'slide',
}

export function controls({ status, start, resume, menu, pause, audio, fullscreen }) {
  const held = new Map()
  const buttons = [...document.querySelectorAll('[data-action]')]
  const active = name => {
    for (const action of held.values()) if (action === name) return true
    return false
  }
  const showTouch = () => document.body.toggleAttribute('data-touch', true)
  if (navigator.maxTouchPoints || matchMedia('(pointer:coarse)').matches) showTouch()
  addEventListener('touchstart', showTouch, { once: true, passive: true })
  const repaint = () => buttons.forEach(b => b.classList.toggle('active', active(b.dataset.action)))

  document.getElementById('start').onclick = () => start()
  document.getElementById('continue').onclick = resume
  document.getElementById('restart').onclick = () => start()
  document.getElementById('pause').onclick = pause
  document.getElementById('menu').onclick = menu
  // Keep keyboard focus for tab navigation. After a pointer click, Enter
  // should still start or resume the ride.
  for (const [id, toggle] of [['sound', audio], ['fullscreen', fullscreen]]) {
    document.getElementById(id).onclick = event => {
      if (event.detail) event.currentTarget.blur()
      toggle()
    }
  }

  function press(event) {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    const code = event.code, mode = status()
    const riding = mode === 'riding'
    const action = keys[code]
    if (riding && action) {
      event.preventDefault()
      if (!event.repeat) held.set(code, action)
      repaint()
      return
    }
    if (event.repeat || (['Space', 'Enter'].includes(code) && event.target instanceof HTMLButtonElement)) return
    if (code === 'Escape' || code === 'KeyP') {
      if (riding) pause()
      else if (mode === 'paused') resume()
    } else if (code === 'KeyR' && mode !== 'menu') start()
    else if (code === 'KeyM') audio()
    else if (code === 'KeyF') fullscreen()
    else if (!riding && (code === 'Enter' || code === 'Space')) {
      event.preventDefault()
      if (mode === 'menu') start()
      else resume()
    }
  }
  addEventListener('keydown', press)
  addEventListener('keyup', e => { held.delete(e.code); repaint() })
  const background = () => {
    held.clear()
    repaint()
    if (status() === 'riding') pause()
  }
  addEventListener('blur', background)
  document.addEventListener('visibilitychange', () => { if (document.hidden) background() })

  for (const button of buttons) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0 || status() !== 'riding') return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      held.set(e.pointerId, button.dataset.action)
      repaint()
    })
    button.addEventListener('pointermove', e => {
      if (!held.has(e.pointerId)) return
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-action]')
      if (target && target.parentElement === button.parentElement) {
        held.set(e.pointerId, target.dataset.action)
        repaint()
      }
    })
    const release = e => { held.delete(e.pointerId); repaint() }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release)
    button.addEventListener('contextmenu', e => e.preventDefault())
  }
  return {
    clear() {
      held.clear()
      repaint()
      document.activeElement?.blur()
    },
    read() {
      return { steer: +active('right') - +active('left'), tuck: active('tuck'), slide: active('slide') }
    },
  }
}
