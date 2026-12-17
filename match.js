import { advanceProjectiles, launch, strike } from './combat.js'
import {
  guns,
  isGun,
  isFirearm,
  validKit,
  spareRounds,
  slotOf,
  categories,
  SLOW_DURATION,
  THROW_COUNT,
  GRENADE_COUNT,
} from './public/arsenal.js'
import {
  STEP,
  LIMIT,
  DURATION,
  BRIDGE,
  eyeHeight,
  ground,
  clear,
  clamp,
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
const key = (x, z, y) => x * 50 + z + (y === BRIDGE ? 2000 : 0)
for (let x = -14; x <= 14; x++)
  for (let z = -21; z <= 21; z++) {
    const y = ground(x, z)
    if (clear(x, z, y, 0.46)) grid.set(key(x, z, y), { x, z, y, links: [] })
    if (Math.abs(z) <= 2 && Math.abs(x) < 11.4 && clear(x, z, BRIDGE, 0.46))
      grid.set(key(x, z, BRIDGE), { x, z, y: BRIDGE, links: [] })
  }
for (const a of grid.values())
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const x = a.x + dx,
      z = a.z + dz
    const b = grid.get(key(x, z, ground(x, z, a.y)))
    if (b && Math.abs(a.y - b.y) < (dx ? 0.14 : 0.45)) a.links.push(b)
  }
