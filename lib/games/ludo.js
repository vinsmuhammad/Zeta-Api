// LUDO — 2 sampai 4 pemain, atau lawan bot (mudah / sedang / susah). Semua aturan dijalankan di server.
//
// Aturan yang dipakai:
//  • Butuh dadu 6 untuk mengeluarkan bidak dari kandang.
//  • Dadu 6, memakan bidak lawan, atau bidak sampai rumah = jalan lagi. Tiga kali 6 berturut-turut = giliran hangus.
//  • Petak start dan petak bintang aman (tidak bisa dimakan). Bidak yang dimakan kembali ke kandang.
//  • Masuk rumah harus dengan angka pas. Yang pertama memasukkan keempat bidaknya menang.
//
// Posisi satu bidak (pw): -1 = kandang, 0..50 = jalur utama (0 = petak start miliknya),
// 51..55 = lorong rumah, 56 = sudah di rumah.
import crypto from 'node:crypto'

const TURN_MS = 60_000, BOT_DELAY = 2600, MAX_AFK = 3, HOME = 56, KEEP_EV = 10
const LEVELS = { mudah: 1, sedang: 1, susah: 1 }
const NAMES = ['Merah', 'Hijau', 'Kuning', 'Biru']
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]) // 4 petak start + 4 petak bintang (start + 8)

// warna tiap kursi: berdua duduk berseberangan, bertiga/berempat berurutan
const colors = (n) => (n === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, n))
const colorOf = (r, i) => (r.col ? r.col[i] : colors(r.players.length)[i])
const cell = (c, pos) => (13 * c + pos) % 52
const alive = (r) => r.players.map((p, k) => (p.out ? -1 : k)).filter((k) => k >= 0)
const name = (r, i) => r.players[i].name

function next(r) {
  r.sixes = 0; r.phase = 'roll'; r.legal = []; r.dice = 0
  const n = r.players.length
  let guard = n
  do { r.turn = (r.turn + 1) % n } while (r.players[r.turn].out && guard--)
}
function over(r, i, why, g) {
  const nm = i === null ? '' : name(r, i)
  g.end(r, { winner: i, name: nm, text: i === null ? why : `${nm} menang — ${why}` })
}
function event(r, e) {
  r.seq = (r.seq || 0) + 1
  r.ev = [...(r.ev || []), { seq: r.seq, ...e }].slice(-KEEP_EV)
}

// ---------- aturan gerak ----------
function legalMoves(r, i, dice) {
  const out = []
  r.players[i].pw.forEach((pos, k) => {
    if (pos === -1) { if (dice === 6) out.push(k) } else if (pos + dice <= HOME) out.push(k)
  })
  return out
}
const target = (pos, dice) => (pos === -1 ? 0 : pos + dice)

/** bidak lawan yang ada di petak jalur utama `cl` (selain milik pemain i) */
function foesAt(r, i, cl) {
  const out = []
  r.players.forEach((p, j) => {
    if (j === i || p.out) return
    const c = colorOf(r, j)
    p.pw.forEach((pos, k) => { if (pos >= 0 && pos <= 50 && cell(c, pos) === cl) out.push({ p: j, pawn: k, from: pos }) })
  })
  return out
}
/** berapa bidak lawan yang bisa menjangkau petak `cl` dengan dadu 1..6 */
function danger(r, i, cl) {
  let n = 0
  r.players.forEach((p, j) => {
    if (j === i || p.out) return
    const c = colorOf(r, j)
    p.pw.forEach((pos) => {
      if (pos < 0 || pos > 50) return
      const d = (cl - cell(c, pos) + 52) % 52
      if (d >= 1 && d <= 6 && pos + d <= 50) n++
    })
  })
  return n
}

