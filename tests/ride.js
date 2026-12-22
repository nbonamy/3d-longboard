import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { Matrix4, Vector3 } from 'three'
import { poseRider, SOLE, WHEEL, TRUCK, PUCK, SIDES } from '../src/pose.js'
import { surface, bends, road, LENGTH } from '../src/road.js'
import { run, step, STEP, retry } from '../src/run.js'
import { line } from './line.js'

const url = new URL(process.env.GAME_URL || 'http://127.0.0.1:4197/')
const dir = '.check/screens'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'],
})
const skeleton = poseRider().rig.skeleton
const errors = []
const curves = {
  515: ['#bend', 'Left bend'],
  678: ['#hairpin', 'Right hairpin'],
  802: ['#bend', 'Left bend'],
  1100: ['#sharp', 'Sharp right'],
  1344: ['#hairpin', 'Left hairpin'],
}

// Advance the animation clock by a known interval between control changes.
// Observe the joint palette and camera that actually reach WebGL, without
// exposing debug controls or physics state in the shipped game.
function observe(joints) {
  const gl = WebGL2RenderingContext.prototype
  const get = gl.getUniformLocation, put = gl.uniformMatrix4fv, upload = gl.texSubImage2D
  const locations = new WeakMap(), gpu = {}
  gl.getUniformLocation = function(program, name) {
    const location = get.call(this, program, name)
    if (location) locations.set(location, name)
    return location
  }
  gl.uniformMatrix4fv = function(location, transpose, data, ...rest) {
    const name = locations.get(location)
    if (name === 'projectionMatrix' || name === 'viewMatrix') gpu[name] = Array.from(data)
    return put.call(this, location, transpose, data, ...rest)
  }
  gl.texSubImage2D = function(...args) {
    const data = args.at(-1)
    if (data instanceof Float32Array && data.length === 16 * joints) gpu.palette = Array.from(data)
    return upload.apply(this, args)
  }
  let now = 0
  const native = window.requestAnimationFrame.bind(window), pending = []
  window.requestAnimationFrame = cb => pending.push(cb)
  window.tick = ms => new Promise(resolve => native(() => {
    now += ms
    pending.splice(0).forEach(cb => cb(now))
    resolve({
      ...gpu, s: document.querySelector('#progress').value, mode: document.body.dataset.state,
      cue: document.querySelector('#warning:not([hidden]) span')?.textContent,
      symbol: document.querySelector('#warning use').getAttribute('href'),
      left: document.querySelector('#warning svg').classList.contains('flip'),
      close: document.querySelector('#stance').textContent.startsWith('Close pass'),
    })
  }))
}

function measure(frame, state, maxima) {
  const { palette, projectionMatrix, viewMatrix } = frame
  const vp = new Matrix4().fromArray(projectionMatrix).multiply(new Matrix4().fromArray(viewMatrix))
  const matrix = name => {
    const index = skeleton.bones.findIndex(b => b.name === name)
    const rest = skeleton.boneInverses[index].clone().invert()
    return new Matrix4().fromArray(palette, 16 * index).multiply(rest)
  }
  function point(name, ...xyz) {
    const p = new Vector3(...xyz).applyMatrix4(matrix(name))
    const { x, y, z } = p.clone().applyMatrix4(vp)
    assert.ok(Math.max(Math.abs(x), Math.abs(y)) < .97 && z > 0 && z < 1,
      name + ' off camera at ' + state.s + 'm ' + JSON.stringify({x, y, z}))
    return p
  }
  function gap(name, d) {
    maxima[name] = Math.max(maxima[name] || 0, Math.abs(d) * 1000)
    assert.ok(Math.abs(d) < .0003, name + ' gap ' + d + 'm at ' + state.s)
  }
  point('head', 0, .26, 0)
  const deck = matrix('deck').invert()
  for (const i of SIDES) {
    gap('sole', point('foot' + i, 0, -SOLE, 0).applyMatrix4(deck).y)
    for (const j of SIDES) {
      const p = point('truck' + i, j * TRUCK, -WHEEL, 0)
      gap('wheel', p.y - surface(p, state.s).y)
    }
  }
  if (state.slide >= .9) {
    const p = point('hand' + state.slideSide, ...PUCK)
    gap('glove', p.y - surface(p, state.s).y)
    maxima.contacts++
  }
}

