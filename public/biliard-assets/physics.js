// DIBUAT OTOMATIS dari lib/games/billiard-physics.js oleh sync-biliard.mjs — jangan diedit di sini.
window.BilliardPhysics = (() => {
'use strict'
// Fisika biliard 8-ball. SATU sumber untuk server (otoritatif) dan browser (animasi ulang tembakan).
// Salinan untuk browser dibuat otomatis:  node sync-biliard.mjs  →  public/biliard-assets/physics.js
// Aturan penting supaya hasil di browser sama dengan di server:
//  - langkah waktu tetap (DT), hanya + - * / dan sqrt (tanpa sin / cos / pow), urutan perhitungan selalu sama
//  - browser memutar ulang hanya untuk animasi; setelah selesai, posisi akhir dari server yang dipakai
const W = 1800 // panjang permukaan kain
const H = 900 // lebar permukaan kain
const R = 20 // jari-jari bola
const DT = 1 / 240
const MAXV = 3400 // kecepatan maksimum bola putih (satuan / detik)
const FRIC_A = 150, FRIC_B = 0.35 // perlambatan = A + B * kecepatan
const STOP = 5 // di bawah ini bola dianggap diam
const E_BALL = 0.96, E_RAIL = 0.8
const MAX_STEPS = 240 * 40 // tembakan paling lama 40 detik

// 0 kiri-atas, 1 tengah-atas, 2 kanan-atas, 3 kiri-bawah, 4 tengah-bawah, 5 kanan-bawah
const POCKETS = [
  { x: 0, y: 0, r: 46 }, { x: W / 2, y: -6, r: 42 }, { x: W, y: 0, r: 46 },
  { x: 0, y: H, r: 46 }, { x: W / 2, y: H + 6, r: 42 }, { x: W, y: H, r: 46 }
]
const HEAD = { x: W * 0.25, y: H / 2 }
const FOOT = { x: W * 0.75, y: H / 2 }

/** kelompok bola: 's' = bulat (1-7), 't' = belang (9-15), '8' = hitam, 'c' = putih */
const groupOf = (i) => (i === 0 ? 'c' : i === 8 ? '8' : i < 8 ? 's' : 't')

/** pos = 16 entri [x, y, ada(1/0)]; indeks 0 = bola putih */
function makeWorld(pos) {
  return {
    t: 0, steps: 0, ev: [], first: -1, railAfter: false, potted: [],
    cue: { ts: 0, ss: 0, spent: false },
    balls: pos.map(([x, y, on], i) => ({ i, x, y, vx: 0, vy: 0, on: !!on }))
  }
}

/** pukulan: dir = arah (tidak perlu satuan), power 0..1, sx = spin samping (+ kanan), sy = spin atas/bawah (+ atas / follow) */
function strike(w, shot) {
  const c = w.balls[0]
  const len = Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy) || 1
  const p = Math.min(1, Math.max(0, shot.power))
  const v = 110 + (MAXV - 110) * (p * Math.sqrt(p)) // daya naik halus, pelan tetap bisa dikontrol
  c.vx = (shot.dx / len) * v
  c.vy = (shot.dy / len) * v
  w.cue.ts = Math.min(1, Math.max(-1, shot.sy || 0))
  w.cue.ss = Math.min(1, Math.max(-1, shot.sx || 0))
  w.cue.spent = false
}

/** satu langkah waktu. true selama masih ada bola bergerak */
function step(w) {
  const B = w.balls
  let moving = false
  w.t += DT; w.steps++
  // gerak + gesekan
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    let sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
    if (sp > 0) {
      const dec = (FRIC_A + FRIC_B * sp) * DT
      if (sp <= dec + STOP) { b.vx = 0; b.vy = 0; sp = 0 } else { const k = (sp - dec) / sp; b.vx *= k; b.vy *= k }
    }
    if (sp > 0) { b.x += b.vx * DT; b.y += b.vy * DT; moving = true }
  }
  if (w.cue.ts !== 0) w.cue.ts *= 1 - 0.5 * DT
  // lubang
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    for (let k = 0; k < 6; k++) {
      const p = POCKETS[k], dx = b.x - p.x, dy = b.y - p.y
      if (dx * dx + dy * dy < p.r * p.r) {
        const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
        b.on = false; b.vx = 0; b.vy = 0
        w.potted.push(i)
        w.ev.push({ t: w.t, k: 'pocket', b: i, p: k, v, x: b.x, y: b.y })
        break
      }
    }
  }
  // bola × bola
  const D2 = 4 * R * R
  for (let i = 0; i < 15; i++) {
    const a = B[i]
    if (!a.on) continue
    for (let j = i + 1; j < 16; j++) {
      const b = B[j]
      if (!b.on) continue
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy
      if (d2 >= D2 || d2 === 0) continue
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (2 * R - d) / 2
      a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      if (vn >= 0) continue
      const cvx = a.vx, cvy = a.vy // kecepatan sebelum tumbukan (untuk follow / draw)
      const j2 = (-(1 + E_BALL) * vn) / 2
      a.vx -= j2 * nx; a.vy -= j2 * ny; b.vx += j2 * nx; b.vy += j2 * ny
      w.ev.push({ t: w.t, k: 'ball', a: i, b: j, v: -vn, x: a.x + nx * R, y: a.y + ny * R })
      if (i === 0 && w.first < 0) w.first = j
      if (i === 0 && !w.cue.spent) { // follow (spin atas) mendorong bola putih maju, draw (spin bawah) menariknya mundur
        a.vx += cvx * w.cue.ts * 0.5; a.vy += cvy * w.cue.ts * 0.5
        w.cue.spent = true; w.cue.ts = 0
      }
    }
  }
  // bola × bantalan
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    let nx = 0, ny = 0, vn = 0
    if (b.x < R) { b.x = R; if (b.vx < 0) { vn = -b.vx; b.vx = vn * E_RAIL; nx = 1 } }
    else if (b.x > W - R) { b.x = W - R; if (b.vx > 0) { vn = b.vx; b.vx = -vn * E_RAIL; nx = -1 } }
    if (b.y < R) { b.y = R; if (b.vy < 0) { vn = -b.vy; b.vy = vn * E_RAIL; ny = 1 } }
    else if (b.y > H - R) { b.y = H - R; if (b.vy > 0) { vn = b.vy; b.vy = -vn * E_RAIL; ny = -1 } }
    if (vn > 0) {
      if (i === 0 && w.cue.ss !== 0) { // spin samping membelokkan bola putih setelah kena bantalan
        const k = w.cue.ss * vn * 0.18
        b.vx += ny * k; b.vy += -nx * k
        w.cue.ss *= 0.55
      }
      if (w.first >= 0) w.railAfter = true
      w.ev.push({ t: w.t, k: 'rail', b: i, v: vn, x: b.x, y: b.y })
    }
  }
  return moving
}

