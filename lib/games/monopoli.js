import crypto from 'node:crypto'
const TURN_MS = 60_000, BOT_DELAY = 4000, MAX_AFK = 3, MAX_ROUND = 30, JAIL = 10
// [jenis, nama, harga, warna/nilai]
const P = (name, price, c) => ['p', name, price, c], S = (name) => ['s', name, 200], U = (name) => ['u', name, 150], C = ['c', 'Kesempatan'], D = ['c', 'Dana Umum']
const TILES = [['go', 'Mulai'], P('Ambon', 60, 0), D, P('Kupang', 60, 0), ['t', 'Pajak', 200], S('Stasiun Gambir'), P('Jayapura', 100, 1), C, P('Manado', 100, 1), P('Palu', 120, 1),
  ['j', 'Penjara'], P('Pontianak', 140, 2), U('PLN'), P('Banjarmasin', 140, 2), P('Samarinda', 160, 2), S('Stasiun Bandung'), P('Padang', 180, 3), D, P('Pekanbaru', 180, 3), P('Palembang', 200, 3),
  ['f', 'Parkir Bebas'], P('Malang', 220, 4), C, P('Solo', 220, 4), P('Semarang', 240, 4), S('Stasiun Tugu'), P('Makassar', 260, 5), P('Medan', 260, 5), U('PDAM'), P('Balikpapan', 280, 5),
  ['gj', 'Masuk Penjara'], P('Yogyakarta', 300, 6), P('Denpasar', 300, 6), D, P('Surabaya', 320, 6), S('Stasiun Pasar Turi'), C, P('Bandung', 350, 7), ['t', 'Pajak Mewah', 100], P('Jakarta', 400, 7)]
// [teks, uang, tujuan]
const CARDS = [['Menang arisan', 100], ['Dapat THR', 150], ['Bayar listrik', -50], ['Servis motor', -100], ['Bonus kerja', 50], ['Jalan-jalan ke Mulai', 0, 0], ['Liburan ke Denpasar', 0, 32], ['Kena tilang, masuk penjara', 0, JAIL], ['Kartu bebas penjara (disimpan)', 0, 'free'], ['Juara lomba 17-an', 75], ['Sumbangan warga', -50], ['Mudik ke Yogyakarta', 0, 31]]

