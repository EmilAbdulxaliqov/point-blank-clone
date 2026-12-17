// Shared by the renderer, client prediction and authoritative match simulation.
export const STEP = 0.02,
  LIMIT = 30,
  DURATION = 300,
  MAG = 30,
  LOAD = 1.65,
  EYE = 1.58,
  RADIUS = 0.32
export const blocks = []
function block(type, x, z, w, d, h, base = 0) {
  blocks.push({ type, x, z, w, d, h, base })
}
for (const s of [-1, 1]) {
  block('wall', s * 15.5, 0, 1, 46, 13)
  block('end', 0, s * 22.5, 30, 1, 13)
  block('gallery', s * 13.2, 0, 3.6, 18, 3)
  for (const t of [-1, 1]) {
    for (let i = 0; i < 32; i++)
      block(
        'step',
        s * 13.2,
        t * (16.875 - i / 4),
        3.6,
        0.25,
        ((i + 1) * 3) / 32,
      )
    block('shelf', s * 4.7, t * 15.6, 5, 1.2, 3.2)
    block('shelf', s * 8.9, t * 10.2, 1.3, 6, 3.2)
    block('shelf', s * 3.8, t * 6.7, 1.25, 5.1, 2.85)
    block('desk', s * 7.55, t * 2.7, 3, 1.35, 1.14)
    block('column', s * 10.8, t * 5.6, 1.2, 1.2, 11)
    block('column', s * 10.8, t * 14.4, 1.2, 1.2, 11)
    block('desk', s * 12.7, t * 4.3, 2.6, 1, 1.05, 3)
    block('case', s * 1.35, t * 11.4, 2.1, 1.4, 1.15)
  }
  block('shelf', s * 11.9, 0, 1, 3.5, 2.35, 3)
}
block('globe', 0, 0, 3.8, 3.8, 1.3)
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
export const ground = (x, z) =>
  Math.abs(x) < 11.4 ? 0 : clamp(((17 - Math.abs(z)) * 3) / 8, 0, 3)
export function clear(x, z, y, r = RADIUS) {
  for (const b of blocks) {
    if (b.type === 'step' || b.type === 'gallery') continue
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
  const y = ground(x, z)
  return y <= oldY + 0.15 && clear(x, z, Math.max(oldY, y), r)
}
export function move(p, i) {
  const speed =
    ((i.sprint && !i.ads ? 7 : i.ads ? 3 : 4.8) * STEP) /
    Math.max(1, Math.hypot(i.f, i.r))
  const c = Math.cos(i.yaw) * speed,
    s = Math.sin(i.yaw) * speed
  const x = p.x + c * i.r - s * i.f,
    z = p.z - c * i.f - s * i.r
  if (walkable(x, p.z, p.y)) p.x = x
  if (walkable(p.x, z, p.y)) p.z = z
  const floor = ground(p.x, p.z)
  if (i.jump && p.y <= floor + 0.001 && p.vy <= 0) p.vy = 6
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
export function wallHit(o, v) {
  // The armillary sphere at the centre also blocks a line of fire.
  const y = o[1] - 3.21,
    along = -(o[0] * v[0] + y * v[1] + o[2] * v[2])
  const delta = along * along - (o[0] ** 2 + y * y + o[2] ** 2 - 0.85 ** 2)
  let dist = along > 0 && delta >= 0 ? along - Math.sqrt(delta) : 100
  for (const b of blocks)
    dist = Math.min(
      dist,
      intersect(o, v, b.x, b.base + b.h / 2, b.z, b.w, b.h, b.d),
    )
  return dist
}
export function trace(p, players, v) {
  const o = [p.x, p.y + EYE, p.z]
  let dist = wallHit(o, v),
    target = null,
    head = false
  for (const q of players) {
    if (q.team === p.team || q.hp <= 0) continue
    const body = intersect(o, v, q.x, q.y + 0.71, q.z, 0.73, 1.42, 0.64)
    const skull = intersect(o, v, q.x, q.y + 1.62, q.z, 0.46, 0.4, 0.46)
    if (Math.min(body, skull) < dist) {
      dist = Math.min(body, skull)
      target = q
      head = skull < body
    }
  }
  return { target, head, end: o.map((n, i) => n + dist * v[i]) }
}
