import crypto from 'node:crypto'
// kartu = [warna 0-3 (4 = hitam), nilai]
const rnd = (n) => crypto.randomInt(n)
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
const fresh = () => {
  const d = []
  for (let c = 0; c < 4; c++) for (const v of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '⊘', '⇄', '+2']) { d.push([c, v]); if (v !== '0') d.push([c, v]) }
  for (let k = 0; k < 4; k++) d.push([4, '★'], [4, '+4'])
  return shuffle(d)
}
const fits = (r, k) => k[0] === 4 || k[0] === r.color || k[1] === r.top[1]
const step = (r, n = 1) => { let i = r.turn; while (n) { i = (i + r.dir + r.players.length) % r.players.length; if (!r.players[i].out) n-- } return i }
function take(r, i, n) {
  while (n--) {
    if (!r.deck.length) r.deck = shuffle(r.pile.splice(0))
    if (!r.deck.length) r.deck = fresh()
    r.players[i].hand.push(r.deck.pop())
  }
}
const pass = (r, n) => { r.turn = step(r, n); r.drawn = false }
function play(r, g, at, color) {
  const i = r.turn, p = r.players[i], k = p.hand[at]
  if (!k || !fits(r, k) || (r.drawn && at !== p.hand.length - 1) || (k[0] === 4 && ![0, 1, 2, 3].includes(color))) return
  p.hand.splice(at, 1); r.pile.push(r.top); r.top = k; r.color = k[0] === 4 ? color : k[0]
  r.plays = (r.plays || 0) + 1; r.last = i
  g.say(r, `${p.name} membuang ${k[1]}${p.hand.length === 1 ? ' — UNO!' : ''}`)
  if (!p.hand.length) return g.end(r, { winner: i, name: p.name, text: `${p.name} menang — kartunya habis` })
  const alive = r.players.filter((x) => !x.out).length
  if (k[1] === '⇄') r.dir *= -1
  if (k[1] === '+2' || k[1] === '+4') { take(r, step(r), Number(k[1])); pass(r, 2) }
  else pass(r, k[1] === '⊘' || (k[1] === '⇄' && alive === 2) ? 2 : 1)
  g.touch(r)
}
function draw(r, g) {
  if (r.drawn) pass(r, 1)
  else {
    take(r, r.turn, 1)
    g.say(r, `${r.players[r.turn].name} mengambil kartu`)
    if (fits(r, r.players[r.turn].hand.at(-1))) r.drawn = true
    else pass(r, 1)
  }
  g.touch(r)
}
function remove(r, i, why, g) {
  const p = r.players[i]
  g.say(r, `${p.name} keluar (${why}).`)
  if (r.status === 'waiting') {
    if (i === 0) return g.end(r, { winner: null, name: '', text: 'ruang dibatalkan pembuatnya' })
    r.players.splice(i, 1); return g.touch(r)
  }
  p.out = true; p.outAt = Date.now(); r.deck.unshift(...p.hand.splice(0))
  const left = r.players.map((x, k) => (x.out ? -1 : k)).filter((k) => k >= 0)
  const w = r.mode === 'bot' ? 1 : left.length === 1 ? left[0] : null
  if (w !== null) return g.end(r, { winner: w, name: r.players[w].name, text: `${r.players[w].name} menang — ${why}` })
  if (r.turn === i) pass(r, 1)
  g.touch(r)
}
export default {
  max: 4,
  score: (r, i) => -(r.players[i].hand?.length || 0), // kartu paling sedikit = peringkat lebih tinggi
  setup: (r) => Object.assign(r, { turn: 0, dir: 1, drawn: false, deck: [], pile: [], top: null, color: 0 }),
  autoStart: (r) => r.mode === 'bot' || r.players.length >= 4 || (!!r.invite && r.players.length > 1),
  begin(r) {
    r.deck = fresh(); r.pile = []
    r.players.forEach((p, i) => { p.hand = []; take(r, i, 7) })
    r.top = r.deck.splice(r.deck.findIndex((k) => k[0] < 4 && k[1] >= '0' && k[1] <= '9'), 1)[0]
    r.color = r.top[0]
  },
  leave: (r, i, why, g) => remove(r, i, why, g),
  action(r, i, a, g) {
    if (r.players[i].out) return
    if (a.type === 'start' && i === 0 && r.status === 'waiting' && r.players.length > 1) return g.begin(r)
    if (r.status !== 'playing' || r.turn !== i) return
    r.players[i].afk = 0
    if (a.type === 'roll') draw(r, g)
    else if (a.type === 'draw') play(r, g, Number(a.from), Number(a.to)) // 'draw' = buang kartu
  },
  due: (r, now) => r.status === 'playing' && now - r.at > (r.players[r.turn].n === 'bot' ? 2500 : 60_000),
  advance(r, g) {
    const i = r.turn, p = r.players[i]
    if (p.n !== 'bot' && (p.afk = (p.afk || 0) + 1) >= 3) return remove(r, i, 'terlalu lama tidak bermain', g)
    const at = r.drawn ? (fits(r, p.hand.at(-1)) ? p.hand.length - 1 : -1) : p.hand.findIndex((k) => fits(r, k))
    if (at < 0) return draw(r, g)
    const count = [0, 1, 2, 3].map((c) => p.hand.filter((k) => k[0] === c).length)
    play(r, g, at, count.indexOf(Math.max(...count)))
  },
  view: (r) => ({ plays: r.plays || 0, last: r.last ?? -1, turn: r.turn, dir: r.dir, max: 4, drawn: r.drawn, top: r.top, color: r.color, players: r.players.map((p) => ({ name: p.name, count: p.hand?.length || 0, out: !!p.out })) }),
  you: (i, r) => (i < 0 ? null : { i, hand: r.players[i]?.hand || [] }),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.turn === i ? 2500 : 900)
}