// ---------- bot ----------
function pick(r, i, legal, dice, level) {
  if (legal.length === 1) return legal[0]
  if (level === 'mudah') return legal[crypto.randomInt(legal.length)]
  const c = colorOf(r, i), pw = r.players[i].pw
  let best = legal[0], top = -Infinity
  for (const k of legal) {
    const from = pw[k], to = target(from, dice)
    let s = Math.random() * 6 + (to === -1 ? 0 : (to > 0 ? to : 0)) * .25
    if (to === HOME) s += 70
    else if (to > 50) s += 28
    if (from === -1) s += 48 - pw.filter((x) => x === -1).length * 3 // makin sedikit bidak di luar, makin perlu keluar
    if (to >= 0 && to <= 50) {
      const cl = cell(c, to), foes = foesAt(r, i, cl)
      if (foes.length && !SAFE.has(cl)) s += 90 + foes.reduce((a, f) => a + f.from, 0) * .6
      if (SAFE.has(cl)) s += 16
      if (level === 'susah') {
        if (!SAFE.has(cl)) s -= danger(r, i, cl) * 34
        if (from >= 0 && from <= 50 && !SAFE.has(cell(c, from))) s += danger(r, i, cell(c, from)) * 26 // kabur dari ancaman
        s += to * .15
      }
    }
    if (level === 'susah' && from > 40 && from <= 50) s += 6 // dorong bidak yang hampir masuk lorong
    if (s > top) { top = s; best = k }
  }
  return best
}
const levelOf = (r, i) => (r.players[i].n === 'bot' ? r.level || 'sedang' : 'sedang')

// ---------- giliran ----------
function applyMove(r, i, k, dice, g, auto) {
  const p = r.players[i], c = colorOf(r, i), from = p.pw[k], to = target(from, dice), caps = []
  p.pw[k] = to
  if (to >= 0 && to <= 50 && !SAFE.has(cell(c, to))) {
    for (const f of foesAt(r, i, cell(c, to))) { r.players[f.p].pw[f.pawn] = -1; caps.push(f) }
  }
  const won = p.pw.every((x) => x === HOME)
  const extra = !won && (dice === 6 || caps.length > 0 || to === HOME)
  let text = `${name(r, i)} dapat ${dice}`
  if (from === -1) text += ', bidak keluar kandang'
  if (caps.length) text += `, memakan bidak ${[...new Set(caps.map((f) => name(r, f.p)))].join(' & ')}`
  if (to === HOME) text += ', satu bidak sampai rumah'
  if (extra) text += ' — jalan lagi'
  p.afk = auto ? (p.afk || 0) + 1 : 0
  event(r, { k: 'move', p: i, pawn: k, from, to, dice, caps, text, extra })
  g.say(r, (auto ? '⏱️ ' : '🎲 ') + text)
  g.touch(r)
  if (won) return over(r, i, 'keempat bidaknya sudah di rumah', g)
  if (p.n !== 'bot' && p.afk >= MAX_AFK) return remove(r, i, 'terlalu lama tidak bermain', g)
  if (extra) { r.phase = 'roll'; r.legal = []; r.dice = 0 } else next(r)
}
function roll(r, g, auto, choose) {
  const i = r.turn, p = r.players[i], dice = crypto.randomInt(1, 7)
  r.sixes = dice === 6 ? r.sixes + 1 : 0
  if (r.sixes >= 3) {
    const text = `${name(r, i)} dapat enam tiga kali — giliran hangus`
    p.afk = auto ? (p.afk || 0) + 1 : 0
    event(r, { k: 'roll', p: i, dice, legal: [], skip: 'six3', text })
    g.say(r, (auto ? '⏱️ ' : '🎲 ') + text); g.touch(r)
    next(r)
    return p.n !== 'bot' && p.afk >= MAX_AFK ? remove(r, i, 'terlalu lama tidak bermain', g) : undefined
  }
  const legal = legalMoves(r, i, dice)
  if (!legal.length) {
    const text = `${name(r, i)} dapat ${dice}, tidak ada bidak yang bisa jalan`
    p.afk = auto ? (p.afk || 0) + 1 : 0
    event(r, { k: 'roll', p: i, dice, legal: [], skip: 'none', text })
    g.say(r, (auto ? '⏱️ ' : '🎲 ') + text); g.touch(r)
    next(r)
    return p.n !== 'bot' && p.afk >= MAX_AFK ? remove(r, i, 'terlalu lama tidak bermain', g) : undefined
  }
  event(r, { k: 'roll', p: i, dice, legal, skip: '', text: `${name(r, i)} melempar dadu: ${dice}` })
  r.dice = dice; r.legal = legal
  // satu-satunya langkah, atau bot / waktu habis: langsung dijalankan
  if (legal.length === 1 || choose) return applyMove(r, i, pick(r, i, legal, dice, levelOf(r, i)), dice, g, auto)
  r.phase = 'move'
  g.touch(r)
}
function remove(r, i, why, g) {
  const p = r.players[i]
  g.say(r, `🚪 ${p.name} keluar (${why}).`)
  if (r.status === 'waiting') {
    if (i === 0) return over(r, null, 'ruang dibatalkan pembuatnya', g)
    r.players.splice(i, 1)
    return g.touch(r)
  }
  p.out = true; p.outAt = Date.now()
  event(r, { k: 'out', p: i, text: `${p.name} keluar` })
  const left = alive(r)
  if (r.mode === 'bot') return over(r, left.find((k) => r.players[k].n === 'bot') ?? 1, why, g)
  if (left.length === 1) return over(r, left[0], 'semua lawan keluar', g)
  if (r.turn === i) next(r)
  g.touch(r)
}

