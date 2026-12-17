import { guns } from '../public/arsenal.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createGame } from '../server.js'
import { Match } from '../match.js'
import {
  move,
  trace,
  dir,
  STEP,
  LOAD,
  MAG,
  LIMIT,
  BRIDGE,
  wallHit,
} from '../public/world.js'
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

test('racks block travel and bullets on the reading floor', () => {
  const p = { x: 3.8, y: 0, z: 10, vy: 0, team: 0 }
  const q = { ...p, z: 3, team: 1, hp: 100 }
  assert.equal(trace(p, [q], dir(0, 0)).target, null)
  for (let i = 0; i < 100; i++) move(p, { ...idle, f: 1 })
  assert(p.z > 9.55 && p.z < 9.68)
})
function walk(p, f, r, count) {
  for (let i = 0; i < count; i++) move(p, { ...idle, f, r })
}
test('all spawns on elevated bases, both main stairs are bidirectional', () => {
  const m = humans()
  for (const p of m.players) assert.equal(p.y, 3)
  for (const p of m.players.slice(0, 2)) {
    const s = Math.sign(p.z)
    walk(p, s, 0, 110)
    assert.equal(p.y, 0)
    walk(p, -s, 0, 110)
    assert.equal(p.y, 3)
  }
})
test('both side staircases lead onto glass, with a separate route under it', () => {
  for (const side of [-1, 1])
    for (const team of [-1, 1]) {
      const p = { x: side * 13, z: team * 19, y: 3, vy: 0 }
      walk(p, team, 0, 198)
      assert.equal(p.y, BRIDGE)
      walk(p, 0, -side, 90)
      assert.equal(p.y, BRIDGE)
      assert(Math.abs(p.x) < 5)
      const below = { ...p, y: 0 }
      walk(below, 0, side, 16)
      assert.equal(below.y, 0)
      assert(Math.abs(wallHit([5, 7, 0], [0, -1, 0]) - (7 - BRIDGE)) < 1e-8)
      walk(p, 1, 0, 59)
      assert.equal(p.y, 2.85) // The player lands on the shelving.
      walk(p, 0, side, 36)
      assert.equal(p.y, 0)
    }
})
test('base ledges allow a drop to the reading room', () => {
  const p = { x: 7.7, z: 19, y: 3, vy: 0 }
  walk(p, 1, 0, 70)
  assert.equal(p.y, 0)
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
  q.x = p.x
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
      gun: 1,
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
      gun: 20,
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
    assert.equal(packet.players[id].gun, 1)
    assert.equal(packet.players[id].ammo, 4)
    assert(packet.events.some((e) => e.id === id && e.gun === 1))
    a.emit('input', { ...idle, seq: 1, life: p.life, gun: 2 })
    do {
      ;[packet] = await once(b, 'state')
    } while (packet.players[id].ack < 1)
    assert.equal(packet.players[id].gun, 2)
    assert.equal(packet.players[id].ammo, guns[2].mag)
    // The other player should see both the crouch and the grenade in flight.
    b.emit('input', {
      ...idle,
      gun: 20,
      life: packet.players[other.id].life,
      alt: true,
      crouch: true,
    })
    do {
      ;[packet] = await once(a, 'state')
    } while (packet.players[other.id].ack < 0)
    assert.equal(packet.players[other.id].ammo, 2)
    assert.equal(packet.players[other.id].crouch, true)
    assert.equal(packet.flying[0].gun, 20)
    assert(packet.events.some((e) => e.action === 'throw' && e.id === other.id))
    a.emit('leave')
    do {
      ;[packet] = await once(b, 'state')
    } while (!packet.players[id].bot)
  },
)

