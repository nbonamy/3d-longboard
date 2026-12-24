import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { line } from './line.js'
import { controller } from './controller.js'
import { stubAnalytics, checkAnalytics } from './analytics.js'
import { time } from '../src/hud.js'
import { totalTime } from '../src/run.js'
import { result } from '../src/race.js'
import { LENGTH } from '../src/road.js'

const url = new URL(process.env.GAME_URL || 'http://127.0.0.1:4197/')
const relay = process.argv.includes('--relay')
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname))
const dir = relay ? '.check/multiplayer-relay' : '.check/multiplayer'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'],
})
const errors = []
let data, packets = 0, bytes = 0, connections = 0
const snap = (page, name) => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })

async function open(touch) {
  const page = await browser.newPage({ hasTouch: touch, isMobile: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 } })
  await stubAnalytics(page)
  page.setDefaultTimeout(10000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', req => { if (new URL(req.url()).origin !== url.origin) errors.push(req.url()) })
  // Observe the actual host checkpoints. Steer both boards through browser
  // inputs, at wall-clock speed, without any test controls in the game.
  page.on('websocket', ws => {
    if (!ws.url().endsWith('/api/realtime')) return
    connections++
    if (!touch) ws.on('framesent', ({ payload }) => {
      const msg = JSON.parse(payload)
      if (msg.type !== 'snapshot') return
      data = msg.body.data
      packets++
      bytes += payload.length
    })
  })
  await page.addInitScript(websocketOnly => {
    if (websocketOnly) window.RTCPeerConnection = undefined
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args)
        if (this.url.endsWith('/api/realtime')) window.disconnect = () => this.close(4080)
      }
    }
  }, relay)
  await page.goto(url.href)
  await page.waitForSelector('body[data-state=menu]')
  await page.click('#multiplayer')
  return page
}

