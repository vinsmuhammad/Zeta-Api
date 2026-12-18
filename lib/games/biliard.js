// Biliard 8-ball untuk 2 pemain (atau lawan bot). Server yang memegang fisika & aturan; browser hanya mengirim "tembakan"
// (arah, daya, spin) lalu memutar ulang animasinya. Pola sama dengan game lain di rooms.js.
import crypto from 'node:crypto'
import * as P from './billiard-physics.js'
import { LIMITS } from '../limits.js'

const TURN_MS = 90_000, BOT_WAIT_MS = 1500, MAX_AFK = 3
export const LEVELS = { mudah: { n: 3, noise: 0.1, ms: 150, slip: 0.5 }, sedang: { n: 8, noise: 0.03, ms: 600, slip: 0.15 }, susah: { n: 30, noise: 0.007, ms: 1400, slip: 0 } }
let thinking = 0
const rnd = (n) => crypto.randomInt(n)
const other = (i) => 1 - i
const round2 = (v) => Math.round(v * 100) / 100
const GNAME = { s: 'bulat', t: 'belang' }

const cleared = (balls, grp) => { for (let k = 1; k < 16; k++) if (k !== 8 && balls[k][2] && P.groupOf(k) === grp) return false; return true }

/**
 * Menilai satu tembakan (murni, tanpa mengubah apa pun). ctx = { pre, grp, brk, i }, sim = hasil P.runShot.
 * Aturan: bola putih masuk / tidak kena apa pun / kena bola yang salah lebih dulu / tidak ada yang menyentuh bantalan = foul (lawan boleh
 * menaruh bola putih di mana saja). Meja terbuka sampai ada bola masuk secara sah. Bola 8 masuk terlalu cepat atau saat foul = kalah.
 */
export function judge({ pre, grp, brk, i }, sim) {
  const me = grp[i], potted = sim.potted.filter((b) => b !== 0), scratch = !sim.pos[0][2], clear = me ? cleared(pre, me) : false
  let foul = ''
  if (scratch) foul = 'bola putih masuk lubang'
  else if (sim.first < 0) foul = 'bola putih tidak mengenai bola apa pun'
  else {
    const g = P.groupOf(sim.first), legal = me ? (clear ? g === '8' : g === me) : g !== '8'
    if (!legal) foul = me ? (clear ? 'bola 8 harus dikenai lebih dulu' : g === '8' ? 'bola 8 belum boleh dikenai' : 'mengenai bola lawan lebih dulu') : 'bola 8 tidak boleh dikenai lebih dulu'
    else if (!potted.length && !sim.railAfter) foul = 'tidak ada bola yang menyentuh bantalan'
  }
  let win = null, why = '', respot8 = false
  if (potted.includes(8)) {
    if (brk) respot8 = true
    else if (!foul && clear) { win = i; why = 'memasukkan bola 8' }
    else { win = other(i); why = foul ? 'bola 8 masuk saat foul' : 'bola 8 masuk sebelum waktunya' }
  }
  let assign = null
  if (!me && !foul && !brk) { const f = potted.find((b) => b !== 8); if (f) assign = P.groupOf(f) }
  const mine = assign || me
  const own = potted.filter((b) => b !== 8 && (brk || !mine || P.groupOf(b) === mine))
  const again = !foul && win === null && (own.length > 0 || respot8)
  return { foul, win, why, assign, again, respot8, potted, own, scratch }
}

function setBalls(r, sim, j) {
  r.balls = sim.pos
  if (!r.balls[0][2]) { const [x, y] = P.freeSpot(r.balls, P.HEAD.x, P.HEAD.y, 0); r.balls[0] = [round2(x), round2(y), 1] } // diletakkan lagi lewat "bola di tangan"
  if (j.respot8) { const [x, y] = P.freeSpot(r.balls, P.FOOT.x, P.FOOT.y, 8); r.balls[8] = [round2(x), round2(y), 1] }
}

