import { mixer } from './audio.js'
import { guns, isFirearm, slotOf } from './arsenal.js'
import { loadout } from './loadout.js'
import { engine } from './scene.js'
import { STEP, move, clamp } from './world.js'

const $ = (s) => document.querySelector(s),
  on = (id, fn) => $(id).addEventListener('click', fn)
const socket = io(),
  dialog = $('#popup'),
  hud = $('#hud'),
  menu = $('#menu')
const aim = {
  yaw: 0,
  pitch: 0,
  ads: false,
  shoot: false,
  walk: false,
  sprint: false,
}
const keys = new Set()
let game,
  me,
  state,
  id = null,
  room = '',
  pending = [],
  seq = 0,
  joining = false,
  joinAfterKit = null,
  paused = false,
  tab = false,
  toastTimer,
  killTimer,
  reloadTap = false,
  jumpTap = false,
  fireTap = false
const nick = $('#nickname')
nick.value = localStorage.arxivName || ''
const {
  play: sound,
  start: audioStart,
  setVolume,
  cancel: cancelSounds,
  shot,
  movement,
} = mixer()
const settings = { volume: 65, sense: 8, quality: 0 }
for (const key in settings) {
  const el = $('#' + key)
  if (key === 'quality' && !localStorage.arxivAdaptive) {
    if (localStorage.arxivquality === '1') localStorage.arxivquality = '0'
    localStorage.arxivAdaptive = '1'
  }
  el.value = localStorage['arxiv' + key] ?? settings[key]
  if (el.value === '') el.value = settings[key]
  el.oninput = () => {
    settings[key] = Number(el.value)
    localStorage['arxiv' + key] = el.value
    $('#audio use').setAttribute('href', settings.volume ? '#sound' : '#mute')
    if (key === 'volume') setVolume(settings.volume)
    if (key === 'quality') game?.quality(settings.quality)
  }
  el.oninput()
}
function toast(msg) {
  const el = $('#toast')
  if (dialog.open) dialog.append(el)
  else document.body.append(el)
  el.textContent = msg
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.hidden = true), 3200)
}
on('#audio', () => {
  audioStart()
  $('#volume').value = settings.volume ? 0 : 65
  $('#volume').oninput()
  sound('click')
})
function show(panel) {
  for (const el of dialog.querySelectorAll('section'))
    el.hidden = el.id !== panel
  $('#toast').hidden = true
  if (!dialog.open) dialog.showModal()
  sound('click')
}
function resetInput() {
  cancelSounds()
  keys.clear()
  aim.shoot =
    aim.ads =
    aim.walk =
    aim.sprint =
    tab =
    reloadTap =
    jumpTap =
    fireTap =
      false
}
function pause() {
  if (id === null || paused) return
  paused = true
  resetInput()
  if (document.pointerLockElement) document.exitPointerLock()
  $('#pausetext').textContent =
    (room ? 'Otaq kodu · ' + room + '   —   ' : '') + 'Döyüş davam edir.'
  $('#copy').hidden = !room
  show('pause')
}
function lock() {
  try {
    document.body
      .requestPointerLock?.()
      ?.catch(() => toast('Siçanı tutmaq üçün ekrana kliklə.'))
  } catch {}
}
function close() {
  joinAfterKit = null
  if (id !== null && $('#pause').hidden) {
    show('pause')
    return
  }
  dialog.close()
  if (id !== null) {
    paused = false
    lock()
    audioStart()
  }
}
const weapons = loadout(
  () => show('weapons'),
  (slot) => {
    dialog.close()
    if (joinAfterKit) {
      const mode = joinAfterKit
      joinAfterKit = null
      join(mode)
    } else if (id !== null) {
      game.prepare(weapons.kit)
      socket.emit('kit', weapons.kit)
      weapons.select(slot)
      paused = false
      lock()
      audioStart()
    }
  },
  (n) => {
    if (!settings.volume) return toast('Səs bağlıdır. Ayarlarda səsi artır.')
    audioStart()
    sound('shot' + n, 0.65)
  },
)
document
  .querySelectorAll('.armory')
  .forEach((b) => (b.onclick = () => weapons.show()))
