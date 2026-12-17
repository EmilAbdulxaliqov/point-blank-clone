import { guns, isGun } from './arsenal.js'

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
function art(n) {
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
export function loadout(open, done, listen) {
  let chosen = Number(localStorage.arxivWeapon),
    preview
  if (!isGun(chosen)) chosen = 0
  const cards = guns.map((w, n) => {
    const b = document.createElement('button')
    b.style.setProperty('--tone', w.color)
    b.innerHTML =
      '<strong>' +
      w.name +
      '</strong><kbd>' +
      (n + 1) +
      '</kbd>' +
      art(n) +
      '<small>' +
      w.effect +
      '</small>'
    b.onclick = () => review(n)
    $('cards').append(b)
    return b
  })
  function review(n) {
    preview = n
    cards.forEach((b, j) => b.setAttribute('aria-pressed', n === j))
    const w = guns[n]
    $('description').firstElementChild.textContent = w.kind + ' · ' + w.effect
    $('description').firstElementChild.style.color = w.color
    $('description').lastElementChild.textContent = w.info
    $('stats').innerHTML = [
      ['Zərər', w.damage + (w.pellets ? ' × ' + w.pellets : '')],
      ['Daraq', w.mag],
      ['Atış/dəq', Math.round(60 / w.interval)],
      ['Dəyişmə', w.load + ' san.'],
    ]
      .map(([label, value]) => '<span>' + label + '<b>' + value + '</b></span>')
      .join('')
    $('equip').textContent = w.name + ' seç'
  }
  function select(n) {
    if (!isGun(n)) return
    chosen = n
    localStorage.arxivWeapon = n
    $('gunIcon').innerHTML = art(n)
    $('loadout').querySelector('strong').textContent = guns[n].name
  }
  function show() {
    review(chosen)
    open()
  }
  select(chosen)
  document.querySelectorAll('.armory').forEach((b) => (b.onclick = show))
  $('listen').onclick = () => listen(preview)
  $('equip').onclick = () => {
    select(preview)
    done()
  }
  return {
    show,
    select,
    get slot() {
      return chosen
    },
  }
}
