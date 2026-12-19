import crypto from 'node:crypto'
const TURN_MS = 60_000, BOT_DELAY = 2500, MAX_AFK = 3
const DEFAULT_JUMPS = { 4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91, 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78 }

// Tiap ruang mendapat susunan ular & tangga acak sendiri: 8 tangga + 8 ular, tidak saling bertumpuk, tidak berantai,
// dan ujung-ujungnya selalu beda baris supaya terlihat jelas di papan. Ruang lama tanpa susunan memakai bawaan.
const row = (n) => Math.ceil(n / 10)
function randomJumps(ladders = 8, snakes = 8) {
  const R = (a, b) => crypto.randomInt(a, b + 1), jumps = {}, used = new Set()
  const add = (from, to) => { jumps[from] = to; used.add(from); used.add(to) }
  const ok = (a, b) => !used.has(a) && !used.has(b) && row(a) !== row(b) && Math.abs(a - b) >= 8
  for (let n = 0, tries = 0; n < ladders && tries < 500; tries++) {
    const a = R(2, 80), b = R(a + 8, 98)
    if (ok(a, b)) { add(a, b); n++ }
  }
  for (let n = 0, tries = 0; n < snakes && tries < 500; tries++) {
    const a = R(15, 99), b = R(2, a - 8)
    if (ok(a, b)) { add(a, b); n++ }
  }
  return jumps
}
const jumpsOf = (r) => r.jumps || DEFAULT_JUMPS
const next = (r) => { r.sixes = 0; do { r.turn = (r.turn + 1) % r.players.length } while (r.players[r.turn].out) }
const over = (r, i, why, g) => { const name = i === null ? '' : r.players[i].name; g.end(r, { winner: i, name, text: i === null ? why : `${name} menang — ${why}` }) }
function remove(r, i, why, g) {
  const p = r.players[i]
  g.say(r, `🚪 ${p.name} keluar (${why}).`)
  if (r.status === 'waiting') {
    if (i === 0) return over(r, null, 'ruang dibatalkan pembuatnya', g)
    r.players.splice(i, 1)
    return g.touch(r)
  }
  p.out = true; p.outAt = Date.now()
  const left = r.players.map((x, k) => (x.out ? -1 : k)).filter((k) => k >= 0)
  if (r.mode === 'bot') return over(r, 1, why, g)
  if (left.length === 1) return over(r, left[0], 'lawan keluar', g)
  if (r.turn === i) next(r)
  g.touch(r)
}
function roll(r, g, auto) {
  const i = r.turn, p = r.players[i], dice = crypto.randomInt(1, 7), path = []
  let pos = p.pos || 0
  for (let k = 0, dir = 1; k < dice; k++) { if (pos === 100) dir = -1; pos += dir; path.push(pos) }
  let text = `${p.name} dapat ${dice}`
  const J = jumpsOf(r)
  if (J[pos]) { text += J[pos] > pos ? ', naik tangga! 🪜' : ', dimakan ular! 🐍'; pos = J[pos]; path.push(pos) }
  p.pos = pos; p.afk = auto ? (p.afk || 0) + 1 : 0
  r.event = { seq: (r.event?.seq || 0) + 1, player: i, dice, path, text }
  g.say(r, (auto ? '⏱️ ' : '🎲 ') + text)
  g.touch(r)
  if (pos === 100) return over(r, i, 'sampai di petak 100', g)
  if (p.n !== 'bot' && p.afk >= MAX_AFK) return remove(r, i, 'terlalu lama tidak bermain', g)
  if (dice === 6 && ++r.sixes < 3) g.say(r, `${p.name} jalan lagi.`)
  else next(r)
}
const late = (r, now) => now - r.at > (r.players[r.turn].n === 'bot' ? BOT_DELAY : TURN_MS)
export default {
  max: 4,
  score: (r, i) => r.players[i].pos || 0, // petak terjauh = peringkat lebih tinggi
  setup: (r) => Object.assign(r, { turn: 0, sixes: 0, event: null, jumps: randomJumps() }),
  autoStart: (r) => r.mode === 'bot' || r.players.length >= 4 || (!!r.invite && r.players.length > 1),
  leave: (r, i, why, g) => remove(r, i, why, g),
  action(r, i, a, g) {
    if (r.players[i].out) return
    if (a.type === 'start' && i === 0 && r.status === 'waiting' && r.players.length > 1) return g.begin(r)
    if (a.type === 'roll' && r.status === 'playing' && r.turn === i && Date.now() - r.at > 1500) roll(r, g)
  },
  due: (r, now) => r.status === 'playing' && late(r, now),
  advance: (r, g) => roll(r, g, r.players[r.turn].n !== 'bot'),
  view: (r) => ({ turn: r.turn, max: 4, jumps: jumpsOf(r), event: r.event, players: r.players.map((p) => ({ name: p.name, pos: p.pos || 0, out: !!p.out })) }),
  you: (i) => (i < 0 ? null : i),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.turn === i ? 2500 : 900)
}