async function race(host, guest) {
  assert.equal(connections, 0)
  await guest.fill('#invite', '000000')
  await guest.tap('#join')
  await guest.waitForSelector('#room-message.error')
  assert.match(await guest.innerText('#room-message'), /No room/)
  await host.fill('#initials', 'ace')
  await host.click('#create')
  await host.waitForSelector('#copy-code')
  const code = await host.innerText('#code')
  assert.match(code, /^[A-Z0-9]{6}$/)
  await host.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  await host.click('#copy-code')
  await host.waitForFunction(() => document.getElementById('room-message').textContent === 'Code copied')
  await guest.fill('#initials', 'max')
  await guest.fill('#invite', code.toLowerCase())
  await guest.tap('#join')
  await host.waitForSelector('#race')
  await guest.waitForSelector('#copy-code')
  assert.equal(await guest.innerText('#code'), code)
  assert.equal(await guest.isVisible('#race'), false)
  assert.equal(await guest.innerText('#theirs strong'), 'ACE')
  await snap(host, 'lobby')
  await host.click('#race')
  await Promise.all([host, guest].map(p => p.waitForSelector('body[data-state=race]')))
  const [keyboard, touch] = await Promise.all([controller(host, false), controller(guest, true)])
  assert.equal(await host.innerText('#rival'), 'MAX')
  assert.equal(await guest.innerText('#rival'), 'ACE')
  await Promise.all([snap(host, 'grid'), snap(guest, 'phone-grid')])
  for (const p of [host, guest]) await checkAnalytics(p)
  await host.waitForFunction(() => document.getElementById('progress').value > 6)
  await guest.tap('#pause')
  await host.waitForSelector('#race')
  assert.equal(await host.textContent('#race span'), 'Resume')
  const frozen = data.state.tick
  await wait(250)
  assert.equal(data.state.tick, frozen)
  for (const p of [host, guest]) await checkAnalytics(p, 'race', 'pause')
  assert.equal(await guest.isVisible('#race'), false)
  await host.click('#race')

  let crashed = false, recovering = false, watching = false, drafting = false
  let impact
  let next = 100
  const started = Date.now()
  while (data.phase !== 'finished' && Date.now() - started < 125000) {
    const { host: a, guest: b } = data.state
    if (!crashed && b.penalty > 0) {
      crashed = true
      impact = b.s
      assert.equal(b.status, 'riding')
      await guest.waitForSelector('#penalty', { timeout: 1000 })
      assert.equal(await guest.innerText('#penalty'), '+2 s')
      await snap(guest, 'penalty')
    }
    if (crashed && b.s > impact + 10) recovering = true
    const forceCrash = !crashed && b.s > 1155
    const input = line(b, true)
    if (b.s < 44) input.tuck = false
    // Leave enough daylight on the relay ride to follow the second finisher.
    if (relay && b.s > 1430) {
      input.slide = true
      input.tuck = false
    }
    if (!drafting && b.draft > .35) {
      drafting = true
      await snap(guest, 'drafting')
    }
    await Promise.all([
      keyboard(a.status === 'riding' ? line(a) : {}),
      touch(forceCrash ? { steer: 1 } : b.status === 'riding' ? input : {}),
    ])
    if (a.status === 'finish' && !watching && await host.isVisible('body[data-watching]')) {
      watching = true
      await checkAnalytics(host, 'race', 'pause', 'resume', 'finish')
      await snap(host, 'watching')
    }
    if (a.s >= next) {
      console.log(next + 'm', Math.round(b.s) + 'm', a.time.toFixed(1), a.status, b.status)
      if ([100, 500, 700, 1100, 1300].includes(next))
        await snap(next === 700 ? guest : host, 'race-' + next)
      next += 100
    }
    await wait(55)
  }
  await keyboard()
  await touch()
  assert.equal(data.phase, 'finished')
  assert.ok(crashed && recovering && drafting)
  const { host: a, guest: b } = data.state
  assert.equal(a.s, LENGTH)
  assert.equal(b.s, LENGTH)
  assert.ok(a.longest > 10 && b.longest > 10)
  if (relay || b.time > a.time + 1.5) assert.ok(watching)
  await Promise.all([host, guest].map(p => p.waitForSelector('body[data-state=room]')))
  assert.equal(await host.innerText('#mine span'), time(totalTime(a)))
  assert.equal(await guest.innerText('#theirs span'), time(totalTime(a)))
  assert.equal(await guest.innerText('#mine span'), time(totalTime(b)))
  assert.equal(await host.innerText('#theirs span'), time(totalTime(b)))
  assert.equal(await host.textContent('#room-title'), result(a, b))
  assert.equal(await guest.textContent('#room-title'), result(b, a))
  assert.equal(await guest.innerText('#mine small'), '+' + b.penalty + ' s')
  assert.equal(await host.textContent('#race span'), 'Rematch')
  await Promise.all([snap(host, 'finish'), snap(guest, 'phone-finish')])
  const first = ['race', 'pause', 'resume', 'finish']
  for (const p of [host, guest]) await checkAnalytics(p, ...first)
  console.log({ seconds: [totalTime(a), totalTime(b)], penalties: [a.penalty, b.penalty], slides: [a.longest, b.longest], packets, bytes, watching, drafting, relay })

  await host.click('#race')
  await guest.waitForSelector('body[data-state=race]')
  // The screen changes before the first frame clears the previous
  // finish distance. Wait for the new grid before testing progress.
  await Promise.all([host, guest].map(p =>
    p.waitForFunction(() => document.getElementById('progress').value === 0)))
  for (const p of [host, guest]) await checkAnalytics(p, ...first)
  assert.equal(data.round, 2)
  assert.ok(data.state.host.x > 0 && data.state.guest.x < 0)
  assert.equal(data.state.guest.time, 0)
  assert.equal(data.state.guest.penalty, 0)
  for (const page of [guest, host]) {
    const from = data.state.host.s
    await host.waitForFunction(s => document.getElementById('progress').value > s + 8, from)
    const before = connections
    await page.evaluate(() => window.disconnect())
    await guest.waitForSelector('body[data-state=room]')
    await host.waitForSelector('#race')
    assert.ok(connections > before, 'new socket after disconnect')
    assert.equal(await host.textContent('#race span'), 'Resume')
    assert.equal(await host.textContent('#code'), code)
    await host.click('#race')
    await guest.waitForSelector('body[data-state=race]')
  }
  await host.keyboard.press('Escape')
  await host.click('#leave')
  await guest.waitForFunction(() => document.getElementById('room-title').textContent === 'Room closed')
  await guest.tap('#leave')
  for (const p of [host, guest]) {
    await checkAnalytics(p, ...first, 'race', 'pause', 'resume', 'pause', 'quit')
    assert.equal(await p.getAttribute('body', 'data-state'), 'menu')
    assert.equal(await p.textContent('#personal'), '')
    await p.click('#start')
    await p.waitForSelector('body[data-state=riding]')
    assert.equal(await p.isVisible('#standing'), false)
  }
  assert.deepEqual(errors, [])
}

try {
  const [host, guest] = await Promise.all([open(false), open(true)])
  await race(host, guest)
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
}