on('#closeBtn', close)
document.querySelectorAll('.done').forEach((el) => (el.onclick = close))
dialog.oncancel = (e) => {
  e.preventDefault()
  close()
}
for (const [cls, panel] of [
  ['.help', 'controls'],
  ['.settings', 'options'],
])
  document.querySelectorAll(cls).forEach((b) => (b.onclick = () => show(panel)))
on('#private', () => show('rooms'))
on('#copy', async () => {
  try {
    await navigator.clipboard.writeText(room)
    toast('Kod kopyalandı • ' + room)
  } catch {
    toast('Otaq kodu • ' + room)
  }
})
function online() {
  $('#online').classList.toggle('ok', socket.connected)
  $('#online').textContent = socket.connected ? 'Onlayn' : 'Qoşulur'
}
socket.on('connect', online)
socket.on('disconnect', () => {
  online()
  if (id !== null || joining) {
    leave()
    toast('Bağlantı kəsildi. Yenidən qoşul.')
  }
})
function busy(value) {
  joining = value
  for (const s of ['#quick', '#create', '#enter button', '#private'])
    $(s).disabled = value
}
function join(mode) {
  if (joining || id !== null) return
  if (!socket.connected) return toast('Serverə qoşulma gözlənilir.')
  if (!weapons.confirmed) {
    joinAfterKit = mode
    weapons.show('DÖYÜŞƏ BAŞLA')
    return
  }
  weapons.reset()
  const name =
    nick.value.trim() || 'Oyunçu' + Math.floor(100 + Math.random() * 900)
  localStorage.arxivName = nick.value.trim()
  dialog.close()
  audioStart()
  busy(true)
  sound('click')
  try {
    if (!game) game = engine()
    game.prepare(weapons.kit)
    game.quality(settings.quality)
  } catch (e) {
    console.error(e)
    busy(false)
    toast('WebGL 2 açılmadı. Brauzerdə qrafik sürətləndirməni aktiv et.')
    return
  }
  lock()
  socket
    .timeout(6500)
    .emit(
      'join',
      { name, mode, kit: weapons.kit, code: $('#code').value.trim() },
      (err, res) => {
        if (!joining) return
        busy(false)
        if (err || res.error) {
          document.exitPointerLock?.()
          if (err) {
            socket.emit('leave')
            toast('Server cavab vermədi.')
          } else {
            show('rooms')
            toast(res.error)
          }
          return
        }
        id = res.id
        room = res.code
        paused = false
        pending = []
        state = me = null
        resetInput()
        menu.hidden = true
        hud.hidden = false
        game.canvas.hidden = false
        $('#roomCode').hidden = !room
        $('#roomCode').textContent = 'OTAQ • ' + room
        $('#feed').replaceChildren()
        $('#board').hidden = true
        $('#killed').textContent = ''
        $('#toast').hidden = true
      },
    )
}
on('#quick', () => join('quick'))
nick.onkeydown = (e) => {
  if (e.key === 'Enter') join('quick')
}
on('#create', () => join('create'))
$('#enter').onsubmit = (e) => {
  e.preventDefault()
  join('join')
}
function leave() {
  if (socket.connected) socket.emit('leave')
  id = null
  me = state = null
  paused = false
  resetInput()
  busy(false)
  if (document.pointerLockElement) document.exitPointerLock()
  dialog.close()
  menu.hidden = false
  hud.hidden = true
  if (game) game.canvas.hidden = true
}
on('#exit', leave)
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause()
  else if (paused) document.exitPointerLock()
})
window.addEventListener('blur', () => {
  resetInput()
  pause()
})
window.addEventListener('keydown', (e) => {
  const index = Number(e.key) - 1
  const number = Number.isInteger(index) && index >= 0 && index < 4
  if (dialog.open && !$('#weapons').hidden && number) {
    weapons.review(index)
    return
  }
  if (id === null || paused) return
  if (e.ctrlKey || e.code.startsWith('Control')) e.preventDefault()
  if (!e.repeat && e.code === 'KeyR') reloadTap = true
  if (!e.repeat && e.code === 'Space') jumpTap = true
  if (e.code === 'KeyB') {
    pause()
    weapons.show()
    return
  }
  const alias = { KeyP: 1, KeyV: 2, KeyG: 3 }[e.code]
  if (number || alias !== undefined || e.code === 'KeyQ') {
    if (e.repeat) return
    const old = weapons.slot
    if (e.code === 'KeyQ') weapons.previous()
    else weapons.select(alias ?? index)
    if (old !== weapons.slot) aim.ads = aim.shoot = reloadTap = fireTap = false
    return
  }
  if (['Tab', 'Space', 'KeyR'].includes(e.code)) e.preventDefault()
  if (e.code === 'Escape') {
    e.preventDefault()
    pause()
    return
  }
  if (e.code === 'Tab') tab = true
  keys.add(e.code)
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  if (e.code === 'Tab') tab = false
})
window.addEventListener('mousemove', (e) => {
  if (id === null || paused || (!document.pointerLockElement && !e.buttons))
    return
  const s =
    settings.sense * 0.00027 * (aim.ads ? (me?.gun === 1 ? 0.22 : 0.62) : 1)
  aim.yaw -= e.movementX * s
  aim.pitch = clamp(aim.pitch - e.movementY * s, -1.5, 1.5)
})
window.addEventListener('mousedown', (e) => {
  if (id === null || paused) return
  if (!document.pointerLockElement) lock()
  if (e.button === 0) {
    if (
      me?.gun === weapons.slot &&
      !me.ammo &&
      !me.reserve &&
      isFirearm(guns[me.gun])
    ) {
      sound('click', 0.28)
      return
    }
    aim.shoot = true
    // Sample a tap at the instant it happened, not after the next mouse move.
    fireTap = {
      at: performance.now(),
      yaw: aim.yaw,
      pitch: aim.pitch,
      ads: aim.ads,
    }
  }
  if (e.button === 2) {
    if (!isFirearm(guns[weapons.slot])) {
      fireTap = {
        at: performance.now(),
        yaw: aim.yaw,
        pitch: aim.pitch,
        ads: false,
        alt: true,
      }
      return
    }
    aim.ads = !aim.ads
    sound('click', 0.18)
  }
})
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) aim.shoot = false
})
window.addEventListener('contextmenu', (e) => {
  if (id !== null) e.preventDefault()
})
const previousStep = { x: 0, y: 0, z: 0 },
  viewPlayer = {}
