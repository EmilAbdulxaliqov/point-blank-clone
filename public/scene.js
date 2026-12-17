import { guns } from './arsenal.js'
import * as T from 'three'
import { library, rifle, operator } from './models.js'
import { eyeHeight, DUCK, blocks, dir, wallHit } from './world.js'

const colors = ['#5bbcff', '#ff6447']
const radar = document.querySelector('#radar').getContext('2d')
const map = document.createElement('canvas')
map.width = 300
map.height = 400
{
  const c = map.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, 300, 400)
  c.fillStyle = '#0d1117c9'
  c.fillRect(12, 0, 276, 400)
  c.translate(150, 200)
  c.scale(8.72, 8.72)
  c.fillStyle = '#ddd4be6b'
  for (const { x, z, w, d, type } of blocks) {
    c.fillStyle =
      type === 'glass'
        ? '#6adcf7a0'
        : type === 'step'
          ? '#f8be4280'
          : type === 'base'
            ? z > 0
              ? '#2e86c87a'
              : '#cc46307a'
            : '#ddd4be6b'
    c.fillRect(x - w / 2, z - d / 2, w, d)
  }
}
function drawRadar(ps, me, yaw) {
  const c = radar
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, 300, 400)
  c.drawImage(map, 0, 0)
  c.translate(150, 200)
  c.scale(8.72, 8.72)
  for (const p of ps) {
    if (!p.hp || p.team !== me.team || p.id === me.id) continue
    c.fillStyle = colors[p.team]
    c.beginPath()
    c.arc(p.x, p.z, 0.86, 0, 7)
    c.fill()
  }
  c.translate(me.x, me.z)
  c.rotate(-yaw)
  c.fillStyle = '#ffca3d'
  c.beginPath()
  c.moveTo(0, -1.66)
  c.lineTo(1.19, 1.3)
  c.lineTo(0, 0.8)
  c.lineTo(-1.19, 1.3)
  c.fill()
}
function lighting(scene) {
  scene.add(new T.HemisphereLight(0xfff5e5, 0xd6c7bf, 1.64))
  const sun = new T.DirectionalLight(0xffedd2, 2.21)
  sun.position.set(-8, 12, 5)
  scene.add(sun)
  const rim = new T.DirectionalLight(0xffcc83, 1.15)
  rim.position.set(4, 2, -8)
  scene.add(rim)
}
export function engine() {
  const renderer = new T.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  })
  renderer.domElement.id = 'view'
  document.body.prepend(renderer.domElement)
  const scene = new T.Scene(),
    overlay = new T.Scene()
  const camera = new T.PerspectiveCamera(73, 1, 0.045, 90),
    eye = new T.PerspectiveCamera(63, 1, 0.01, 5)
  camera.rotation.order = 'YXZ'
  scene.background = new T.Color(0xfde7bf)
  scene.fog = new T.FogExp2(0xffdeac, 0.016)
  lighting(scene)
  lighting(overlay)
  scene.add(library())
  const third = guns.map((_, index) => rifle(false, index))
  const actors = [],
    models = []
  let gun,
    slot = -1
  // Only warm models that are actually in the selected kit.
  let idleHandle
  function prepare(kit) {
    if (!window.requestIdleCallback) return
    if (idleHandle) window.cancelIdleCallback(idleHandle)
    const missing = kit.filter((n) => !models[n])
    function warm(deadline) {
      if (deadline.timeRemaining() > 5) {
        const index = missing.shift()
        models[index] ??= rifle(true, index)
      }
      if (missing.length) idleHandle = window.requestIdleCallback(warm)
    }
    if (missing.length) idleHandle = window.requestIdleCallback(warm)
  }
  const scope = document.querySelector('#scope')
  const perf = document.querySelector('#fps')
  const flash = new T.Mesh(
    new T.OctahedronGeometry(0.099),
    new T.MeshBasicMaterial({ color: 0xffda65 }),
  )
  flash.position.set(0, 0, -0.94)

  const flare = new T.PointLight(0xffb735, 0, 2)
  flare.position.set(-0.08, 0.15, -0.76)
  function select(n) {
    if (slot === n) return
    if (gun) overlay.remove(gun)
    zoom = kick = 0
    slot = n
    gun = models[n] ??= rifle(true, n)
    const type = guns[n].type
    gun.scale.setScalar(
      type === 'blade'
        ? 0.8
        : type === 'grenade'
          ? 0.73
          : type === 'pistol'
            ? 0.86
            : 1,
    )
    flash.position.z = -gun.userData.length - 0.05
    flash.material.color.set(guns[n].color)
    flare.color.copy(flash.material.color)
    gun.add(flash, flare)
    overlay.add(gun)
  }
  const flame = new T.Mesh(
    new T.OctahedronGeometry(0.35),
    new T.MeshBasicMaterial({
      color: 0xff5926,
      transparent: true,
      opacity: 0.72,
    }),
  )
  flame.position.set(0, 1, 0.19)

  const labelBox = document.querySelector('#labels')
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.54, 16),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.38,
      color: 0x22130a,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.014
  // Combine the identical moving parts of all eight rigs. Keep the original
  // joints for posing, then upload only the visible actors' transforms.
  const batches = new Map()
  function batch(group, key, actor) {
    group.children.forEach((mesh, i) => {
      if (!mesh.isMesh) return
      const name = key + '/' + i
      let draw = batches.get(name)
      if (!draw) {
        draw = new T.InstancedMesh(mesh.geometry, mesh.material, 16)
        draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
        draw.frustumCulled = false
        batches.set(name, draw)
        scene.add(draw)
      }
      mesh.visible = false
      actor.parts.push({ mesh, draw })
    })
  }
  for (let id = 0; id < 8; id++) {
    const a = operator(id % 2, third[0])
    a.parts = []
    batch(a.torso, 'torso' + (id % 2), a)
    for (const leg of a.legs) {
      batch(leg, 'thigh' + (id % 2), a)
      batch(leg.knee, 'shin', a)
      batch(leg.foot, 'foot', a)
    }
    a.flame = flame.clone()
    a.slot = 0
    a.root.add(shadow.clone(), a.flame)
    scene.add(a.root)
    a.label = document.createElement('span')
    a.label.style.setProperty('--team', colors[id % 2])
    labelBox.append(a.label)
    actors.push(a)
  }
  renderer.autoClear = false
  let quality = 1,
    kick = 0,
    zoom = 0,
    stride = 0
  let scale = 1,
    lastFrame = 0,
    frames = 0,
    start = 0,
    fast = 0,
    hudAt = 0,
    life = -1
  const eyePosition = new T.Vector3()
  function resize() {
    const ratio =
      quality ||
      scale * Math.min(1, Math.sqrt(1350000 / (innerWidth * innerHeight)))
    renderer.setSize(
      Math.round(innerWidth * ratio),
      Math.round(innerHeight * ratio),
      false,
    )
    camera.aspect = eye.aspect = innerWidth / innerHeight
    eye.updateProjectionMatrix()
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  const rays = [],
    vec = new T.Vector3(),
    tip = new T.Vector3()
  // Reuse GPU buffers for tracers instead of compiling and deleting a line per shot.
  for (let i = 0; i < 20; i++) {
    const line = new T.Line(
      new T.BufferGeometry().setAttribute(
        'position',
        new T.BufferAttribute(new Float32Array(6), 3),
      ),
      new T.LineBasicMaterial({ transparent: true }),
    )
    line.frustumCulled = false
    line.visible = false
    scene.add(line)
    rays.push({ line, time: 0 })
  }
  // Reuse short sprays of splinters and sparks. All impacts share one draw.
  const count = 16,
    perHit = 5,
    sparks = []
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(
    new Float32Array(count * perHit * 6),
    3,
  )
  const tint = new T.BufferAttribute(new Float32Array(count * perHit * 6), 3)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', tint)
  const spray = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  spray.frustumCulled = false
  scene.add(spray)
  for (let n = 0; n < count; n++)
    sparks.push({
      time: 0,
      point: new T.Vector3(),
      color: new T.Color(),
      vel: Array.from({ length: perHit }, () => new T.Vector3()),
    })
  let impactSlot = 0
  function impact(event, source) {
    if (!event.surface && event.hit === undefined) return
    const slot = sparks[impactSlot++ % count]
    slot.point.fromArray(event.end)
    const toward = tip
      .set(source.x, source.y + eyeHeight(source), source.z)
      .sub(slot.point)
      .normalize()
    slot.point.addScaledVector(toward, 0.06)
    slot.time = 0.135
    const colors = {
      glass: 0x9feaff,
      wood: 0xf8a959,
      stone: 0xe0d8c8,
      metal: 0xffdc76,
    }
    slot.color.set(
      event.surface
        ? colors[event.surface]
        : event.head
          ? 0xffd36c
          : guns[event.gun].color,
    )
    for (const v of slot.vel) {
      v.set(
        Math.random() - 0.5,
        Math.random() - 0.34,
        Math.random() - 0.5,
      ).normalize()
      v.addScaledVector(toward, 0.72).multiplyScalar(
        (event.surface ? 2.9 : 1.6) * (0.6 + Math.random()),
      )
    }
  }
  function drawImpacts(dt) {
    let i = 0
    for (const spark of sparks) {
      if (spark.time <= 0) continue
      const age = 0.15 - spark.time
      for (const v of spark.vel) {
        for (const t of [age, age + 0.027]) {
          vec.copy(spark.point).addScaledVector(v, t)
          vec.y -= 5 * t * t
          positions.setXYZ(i, vec.x, vec.y, vec.z)
          const c = spark.color,
            k = spark.time * 10
          tint.setXYZ(i++, c.r * k, c.g * k, c.b * k)
        }
      }
      spark.time -= dt
    }
    spray.visible = i > 0
    if (i) {
      geometry.setDrawRange(0, i)
      positions.needsUpdate = tint.needsUpdate = true
    }
  }
  // Flight snapshots drive the same spinning model for all players.
  const flying = new Map()
  const blasts = Array.from({ length: 6 }, () => {
    const mesh = new T.Mesh(
      new T.SphereGeometry(1, 18, 10),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      }),
    )
    const ring = new T.Mesh(
      new T.RingGeometry(0.97, 1, 48),
      mesh.material.clone(),
    )
    ring.rotation.x = -Math.PI / 2
    ring.visible = mesh.visible = false
    scene.add(mesh, ring)
    return { mesh, ring, age: 1 }
  })
  function ordnance(items, dt, lerp) {
    for (const [id, obj] of flying)
      if (!items.some((i) => i.id === id)) {
        scene.remove(obj)
        flying.delete(id)
      }
    for (const item of items) {
      let obj = flying.get(item.id)
      if (!obj) {
        obj = third[item.gun].clone()
        obj.position.fromArray(item.pos)
        flying.set(item.id, obj)
        scene.add(obj)
      }
      obj.position.lerp(vec.fromArray(item.pos), lerp)
      obj.rotation.set(item.age * 19, 0.37, item.age * 5)
    }
    for (const b of blasts) {
      if (!b.mesh.visible) continue
      const t = Math.min(1, b.age / 0.46)
      const fade = (1 - t) ** 2
      b.mesh.scale.setScalar(b.radius * (0.05 + 0.95 * (1 - fade)))
      b.ring.scale.setScalar(b.radius * (1 - fade))
      b.mesh.material.opacity = 0.26 * fade
      b.ring.material.opacity = 0.91 * fade
      b.mesh.visible = b.ring.visible = t < 1
      b.age += dt
    }
  }
  let cursor = 0,
    blastCursor = 0,
    stow = 0,
    swing = 1,
    throwing = false,
    travel = 0,
    duck = 0

  function fire(e, me, ps) {
    const w = guns[e.gun]
    if (e.action === 'blast') {
      const b = blasts[blastCursor++ % blasts.length]
      b.radius = w.radius
      b.age = 0
      for (const part of [b.ring, b.mesh]) {
        part.position.fromArray(e.end)
        part.material.color.set(w.color)
        part.visible = true
      }
      return
    }
    if (e.action === 'throw' || e.action === 'slash') {
      if (e.id === me.id && me.gun === e.gun) {
        swing = 0
        throwing = e.action === 'throw'
      }
      const a = actors[e.id]
      a.swing = 1
    }
    if (!e.end) return
    impact(e, ps[e.id])
    if (e.action) return
    if (e.id === me.id && !e.secondary && e.gun === me.gun) {
      kick = [
        1, 1.65, 0.82, 0.64, 1.5, 1.1, 0.77, 1.24, 0.88, 1.46, 0.65, 0.67, 1.36,
        1.05,
      ][e.gun]
    }
    if (w.quiet) return
    if (e.id === me.id && !e.from && ![2, 5, 6, 7].includes(e.gun)) return
    const p = ps[e.id],
      v = dir(p.yaw, p.pitch)
    const r = rays[cursor++ % rays.length],
      buf = r.line.geometry.attributes.position
    buf.array.set(
      e.from || [p.x + v[0], p.y + eyeHeight(p) - 0.24 + v[1], p.z + v[2]],
    )
    buf.array.set(e.end, 3)
    buf.needsUpdate = true
    r.line.visible = true
    r.line.material.color.set(guns[e.gun].color)
    r.time = e.from ? 0.22 : 0.105
  }
  function measure(now) {
    if (!lastFrame || now - lastFrame > 3000) {
      frames = 0
      start = now
    }
    lastFrame = now
    frames++
    if (frames < 3 || now - start < (!quality && scale === 1 ? 550 : 1000))
      return
    const fps = Math.round((1000 * (frames - 1)) / (now - start))
    perf.textContent = fps + ' FPS'
    if (!quality) {
      fast = fps >= 58 ? fast + 1 : 0
      const next =
        fps < 48
          ? Math.max(0.46, scale * Math.max(0.5, Math.sqrt(fps / 56)))
          : fast >= 5
            ? Math.min(1, scale + 0.05)
            : scale
      if (Math.abs(next - scale) > 0.025) {
        scale = next
        fast = 0
        resize()
      }
    }
    frames = 0
    start = now
  }
  const clip = new T.Matrix4(),
    frustum = new T.Frustum(),
    bounds = new T.Sphere(new T.Vector3(), 1.6)
  let handYaw = 0,
    handPitch = 0
  function draw(dt, ps, me, aim, items = [], requested = me.gun) {
    const now = performance.now(),
      refresh = now >= hudAt
    measure(now)
    if (life !== me.life || !gun) {
      handYaw = aim.yaw
      handPitch = aim.pitch
      select(me.gun)
      stow = kick = duck = travel = zoom = 0
      swing = 1
    }
    // Draw the new model only when the old one has cleared the viewport.
    if (slot !== requested || slot !== me.gun) {
      stow = Math.min(1, stow + dt / 0.135)
      if (stow === 1 && me.gun === requested) {
        select(me.gun)
        swing = 1
      }
    } else stow = Math.max(0, stow - dt / 0.185)
    const w = guns[slot]
    const lerp = 1 - Math.exp(-dt * 18)
    // Keep the optical centre and projection fixed throughout the bolt cycle.
    const scoped = slot === 1 && me.gun === 1 && aim.ads && !!me.hp && !me.swap
    if (slot === 1) zoom = scoped ? 1 : 0
    else zoom += ((aim.ads && !me.swap && me.hp ? 1 : 0) - zoom) * lerp
    if (aim.walk)
      stride += dt * (me.crouch ? 6 : aim.sprint ? 14 : 10) * w.speed
    duck += ((me.crouch ? 1 : 0) - duck) * (1 - Math.exp(-dt * 26))
    const height = scoped
      ? eyeHeight(me)
      : eyeHeight(me) + DUCK * ((me.crouch ? 1 : 0) - duck)
    eyePosition.set(me.x, me.y + (me.hp ? height : 0.56), me.z)
    const snap =
      life !== me.life || camera.position.distanceToSquared(eyePosition) > 2
    camera.position.lerp(eyePosition, snap ? 1 : 1 - Math.exp(-dt * 95))
    life = me.life
    camera.rotation.set(aim.pitch, aim.yaw, 0)
    const fov = 73 - (73 - (w.fov ?? 73)) * zoom
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    scope.hidden = !scoped
    if (scoped) scope.classList.toggle('cycling', me.ready > 0 || me.load > 0)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    for (const draw of batches.values()) draw.count = 0
    for (const p of ps) {
      const a = actors[p.id],
        r = a.root
      r.visible = p.id !== me.id && !!p.hp
      if (!r.visible) {
        a.label.hidden = true
        continue
      }
      if (a.slot !== p.gun) {
        a.root.remove(a.weapon)
        a.weapon = third[p.gun].clone()
        a.weapon.position.set(0.124, 1.32, -0.34)
        a.root.add(a.weapon)
        a.slot = p.gun
      }
      a.flame.visible = p.burn > 0
      vec.set(p.x, p.y, p.z)
      const dist = r.position.distanceTo(vec)
      const dx = vec.x - r.position.x,
        dz = vec.z - r.position.z
      const distance = dist > 2 ? 0 : Math.hypot(dx, dz) * lerp
      r.position.lerp(vec, dist > 2 ? 1 : lerp)
      const turn = p.yaw - r.rotation.y
      r.rotation.y +=
        Math.atan2(Math.sin(turn), Math.cos(turn)) * (dist > 2 ? 1 : lerp)
      a.duck += ((p.crouch ? 1 : 0) - a.duck) * lerp
      // Drive the gait from horizontal travel, including strafing and backing up.
      const sin = Math.sin(r.rotation.y),
        cos = Math.cos(r.rotation.y)
      const motion =
        dist > 2 || Math.abs(p.vy) > 1 ? 0 : lerp / Math.max(0.001, dt)
      a.forward =
        (a.forward || 0) * (1 - lerp) +
        lerp * T.MathUtils.clamp(((-dx * sin - dz * cos) * motion) / 4, -1, 1)
      a.side =
        (a.side || 0) * (1 - lerp) +
        lerp * T.MathUtils.clamp(((dx * cos - dz * sin) * motion) / 4, -1, 1)
      a.phase = (a.phase || 0) + distance * 2.35
      const pace = Math.min(1, Math.hypot(a.forward, a.side))
      const bounce = 0.026 * pace * Math.sin(2 * a.phase)
      a.torso.position.y = -DUCK * a.duck + bounce
      a.torso.rotation.z = -0.022 * a.side
      a.weapon.position.y = 1.32 + a.torso.position.y
      a.flame.position.y = 1 + a.torso.position.y
      a.swing = Math.max(0, (a.swing || 0) - dt * 3)
      a.weapon.rotation.x +=
        (p.pitch - 1.5 * Math.sin(a.swing * Math.PI) - a.weapon.rotation.x) *
        lerp
      const bend = Math.acos(1 - (DUCK * a.duck) / 0.733)
      for (const leg of a.legs) {
        const sign = leg === a.legs[0] ? 1 : -1
        const phase = Math.sin(a.phase) * sign * (1 - 0.8 * a.duck)
        const lift = Math.max(0, Math.cos(a.phase) * sign) * pace * (1 - a.duck)
        leg.position.y = 0.83 + a.torso.position.y
        leg.rotation.x = bend + 0.49 * phase * a.forward + 0.23 * lift
        leg.rotation.z = 0.31 * phase * a.side
        leg.knee.rotation.x = -2 * bend - 0.58 * lift
        leg.foot.rotation.x = bend + 0.17 * lift
      }
      bounds.center.copy(r.position)
      bounds.center.y += 0.9
      if (!frustum.intersectsSphere(bounds)) {
        r.visible = false
        a.label.hidden = true
        continue
      }
      r.updateMatrixWorld()
      for (const { mesh, draw } of a.parts)
        draw.setMatrixAt(draw.count++, mesh.matrixWorld)
      if (p.team !== me.team) a.label.hidden = true
      if (refresh && p.team === me.team) {
        a.label.hidden = true
        vec.set(p.x, p.y + 1.97 + a.torso.position.y, p.z)
        tip.copy(vec).sub(camera.position)
        const len = tip.length()
        vec.project(camera)
        if (
          vec.z < 1 &&
          vec.z > 0 &&
          Math.abs(vec.x) < 1 &&
          Math.abs(vec.y) < 1 &&
          wallHit(camera.position.toArray(), tip.normalize().toArray()) >= len
        ) {
          a.label.hidden = false
          if (a.label.textContent !== p.name) a.label.textContent = p.name
          a.label.style.left = (1 + vec.x) * 50 + '%'
          a.label.style.top = (1 - vec.y) * 50 + '%'
        }
      }
    }
    for (const draw of batches.values())
      if (draw.count) draw.instanceMatrix.needsUpdate = true
    for (const r of rays)
      if (r.line.visible) {
        r.line.material.opacity = Math.min(1, r.time * 10)
        if (r.time <= 0) r.line.visible = false
        r.time -= dt
      }
    ordnance(items, dt, lerp)
    const blade = w.type === 'blade',
      grenade = w.type === 'grenade',
      pistol = w.type === 'pistol'
    const hip = 1 - zoom
    // Limit inertia to the held model so the aim ray always follows the mouse.
    const follow = 1 - Math.exp(-dt * (pistol || blade ? 21 : 14))
    handYaw += (aim.yaw - handYaw) * follow
    handPitch += (aim.pitch - handPitch) * follow
    const swayX = T.MathUtils.clamp(handYaw - aim.yaw, -0.25, 0.25) * hip
    const swayY = T.MathUtils.clamp(handPitch - aim.pitch, -0.18, 0.18) * hip
    travel += ((aim.walk ? 1 : 0) - travel) * (1 - Math.exp(-dt * 12))
    const bob = travel * hip * (aim.sprint ? 0.014 : me.crouch ? 0.005 : 0.009)
    const reload =
      me.load && w.load ? Math.sin((Math.PI * me.load) / w.load) : 0
    const dip = stow * stow * (3 - 2 * stow)
    const t = swing
    const arc = Math.sin(Math.PI * t ** 0.72)
    const slash = throwing ? 0 : arc,
      toss = throwing ? arc : 0
    const tilt = blade ? (slot === 14 ? 0.04 : 0.45) : 0
    const baseY = blade
      ? slot === 14
        ? -0.133
        : -0.202
      : grenade
        ? -0.128
        : pistol
          ? -(slot === 13 ? 0.081 : 0.066) - 0.108 * hip
          : -0.17 - 0.085 * hip
    gun.position.set(
      (blade ? 0.286 : grenade ? 0.218 : pistol ? 0.198 : 0.238) * hip +
        Math.sin(stride) * bob -
        0.384 * slash -
        0.12 * toss +
        0.064 * dip -
        0.044 * swayX,
      baseY -
        0.14 * reload -
        0.64 * dip +
        Math.cos(2 * stride) * bob +
        hip * 0.0017 * Math.sin(now * 0.0024) +
        0.067 * slash +
        0.059 * toss -
        0.41 * toss ** 4 +
        0.054 * swayY,
      (blade ? -0.522 : grenade ? -0.43 : -0.44) +
        kick * (aim.ads ? 0.018 : 0.041) +
        0.075 * zoom -
        0.14 * arc +
        0.081 * dip,
    )
    gun.rotation.set(
      kick * (pistol ? 0.139 : aim.ads ? 0.011 : 0.052) -
        0.28 * reload -
        0.48 * dip -
        0.88 * toss -
        0.26 * slash -
        (blade ? 0.33 : 0) +
        0.13 * swayY,
      0.14 * hip + 0.34 * reload + 0.63 * dip - 0.44 * slash + 0.16 * swayX,
      tilt -
        0.88 * reload -
        0.94 * dip +
        1.24 * slash -
        0.35 * toss +
        0.16 * stow * Math.sin(Math.PI * stow) -
        0.17 * swayX,
    )
    swing = Math.min(
      1,
      swing + dt / (throwing ? 0.53 : Math.min(0.52, w.interval)),
    )
    flash.visible = kick > 0.45 && !w.quiet
    flash.rotation.z = Math.random() * 5
    flare.intensity = w.quiet ? 0 : kick * 3
    kick *= Math.exp(-dt * (pistol ? 20 : 17))

    drawImpacts(dt)
    renderer.render(scene, camera)
    renderer.clearDepth()
    if (me.hp && !scoped) renderer.render(overlay, eye)
    if (refresh) {
      drawRadar(ps, me, aim.yaw)
      hudAt = now + 65
    }
  }
  return {
    draw,
    fire,
    prepare,
    canvas: renderer.domElement,
    quality(value) {
      quality = value
      if (quality) scale = 1
      lastFrame = 0
      life = -1
      resize()
    },
  }
}
