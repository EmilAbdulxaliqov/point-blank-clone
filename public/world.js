import { guns, SLOW_FACTOR } from './arsenal.js'
// Shared by the renderer, client prediction and authoritative match simulation.
export const STEP = 0.02,
  LIMIT = 30,
  DURATION = 300,
  MAG = guns[0].mag,
  LOAD = guns[0].load,
  EYE = 1.58,
  RADIUS = 0.32
export const DUCK = 0.62
export const eyeHeight = (p) => EYE - (p.crouch ? DUCK : 0)
export const blocks = []
function block(type, x, z, w, d, h, base = 0) {
  blocks.push({ type, x, z, w, d, h, base })
}
export const BRIDGE = 5.25
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
function stairs(x, start, end, width, bottom, rise, count) {
  const dz = (end - start) / count
  for (let i = 0; i < count; i++)
    block(
      'step',
      x,
      start + dz * (i + 0.5),
      width,
      Math.abs(dz),
      bottom + (rise * (i + 1)) / count,
    )
}
for (const s of [-1, 1]) {
  block('wall', s * 15.5, 0, 1, 46, 13)
  block('end', 0, s * 22.5, 30, 1, 13)
  block('base', 0, s * 19.5, 30, 5, 3)
  stairs(0, s * 10, s * 17, 4.4, 0, 3, 28)
  block('gallery', s * 13.2, 0, 3.6, 34, 3)
  block('landing', s * 13.2, 0, 3.6, 4, BRIDGE - 3, 3)
  for (const t of [-1, 1]) {
    stairs(s * 13.2, t * 9, t * 2, 3.6, 3, BRIDGE - 3, 28)
    block('shelf', s * 5.3, t * 18, 3.6, 1, 2.45, 3)
    block('case', s * 9.4, t * 17.65, 2.4, 1.1, 1.12, 3)
    block('shelf', s * 8.9, t * 10.2, 1.3, 6, 3.2)
    block('shelf', s * 3.8, t * 6.7, 1.25, 5.1, 2.85)
    block('desk', s * 7.55, t * 2.7, 3, 1.35, 1.14)
    block('column', s * 10.8, t * 5.6, 1.2, 1.2, 11)
    block('column', s * 10.8, t * 14.4, 1.2, 1.2, 11)
    block('case', s * 5.6, t * 12.6, 2.4, 1.4, 1.15)
    block('case', s * 6.8, t * 1.55, 2.2, 0.72, 1.06, BRIDGE)
  }
}
block('glass', 0, 0, 22.8, 4, 0.12, BRIDGE - 0.12)
block('globe', 0, 0, 3.8, 3.8, 1.3)
// The glass deck and reading room share the same X/Z coordinates.
export function ground(x, z, feet = 0) {
  const u = Math.abs(x),
    v = Math.abs(z)
  if (v >= 17) return 3
  if (u >= 11.4) return 3 + clamp((9 - v) / 7, 0, 1) * (BRIDGE - 3)
  if (v <= 2 && feet >= BRIDGE - 0.15) return BRIDGE
  return u <= 2.2 ? clamp(((v - 10) * 3) / 7, 0, 3) : 0
}
const solid = blocks.filter(
  (b) => !['step', 'base', 'gallery', 'glass', 'landing'].includes(b.type),
)
const tops = solid.filter(
  (b) => b.type === 'case' || b.type === 'desk' || b.type === 'shelf',
)
function floorAt(x, z, y) {
  let h = ground(x, z, y)
  for (const b of tops)
    if (
      y >= b.base + b.h - 0.001 &&
      Math.abs(x - b.x) < b.w / 2 + RADIUS &&
      Math.abs(z - b.z) < b.d / 2 + RADIUS
    )
      h = Math.max(h, b.base + b.h)
  return h
}
export function clear(x, z, y, r = RADIUS) {
  if (
    Math.abs(z) <= 2 &&
    Math.abs(x) < 11.4 &&
    y < BRIDGE - 0.15 &&
    y + 1.82 > BRIDGE - 0.12
  )
    return false
  if (Math.abs(x) > 14.3 - r || Math.abs(z) > 21.1 - r) return false
  for (const b of solid) {
    if (
      y + 0.001 < b.base + b.h &&
      y + 1.82 > b.base &&
      Math.abs(x - b.x) < b.w / 2 + r &&
      Math.abs(z - b.z) < b.d / 2 + r
    )
      return false
  }
  return true
}
export function walkable(x, z, oldY, r = RADIUS) {
  const y = ground(x, z, oldY)
  return y <= oldY + 0.15 && clear(x, z, Math.max(oldY, y), r)
}
export function move(p, i) {
  const floorBefore = floorAt(p.x, p.z, p.y)
  p.crouch = !!i.crouch && !i.jump && p.y <= floorBefore + 0.001 && p.vy <= 0
  const slow = p.chill > 0 ? SLOW_FACTOR : 1
  const speed =
    (slow *
      (guns[p.gun]?.speed ?? 1) *
      (p.crouch ? 2.15 : i.sprint && !i.ads ? 7 : i.ads ? 3 : 4.8) *
      STEP) /
    Math.max(1, Math.hypot(i.f, i.r))
  const c = Math.cos(i.yaw) * speed,
    s = Math.sin(i.yaw) * speed
  const x = p.x + c * i.r - s * i.f,
    z = p.z - c * i.f - s * i.r
  if (walkable(x, p.z, p.y)) p.x = x
  if (walkable(p.x, z, p.y)) p.z = z
  const floor = floorAt(p.x, p.z, p.y)
  if (i.jump && p.y <= floor + 0.001 && p.vy <= 0) p.vy = 6
  // Follow the slope on descent, but allow stepping off a ledge.
  if (p.vy === 0 && p.y - floor < 0.09 && p.y >= floor) p.y = floor
  p.vy -= 18 * STEP
  p.y = Math.max(floor, p.y + p.vy * STEP)
  if (p.y === floor) p.vy = 0
}
export function dir(yaw, pitch) {
  const k = Math.cos(pitch)
  return [-Math.sin(yaw) * k, Math.sin(pitch), -Math.cos(yaw) * k]
}
// Ray against an axis-aligned box, measured from the shooter's eye.
function intersect(o, v, x, y, z, w, h, d) {
  let lo = 0,
    hi = 100
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? x : i === 1 ? y : z,
      r = (i === 0 ? w : i === 1 ? h : d) / 2
    const inv = 1 / (v[i] || 1e-10),
      u = (a - r - o[i]) * inv,
      b = (a + r - o[i]) * inv
    lo = Math.max(lo, Math.min(u, b))
    hi = Math.min(hi, Math.max(u, b))
    if (hi < lo) return Infinity
  }
  return lo
}
export function wallHit(o, v, impact) {
  // The armillary sphere at the centre also blocks a line of fire.
  const y = o[1] - 3.21,
    along = -(o[0] * v[0] + y * v[1] + o[2] * v[2])
  const delta = along * along - (o[0] ** 2 + y * y + o[2] ** 2 - 0.85 ** 2)
  let dist = along > 0 && delta >= 0 ? along - Math.sqrt(delta) : 100
  let material = dist < 100 ? 'metal' : null
  if (v[1] < 0 && -o[1] / v[1] < dist) {
    dist = -o[1] / v[1]
    material = 'stone'
  }
  if (v[1] > 0 && (11 - o[1]) / v[1] < dist) {
    dist = (11 - o[1]) / v[1]
    material = 'wood'
  }
  let axis = 1
  for (const b of blocks) {
    if (b.type === 'step' && o[1] >= b.h && v[1] >= 0) continue
    const contact = intersect(o, v, b.x, b.base + b.h / 2, b.z, b.w, b.h, b.d)
    if (contact >= dist) continue
    dist = contact
    if (impact?.bounce) {
      const dx = Math.abs(Math.abs(o[0] + v[0] * dist - b.x) - b.w / 2)
      const dy = Math.abs(
        Math.abs(o[1] + v[1] * dist - b.base - b.h / 2) - b.h / 2,
      )
      const dz = Math.abs(Math.abs(o[2] + v[2] * dist - b.z) - b.d / 2)
      axis = dy <= dx && dy <= dz ? 1 : dx < dz ? 0 : 2
    }
    if (impact)
      material =
        b.type === 'glass' ? 'glass' : b.type === 'globe' ? 'metal' : 'wood'
  }
  if (impact) {
    impact.surface = material
    impact.axis = axis
  }
  return dist
}
export function trace(p, players, v) {
  return traceFrom([p.x, p.y + eyeHeight(p), p.z], p.team, players, v)
}
export function traceFrom(o, team, players, v) {
  const impact = {}
  let dist = wallHit(o, v, impact),
    target = null,
    head = false
  for (const q of players) {
    if (q.team === team || q.hp <= 0) continue
    const h = 1.42 - (q.crouch ? DUCK : 0)
    const body = intersect(o, v, q.x, q.y + h / 2, q.z, 0.73, h, 0.64)
    const skull = intersect(o, v, q.x, q.y + h + 0.2, q.z, 0.46, 0.4, 0.46)
    if (Math.min(body, skull) < dist) {
      dist = Math.min(body, skull)
      target = q
      head = skull < body
    }
  }
  return {
    dist,
    target,
    head,
    axis: impact.axis,
    surface: target ? null : impact.surface,
    end: o.map((n, i) => n + dist * v[i]),
  }
}