async function controller(page, touch) {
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

async function ride(label, width, height, touch) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('request', req => { if (new URL(req.url()).origin !== url.origin) errors.push(req.url()) })
  await page.addInitScript(observe, skeleton.bones.length)
  const tick = (ms = 0) => page.evaluate(dt => window.tick(dt), ms)
  const click = id => touch ? page.tap('#' + id) : page.click('#' + id)
  const snap = name => page.screenshot({path: dir + '/' + label + '-' + name + '.jpg', quality: 94})
  await page.goto(url.href)
  await page.waitForSelector('body[data-state=menu]')
  const renderer = await page.getAttribute('body', 'data-render')
  await tick()
  await snap('menu')
  await click('sound')
  assert.equal(await page.getAttribute('#sound', 'aria-label'), 'Enable sound')
  await click('sound')
  if (touch) await click('start')
  else await page.keyboard.press('Enter')
  assert.equal((await tick()).mode, 'riding')
  const drive = await controller(page, touch)
  const a = run(), maxima = { contacts: 0 }
  const captures = new Set(), plantedTurns = new Set()
  let frames = 0, carWarning
  while (a.status === 'riding' && ++frames < 1200) {
    const input = line(a, touch)
    // Take a second line on touch, holding the glove down through the
    // banking of all three hairpins after scrubbing speed on the approach.
    const bend = touch && bends.find(b => b.speed < 22 && a.s >= b.start - 14 && a.s < b.end + 6)
    if (bend) {
      input.slide = true
      input.tuck = false
      if (!a.slideSide) input.steer = bend.sign
    }
    await drive(input)
    for (let i = 0; i < Math.round(.1 / STEP); i++) step(a, input)
    const frame = await tick(100)
    assert.ok(Math.abs(frame.s - a.s) < .00001, label + ' at ' + a.time + 's ' + frame.s + ' vs ' + a.s)
    assert.equal(frame.mode, a.status)
    measure(frame, a, maxima)
    if (bend && a.s >= bend.start) {
      assert.equal(a.slideSide, bend.sign)
      assert.equal(a.slide, 1)
      assert.ok(a.speed * 3.6 > 55)
      if (a.s >= bend.end) assert.ok(a.drift >= bend.length)
      if (a.s >= bend.start + .5 * bend.length && !plantedTurns.has(bend.start)) {
        assert.ok(Math.abs(road(a.s).curve) > .018)
        plantedTurns.add(bend.start)
        await snap('turn-' + bend.start)
      }
    }
    if (frame.cue === 'Oncoming car') carWarning ??= a.time
    assert.doesNotMatch(frame.cue || '', /\d|km\/h|slide|brake/i)
    if (frame.cue && ['#bend', '#sharp', '#hairpin'].includes(frame.symbol)) {
      const turn = bends.find(b => b.start > a.s)
      assert.deepEqual([frame.symbol, frame.cue], curves[turn.start])
      assert.equal(frame.left, turn.sign < 0)
      const shot = 'cue-' + turn.start
      if (!captures.has(shot)) {
        captures.add(shot)
        await snap(shot)
      }
    }
    const toCar = a.carS - a.s
    const pass = a.s > 143 && a.s < 148 ? 'camper' : a.s > 313 && a.s < 318 ? 'works'
      : a.s > 910 && a.s < 915 ? 'narrow' : a.s > 933 && a.s < 938 ? 'gallery'
        : toCar > 4 && toCar < 9 ? 'oncoming' : frame.close ? 'near-miss'
          : frame.cue?.startsWith('Keep ') ? frame.cue.toLowerCase().replace(' ', '-') : ''
    if (Math.abs(toCar) <= 2.5) assert.ok(a.time - carWarning > 2, 'late traffic warning')
    if (pass && !captures.has(pass)) {
      captures.add(pass)
      await snap(pass)
    }
    const shot = a.slide === 1 ? (a.slideSide === 1 ? 'right' : 'left')
      : a.s > 1595 ? 'finish-line' : a.s > 1368 ? 'cliff' : a.s > 710 ? 'carve' : a.s > 240 ? 'sea'
        : a.s > 40 ? 'tuck' : ''
    if (shot && !captures.has(shot)) {
      captures.add(shot)
      await snap(shot)
    }
  }
  await drive()
  assert.equal(a.status, 'finish')
  if (touch) {
    assert.equal(plantedTurns.size, 3)
    assert.ok(a.longest > 120)
    assert.ok(captures.has('near-miss'))
  }
  for (const name of ['camper', 'works', 'keep-right', 'keep-left', 'oncoming', 'narrow', 'gallery']) assert.ok(captures.has(name))
  assert.ok(captures.has('left') && captures.has('right'))
  for (const start of Object.keys(curves)) assert.ok(captures.has('cue-' + start), 'Missing bend cue at ' + start)
  assert.ok(maxima.contacts > 10)
  await tick()
  await snap('finish')
  assert.equal(await page.textContent('#event'), 'New personal best')
  assert.equal(await page.textContent('#peak'), String(Math.round(a.peak * 3.6)))
  assert.equal(await page.textContent('#longest'), a.longest.toFixed(1))
  assert.equal((await tick(100)).s, LENGTH)
  await click('continue')
  assert.equal((await tick()).s, 0)
  await drive({ steer: -1, slide: true })
  let slideFrame
  for (let i = 0; i < 6; i++) slideFrame = await tick(100)
  await snap('hard-slide')
  await drive()
  if (touch) await click('pause')
  else await page.keyboard.press('Escape')
  const stopped = await tick()
  await snap('pause')
  assert.equal(stopped.mode, 'paused')
  assert.deepEqual(stopped.viewMatrix, slideFrame.viewMatrix)
  assert.deepEqual(stopped.palette, slideFrame.palette)
  assert.equal((await tick(100)).s, stopped.s)
  await click('continue')
  await tick()
  assert.ok((await tick(100)).s > stopped.s)
  if (touch) {
    await click('pause')
    await click('restart')
  } else await page.keyboard.press('r')
  assert.equal((await tick()).s, 0)
  // The unsteered rider must run straight off the first bend.
  let frame
  for (let i = 0; i < 50; i++) {
    frame = await tick(100)
    if (frame.mode === 'out') break
  }
  assert.equal(frame.mode, 'out')
  assert.ok(frame.s < 115)
  assert.equal(await page.textContent('h2'), 'Ran wide')
  await click('continue')
  assert.equal((await tick()).s, 0)
  // Follow the centre line straight into the first closure.
  const crash = run()
  while (crash.status === 'riding' && crash.s < 400) {
    const input = line(crash, false, [])
    await drive(input)
    for (let i = 0; i < 12; i++) step(crash, input)
    frame = await tick(100)
  }
  await drive()
  assert.equal(frame.mode, 'out')
  assert.equal(crash.hit, 'works')
  assert.equal(await page.textContent('h2'), 'Hit a barrier')
  await page.waitForTimeout(330)
  await snap('out')
  await click('continue')
  assert.ok(Math.abs((await tick()).s - retry(crash).s) < 1e-5)
  await click('pause')
  await click('menu')
  assert.equal((await tick()).mode, 'menu')
  await page.reload()
  await page.waitForSelector('body[data-state=menu]')
  assert.match(await page.textContent('#personal'), /^Best/)
  console.log({ label, renderer, frames, time: a.time.toFixed(3), peak: a.peak * 3.6, longest: a.longest,
    contacts: maxima.contacts, maxGapMm: { glove: maxima.glove, sole: maxima.sole, wheel: maxima.wheel } })
  await page.close()
}

try {
  await ride('desktop', 1440, 900, false)
  await ride('phone', 390, 844, true)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