/** satu tembakan yang sudah lolos validasi. cue = [x, y] kalau bola putih ditaruh dulu (bola di tangan) */
function fire(r, i, s, cue, g) {
  const pre = r.balls.map((b) => b.slice())
  if (cue) pre[0] = [round2(cue[0]), round2(cue[1]), 1]
  const sim = P.runShot(pre, s), j = judge({ pre, grp: r.grp, brk: r.brk, i }, sim), me = r.players[i], opp = r.players[other(i)]
  r.seq = (r.seq || 0) + 1
  r.shot = { seq: r.seq, by: i, pre, dx: s.dx, dy: s.dy, power: s.power, sx: s.sx, sy: s.sy, dur: Math.round(sim.dur * 100) / 100, foul: j.foul }
  setBalls(r, sim, j)
  if (j.assign) {
    r.grp[i] = j.assign; r.grp[other(i)] = j.assign === 's' ? 't' : 's'
    g.say(r, `🎯 ${me.name} mendapat bola ${GNAME[j.assign]}, ${opp.name} bola ${GNAME[r.grp[other(i)]]}.`)
  }
  if (j.potted.length) g.say(r, `🎱 ${me.name} memasukkan ${j.potted.map((b) => (b === 8 ? 'bola 8' : b)).join(', ')}.`)
  if (j.respot8) g.say(r, '🎱 Bola 8 masuk saat break — dikembalikan ke meja.')
  r.brk = false
  me.afk = 0
  if (j.win !== null) {
    r.hand = false
    const w = r.players[j.win]
    return g.end(r, { winner: j.win, name: w.name, text: `${w.name} menang — ${j.win === i ? '' : `${me.name} `}${j.why}` })
  }
  if (j.foul) g.say(r, `⚠️ Foul: ${j.foul}. ${opp.name} boleh menaruh bola putih di mana saja.`)
  r.hand = !!j.foul
  r.turn = j.again ? i : other(i)
  g.touch(r)
}

// ---------- masukan dari browser ----------
const num = (v, lo, hi, d = 0) => { const n = typeof v === 'number' ? v : Number.NaN; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }
function clean(raw) {
  if (!raw || typeof raw !== 'object') return null
  let dx = num(raw.dx, -1e4, 1e4), dy = num(raw.dy, -1e4, 1e4)
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len < 1e-6) return null
  dx /= len; dy /= len
  let sx = num(raw.sx, -1, 1), sy = num(raw.sy, -1, 1)
  const sl = Math.sqrt(sx * sx + sy * sy)
  if (sl > 0.85) { sx = (sx / sl) * 0.85; sy = (sy / sl) * 0.85 } // titik pukul di dalam lingkaran (tidak meleset)
  return { dx, dy, power: num(raw.power, 0.02, 1, 0.5), sx, sy, cx: raw.cx, cy: raw.cy }
}
function spotOk(balls, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < P.R || x > P.W - P.R || y < P.R || y > P.H - P.R) return false
  if (!P.POCKETS.every((p) => (x - p.x) ** 2 + (y - p.y) ** 2 >= (p.rm + 1) ** 2)) return false // bola putih tidak boleh ditaruh di mulut lubang
  return balls.every((b, i) => i === 0 || !b[2] || (b[0] - x) ** 2 + (b[1] - y) ** 2 >= (2 * P.R) ** 2)
}

