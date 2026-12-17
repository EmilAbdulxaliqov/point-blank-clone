import * as T from 'three'
import { library, rifle, operator } from './models.js'
import { EYE, LOAD, blocks, dir, wallHit } from './world.js'

const colors = ['#5bbcff', '#ff6447']
const radar = document.querySelector('#radar').getContext('2d')
function drawRadar(ps, me, yaw) {
  const c = radar
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, 300, 400)
  c.fillStyle = '#0d1117c9'
  c.fillRect(12, 0, 276, 400)
  c.translate(150, 200)
  c.scale(8.72, 8.72)
  c.fillStyle = '#ddd4be6b'
  for (const { x, z, w, d, type } of blocks) {
    if (type !== 'step') c.fillRect(x - w / 2, z - d / 2, w, d)
  }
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
    antialias: true,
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
  const carbine = rifle(false),
    actors = []
  const gun = rifle(true)
  overlay.add(gun)
  const flash = new T.Mesh(
    new T.OctahedronGeometry(0.099),
    new T.MeshBasicMaterial({ color: 0xffda65 }),
  )
  flash.position.set(0, 0, -0.94)
  gun.add(flash)
  const flare = new T.PointLight(0xffb735, 0, 2)
  flare.position.set(-0.08, 0.15, -0.76)
  gun.add(flare)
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
    const a = operator(id % 2, carbine)
    a.root.add(shadow.clone())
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
  function resize() {
    const ratio = quality || 1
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
  function fire(e, me, ps) {
    if (e.id === me.id) {
      kick = 1
      return
    }
    const p = ps[e.id],
      v = dir(p.yaw, p.pitch)
    const start = new T.Vector3(p.x + v[0], p.y + 1.34 + v[1], p.z + v[2])
    const target = vec.fromArray(e.end)
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints([start, target]),
      new T.LineBasicMaterial({ color: 0xffd66a, transparent: true }),
    )
    rays.push({ line, time: 0.085 })
    scene.add(line)
  }
  function draw(dt, ps, me, aim) {
    const lerp = 1 - Math.exp(-dt * 18)
    zoom += ((aim.ads && !me.load && me.hp ? 1 : 0) - zoom) * lerp
    if (aim.walk) stride += dt * (aim.sprint ? 15 : 10)
    camera.position.set(me.x, me.y + (me.hp ? EYE : 0.56), me.z)
    camera.rotation.set(aim.pitch + kick * 0.009, aim.yaw, 0)
    camera.fov = 73 - 26 * zoom
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const p of ps) {
      const a = actors[p.id],
        r = a.root
      r.visible = p.id !== me.id && !!p.hp
      a.label.hidden = true
      if (!r.visible) continue
      vec.set(p.x, p.y, p.z)
      const dist = r.position.distanceTo(vec)
      r.position.lerp(vec, dist > 2 ? 1 : lerp)
      r.rotation.y = p.yaw
      a.weapon.rotation.x = p.pitch
      a.phase = (a.phase || 0) + Math.min(dist * lerp, 0.3) * 3.75
      a.legs[0].rotation.x = Math.min(0.56, dist * 2.4) * Math.sin(a.phase)
      a.legs[1].rotation.x = -a.legs[0].rotation.x
      if (p.team === me.team) {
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
          a.label.textContent = p.name
          a.label.style.left = (1 + vec.x) * 50 + '%'
          a.label.style.top = (1 - vec.y) * 50 + '%'
        }
      }
    }
    for (let j = rays.length - 1; j >= 0; j--) {
      const r = rays[j]
      r.time -= dt
      r.line.material.opacity = Math.max(0, r.time * 10)
      if (r.time <= 0) {
        scene.remove(r.line)
        r.line.geometry.dispose()
        r.line.material.dispose()
        rays.splice(j, 1)
      }
    }
    const hip = 1 - zoom,
      bob = aim.walk ? 0.01 * hip : 0,
      reload = Math.sin((Math.PI * me.load) / LOAD)
    gun.position.set(
      0.238 * hip + Math.sin(stride) * bob,
      -0.17 - 0.085 * hip - 0.14 * reload + Math.cos(2 * stride) * bob,
      -0.44 + kick * 0.041 + 0.075 * zoom,
    )
    gun.rotation.set(
      kick * 0.05 - 0.28 * reload,
      0.14 * hip + 0.34 * reload,
      -0.88 * reload,
    )
    flash.visible = kick > 0.67
    flash.rotation.z = Math.random() * 5
    flare.intensity = kick * 3
    kick *= Math.exp(-dt * 17)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.clearDepth()
    if (me.hp) renderer.render(overlay, eye)
    drawRadar(ps, me, aim.yaw)
  }
  return {
    draw,
    fire,
    canvas: renderer.domElement,
    quality(value) {
      quality = value
      resize()
    },
  }
}
