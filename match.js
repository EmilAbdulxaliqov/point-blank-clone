import {
  STEP,
  LIMIT,
  DURATION,
  MAG,
  LOAD,
  EYE,
  ground,
  clear,
  move,
  dir,
  trace,
  wallHit,
} from './public/world.js'

const callsigns = [
  'Duman',
  'Boran',
  'Qartal',
  'Çinar',
  'Pələng',
  'Şimşək',
  'Alov',
  'Külək',
]
const grid = new Map()
const key = (x, z) => x * 50 + z
for (let x = -14; x <= 14; x++)
  for (let z = -21; z <= 21; z++) {
    const y = ground(x, z)
    if (clear(x, z, y, 0.46)) grid.set(key(x, z), { x, z, y, links: [] })
  }
for (const a of grid.values())
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const b = grid.get(key(a.x + dx, a.z + dz))
    if (b && Math.abs(a.y - b.y) < (dx ? 0.14 : 0.4)) a.links.push(b)
  }
function near(p) {
  let best = Infinity,
    node
  for (const a of grid.values()) {
    const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2 + (a.y - p.y) ** 2
    if (d < best) {
      best = d
      node = a
    }
  }
  return node
}
function route(p, q) {
  const from = near(p),
    to = near(q),
    queue = [from],
    prev = new Map([[from, null]])
  for (const n of queue) {
    if (n === to) break
    for (const link of n.links)
      if (!prev.has(link)) {
        prev.set(link, n)
        queue.push(link)
      }
  }
  const path = []
  for (let n = to; n && n !== from; n = prev.get(n)) path.push(n)
  path.push(from)
  return path.reverse()
}
function visible(p, q) {
  const v = [q.x - p.x, q.y - p.y - 0.32, q.z - p.z],
    d = Math.hypot(...v) || 0.001
  return (
    wallHit(
      [p.x, p.y + EYE, p.z],
      v.map((a) => a / d),
    ) >= d
  )
}
export function valid(i) {
  return (
    i &&
    Number.isSafeInteger(i.seq) &&
    i.seq >= 0 &&
    [i.f, i.r, i.pitch, i.yaw].every(Number.isFinite) &&
    Math.abs(i.f) <= 1 &&
    Math.abs(i.r) <= 1 &&
    Math.abs(i.pitch) <= 1.53 &&
    Math.abs(i.yaw) < 1e6 &&
    ['ads', 'jump', 'shoot', 'reload', 'sprint'].every(
      (k) => typeof i[k] === 'boolean',
    )
  )
}
export class Match {
  constructor(code) {
    this.code = code
    this.elapsed = 0
    this.events = []
    this.players = callsigns.map((name, id) => ({
      id,
      team: id % 2,
      name,
      bot: true,
    }))
    this.start()
  }
  start() {
    this.until = this.elapsed + DURATION
    this.next = 0
    this.scores = [0, 0]
    for (const p of this.players) {
      p.kills = p.deaths = 0
      this.spawn(p)
    }
  }
  spawn(p) {
    const s = p.team ? -1 : 1
    Object.assign(p, {
      x: [0, -7.9, 7.9, 13][p.id >> 1],
      z: 19 * s,
      y: 0,
      vy: 0,
      yaw: p.team ? Math.PI : 0,
      pitch: 0,
      hp: 100,
      ammo: MAG,
      load: 0,
      fire: 0,
      shield: this.elapsed + 1.6,
      back: 0,
      ack: -1,
      inputs: [],
      path: [],
      think: 0,
      enemy: null,
      life: (p.life || 0) + 1,
    })
  }
  join(name) {
    const balance = this.players.reduce(
      (d, p) => d + (p.bot ? 0 : p.team ? -1 : 1),
      0,
    )
    const p = this.players.find((p) => p.bot && p.team === Number(balance > 0))
    if (!p) return null
    Object.assign(p, { bot: false, name, kills: 0, deaths: 0 })
    this.spawn(p)
    return p
  }
  leave(p) {
    p.bot = true
    p.name = callsigns[p.id]
    p.kills = p.deaths = 0
    this.spawn(p)
  }
  input(p, i) {
    if (
      !this.next &&
      p.hp > 0 &&
      valid(i) &&
      i.life === p.life &&
      i.seq > (p.inputs.at(-1)?.seq ?? p.ack) &&
      p.inputs.length < 10
    )
      p.inputs.push(i)
  }
  bot(p) {
    const t = this.elapsed
    if (t >= p.think) {
      p.think = t + 0.23 + Math.random() * 0.1
      const enemies = this.players
        .filter((q) => q.team !== p.team && q.hp > 0)
        .sort(
          (a, b) =>
            Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(p.x - b.x, p.z - b.z),
        )
      const old = p.enemy
      p.enemy = enemies.find((q) => visible(p, q))
      if (!p.enemy) {
        if (!p.path.length || t > p.repath) {
          const goal =
            Math.abs(p.z) > 14
              ? {
                  x: [0, -7, 7, 13][p.id >> 1],
                  z: Math.sign(p.z) * 8,
                  y: p.id >= 6 ? 3 : 0,
                }
              : enemies[(p.id >> 1) % enemies.length] || { x: 0, y: 0, z: 5 }
          p.path = route(p, goal)
          p.repath = t + 1.6
        }
      } else {
        if (old !== p.enemy) p.fire = t + 0.45
        if (!p.path.length || t > p.repath || old !== p.enemy) {
          p.path = route(p, p.enemy)
          p.repath = t + 1.2
        }
        p.error = (Math.random() - 0.5) * 0.13
        p.lift = (Math.random() - 0.5) * 0.085
      }
    }
    const q = p.enemy
    while (
      p.path.length &&
      Math.hypot(p.path[0].x - p.x, p.path[0].z - p.z) < 0.19
    )
      p.path.shift()
    const goal = q || p.path[0]
    if (!goal) return { yaw: p.yaw, pitch: 0, f: 0, r: 0 }
    const x = p.x - goal.x,
      z = p.z - goal.z,
      d = Math.hypot(x, z)
    const yaw = Math.atan2(x, z) + (q ? p.error : 0)
    let f = 0.82,
      r = 0
    if (q) {
      f = 0
      r = Math.sin(t * 2 + p.id) * 0.42
      // Follow the next navigable tile even when aiming across low cover.
      const next = p.path[0]
      if (d > 11 && next) {
        const delta = Math.atan2(p.x - next.x, p.z - next.z) - yaw
        f = 0.65 * Math.cos(delta)
        r = -0.65 * Math.sin(delta)
      }
    }
    return {
      yaw,
      pitch: q ? Math.atan2(q.y - p.y - 0.36, d) + p.lift : 0,
      f,
      r,
      shoot: !!q && q.hp > 0,
    }
  }
  shoot(p) {
    const t = this.elapsed
    p.fire = t + (p.bot ? 0.26 : 0.1)
    p.ammo--
    p.shield = 0
    const { target: q, head, end } = trace(p, this.players, dir(p.yaw, p.pitch))
    const e = { id: p.id, end }
    if (q && q.shield <= t) {
      e.hit = q.id
      e.head = head
      q.hp = Math.max(0, q.hp - (p.bot ? 17 : head ? 100 : 34))
      if (!q.hp) {
        q.back = t + 3
        q.deaths++
        p.kills++
        e.kill = true
        this.scores[p.team]++
      }
    }
    this.events.push(e)
  }
  tick() {
    this.elapsed += STEP
    const t = this.elapsed
    if (this.next) {
      if (t >= this.next) this.start()
      return
    }
    for (const p of this.players) {
      if (!p.hp) {
        if (t >= p.back) this.spawn(p)
        continue
      }
      if (p.load && t >= p.load) {
        p.ammo = MAG
        p.load = 0
      }
      const i = p.bot ? this.bot(p) : p.inputs.shift()
      if (!i) {
        if (p.y > ground(p.x, p.z)) move(p, { f: 0, r: 0, yaw: p.yaw })
        continue
      }
      if (!p.bot) p.ack = i.seq
      p.yaw = i.yaw
      p.pitch = i.pitch
      move(p, i)
      if (i.shoot && !p.load && p.ammo && p.fire <= t + 0.0001) this.shoot(p)
      if ((i.reload || !p.ammo) && p.ammo < MAG && !p.load) p.load = t + LOAD
      if (this.scores[p.team] >= LIMIT) break
    }
    if (t >= this.until || Math.max(...this.scores) >= LIMIT) this.next = t + 8
  }
  snapshot() {
    const t = this.elapsed
    const players = this.players.map(
      ({
        inputs,
        path,
        enemy,
        think,
        repath,
        fire,
        error,
        lift,
        load,
        shield,
        back,
        ...p
      }) => ({
        ...p,
        load: Math.max(0, load - t),
        shield: shield > t,
        back: Math.max(0, back - t),
      }),
    )
    return {
      players,
      events: this.events.splice(0),
      scores: this.scores,
      left: Math.max(0, this.until - t),
      next: Math.max(0, this.next - t),
    }
  }
}
