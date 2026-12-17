// Original, deterministic effects. Render once in memory, then reuse the PCM
// buffers. A shot needs only a source, level and stereo pan during gameplay.
const rate = 44100,
  tau = 2 * Math.PI
// Thump frequency, pressure decay, noise colour, transient length, tonal accent.
const profiles = [
  [106, 0.062, 4600, 0.022, 0],
  [67, 0.15, 6100, 0.047, 0],
  [147, 0.069, 7200, 0.019, 970],
  [143, 0.039, 4900, 0.013, 0],
  [78, 0.102, 2800, 0.053, 0],
  [86, 0.104, 2000, 0.061, 192],
  [172, 0.056, 3700, 0.016, 570],
  [100, 0.115, 8400, 0.028, 1420],
]

export function synth(name) {
  const slot = name.startsWith('shot') ? Number(name.slice(4)) : -1
  const data = new Float32Array(rate * (slot >= 0 ? 1.2 : 0.55))
  let seed = 13547
  for (const c of name) seed = (31 * seed + c.charCodeAt(0)) >>> 0
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  // Exponential pitch drop with a fast, click-free attack.
  function tone(start, hz, end, decay, gain, glide = 0.016) {
    const offset = Math.round(start * rate)
    let phase = 0
    for (
      let i = offset;
      i < Math.min(data.length, offset + decay * rate * 7);
      i++
    ) {
      const t = (i - offset) / rate
      phase += (tau * (end + (hz - end) * Math.exp(-t / glide))) / rate
      data[i] +=
        gain * Math.sin(phase) * Math.exp(-t / decay) * Math.min(1, 1500 * t)
    }
  }
  function burst(start, lo, hi, decay, gain) {
    const offset = Math.round(start * rate)
    const a = 1 - Math.exp((-tau * hi) / rate),
      b = 1 - Math.exp((-tau * lo) / rate)
    let top = 0,
      base = 0
    for (
      let i = offset;
      i < Math.min(data.length, offset + decay * rate * 7);
      i++
    ) {
      const t = (i - offset) / rate
      top += a * (noise() - top)
      base += b * (top - base)
      data[i] +=
        gain * (top - base) * Math.exp(-t / decay) * Math.min(1, t * 5500)
    }
  }
  function metal(time, pitch, gain) {
    burst(time, 800, 10500, 0.009, gain)
    tone(time, pitch * 1.05, pitch, 0.018, gain * 0.23)
    tone(time + 0.002, pitch * 2.61, pitch * 2.57, 0.03, gain * 0.09)
  }
  if (slot >= 0) {
    const [low, decay, hi, duration, accent] = profiles[slot]
    burst(0, 1800, 13200, 0.004, 1.35)
    burst(0.001, 160, hi, duration, 1.45)
    burst(0.005, 58, 620, decay * 0.8, 2.25)
    tone(0.001, low * 3.5, low, decay, 0.73)
    tone(0.003, low * 1.45, low * 0.72, decay * 1.18, 0.39, 0.046)
    metal(0.032, 610 + slot * 64, 0.35)
    if (slot === 1) {
      burst(0.019, 180, 3400, 0.075, 1.05)
      tone(0.036, 126, 43, 0.18, 0.36, 0.07)
    }
    if (slot === 4)
      for (const t of [0.006, 0.014, 0.029]) burst(t, 330, 6700, 0.031, 0.84)
    if (slot === 5) burst(0.027, 65, 1300, 0.13, 1.03)
    if (accent) tone(0.004, accent, accent * 0.21, 0.086, 0.46, 0.047)
    if (slot === 2)
      for (const f of [2210, 3310, 4950]) tone(0.02, f, f * 0.93, 0.11, 0.069)
    if (slot === 6) tone(0.053, 296, 655, 0.082, 0.23, 0.05)
    if (slot === 7)
      for (const t of [0.018, 0.045, 0.071]) {
        burst(t, 2450, 12300, 0.008, 0.81)
        tone(t, 1830, 200, 0.028, 0.26, 0.011)
      }
    // Filtered early reflections from the library walls and diffuse decay.
    const dry = data.slice()
    for (const [delay, level] of [
      [0.028, 0.17],
      [0.051, -0.13],
      [0.096, 0.1],
      [0.152, 0.062],
      [0.228, -0.04],
    ]) {
      let filtered = 0
      const lag = Math.round(delay * rate)
      for (let i = lag; i < data.length; i++) {
        filtered += 0.32 * (dry[i - lag] - filtered)
        data[i] += level * filtered
      }
    }
    burst(0.09, 110, 1450, slot === 1 ? 0.23 : 0.136, slot === 1 ? 0.6 : 0.3)
  } else if (name === 'bolt' || name === 'pump' || name === 'load') {
    const pump = name === 'pump'
    metal(0, pump ? 518 : 960, 0.87)
    burst(0.017, 360, 4380, 0.059, 0.56)
    metal(0.128, pump ? 436 : 661, 0.78)
    tone(0.129, 254, 104, 0.041, 0.54)
    if (name === 'load') metal(0.202, 1340, 0.48)
  } else if (name === 'wood') {
    burst(0, 210, 4800, 0.028, 1.2)
    tone(0, 640, 215, 0.024, 0.58)
    burst(0.024, 1000, 7600, 0.028, 0.5)
  } else if (name === 'stone') {
    burst(0, 460, 6000, 0.032, 1.4)
    tone(0.002, 390, 150, 0.024, 0.42)
    for (const t of [0.032, 0.071, 0.113]) burst(t, 1100, 7000, 0.006, 0.46)
  } else if (name === 'glass' || name === 'metal') {
    metal(0, name === 'glass' ? 2160 : 1280, 0.78)
    for (const f of name === 'glass' ? [1993, 2738, 4102] : [876, 1257, 3080])
      tone(0.001, f, f * 0.986, 0.082, 0.19)
  } else if (name === 'hurt') {
    tone(0, 168, 60, 0.074, 0.85)
    burst(0, 66, 1560, 0.052, 1.4)
  } else if (['hit', 'head', 'kill'].includes(name)) {
    burst(0, 1100, 8600, 0.014, 0.86)
    tone(0, 363, 111, 0.025, 0.73)
    if (name === 'head') metal(0.009, 1780, 0.79)
    if (name === 'kill') {
      tone(0.019, 760, 760, 0.055, 0.27)
      tone(0.078, 1140, 1140, 0.081, 0.23)
    }
  } else metal(0, 960, 0.57)

  // Soft saturation, DC rejection, peak normalisation and a short end fade.
  let peak = 0.001,
    dc = 0
  for (let i = 0; i < data.length; i++) {
    dc += 0.003 * (data[i] - dc)
    data[i] =
      Math.tanh((data[i] - dc) * 1.1) * Math.min(1, (data.length - 1 - i) / 650)
    peak = Math.max(peak, Math.abs(data[i]))
  }
  for (let i = 0; i < data.length; i++) data[i] *= 0.83 / peak
  return data
}

