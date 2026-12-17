import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createGame } from '../server.js'
import { Match } from '../match.js'
import { move, trace, dir, STEP, LOAD, MAG, LIMIT } from '../public/world.js'
const idle = {
  seq: 0,
  yaw: 0,
  pitch: 0,
  f: 0,
  r: 0,
  shoot: false,
  ads: false,
  sprint: false,
  reload: false,
  jump: false,
}
function humans() {
  const m = new Match('TEST')
  for (let i = 0; i < 8; i++) m.join('p' + i)
  return m
}
function steps(m, t) {
  for (let i = 0; i < Math.ceil(t / STEP); i++) m.tick()
}

test('racks block travel and bullets, stairs lead to gallery', () => {
  const p = { x: 4.7, y: 0, z: 19, vy: 0, team: 0 }
  const q = { ...p, z: 12, team: 1, hp: 100 }
  assert.equal(trace(p, [q], dir(0, 0)).target, null)
  for (let i = 0; i < 100; i++) move(p, { ...idle, f: 1 })
  assert(p.z > 16.5 && p.z < 16.7)
  p.x = 13
  p.z = 19
  for (let i = 0; i < 115; i++) move(p, { ...idle, f: 1 })
  assert.equal(p.y, 3)
})
test('no duplicated inputs, teleporting, stale commands or excessive firing', () => {
  const m = humans(),
    p = m.players[0],
    i = { ...idle, life: p.life, shoot: true }
  for (const bad of [
    { f: 4 },
    { r: Infinity },
    { yaw: NaN },
    { life: 0 },
    { ads: 'yes' },
  ])
    m.input(p, { ...i, ...bad })
  assert.equal(p.inputs.length, 0)
  for (let seq = 0; seq < 10; seq++) {
    m.input(p, { ...i, seq })
    m.input(p, { ...i, seq })
  }
  assert.equal(p.inputs.length, 10)
  steps(m, 0.2)
  assert.equal(p.ammo, 28)
  m.input(p, { ...i, seq: 10, shoot: false, reload: true })
  m.tick()
  assert(p.load > 0)
  steps(m, LOAD + 0.02)
  assert.equal(p.ammo, MAG)
})
test('headshot, respawn protection, round reset', () => {
  const m = humans(),
    [p, q] = m.players
  m.shoot(p)
  assert.equal(q.hp, 100)
  steps(m, 2)
  m.shoot(p)
  assert.equal(q.hp, 0)
  assert.equal(m.scores[0], 1)
  assert.equal(p.kills, 1)
  assert.equal(q.deaths, 1)
  steps(m, 3.1)
  assert.equal(q.hp, 100)
  assert(q.shield > m.elapsed)
  m.scores[0] = LIMIT
  m.tick()
  assert(m.next)
  steps(m, 8.1)
  assert.deepEqual(m.scores, [0, 0])
  assert.equal(p.kills, 0)
})
test('teams balance, replacement and room capacity', () => {
  const m = humans()
  assert.equal(m.join('extra'), null)
  m.leave(m.players[5])
  assert(m.players[5].bot)
  assert.equal(m.join('new').id, 5)
})
test(
  'two socket clients share a private match, other lobby stays isolated',
  { timeout: 10000 },
  async (t) => {
    const game = createGame()
    game.http.listen(0, '127.0.0.1')
    await once(game.http, 'listening')
    const url = 'http://127.0.0.1:' + game.http.address().port
    const [a, b, c] = Array.from({ length: 3 }, () =>
      io(url, { forceNew: true }),
    )
    t.after(() => {
      for (const s of [a, b, c]) s.close()
      game.io.close()
    })
    const { code, id } = await a.emitWithAck('join', {
      mode: 'create',
      name: 'Araz',
    })
    assert.equal(code.length, 6)
    const invalid = await b.emitWithAck('join', {
      mode: 'join',
      code: 'INVALID',
    })
    assert(invalid.error)
    const other = await b.emitWithAck('join', {
      mode: 'join',
      code,
      name: 'Emil',
    })
    assert.equal(other.code, code)
    assert.notEqual(other.id, id)
    const quick = await c.emitWithAck('join', { mode: 'quick', name: 'Solo' })
    assert.equal(quick.code, '')
    const [privateRoom] = await once(b, 'state')
    const [publicRoom] = await once(c, 'state')
    assert.deepEqual(
      privateRoom.players.filter((p) => !p.bot).map((p) => p.name),
      ['Araz', 'Emil'],
    )
    assert.deepEqual(
      publicRoom.players.filter((p) => !p.bot).map((p) => p.name),
      ['Solo'],
    )
    const p = privateRoom.players[id]
    a.emit('input', { ...idle, life: p.life, f: 1, shoot: true })
    let packet
    do {
      ;[packet] = await once(b, 'state')
    } while (packet.players[id].ack < 0)
    assert(packet.players[id].z < p.z)
    assert.equal(packet.players[id].ammo, 29)
    assert(packet.events.some((e) => e.id === id))
    a.emit('leave')
    do {
      ;[packet] = await once(b, 'state')
    } while (!packet.players[id].bot)
  },
)
