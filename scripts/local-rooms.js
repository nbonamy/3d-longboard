import { EventEmitter } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Only Vite uses this adapter. The built game always talks to the same-origin
// /api/multiplayer.js client and /api/realtime endpoint.
export function localRooms() {
  const sibling = resolve('../3d-games-server')
  const client = resolve(sibling, 'public/3d-games/api/multiplayer.js')
  const target = process.env.GAMES_API || 'http://127.0.0.1:8787'
  if (process.env.GAMES_API || !isBuiltin('node:sqlite') || !existsSync(client) || !existsSync(resolve(sibling, 'node_modules/ws'))) {
    return { server: { proxy: { '/api': { target, ws: true } } } }
  }

  async function configure({ httpServer, middlewares }) {
    if (!httpServer) return
    const load = name => import(pathToFileURL(resolve(sibling, 'server', name)).href)
    const { attachRooms } = await load('rooms.mjs')
    const { games } = await load('records.mjs')
    // An isolated room registry in this preview process. No records service,
    // database, shared server process or sibling files are changed.
    if (!games.includes('sundive')) games.push('sundive')
    const upgrades = new EventEmitter()
    const stop = attachRooms(upgrades, {})
    httpServer.on('upgrade', (req, socket, head) => {
      if (req.url === '/api/realtime') upgrades.emit('upgrade', req, socket, head)
    })
    httpServer.once('close', stop)
    const source = readFileSync(client)
    middlewares.use('/api/multiplayer.js', (_, res) => {
      res.setHeader('Content-Type', 'text/javascript')
      res.end(source)
    })
  }
  return {
    server: { proxy: { '/api/analytics': target } },
    plugins: [{ name: 'sundive-rooms', configureServer: configure, configurePreviewServer: configure }],
  }
}