const late = (r, now) => now - r.at > (r.players[r.turn].n === 'bot' ? BOT_DELAY : TURN_MS)
const progress = (p) => p.pw.reduce((a, x) => a + (x < 0 ? 0 : x + 1), 0)

export default {
  max: 4,
  levels: LEVELS,
  score: (r, i) => progress(r.players[i]),
  setup: (r) => Object.assign(r, { turn: 0, sixes: 0, phase: 'roll', dice: 0, legal: [], ev: [], seq: 0, col: null }),
  begin(r) { // dipanggil saat permainan dimulai: warna & bidak dibagi sesuai jumlah pemain
    r.col = colors(r.players.length)
    r.players.forEach((p) => { p.pw = [-1, -1, -1, -1]; p.afk = 0 })
    r.turn = 0; r.sixes = 0; r.phase = 'roll'; r.dice = 0; r.legal = []; r.ev = []
  },
  autoStart: (r) => r.mode === 'bot' || r.players.length >= 4 || (!!r.invite && r.players.length > 1),
  leave: (r, i, why, g) => remove(r, i, why, g),
  action(r, i, a, g) {
    const p = r.players[i]
    if (p.out) return
    if (a.type === 'start' && i === 0 && r.status === 'waiting' && r.players.length > 1) return g.begin(r)
    if (r.status !== 'playing' || r.turn !== i) return
    if (a.type === 'roll' && r.phase === 'roll' && Date.now() - r.at > 700) { p.afk = 0; return roll(r, g, false, false) }
    if (a.type === 'move' && r.phase === 'move' && r.legal.includes(a.at)) return applyMove(r, i, a.at, r.dice, g, false)
  },
  due: (r, now) => r.status === 'playing' && late(r, now),
  advance(r, g) {
    const i = r.turn, auto = r.players[i].n !== 'bot'
    if (r.phase === 'move') return applyMove(r, i, pick(r, i, r.legal, r.dice, levelOf(r, i)), r.dice, g, auto)
    return roll(r, g, auto, true)
  },
  view: (r) => ({
    turn: r.turn, phase: r.phase, dice: r.dice, legal: r.status === 'playing' && r.phase === 'move' ? r.legal : [],
    max: 4, seq: r.seq || 0, ev: r.ev || [], level: r.level, names: NAMES,
    col: r.col || colors(r.players.length),
    players: r.players.map((p) => ({ name: p.name, pw: p.pw || [-1, -1, -1, -1], out: !!p.out, bot: p.n === 'bot' }))
  }),
  you: (i) => (i < 0 ? null : i),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.turn === i ? 2500 : 900)
}
