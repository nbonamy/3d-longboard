import assert from 'node:assert/strict'

// Intercept both routes and record the exact arguments passed by the game.
export async function stubAnalytics(page, ready) {
  await page.route('**/api/analytics*', async route => {
    if (!route.request().url().endsWith('/api/analytics.js')) return route.abort()
    await ready
    await route.fulfill({
      contentType: 'text/javascript',
      body: `export function analytics(game) {
        const log = window.rideLog ??= []
        log.push(game)
        return Object.fromEntries(['start', 'pause', 'resume', 'finish', 'quit'].map(action =>
          [action, (...args) => log.push([action, ...args])]))
      }`,
    })
  })
}

export async function checkAnalytics(page, ...events) {
  const expected = events.map(event => event === 'solo' || event === 'race'
    ? ['start', { mode: 'downhill', multiplayer: event === 'race' }] : [event])
  assert.deepEqual(await page.evaluate(() => window.rideLog), ['sundive', ...expected])
}

export async function checkAnalyticsFailures(browser, url) {
  for (const missing of [true, false]) {
    const page = await browser.newPage({ viewport: { width: 800, height: 480 } })
    const errors = [], requests = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/api/analytics*', route => {
      requests.push(route.request().method())
      if (missing) return route.fulfill({ status: 404 })
      if (route.request().method() === 'POST') return route.abort()
      return route.fulfill({
        contentType: 'text/javascript',
        body: `export function analytics() {
          return { start: () => fetch('/api/analytics', { method: 'POST' }), pause() {}, quit() {} }
        }`,
      })
    })
    await page.goto(url.href)
    await page.click('#start')
    await page.waitForFunction(() => document.getElementById('progress').value > 6)
    await page.click('#pause')
    await page.click('#menu')
    await page.waitForSelector('body[data-state=menu]')
    assert.deepEqual(requests, missing ? ['GET'] : ['GET', 'POST'])
    assert.deepEqual(errors, [])
    await page.close()
  }
}