const cash = (r, i, v) => { r.players[i].money += v; r.event.cash.push({ i, v }) }
const houseCost = (t) => t[2] / 2
const fullSet = (r, o, c) => TILES.every((t, k) => t[0] !== 'p' || t[3] !== c || r.own[k]?.[0] === o)
function rent(r, k, dice) {
  const t = TILES[k], [o, lv] = r.own[k], count = () => TILES.filter((x, n) => x[0] === t[0] && r.own[n]?.[0] === o).length
  if (t[0] === 's') return 25 * 2 ** (count() - 1)
  if (t[0] === 'u') return dice * (count() > 1 ? 10 : 4)
  const base = Math.round(t[2] / 10)
  return lv ? base * [0, 5, 12, 25, 35, 45][lv] : base * (fullSet(r, o, t[3]) ? 2 : 1)
}
const event = (r, player) => (r.event = { seq: (r.event?.seq || 0) + 1, player, dice: null, path: [], text: '', fx: '', cash: [] })
const over = (r, i, why, g) => { const name = i === null ? '' : r.players[i].name; g.end(r, { winner: i, name, text: i === null ? why : `${name} menang — ${why}` }) }
const worth = (r, i) => Object.entries(r.own).reduce((s, [k, [o, lv]]) => s + (o === i ? TILES[k][2] + lv * houseCost(TILES[k]) : 0), r.players[i].money)
function next(r, g) {
  r.phase = 'roll'; r.doubles = 0; r.card = null
  const from = r.turn
  do { r.turn = (r.turn + 1) % r.players.length } while (r.players[r.turn].out)
  if (r.turn <= from && ++r.round > MAX_ROUND) {
    const alive = r.players.map((p, i) => i).filter((i) => !r.players[i].out).sort((a, b) => worth(r, b) - worth(r, a))
    over(r, alive[0], `harta terbanyak setelah ${MAX_ROUND} putaran`, g)
  }
}
function remove(r, i, why, g) {
  const p = r.players[i]
  g.say(r, `${p.name} keluar (${why}).`)
  if (r.status === 'waiting') {
    if (i === 0) return over(r, null, 'ruang dibatalkan pembuatnya', g)
    r.players.splice(i, 1)
    return g.touch(r)
  }
  p.out = true; p.outAt = Date.now()
  for (const k in r.own) if (r.own[k][0] === i) delete r.own[k]
  const left = r.players.map((x, k) => (x.out ? -1 : k)).filter((k) => k >= 0)
  if (r.mode === 'bot') return over(r, 1, why, g)
  if (left.length === 1) return over(r, left[0], 'semua lawan tumbang', g)
  if (r.turn === i) next(r, g)
  g.touch(r)
}
// uang minus: jual rumah dulu, lalu tanah (setengah harga); tetap minus = bangkrut
function settle(r, i, g) {
  const p = r.players[i]
  while (p.money < 0) {
    const mine = Object.keys(r.own).filter((k) => r.own[k][0] === i)
    if (!mine.length) return remove(r, i, 'bangkrut', g)
    const k = mine.find((x) => r.own[x][1]) || mine[0]
    if (r.own[k][1]) { r.own[k][1]--; p.money += houseCost(TILES[k]) / 2 } else { p.money += TILES[k][2] / 2; delete r.own[k] }
    g.say(r, `${p.name} menjual aset di ${TILES[k][1]}.`)
  }
}
function move(r, i, to, forward) {
  const p = r.players[i]
  if (!forward) { p.pos = to; r.event.path.push(to); return }
  while (p.pos !== to) { p.pos = (p.pos + 1) % 40; r.event.path.push(p.pos); if (!p.pos) cash(r, i, 200) }
}
const jail = (r, i) => { move(r, i, JAIL, false); r.players[i].jail = 1; r.event.fx = 'jail' }
function land(r, i, dice, note) {
  const p = r.players[i], k = p.pos, [type, name, value] = TILES[k], o = r.own[k]
  note.push(`di ${name}`)
  if (type === 'gj') { jail(r, i); note.push('— masuk penjara!') }
  else if (type === 't') { cash(r, i, -value); r.event.fx = 'pay'; note.push(`— bayar $${value}`) }
  else if (type === 'c') {
    r.card = { deck: name, n: crypto.randomInt(CARDS.length) }; r.card.text = CARDS[r.card.n][0]; r.card.money = CARDS[r.card.n][1]
    r.phase = 'card'; r.event.fx = 'card'; note.push(`— dapat kartu ${name}`)
  } else if (value && !o) { if (p.money >= value) r.phase = 'buy' }
  else if (o && o[0] !== i) {
    const fee = rent(r, k, dice)
    cash(r, i, -fee); cash(r, o[0], fee); r.event.fx = 'pay'
    note.push(`— sewa $${fee} ke ${r.players[o[0]].name}`)
  }
}
function useCard(r, g) {
  const i = r.turn, p = r.players[i], [text, money, to] = CARDS[r.card.n], note = [`${p.name} memakai kartu: ${text}`]
  event(r, i); r.card = null; r.phase = 'roll'
  if (money) cash(r, i, money)
  if (to === 'free') p.free = (p.free || 0) + 1
  else if (to === JAIL) jail(r, i)
  else if (to !== undefined && to !== p.pos) { move(r, i, to, true); land(r, i, 7, note) }
  r.event.text = note.join(' ')
  g.say(r, r.event.text); g.touch(r)
  settle(r, i, g)
  if (r.phase === 'roll') finish(r, i, g)
}
function bail(r, g) {
  const i = r.turn, p = r.players[i]
  if (!p.jail || (!p.free && p.money < 50)) return
  event(r, i)
  if (p.free) p.free--; else cash(r, i, -50)
  p.jail = 0; r.event.text = `${p.name} bebas dari penjara`
  g.say(r, r.event.text); g.touch(r)
}
function finish(r, i, g) {
  if (r.status !== 'playing' || r.players[i].out) return
  if (r.doubles && !r.players[i].jail) { r.phase = 'roll'; g.say(r, `${r.players[i].name} dobel, jalan lagi.`) } else next(r, g)
}
function roll(r, g, auto) {
  const i = r.turn, p = r.players[i], a = crypto.randomInt(1, 7), b = crypto.randomInt(1, 7), dbl = a === b, note = [`${p.name} dapat ${a}+${b}`]
  p.afk = auto ? (p.afk || 0) + 1 : 0
  if (p.n !== 'bot' && p.afk >= MAX_AFK) { remove(r, i, 'terlalu lama tidak bermain', g); return }
  event(r, i).dice = [a, b]
  let walk = true
  if (p.jail) {
    if (dbl) { p.jail = 0; note.push('— dobel, bebas!') }
    else if (p.jail >= 3) { p.jail = 0; cash(r, i, -50); note.push('— bayar $50, bebas') }
    else { p.jail++; walk = false; note.push('— masih di penjara') }
    r.doubles = 0
  } else r.doubles = dbl ? r.doubles + 1 : 0
  if (r.doubles >= 3) { jail(r, i); note.push('— dobel 3x, masuk penjara!') }
  else if (walk) { move(r, i, (p.pos + a + b) % 40, true); land(r, i, a + b, note) }
  r.event.text = note.join(' ')
  g.say(r, (auto ? '⏱️ ' : '') + r.event.text)
  g.touch(r)
  settle(r, i, g)
  if (r.phase === 'roll') finish(r, i, g)
}
function decide(r, g, buy) {
  const i = r.turn, p = r.players[i], k = p.pos, t = TILES[k]
  event(r, i)
  if (buy && !r.own[k] && p.money >= t[2]) {
    cash(r, i, -t[2]); r.own[k] = [i, 0]; r.event.fx = 'buy'; r.event.text = `${p.name} membeli ${t[1]}`
  } else r.event.text = `${p.name} melewati ${t[1]}`
  g.say(r, r.event.text)
  r.phase = 'roll'; g.touch(r)
  finish(r, i, g)
}
const canBuild = (r, i, k) => TILES[k]?.[0] === 'p' && r.own[k]?.[0] === i && r.own[k][1] < 5 && fullSet(r, i, TILES[k][3]) && r.players[i].money >= houseCost(TILES[k])
function build(r, i, k, g) {
  if (!canBuild(r, i, k)) return
  event(r, i); cash(r, i, -houseCost(TILES[k])); r.own[k][1]++
  r.event.fx = 'build'; r.event.text = `${r.players[i].name} membangun ${r.own[k][1] === 5 ? 'hotel' : 'rumah'} di ${TILES[k][1]}`
  g.say(r, '' + r.event.text); g.bump(r)
}
const late = (r, now) => now - r.at > (r.players[r.turn].n === 'bot' ? BOT_DELAY : TURN_MS)
export default {
  max: 4,
  score: (r, i) => worth(r, i), // harta terbanyak = peringkat lebih tinggi
  setup: (r) => Object.assign(r, { turn: 0, doubles: 0, round: 1, phase: 'roll', own: {}, event: null }),
  autoStart: (r) => r.mode === 'bot' || r.players.length >= 4 || (!!r.invite && r.players.length > 1),
  leave: (r, i, why, g) => remove(r, i, why, g),
  action(r, i, a, g) {
    if (r.players[i].out) return
    if (a.type === 'start' && i === 0 && r.status === 'waiting' && r.players.length > 1) return g.begin(r)
    if (r.status !== 'playing' || r.turn !== i) return
    if (a.type === 'roll' && r.phase === 'roll' && Date.now() - r.at > 1500) roll(r, g)
    else if ((a.type === 'buy' || a.type === 'skip') && r.phase === 'buy') { r.players[i].afk = 0; decide(r, g, a.type === 'buy') }
    else if (a.type === 'roll' && r.phase === 'card') { r.players[i].afk = 0; useCard(r, g) }
    else if (a.type === 'draw' && r.phase === 'roll') bail(r, g)
    else if (a.type === 'build' && r.phase === 'roll') build(r, i, a.at, g)
  },
  due: (r, now) => r.status === 'playing' && late(r, now),
  advance(r, g) {
    const i = r.turn, p = r.players[i], bot = p.n === 'bot'
    // pemain dibuat lengkap di sini supaya kursi lama tanpa data tetap aman
    if (r.phase === 'card') return useCard(r, g)
    if (r.phase === 'buy') return decide(r, g, bot && p.money - TILES[p.pos][2] >= 150)
    if (bot) { const k = Object.keys(r.own).map(Number).find((x) => canBuild(r, i, x) && p.money > houseCost(TILES[x]) + 300); if (k !== undefined) build(r, i, k, g) }
    roll(r, g, !bot)
  },
  view(r) {
    r.players.forEach((p) => { p.money ??= 1500; p.pos ??= 0 })
    return { turn: r.turn, max: 4, phase: r.phase, round: r.round, maxRound: MAX_ROUND, own: r.own, card: r.card || null, tiles: TILES, event: r.event, players: r.players.map((p) => ({ name: p.name, pos: p.pos, money: p.money, jail: !!p.jail, free: p.free || 0, out: !!p.out })) }
  },
  you: (i) => (i < 0 ? null : i),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.turn === i ? 2500 : 900),
  begin: (r) => r.players.forEach((p) => Object.assign(p, { money: 1500, pos: 0, jail: 0, free: 0 }))
}