// ---------- bot ----------
const gauss = () => (rnd(1000) + rnd(1000) + rnd(1000) - 1500) / 866
const segDist = (px, py, ax, ay, bx, by) => {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0
  return Math.sqrt((px - ax - vx * t) ** 2 + (py - ay - vy * t) ** 2)
}
// jarak tempuh bola di bawah gesekan (kebalikan dari fisika): dipakai bot untuk memilih daya
const travel = (v) => (v - (150 / 0.35) * Math.log((150 + 0.35 * v) / 150)) / 0.35
function powerFor(dist) {
  let lo = 120, hi = P.MAXV
  for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (travel(m) < dist) lo = m; else hi = m }
  return Math.min(1, Math.max(0.05, (((lo + hi) / 2 - 110) / (P.MAXV - 110)) ** (2 / 3)))
}
function targetsOf(balls, me) {
  const out = []
  const clear = me ? cleared(balls, me) : false
  for (let k = 1; k < 16; k++) {
    if (!balls[k][2]) continue
    if (me ? (clear ? k === 8 : k !== 8 && P.groupOf(k) === me) : k !== 8) out.push(k)
  }
  return out
}
function botShot(r, i) {
  const cfg = LEVELS[r.level] || LEVELS.sedang, t0 = Date.now(), budget = Math.min(cfg.ms, LIMITS.aiMs), balls = r.balls
  const ctx = (pre) => ({ pre, grp: r.grp, brk: r.brk, i })
  const cands = []
  const tryCue = (tx, ty, ux, uy) => { // tempat menaruh bola putih (bola di tangan): di belakang bola bayangan, sejajar arah ke lubang
    for (const d of [300, 220, 420, 160]) { const x = tx - ux * d, y = ty - uy * d; if (spotOk(balls, x, y)) return [x, y] }
    return null
  }
  if (r.brk) {
    for (let k = 0; k < cfg.n; k++) cands.push({ dx: P.FOOT.x - P.HEAD.x, dy: gauss() * 16, power: 0.88 + rnd(12) / 100, sx: 0, sy: 0, h: 0 })
  } else {
    const cue = balls[0]
    for (const t of targetsOf(balls, r.grp[i])) {
      const [bx, by] = balls[t]
      for (const p of P.POCKETS) {
        const px = p.ax, py = p.ay // tengah mulut lubang (di antara dua bibir bantalan)
        const ex = px - bx, ey = py - by, el = Math.sqrt(ex * ex + ey * ey), ux = ex / el, uy = ey / el
        const gx = bx - ux * 2 * P.R, gy = by - uy * 2 * P.R
        if (gx < P.R || gx > P.W - P.R || gy < P.R || gy > P.H - P.R) continue
        let at = null
        if (r.hand) { at = tryCue(gx, gy, ux, uy); if (!at) continue } else at = [cue[0], cue[1]]
        const ax = gx - at[0], ay = gy - at[1], al = Math.sqrt(ax * ax + ay * ay)
        if (al < 4) continue
        const cut = (ax * ux + ay * uy) / al
        if (cut < 0.2) continue
        let blocked = false
        for (let k = 1; k < 16 && !blocked; k++) {
          if (k === t || !balls[k][2]) continue
          if (segDist(balls[k][0], balls[k][1], at[0], at[1], gx, gy) < 2 * P.R * 0.97 || segDist(balls[k][0], balls[k][1], bx, by, px, py) < 2 * P.R * 0.97) blocked = true
        }
        if (blocked) continue
        cands.push({ dx: ax / al, dy: ay / al, power: powerFor(al + el * 1.5 + 140) * (0.9 + 0.1 * cut), sx: 0, sy: 0, at: r.hand ? at : null, h: al * 0.4 + el * 0.6 - cut * 300 })
      }
    }
    cands.sort((a, b) => a.h - b.h)
    if (!cands.length) { // tidak ada tembakan bersih: sodok bola terdekat yang sah
      const ts = targetsOf(balls, r.grp[i]).length ? targetsOf(balls, r.grp[i]) : [1]
      const at = r.hand ? [P.HEAD.x, P.HEAD.y] : [balls[0][0], balls[0][1]]
      for (let k = 0; k < Math.max(4, cfg.n >> 1); k++) {
        const t = balls[ts[rnd(ts.length)]] || balls[1]
        cands.push({ dx: t[0] - at[0], dy: t[1] - at[1], power: 0.35 + rnd(40) / 100, sx: 0, sy: 0, at: r.hand ? at : null, h: 0 })
      }
    }
  }
  let best = null, bestScore = -Infinity, done = 0
  const evalShot = (c) => {
    const l = Math.sqrt(c.dx * c.dx + c.dy * c.dy), e = gauss() * cfg.noise, co = Math.cos(e), si = Math.sin(e)
    const dx = (c.dx / l) * co - (c.dy / l) * si, dy = (c.dx / l) * si + (c.dy / l) * co
    const shot = { dx, dy, power: Math.min(1, Math.max(0.05, c.power * (1 + gauss() * cfg.noise * 2))), sx: c.sx, sy: c.sy }
    const pre = balls.map((b) => b.slice())
    if (c.at) pre[0] = [c.at[0], c.at[1], 1]
    const sim = P.runShot(pre, shot), j = judge(ctx(pre), sim)
    let s = 0
    if (j.win === i) s = 1e6
    else if (j.win !== null) s = -1e6
    else {
      const mine = j.assign || r.grp[i]
      for (const b of j.potted) s += b === 8 ? 0 : !mine || P.groupOf(b) === mine ? 400 : -150
      if (j.foul) s -= 700
      if (j.again) s += 250
      s += Math.random() * 20
    }
    if (s > bestScore) { bestScore = s; best = { shot, cue: c.at, c } }
    done++
    return s
  }
  const scored = []
  for (const c of cands.slice(0, cfg.n)) { scored.push([evalShot(c), c]); if (Date.now() - t0 > budget) break }
  if (cfg.noise <= 0.007 && !r.brk) { // level susah: coba spin atas / bawah pada beberapa pilihan terbaik
    scored.sort((a, b) => b[0] - a[0])
    for (const [, c] of scored.slice(0, 3)) for (const sy of [-0.5, 0.5]) { if (Date.now() - t0 > budget) break; evalShot({ ...c, sy }) }
  }
  if (!best || Math.random() < cfg.slip) { const c = cands[rnd(Math.max(1, cands.length))] || { dx: 1, dy: 0, power: 0.5, sx: 0, sy: 0 }; evalShot(c); if (!best) best = { shot: { dx: c.dx, dy: c.dy, power: c.power, sx: 0, sy: 0 }, cue: c.at } }
  return best
}