function near(p) {
  const tile = grid.get(
    key(
      Math.round(p.x),
      Math.round(p.z),
      ground(Math.round(p.x), Math.round(p.z), p.y),
    ),
  )
  if (tile && Math.abs(p.y - tile.y) < 0.6) return tile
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
  const v = [
      q.x - p.x,
      q.y + eyeHeight(q) - p.y - eyeHeight(p) - 0.32,
      q.z - p.z,
    ],
    d = Math.hypot(...v) || 0.001
  return (
    wallHit(
      [p.x, p.y + eyeHeight(p), p.z],
      v.map((a) => a / d),
    ) >= d
  )
}
// Search the last place a rival was seen. Otherwise patrol a lane or the bridge.
function waypoint(p, t) {
  if (
    p.search &&
    p.search.until > t &&
    Math.hypot(p.x - p.search.x, p.z - p.search.z) > 1
  )
    return p.search
  p.search = null
  const s = p.team ? -1 : 1
  if (
    !p.patrol ||
    Math.hypot(p.x - p.patrol.x, p.z - p.patrol.z) < 1.2 ||
    t >= p.patrol.until
  ) {
    const side = p.lane
    // A checkpoint on the upper level forces the route to include the side stairs.
    const route =
      Math.abs(side) === 13
        ? [
            [side, 9, 3],
            [Math.sign(side) * 7, 0, BRIDGE],
            [-Math.sign(side) * 7, 0, BRIDGE],
            [-side, -9, 3],
            [0, -12, 1],
          ]
        : [
            [side, 9, 0],
            [side || p.flank * 2, 4, 0],
            [side || p.flank * 2, -4, 0],
            [side, -9, 0],
            [0, -14, 1.7],
          ]
    const [x, z, y] = route[p.stage]
    p.patrol = { x, z: z * s, y, until: t + 8 }
    p.stage += p.direction
    if (p.stage === route.length || p.stage < 0) {
      p.direction *= -1
      p.stage += 2 * p.direction
    }
  }
  return p.patrol
}
function canSpot(p, q) {
  const dx = p.x - q.x,
    dz = p.z - q.z,
    d = Math.hypot(dx, dz)
  const inView = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw) > d * 0.23
  return d < 29 && (inView || d < 2.2 || q === p.enemy) && visible(p, q)
}
export function valid(i) {
  return (
    i &&
    ['crouch', 'alt'].every(
      (k) => i[k] === undefined || typeof i[k] === 'boolean',
    ) &&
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
    this.serial = 0
    this.players = callsigns.map((name, id) => ({
      id,
      team: id % 2,
      name,
      bot: true,
    }))
    this.start()
  }
  start() {
    this.flying = []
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
    const gun = p.bot ? 0 : (p.kit?.[0] ?? p.gun)
    Object.assign(p, {
      x: [1.05 * s, -5, 5, 12.9][p.id >> 1],
      z: 19.8 * s,
      y: 3,
      vy: 0,
      crouch: false,
      grenades: GRENADE_COUNT,
      knives: THROW_COUNT,
      yaw: p.team ? Math.PI : 0,
      pitch: 0,
      hp: 100,
      gun,
      ammo: guns[gun].mag,
      reserves: guns.map(spareRounds),
      magazines: guns.map((g) => g.mag),
      chill: 0,
      burn: 0,
      burner: null,
      swap: 0,
      load: 0,
      fire: 0,
      cooldowns: categories.map(() => 0),
      shield: this.elapsed + 1.6,
      back: 0,
      ack: -1,
      inputs: [],
      path: [],
      think: 0,
      lane: [0, -6, 6, 13][p.id >> 1] * (Math.random() < 0.5 ? -1 : 1),
      stage: 0,
      direction: 1,
      flank: Math.random() < 0.5 ? -1 : 1,
      patrol: null,
      search: null,
      pace: 0.76 + Math.random() * 0.19,
      strafeUntil: 0,
      burstLeft: 0,
      enemy: null,
      life: (p.life || 0) + 1,
    })
  }
  discardProjectiles(p) {
    this.flying = this.flying.filter((o) => o.owner !== p.id)
  }
  join(name, gun = 0, kit = null) {
    const balance = this.players.reduce(
      (d, p) => d + (p.bot ? 0 : p.team ? -1 : 1),
      0,
    )
    const p = this.players.find((p) => p.bot && p.team === Number(balance > 0))
    if (!p) return null
    this.discardProjectiles(p)
    Object.assign(p, {
      bot: false,
      name,
      kit: validKit(kit) ? [...kit] : null,
      gun: isGun(gun) ? gun : 0,
      kills: 0,
      deaths: 0,
    })
    this.spawn(p)
    return p
  }
  leave(p) {
    this.discardProjectiles(p)
    p.kit = null
    p.bot = true
    p.name = callsigns[p.id]
    p.kills = p.deaths = 0
    this.spawn(p)
  }
  configure(p, kit) {
    if (p.bot || !validKit(kit)) return false
    p.kit = [...kit]
    return true
  }
  input(p, i) {
    if (
      !this.next &&
      p.hp > 0 &&
      valid(i) &&
      (!p.kit ||
        (Number.isInteger(i.slot) && i.slot >= 0 && i.slot < p.kit.length)) &&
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
      p.enemy = enemies.find((q) => canSpot(p, q))
      if (!p.enemy) {
        if (old || !p.path.length || t > p.repath) {
          const goal = waypoint(p, t)
          p.path = route(p, goal)
          p.repath = t + 1.4 + Math.random() * 0.5
        }
      } else {
        const target = p.enemy
        p.search = { x: target.x, z: target.z, y: target.y, until: t + 2.4 }
        if (old !== p.enemy) {
          p.fire = Math.max(p.fire, t + 0.32 + Math.random() * 0.26)
          p.strafeUntil = 0
          p.burstLeft = 0
        }
        if (t >= p.strafeUntil) {
          p.strafeUntil = t + 0.42 + Math.random() * 0.95
          p.strafe =
            Math.random() < 0.28
              ? 0
              : (Math.random() < 0.5 ? -1 : 1) * (0.29 + Math.random() * 0.32)
        }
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
    const desired = Math.atan2(x, z) + (q ? p.error : 0)
    const turn = Math.atan2(
      Math.sin(desired - p.yaw),
      Math.cos(desired - p.yaw),
    )
    const yaw = p.yaw + clamp(turn, -0.11, 0.11)
    const melee = guns[p.gun].type === 'blade'
    const pitch = q
      ? Math.atan2(q.y + eyeHeight(q) - p.y - eyeHeight(p) - 0.36, d) + p.lift
      : 0
    const travel = p.path[0]
    let f = 0,
      r = 0
    if (!q || (d > (melee ? 1.45 : 11) && travel)) {
      const next = travel || goal
      const angle = Math.atan2(p.x - next.x, p.z - next.z) - yaw
      const speed = q && !melee ? 0.65 : p.pace
      f = speed * Math.cos(angle)
      r = -speed * Math.sin(angle)
    } else if (q) {
      r = p.strafe
      if (p.load) f = -0.46
    }
    // Recheck cover on the firing tick, even between decisions.
    const shoot =
      !!q &&
      !!q.hp &&
      Math.abs(turn) < 0.13 &&
      Math.abs(pitch - p.pitch) < 0.1 &&
      (!melee || d < guns[p.gun].reach) &&
      p.fire <= t + 0.0001 &&
      !p.load &&
      visible(p, q)
    return {
      yaw,
      pitch: p.pitch + clamp(pitch - p.pitch, -0.065, 0.065),
      f,
      r,
      shoot,
    }
  }
  hurt(p, q, damage, e) {
    if (!q.hp || q.shield > this.elapsed) return false
    e.damage = Math.min(q.hp, damage)
    q.hp -= e.damage
    e.hit = q.id
    if (q.bot && !q.enemy) {
      q.search = { x: p.x, y: p.y, z: p.z, until: this.elapsed + 2.2 }
      q.repath = 0
    }
    if (!q.hp) {
      q.back = this.elapsed + 3
      q.deaths++
      p.kills++
      e.kill = true
      this.scores[p.team]++
      q.burn = q.chill = 0
    }
    return true
  }
  ignite(p, q, gun = p.gun) {
    q.burn = 2
    q.burner = p.id
    q.burnGun = gun
    q.burnLife = p.life
    q.burnTick = 0.5
  }
  shoot(p, ads = false) {
    const t = this.elapsed,
      w = guns[p.gun]
    if (!isFirearm(w) || !p.ammo) return
    if (p.bot) {
      if (!p.burstLeft) p.burstLeft = 2 + Math.floor(Math.random() * 4)
      p.fire =
        t +
        (--p.burstLeft
          ? 0.155 + Math.random() * 0.06
          : 0.42 + Math.random() * 0.2)
    } else p.fire = t + w.interval
    p.ammo--
    p.shield = 0
    // Combine pellets on each victim so a single shell emits just one hit per person.
    const hits = new Map()
    let end, surface
    for (let n = 0; n < (w.pellets || 1); n++) {
      const angle = n * 2.4,
        spread = (ads ? 0.048 : 0.083) * Math.sqrt(n / 7)
      const ray = trace(
        p,
        this.players,
        dir(
          p.yaw + spread * Math.sin(angle),
          p.pitch + spread * Math.cos(angle),
        ),
      )
      if (!n) {
        end = ray.end
        surface = ray.surface
      }
      const q = ray.target
      if (!q || q.shield > t) continue
      const hit = hits.get(q) || { damage: 0, head: false, end: ray.end }
      hit.damage += p.bot ? 17 : ray.head ? w.head : w.damage
      hit.head ||= ray.head
      hits.set(q, hit)
    }
    if (!hits.size) this.events.push({ id: p.id, gun: p.gun, end, surface })
    let secondary = false
    for (const [q, hit] of hits) {
      const e = {
        id: p.id,
        gun: p.gun,
        head: hit.head,
        end: hit.end,
        secondary,
      }
      secondary = true
      this.hurt(p, q, hit.damage, e)
      this.events.push(e)
      if (this.scores[p.team] >= LIMIT) break
      if (p.gun === 2 && q.hp) q.chill = SLOW_DURATION
      if (p.gun === 5 && q.hp) this.ignite(p, q)
      if (p.gun === 6) p.hp = Math.min(p.hp + 9, 100)
      if (p.gun === 7) {
        const other = this.players.find(
          (a) =>
            a !== q &&
            a.team === q.team &&
            a.hp &&
            a.shield <= t &&
            Math.hypot(a.x - q.x, a.z - q.z, a.y - q.y) <= 5 &&
            visible(q, a),
        )
        if (other) {
          const arc = {
            id: p.id,
            gun: p.gun,
            secondary: true,
            from: hit.end,
            end: [other.x, other.y + 1.2, other.z],
          }
          this.hurt(p, other, 22, arc)
          this.events.push(arc)
        }
      }
    }
  }
  effects(p) {
    for (const key of ['chill', 'swap'])
      if (p[key] > 0) p[key] = Math.max(0, p[key] - STEP)
    if (!p.burn) return
    const owner = this.players[p.burner]
    if (!owner || owner.life !== p.burnLife) {
      p.burn = 0
      return
    }
    p.burn = Math.max(0, p.burn - STEP)
    p.burnTick -= STEP
    if (p.burnTick <= 0.0001) {
      p.burnTick = 0.5
      const e = { id: owner.id, gun: p.burnGun, secondary: true }
      if (this.hurt(owner, p, 5, e)) this.events.push(e)
    }
  }
  equip(p, n) {
    if (!isGun(n) || p.gun === n || p.swap > 0 || (p.kit && !p.kit.includes(n)))
      return
    p.cooldowns[slotOf(p.gun)] = p.fire
    p.magazines[p.gun] = p.ammo
    p.gun = n
    p.ammo =
      guns[n].type === 'blade'
        ? p.knives
        : guns[n].type === 'grenade'
          ? p.grenades
          : p.magazines[n]
    p.load = 0
    p.swap = 0.32
    // Switching back cannot skip a bolt cycle. Other slots can fire as soon as drawn.
    p.fire = Math.max(p.cooldowns[slotOf(n)], this.elapsed + p.swap)
  }
  tick() {
    this.elapsed += STEP
    const t = this.elapsed
    if (this.next) {
      if (t >= this.next) this.start()
      return
    }
    advanceProjectiles(this)
    for (const p of this.players) {
      if (Math.max(...this.scores) >= LIMIT) break
      if (!p.hp) {
        if (t >= p.back) this.spawn(p)
        continue
      }
      this.effects(p)
      if (this.scores[p.team] >= LIMIT) break
      if (!p.hp) continue
      if (p.load && t >= p.load) {
        const added = Math.min(guns[p.gun].mag - p.ammo, p.reserves[p.gun])
        p.ammo += added
        p.reserves[p.gun] -= added
        p.load = 0
      }
      const i = p.bot ? this.bot(p) : p.inputs.shift()
      if (!i) {
        if (p.y > ground(p.x, p.z, p.y)) move(p, { f: 0, r: 0, yaw: p.yaw })
        continue
      }
      if (!p.bot) {
        p.ack = i.seq
        this.equip(p, p.kit ? p.kit[i.slot] : i.gun)
      } else if (!p.ammo && !p.reserves[p.gun]) {
        // Bots follow the same limits, falling back to their pistol and then blade.
        this.equip(p, p.gun === 0 ? 8 : 14)
      }
      p.yaw = i.yaw
      p.pitch = i.pitch
      move(p, i)
      const w = guns[p.gun]
      if (!p.load && p.fire <= t + 0.0001) {
        if (w.type === 'blade') {
          if (i.alt) launch(this, p, false)
          else if (i.shoot) strike(this, p)
        } else if (w.type === 'grenade') {
          if (i.shoot || i.alt) launch(this, p, i.alt)
        } else if (i.shoot && p.ammo) this.shoot(p, i.ads)
      }
      if (
        isFirearm(w) &&
        p.reserves[p.gun] > 0 &&
        (i.reload || !p.ammo) &&
        p.ammo < w.mag &&
        !p.load
      )
        p.load = t + w.load
      if (this.scores[p.team] >= LIMIT) break
    }
    if (t >= this.until || Math.max(...this.scores) >= LIMIT) this.next = t + 8
  }
  snapshot() {
    const t = this.elapsed
    const players = this.players.map(
      ({
        magazines,
        reserves,
        cooldowns,
        kit,
        lane,
        stage,
        direction,
        flank,
        patrol,
        search,
        pace,
        burner,
        burnGun,
        burstLeft,
        strafeUntil,
        strafe,
        burnLife,
        burnTick,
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
        reserve: reserves[p.gun],
        ready: Math.max(0, fire - t),
        load: Math.max(0, load - t),
        shield: shield > t,
        back: Math.max(0, back - t),
      }),
    )
    return {
      players,
      flying: this.flying.map(({ id, gun, pos, age }) => ({
        id,
        gun,
        pos: [...pos],
        age,
      })),
      events: this.events.splice(0),
      scores: this.scores,
      left: Math.max(0, this.until - t),
      next: Math.max(0, this.next - t),
    }
  }
}
