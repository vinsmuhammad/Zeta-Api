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

// ---------- lubang (geometri meja 9 kaki: 1 satuan = 1/18 inci, bola 2,2") ----------
// Mulut lubang sudut ±4,6" (≈ 2,1 diameter bola), mulut lubang samping ±4,9" (≈ 2,2 diameter bola).
// Mulut dibatasi dua "bibir" (ujung bantalan, TIPS). Bola hanya jatuh kalau pusatnya masuk ke lubang (lingkaran r di pusat x,y):
//  - melewati bibir dengan sudut/posisi yang tidak pas = membentur bibir lalu terpental (bisa keluar lagi)
//  - makin kencang bola, makin sempit bagian tengah yang bisa menjatuhkannya (bola kencang yang tidak pas terpental dari dinding belakang lubang)
//  - bola yang pelan dan berhenti di mulut lubang jatuh sendiri
const TC = 56, TS = 42 // jarak ujung bantalan: dari sudut (lubang sudut), dari tengah meja (lubang samping)
const TIP_R = 4, E_TIP = 0.7, E_BACK = 0.85, CAVITY_DRAG = 4
const VFAST = 2400, VSLOW = 500, FAST_SHRINK = 0.72 // r efektif menyusut sampai 28% untuk bola sangat kencang

// 0 kiri-atas, 1 tengah-atas, 2 kanan-atas, 3 kiri-bawah, 4 tengah-bawah, 5 kanan-bawah
// x,y,r = lubang (pusat & jari-jari tempat bola jatuh), rm = batas "jatuh sendiri" saat berhenti, rb = dinding belakang, ax,ay = titik bidik bot (tengah mulut)
const POCKETS = [
  { x: -6, y: -6, r: 32, rm: 48, rb: 60, ax: TC / 2, ay: TC / 2 },
  { x: W / 2, y: -8, r: 28, rm: 42, rb: 52, ax: W / 2, ay: 0 },
  { x: W + 6, y: -6, r: 32, rm: 48, rb: 60, ax: W - TC / 2, ay: TC / 2 },
  { x: -6, y: H + 6, r: 32, rm: 48, rb: 60, ax: TC / 2, ay: H - TC / 2 },
  { x: W / 2, y: H + 8, r: 28, rm: 42, rb: 52, ax: W / 2, ay: H },
  { x: W + 6, y: H + 6, r: 32, rm: 48, rb: 60, ax: W - TC / 2, ay: H - TC / 2 }
]
/** ujung bantalan (bibir lubang): [x, y] */
const TIPS = [
  [TC, 0], [0, TC], [W / 2 - TS, 0], [W / 2 + TS, 0], [W - TC, 0], [W, TC],
  [0, H - TC], [TC, H], [W / 2 - TS, H], [W / 2 + TS, H], [W, H - TC], [W - TC, H]
]
const TIPR = TIP_R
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
  const B = w.balls, stopped = w.stopped || (w.stopped = new Array(16).fill(0))
  let moving = false
  w.t += DT; w.steps++
  // gerak + gesekan
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    let sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
    stopped[i] = 0
    if (sp > 0) {
      const dec = (FRIC_A + FRIC_B * sp) * DT * (b.x < 0 || b.x > W || b.y < 0 || b.y > H ? CAVITY_DRAG : 1)
      if (sp <= dec + STOP) { b.vx = 0; b.vy = 0; sp = 0; stopped[i] = 1 } else { const k = (sp - dec) / sp; b.vx *= k; b.vy *= k }
    }
    if (sp > 0) { b.x += b.vx * DT; b.y += b.vy * DT; moving = true }
  }
  if (w.cue.ts !== 0) w.cue.ts *= 1 - 0.5 * DT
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
  // bibir lubang (ujung bantalan): bola membentur lalu terpental
  const TD = R + TIP_R, TD2 = TD * TD
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    for (let k = 0; k < 12; k++) {
      const tx = TIPS[k][0], ty = TIPS[k][1], dx = b.x - tx, dy = b.y - ty, d2 = dx * dx + dy * dy
      if (d2 >= TD2 || d2 === 0) continue
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d
      b.x = tx + nx * TD; b.y = ty + ny * TD
      const vn = b.vx * nx + b.vy * ny
      if (vn < 0) {
        b.vx -= (1 + E_TIP) * vn * nx; b.vy -= (1 + E_TIP) * vn * ny
        const tn = b.vx * -ny + b.vy * nx // gesekan di bibir karet: gerak menyamping ikut berkurang
        b.vx -= tn * -ny * 0.06; b.vy -= tn * nx * 0.06
        if (w.first >= 0) w.railAfter = true
        w.ev.push({ t: w.t, k: 'rail', b: i, v: -vn, x: b.x, y: b.y })
      }
    }
  }
  // bola × bantalan (bantalan terputus di mulut lubang: ujungnya adalah bibir di atas)
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    let nx = 0, ny = 0, vn = 0
    const midTop = b.x >= TC && b.x <= W - TC && (b.x <= W / 2 - TS || b.x >= W / 2 + TS) // ada bantalan di atas / bawah pada x ini
    const midSide = b.y >= TC && b.y <= H - TC // ada bantalan di kiri / kanan pada y ini
    if (midSide && b.x < R) { b.x = R; if (b.vx < 0) { vn = -b.vx; b.vx = vn * E_RAIL; nx = 1 } }
    else if (midSide && b.x > W - R) { b.x = W - R; if (b.vx > 0) { vn = b.vx; b.vx = -vn * E_RAIL; nx = -1 } }
    if (midTop && b.y < R) { b.y = R; if (b.vy < 0) { vn = -b.vy; b.vy = vn * E_RAIL; ny = 1 } }
    else if (midTop && b.y > H - R) { b.y = H - R; if (b.vy > 0) { vn = b.vy; b.vy = -vn * E_RAIL; ny = -1 } }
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
  // lubang: jatuh kalau pusat bola masuk lingkaran lubang (menyempit untuk bola kencang); selain itu bola yang sudah lewat bantalan
  // membentur dinding belakang lubang dan terpental, bola pelan yang berhenti di mulut lubang jatuh sendiri
  for (let i = 0; i < 16; i++) {
    const b = B[i]
    if (!b.on) continue
    const out = b.x < 0 || b.x > W || b.y < 0 || b.y > H
    const near = b.x < 60 || b.x > W - 60 || b.y < 60 || b.y > H - 60
    if (!near) continue
    if (out && stopped[i]) { // berhenti di rongga lubang (sudah lewat bantalan) = jatuh ke lubang terdekat
      let bk = 0, bd = Infinity
      for (let k = 0; k < 6; k++) { const dx = b.x - POCKETS[k].x, dy = b.y - POCKETS[k].y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; bk = k } }
      b.on = false; b.vx = 0; b.vy = 0
      w.potted.push(i)
      w.ev.push({ t: w.t, k: 'pocket', b: i, p: bk, v: 0, x: b.x, y: b.y })
      continue
    }
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
    const fast = v <= VSLOW ? 0 : v >= VFAST ? 1 : (v - VSLOW) / (VFAST - VSLOW)
    for (let k = 0; k < 6; k++) {
      const p = POCKETS[k], dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy
      const re = p.r * (1 - FAST_SHRINK * fast), rm = p.rm
      if (d2 < re * re || (stopped[i] && d2 < rm * rm)) {
        b.on = false; b.vx = 0; b.vy = 0
        w.potted.push(i)
        w.ev.push({ t: w.t, k: 'pocket', b: i, p: k, v, x: b.x, y: b.y })
        break
      }
      if (out && d2 > p.rb * p.rb && d2 < (p.rb + 90) * (p.rb + 90)) { // dinding belakang lubang
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vo = b.vx * nx + b.vy * ny
        b.x = p.x + nx * p.rb; b.y = p.y + ny * p.rb
        if (vo > 0) {
          b.vx -= (1 + E_BACK) * vo * nx; b.vy -= (1 + E_BACK) * vo * ny
          if (w.first >= 0) w.railAfter = true
          w.ev.push({ t: w.t, k: 'rail', b: i, v: vo, x: b.x, y: b.y })
        }
        break
      }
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
  const ok = (px, py) => px >= R && px <= W - R && py >= R && py <= H - R && POCKETS.every((p) => (px - p.x) ** 2 + (py - p.y) ** 2 >= (p.rm + 2) ** 2) && pos.every((b, i) => i === skip || !b[2] || (b[0] - px) ** 2 + (b[1] - py) ** 2 >= (2 * R + 1) ** 2)
  if (ok(x, y)) return [x, y]
  for (let d = 4; d < 900; d += 4) for (let a = 0; a < 16; a++) {
    const px = x + d * COS16[a], py = y + d * SIN16[a]
    if (ok(px, py)) return [px, py]
  }
  return [x, y]
}
const COS16 = [1, 0.9239, 0.7071, 0.3827, 0, -0.3827, -0.7071, -0.9239, -1, -0.9239, -0.7071, -0.3827, 0, 0.3827, 0.7071, 0.9239]
const SIN16 = [0, 0.3827, 0.7071, 0.9239, 1, 0.9239, 0.7071, 0.3827, 0, -0.3827, -0.7071, -0.9239, -1, -0.9239, -0.7071, -0.3827]

return { W, H, R, DT, MAXV, MAX_STEPS, POCKETS, TIPS, TIPR, HEAD, FOOT, groupOf, makeWorld, strike, step, runShot, rack, freeSpot }
})()