// ---------- giliran, keluar ----------
function remove(r, i, why, g) {
  const p = r.players[i]
  g.say(r, `🚪 ${p.name} keluar (${why}).`)
  if (r.status === 'waiting') {
    if (i === 0) return g.end(r, { winner: null, name: '', text: 'ruang dibatalkan pembuatnya' })
    r.players.splice(i, 1)
    return g.touch(r)
  }
  p.out = true
  const w = other(i)
  g.end(r, { winner: w, name: r.players[w].name, text: `${r.players[w].name} menang — ${p.name} ${why}` })
}
const wait = (r) => (r.shot ? r.shot.dur * 1000 : 0) // animasi tembakan terakhir diberi waktu selesai dulu

export default {
  max: 2,
  levels: LEVELS,
  setup: (r) => Object.assign(r, { turn: 0, grp: [null, null], hand: false, brk: true, shot: null, seq: 0, balls: P.rack(rnd) }),
  autoStart: (r) => r.mode === 'bot' || r.players.length >= 2,
  leave: (r, i, why, g) => remove(r, i, why, g),
  action(r, i, a, g) {
    if (r.players[i].out || r.status !== 'playing' || r.turn !== i || a.type !== 'shoot') return
    const s = clean(a.shot)
    if (!s) return
    let cue = null
    if (r.hand) {
      if (!spotOk(r.balls, s.cx, s.cy)) return
      cue = [s.cx, s.cy]
    }
    fire(r, i, s, cue, g)
  },
  due: (r, now) => {
    if (r.status !== 'playing') return false
    const bot = r.players[r.turn].n === 'bot'
    return bot ? thinking < LIMITS.aiParallel && now - r.at >= BOT_WAIT_MS + wait(r) : now - r.at > TURN_MS + wait(r)
  },
  async advance(r, g) {
    const i = r.turn, p = r.players[i]
    if (p.n === 'bot') {
      thinking++
      try { const b = botShot(r, i); fire(r, i, b.shot, b.cue, g) } finally { thinking-- }
      return
    }
    if ((p.afk = (p.afk || 0) + 1) >= MAX_AFK) return remove(r, i, 'terlalu lama tidak bermain', g)
    g.say(r, `⏱️ ${p.name} kehabisan waktu. Giliran dilewati, ${r.players[other(i)].name} boleh menaruh bola putih.`)
    r.turn = other(i); r.hand = true
    g.touch(r)
  },
  view: (r) => ({ turn: r.turn, max: 2, grp: r.grp, hand: r.hand, brk: r.brk, balls: r.balls, shot: r.shot, players: r.players.map((p) => ({ name: p.name, out: !!p.out })) }),
  you: (i) => (i < 0 ? null : i),
  wait: (r, i) => (r.status !== 'playing' ? 2000 : r.turn === i ? 2500 : 900)
}
