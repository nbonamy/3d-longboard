export async function controller(page, touch) {
  const keys = { left: 'ArrowLeft', right: 'ArrowRight', tuck: 'ArrowUp', slide: 'Space' }
  const session = touch && await page.context().newCDPSession(page)
  const centers = {}
  if (touch) for (const [id, name] of Object.keys(keys).entries()) {
    const { x, y, width, height } = await page.locator('[data-action=' + name + ']').boundingBox()
    centers[name] = { x: x + width / 2, y: y + height / 2, id: id + 1 }
  }
  let held = []
  return async ({ steer = 0, tuck = false, slide = false } = {}) => {
    const next = [steer < 0 && 'left', steer > 0 && 'right', tuck && 'tuck', slide && 'slide'].filter(Boolean)
    if (String(next) === String(held)) return
    if (touch) {
      if (held.length) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      if (next.length) await session.send('Input.dispatchTouchEvent',
        { type: 'touchStart', touchPoints: next.map(n => centers[n]) })
    } else {
      for (const action of held) if (!next.includes(action)) await page.keyboard.up(keys[action])
      for (const action of next) if (!held.includes(action)) await page.keyboard.down(keys[action])
    }
    held = next
  }
}
