import { guns } from './arsenal.js'
import * as T from 'three'
import { library, rifle, operator } from './models.js'
import { EYE, blocks, dir, wallHit } from './world.js'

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
  for (let id = 0; id < 8; id++) {
    const a = operator(id % 2, third[0])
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
      scale * Math.min(1, Math.sqrt(1800000 / (innerWidth * innerHeight)))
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
      .set(source.x, source.y + EYE, source.z)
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
  let cursor = 0
  function fire(e, me, ps) {
    if (!e.end) return
    impact(e, ps[e.id])
    if (e.id === me.id && !e.secondary && e.gun === me.gun) {
      kick = [1, 1.65, 0.82, 0.64, 1.5, 1.1, 0.77, 1.24][e.gun]
    }
    if (e.id === me.id && !e.from && ![2, 5, 6, 7].includes(e.gun)) return
    const p = ps[e.id],
      v = dir(p.yaw, p.pitch)
    const r = rays[cursor++ % rays.length],
      buf = r.line.geometry.attributes.position
    buf.array.set(e.from || [p.x + v[0], p.y + 1.34 + v[1], p.z + v[2]])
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
    if (now - start < 1000) return
    const fps = Math.round((1000 * (frames - 1)) / (now - start))
    perf.textContent = fps + ' FPS'
    if (!quality) {
      fast = fps > 56 ? fast + 1 : 0
      const next =
        fps < 36
          ? Math.max(0.5, scale - (fps < 18 ? 0.25 : 0.12))
          : fast >= 5
            ? Math.min(1, scale + 0.05)
            : scale
      if (next !== scale) {
        scale = next
        fast = 0
        resize()
      }
    }
    frames = 0
    start = now
  }
  function draw(dt, ps, me, aim) {
    const now = performance.now(),
      refresh = now >= hudAt
    measure(now)
    select(me.gun)
    const w = guns[me.gun]
    const lerp = 1 - Math.exp(-dt * 18)
    // Keep the optical centre and projection fixed throughout the bolt cycle.
    const scoped = me.gun === 1 && aim.ads && !!me.hp && !me.swap
    if (me.gun === 1) zoom = scoped ? 1 : 0
    else
      zoom += ((aim.ads && !me.load && !me.swap && me.hp ? 1 : 0) - zoom) * lerp
    if (aim.walk) stride += dt * (aim.sprint ? 15 : 10)
    eyePosition.set(me.x, me.y + (me.hp ? EYE : 0.56), me.z)
    const snap =
      life !== me.life || camera.position.distanceToSquared(eyePosition) > 2
    camera.position.lerp(eyePosition, snap ? 1 : 1 - Math.exp(-dt * 50))
    life = me.life
    camera.rotation.set(aim.pitch, aim.yaw, 0)
    camera.fov = 73 - (73 - w.fov) * zoom
    scope.hidden = !scoped
    if (scoped) scope.classList.toggle('cycling', me.ready > 0 || me.load > 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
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
      r.position.lerp(vec, dist > 2 ? 1 : lerp)
      r.rotation.y = p.yaw
      a.weapon.rotation.x = p.pitch
      a.phase = (a.phase || 0) + Math.min(dist * lerp, 0.3) * 3.75
      a.legs[0].rotation.x = Math.min(0.56, dist * 2.4) * Math.sin(a.phase)
      a.legs[1].rotation.x = -a.legs[0].rotation.x
      if (p.team !== me.team) a.label.hidden = true
      if (refresh && p.team === me.team) {
        a.label.hidden = true
        vec.set(p.x, p.y + 1.97, p.z)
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
    for (const r of rays)
      if (r.line.visible) {
        r.line.material.opacity = Math.min(1, r.time * 10)
        if (r.time <= 0) r.line.visible = false
        r.time -= dt
      }
    const hip = 1 - zoom,
      bob = aim.walk ? 0.01 * hip : 0,
      reload =
        Math.sin((Math.PI * me.load) / w.load) +
        Math.sin((Math.PI * me.swap) / 0.32)
    gun.position.set(
      0.238 * hip + Math.sin(stride) * bob,
      -0.17 - 0.085 * hip - 0.14 * reload + Math.cos(2 * stride) * bob,
      -0.44 + kick * (aim.ads ? 0.018 : 0.041) + 0.075 * zoom,
    )
    gun.rotation.set(
      kick * (aim.ads ? 0.011 : 0.052) - 0.28 * reload,
      0.14 * hip + 0.34 * reload,
      -0.88 * reload,
    )
    flash.visible = kick > 0.5
    flash.rotation.z = Math.random() * 5
    flare.intensity = kick * 3
    kick *= Math.exp(-dt * 17)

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
    canvas: renderer.domElement,
    quality(value) {
      quality = value
      scale = 1
      lastFrame = 0
      life = -1
      resize()
    },
  }
}
