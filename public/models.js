import { guns } from './arsenal.js'
import * as T from 'three'
import { mergeGeometries } from '/merge.js'
import { blocks, BRIDGE } from './world.js'

const plain = new T.MeshLambertMaterial({ vertexColors: true })
const glass = new T.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
  side: T.DoubleSide,
})
const baked = new T.MeshBasicMaterial({ vertexColors: true })
const lattice = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
})
const light = new T.MeshBasicMaterial({ vertexColors: true })
const inner = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.BackSide,
})
const metal = new T.MeshPhongMaterial({
  vertexColors: true,
  shininess: 36,
})
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(0.5, 9, 6),
  cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 9)
const wood = 0x6b3823,
  trim = 0x3c2119,
  gold = 0xd59a46,
  ivory = 0xe9d4ab,
  ink = 0x191d21,
  steel = 0x42474b
const pi = Math.PI

// Batch all stationary detail by material to keep draw calls low.
function kit(stationary = false) {
  const sets = new Map(),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    pos = new T.Vector3(),
    scale = new T.Vector3()
  function part(
    geometry,
    color,
    x,
    y,
    z,
    w,
    h,
    d,
    rx = 0,
    ry = 0,
    rz = 0,
    material = plain,
  ) {
    const g = geometry.clone()
    m.compose(
      pos.set(x, y, z),
      q.setFromEuler(new T.Euler(rx, ry, rz)),
      scale.set(w, h, d),
    )
    g.applyMatrix4(m)
    // Remove faces which are outside every possible camera position. Do this
    // before merging, once, to avoid sending hidden triangles every frame.
    if (stationary && geometry === cube) {
      const faces = []
      for (let i = 0; i < 36; i += 6) {
        const j = g.index.array[i]
        const n = g.attributes.normal,
          p = g.attributes.position
        if (
          (n.getY(j) > 0.999 && p.getY(j) > 8) ||
          (n.getY(j) < -0.999 && p.getY(j) < 0.5) ||
          (Math.abs(n.getZ(j)) > 0.999 && p.getZ(j) * n.getZ(j) > 21) ||
          (Math.abs(n.getX(j)) > 0.999 && p.getX(j) * n.getX(j) > 14)
        )
          continue
        for (let k = i; k < i + 6; k++) faces.push(g.index.array[k])
      }
      g.setIndex(faces)
    }
    const c = new T.Color(color),
      arr = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < arr.length; i += 3) c.toArray(arr, i)
    // Bake the fixed sunlight into vertices of static props only.
    if (stationary && (material === plain || material === metal)) {
      const n = g.attributes.normal.array
      for (let j = 0; j < n.length; j += 3) {
        const k = Math.max(0, -n[j] * 0.5 + n[j + 1] * 0.8 + n[j + 2] * 0.32)
        const l = Math.max(0, n[j] * 0.44 + n[j + 1] * 0.22 - n[j + 2] * 0.87)
        arr[j] *= 0.53 + 0.67 * k + 0.39 * l
        arr[j + 1] *= 0.48 + 0.59 * k + 0.29 * l
        arr[j + 2] *= 0.42 + 0.52 * k + 0.17 * l
      }
      material = baked
    }
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    if (!sets.has(material)) sets.set(material, [])
    sets.get(material).push(g)
  }
  function finish() {
    const group = new T.Group()
    for (const [material, gs] of sets) {
      const mesh = new T.Mesh(mergeGeometries(gs), material)
      if (stationary) {
        mesh.matrixAutoUpdate = false
        // Draw the solid architecture before the large background textures.
        if (material.map) mesh.renderOrder = material.userData.order
      }
      group.add(mesh)
      for (const g of gs) g.dispose()
    }
    return group
  }
  return {
    box: (...a) => part(cube, ...a),
    ball: (...a) => part(sphere, ...a),
    tube: (...a) => part(cylinder, ...a),
    part,
    finish,
  }
}
let seed = 32
function rand() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
function paint(w, h, draw, lit = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 1
  return new (lit ? T.MeshBasicMaterial : T.MeshLambertMaterial)({
    map,
    vertexColors: true,
  })
}
function bookTexture() {
  return paint(1024, 512, (c, w, h) => {
    c.fillStyle = '#241713'
    c.fillRect(0, 0, w, h)
    const colors = [
      '#8a3630',
      '#c99253',
      '#705042',
      '#3c6563',
      '#654233',
      '#c2a07b',
      '#54432f',
      '#38434f',
      '#865534',
      '#884a2b',
    ]
    for (let y = 0; y < h; y += 86) {
      for (let x = 0; x < w;) {
        const bw = 8 + rand() * 15,
          bh = 48 + rand() * 29
        c.fillStyle = colors[Math.floor(rand() * colors.length)]
        c.fillRect(x, y + 78 - bh, bw - 1, bh)
        c.fillStyle = '#ffffff32'
        c.fillRect(x + 1, y + 78 - bh, 1.5, bh)
        c.fillStyle = '#efd789b0'
        c.fillRect(x + 1, y + 83 - bh, bw - 3, 2)
        c.fillRect(x + 1, y + 71, bw - 3, 1)
        if (rand() < 0.65) {
          c.fillRect(x + 3, y + 94 - bh, bw - 6, 7)
          c.fillRect(x + 2, y + 66, bw - 5, 2)
        }
        x += bw + rand() * 1.8
      }
      const g = c.createLinearGradient(0, y, 0, y + 80)
      g.addColorStop(0, '#110700ed')
      g.addColorStop(0.42, '#18060022')
      g.addColorStop(0.84, '#18060000')
      g.addColorStop(1, '#1106009a')
      c.fillStyle = g
      c.fillRect(0, y, w, 80)
      c.fillStyle = '#8e5431'
      c.fillRect(0, y + 78, w, 6)
      c.fillStyle = '#ce8850'
      c.fillRect(0, y + 78, w, 1)
    }
  })
}
function floorTexture() {
  return paint(
    1440,
    2112,
    (c, w, h) => {
      c.scale(48, 48)
      c.translate(15, 22)
      c.fillStyle = '#765341'
      c.fillRect(-15, -22, 30, 44)
      for (let x = -15; x < 15; x++)
        for (let z = -22; z < 22; z++) {
          const b = rand() * 13
          c.fillStyle =
            'rgb(' + (185 + b) + ',' + (154 + b) + ',' + (120 + b) + ')'
          c.fillRect(x + 0.007, z + 0.007, 0.985, 0.985)
          c.fillStyle = '#584337'
          c.beginPath()
          c.moveTo(x - 0.11, z)
          c.lineTo(x, z - 0.11)
          c.lineTo(x + 0.11, z)
          c.lineTo(x, z + 0.11)
          c.fill()
        }
      c.fillStyle = '#77282a'
      c.fillRect(-2.2, -22, 4.4, 44)
      for (const s of [-1, 1]) {
        for (const a of [1.79, 1.86, 2.1, 2.14]) {
          c.fillStyle = '#d39b56'
          c.fillRect(s * a, -22, 0.025, 44)
        }
        c.strokeStyle = '#eeb45a8a'
        c.lineWidth = 0.018
        for (let z = -22; z < 22; z += 0.26) {
          c.save()
          c.translate(s * 1.98, z)
          c.rotate(pi / 4)
          c.strokeRect(-0.06, -0.06, 0.12, 0.12)
          c.restore()
        }
      }
      for (let z = -20; z <= 20; z += 4) {
        c.save()
        c.translate(0, z)
        c.rotate(pi / 4)
        c.strokeStyle = '#c6774266'
        c.strokeRect(-1, -1, 2, 2)
        c.rotate(pi / 4)
        c.strokeRect(-1, -1, 2, 2)
        c.restore()
      }
      for (let i = 0; i < 30000; i++) {
        c.fillStyle = rand() < 0.5 ? '#45201418' : '#fff6d311'
        c.fillRect(rand() * 30 - 15, rand() * 44 - 22, 0.04, 0.03)
      }
      for (const z of [-16, -8, 0, 8, 16]) {
        c.save()
        c.translate(0, z)
        c.transform(1, 0.28, 0, 1, 0, 0)
        const g = c.createLinearGradient(-15, 0, 7, 0)
        g.addColorStop(0, '#ffce77b0')
        g.addColorStop(1, '#fff6c900')
        c.fillStyle = g
        for (let j = -2; j < 2; j++) c.fillRect(-15, j, 22, 0.91)
        c.restore()
      }
      for (const b of blocks) {
        if (b.base || b.type === 'step') continue
        for (let k = 1; k <= 14; k++) {
          const r = 0.003 * k * k
          c.fillStyle = '#20100915'
          c.fillRect(
            b.x - b.w / 2 - r,
            b.z - b.d / 2 - r,
            b.w + r * 2,
            b.d + r * 2,
          )
        }
        c.fillStyle = '#27120a32'
        c.fillRect(b.x - b.w / 2 + 0.34, b.z - b.d / 2 + 0.21, b.w, b.d)
      }
    },
    true,
  )
}
function windowTexture() {
  return paint(
    384,
    768,
    (c, w, h) => {
      c.fillStyle = '#482b1c'
      c.fillRect(0, 0, w, h)
      c.beginPath()
      c.arc(192, 200, 178, pi, pi * 2)
      c.lineTo(370, h)
      c.lineTo(14, h)
      c.closePath()
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#ffbe62')
      g.addColorStop(0.3, '#fffceb')
      g.addColorStop(0.8, '#ffe7ab')
      g.addColorStop(1, '#ee953e')
      c.fillStyle = g
      c.fill()
      c.clip()
      c.strokeStyle = '#875530'
      c.lineWidth = 6
      for (let i = 0; i <= 12; i++) {
        c.beginPath()
        c.moveTo(192, 200)
        c.lineTo(
          192 + 180 * Math.cos((pi * i) / 12),
          200 - 180 * Math.sin((pi * i) / 12),
        )
        c.stroke()
      }
      for (const r of [77, 160]) {
        c.beginPath()
        c.arc(192, 200, r, pi, pi * 2)
        c.stroke()
      }
      for (let x = 14; x <= 370; x += 44.5) {
        c.lineWidth = x === 192 ? 12 : 5
        c.beginPath()
        c.moveTo(x, 200)
        c.lineTo(x, h)
        c.stroke()
      }
      for (let y = 200; y < h; y += 90) {
        c.lineWidth = y === 200 ? 13 : 5
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(w, y)
        c.stroke()
      }
    },
    true,
  )
}
export function library() {
  const { box, ball, tube, part, finish } = kit(true)
  const books = bookTexture(),
    windowMat = windowTexture(),
    floor = floorTexture()
  windowMat.userData.order = 1
  books.userData.order = 2
  floor.userData.order = 3
  const plane = new T.PlaneGeometry()
  function inset(col, x, y, z, w, d, turn = 0, mat = plain) {
    part(plane, col, x, y, z, w, d, 1, -pi / 2, 0, turn, mat)
  }
  inset(0xffffff, 0, 0, 0, 30, 44, 0, floor)
  function shelf(x, y, z, w, h, d, side) {
    const a = side ? pi / 2 : 0
    if (Math.abs(x) > 14 || Math.abs(z) > 21) {
      // Only the inner face of the book stacks along the walls can be seen.
      const sign = Math.sign(side ? x : z)
      part(
        plane,
        0xffffff,
        x - (side ? (sign * d) / 2 : 0),
        y + h / 2,
        z - (side ? 0 : (sign * d) / 2),
        w,
        h,
        1,
        0,
        side ? (-sign * pi) / 2 : sign === 1 ? pi : 0,
        0,
        books,
      )
      box(trim, x, y + h - 0.05, z, w, 0.14, d + 0.14, 0, a)
      box(wood, x, y + h / 2, z, 0.12, h, d + 0.1, 0, a)
      return
    }
    box(0xffffff, x, y + h / 2, z, w, h, d, 0, a, 0, books)
    for (const s of [-1, 1]) {
      const end = (col, offset, width, height) =>
        box(
          col,
          x + (side ? 0 : s * offset),
          y + h / 2,
          z - (side ? s * offset : 0),
          0.028,
          height,
          width,
          0,
          a,
        )
      end(trim, w / 2 + 0.01, d + 0.04, h - 0.3)
      end(0xa0683c, w / 2 + 0.03, d - 0.14, h - 0.46)
      end(wood, w / 2 + 0.05, d - 0.18, h - 0.5)
      end(0x56301e, w / 2 + 0.066, d - 0.35, h - 0.7)
    }
    const plank = (col, u, v, W, H, D) =>
      box(col, x + (side ? 0 : u), y + v, z - (side ? u : 0), W, H, D, 0, a)
    for (const s of [-1, 1]) {
      plank(trim, s * (w / 2 - 0.065), h / 2, 0.14, h, d + 0.1)
      plank(wood, s * (w / 2 - 0.065), h / 2, 0.082, h, d + 0.135)
    }
    for (const v of [0.08, h - 0.08]) {
      plank(trim, 0, v, w + 0.08, 0.16, d + 0.16)
      plank(gold, 0, v, w + 0.1, 0.018, d + 0.17)
    }
    plank(wood, 0, h - 0.02, w + 0.19, 0.07, d + 0.23)
    plank(wood, 0, h / 2, 0.08, h, d + 0.06)
  }
  for (const { type, x, z, w, d, h, base: y } of blocks) {
    const s = Math.sign(x || z)
    if (type === 'shelf') {
      shelf(x, y, z, Math.max(w, d), h, Math.min(w, d), w < d)
      continue
    }
    if (type === 'column') {
      box(0x93583a, x, 5.5, z, 1, 11, 1)
      for (const a of [-1, 1]) {
        box(wood, x + a * 0.49, 5.5, z, 0.08, 11, 0.66)
        box(wood, x, 5.5, z + a * 0.49, 0.66, 11, 0.08)
      }
      for (const v of [0.15, 0.5, 3.2, 6.7, 7, 10.2, 10.55]) {
        box(trim, x, v, z, 1.28, 0.24, 1.28)
        box(gold, x, v + 0.11, z, 1.31, 0.025, 1.31)
      }
      continue
    }
    if (type === 'glass') {
      // One layer of glass, brass perimeter and inlaid joints.
      part(plane, 0x64d8f5, x, BRIDGE, z, w, d, 1, -pi / 2, 0, 0, glass)
      for (const side of [-1, 1]) {
        box(steel, 0, BRIDGE - 0.08, side * 1.95, w, 0.21, 0.15)
        box(
          0x8ffaff,
          0,
          BRIDGE + 0.035,
          side * 1.95,
          w,
          0.025,
          0.08,
          0,
          0,
          0,
          light,
        )
        box(gold, 0, BRIDGE - 0.04, side * 1.75, w, 0.04, 0.035)
      }
      for (let j = -6; j <= 6; j++) {
        box(ink, j * 1.9, BRIDGE - 0.06, 0, 0.09, 0.12, d)
        box(0x8ba6af, j * 1.9, BRIDGE + 0.003, 0, 0.04, 0.01, d)
      }
      box(steel, 0, BRIDGE - 0.065, 0, w, 0.09, 0.06)
      continue
    }
    if (type === 'base') {
      const team = s > 0 ? 0x215692 : 0x9c302a
      box(wood, x, 1.5, z, w, h, d)
      box(team, x, 3.01, z, w, 0.02, d)
      for (const edge of [-1, 1]) {
        box(gold, edge * 2.05, 3.025, z, 0.065, 0.02, d)
        box(gold, edge * 7, 3.025, s * 17.1, 9.3, 0.02, 0.065)
        for (let k = 0; k < 3; k++)
          box(
            ivory,
            edge * (10.4 + k * 0.42),
            3.035,
            s * 19.6,
            0.18,
            0.01,
            1,
            0,
            -edge * s * 0.45,
          )
        shelf(edge * 6.85, 0, s * 17.24, 9, 2.94, 0.46, false)
      }
      continue
    }
    if (type === 'step') {
      const middle = x === 0
      const bottom = middle ? 0 : 3
      box(wood, x, (h + bottom) / 2, z, w, h - bottom, d)
      inset(
        middle ? (z > 0 ? 0x215692 : 0x9c302a) : 0x344858,
        x,
        h + 0.008,
        z,
        w - 0.32,
        d,
      )
      inset(
        middle ? gold : 0x82ced9,
        x,
        h + 0.019,
        z + Math.sign(z) * (middle ? -1 : 1) * d * 0.41,
        w,
        d * 0.16,
      )
      continue
    }
    if (['wall', 'end', 'gallery', 'landing'].includes(type)) {
      box(wood, x, y + h / 2, z, w, h, d)
      if (type === 'gallery') {
        for (let i = -12; i <= 12; i += 6)
          shelf(s * 11.68, 0, i, 5.86, 2.86, 0.55, true)
        box(trim, x, 2.97, 0, 3.6, 0.06, 34)
        for (const a of [-1, 1]) {
          box(gold, x + a * 1.62, 3.01, 0, 0.06, 0.02, 34)
          for (let j = 0; j < 3; j++)
            for (const edge of [-1, 1])
              box(
                0x8fe6fc,
                x + edge * 0.38,
                3.015,
                a * (10.4 + j * 0.58),
                0.91,
                0.02,
                0.14,
                0,
                -a * edge * 0.54,
              )
        }
      }
      if (type === 'landing') box(steel, x, BRIDGE, 0, w, 0.02, d)
      continue
    }
    box(wood, x, y + h / 2, z, w, h, d)
    for (const v of [0.09, h - 0.1]) {
      box(trim, x, y + v, z, w + 0.08, 0.16, d + 0.08)
      box(gold, x, y + v, z, w + 0.1, 0.019, d + 0.1)
    }
    for (const a of [-1, 1]) {
      for (const b of [-1, 1])
        box(
          trim,
          x + (w / 2 - 0.1) * a,
          y + h / 2,
          z + (b * d) / 2,
          0.12,
          h,
          0.06,
        )
      box(0x995933, x, y + h / 2, z + (a * d) / 2, w - 0.52, h - 0.56, 0.04)
      box(wood, x, y + h / 2, z + (a * d) / 2, w - 0.61, h - 0.64, 0.06)
    }
    if (type === 'desk') {
      for (let j = 0; j < 3; j++)
        box(
          [0x663532, 0xc6a86d, 0x3e5151][j],
          x + 0.6,
          y + h + 0.04 + j * 0.083,
          z,
          0.45,
          0.08,
          0.34,
          0,
          j * 0.13,
        )
      tube(gold, x - 0.68, y + h + 0.17, z, 0.042, 0.34, 0.042)
      tube(gold, x - 0.68, y + h + 0.04, z, 0.25, 0.08, 0.25)
      ball(0x1c7951, x - 0.68, y + h + 0.38, z, 0.48, 0.24, 0.27)
      box(0xffe3a4, x - 0.68, y + h + 0.29, z, 0.38, 0.05, 0.17, 0, 0, 0, light)
    }
  }
  for (const s of [-1, 1]) {
    for (let z = -19; z < 22; z += 5.5) {
      for (let level = 0; level < 3; level++)
        shelf(14.65 * s, 0.05 + 3.56 * level, z, 5.48, 3.55, 0.7, true)
      part(
        plane,
        0xffffff,
        s * 14.2,
        7.6,
        z,
        3.2,
        6.15,
        1,
        0,
        (-s * pi) / 2,
        0,
        windowMat,
      )
      box(trim, s * 14.15, 4.5, z, 0.4, 0.17, 3.5)
    }
    for (let x = -12; x <= 12; x += 4) {
      for (let k = 0; k < 3; k++)
        shelf(x, k * 3.55, 21.68 * s, 4, 3.54, 0.65, false)
      if (x % 8 === 0)
        part(
          plane,
          0xffffff,
          x,
          7.5,
          21.2 * s,
          3.65,
          6.3,
          1,
          0,
          s === 1 ? pi : 0,
          0,
          windowMat,
        )
    }
    for (const a of [-1, 1]) {
      const x = a * 4
      box(s > 0 ? 0x2055a0 : 0xa02a26, x, 6.25, s * 21.1, 2.2, 6.6, 0.1)
      for (const b of [-1, 1]) {
        box(gold, x + b * 0.98, 6.25, s * 21, 0.04, 6.6, 0.04)
        box(ivory, x + b * 0.43, 6, s * 21, 0.63, 0.34, 0.12, 0, 0, b * 0.46)
      }
    }
    for (const y of [8.45, 10.6]) {
      box(trim, s * 12.95, y, 0, 4.1, 0.38, 44)
      box(gold, s * 10.88, y + 0.1, 0, 0.12, 0.07, 44)
      box(trim, s * 10.9, y + 1, 0, 0.12, 0.13, 44)
      for (let z = -22; z <= 22; z += 1)
        part(
          plane,
          0x5d2e21,
          s * 10.9,
          y + 0.5,
          z,
          0.075,
          1,
          1,
          0,
          pi / 2,
          0,
          lattice,
        )
    }
  }
  box(0x533325, 0, 11.5, 0, 30, 0.7, 44)
  for (let z = -20; z <= 20; z += 5) {
    box(0xffe2a1, 0, 11, z, 9, 0.1, 4.8, 0, 0, 0, light)
    box(trim, 0, 10.7, z - 2.5, 30, 0.54, 0.3)
    for (let x = -5; x <= 5; x++) box(wood, x, 10.93, z, 0.08, 0.12, 5)
  }
  for (const z of [-11, 11]) {
    tube(ink, 0, 9.25, z, 0.05, 3.5, 0.05)
    part(
      new T.TorusGeometry(1.45, 0.07, 6, 32),
      gold,
      0,
      7.6,
      z,
      1,
      1,
      1,
      pi / 2,
    )
    for (let j = 0; j < 10; j++) {
      const a = (j * pi) / 5,
        x = 1.45 * Math.sin(a),
        b = z + 1.45 * Math.cos(a)
      tube(gold, x, 7.78, b, 0.14, 0.4, 0.14)
      ball(0xffe1a2, x, 8.06, b, 0.22, 0.36, 0.22, 0, 0, 0, light)
    }
  }
  tube(trim, 0, 1.42, 0, 2.35, 0.22, 2.35)
  tube(gold, 0, 1.6, 0, 1.85, 0.17, 1.85)
  tube(gold, 0, 2, 0, 0.32, 1, 0.32)
  ball(0xcd9147, 0, 3.21, 0, 1.7, 1.7, 1.7, 0, 0, 0, metal)
  for (let j = 0; j < 5; j++)
    part(
      new T.TorusGeometry(1.46 + j * 0.05, 0.055, 4, 28),
      gold,
      0,
      3.2,
      0,
      1,
      1,
      1,
      j * 0.65,
      j * 0.94,
      0,
      metal,
    )
  for (let i = 0; i < 130; i++)
    inset(
      0xf0dbac,
      (rand() - 0.5) * 22,
      0.014,
      (rand() - 0.5) * 41,
      0.24,
      0.34,
      rand() * pi,
    )
  return finish()
}
// Coordinates in the plane of the blade, ordered from the guard around the tip.
const outlines = [
  [
    [-0.024, 0],
    [-0.02, 0.049],
    [-0.046, 0.093],
    [-0.098, 0.12],
    [-0.157, 0.122],
    [-0.212, 0.106],
    [-0.251, 0.085],
    [-0.215, 0.145],
    [-0.159, 0.179],
    [-0.097, 0.191],
    [-0.03, 0.174],
    [0.017, 0.131],
    [0.039, 0.075],
    [0.028, 0],
  ],
  [
    [-0.016, 0],
    [-0.054, 0.068],
    [0, 0.277],
    [0.054, 0.068],
    [0.016, 0],
  ],
  [
    [-0.033, 0],
    [-0.039, 0.061],
    [-0.027, 0.222],
    [0, 0.303],
    [0.027, 0.222],
    [0.039, 0.061],
    [0.033, 0],
  ],
  [
    [-0.022, 0],
    [-0.022, 0.166],
    [-0.17, 0.125],
    [-0.186, 0.183],
    [-0.175, 0.276],
    [-0.135, 0.244],
    [0.062, 0.244],
    [0.083, 0.191],
    [0.02, 0.178],
    [0.02, 0],
  ],
  [
    [-0.026, 0],
    [-0.049, 0.119],
    [-0.124, 0.21],
    [-0.148, 0.307],
    [-0.125, 0.352],
    [-0.089, 0.316],
    [0.007, 0.184],
    [0.032, 0.097],
    [0.026, 0],
  ],
  [
    [-0.02, 0],
    [-0.022, 0.333],
    [0.021, 0.413],
    [0.024, 0],
  ],
]
function gear(view, n) {
  const { box, tube, ball, part, finish } = kit()
  const w = guns[n],
    paint = w.color,
    dark = 0x11151b,
    edge = 0x8a969e
  let length = 0.24
  const ring = (x, y, z, r, col) =>
    part(
      new T.TorusGeometry(r, 0.006, 6, 20),
      col,
      x,
      y,
      z,
      1,
      1,
      1,
      0,
      0,
      0,
      metal,
    )
  if (w.type === 'pistol') {
    const len = [0.255, 0.35, 0.268, 0.23, 0.255, 0.327][n - 8]
    length = len + (w.quiet ? 0.17 : 0)
    const revolver = n === 9,
      twin = n === 12
    const slide = revolver ? edge : steel
    box(dark, 0, -0.082, 0.002, 0.075, 0.18, 0.099, -0.23)
    box(steel, 0, -0.171, 0.022, 0.085, 0.024, 0.11, -0.23)
    box(ink, 0, -0.025, -0.062, 0.078, 0.047, 0.225)
    box(
      slide,
      0,
      0.014,
      -(len - 0.055) / 2,
      0.081,
      0.062,
      len + 0.055,
      0,
      0,
      0,
      metal,
    )
    box(ink, 0, 0.047, -0.066, 0.068, 0.01, 0.162)
    for (const s of [-1, 1]) {
      box(paint, s * 0.041, 0.026, -0.5 * len, 0.004, 0.012, len * 0.88)
      box(dark, s * 0.024, 0.06, 0.024, 0.019, 0.026, 0.032)
      box(paint, s * 0.024, 0.063, 0.041, 0.008, 0.008, 0.003, 0, 0, 0, light)
      for (let i = 0; i < 5; i++)
        box(
          dark,
          s * 0.041,
          0.009,
          0.039 - 0.012 * i,
          0.004,
          0.045,
          0.006,
          -0.28,
        )
      if (twin)
        tube(
          ink,
          s * 0.033,
          0.017,
          -0.191,
          0.062,
          0.17,
          0.062,
          pi / 2,
          0,
          0,
          metal,
        )
    }
    box(paint, 0, 0.057, -len + 0.023, 0.009, 0.024, 0.022)
    box(ink, 0, -0.064, -0.123, 0.019, 0.052, 0.016)
    box(steel, 0, -0.09, -0.079, 0.021, 0.01, 0.094)
    if (revolver) {
      tube(ink, 0, -0.018, -0.082, 0.124, 0.112, 0.124, pi / 2)
      for (let i = 0; i < 6; i++)
        tube(
          edge,
          0.046 * Math.sin((pi * i) / 3),
          -0.018 + 0.046 * Math.cos((pi * i) / 3),
          -0.083,
          0.032,
          0.088,
          0.032,
          pi / 2,
          0,
          0,
          metal,
        )
    }
    if (w.quiet) {
      tube(dark, 0, 0.015, -len - 0.082, 0.079, 0.186, 0.079, pi / 2)
      for (let i = 0; i < 3; i++)
        tube(
          steel,
          0,
          0.015,
          -len - 0.044 * i - 0.024,
          0.081,
          0.008,
          0.081,
          pi / 2,
        )
    }
    if (n === 11) box(steel, 0, -0.214, 0.036, 0.076, 0.102, 0.098, -0.23)
    if (n === 13) {
      for (const s of [-1, 1])
        box(ink, s * 0.043, 0.09, -0.038, 0.013, 0.081, 0.074)
      box(ink, 0, 0.132, -0.038, 0.098, 0.012, 0.074)
      box(paint, 0, 0.092, -0.057, 0.079, 0.069, 0.009, 0, 0, 0, glass)
    }
  } else if (w.type === 'blade') {
    tube(ink, 0, -0.046, 0, 0.054, 0.194, 0.056)
    for (let i = 0; i < 8; i++)
      tube(
        i === 0 || i === 7 ? paint : steel,
        0,
        0.026 - i * 0.022,
        0,
        0.061,
        0.01,
        0.061,
      )
    if (n === 14 || n === 15) ring(0, -0.17, 0, 0.031, paint)
    if (n !== 17)
      box(steel, 0, 0.044, 0, n === 16 ? 0.167 : 0.097, 0.018, 0.059)
    const outline = outlines[n - 14]
    function facet(points, z, depth, col, bevel) {
      const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
      const g = new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 1,
      })
      g.setIndex(
        Array.from({ length: g.attributes.position.count }, (_, i) => i),
      )
      part(g, col, 0, 0.044, z, 1, 1, 1, 0, 0, 0, metal)
      g.dispose()
    }
    facet(outline, -0.005, 0.01, 0xcad4dc, 0.005)
    facet(
      outline.map(([x, y]) =>
        n === 14
          ? [x * 0.94, y * 0.92 + 0.008]
          : n === 17
            ? [x * 0.95, y * 0.96]
            : [x * 0.9 + 0.002, y * 0.96],
      ),
      -0.011,
      0.022,
      steel,
      0.001,
    )
    const spine =
      n === 14
        ? [
            [0.011, 0.011],
            [0.017, 0.064],
            [-0.014, 0.125],
            [-0.082, 0.159],
            [-0.148, 0.151],
            [-0.086, 0.148],
            [-0.022, 0.116],
            [0.007, 0.062],
            [0, 0.011],
          ]
        : n === 18
          ? [
              [0.01, 0.01],
              [0.001, 0.119],
              [-0.084, 0.25],
              [-0.012, 0.113],
              [-0.004, 0.01],
            ]
          : [
              [0, 0.014],
              [-0.008, 0.065],
              [0, outline[2][1] * 0.77],
              [0.008, 0.065],
            ]
    facet(spine, -0.013, 0.026, paint, 0.0006)
  } else {
    if (n === 20) {
      ball(ink, 0, 0, 0, 0.153, 0.189, 0.153)
      for (let i = 0; i < 10; i++)
        for (let row = -1; row <= 1; row++) {
          const a = (pi * i) / 5,
            r = row ? 0.061 : 0.071
          box(
            0x555744,
            r * Math.sin(a),
            row * 0.046,
            r * Math.cos(a),
            0.038,
            0.039,
            0.019,
            0,
            a,
          )
        }
    } else {
      tube(steel, 0, 0, 0, 0.146, 0.18, 0.146, 0, 0, 0, metal)
      tube(ink, 0, 0, 0, 0.15, 0.115, 0.15)
      if (w.heal) {
        for (const r of [0, pi / 2])
          box(paint, 0, 0, 0.076, 0.022, 0.068, 0.004, 0, 0, r, light)
      } else
        for (let j = -2; j <= 2; j++)
          box(
            paint,
            j * 0.018,
            0,
            0.076,
            0.009,
            0.069 - Math.abs(j) * 0.017,
            0.005,
            0,
            0,
            0,
            light,
          )
    }
    for (const s of [-1, 1]) tube(paint, 0, s * 0.065, 0, 0.157, 0.011, 0.157)
    tube(ink, 0, 0.098, 0, 0.081, 0.039, 0.081)
    box(edge, 0.018, 0.124, 0, 0.12, 0.013, 0.044)
    box(steel, 0.091, 0.055, 0, 0.016, 0.143, 0.044, 0, 0, 0.268)
    ring(-0.052, 0.104, 0.034, 0.028, edge)
  }
  if (view) {
    const y =
      w.type === 'pistol' ? -0.108 : w.type === 'blade' ? -0.051 : -0.065
    const x = w.type === 'grenade' ? 0.065 : 0.036
    tube(
      0x434439,
      x + 0.082,
      y - 0.123,
      0.142,
      0.176,
      0.37,
      0.16,
      -0.89,
      0,
      0.53,
    )
    tube(ink, x + 0.045, y - 0.065, 0.087, 0.179, 0.062, 0.164, -0.89, 0, 0.53)
    ball(0x252729, x, y, 0.029, 0.149, 0.166, 0.147)
    for (let j = 0; j < 4; j++) {
      const h = y + 0.054 - 0.036 * j
      ball(0x303235, x - 0.043, h, -0.044, 0.124, 0.049, 0.067)
      box(0x474641, x + 0.003, h, -0.056, 0.046, 0.032, 0.052, 0, 0.43)
    }
    ball(
      0x3b3a35,
      x - 0.071,
      y + 0.034,
      0.045,
      0.068,
      0.062,
      0.131,
      -0.26,
      -0.2,
    )
  }
  const model = finish()
  model.userData.length = length
  return model
}
export function rifle(view, index = 0) {
  if (index >= 8) return gear(view, index)
  const { box, tube, ball, part, finish } = kit()
  const tan = guns[index].color,
    night = 0x111416,
    edge = 0x54565a
  function barrel(col, z, r, len, y = 0, x = 0) {
    tube(col, x, y, z, r, len, r, pi / 2, 0, 0, metal)
  }
  const length = [0.86, 1.24, 0.92, 0.65, 0.99, 0.97, 0.8, 1.04][index]
  if (!view) {
    // Compact silhouette for third-person characters.
    box(ink, 0, 0, -0.12, 0.13, 0.15, 0.62)
    box(tan, 0, 0.016, -0.19, 0.14, 0.064, 0.48)
    box(ink, 0, 0, -length / 2, 0.055, 0.055, length)
    box(
      steel,
      0,
      0.113,
      -0.06,
      0.095,
      index === 1 ? 0.13 : 0.075,
      index === 1 ? 0.38 : 0.18,
    )
    box(ink, 0, -0.102, -0.08, 0.085, 0.2, 0.11, 0.14)
    return finish()
  }
  // Muzzle, fluted handguard, receiver and magazine.
  barrel(ink, -length / 2, 0.046, length)
  barrel(steel, 0.06 - length, 0.06, 0.12)
  for (const z of [0.02, 0.05, 0.09]) barrel(night, z - length, 0.065, 0.014)
  if (index === 1) {
    barrel(steel, -1.13, 0.087, 0.22)
    box(tan, 0, -0.035, -0.45, 0.13, 0.09, 0.65)
    tube(steel, 0.102, 0.025, 0.05, 0.03, 0.15, 0.03, 0, 0, pi / 2)
    ball(ink, 0.178, 0.025, 0.05, 0.064, 0.064, 0.064)
    for (const z of [-0.22, -0.19, 0.086, 0.105])
      part(
        new T.TorusGeometry(0.064, 0.015, 6, 24),
        z === 0.086 ? tan : ink,
        0,
        0.17,
        z,
        1,
        1,
        1,
        0,
        0,
        0,
        metal,
      )
    part(
      new T.CylinderGeometry(0.065, 0.065, 0.33, 24, 1, true),
      ink,
      0,
      0.17,
      -0.057,
      1,
      1,
      1,
      pi / 2,
      0,
      0,
      metal,
    )
  } else if (index === 4) {
    barrel(steel, -0.63, 0.084, 0.64)
    barrel(ink, -0.64, 0.07, 0.5, -0.076)
    for (let j = 0; j < 8; j++)
      barrel(wood, -0.62 + j * 0.033, 0.164, 0.027, -0.025)
  } else if (index === 3) {
    box(tan, 0, 0.01, -0.31, 0.122, 0.09, 0.29)
    box(ink, 0, 0.07, -0.37, 0.06, 0.11, 0.06)
  } else if (index) {
    const r = index === 7 ? 0.166 : 0.142
    for (let i = 0; i < 6; i++)
      barrel(i % 2 ? tan : steel, -0.54 - 0.045 * i, r, 0.034)
    for (const side of [-1, 1])
      box(tan, side * 0.077, 0.026, -0.025, 0.015, 0.012, 0.28, 0, 0, 0, light)
    if (index === 7)
      for (const side of [-1, 1])
        barrel(tan, -0.81, 0.024, 0.43, 0.055, 0.053 * side)
    if (index === 5) barrel(ink, -0.82, 0.132, 0.21)
    if (index === 6)
      ball(tan, -0.078, 0.04, 0.05, 0.04, 0.07, 0.07, 0, 0, 0, light)
  }
  box(steel, 0, 0, -0.36, 0.103, 0.107, 0.43)
  box(ink, 0, 0.01, -0.36, 0.111, 0.046, 0.41)
  for (let j = 0; j < 11; j++) {
    box(tan, 0, 0.01, -0.55 + j * 0.035, 0.114, 0.055, 0.009)
    box(night, 0, 0.066, -0.55 + j * 0.035, 0.091, 0.016, 0.024)
  }
  box(ink, 0, -0.01, -0.05, 0.128, 0.15, 0.33)
  box(steel, 0, 0.01, -0.025, 0.135, 0.077, 0.33)
  box(ink, 0, -0.048, -0.025, 0.139, 0.02, 0.33)
  box(night, 0, 0.052, -0.04, 0.116, 0.028, 0.32)
  box(ink, 0, -0.145, -0.12, 0.086, 0.25, 0.114, 0.14)
  box(tan, 0, -0.176, -0.126, 0.09, 0.046, 0.117, 0.14)
  box(ink, 0, -0.14, 0.055, 0.082, 0.16, 0.081, -0.35)

  box(steel, 0, 0.018, 0.16, 0.096, 0.07, 0.09)
  for (let j = 0; j < 12; j++)
    box(edge, 0, 0.074, -0.18 + j * 0.026, 0.096, 0.015, 0.016)
  for (let j = 0; j < 3; j++) {
    tube(ink, 0, 0.005, -0.101 + j * 0.082, 0.023, 0.146, 0.023, 0, 0, pi / 2)
    box(tan, -0.071, -0.026, -0.11 + j * 0.023, 0.003, 0.013, 0.013, 0.4)
  }
  box(ink, 0, 0.093, -0.038, 0.09, 0.036, 0.145)
  box(edge, 0, 0.113, -0.038, 0.08, 0.018, 0.14)
  for (const z of [-0.105, -0.09, 0.03, 0.046]) {
    part(
      new T.TorusGeometry(0.061, 0.011, 8, 24),
      z === 0.03 ? tan : ink,
      0,
      0.17,
      z,
      1,
      1,
      1,
      0,
      0,
      0,
      metal,
    )
  }
  part(
    new T.CylinderGeometry(0.066, 0.066, 0.123, 24, 1, true),
    steel,
    0,
    0.17,
    -0.032,
    1,
    1,
    1,
    pi / 2,
    0,
    0,
    metal,
  )
  part(
    new T.CylinderGeometry(0.055, 0.055, 0.123, 24, 1, true),
    night,
    0,
    0.17,
    -0.032,
    1,
    1,
    1,
    pi / 2,
    0,
    0,
    inner,
  )
  tube(night, 0.075, 0.17, -0.043, 0.055, 0.05, 0.055, 0, 0, pi / 2)
  tube(ink, 0, 0.249, -0.043, 0.045, 0.03, 0.045)
  if (view) {
    // Forearm and padded glove around the handguard.
    tube(0x494234, -0.199, -0.252, -0.183, 0.171, 0.55, 0.165, 0.94, 0, -0.68)
    ball(ink, -0.077, -0.08, -0.365, 0.17, 0.167, 0.22)
    for (let i = 0; i < 4; i++) {
      ball(0x2a2a28, -0.038, -0.071, -0.455 + i * 0.047, 0.17, 0.11, 0.055)
      box(0x504c40, -0.122, -0.051, -0.455 + i * 0.046, 0.038, 0.049, 0.034)
    }
    ball(0x303332, -0.083, 0.007, -0.352, 0.076, 0.082, 0.185, 0.19)
    box(tan, -0.133, -0.048, -0.345, 0.018, 0.035, 0.061)
    ball(ink, 0.055, -0.123, 0.08, 0.19, 0.18, 0.18)
  }
  const model = finish()
  model.userData.length = length
  return model
}
const limb = new T.SphereGeometry(0.5, 7, 4)
export function operator(team, gun) {
  const color = team ? 0xe3472c : 0x298aed
  const uniform = team ? 0x934338 : 0x2b5077
  const { box, part, tube, finish } = kit()
  const ball = (...args) => part(limb, ...args)
  ball(uniform, 0, 1.14, 0, 0.69, 0.71, 0.44)
  box(ink, 0, 1.16, 0, 0.53, 0.52, 0.41)
  box(uniform, 0, 1.23, 0.23, 0.43, 0.46, 0.16)
  box(color, 0, 1.29, 0.317, 0.37, 0.092, 0.02)
  box(color, 0, 1.3, -0.214, 0.4, 0.08, 0.025)
  for (let j = -1; j <= 1; j++)
    box(steel, j * 0.15, 1.09, -0.235, 0.134, 0.19, 0.13)
  box(ink, 0, 0.875, 0, 0.56, 0.12, 0.4)
  tube(0x292e34, 0, 1.549, 0, 0.36, 0.34, 0.351)
  ball(steel, 0, 1.68, 0, 0.47, 0.34, 0.46)
  box(ink, 0, 1.608, -0.17, 0.38, 0.131, 0.14)
  box(0xffac23, 0, 1.612, -0.245, 0.314, 0.084, 0.02, 0, 0, 0, light)
  box(color, 0, 1.726, -0.19, 0.27, 0.058, 0.066)
  for (const s of [-1, 1]) {
    box(ink, 0.203 * s, 1.588, 0, 0.075, 0.19, 0.15)
    ball(uniform, s * 0.303, 1.292, 0, 0.235, 0.29, 0.3)
    tube(color, s * 0.317, 1.305, -0.078, 0.246, 0.114, 0.244, pi / 2)
    ball(color, s * 0.31, 1.31, -0.036, 0.244, 0.19, 0.23)
    ball(uniform, s * 0.29, 1.208, -0.169, 0.205, 0.229, 0.48, 0.63)
    ball(ink, s * 0.185, 1.19, -0.39, 0.197, 0.175, 0.388, -0.48, -s * 0.663)
  }
  const torso = finish(),
    root = new T.Group(),
    legs = []
  root.add(torso)
  for (const s of [-1, 1]) {
    const k = kit()
    k.tube(uniform, 0, -0.215, 0, 0.235, 0.42, 0.25)
    const leg = k.finish(),
      shin = kit()
    shin.tube(steel, 0, -0.171, 0, 0.207, 0.37, 0.22)
    shin.box(ink, 0, -0.009, -0.096, 0.184, 0.21, 0.13)
    const lower = shin.finish(),
      boot = kit()
    boot.box(ink, 0, 0, -0.048, 0.223, 0.184, 0.341)
    leg.foot = boot.finish()
    leg.foot.position.y = -0.333
    lower.add(leg.foot)
    lower.position.y = -0.4
    leg.knee = lower
    leg.add(lower)
    leg.position.set(0.152 * s, 0.83, 0)
    root.add(leg)
    legs.push(leg)
  }
  const weapon = gun.clone()
  weapon.position.set(0.124, 1.32, -0.34)
  root.add(weapon)
  return { root, legs, weapon, torso, duck: 0 }
}