function duel(gun, distance = 4) {
  const m = humans()
  const [p, q] = m.players
  Object.assign(p, { x: 0, y: 0, z: 9, pitch: Math.atan2(-0.5, distance) })
  Object.assign(q, { x: 0, y: 0, z: 9 - distance, shield: 0 })
  m.equip(p, gun)
  steps(m, 0.4)
  return { m, p, q }
}
test('switching preserves magazines and cannot bypass the AWP timer', () => {
  const { m, p, q } = duel(1)
  m.shoot(p, true)
  assert.equal(q.hp, 0)
  const ready = p.fire
  m.equip(p, 0)
  assert.equal(p.fire, ready)
  steps(m, 0.35)
  m.equip(p, 1)
  assert.equal(p.ammo, 4)
  steps(m, 0.35)
  for (const bad of [-1, 1.2, '0', guns.length, {}]) m.equip(p, bad)
  assert.equal(p.gun, 1)
})
test('Şaxta slows horizontal speed by 15% without stacking or disabling jumping', () => {
  const { m, p, q } = duel(2)
  function checkSpeed(ratio) {
    for (const mode of [{}, { sprint: true }, { ads: true }]) {
      const actual = { ...q },
        normal = { ...q, chill: 0 }
      const input = { ...idle, ...mode, f: 1, jump: true }
      move(actual, input)
      move(normal, input)
      assert(Math.abs(actual.z - q.z - (normal.z - q.z) * ratio) < 1e-8)
      assert(actual.y > 0 && actual.y === normal.y)
    }
  }
  m.shoot(p)
  checkSpeed(0.85)
  steps(m, 0.4)
  m.shoot(p)
  checkSpeed(0.85)
  steps(m, 0.78)
  checkSpeed(0.85)
  steps(m, 0.24)
  checkSpeed(1)
  assert.equal(q.chill, 0)
})
test('confirmed damage is capped by remaining health and does not include overkill', () => {
  const { m, p, q } = duel(1)
  q.hp = 43
  m.shoot(p, true)
  assert.equal(m.events[0].damage, 43)
  assert.equal(m.events[0].kill, true)
})
test('a miss carries the impact surface for directional audio and particles', () => {
  const { m, p } = duel(0)
  p.pitch = -1.45
  m.shoot(p)
  assert.equal(m.events[0].surface, 'stone')
  assert(Math.abs(m.events[0].end[1]) < 1e-8)
  assert.equal(m.events[0].damage, undefined)
  p.x = 4
  p.z = 0
  p.y = BRIDGE
  p.pitch = -1.5
  m.shoot(p)
  assert.equal(m.events[1].surface, 'glass')
})
test('a light automatic gives a mobility boost, a shotgun fires 8 pellets with one shell', () => {
  const fast = duel(3).p,
    normal = duel(0).p
  walk(fast, 1, 0, 10)
  walk(normal, 1, 0, 10)
  assert(fast.z < normal.z)
  const { m, p, q } = duel(4, 2)
  m.shoot(p)
  assert.equal(q.hp, 0)
  assert.equal(p.ammo, 6)
  assert.equal(m.events.length, 1)
  assert.equal(p.kills, 1)
})
test('burn ticks expire and can award exactly one kill', () => {
  for (const hp of [100, 49]) {
    const { m, p, q } = duel(5)
    q.hp = hp
    m.shoot(p)
    steps(m, 2.2)
    assert.equal(q.hp, Math.max(0, hp - 50))
    assert.equal(p.kills, hp === 49 ? 1 : 0)
    assert.equal(q.burn, 0)
  }
})
test('healing caps at 100, chain lightning only hits a nearby opponent', () => {
  const { m, p, q } = duel(6)
  p.hp = 95
  m.shoot(p)
  assert.equal(p.hp, 100)
  const ally = m.players[2],
    other = m.players[3]
  Object.assign(other, { x: 1.4, z: q.z, y: 0, shield: 0 })
  Object.assign(ally, { x: -1, z: q.z, y: 0, shield: 0 })
  m.equip(p, 7)
  steps(m, 0.34)
  m.shoot(p)
  assert.equal(other.hp, 78)
  assert.equal(ally.hp, 100)
})