/** jalankan seluruh tembakan sampai semua bola diam */
function runShot(pos, shot) {
  const w = makeWorld(pos)
  strike(w, shot)
  while (w.steps < MAX_STEPS && step(w));
  for (const b of w.balls) { b.vx = 0; b.vy = 0 }
  return {
    w, dur: w.t, first: w.first, railAfter: w.railAfter, potted: w.potted.slice(), ev: w.ev,
    pos: w.balls.map((b) => [Math.round(b.x * 100) / 100, Math.round(b.y * 100) / 100, b.on ? 1 : 0])
  }
}

/** susunan awal: segitiga di titik kaki, bola putih di titik kepala. rnd(n) = bilangan acak bulat 0..n-1 */
function rack(rnd) {
  const pos = new Array(16)
  const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15]
  const pick = (a) => a.splice(rnd(a.length), 1)[0]
  const slot = {} // "baris,urutan" → nomor bola
  slot['2,1'] = 8
  const cornerA = rnd(2) ? solids : stripes, cornerB = cornerA === solids ? stripes : solids
  slot['4,0'] = pick(cornerA); slot['4,4'] = pick(cornerB)
  const rest = [...solids, ...stripes]
  for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) if (!slot[r + ',' + k]) slot[r + ',' + k] = rest.splice(rnd(rest.length), 1)[0]
  const dx = Math.sqrt(3) * R + 0.05, dy = 2 * R + 0.05
  for (let r = 0; r < 5; r++) for (let k = 0; k <= r; k++) pos[slot[r + ',' + k]] = [FOOT.x + r * dx, FOOT.y + (k - r / 2) * dy, 1]
  pos[0] = [HEAD.x, HEAD.y, 1]
  return pos
}

/** titik terdekat dari (x, y) yang bebas dari bola lain (untuk menaruh kembali bola 8 / bola putih) */
function freeSpot(pos, x, y, skip = -1) {
  const ok = (px, py) => px >= R && px <= W - R && py >= R && py <= H - R && pos.every((b, i) => i === skip || !b[2] || (b[0] - px) ** 2 + (b[1] - py) ** 2 >= (2 * R + 1) ** 2)
  if (ok(x, y)) return [x, y]
  for (let d = 4; d < 900; d += 4) for (let a = 0; a < 16; a++) {
    const px = x + d * COS16[a], py = y + d * SIN16[a]
    if (ok(px, py)) return [px, py]
  }
  return [x, y]
}
const COS16 = [1, 0.9239, 0.7071, 0.3827, 0, -0.3827, -0.7071, -0.9239, -1, -0.9239, -0.7071, -0.3827, 0, 0.3827, 0.7071, 0.9239]
const SIN16 = [0, 0.3827, 0.7071, 0.9239, 1, 0.9239, 0.7071, 0.3827, 0, -0.3827, -0.7071, -0.9239, -1, -0.9239, -0.7071, -0.3827]

return { W, H, R, DT, MAXV, MAX_STEPS, POCKETS, HEAD, FOOT, groupOf, makeWorld, strike, step, runShot, rack, freeSpot }
})()
