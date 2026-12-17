// Aturan catur lengkap tanpa paket tambahan. Papan = array 64 (index 0 = a8). Huruf besar = putih, kecil = hitam.
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const ALL = [...DIAG, ...ORTH]
export const sq = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3))
export const colorOf = (p) => (!p ? '' : p === p.toUpperCase() ? 'w' : 'b')
const at = (i, dx, dy) => { const x = (i % 8) + dx, y = (i >> 3) + dy; return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : y * 8 + x }

export function parse(f = START) {
  const [rows, turn, castle, ep, half, full] = f.split(' ')
  const board = []
  for (const c of rows.replace(/\//g, '')) { if (/\d/.test(c)) for (let i = 0; i < +c; i++) board.push(''); else board.push(c) }
  return { board, turn, castle: castle === '-' ? '' : castle, ep: ep === '-' ? -1 : (8 - +ep[1]) * 8 + 'abcdefgh'.indexOf(ep[0]), half: +half || 0, full: +full || 1 }
}
export function fen(s) {
  const rows = []
  for (let y = 0; y < 8; y++) {
    let r = '', n = 0
    for (let x = 0; x < 8; x++) { const p = s.board[y * 8 + x]; if (!p) n++; else { r += (n || '') + p; n = 0 } }
    rows.push(r + (n || ''))
  }
  return `${rows.join('/')} ${s.turn} ${s.castle || '-'} ${s.ep < 0 ? '-' : sq(s.ep)} ${s.half} ${s.full}`
}
export function attacked(b, i, by) {
  const mine = (j, types) => j >= 0 && b[j] && colorOf(b[j]) === by && types.includes(b[j].toLowerCase())
  const dy = by === 'w' ? 1 : -1
  if (mine(at(i, -1, dy), 'p') || mine(at(i, 1, dy), 'p')) return true
  if (KN.some(([x, y]) => mine(at(i, x, y), 'n')) || ALL.some(([x, y]) => mine(at(i, x, y), 'k'))) return true
  for (const [dirs, types] of [[DIAG, 'bq'], [ORTH, 'rq']]) {
    for (const [x, y] of dirs) {
      let j = at(i, x, y)
      while (j >= 0 && !b[j]) j = at(j, x, y)
      if (mine(j, types)) return true
    }
  }
  return false
}
export const inCheck = (s, color = s.turn) => attacked(s.board, s.board.indexOf(color === 'w' ? 'K' : 'k'), color === 'w' ? 'b' : 'w')

function pseudo(s) {
  const out = [], b = s.board, us = s.turn, them = us === 'w' ? 'b' : 'w'
  for (let i = 0; i < 64; i++) {
    const p = b[i]
    if (!p || colorOf(p) !== us) continue
    const t = p.toLowerCase()
    if (t === 'p') {
      const d = us === 'w' ? -1 : 1, startRow = us === 'w' ? 6 : 1, endRow = us === 'w' ? 0 : 7
      const push = (to, extra) => { if (to >> 3 === endRow) for (const pr of 'qrbn') out.push({ f: i, t: to, pr }); else out.push({ f: i, t: to, ...extra }) }
      const one = at(i, 0, d)
      if (one >= 0 && !b[one]) {
        push(one)
        if (i >> 3 === startRow && !b[at(i, 0, 2 * d)]) out.push({ f: i, t: at(i, 0, 2 * d), dbl: true })
      }
      for (const dx of [-1, 1]) {
        const to = at(i, dx, d)
        if (to < 0) continue
        if (b[to] && colorOf(b[to]) === them) push(to)
        else if (to === s.ep) out.push({ f: i, t: to, ep: true })
      }
      continue
    }
    const slide = t === 'b' || t === 'r' || t === 'q'
    for (const [dx, dy] of t === 'n' ? KN : t === 'b' ? DIAG : t === 'r' ? ORTH : ALL) {
      let to = at(i, dx, dy)
      while (to >= 0) {
        if (colorOf(b[to]) !== us) out.push({ f: i, t: to })
        if (b[to] || !slide) break
        to = at(to, dx, dy)
      }
    }
    if (t === 'k') {
      const home = us === 'w' ? 60 : 4, rook = us === 'w' ? 'R' : 'r'
      if (i !== home || attacked(b, i, them)) continue
      if (s.castle.includes(us === 'w' ? 'K' : 'k') && b[home + 3] === rook && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, them)) out.push({ f: i, t: home + 2, castle: true })
      if (s.castle.includes(us === 'w' ? 'Q' : 'q') && b[home - 4] === rook && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, them)) out.push({ f: i, t: home - 2, castle: true })
    }
  }
  return out
}
const CORNER = { 0: 'q', 7: 'k', 56: 'Q', 63: 'K' }
export function apply(s, m) {
  const b = s.board.slice(), p = b[m.f], cap = b[m.t]
  b[m.t] = m.pr ? (s.turn === 'w' ? m.pr.toUpperCase() : m.pr) : p
  b[m.f] = ''
  if (m.ep) b[m.t + (s.turn === 'w' ? 8 : -8)] = ''
  if (m.castle) { const short = m.t > m.f, from = short ? m.f + 3 : m.f - 4; b[short ? m.f + 1 : m.f - 1] = b[from]; b[from] = '' }
  let castle = s.castle
  if (p === 'K') castle = castle.replace(/[KQ]/g, '')
  if (p === 'k') castle = castle.replace(/[kq]/g, '')
  for (const c of [m.f, m.t]) if (CORNER[c]) castle = castle.replace(CORNER[c], '')
  return { board: b, turn: s.turn === 'w' ? 'b' : 'w', castle, ep: m.dbl ? (m.f + m.t) / 2 : -1, half: p.toLowerCase() === 'p' || cap ? 0 : s.half + 1, full: s.full + (s.turn === 'b' ? 1 : 0) }
}
export const legalMoves = (s) => pseudo(s).filter((m) => !inCheck(apply(s, m), s.turn))
export const uci = (m) => sq(m.f) + sq(m.t) + (m.pr || '')
export const findMove = (s, from, to, promo = 'q') => legalMoves(s).find((m) => sq(m.f) === from && sq(m.t) === to && (!m.pr || m.pr === promo)) || null
export const keyOf = (s) => fen(s).split(' ').slice(0, 4).join(' ')
export function outcome(s, history = []) {
  if (!legalMoves(s).length) return inCheck(s) ? { winner: s.turn === 'w' ? 'b' : 'w', reason: 'skak mat' } : { winner: null, reason: 'pat (stalemate)' }
  if (s.half >= 100) return { winner: null, reason: 'aturan 50 langkah' }
  const k = keyOf(s)
  if (history.filter((x) => x === k).length >= 3) return { winner: null, reason: 'posisi berulang 3 kali' }
  const rest = s.board.map((p, i) => ({ p: p.toLowerCase(), c: ((i % 8) + (i >> 3)) % 2 })).filter((x) => x.p && x.p !== 'k')
  if (!rest.length || (rest.length === 1 && 'bn'.includes(rest[0].p)) || rest.every((x) => x.p === 'b' && x.c === rest[0].c)) return { winner: null, reason: 'materi tidak cukup' }
  return null
}
