import { parse, fen, apply, findMove, legalMoves, uci, outcome, inCheck, keyOf, START } from './chess-engine.js'
import { botMove, LEVELS } from './chess-ai.js'
import { LIMITS } from '../limits.js'
const TURN_MS = 10 * 60_000, BOT_IDLE_MS = 30 * 60_000, BOT_DELAY_MS = 2000 // jeda sebelum bot membalas, supaya animasi langkah pemain selesai dulu
let thinking = 0
const side = (i) => (i === 0 ? 'w' : 'b')
const turn = (r) => (parse(r.fen).turn === 'w' ? 0 : 1)
function play(r, m, g) {
  const s = apply(parse(r.fen), m)
  r.fen = fen(s); r.last = [uci(m).slice(0, 2), uci(m).slice(2, 4)]; r.draw = null
  r.moves = [...r.moves, r.last.join('-') + (m.pr ? '=' + m.pr.toUpperCase() : '')].slice(-60)
  r.history = [...r.history, keyOf(s)].slice(-101)
  g.touch(r)
  const o = outcome(s, r.history)
  if (o) over(r, o.winner === null ? null : o.winner === 'w' ? 0 : 1, o.reason, g)
}
function over(r, i, why, g) {
  const who = i === null ? 'Seri' : `${i ? 'Hitam' : 'Putih'} (${r.players[i].name}) menang`
  g.end(r, { winner: i === null ? null : side(i), text: r.status === 'playing' ? `${who} — ${why}` : why })
}
export default {
  max: 2,
  levels: LEVELS,
  setup: (r) => Object.assign(r, { fen: START, history: [keyOf(parse(START))], moves: [], last: null, draw: null }),
  autoStart: (r) => r.players.length === 2,
  leave(r, i, why, g) { over(r, r.status === 'waiting' ? null : 1 - i, r.status === 'waiting' ? 'ruang dibatalkan pembuatnya' : `${r.players[i].name} ${why}`, g) },
  action(r, i, a, g) {
    if (r.status !== 'playing') return
    if (a.type === 'draw' && r.mode !== 'bot') {
      if (r.draw && r.draw !== side(i)) return over(r, null, 'sepakat seri', g)
      if (!r.draw) { r.draw = side(i); g.say(r, `🤝 ${r.players[i].name} menawarkan seri.`); g.bump(r) }
    }
    if (a.type === 'move' && turn(r) === i) {
      const m = findMove(parse(r.fen), a.from, a.to, a.promo || 'q')
      if (m) play(r, m, g)
    }
  },
  due: (r, now) => r.status === 'playing' && ((r.mode === 'bot' && turn(r) === 1 && now - r.at >= BOT_DELAY_MS && thinking < LIMITS.aiParallel) || now - r.at > (r.mode === 'bot' ? BOT_IDLE_MS : TURN_MS)),
  async advance(r, g) {
    if (Date.now() - r.at > (r.mode === 'bot' ? BOT_IDLE_MS : TURN_MS)) return r.mode === 'bot' ? over(r, null, 'ditinggalkan terlalu lama', g) : over(r, 1 - turn(r), 'waktu pikir habis', g)
    thinking++
    try {
      const m = await botMove(parse(r.fen), r.level, LIMITS.aiMs)
      if (m) play(r, findMove(parse(r.fen), m.slice(0, 2), m.slice(2, 4), m[4]), g)
    } finally { thinking-- }
  },
  view(r) {
    const s = parse(r.fen), [w, b] = r.players
    return { fen: r.fen, turn: s.turn, legal: r.status === 'playing' && !(r.mode === 'bot' && s.turn === 'b') ? legalMoves(s).map(uci) : [], last: r.last, check: inCheck(s), moves: r.moves, draw: r.draw, players: { w: w?.name || null, b: b?.name || null } }
  },
  you: (i) => (i < 0 ? null : side(i)),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.mode === 'bot' && turn(r) === 1 ? 500 : turn(r) === i ? 2500 : 900)
}
