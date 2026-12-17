import { guns, isGun } from './arsenal.js'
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
  paused = false,
  tab = false,
  toastTimer,
  killTimer,
  fireTap = false
const nick = $('#nickname')
nick.value = localStorage.arxivName || ''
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
let audio, noise
function sound(type, volume = 1, gun = 0) {
  if (!audio || !settings.volume) return
  const t = audio.currentTime,
    g = audio.createGain()
  const shot = type === 'shot'
  const a = shot ? audio.createBufferSource() : audio.createOscillator()
  if (shot) {
    a.buffer = noise
    a.playbackRate.value = guns[gun].pitch
    const filter = audio.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2700, t)
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.16)
    a.connect(filter).connect(g)
  } else {
    a.frequency.value = {
      hit: 880,
      kill: 1300,
      load: 290,
      click: 530,
      hurt: 110,
    }[type]
    a.frequency.exponentialRampToValueAtTime(
      type === 'kill' ? 1800 : 85,
      t + 0.11,
    )
    a.connect(g)
  }
  g.connect(audio.destination)
  g.gain.setValueAtTime(
    (((shot ? 0.84 : 0.11) * settings.volume) / 100) * volume,
    t,
  )
  g.gain.exponentialRampToValueAtTime(0.0001, t + (shot ? 0.32 : 0.16))
  a.start()
  a.stop(t + 0.35)
}
function audioStart() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    noise = audio.createBuffer(1, audio.sampleRate * 0.4, audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  audio.resume()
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
  keys.clear()
  aim.shoot = aim.ads = aim.walk = aim.sprint = tab = fireTap = false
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
  () => {
    dialog.close()
    if (id !== null) {
      paused = false
      lock()
      audioStart()
    }
  },
)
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
  const name =
    nick.value.trim() || 'Oyunçu' + Math.floor(100 + Math.random() * 900)
  localStorage.arxivName = nick.value.trim()
  dialog.close()
  audioStart()
  busy(true)
  sound('click')
  try {
    if (!game) game = engine()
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
      { name, mode, gun: weapons.slot, code: $('#code').value.trim() },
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
  if (dialog.open && !$('#weapons').hidden && isGun(index)) {
    $('#cards').children[index].click()
    return
  }
  if (id === null || paused) return
  if (e.code === 'KeyB') {
    pause()
    weapons.show()
    return
  }
  if (isGun(index) && !e.repeat) {
    weapons.select(index)
    sound('click')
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
  if (e.button === 0) aim.shoot = fireTap = true
  if (e.button === 2) aim.ads = true
})
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) aim.shoot = false
  if (e.button === 2) aim.ads = false
})
window.addEventListener('contextmenu', (e) => {
  if (id !== null) e.preventDefault()
})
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
  aim.walk = !!(f || r) && !me.frozen
  aim.sprint = !!pressed('ShiftLeft')
  const i = {
    seq: seq++,
    gun: weapons.slot,
    life: me.life,
    f,
    r,
    yaw: aim.yaw,
    pitch: aim.pitch,
    ads: aim.ads,
    shoot: aim.shoot || fireTap,
    sprint: aim.sprint,
    reload: keys.has('KeyR'),
    jump: keys.has('Space'),
  }
  fireTap = false
  socket.emit('input', i)
  pending.push(i)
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
  if (!paused) game.fire(e, me, ps)
  if (!e.secondary && !paused)
    sound(
      'shot',
      a === ps[id] ? 1 : Math.min(0.4, 2 / Math.hypot(a.x - me.x, a.z - me.z)),
      e.gun,
    )
  if (e.hit === id) {
    pulse('#hurt')
    sound('hurt')
  }
  if (e.id === id && b) {
    $('#hit').style.color = e.kill ? '#ff573e' : 'white'
    pulse('#hit')
    sound(e.kill ? 'kill' : 'hit')
    if (e.ice) {
      $('#killed').textContent = 'DONDURULDU • ' + b.name
      clearTimeout(killTimer)
      killTimer = setTimeout(() => ($('#killed').textContent = ''), 850)
    }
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
  write('#ammo small', me.gun + 1 + '   ' + w.name + ' · ' + w.mag)
  $('#ammo small').style.color = w.color
  const status = me.frozen
    ? 'frozen'
    : me.burn
      ? 'burn'
      : me.chill
        ? 'chill'
        : ''
  if ($('#statusFX').className !== status) $('#statusFX').className = status
  write(
    '#notice',
    s.next
      ? ''
      : !me.hp
        ? 'Qayıdış • ' + Math.ceil(me.back)
        : me.frozen
          ? 'Donduruldun • ' + me.frozen.toFixed(1)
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
  state = s
  const p = s.players[id]
  if (p.life !== me?.life) {
    aim.yaw = p.yaw
    aim.pitch = 0
    pending = []
    fireTap = false
  }
  if (p.load && !me?.load && !paused) sound('load')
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
  if (me && !paused) game.draw(dt, state.players, me, aim)
  requestAnimationFrame(render)
}
requestAnimationFrame(render)
