import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Match, valid } from '../match.js'
import { detonate } from '../combat.js'
import { guns, THROW_COUNT, GRENADE_COUNT } from '../public/arsenal.js'
import { STEP, move, trace, dir, eyeHeight } from '../public/world.js'

function duel(gun, distance = 4) {
  const m = new Match('DUEL')
  for (let i = 0; i < 8; i++) m.join('player' + i, gun)
  const [p, q, friend] = m.players
  Object.assign(p, { x: 0, y: 0, z: 9, shield: 0 })
  Object.assign(q, { x: 0, y: 0, z: 9 - distance, shield: 0 })
  const idle = {
    seq: 0,
    life: p.life,
    f: 0,
    r: 0,
    yaw: 0,
    pitch: 0,
    ads: false,
    sprint: false,
    jump: false,
    shoot: false,
    reload: false,
  }
  function input(extra) {
    m.input(p, { ...idle, seq: p.ack + 1, gun: p.gun, ...extra })
    m.tick()
  }
  function wait(seconds) {
    for (let i = 0; i < Math.ceil(seconds / STEP); i++) m.tick()
  }
  return { m, p, q, friend, idle, input, wait }
}

test('crouch changes the head and body hitboxes, jump releases the crouch', () => {
  const { p, q, idle } = duel(8)
  assert(trace(p, [q], dir(0, 0)).head)
  move(q, { ...idle, crouch: true })
  assert(eyeHeight(q) < eyeHeight(p))
  assert.equal(trace(p, [q], dir(0, 0)).target, null)
  move(p, { ...idle, crouch: true })
  assert(trace(p, [q], dir(0, 0)).head)
  move(p, { ...idle, crouch: true, jump: true })
  assert(!p.crouch && p.vy > 0)
  assert(!valid({ ...idle, crouch: 1 }))
  assert(!valid({ ...idle, alt: 'throw' }))
})

test('pistol magazines, body damage and fire intervals are authoritative', () => {
  for (let i = 8; i < 14; i++) {
    const { p, q, input } = duel(i, 1.5)
    input({ shoot: true, pitch: Math.atan2(-0.5, 1.5) })
    assert.equal(
      q.hp,
      Math.max(0, 100 - guns[i].damage * (guns[i].pellets || 1)),
    )
    input({ shoot: true })
    assert.equal(p.ammo, guns[i].mag - 1)
  }
})
test('blades have distinct reach and melee remains available with empty throw stock', () => {
  for (let i = 14; i < 20; i++) {
    const { p, q, input, wait } = duel(i, guns[i].reach + 0.2)
    p.knives = p.ammo = 0
    input({ shoot: true })
    assert.equal(q.hp, 100)
    wait(1)
    q.z += 0.5
    input({ shoot: true })
    assert.equal(q.hp, 100 - guns[i].damage)
    assert.equal(p.load, 0)
  }
})
test('a thrown knife follows its trajectory after switching weapons', () => {
  const { m, p, q, input, wait } = duel(14)
  input({ alt: true, pitch: -0.14 })
  const packet = m.snapshot()
  assert.equal(packet.flying.length, 1)
  assert.equal(packet.events[0].action, 'throw')
  assert.equal(p.ammo, THROW_COUNT - 1)
  input({ gun: 8 })
  wait(0.25)
  assert.equal(q.hp, 100 - guns[14].thrown)
  assert(m.events.some((e) => e.action === 'land' && e.hit === q.id))
  assert.equal(m.flying.length, 0)
  assert.equal(p.ammo, guns[8].mag)
  wait(0.14)
  input({ gun: 19 })
  assert.equal(p.ammo, THROW_COUNT - 1)
})
test('shelves block knives and explosions', () => {
  const { m, p, q, input, wait } = duel(15)
  Object.assign(p, { x: 2.6, z: 6 })
  Object.assign(q, { x: 5, z: 6 })
  input({ alt: true, yaw: -Math.PI / 2 })
  wait(0.4)
  assert(m.events.some((e) => e.action === 'land' && e.surface === 'wood'))
  detonate(m, { owner: p.id, pos: [p.x, 1, 6], gun: 20 })
  assert.equal(q.hp, 100)
})
test('grenades bounce, detonate once, and share a finite per-life stock', () => {
  const { m, p, input, wait } = duel(20)
  input({ alt: true, pitch: -0.71 })
  wait(0.75)
  assert(m.events.some((e) => e.action === 'bounce'))
  assert.equal(m.flying.length, 1)
  wait(0.6)
  assert.equal(m.flying.length, 0)
  assert.equal(m.events.filter((e) => e.action === 'blast').length, 1)
  input({ gun: 21 })
  assert.equal(p.ammo, GRENADE_COUNT - 1)
  wait(0.4)
  for (let j = 0; j < GRENADE_COUNT; j++) {
    input({ shoot: true, reload: true })
    wait(1.2)
  }
  assert.equal(
    m.events.filter((e) => e.action === 'blast').length,
    GRENADE_COUNT,
  )
  assert.equal(p.ammo, 0)
  assert(!p.load)
  m.spawn(p)
  assert.equal(p.ammo, GRENADE_COUNT)
})
test('blast, slow, burn and heal respect teams and timers', () => {
  for (let gun = 20; gun <= 23; gun++) {
    const { m, p, q, friend, wait } = duel(gun, 1)
    Object.assign(friend, { x: 1, z: 8, y: 0, hp: 40, shield: 0 })
    p.hp = 80
    detonate(m, { owner: p.id, pos: [0, 1, 8], gun })
    assert.equal(p.hp, gun === 23 ? 100 : 80)
    assert.equal(friend.hp, gun === 23 ? 85 : 40)
    if (gun === 20) assert.equal(q.hp, 0)
    if (gun === 21) assert.equal(q.chill, 2)
    if (gun === 22) assert.equal(q.burn, 2)
    if (gun === 23) assert.equal(q.hp, 100)
    const hp = q.hp
    wait(2.1)
    assert.equal(q.hp, hp - (gun === 22 ? 20 : 0))
    assert(!q.burn && !q.chill)
  }
})
test('an owner leaving cannot give a replacement their live grenade', () => {
  const { m, p, input } = duel(20)
  input({ shoot: true })
  assert.equal(m.flying.length, 1)
  m.leave(p)
  assert.equal(m.flying.length, 0)
})
