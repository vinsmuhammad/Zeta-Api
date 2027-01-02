// Lawan bot. Berjalan di worker thread supaya bot WhatsApp tidak macet saat "berpikir".
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { parse, fen, legalMoves, apply, inCheck, colorOf, uci } from './chess-engine.js'

export const LEVELS = { mudah: { depth: 1, ms: 300, random: 0.35 }, sedang: { depth: 2, ms: 1000, random: 0 }, susah: { depth: 5, ms: 2500, random: 0 } }
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
function evaluate(s) {
  let score = 0
  for (let i = 0; i < 64; i++) {
    const p = s.board[i]
    if (!p) continue
    const t = p.toLowerCase(), c = colorOf(p), x = i % 8, y = i >> 3
    const center = 7 - (Math.abs(x - 3.5) + Math.abs(y - 3.5))
    let v = VAL[t]
    if (t === 'n' || t === 'b') v += center * 6
    else if (t === 'p') v += (c === 'w' ? 6 - y : y - 1) * 7 + (x > 1 && x < 6 ? center * 3 : 0)
    else if (t === 'q') v += center
    else if (t === 'k') v -= center * 5
    score += c === s.turn ? v : -v
  }
  return score
}
const order = (s, moves) => moves.map((m) => [m, (s.board[m.t] ? 10 * VAL[s.board[m.t].toLowerCase()] - VAL[s.board[m.f].toLowerCase()] : 0) + (m.pr === 'q' ? 800 : 0)]).sort((a, b) => b[1] - a[1]).map((x) => x[0])
const TIMEOUT = Symbol('timeout')
function search(s, depth, alpha, beta, deadline, ply) {
  if (Date.now() > deadline) throw TIMEOUT
  if (depth <= 0) return quiet(s, alpha, beta, 4, deadline)
  const moves = legalMoves(s)
  if (!moves.length) return inCheck(s) ? -100000 + ply : 0
  if (s.half >= 100) return 0
  for (const m of order(s, moves)) {
    const v = -search(apply(s, m), depth - 1, -beta, -alpha, deadline, ply + 1)
    if (v >= beta) return beta
    if (v > alpha) alpha = v
  }
  return alpha
}
function quiet(s, alpha, beta, left, deadline) {
  if (Date.now() > deadline) throw TIMEOUT
  const stand = evaluate(s)
  if (stand >= beta) return beta
  if (stand > alpha) alpha = stand
  if (!left) return alpha
  for (const m of order(s, legalMoves(s).filter((m) => s.board[m.t]))) {
    const v = -quiet(apply(s, m), -beta, -alpha, left - 1, deadline)
    if (v >= beta) return beta
    if (v > alpha) alpha = v
  }
  return alpha
}
export function think(state, level = 'sedang', maxMs = 2500) {
  const cfg = LEVELS[level] || LEVELS.sedang
  let moves = order(state, legalMoves(state).sort(() => Math.random() - 0.5))
  if (!moves.length) return null
  if (Math.random() < cfg.random) return moves[Math.floor(Math.random() * moves.length)]
  const deadline = Date.now() + Math.min(cfg.ms, maxMs)
  let best = moves[0]
  for (let d = 1; d <= cfg.depth; d++) {
    try {
      let alpha = -Infinity, pick = null
      for (const m of moves) {
        const v = -search(apply(state, m), d - 1, -Infinity, -alpha, d === 1 ? Infinity : deadline, 1)
        if (v > alpha) { alpha = v; pick = m }
      }
      best = pick
      moves = [best, ...moves.filter((m) => m !== best)]
    } catch (e) { if (e !== TIMEOUT) throw e; break }
  }
  return best
}
export function botMove(state, level, maxMs) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { chessFen: fen(state), level, maxMs }, resourceLimits: { maxOldGenerationSizeMb: 96 } })
    const t = setTimeout(() => { w.terminate(); reject(new Error('bot terlalu lama berpikir')) }, 20_000)
    w.once('message', (m) => { clearTimeout(t); resolve(m) })
    w.once('error', (e) => { clearTimeout(t); reject(e) })
  })
}
if (!isMainThread && workerData?.chessFen) {
  const m = think(parse(workerData.chessFen), workerData.level, workerData.maxMs)
  parentPort.postMessage(m && uci(m))
}
