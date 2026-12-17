import { guns, SLOW_DURATION } from './public/arsenal.js'
import {
  STEP,
  LIMIT,
  eyeHeight,
  dir,
  traceFrom,
  wallHit,
} from './public/world.js'

const origin = (p) => [p.x, p.y + eyeHeight(p), p.z]
function toward(a, b) {
  const v = b.map((n, k) => n - a[k]),
    distance = Math.hypot(...v)
  return { distance, unit: v.map((n) => n / (distance || 1)) }
}

// The arc follows the look direction but may never cut through a shelf.
export function strike(match, p) {
  const w = guns[p.gun],
    forward = dir(p.yaw, p.pitch),
    start = origin(p)
  p.fire = match.elapsed + w.interval
  p.shield = 0
  const event = { id: p.id, gun: p.gun, action: 'slash' }
  let best = w.reach,
    enemy
  for (const q of match.players) {
    if (!q.hp || q.team === p.team || q.shield > match.elapsed) continue
    const end = origin(q)
    end[1] -= 0.23
    const { unit, distance } = toward(start, end)
    if (distance > best) continue
    const dot = unit.reduce((s, n, k) => s + n * forward[k], 0)
    if (distance > 0.5 && dot < (w.name === 'Kukri' ? 0.58 : 0.74)) continue
    if (wallHit(start, unit) < distance) continue
    best = distance
    enemy = q
    event.end = end
  }
  if (enemy) match.hurt(p, enemy, w.damage, event)
  match.events.push(event)
}

export function launch(match, p, short) {
  const w = guns[p.gun],
    blade = w.type === 'blade'
  const stock = blade ? 'knives' : 'grenades'
  if (!p[stock]) return
  p.ammo = --p[stock]
  p.fire = match.elapsed + (blade ? Math.max(0.55, w.interval) : w.interval)
  p.shield = 0
  const speed = blade ? w.velocity : short ? 6 : 16
  const velocity = dir(p.yaw, p.pitch).map((n) => n * speed)
  velocity[1] += blade ? 1 : short ? 1.7 : 3.4
  match.flying.push({
    id: ++match.serial,
    owner: p.id,
    gun: p.gun,
    pos: origin(p),
    velocity,
    age: 0,
  })
  match.events.push({ id: p.id, gun: p.gun, action: 'throw' })
}

export function detonate(match, item) {
  const { owner: id, pos, gun } = item,
    w = guns[gun],
    p = match.players[id]
  match.events.push({ id, gun, end: pos, action: 'blast' })
  for (const q of match.players) {
    if (!q.hp || !!w.heal !== (p.team === q.team)) continue
    const centre = origin(q)
    centre[1] -= 0.43
    const { distance, unit } = toward(pos, centre)
    if (distance > w.radius || wallHit(pos, unit) < distance) continue
    const event = { id, gun, secondary: true }
    if (w.heal) {
      event.heal = Math.min(w.heal, 100 - q.hp)
      if (!event.heal) continue
      q.hp += event.heal
      event.recipient = q.id
    } else {
      const damage = Math.round(
        w.damage * (1 - 0.76 * (distance / w.radius) ** 2),
      )
      if (!match.hurt(p, q, damage, event)) continue
      if (q.hp && w.slow) q.chill = 2 * SLOW_DURATION
      if (q.hp && w.ignite) match.ignite(p, q, gun)
    }
    match.events.push(event)
    if (match.scores[p.team] >= LIMIT) break
  }
}

function advance(match, item) {
  const { pos, velocity: v, gun, owner: id } = item
  const w = guns[gun],
    blade = w.type === 'blade',
    p = match.players[id]
  item.age += STEP
  if (!item.rest) {
    v[1] -= STEP * (blade ? 8 : 15)
    const speed = Math.hypot(...v),
      unit = v.map((n) => n / speed),
      travel = speed * STEP
    const contact = blade
      ? traceFrom(pos, p.team, match.players, unit)
      : { bounce: true }
    const distance = blade ? contact.dist : wallHit(pos, unit, contact)
    if (distance > travel) {
      for (let k = 0; k < 3; k++) pos[k] += unit[k] * travel
    } else if (blade) {
      const e = {
        id,
        gun,
        end: contact.end,
        action: 'land',
        secondary: true,
        surface: contact.surface,
      }
      if (contact.target) {
        e.head = contact.head
        match.hurt(
          p,
          contact.target,
          contact.head ? Math.round(w.thrown * 1.5) : w.thrown,
          e,
        )
      }
      match.events.push(e)
      return false
    } else {
      const axis = contact.axis
      for (let k = 0; k < 3; k++)
        pos[k] += unit[k] * Math.max(0, distance - 0.005)
      pos[axis] -= Math.sign(v[axis]) * 0.028
      if (speed > 3)
        match.events.push({
          id,
          gun,
          action: 'bounce',
          secondary: true,
          end: [...pos],
        })
      for (let k = 0; k < 3; k++) v[k] *= k === axis ? -0.36 : 0.64
      if (axis === 1 && Math.abs(v[1]) < 1.15) item.rest = true
    }
  }
  if (blade) return item.age < 3
  if (item.age + 1e-6 < w.fuse) return true
  detonate(match, item)
  return false
}

export function advanceProjectiles(match) {
  for (let n = match.flying.length - 1; n >= 0; n--) {
    if (!advance(match, match.flying[n])) match.flying.splice(n, 1)
    if (Math.max(...match.scores) >= LIMIT) break
  }
}
