// Papan biliard: meja (kayu & kain hijau, senada dengan Catur / Uno), bola 3D yang bergulir sungguhan, tongkat, panduan bidik,
// pemutaran fisika (BilliardPhysics, sama dengan server) dan input sentuh / mouse. Semua digambar sendiri di canvas.
window.BilBoard = (() => {
  'use strict'
  const Ph = window.BilliardPhysics, { W, H, R, DT, POCKETS, TIPS, TIPR, HEAD, FOOT } = Ph
  const F = 70 // lebar bingkai kayu (satuan meja)
  const TAU = Math.PI * 2
  const COL = [null, '#d9a21b', '#3a6ea5', '#b8432f', '#6b4a8a', '#d9772b', '#4f8a46', '#7a2a26', '#1b1b1d']
  const colorOf = (i) => COL[i > 8 ? i - 8 : i]
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const out = (t) => 1 - (1 - t) ** 3
  const back = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2

  let felt, cv, c, fxcv, vertical = false, S = 1, dpr = 1, cssW = 0, cssH = 0, SD = 16, bg = null, seeded = 7
  const hnd = {}
  let world = null, acc = 0, speed = 1, pendingFinal = null, simEnd = null, firstHit = false
  let mode = { aim: false, hand: false }
  let aim = { x: 1, y: 0 }, power = 0, spin = { x: 0, y: 0 }, drag = null, cue = null
  let raf = 0, last = 0, frames = 0, sunk = 0
  const seed = () => { seeded = (seeded * 16807) % 2147483647; return seeded / 2147483647 }

  // ---------- matriks 3×3 (urutan baris) ----------
  const mul = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o }
  const rotZ = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1]
  const rotX = (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)]
  const roll = (ax, ay, a) => { const cs = Math.cos(a), s = Math.sin(a), k = 1 - cs; return [cs + ax * ax * k, ax * ay * k, ay * s, ax * ay * k, cs + ay * ay * k, -ax * s, -ay * s, ax * s, cs] }
  const newBall = (i) => ({ i, x: 0, y: 0, on: false, M: mul(rotZ(Math.random() * TAU), rotX((Math.random() - .5) * (i ? .7 : 3))), sink: null, pop: -1, spr: null, dirty: true, px: null, py: null })
  const balls = Array.from({ length: 16 }, (_, i) => newBall(i))

  // ---------- peta koordinat: meja → layar (piksel CSS). Layar sempit = meja berdiri ----------
  const toS = (x, y) => (vertical ? [(F + y) * S, (F + x) * S] : [(F + x) * S, (F + y) * S])
  const fromS = (px, py) => (vertical ? [py / S - F, px / S - F] : [px / S - F, py / S - F])
  const vS = (x, y) => (vertical ? [y, x] : [x, y])
  const mapper = { p: (x, y) => toS(x, y), k: () => S, w: () => cssW, h: () => cssH, dpr: () => dpr }

  function layout() {
    if (!felt) return
    vertical = matchMedia('(max-width: 720px)').matches
    const lw = (vertical ? H : W) + 2 * F, lh = (vertical ? W : H) + 2 * F
    const avail = felt.parentElement.clientWidth - 18
    S = vertical ? Math.min(avail / lw, Math.max(380, innerHeight - 130) / lh) : avail / lw
    cssW = Math.round(lw * S); cssH = Math.round(lh * S)
    S = cssW / lw
    felt.style.width = cssW + 18 + 'px'
    felt.classList.toggle('v', vertical)
    dpr = Math.min(devicePixelRatio || 1, 2.5)
    for (const k of [cv, fxcv]) { k.width = Math.round(cssW * dpr); k.height = Math.round(cssH * dpr); k.style.width = cssW + 'px'; k.style.height = cssH + 'px' }
    SD = Math.ceil(2 * R * S * dpr) + 4
    drawStatic()
    for (const b of balls) { b.dirty = true; b.px = null }
    hnd.onLayout?.(gaugeRect())
    invalidate()
  }

  // ---------- meja ----------
  function drawStatic() {
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height
    const g = bg.getContext('2d'), k = S * dpr
    g.setTransform(...(vertical ? [0, k, k, 0, F * k, F * k] : [k, 0, 0, k, F * k, F * k]))
    seeded = 7
    const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h) }
    // kayu
    let gr = g.createLinearGradient(0, -F, 0, H + F); gr.addColorStop(0, '#7a4a1d'); gr.addColorStop(.5, '#5a371f'); gr.addColorStop(1, '#4a2a0d')
    g.fillStyle = gr; rr(-F, -F, W + 2 * F, H + 2 * F, 30); g.fill()
    g.lineCap = 'round'
    for (let i = 0; i < 90; i++) { const y = -F + seed() * (H + 2 * F), x = -F + seed() * (W + 2 * F), l = 80 + seed() * 420; g.strokeStyle = seed() > .5 ? '#2a150a' : '#c58a50'; g.globalAlpha = .06 + seed() * .07; g.lineWidth = .8 + seed() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (seed() - .5) * 8); g.stroke() }
    g.globalAlpha = 1
    g.strokeStyle = '#b8975a'; g.globalAlpha = .6; g.lineWidth = 3; rr(-F + 7, -F + 7, W + 2 * F - 14, H + 2 * F - 14, 24); g.stroke(); g.globalAlpha = 1
    g.strokeStyle = '#1a0f07'; g.lineWidth = 6; rr(-44, -44, W + 88, H + 88, 8); g.stroke()
    // bantalan + kain
    g.fillStyle = '#1f5236'; rr(-40, -40, W + 80, H + 80, 6); g.fill()
    gr = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, W * .62); gr.addColorStop(0, '#3f7a52'); gr.addColorStop(.55, '#2a5a3b'); gr.addColorStop(1, '#173826')
    g.fillStyle = gr; g.fillRect(0, 0, W, H)
    g.strokeStyle = '#000'; g.globalAlpha = .035; g.lineWidth = 1.6
    for (let x = 0; x < W; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
    g.globalAlpha = 1
    gr = g.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .62); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#0008'); g.fillStyle = gr; g.fillRect(-40, -40, W + 80, H + 80)
    const shade = (x, y, w, h, x0, y0, x1, y1) => { const lg = g.createLinearGradient(x0, y0, x1, y1); lg.addColorStop(0, '#0006'); lg.addColorStop(1, '#0000'); g.fillStyle = lg; g.fillRect(x, y, w, h) } // bayangan bantalan di atas kain
    shade(0, 0, W, 42, 0, 0, 0, 42); shade(0, H - 42, W, 42, 0, H, 0, H - 42); shade(0, 0, 42, H, 0, 0, 42, 0); shade(W - 42, 0, 42, H, W, 0, W - 42, 0)
    g.strokeStyle = '#9fe0b4'; g.globalAlpha = .3; g.lineWidth = 2.5; g.strokeRect(0, 0, W, H); g.globalAlpha = 1 // hidung bantalan
    g.strokeStyle = '#f3ecd2'; g.globalAlpha = .13; g.lineWidth = 2; g.beginPath(); g.moveTo(HEAD.x, 0); g.lineTo(HEAD.x, H); g.stroke() // garis kepala
    g.globalAlpha = .22; g.fillStyle = '#f3ecd2'
    for (const [x, y] of [[HEAD.x, HEAD.y], [FOOT.x, FOOT.y], [W / 2, H / 2]]) { g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill() }
    g.globalAlpha = 1
    // lubang
    // lubang: lubangnya kecil di dalam, mulutnya dibatasi dua bibir bantalan (TIPS) - bola hanya jatuh kalau pusatnya tepat di atas bagian hitam
    POCKETS.forEach((p, k) => {
      g.strokeStyle = '#2b1a0e'; g.lineWidth = 16; g.beginPath(); g.arc(p.x, p.y, p.r + 12, 0, TAU); g.stroke()
      g.strokeStyle = '#b8975a'; g.globalAlpha = .55; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, p.r + 20, 0, TAU); g.stroke(); g.globalAlpha = 1
      const fg = g.createRadialGradient(p.x, p.y, p.r * .5, p.x, p.y, p.rm + 22); fg.addColorStop(0, '#000'); fg.addColorStop(.55, '#0a1510e6'); fg.addColorStop(1, '#0a151000')
      g.fillStyle = fg; g.beginPath(); g.arc(p.x, p.y, p.rm + 22, 0, TAU); g.fill() // bayangan corong di kain
      const pg = g.createRadialGradient(p.x, p.y, 3, p.x, p.y, p.r + 3); pg.addColorStop(0, '#000'); pg.addColorStop(.7, '#07090a'); pg.addColorStop(1, '#16110c')
      g.fillStyle = pg; g.beginPath(); g.arc(p.x, p.y, p.r + 3, 0, TAU); g.fill()
      for (const t of [TIPS[k * 2], TIPS[k * 2 + 1]]) { // rahang karet dari bibir menuju lubang
        const dx = p.x - t[0], dy = p.y - t[1], l = Math.sqrt(dx * dx + dy * dy), ex = t[0] + dx / l * (l - p.r + 2), ey = t[1] + dy / l * (l - p.r + 2)
        g.lineCap = 'round'; g.strokeStyle = '#102a1c'; g.lineWidth = TIPR * 2 + 4; g.beginPath(); g.moveTo(t[0], t[1]); g.lineTo(ex, ey); g.stroke()
        g.strokeStyle = '#9fe0b4'; g.globalAlpha = .28; g.lineWidth = 1.6; g.beginPath(); g.moveTo(t[0], t[1]); g.lineTo(ex, ey); g.stroke(); g.globalAlpha = 1
        g.fillStyle = '#173826'; g.beginPath(); g.arc(t[0], t[1], TIPR + 2, 0, TAU); g.fill()
        g.fillStyle = '#9fe0b4'; g.globalAlpha = .35; g.beginPath(); g.arc(t[0] - 1, t[1] - 1, 1.6, 0, TAU); g.fill(); g.globalAlpha = 1
      }
    })
    // berlian penanda di bingkai
    g.fillStyle = '#f3ecd2'; g.strokeStyle = '#22251f'; g.lineWidth = 1.5
    const dia = (x, y) => { g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 6, y); g.lineTo(x, y + 9); g.lineTo(x - 6, y); g.closePath(); g.fill(); g.stroke() }
    for (const q of [1, 2, 3, 5, 6, 7]) { dia(W * q / 8, -F + 22); dia(W * q / 8, H + F - 22) }
    for (const q of [1, 2, 3]) { dia(-F + 22, H * q / 4); dia(W + F - 22, H * q / 4) }
  }

  // ---------- bola (dirender per piksel sebagai bola 3D, jadi guliran terlihat) ----------
  const LX = -.5, LY = -.62, LZ = .6, LL = Math.sqrt(LX * LX + LY * LY + LZ * LZ), HX = LX / LL, HY = LY / LL, HZ = (LZ / LL + 1)
  const HN = Math.sqrt(HX * HX + HY * HY + HZ * HZ)
  const WHITE = [243, 236, 210]
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  function paint(b) {
    const n = b.i
    let sp = b.spr
    if (!sp || sp.sd !== SD) { const cvs = document.createElement('canvas'); cvs.width = cvs.height = SD; const g = cvs.getContext('2d', { willReadFrequently: true }); sp = b.spr = { cv: cvs, g, img: g.createImageData(SD, SD), sd: SD } }
    const d = sp.img.data, r = SD / 2 - 1.4, M = b.M, col = n === 0 ? [247, 241, 222] : rgb(colorOf(n)), stripe = n > 8
    for (let py = 0; py < SD; py++) for (let px = 0; px < SD; px++) {
      const u = (px + .5 - SD / 2) / r, v = (py + .5 - SD / 2) / r, q2 = u * u + v * v, o = (py * SD + px) * 4
      if (q2 >= 1.1) { d[o + 3] = 0; continue }
      const rq = Math.sqrt(q2), z = Math.sqrt(Math.max(0, 1 - q2))
      const qx = M[0] * u + M[3] * v + M[6] * z, qy = M[1] * u + M[4] * v + M[7] * z, qz = M[2] * u + M[5] * v + M[8] * z
      let cc
      if (n === 0) { const e = Math.max(Math.abs(qz), Math.abs(qx), Math.abs(qy)); cc = e > .955 ? mix(WHITE, [184, 67, 47], clamp((e - .955) / .02, 0, 1)) : col }
      else {
        const band = stripe ? clamp((.5 - Math.abs(qy)) / .05 + .5, 0, 1) : 1
        cc = mix(mix(WHITE, col, band), WHITE, clamp((Math.abs(qz) - .885) / .03, 0, 1))
      }
      const dif = Math.max(0, u * LX / LL + v * LY / LL + z * LZ / LL), hh = Math.max(0, (u * HX + v * HY + z * HZ) / HN)
      let s2 = hh * hh; s2 *= s2; s2 *= s2; s2 *= s2 // hh^16
      const spec = s2 * s2 * .8, lit = .3 + .85 * dif, edge = .72 + .28 * z, bounce = v > .35 ? (v - .35) * .22 : 0
      d[o] = clamp(cc[0] * lit * edge + spec * 255 + bounce * 40, 0, 255)
      d[o + 1] = clamp(cc[1] * lit * edge + spec * 255 + bounce * 70, 0, 255)
      d[o + 2] = clamp(cc[2] * lit * edge + spec * 255 + bounce * 40, 0, 255)
      d[o + 3] = clamp((1 - rq) * r + .5, 0, 1) * 255
    }
    sp.g.putImageData(sp.img, 0, 0)
    if (n > 0) { // nomor di dua sisi (kutub bola)
      const g = sp.g, fs = r * (n > 9 ? .46 : .54), theta = Math.atan2(M[1], -M[4])
      for (const s of [1, -1]) {
        const cz = M[8] * s
        if (cz < .24) continue
        const cx = M[2] * s, cy = M[5] * s, phi = Math.atan2(cy, cx)
        g.save(); g.translate(SD / 2 + cx * r, SD / 2 + cy * r); g.rotate(phi); g.scale(cz, 1); g.rotate(theta - phi)
        g.globalAlpha = clamp((cz - .24) / .2, 0, 1); g.fillStyle = '#1b1b1d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${fs}px BallNum, Georgia, serif`
        g.fillText(String(n), 0, fs * .06); g.restore()
      }
    }
    b.dirty = false
  }

  // ---------- panduan bidik ----------
  function rayCast(cx, cy, dx, dy, skip) {
    let t = Infinity, hit = -1
    for (let i = 1; i < 16; i++) {
      const b = balls[i]
      if (!b.on || i === skip) continue
      const ox = b.x - cx, oy = b.y - cy, p = ox * dx + oy * dy
      if (p <= 0) continue
      const q = ox * ox + oy * oy - p * p, dd = 4 * R * R - q
      if (dd < 0) continue
      const tt = p - Math.sqrt(dd)
      if (tt > 0 && tt < t) { t = tt; hit = i }
    }
    let wall = Infinity
    if (dx > 0) wall = Math.min(wall, (W - R - cx) / dx); else if (dx < 0) wall = Math.min(wall, (R - cx) / dx)
    if (dy > 0) wall = Math.min(wall, (H - R - cy) / dy); else if (dy < 0) wall = Math.min(wall, (R - cy) / dy)
    return t < wall ? { t, hit } : { t: wall, hit: -1, wall: true }
  }
  const line = (x0, y0, x1, y1) => { const a = toS(x0, y0), b = toS(x1, y1); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]) }
  function drawGuide(now) {
    const cb = balls[0]
    if (!cb.on) return
    const { t, hit, wall } = rayCast(cb.x, cb.y, aim.x, aim.y, 0), gx = cb.x + aim.x * t, gy = cb.y + aim.y * t
    c.save(); c.lineCap = 'round'
    c.strokeStyle = '#f3ecd2'; c.globalAlpha = .82; c.lineWidth = 1.6; c.setLineDash([9, 7]); c.lineDashOffset = -(now / 40) % 16
    c.beginPath(); line(cb.x + aim.x * R, cb.y + aim.y * R, gx, gy); c.stroke(); c.setLineDash([])
    const [sx, sy] = toS(gx, gy)
    c.globalAlpha = .9; c.lineWidth = 1.5; c.beginPath(); c.arc(sx, sy, R * S, 0, TAU); c.stroke()
    if (hit > 0) {
      const o = balls[hit], nx = (o.x - gx) / (2 * R), ny = (o.y - gy) / (2 * R), dot = aim.x * nx + aim.y * ny
      c.globalAlpha = .8; c.lineWidth = 2; c.beginPath(); line(o.x + nx * R, o.y + ny * R, o.x + nx * (R + 190), o.y + ny * (R + 190)); c.stroke()
      c.globalAlpha = .4; c.beginPath(); line(gx, gy, gx + (aim.x - nx * dot) * 150, gy + (aim.y - ny * dot) * 150); c.stroke()
    } else if (wall) { // pantulan: arah bola putih setelah kena bantalan
      const rx = Math.abs(gx - R) < .5 || Math.abs(gx - (W - R)) < .5 ? -aim.x : aim.x, ry = Math.abs(gy - R) < .5 || Math.abs(gy - (H - R)) < .5 ? -aim.y : aim.y
      c.globalAlpha = .4; c.beginPath(); line(gx, gy, gx + rx * 150, gy + ry * 150); c.stroke()
    }
    c.restore()
  }

  // ---------- tongkat ----------
  const pullFor = (p) => 14 + p * 175
  function drawCue(cb, dir, gap, alpha) {
    const [sx, sy] = toS(cb.x, cb.y), [vx, vy] = vS(dir.x, dir.y), len = Math.sqrt(vx * vx + vy * vy) || 1
    const L = 880 * S, k = S, tip = gap * k, ang = Math.atan2(-vy / len, -vx / len)
    const hw = (x) => (3.2 + (x / L) * 4.8) * k * .9
    const seg = (x0, x1, fill) => { c.fillStyle = fill; c.beginPath(); c.moveTo(x0, -hw(x0)); c.lineTo(x1, -hw(x1)); c.lineTo(x1, hw(x1)); c.lineTo(x0, hw(x0)); c.closePath(); c.fill() }
    const draw = (shadow) => {
      const col = (x) => (shadow ? 'rgba(0,0,0,.28)' : x)
      seg(0, 7 * k, col('#5b7fb5')); seg(7 * k, 24 * k, col('#f4efe0'))
      let g = c.createLinearGradient(24 * k, 0, L * .58, 0); g.addColorStop(0, '#efd9a8'); g.addColorStop(1, '#cfa66a'); seg(24 * k, L * .58, shadow ? 'rgba(0,0,0,.28)' : g)
      g = c.createLinearGradient(L * .56, 0, L, 0); g.addColorStop(0, '#5a371f'); g.addColorStop(1, '#2a160a'); seg(L * .56, L, shadow ? 'rgba(0,0,0,.28)' : g)
      if (!shadow) { seg(L * .56, L * .575, '#b8975a'); seg(L * .64, L * .65, '#b8975a'); c.fillStyle = '#ffffff40'; c.fillRect(24 * k, -hw(24 * k) * .75, L * .34, 1.3) }
    }
    c.save(); c.globalAlpha = alpha
    c.translate(sx, sy); c.rotate(ang)
    c.save(); c.translate(tip + 5, 6); draw(true); c.restore()
    c.save(); c.translate(tip, 0); draw(false); c.restore()
    c.restore()
  }

  // ---------- gambar satu frame ----------
  function draw(now) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, cssW, cssH)
    if (bg) c.drawImage(bg, 0, 0, cssW, cssH)
    const rs = R * S
    // posisi bola dari fisika (kalau sedang berjalan)
    if (world) for (const wb of world.balls) { const b = balls[wb.i]; b.x = wb.x; b.y = wb.y; b.on = wb.on }
    // bayangan
    c.fillStyle = '#000'
    for (const b of balls) {
      if (!b.on || b.pop > now) continue
      const [px, py] = toS(b.x, b.y), sc = b.pop > 0 ? clamp(back(Math.min(1, (now - b.pop) / 340)), 0, 1.1) : 1
      c.globalAlpha = .32; c.beginPath(); c.ellipse(px + rs * .22, py + rs * .34, rs * .98 * sc, rs * .86 * sc, 0, 0, TAU); c.fill()
    }
    c.globalAlpha = 1
    if (mode.aim && !world && !cue?.fire) drawGuide(now)
    // bola
    const order = balls.filter((b) => b.on && b.pop <= now)
    for (const b of order) {
      const [px, py] = toS(b.x, b.y)
      if (b.px != null) {
        const dx = px - b.px, dy = py - b.py, dl = Math.sqrt(dx * dx + dy * dy)
        if (dl > .05 && dl < rs * 4) { b.M = mul(roll(-dy / dl, dx / dl, dl / rs), b.M); b.dirty = true }
      }
      b.px = px; b.py = py
      if (b.dirty || !b.spr) paint(b)
      const sc = b.pop > 0 ? clamp(back(Math.min(1, (now - b.pop) / 340)), 0, 1.15) : 1, sz = (SD / dpr) * sc
      c.drawImage(b.spr.cv, px - sz / 2, py - sz / 2, sz, sz)
    }
    // bola yang sedang jatuh ke lubang
    for (const b of balls) {
      if (!b.sink) continue
      const t = Math.min(1, (now - b.sink.t0) / 360), p = POCKETS[b.sink.p], [ax, ay] = toS(b.sink.x, b.sink.y), [bx, by] = toS(p.x, p.y)
      const e = out(t), px = ax + (bx - ax) * e, py = ay + (by - ay) * e, sz = (SD / dpr) * (1 - .5 * t)
      if (b.dirty || !b.spr) paint(b)
      c.globalAlpha = 1 - t * t; c.drawImage(b.spr.cv, px - sz / 2, py - sz / 2, sz, sz); c.globalAlpha = 1
      if (t >= 1) { b.sink = null; sunk-- }
    }
    // bola di tangan: cincin berdenyut
    if (mode.aim && mode.hand && balls[0].on && !world) {
      const [px, py] = toS(balls[0].x, balls[0].y), p = .5 + .5 * Math.sin(now / 260)
      c.strokeStyle = '#ffd45e'; c.lineWidth = 2; c.globalAlpha = .55 + .35 * p; c.setLineDash([6, 5]); c.lineDashOffset = -now / 60
      c.beginPath(); c.arc(px, py, rs * (2.3 + .25 * p), 0, TAU); c.stroke(); c.setLineDash([]); c.globalAlpha = 1
    }
    // tongkat
    const cb = balls[0]
    if (cue && cb.on) drawCue(cb, cue.dir, R + 3 + cue.pull, cue.alpha)
    else if (mode.aim && !world && cb.on && !drag?.cue) drawCue(cb, aim, R + 3 + pullFor(power) + (power ? 0 : Math.sin(now / 420) * 3), 1)
  }

  // ---------- jalur waktu: animasi tongkat & fisika ----------
  function cueTick(now) {
    if (!cue) return
    const el = now - cue.t0, p = cue.power, P = pullFor(p)
    if (cue.fire) { // tembakan sendiri: tarikan sesuai bar daya lalu hentakan
      const T = calm() ? 1 : 90
      if (el < T) cue.pull = P + (-4 - P) * (el / T) ** 2
      else { cue.pull = -4 - Math.min(10, (el - T) * .05); cue.alpha = clamp(1 - (el - T) / 380, 0, 1) }
      if (!cue.hit && el >= T) { cue.hit = true; contact() }
      if (el > T + 400) cue = null
    } else { // tembakan lawan / bot: tongkat muncul, ditarik, lalu menghentak
      const a = calm() ? 0 : 330, hold = calm() ? 0 : 480, st = calm() ? 1 : 100
      if (el < a) { cue.alpha = clamp(el / (a * .7), 0, 1); cue.pull = 8 + (P - 8) * out(el / a) }
      else if (el < a + hold) { cue.alpha = 1; cue.pull = P + (el - a) * .012 }
      else if (el < a + hold + st) { const u = (el - a - hold) / st; cue.pull = P + 5 + (-4 - P - 5) * u * u }
      else { cue.pull = -4 - Math.min(10, (el - a - hold - st) * .05); cue.alpha = clamp(1 - (el - a - hold - st) / 380, 0, 1) }
      if (!cue.hit && el >= a + hold + st) { cue.hit = true; contact() }
      if (el > a + hold + st + 420) cue = null
    }
  }
  function contact() {
    const cb = balls[0], f = cue
    window.BilSfx?.cue(f.power)
    window.BilFX?.chalk(cb.x + f.ax * R, cb.y + f.ay * R, f.power)
    if (f.power > .8 && !calm()) felt.animate([{ translate: '0' }, { translate: '-3px 2px' }, { translate: '3px -2px' }, { translate: '-2px 1px' }, { translate: '0' }], { duration: 260 })
    beginSim(f.pre, f.shot)
  }
  function beginSim(pre, shot) {
    world = Ph.makeWorld(pre); Ph.strike(world, shot); acc = 0; firstHit = false
    for (const b of balls) { b.sink = null }
    sunk = 0
    invalidate()
  }
  function events() {
    const ev = world.ev
    for (const e of ev) {
      if (e.k === 'ball') {
        const k = clamp(e.v / 1700, 0, 1)
        window.BilSfx?.clack(e.v)
        window.BilFX?.ring(e.x, e.y, k)
        if (e.v > 500) window.BilFX?.sparks(e.x, e.y, '#fff6d6', 3 + ((k * 6) | 0), .4 + k)
        if (!firstHit && e.a === 0) { firstHit = true; if (e.v > 1500) window.BilFX?.puff(e.x, e.y, '#f3ecd2', 6, k) }
      } else if (e.k === 'rail') {
        window.BilSfx?.rail(e.v)
        if (e.v > 220) window.BilFX?.puff(e.x, e.y, '#cfe9d2', 3, clamp(e.v / 1300, 0, 1))
      } else if (e.k === 'pocket') {
        const b = balls[e.b], p = POCKETS[e.p]
        b.sink = { t0: performance.now(), x: e.x, y: e.y, p: e.p }; sunk++; b.on = false
        window.BilSfx?.pocket(e.v)
        window.BilFX?.pocket(p.x, p.y, e.b === 0 ? '#f3ecd2' : colorOf(e.b))
        const [sx, sy] = toS(p.x, p.y), r = cv.getBoundingClientRect()
        hnd.onPocket?.(e.b, e.p, { x: r.left + sx, y: r.top + sy })
      }
    }
    ev.length = 0
  }
  function simTick(dt) {
    acc += dt * speed
    let n = 0, moving = true
    while (acc >= DT && n < 60) { moving = Ph.step(world); acc -= DT; n++; if (world.ev.length) events(); if (!moving) break }
    let mv = 0
    for (const b of world.balls) if (b.on) { const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy); if (v > mv) mv = v; const rb = balls[b.i]; if (v > 1900 && rb.px != null) { const [x0, y0] = fromS(rb.px, rb.py); window.BilFX?.streak(x0, y0, b.x, b.y, clamp(v / 3400, 0, 1)) } }
    window.BilSfx?.roll(mv)
    if (!moving || world.steps >= Ph.MAX_STEPS) endSim()
  }
  function endSim() {
    const w = world
    for (const wb of w.balls) { const b = balls[wb.i]; b.x = wb.x; b.y = wb.y; b.on = wb.on }
    world = null
    window.BilSfx?.roll(0)
    if (pendingFinal) { const f = pendingFinal; pendingFinal = null; setBalls(f) }
    const done = simEnd; simEnd = null
    done?.()
    hnd.onSimEnd?.()
    invalidate()
  }

  // ---------- loop ----------
  function invalidate() { frames = Math.max(frames, 3); if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame) } }
  function frame(now) {
    raf = 0
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now
    if (cue) cueTick(now)
    if (world) simTick(dt)
    draw(now)
    if (frames > 0) frames--
    if (world || cue || sunk > 0 || mode.aim || frames > 0 || balls.some((b) => b.pop > now - 400)) raf = requestAnimationFrame(frame)
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidate() })

  // ---------- keadaan dari server ----------
  function setBalls(list, quiet) {
    if (world) { pendingFinal = list; return }
    const now = performance.now()
    list.forEach(([x, y, on], i) => {
      const b = balls[i], was = b.on
      b.x = x; b.y = y; b.on = !!on; b.px = null; b.sink = null
      if (b.on && !was && !quiet) { b.pop = now; window.BilFX?.appear(x, y) } // bola muncul kembali (bola putih setelah foul, bola 8 dikembalikan)
    })
    invalidate()
  }
  function intro() { // susunan awal: bola muncul satu per satu
    const now = performance.now()
    balls.forEach((b, i) => { b.pop = now + 120 + (i === 0 ? 0 : i * 38) })
    window.BilSfx?.rack(); invalidate()
  }
  function replay(shot) {
    return new Promise((resolve) => {
      if (world) return resolve()
      pendingFinal = null
      setBalls(shot.pre, true)
      const [dx, dy] = [shot.dx, shot.dy], l = Math.sqrt(dx * dx + dy * dy) || 1
      simEnd = resolve
      cue = { dir: { x: dx / l, y: dy / l }, ax: dx / l, ay: dy / l, pull: 8, alpha: 0, t0: performance.now(), power: shot.power, pre: shot.pre, shot: { dx, dy, power: shot.power, sx: shot.sx, sy: shot.sy }, hit: false, fire: false }
      invalidate()
    })
  }
  function fire() {
    const cb = balls[0]
    if (!mode.aim || world || cue || !cb.on || power < .03) return false
    const l = Math.sqrt(aim.x * aim.x + aim.y * aim.y) || 1
    let sx = spin.x, sy = spin.y; const sl = Math.sqrt(sx * sx + sy * sy)
    if (sl > .85) { sx = sx / sl * .85; sy = sy / sl * .85 }
    const shot = { dx: aim.x / l, dy: aim.y / l, power: Math.max(.02, power), sx, sy }
    const cx = Math.round(cb.x * 100) / 100, cy = Math.round(cb.y * 100) / 100
    const pre = balls.map((b, i) => [i === 0 ? cx : b.x, i === 0 ? cy : b.y, b.on ? 1 : 0])
    const body = { ...shot }
    if (mode.hand) { body.cx = cx; body.cy = cy }
    cue = { dir: { x: shot.dx, y: shot.dy }, ax: shot.dx, ay: shot.dy, pull: pullFor(shot.power), alpha: 1, t0: performance.now(), power: shot.power, pre, shot, hit: false, fire: true }
    mode.aim = false
    balls[0].x = cx; balls[0].y = cy
    hnd.onShot?.(body)
    power = 0; hnd.onPower?.(0)
    invalidate()
    return true
  }

  // ---------- masukan ----------
  const evTable = (e) => { const r = cv.getBoundingClientRect(); return fromS(e.clientX - r.left, e.clientY - r.top) }
  function placeCue(x, y) {
    const cb = balls[0]
    x = clamp(x, R, W - R); y = clamp(y, R, H - R)
    for (let k = 0; k < 4; k++) for (let i = 1; i < 16; i++) { // geser keluar dari bola lain dan dari mulut lubang
      for (const p of POCKETS) { const px = x - p.x, py = y - p.y, pd = Math.sqrt(px * px + py * py), m = p.rm + 2; if (pd < m) { const u = pd || 1; x = p.x + (px / u || 1) * m; y = p.y + (py / u) * m } }
      const b = balls[i]
      if (!b.on) continue
      const dx = x - b.x, dy = y - b.y, d = Math.sqrt(dx * dx + dy * dy)
      if (d < 2 * R + .5) { const u = d || 1; x = b.x + (dx / u || 1) * (2 * R + .6); y = b.y + (dy / u) * (2 * R + .6) }
      x = clamp(x, R, W - R); y = clamp(y, R, H - R)
    }
    cb.x = Math.round(x * 100) / 100; cb.y = Math.round(y * 100) / 100; cb.px = null
  }
  function setAimTo(x, y) {
    const cb = balls[0], dx = x - cb.x, dy = y - cb.y, l = Math.sqrt(dx * dx + dy * dy)
    if (l < R * 1.2) return
    aim = { x: dx / l, y: dy / l }; invalidate()
  }
  function bind() {
    cv.addEventListener('pointerdown', (e) => {
      if (!mode.aim || world || cue) return
      const [x, y] = evTable(e), cb = balls[0]
      e.preventDefault()
      try { cv.setPointerCapture(e.pointerId) } catch {}
      if (mode.hand && Math.hypot(x - cb.x, y - cb.y) < R * 2.8) { drag = { cue: true, dx: cb.x - x, dy: cb.y - y }; window.BilSfx?.pick() }
      else { drag = { cue: false }; setAimTo(x, y) }
      invalidate()
    })
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return
      const [x, y] = evTable(e)
      if (drag.cue) placeCue(x + drag.dx, y + drag.dy); else setAimTo(x, y)
      invalidate()
    })
    const up = () => { if (drag?.cue) { window.BilSfx?.place(); hnd.onPlaced?.() } drag = null; invalidate() }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
  }

  function gaugeRect() { // jalur bar daya: di bingkai sisi pendek meja (kiri saat mendatar, bawah saat berdiri)
    const [x0, y0] = vertical ? toS(W + 9, 150) : toS(-F + 9, 150), [x1, y1] = vertical ? toS(W + F - 9, H - 150) : toS(-9, H - 150) // layar sempit: di bingkai BAWAH (dekat ibu jari)
    return { left: Math.min(x0, x1), top: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0), vertical }
  }
  function autoAim() {
    const cb = balls[0]
    let best = null, bd = Infinity
    for (let i = 1; i < 16; i++) { const b = balls[i]; if (!b.on) continue; const d = (b.x - cb.x) ** 2 + (b.y - cb.y) ** 2; if (d < bd) { bd = d; best = b } }
    if (best) setAimTo(best.x, best.y)
  }

  return {
    init(o) {
      felt = o.felt; cv = o.canvas; fxcv = o.fxCanvas; c = cv.getContext('2d'); Object.assign(hnd, o.handlers || {})
      window.BilFX?.attach(fxcv, mapper)
      bind(); layout()
      addEventListener('resize', () => { clearTimeout(layout.t); layout.t = setTimeout(layout, 120) })
      document.fonts?.load('700 20px BallNum').then(() => { for (const b of balls) b.dirty = true; invalidate() }).catch(() => {})
    },
    layout, setBalls, intro, replay, fire, autoAim, gaugeRect,
    setMode(m) {
      const was = mode.aim
      mode = { aim: !!m.aim, hand: !!m.hand }
      cv.classList.toggle('aim', mode.aim)
      if (mode.aim && !was) { power = 0; autoAim(); if (mode.hand && balls[0].on) window.BilFX?.ripple(balls[0].x, balls[0].y) }
      invalidate()
    },
    setPower(p) { const q = clamp(p, 0, 1); if (((q * 20) | 0) !== ((power * 20) | 0)) window.BilSfx?.tick(); power = q; invalidate() },
    setSpin(x, y) { spin = { x, y } },
    nudge(a) { const cs = Math.cos(a), sn = Math.sin(a); aim = { x: aim.x * cs - aim.y * sn, y: aim.x * sn + aim.y * cs }; invalidate() },
    setSpeed(v) { speed = v },
    isVertical: () => vertical,
    busy: () => !!world || !!cue,
    handPos: () => ({ x: balls[0].x, y: balls[0].y }),
    cueOn: () => balls[0].on,
    screenOf(x, y) { const r = cv.getBoundingClientRect(), [px, py] = toS(x, y); return { x: r.left + px, y: r.top + py } }
  }
})()