export function spatial(me, yaw, x, z) {
  const dx = x - me.x,
    dz = z - me.z,
    d = Math.hypot(dx, dz)
  return {
    pan: (0.92 * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / Math.max(d, 1),
    level: 1 / (1 + d * 0.125),
  }
}

export function mixer() {
  let context,
    bus,
    master,
    volume = 0.65
  const buffers = new Map(),
    voices = new Set(),
    mechanics = new Set()
  // Warm one sample per idle interval, even before a gesture unlocks audio.
  const samples = new Map()
  const idle =
    window.requestIdleCallback?.bind(window) || ((fn) => setTimeout(fn, 35))
  let next = 0
  function warm() {
    const name = 'shot' + next++
    if (!buffers.has(name)) samples.set(name, synth(name))
    if (next < 8) idle(warm)
  }
  idle(warm)
  function setVolume(n) {
    volume = n / 100
    if (master) master.gain.setTargetAtTime(volume, context.currentTime, 0.008)
  }
  function start() {
    if (!window.AudioContext) return
    if (!context) {
      context = new AudioContext({ latencyHint: 'interactive' })
      bus = context.createDynamicsCompressor()
      bus.threshold.value = -10
      bus.ratio.value = 6
      bus.attack.value = 0.002
      bus.release.value = 0.16
      master = context.createGain()
      master.gain.value = volume
      bus.connect(master).connect(context.destination)
    }
    if (context.state === 'suspended') context.resume()
  }
  function buffer(name) {
    if (!buffers.has(name)) {
      const pcm = samples.get(name) ?? synth(name)
      samples.delete(name)
      const buf = context.createBuffer(1, pcm.length, rate)
      buf.copyToChannel(pcm, 0)
      buffers.set(name, buf)
    }
    return buffers.get(name)
  }
  function play(name, level = 0.35, pan = 0, delay = 0, mechanical = false) {
    if (
      !volume ||
      !context ||
      document.hidden ||
      level < 0.016 ||
      (voices.size >= 30 && level < 0.32)
    )
      return
    const source = context.createBufferSource(),
      gain = context.createGain()
    source.buffer = buffer(name)
    source.playbackRate.value = 0.975 + Math.random() * 0.05
    gain.gain.value = level
    source.connect(gain)
    if (pan && context.createStereoPanner) {
      const panner = context.createStereoPanner()
      panner.pan.value = pan
      gain.connect(panner).connect(bus)
    } else gain.connect(bus)
    voices.add(source)
    if (mechanical) mechanics.add(source)
    source.onended = () => {
      voices.delete(source)
      mechanics.delete(source)
    }
    source.start(context.currentTime + delay)
  }
  function cancel() {
    for (const source of mechanics) source.stop()
    mechanics.clear()
  }
  function shot(e, shooter, me, yaw) {
    const own = e.id === me.id
    if (!e.secondary) {
      const { level, pan } = spatial(me, yaw, shooter.x, shooter.z)
      play(
        'shot' + e.gun,
        own ? (e.gun === 1 ? 0.87 : 0.68) : 0.52 * level,
        own ? 0 : pan,
      )
      if (own && me.hp && me.gun === e.gun && me.ammo) {
        if (e.gun === 1) play('bolt', 0.43, 0.13, 0.39, true)
        if (e.gun === 4) play('pump', 0.38, -0.12, 0.27, true)
      }
    }
    if (e.surface && e.end) {
      const { level, pan } = spatial(me, yaw, e.end[0], e.end[2])
      play(e.surface, level * (own ? 0.51 : 0.24), pan, 0.031)
    }
  }
  return { start, setVolume, play, shot, cancel }
}