const pressed = (key) => Number(keys.has(key))
// Preserve simulation time across short stalls without replaying stale input
// after a tab switch or sending an unbounded backlog to the server.
let inputAt = performance.now()
setInterval(() => {
  const now = performance.now()
  if (!me || paused || state.next || !me.hp || document.hidden) {
    inputAt = now
    return
  }
  const step = STEP * 1000
  if (now - inputAt > step * 5) inputAt = now - step * 5
  while (now - inputAt >= step - 0.1) {
    inputAt += step
    sendInput()
  }
}, STEP * 1000)
function sendInput() {
  if (!me || paused || state.next || !me.hp || pending.length >= 30) return
  const f = pressed('KeyW') - pressed('KeyS'),
    r = pressed('KeyD') - pressed('KeyA')
  aim.walk = !!(f || r)
  const crouch =
    keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')
  aim.sprint = !crouch && (keys.has('ShiftLeft') || keys.has('ShiftRight'))
  const w = guns[weapons.slot]
  // Hold a press made during the draw until this weapon is actually equipped.
  if (fireTap && performance.now() - fireTap.at > 550) fireTap = false
  const ready = me.gun === weapons.slot && !me.swap
  const tap = ready && fireTap
  const repeat = isFirearm(w) || w.type === 'blade'
  const i = {
    seq: seq++,
    slot: weapons.active,
    life: me.life,
    f,
    r,
    yaw: tap?.yaw ?? aim.yaw,
    pitch: tap?.pitch ?? aim.pitch,
    ads: tap?.ads ?? aim.ads,
    shoot: !tap?.alt && (!!tap || !!(ready && aim.shoot && repeat)),
    alt: !!tap?.alt,
    crouch,
    sprint: aim.sprint,
    reload: ready && reloadTap,
    jump: jumpTap || keys.has('Space'),
  }
  if (ready) reloadTap = false
  if (tap) fireTap = false
  jumpTap = false
  socket.emit('input', i)
  pending.push(i)
  previousStep.x = me.x
  previousStep.y = me.y
  previousStep.z = me.z
  move(me, i)
}
const colors = ['#76c8ff', '#ff826e']
function pulse(el) {
  $(el).animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: el === '#hit' ? 180 : 370,
  })
}
function events(e, ps) {
  const a = ps[e.id],
    b = ps[e.hit]
  if (!paused) {
    game.fire(e, me, ps)
    shot(e, a, me, aim.yaw)
  }
  if (e.heal && e.recipient === id && !paused) {
    $('#damage').style.color = '#53e4a3'
    $('#damage').textContent = '+' + e.heal
    pulse('#damage')
  }
  if (e.hit === id && !paused) {
    pulse('#hurt')
    sound('hurt', 0.43)
  }
  if (e.id === id && b && !paused) {
    const color = e.kill ? '#ff7256' : e.head ? '#ffcf5d' : '#fff'
    $('#hit').style.color = color
    pulse('#hit')
    if (e.end) sound(e.head ? 'head' : 'hit', 0.47, 0, 0.025)
    if (e.kill) sound('kill', 0.4, 0, 0.078)
    const damage = $('#damage')
    damage.style.color = color
    damage.textContent = (e.head ? '◎ ' : '') + '−' + e.damage
    for (const anim of damage.getAnimations()) anim.cancel()
    damage.animate(
      [
        { opacity: 1, transform: 'translateY(4px)' },
        { opacity: 1, offset: 0.42 },
        { opacity: 0, transform: 'translateY(-14px)' },
      ],
      { duration: 450, easing: 'ease-out' },
    )
    if (e.kill) {
      $('#killed').textContent =
        (e.head ? 'BAŞDAN VURUŞ' : ' +1 XAL') + '  •  ' + b.name
      clearTimeout(killTimer)
      killTimer = setTimeout(() => ($('#killed').textContent = ''), 1700)
    }
  }
  if (e.kill) {
    const line = document.createElement('div')
    for (const p of [a, b]) {
      const name = document.createElement('span')
      name.textContent = p.name
      name.style.color = colors[p.team]
      line.append(name)
      if (p === a) line.append(e.head ? '  ◎  ' : '  ›  ')
    }
    $('#feed').prepend(line)
    if ($('#feed').children.length > 5) $('#feed').lastChild.remove()
    setTimeout(() => line.remove(), 3600)
  }
}
let boardAt = 0
function board() {
  const el = $('#board')
  if (!el.hidden && (tab || state.next) && performance.now() < boardAt) return
  boardAt = performance.now() + 180
  el.hidden = !tab && !state.next
  if (el.hidden) return
  const [a, b] = state.scores
  const result =
    a === b
      ? 'HEÇ-HEÇƏ'
      : (a > b ? 0 : 1) === me.team
        ? 'QƏLƏBƏ'
        : 'MƏĞLUBİYYƏT'
  el.textContent = state.next
    ? result + ' • Yeni raund ' + Math.ceil(state.next) + ' san. sonra'
    : 'NƏTİCƏLƏR'
  const t = document.createElement('table')
  for (const team of [0, 1]) {
    const row = t.insertRow()
    row.style.color = colors[team]
    for (const label of [team ? 'Qırmızı' : 'Mavi', 'Xal', 'Ölüm'])
      row.insertCell().textContent = label
    for (const p of state.players
      .filter((p) => p.team === team)
      .sort((a, b) => b.kills - a.kills)) {
      const r = t.insertRow()
      if (p.id === id) r.style.color = '#ffc13d'
      for (const v of [p.name + (p.bot ? '  · BOT' : ''), p.kills, p.deaths])
        r.insertCell().textContent = v
    }
  }
  el.append(t)
}
const labels = new Map()
function write(selector, value) {
  let el = labels.get(selector)
  if (!el) {
    el = $(selector)
    labels.set(selector, el)
  }
  if (el.textContent !== String(value)) el.textContent = value
}
function updateHUD(s) {
  write('#score b', s.scores[0])
  write('#score b:last-child', s.scores[1])
  const left = Math.ceil(s.left)
  write(
    '#score strong',
    [Math.floor(left / 60), left % 60]
      .map((v) => String(v).padStart(2, '0'))
      .join(':'),
  )
  write('#health span', me.hp)
  $('#health').style.setProperty('--hp', me.hp + '%')
  write('#ammo span', me.ammo)
  const w = guns[me.gun]
  write('#stance', me.crouch ? 'ÇÖMBƏLMƏ' : '')
  write('#ammo small', slotOf(me.gun) + 1 + '   ' + w.name)
  write('#reserve', ' / ' + (isFirearm(w) ? me.reserve : w.mag))
  const empty = isFirearm(w) && !me.ammo && !me.reserve
  $('#ammo').classList.toggle('empty', empty)
  $('#ammo').classList.toggle(
    'low',
    isFirearm(w) && me.ammo > 0 && me.ammo <= w.mag * 0.2,
  )
  write(
    '#actionHint',
    w.type === 'blade'
      ? me.ammo
        ? 'Sol · Vur    Sağ · At'
        : 'Sol · Vur'
      : w.type === 'grenade'
        ? me.ammo
          ? 'Sol · Uzağa    Sağ · Yaxına'
          : 'Qumbara bitdi · Q ilə dəyiş'
        : empty
          ? 'Güllə bitdi · Silahı dəyiş'
          : !me.reserve
            ? 'Son daraq'
            : '',
  )
  $('#ammo small').style.color = w.color
  const status = me.burn ? 'burn' : ''
  if ($('#statusFX').className !== status) $('#statusFX').className = status
  write(
    '#notice',
    s.next
      ? ''
      : !me.hp
        ? 'Qayıdış • ' + Math.ceil(me.back)
        : me.burn
          ? 'Yanırsan'
          : me.chill
            ? 'Yavaşladın'
            : me.load
              ? 'Daraq dəyişir…'
              : me.swap
                ? w.name
                : me.shield
                  ? 'Qorunma aktivdir'
                  : '',
  )
  $('#cross').hidden = !me.hp || !!me.load
}
socket.on('state', (s) => {
  if (id === null) return
  const p = s.players[id]
  if (!paused && !s.next && p.hp)
    movement(s.players, state?.players, p, aim.yaw)
  state = s
  if (p.life !== me?.life) {
    previousStep.x = p.x
    previousStep.y = p.y
    previousStep.z = p.z
    weapons.reset()
    aim.yaw = p.yaw
    aim.pitch = 0
    pending = []
    reloadTap = jumpTap = fireTap = aim.shoot = aim.ads = false
  }
  if (!p.hp || p.gun !== me?.gun || p.life !== me?.life) cancelSounds()
  if (me && me.gun !== p.gun && !paused && me.life === p.life) {
    sound('cloth-heavy', 0.21, 0.1, 0, true)
    sound(
      guns[p.gun].type === 'blade' ? 'sword-unsheathe2' : 'click',
      0.31,
      0.09,
      0.09,
      true,
    )
  }
  if (p.load && !me?.load && !paused) {
    sound('load', 0.44, -0.08, 0, true)
    sound('bolt', 0.39, 0.1, Math.max(0.1, p.load - 0.23), true)
  }
  me = { ...p }
  pending = pending.filter((i) => i.seq > me.ack)
  if (me.hp && !s.next) for (const i of pending) move(me, i)
  for (const e of s.events) events(e, s.players)
  updateHUD(s)
  board()
})
let last = performance.now()
function render(now) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (me && !paused) {
    const t = clamp((performance.now() - inputAt) / (STEP * 1000), 0, 1)
    Object.assign(viewPlayer, me)
    if (me.hp && !state.next) {
      viewPlayer.x = previousStep.x + (me.x - previousStep.x) * t
      viewPlayer.y = previousStep.y + (me.y - previousStep.y) * t
      viewPlayer.z = previousStep.z + (me.z - previousStep.z) * t
    }
    game.draw(dt, state.players, viewPlayer, aim, state.flying, weapons.slot)
  }
  requestAnimationFrame(render)
}
requestAnimationFrame(render)
