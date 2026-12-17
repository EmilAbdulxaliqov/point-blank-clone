import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createGame } from '../server.js'
import { Match } from '../match.js'
import {
  guns,
  defaultKit,
  validKit,
  slotOf,
  spareRounds,
} from '../public/arsenal.js'
import { STEP } from '../public/world.js'
const idle = {
  f: 0,
  r: 0,
  yaw: 0,
  pitch: 0,
  ads: false,
  jump: false,
  reload: false,
  shoot: false,
  sprint: false,
}
function fixture(kit = defaultKit) {
  const m = new Match('kit')
  const p = m.join('Test', 0, kit)
  for (let i = 1; i < 8; i++) m.join('Test' + i)
  function tick(extra = {}) {
    m.input(p, { ...idle, slot: 0, life: p.life, seq: p.ack + 1, ...extra })
    m.tick()
  }
  function wait(seconds) {
    for (let j = 0; j < Math.ceil(seconds / STEP); j++) m.tick()
  }
  return { m, p, tick, wait }
}
test('each of the four slots accepts only its own type, even after joining', () => {
  assert.deepEqual(defaultKit, [0, 8, 14, 20])
  const kit = [2, 13, 19, 22]
  const { m, p, tick, wait } = fixture(kit)
  assert(validKit(kit))
  for (const bad of [
    null,
    [],
    [0, 1, 2, 3],
    [0, 8, 14, 24],
    [0, 8, 14, '20'],
    [...kit, 0],
    new Array(4),
  ]) {
    assert(!validKit(bad))
    assert(!m.configure(p, bad))
    assert.deepEqual(p.kit, kit)
  }
  for (const slot of [1, 2, 3, 0]) {
    tick({ slot, gun: 7 })
    assert.equal(p.gun, kit[slot])
    assert.equal(slotOf(p.gun), slot)
    wait(0.4)
  }
  const ack = p.ack
  tick({ slot: 4 })
  assert.equal(p.ack, ack)
  m.equip(p, 7)
  assert.equal(p.gun, kit[0])
})
test('partial reload transfers exactly the missing rounds, switching does not duplicate ammunition', () => {
  const { p, m, tick, wait } = fixture()
  tick({ shoot: true })
  tick({ reload: true })
  wait(2)
  assert.deepEqual([p.ammo, p.reserves[0]], [30, 89])
  tick({ shoot: true })
  tick({ reload: true })
  tick({ slot: 1 })
  wait(2)
  assert.equal(p.ammo, 17)
  assert.equal(m.snapshot().players[0].reserve, 34)
  tick()
  assert.deepEqual([p.ammo, p.reserves[0]], [29, 89])
  wait(0.4)
  m.configure(p, [1, 9, 15, 21])
  tick()
  assert.equal(p.ammo, 5)
  wait(0.4)
  m.configure(p, defaultKit)
  tick()
  assert.deepEqual([p.ammo, p.reserves[0]], [29, 89])
})
test('holding fire cycles every firearm, runs dry and cannot reload from an empty reserve', () => {
  for (let i = 0; i < 14; i++) {
    const slot = slotOf(i)
    const kit = [...defaultKit]
    kit[slot] = i
    const { m, p, tick, wait } = fixture(kit)
    tick({ slot })
    wait(0.4)
    const w = guns[i]
    const total = w.mag + spareRounds(w)
    const limit = Math.ceil((total * w.interval + 4 * w.load + 3) / STEP)
    for (let n = 0; n < limit; n++) tick({ slot, shoot: true, ads: true })
    assert.equal(
      m.events.filter((e) => e.id === 0 && !e.secondary).length,
      total,
      w.name,
    )
    tick({ slot, reload: true })
    wait(3)
    assert.deepEqual([p.ammo, p.reserves[i], p.load], [0, 0, 0], w.name)
    m.spawn(p)
    assert.equal(p.gun, kit[0])
    assert.equal(p.reserves[i], spareRounds(w))
  }
})
test('a short last magazine can fire and no shells are manufactured', () => {
  const { p, tick, wait } = fixture()
  p.ammo = 1
  p.reserves[0] = 4
  tick({ shoot: true })
  assert(p.load)
  wait(2)
  assert.equal(p.ammo, 4)
  assert.equal(p.reserves[0], 0)
})
test(
  'server enforces the edited loadout and publishes the active reserve',
  { timeout: 8000 },
  async (t) => {
    const game = createGame()
    game.http.listen(0, '127.0.0.1')
    await once(game.http, 'listening')
    const a = io('http://127.0.0.1:' + game.http.address().port, {
      forceNew: true,
    })
    t.after(() => {
      a.close()
      game.io.close()
    })
    const bad = await a.emitWithAck('join', {
      mode: 'quick',
      kit: [1, 2, 3, 4],
    })
    assert(bad.error)
    const { id } = await a.emitWithAck('join', {
      mode: 'quick',
      kit: [1, 10, 17, 23],
    })
    const [s] = await once(a, 'state')
    const player = s.players[id]
    assert.deepEqual([player.gun, player.ammo, player.reserve], [1, 5, 15])
    a.emit('kit', [2, 12, 16, 21])
    a.emit('input', { ...idle, slot: 1, seq: 0, life: player.life })
    let other
    do {
      const [packet] = await once(a, 'state')
      other = packet.players[id]
    } while (other.ack < 0)
    assert.deepEqual([other.gun, other.ammo, other.reserve], [12, 2, 4])
    assert(!('reserves' in other || 'kit' in other))
  },
)
test('a bot cannot see through a shelf or snap around to a silent player behind it', () => {
  const m = new Match('bot')
  const [p, q] = m.players
  for (const other of m.players.slice(2)) other.hp = 0
  Object.assign(p, { x: 0, y: 0, z: 6, yaw: 0 })
  Object.assign(q, { x: 0, y: 0, z: 10 })
  const i = m.bot(p)
  assert(!p.enemy && !i.shoot)
  assert(Math.abs(i.yaw) <= 0.11)
  Object.assign(p, { x: 2.6, y: 0, z: 6, yaw: -Math.PI / 2, think: 0 })
  Object.assign(q, { x: 5, y: 0, z: 6 })
  assert(!m.bot(p).shoot && !p.enemy)
})

test('drawing a pistol during the AWP bolt cycle allows immediate sidearm fire but not a second sniper shot', () => {
  const { p, tick, wait } = fixture([1, 8, 14, 20])
  tick({ shoot: true })
  const bolt = p.fire
  tick({ slot: 1 })
  wait(0.32)
  tick({ slot: 1, shoot: true })
  assert.equal(p.ammo, 16)
  tick({ slot: 0 })
  wait(0.32)
  tick({ shoot: true })
  assert.equal(p.fire, bolt)
  assert.equal(p.ammo, 4)
  wait(0.7)
  tick({ shoot: true })
  assert.equal(p.ammo, 3)
})
