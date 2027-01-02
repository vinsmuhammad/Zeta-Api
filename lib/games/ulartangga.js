import crypto from 'node:crypto'
const TURN_MS = 60_000, BOT_DELAY = 2500, MAX_AFK = 3
const DEFAULT_JUMPS = { 4: 14, 9: 31, 20: 38, 28: 84, 40: 59, 51: 67, 63: 81, 71: 91, 17: 7, 54: 34, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 99: 78 }

// Tiap ruang mendapat susunan ular & tangga acak sendiri, tetapi bentuknya dibuat seperti papan ular tangga pada umumnya:
// tangga dan ular tidak terlalu panjang (naik/turun 2–5 baris, bergeser paling jauh 3 kolom), tiap satu memakai baris dan kolom berbeda sehingga tersebar merata,
// tidak bersilangan atau saling berdempetan, dan tidak berantai. Kalau belum rapi setelah banyak percobaan, dipakai susunan bawaan.
const num = (r, c) => r * 10 + (r % 2 ? 9 - c : c) + 1
const xy = (n) => { const i = n - 1, r = Math.floor(i / 10), c = r % 2 ? 9 - (i % 10) : i % 10; return [c * 10 + 5, 95 - r * 10] }
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const hit = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
function near(p, a, b) { // jarak titik p ke ruas a-b
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}
const apart = (a, b, c, d, gap) => !hit(a, b, c, d) && Math.min(near(a, c, d), near(b, c, d), near(c, a, b), near(d, a, b)) >= gap
function randomJumps(ladders = 6, snakes = 6) {
  const R = (a, b) => crypto.randomInt(a, b + 1)
  const mix = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = R(0, i); [x[i], x[j]] = [x[j], x[i]] } return x }
  const clamp = (c) => Math.max(0, Math.min(9, c))
  for (let round = 0; round < 2000; round++) {
    const jumps = {}, segs = [], used = new Set()
    const add = (from, to, kind) => {
      if (from < 2 || from > 99 || to < 2 || to > 99 || used.has(from) || used.has(to)) return false
      const A = xy(from), B = xy(to)
      if (!segs.every(([c, d, k]) => apart(A, B, c, d, k === kind ? 13 : 10))) return false
      jumps[from] = to; used.add(from); used.add(to); segs.push([A, B, kind]); return true
    }
    // tiap tangga/ular memakai baris awal yang berbeda, jadi tersebar dari bawah sampai atas papan; kolomnya bebas
    const lr = mix([0, 1, 2, 3, 4, 5, 6]).slice(0, ladders), sr = mix([3, 4, 5, 6, 7, 8, 9]).slice(0, snakes)
    let ok = true
    for (let k = 0; ok && k < ladders; k++) { ok = false; for (let t = 0; !ok && t < 40; t++) { const c = R(0, 9), r2 = lr[k] + R(2, 4); ok = r2 <= 9 && add(num(lr[k], c), num(r2, clamp(c + R(-3, 3))), 'l') } }
    for (let k = 0; ok && k < snakes; k++) { ok = false; for (let t = 0; !ok && t < 40; t++) { const c = R(0, 9), r2 = sr[k] - R(2, 5); ok = r2 >= 0 && add(num(sr[k], c), num(r2, clamp(c + R(-3, 3))), 's') } }
    if (ok) return jumps
  }
  return DEFAULT_JUMPS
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
  let pos = p.pos || 1 // semua pion mulai di petak 1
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
  score: (r, i) => r.players[i].pos || 1, // petak terjauh = peringkat lebih tinggi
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
  view: (r) => ({ turn: r.turn, max: 4, jumps: jumpsOf(r), event: r.event, players: r.players.map((p) => ({ name: p.name, pos: p.pos || 1, out: !!p.out })) }),
  you: (i) => (i < 0 ? null : i),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.turn === i ? 2500 : 900)
}
