import {
  guns,
  isGun,
  categories,
  defaultKit,
  slotOf,
  validKit,
  spareRounds,
} from './arsenal.js'

// Side profile illustrations share the same accents as the in-game models.
const profile = [
  'M9 23h22l8 4h54v10H37L9 42z M54 35h15l3 14-14 2z M87 28h53v5H87z M134 26h13v8h-13z',
  'M3 28h33l14-3h55v8H45L5 40z M68 33h12v9H68z M96 26h53v4H96z M143 24h12v8h-12z M44 13h16l5 3h18l7-4h8v10H87l-5-2H59l-7 3h-8z M61 18h5v10h-5z',
  'M7 21h22l14 6h61v10H35L8 42z M59 35h14l1 16H59z M92 23h39l13 8-13 8H92z',
  'M19 26h31l13-6h30v18H47v-7H23v10h-4z M73 36h11l6 16H79z M92 24h25v9H92z M117 26h13v5h-13z',
  'M6 26h35l12-3h89v5H72v8H38L6 44z M70 29h62v5H70z M76 29h28v10H76z',
  'M8 22h24l9 4h60v10H34L9 44z M58 34h18v14H58z M90 26h30v8H90z M116 22h28v15h-28z',
  'M14 24h24l8-5h43l16 8h32v7H97l-8 5H40l-26 6z M54 37h22l-6 12H59z',
  'M4 21h22l17 4h51l12-7h37v5h-32v12h32v5h-37l-12-4H35L4 41z M61 32h19v15H61z M110 27h41v4h-41z',
]
const blades = [
  'M60 26Q104 -6 137 42Q108 19 60 37Z',
  'M62 29L90 18L142 30L90 42L62 33Z',
  'M61 22L112 22L145 30L112 38H61Z',
  'M88 26L110 21L106 6H124Q141 30 125 53L97 48L108 34H88Z',
  'M60 25Q83 26 102 17Q131 10 144 24Q132 36 113 34L60 37Z',
  'M60 24H144L130 35L60 37Z',
]
function gearArt(n) {
  const w = guns[n],
    color = w.color
  let shape
  if (w.type === 'pistol') {
    const x = [109, 124, 105, 99, 107, 116][n - 8]
    shape =
      '<path d="M42 15H' +
      x +
      'V27H82L75 32H68L60 51H41L49 26H42Z"/><path fill="' +
      color +
      '" d="M46 18H' +
      x +
      'V22H46Z M48 46L54 30H62L56 46Z"/>'
    if (n === 9)
      shape +=
        '<rect x="59" y="12" width="20" height="18" rx="4" fill="#797e87"/>'
    if (n === 10) shape += '<path d="M103 17h33v9h-33z"/>'
    if (n === 11) shape += '<path d="M41 49h20v6H38z M78 25h7v17h-7z"/>'
    if (n === 12) shape += '<path d="M80 28h27v5H80z M80 9h27v5H80z"/>'
    if (n === 13) shape += '<path d="M47 6h35v6H47z M57 10h13v6H57z"/>'
  } else if (w.type === 'blade') {
    shape =
      '<path d="M29 25H' +
      (n === 17 ? 103 : 64) +
      'v10H29z"/><path d="' +
      blades[n - 14] +
      '"/><path fill="' +
      color +
      '" d="M53 19h8v22h-8z M31 25h4v10h-4z M39 25h4v10h-4z M47 25h4v10h-4z"/>'
    if (n === 14 || n === 15)
      shape +=
        '<circle cx="23" cy="30" r="8" fill="none" stroke="' +
        color +
        '" stroke-width="4"/>'
  } else {
    shape =
      '<rect x="62" y="15" width="36" height="40" rx="' +
      (n === 20 ? 17 : 7) +
      '"/><path d="M72 17V6H93L106 31H102L90 11H86V17Z"/><circle cx="67" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path fill="' +
      color +
      '" d="M62 24H98V46H62Z"/><path fill="#18202c" d="' +
      [
        'M69 25h4v20h-4z M78 25h4v20h-4z M87 25h4v20h-4z',
        'M68 35h6l5-10 5 13 3-5h6v4h-4l-5 8-5-12-3 5h-8z',
        'M80 25Q69 37 77 43Q86 47 89 34L83 37Z',
        'M77 27h6v5h5v6h-5v5h-6v-5h-5v-6h5z',
      ][n - 20] +
      '"/>'
  }
  return (
    '<svg aria-hidden="true" class="weapon-art" viewBox="0 0 160 60">' +
    shape +
    '</svg>'
  )
}
function art(n) {
  if (n >= 8) return gearArt(n)
  const x = n === 3 ? 95 : n === 1 ? 78 : 90
  return (
    '<svg aria-hidden="true" class="weapon-art" viewBox="0 0 160 60"><path d="' +
    profile[n] +
    ' M43 32h10l-5 16H38z"/><path fill="' +
    guns[n].color +
    '" d="M' +
    x +
    ' 25h' +
    (n === 3 ? 18 : 26) +
    'v9H' +
    x +
    'z M46 28h15v4H46z"/><path fill="#262832" d="M' +
    (x + 4) +
    ' 25h2v9h-2zm6 0h2v9h-2zm6 0h2v9h-2z"/>' +
    (n === 1 || n === 4 ? '' : '<path d="M55 15h22v6H55z M61 20h9v7h-9z"/>') +
    '</svg>'
  )
}
const $ = (id) => document.getElementById(id)
function readKit() {
  try {
    const saved = JSON.parse(localStorage.arxivKit ?? 'null')
    if (validKit(saved)) return saved
  } catch {}
  const kit = [...defaultKit]
  const previous = Number(localStorage.arxivWeapon)
  if (isGun(previous)) kit[slotOf(previous)] = previous
  return kit
}
export function loadout(open, done, listen) {
  let kit = readKit(),
    draft,
    active = 0,
    last = 1,
    tab = 0,
    confirmed = false
  const groups = categories.map((category, i) => {
    const b = document.createElement('button')
    b.onclick = () => review(i)
    $('categories').append(b)
    return {
      b,
      indices: guns.flatMap((w, n) => (w.type === category.type ? [n] : [])),
    }
  })
  const cards = guns.map((w, n) => {
    const b = document.createElement('button')
    b.style.setProperty('--tone', w.color)
    b.innerHTML =
      '<strong>' +
      w.name +
      '</strong><i aria-hidden="true">✓</i>' +
      art(n) +
      '<small>' +
      w.effect +
      '</small>'
    b.onclick = () => {
      draft[tab] = n
      review(tab)
    }
    return b
  })
  function review(i) {
    if (!groups[i]) return
    const group = groups[i]
    if (tab !== i || !$('cards').children.length) {
      $('cards').replaceChildren(...group.indices.map((n) => cards[n]))
      $('cards').classList.toggle('six', group.indices.length === 6)
    }
    tab = i
    groups.forEach(({ b }, slot) => {
      b.setAttribute('aria-pressed', slot === tab)
      const w = guns[draft[slot]]
      b.innerHTML =
        '<kbd>' +
        (slot + 1) +
        '</kbd><span><small>' +
        categories[slot].title +
        '</small><strong>' +
        w.name +
        '</strong></span>'
    })
    const n = draft[tab]
    cards.forEach((b, j) => b.setAttribute('aria-pressed', n === j))
    const w = guns[n]
    $('description').firstElementChild.textContent = w.kind + ' · ' + w.effect
    $('description').firstElementChild.style.color = w.color
    $('description').lastElementChild.textContent = w.info
    $('stats').innerHTML = (
      w.type === 'blade'
        ? [
            ['Zərbə', w.damage],
            ['Atanda', w.thrown],
            ['Məsafə', w.reach + ' m'],
            ['Ehtiyat', w.mag],
          ]
        : w.type === 'grenade'
          ? [
              [w.heal ? 'Can' : 'Zərər', w.heal || w.damage],
              ['Radius', w.radius + ' m'],
              ['Gecikmə', w.fuse + ' san.'],
              ['Ehtiyat', w.mag],
            ]
          : [
              ['Zərər', w.damage + (w.pellets ? ' × ' + w.pellets : '')],
              ['Daraq / ehtiyat', w.mag + ' / ' + spareRounds(w)],
              ['Atış/dəq', Math.round(60 / w.interval)],
              ['Doldurma', w.load + ' san.'],
            ]
    )
      .map(([label, value]) => '<span>' + label + '<b>' + value + '</b></span>')
      .join('')
  }
  function display() {
    $('loadout').innerHTML =
      '<span>' + kit.map(art).join('') + '</span><strong>Silah dəsti ›</strong>'
    $('loadout').title = kit.map((n) => guns[n].name).join(' · ')
    $('slots').innerHTML = kit
      .map(
        (n, i) =>
          '<span style="--tone:' +
          guns[n].color +
          '"><kbd>' +
          (i + 1) +
          '</kbd>' +
          art(n) +
          '<b>' +
          guns[n].name +
          '</b></span>',
      )
      .join('')
    highlight()
  }
  function highlight() {
    Array.from($('slots').children).forEach((el, i) =>
      el.classList.toggle('active', i === active),
    )
  }
  function select(i) {
    if (!groups[i] || active === i) return
    last = active
    active = i
    highlight()
  }
  function reset() {
    active = 0
    last = 1
    highlight()
  }
  function show(label = 'DƏSTİ SAXLA') {
    draft = [...kit]
    review(active)
    $('equip').textContent = label
    open()
  }
  display()
  $('listen').onclick = () => listen(draft[tab])
  $('equip').onclick = () => {
    const changed = kit[tab] !== draft[tab]
    kit = [...draft]
    localStorage.arxivKit = JSON.stringify(kit)
    confirmed = true
    display()
    done(changed ? tab : active)
  }
  return {
    show,
    review,
    select,
    reset,
    previous() {
      select(last)
    },
    get kit() {
      return kit
    },
    get confirmed() {
      return confirmed
    },
    get active() {
      return active
    },
    get slot() {
      return kit[active]
    },
  }
}
