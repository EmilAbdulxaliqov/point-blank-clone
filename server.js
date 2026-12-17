import { clips } from './public/audio.js'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { Server } from 'socket.io'
import { validKit } from './public/arsenal.js'
import { Match } from './match.js'
import { STEP } from './public/world.js'

const files = new Map()
for (const file of [
  'index.html',
  'cover.webp',
  'style.css',
  'game.js',
  'scene.js',
  'world.js',
  'arsenal.js',
  'audio.js',
  'synth-worker.js',
  'loadout.js',
  'models.js',
  'logo.svg',
  'grain.png',
]) {
  files.set('/' + file, 'public/' + file)
}
for (const clip of clips) {
  const path = 'sfx/' + clip + '.mp3'
  files.set('/' + path, 'public/' + path)
}
files.set('/', 'public/index.html')
files.set('/three.js', 'node_modules/three/build/three.module.js')
files.set('/three.core.js', 'node_modules/three/build/three.core.js')
files.set(
  '/merge.js',
  'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js',
)
for (const lang of ['latin', 'latin-ext']) {
  files.set(
    '/inter-' + lang + '.woff2',
    'node_modules/@fontsource-variable/inter/files/inter-' +
      lang +
      '-wght-normal.woff2',
  )
  files.set(
    '/anton-' + lang + '.woff2',
    'node_modules/@fontsource/anton/files/anton-' + lang + '-400-normal.woff2',
  )
}
const types = {
  mp3: 'audio/mpeg',
  png: 'image/png',
  js: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
}
export function createGame() {
  const rooms = new Map()
  const http = createServer(async (req, res) => {
    const path = files.get(req.url.split('?')[0])
    if (!path) {
      res.writeHead(404).end()
      return
    }
    try {
      const buf = await readFile(new URL(path, import.meta.url))
      res.writeHead(200, {
        'Content-Type': types[path.split('.').pop()],
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(buf)
    } catch {
      res.writeHead(404).end()
    }
  })
  const io = new Server(http, { maxHttpBufferSize: 8192, pingTimeout: 10000 })
  io.on('connection', (socket) => {
    let room, player
    function leave() {
      if (!room) return
      socket.leave(room.code)
      room.leave(player)
      if (room.players.every((p) => p.bot)) rooms.delete(room.code)
      room = player = null
    }
    socket.on('join', (data, ack) => {
      if (typeof ack !== 'function' || room) return
      if (data?.kit !== undefined && !validKit(data.kit))
        return ack({ error: 'Silah dəstini yenidən seç.' })
      const name =
        (typeof data?.name === 'string' ? data.name : '')
          .replace(/[^\p{L}\p{N} _-]/gu, '')
          .trim()
          .slice(0, 16) || 'Oyunçu'
      let match
      if (data?.mode === 'join') {
        match = rooms.get(
          (typeof data.code === 'string' ? data.code : '').toUpperCase(),
        )
        if (!match || match.public)
          return ack({ error: 'Otaq tapılmadı. Kodu yoxla.' })
      } else if (data?.mode === 'quick')
        match = [...rooms.values()].find(
          (r) => r.public && r.players.some((p) => p.bot),
        )
      if (!match) {
        if (rooms.size >= 64) return ack({ error: 'Server doludur.' })
        let code
        do {
          code = randomBytes(3).toString('hex').toUpperCase()
        } while (rooms.has(code))
        match = new Match(code)
        match.public = data?.mode === 'quick'
        rooms.set(code, match)
      }
      player = match.join(name, data?.gun, data?.kit)
      if (!player) return ack({ error: 'Otaq doludur.' })
      room = match
      socket.join(room.code)
      ack({ id: player.id, code: room.public ? '' : room.code })
    })
    socket.on('kit', (kit) => {
      if (room) room.configure(player, kit)
    })
    socket.on('input', (i) => {
      if (room) room.input(player, i)
    })
    socket.on('leave', leave)
    socket.on('disconnect', leave)
  })
  let frame = 0
  const timer = setInterval(() => {
    frame++
    for (const room of rooms.values()) {
      room.tick()
      if (frame % 2 === 0) io.to(room.code).emit('state', room.snapshot())
    }
  }, STEP * 1000)
  http.on('close', () => clearInterval(timer))
  return { http, io }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000)
  createGame().http.listen(port, '0.0.0.0', () =>
    console.log('ARXİV • http://localhost:' + port),
  )
}
