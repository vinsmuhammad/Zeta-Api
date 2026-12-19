// Gambar FOOTBALL 3D: mesin render perspektif kecil yang digambar langsung di kanvas 2D (tanpa library, tanpa gambar).
// Dunia 3D: X = panjang lapangan, Y = tinggi (ke atas), Z = lebar lapangan / kedalaman (menjauh dari kamera). Kamera bergerak mengikuti bola.
// Isi: stadion bertingkat + penonton 3D, rumput bergaris, gawang berjaring, pemain stickman 3D, bola berputar, adegan adu penalti dari belakang penendang.
window.FbArt = (() => {
  'use strict'
  const W = 1280, H = 640, GY = 560, GL = 64, BR = 14, TAU = Math.PI * 2, PZ = 225, GZ = 120, GH = 160, NEAR = 24
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t
  const OL = '#0d0f14'
  const THEMES = {
    siang: { sky: ['#4d9bf0', '#aedcff', '#e8f6ff'], sun: ['#fff6c2', 220, 90, 52], stand: ['#a3abbd', '#7d869c', '#646d84'], hill: '#6ea3b4', grass: ['#2f9a3e', '#3bab4a'], night: 0, board: ['#e5484d', '#3b82f6', '#f59e0b', '#22c55e', '#a855f7'] },
    senja: { sky: ['#262a63', '#d9526b', '#ffb260'], sun: ['#ffd9a0', 1000, 250, 46], stand: ['#7a6c8e', '#5d5273', '#483f5e'], hill: '#4d3b63', grass: ['#2a8745', '#339852'], night: .25, board: ['#f59e0b', '#a855f7', '#e5484d', '#22c55e', '#3b82f6'] },
    malam: { sky: ['#04081c', '#0d1a45', '#1b2f66'], moon: [1010, 96], stand: ['#3b4566', '#2c3552', '#212843'], hill: '#0b1330', grass: ['#1f7a3b', '#298a47'], night: 1, board: ['#3b82f6', '#22c55e', '#e5484d', '#facc15', '#a855f7'] }
  }
  const TXT = ['ZETA', 'FOOTBALL', 'GOL!', 'ARENA', 'LIGA', 'BOLA', 'SPORT', 'JUARA']
  const GK = { c1: '#2b2f3a', c2: '#2b2f3a', c3: '#2b2f3a', glove: '#c6f432' }
  let theme = 'siang', crowd = null, bt = null, tick = 0, shx = 0, shy = 0, trail = [], camT = 0
  const cam = { x: 640, dist: 900, h: 340, ang: 0 }
  const TH = () => THEMES[theme]
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const shade = (h, a) => { const [r, g, b] = hex(h), f = (v) => Math.round(clamp(a < 0 ? v * (1 + a) : v + (255 - v) * a, 0, 255)); return `rgb(${f(r)},${f(g)},${f(b)})` }
  const font = (px, fam = 'Anton') => `${px}px ${fam}, 'Archivo Black', Impact, sans-serif`
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath() }

  // ======================================================= KAMERA & PROYEKSI =======================================================
  const C = { px: 0, py: 0, pz: 0, fx: 0, fy: 0, fz: 1, rx: 1, rz: 0, ux: 0, uy: 1, uz: 0, f: 1250 }
  function look(px, py, pz, tx, ty, tz, f) {
    let fx = tx - px, fy = ty - py, fz = tz - pz; const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l
    let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl
    Object.assign(C, { px, py, pz, fx, fy, fz, rx, rz, ux: fy * rz, uy: fz * rx - fx * rz, uz: -fy * rx, f })
  }
  const depth = (x, y, z) => (x - C.px) * C.fx + (y - C.py) * C.fy + (z - C.pz) * C.fz
  function pj(x, y, z) {
    const dx = x - C.px, dy = y - C.py, dz = z - C.pz, d = dx * C.fx + dy * C.fy + dz * C.fz
    if (d < NEAR) return null
    const k = C.f / d
    return [W / 2 + (dx * C.rx + dz * C.rz) * k + shx, H / 2 - (dx * C.ux + dy * C.uy + dz * C.uz) * k + shy, k, d]
  }
  // poligon dunia -> poligon layar (dipotong di bidang dekat supaya aman walau kamera dekat)
  function screenPoly(pts) {
    const n = pts.length, ds = pts.map((p) => depth(p[0], p[1], p[2])), out = []
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], da = ds[i], db = ds[(i + 1) % n]
      if (da >= NEAR) out.push(a)
      if ((da >= NEAR) !== (db >= NEAR)) { const t = (NEAR - da) / (db - da); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]) }
    }
    return out.map((p) => pj(p[0], p[1], p[2])).filter(Boolean)
  }
  function fillPoly(c, pts, fill, stroke, lw) {
    const s = screenPoly(pts); if (s.length < 3) return false
    c.beginPath(); s.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath()
    if (fill) { c.fillStyle = fill; c.fill() }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke() }
    return true
  }
  function lines(c, segs, col, wWorld, alpha = 1) { // kumpulan garis dunia (p0,p1) dalam satu jalur
    c.save(); c.strokeStyle = col; c.globalAlpha = alpha; c.lineCap = 'round'; c.beginPath()
    let kk = 0, n = 0
    for (const [a, b] of segs) { const A = pj(a[0], a[1], a[2]), B = pj(b[0], b[1], b[2]); if (!A || !B) continue; c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); kk += A[2]; n++ }
    c.lineWidth = Math.max(.6, wWorld * (n ? kk / n : 1)); c.stroke(); c.restore()
  }
  const arcPts = (cx, cz, r, a0, a1, n = 36) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r] })
  const polyline = (pts) => pts.slice(1).map((p, i) => [pts[i], p])

  // ======================================================= LANGIT & LATAR =======================================================
  function sky(c) {
    const T = TH(), g = c.createLinearGradient(0, 0, 0, H * .62); g.addColorStop(0, T.sky[0]); g.addColorStop(.62, T.sky[1]); g.addColorStop(1, T.sky[2])
    c.fillStyle = g; c.fillRect(0, 0, W, H)
    const par = -(C.px - 640) * .05
    if (T.sun) { const [col, x, y, r] = T.sun, gg = c.createRadialGradient(x + par, y, 0, x + par, y, r * 3.2); gg.addColorStop(0, col); gg.addColorStop(.2, col + 'cc'); gg.addColorStop(1, col + '00'); c.fillStyle = gg; c.fillRect(x + par - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4); c.fillStyle = col; c.beginPath(); c.arc(x + par, y, r * .55, 0, TAU); c.fill() }
    if (T.moon) { const [x, y] = T.moon; c.fillStyle = '#f3f3df'; c.beginPath(); c.arc(x + par, y, 26, 0, TAU); c.fill(); c.fillStyle = T.sky[0]; c.beginPath(); c.arc(x + par + 10, y - 5, 22, 0, TAU); c.fill() }
    if (T.night > .5) { c.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { const x = (i * 197) % W, y = (i * 83) % 230; c.globalAlpha = .35 + .4 * Math.abs(Math.sin(tick * 1.3 + i)); c.fillRect(x, y, 1.6, 1.6) } c.globalAlpha = 1 }
    else { c.fillStyle = T.night ? '#ffffff22' : '#ffffff66'; for (let i = 0; i < 6; i++) { const x = ((i * 260 + tick * (6 + i * 2)) % (W + 300)) - 150 + par * .6, y = 50 + (i * 53) % 150; c.beginPath(); c.ellipse(x, y, 70, 16, 0, 0, TAU); c.ellipse(x + 40, y - 10, 46, 17, 0, 0, TAU); c.ellipse(x - 38, y - 5, 40, 13, 0, 0, TAU); c.fill() } }
  }
  function hills(c, yh) { // bukit / kota jauh tepat di garis cakrawala
    const T = TH(), par = -C.px * .03
    c.fillStyle = T.hill; c.beginPath(); c.moveTo(0, yh + 40)
    for (let x = 0; x <= W; x += 16) c.lineTo(x, yh - 22 - 18 * Math.sin((x - par) * .006) - 12 * Math.sin((x - par) * .017 + 1.3) - ((Math.floor((x - par) / 46) * 37) % 5 === 0 ? 10 : 0))
    c.lineTo(W, yh + 40); c.closePath(); c.fill()
  }

  // ======================================================= RUMPUT, GARIS =======================================================
  function groundPlane(c, zMin, zMax) {
    const T = TH(), s = 9000
    fillPoly(c, [[-s, 0, zMin], [s, 0, zMin], [s, 0, zMax], [-s, 0, zMax]], shade(T.grass[0], -.36))
  }
  function pitchMatch(c) {
    const T = TH()
    groundPlane(c, -700, 7000)
    fillPoly(c, [[-60, 0, -PZ - 46], [W + 60, 0, -PZ - 46], [W + 60, 0, PZ + 46], [-60, 0, PZ + 46]], shade(T.grass[0], -.2))
    const n = 12, x0 = GL, sw = (W - 2 * GL) / n
    fillPoly(c, [[GL, 0, -PZ], [W - GL, 0, -PZ], [W - GL, 0, PZ], [GL, 0, PZ]], T.grass[0])
    for (let i = 0; i < n; i += 2) fillPoly(c, [[x0 + i * sw, 0, -PZ], [x0 + (i + 1) * sw + .5, 0, -PZ], [x0 + (i + 1) * sw + .5, 0, PZ], [x0 + i * sw, 0, PZ]], T.grass[1])
    // pita tanah gelap di tepi
    const L = []
    const add = (a, b) => L.push([a, b])
    const R = (x0_, z0, x1, z1) => { add([x0_, 0, z0], [x1, 0, z0]); add([x1, 0, z0], [x1, 0, z1]); add([x1, 0, z1], [x0_, 0, z1]); add([x0_, 0, z1], [x0_, 0, z0]) }
    R(GL, -PZ, W - GL, PZ); add([640, 0, -PZ], [640, 0, PZ])
    R(GL, -165, GL + 200, 165); R(W - GL - 200, -165, W - GL, 165); R(GL, -95, GL + 80, 95); R(W - GL - 80, -95, W - GL, 95)
    polyline(arcPts(640, 0, 90, 0, TAU, 48)).forEach((s) => L.push(s))
    polyline(arcPts(GL + 140, 0, 90, -.93, .93, 16)).forEach((s) => L.push(s)); polyline(arcPts(W - GL - 140, 0, 90, Math.PI - .93, Math.PI + .93, 16)).forEach((s) => L.push(s))
    lines(c, L, '#ffffff', 3.2, .85)
    for (const x of [GL + 140, W - GL - 140, 640]) fillPoly(c, arcPts(x, 0, 4.5, 0, TAU, 10).slice(0, 10), '#ffffffdd')
  }
  function pitchPen(c) {
    const T = TH()
    groundPlane(c, -300, 1500)
    fillPoly(c, [[-4000, 0, -300], [4000, 0, -300], [4000, 0, 900], [-4000, 0, 900]], T.grass[0])
    for (let i = 0; i < 9; i += 2) fillPoly(c, [[-4000, 0, -300 + i * 150], [4000, 0, -300 + i * 150], [4000, 0, -300 + (i + 1) * 150 + .5], [-4000, 0, -300 + (i + 1) * 150 + .5]], T.grass[1])
    fillPoly(c, [[-4000, 0, 900], [4000, 0, 900], [4000, 0, 1500], [-4000, 0, 1500]], shade(T.grass[0], -.2))
    const L = [[[-3000, 0, 900], [4000, 0, 900]], [[210, 0, 900], [210, 0, 750]], [[1070, 0, 900], [1070, 0, 750]], [[210, 0, 750], [1070, 0, 750]], [[-60, 0, 900], [-60, 0, 450]], [[1340, 0, 900], [1340, 0, 450]], [[-60, 0, 450], [1340, 0, 450]]]
    lines(c, L, '#ffffff', 6, .85)
    fillPoly(c, arcPts(640, 600, 7, 0, TAU, 12).slice(0, 12), '#ffffffdd')
  }

  // ======================================================= TRIBUN & PENONTON =======================================================
  const SKINS = ['#f1c9a0', '#d9a273', '#a9724a', '#7a4b2d', '#f6d7b8']
  function makeCrowd(teams) {
    let s = 11; const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    const pal = [teams[0].c1, teams[1].c1, teams[0].c1, teams[1].c1, '#d9d9e0', '#8d8e94', '#2a2f45', '#caa86a']
    const mk = (N, per) => Array.from({ length: N }, (_, k) => Array.from({ length: per }, (_, i) => ({ u: (i + .5 + (k % 2) * .5 + (rand() - .5) * .35) / (per + .5), c: pal[(rand() * pal.length) | 0], ph: rand() * TAU, sk: SKINS[(rand() * 5) | 0], w: rand() < .07 })))
    const grp = (tiers) => tiers.map((t) => { const bc = {}, bs = {}; for (const q of t) { (bc[q.c] || (bc[q.c] = [])).push(q); (bs[q.sk] || (bs[q.sk] = [])).push(q) } t.bc = Object.entries(bc); t.bs = Object.entries(bs); return t })
    crowd = { far: grp(mk(9, 70)), end: grp(mk(6, 24)), pen: grp(mk(14, 90)) }
  }
  // tribun: N tingkat; p(u, y, d) -> titik dunia; tiap tingkat = tegak (riser) + dudukan (tread) + penonton
  function stand(c, S, people, excite, t) {
    const T = TH(), amp = 1 + excite * 5, sp = 2.2 + excite * 7
    { const top = S.N * S.TY, dEnd = S.N * S.TD
      fillPoly(c, [S.p(0, 0, dEnd), S.p(1, 0, dEnd), S.p(1, top + 70, dEnd), S.p(0, top + 70, dEnd)], shade(T.stand[2], -.35)) }
    for (let k = S.N - 1; k >= 0; k--) {
      const y0 = k * S.TY, y1 = y0 + S.TY, d0 = k * S.TD, d1 = d0 + S.TD
      fillPoly(c, [S.p(0, y0, d0), S.p(1, y0, d0), S.p(1, y1, d0), S.p(0, y1, d0)], T.stand[k % 2 ? 1 : 0] === T.stand[0] ? T.stand[2] : T.stand[2])
      fillPoly(c, [S.p(0, y1, d0), S.p(1, y1, d0), S.p(1, y1, d1), S.p(0, y1, d1)], T.stand[k % 2 ? 0 : 1])
      const tier = people[k], live = []
      for (const q of tier) {
        const P = pj(...S.p(q.u, y1, d0 + S.TD * .5)); if (!P || P[0] < -30 || P[0] > W + 30) { q.on = false; continue }
        const kk = P[2] * S.sc; q.on = true; q.x = P[0]; q.k = kk; q.y = P[1] + (Math.sin(t * sp + q.ph + q.u * 12) * amp * .5 - Math.max(0, Math.sin(t * sp * 1.3 + q.ph)) * excite * 7) * kk; live.push(q)
      }
      for (const [col, arr] of tier.bc) { c.fillStyle = col; c.beginPath(); for (const q of arr) if (q.on) c.rect(q.x - 4.6 * q.k, q.y - 12 * q.k, 9.2 * q.k, 12 * q.k); c.fill() }
      for (const [col, arr] of tier.bs) { c.fillStyle = col; c.beginPath(); for (const q of arr) if (q.on) { c.moveTo(q.x + 3.9 * q.k, q.y - 15.5 * q.k); c.arc(q.x, q.y - 15.5 * q.k, 3.9 * q.k, 0, TAU) } c.fill() }
      if (excite > .3) { c.strokeStyle = '#fffd'; c.beginPath(); let kw = 1; for (const q of live) if (q.w) { kw = q.k; c.moveTo(q.x + 4 * q.k, q.y - 8 * q.k); c.lineTo(q.x + (7 + Math.sin(t * 9 + q.ph) * 3) * q.k, q.y - 22 * q.k) } c.lineWidth = 1.6 * kw; c.stroke() }
    }
  }
  const FAR = { N: 8, TY: 27, TD: 30, sc: 1, p: (u, y, d) => [lerp(-260, 1540, u), y, 262 + d] }
  const ENDL = { N: 6, TY: 30, TD: 30, sc: 1, p: (u, y, d) => [-30 - d, y, lerp(-270, 270, u)] }
  const ENDR = { N: 6, TY: 30, TD: 30, sc: 1, p: (u, y, d) => [W + 30 + d, y, lerp(-270, 270, u)] }
  const PENSTAND = { N: 14, TY: 46, TD: 52, sc: 2.1, p: (u, y, d) => [lerp(-1800, 3100, u), y, 1060 + d] }

  // papan iklan bertekstur (potongan 2D yang dipetakan afin ke kuad 3D)
  function buildBoards() {
    const T = TH(); bt = document.createElement('canvas'); bt.width = 2048; bt.height = 64
    const x = bt.getContext('2d')
    for (let i = 0; i < 8; i++) {
      x.fillStyle = T.board[i % 5]; x.fillRect(i * 256, 0, 256, 64); x.fillStyle = '#00000030'; x.fillRect(i * 256, 46, 256, 18)
      x.fillStyle = '#fff'; x.font = font(40); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(TXT[i], i * 256 + 128, 34)
      x.fillStyle = '#0d0f1440'; x.fillRect(i * 256, 0, 3, 64)
    }
  }
  function boardQuad(c, TL, TR, BL, i) {
    const A = pj(...TL), B = pj(...TR), D = pj(...BL); if (!A || !B || !D) return
    c.save(); c.transform((B[0] - A[0]) / 256, (B[1] - A[1]) / 256, (D[0] - A[0]) / 64, (D[1] - A[1]) / 64, A[0], A[1]); c.drawImage(bt, (i % 8) * 256, 0, 256, 64, 0, 0, 256, 64); c.restore()
  }
  function boardsX(c, z, x0, x1, h, flip, seg = 240) { // sepanjang sumbu X
    for (let i = 0, x = x0; x < x1; x += seg, i++) { const xa = x, xb = Math.min(x1, x + seg); boardQuad(c, flip ? [xb, h, z] : [xa, h, z], flip ? [xa, h, z] : [xb, h, z], flip ? [xb, 0, z] : [xa, 0, z], i) }
    const e = [[[x0, h, z], [x1, h, z]]]; lines(c, e, '#ffffff', 2.4, .9)
  }
  function boardsZ(c, x, z0, z1, h, dir, seg = 150) { // sepanjang sumbu Z (di belakang gawang)
    for (let i = 0, z = z0; z < z1; z += seg, i++) { const za = z, zb = Math.min(z1, z + seg); boardQuad(c, [x, h, dir > 0 ? za : zb], [x, h, dir > 0 ? zb : za], [x, 0, dir > 0 ? za : zb], i + 3) }
  }
  function towers(c, T) {
    for (const [x, z] of [[-290, 330], [1570, 330], [-290, -330], [1570, -330]]) {
      const B = pj(x, 0, z), A = pj(x, 430, z); if (!A || !B) continue
      c.strokeStyle = shade(T.stand[2], -.2); c.lineWidth = 7 * A[2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(B[0], B[1]); c.lineTo(A[0], A[1]); c.stroke()
      const k = A[2]; c.save(); c.translate(A[0], A[1]); c.fillStyle = '#2a2f40'; c.fillRect(-34 * k, -12 * k, 68 * k, 26 * k)
      c.fillStyle = T.night > .5 ? '#fff8c8' : '#d9dcc8'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc((-24 + i * 16) * k, (-4 + j * 12) * k, 5 * k, 0, TAU); c.fill() }
      if (T.night > 0) { const g = c.createRadialGradient(0, 0, 0, 0, 0, 120 * k); g.addColorStop(0, `rgba(255,248,200,${.5 * T.night + .08})`); g.addColorStop(1, 'rgba(255,248,200,0)'); c.fillStyle = g; c.fillRect(-120 * k, -120 * k, 240 * k, 240 * k) }
      c.restore()
    }
  }

  // ======================================================= GAWANG 3D =======================================================
  // sisi 0 = kiri, 1 = kanan. Bagian belakang digambar sebelum pemain, bagian depan (tiang dekat + jaring dekat) sesudahnya.
  function goalGeo(s) { const d = s ? 1 : -1, xf = s ? W - GL : GL, xb = xf + d * 56; return { d, xf, xb, hb: 122 } }
  function netPts(G, s, g, t) { // titik jaring belakang dengan riak saat gol
    const rip = g ? g.rip[s] : 0, bx = g ? g.ball.x : 0, bz = g ? g.ball.z : 0, by = g ? GY - g.ball.y : 0
    return (u, v) => { // u: 0..1 sepanjang z, v: 0..1 ke atas
      const z = lerp(-GZ, GZ, u), y = lerp(0, G.hb, v); let dx = 0
      if (rip > .02) dx = G.d * Math.exp(-((z - bz) ** 2 + (y - by) ** 2) / 5500) * rip * 22 * Math.sin(t * 22)
      return [G.xb + dx, y, z]
    }
  }
  function goalBack(c, s, g, t) {
    const G = goalGeo(s), net = netPts(G, s, g, t), S = []
    const n = 18, m = 7
    for (let i = 0; i <= n; i++) S.push([net(i / n, 0), net(i / n, 1)])
    for (let j = 0; j <= m; j++) S.push([net(0, j / m), net(1, j / m)])
    for (let i = 0; i <= 10; i++) { const u = i / 10, z = lerp(-GZ, GZ, u); S.push([[G.xf, GH, z], net(u, 1)]) }
    for (let j = 0; j <= 6; j++) { const f = j / 6; S.push([[lerp(G.xf, G.xb, f), lerp(GH, G.hb, f), -GZ], [lerp(G.xf, G.xb, f), lerp(GH, G.hb, f), GZ]]) }
    for (let j = 0; j <= 6; j++) { const f = j / 6, x = lerp(G.xf, G.xb, f), y0 = 0, y1 = lerp(GH, G.hb, f); S.push([[x, y0, GZ], [x, y1, GZ]]) } // sisi jauh
    for (let i = 0; i <= 7; i++) { const f = i / 7; S.push([[G.xf, f * GH, GZ], [G.xb, f * G.hb, GZ]]) }
    lines(c, S, '#ffffff', 1.1, .5)
    lines(c, [[[G.xb, 0, GZ], [G.xb, G.hb, GZ]], [[G.xb, G.hb, -GZ], [G.xb, G.hb, GZ]], [[G.xf, GH, GZ], [G.xb, G.hb, GZ]], [[G.xf, GH, -GZ], [G.xb, G.hb, -GZ]], [[G.xb, 0, -GZ], [G.xb, G.hb, -GZ]]], '#d9dce6', 3.4)
    lines(c, [[[G.xf, 0, GZ], [G.xf, GH, GZ]]], OL, 11); lines(c, [[[G.xf, 0, GZ], [G.xf, GH, GZ]]], '#f7f7fa', 7.2)
  }
  function goalFront(c, s, g, t) {
    const G = goalGeo(s), S = []
    for (let j = 0; j <= 6; j++) { const f = j / 6, x = lerp(G.xf, G.xb, f), y1 = lerp(GH, G.hb, f); S.push([[x, 0, -GZ], [x, y1, -GZ]]) }
    for (let i = 0; i <= 7; i++) { const f = i / 7; S.push([[G.xf, f * GH, -GZ], [G.xb, f * G.hb, -GZ]]) }
    lines(c, S, '#ffffff', 1.1, .38)
    for (const [w, col] of [[11, OL], [7.2, '#f7f7fa']]) lines(c, [[[G.xf, 0, -GZ], [G.xf, GH, -GZ]], [[G.xf, GH, -GZ], [G.xf, GH, GZ]]], col, w)
  }
  function flags(P, T) {
    for (const [x, z] of [[GL, -PZ], [GL, PZ], [W - GL, -PZ], [W - GL, PZ]]) {
      const a = pj(x, 0, z), b = pj(x, 40, z); if (!a || !b) continue
      P.push({ d: a[3], f: (c) => { c.strokeStyle = '#f2f2f5'; c.lineWidth = 2.6 * a[2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.fillStyle = T.board[0]; c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0] + (x < 640 ? 1 : -1) * 18 * a[2], b[1] + 5 * a[2] + Math.sin(tick * 5 + x) * 1.5); c.lineTo(b[0], b[1] + 12 * a[2]); c.closePath(); c.fill() } })
    }
  }

  // ======================================================= STICKMAN 3D =======================================================
  const ground = (x, z, rx, rz, a, c) => { fillPoly(c, Array.from({ length: 14 }, (_, i) => [x + Math.cos(i / 14 * TAU) * rx, .3, z + Math.sin(i / 14 * TAU) * rz]), `rgba(0,0,0,${a})`) }
  function tube(c, a, b, w, col, lite = true) {
    const A = pj(a[0], a[1], a[2]), B = pj(b[0], b[1], b[2]); if (!A || !B) return
    const k = (A[2] + B[2]) / 2
    c.lineCap = 'round'; c.lineJoin = 'round'
    c.strokeStyle = OL; c.lineWidth = (w + 3) * k; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke()
    c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke()
    if (lite && w > 5) { c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = w * k * .26; c.beginPath(); c.moveTo(A[0] - w * k * .2, A[1] - w * k * .2); c.lineTo(B[0] - w * k * .2, B[1] - w * k * .2); c.stroke() }
  }
  function ball3(c, x, y, z, r, ang) {
    const P = pj(x, y, z); if (!P) return
    const R = r * P[2]
    c.save(); c.translate(P[0], P[1]); c.rotate(ang)
    c.fillStyle = '#f6f6f8'; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill()
    const s = R / BR
    c.fillStyle = '#16181f'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * 5.4 * s, Math.sin(a) * 5.4 * s) } c.closePath(); c.fill()
    c.save(); c.beginPath(); c.arc(0, 0, R - .6, 0, TAU); c.clip()
    c.strokeStyle = '#16181f'; c.lineWidth = 1.5 * s; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.moveTo(Math.cos(a) * 5.4 * s, Math.sin(a) * 5.4 * s); c.lineTo(Math.cos(a) * 10 * s, Math.sin(a) * 10 * s) } c.stroke()
    c.fillStyle = '#16181f'; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2 + TAU / 10; c.beginPath(); c.arc(Math.cos(a) * 14 * s, Math.sin(a) * 14 * s, 5.2 * s, 0, TAU); c.fill() }
    c.restore(); c.rotate(-ang)
    const g = c.createRadialGradient(-R * .35, -R * .4, R * .08, 0, 0, R); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(10,12,30,.38)')
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill()
    c.strokeStyle = OL; c.lineWidth = 2 * s; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke(); c.restore()
  }
  function head3(c, hp, r, o) { // o: {skin, hair, view:'side'|'front'|'back', f, band, smile}
    const P = pj(hp[0], hp[1], hp[2]); if (!P) return
    const R = r * P[2]; c.save(); c.translate(P[0], P[1])
    c.fillStyle = o.skin; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill()
    c.fillStyle = o.hair
    if (o.view === 'side') { c.save(); c.scale(o.f, 1); c.beginPath(); c.arc(-R * .1, -R * .1, R * 1.02, Math.PI * .72, Math.PI * 2.04); c.lineTo(-R * .62, -R * .2); c.closePath(); c.fill(); c.restore() }
    else if (o.view === 'back') { c.beginPath(); c.arc(0, -R * .04, R * 1.02, Math.PI * .9, Math.PI * 2.1); c.closePath(); c.fill() }
    else { c.beginPath(); c.arc(0, -R * .08, R * 1.02, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill() }
    if (o.band) { c.save(); c.beginPath(); c.arc(0, 0, R * .97, 0, TAU); c.clip(); c.fillStyle = o.band; c.fillRect(-R, -R * .5, R * 2, R * .3); c.restore() }
    const g = c.createRadialGradient(-R * .35, -R * .4, R * .1, 0, 0, R); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(10,12,30,.32)')
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill()
    c.strokeStyle = OL; c.lineWidth = 2.4 * (R / 14); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke()
    c.fillStyle = '#10131a'
    if (o.view === 'side') { c.beginPath(); c.arc(o.f * R * .4, R * .12, R * .13, 0, TAU); c.fill(); c.strokeStyle = '#10131a'; c.lineWidth = R * .1; c.beginPath(); c.arc(o.f * R * .36, R * .42, R * (o.smile ? .26 : .17), .15 * Math.PI, .85 * Math.PI); c.stroke() }
    else if (o.view === 'front') { c.beginPath(); c.arc(-R * .36, R * .08, R * .13, 0, TAU); c.arc(R * .36, R * .08, R * .13, 0, TAU); c.fill(); c.strokeStyle = '#10131a'; c.lineWidth = R * .1; c.beginPath(); c.arc(0, R * .34, R * .22, .15 * Math.PI, .85 * Math.PI); c.stroke() }
    c.restore()
  }
  // pemain pertandingan -> primitif yang bisa diurutkan menurut kedalaman
  function addPlayer(P, sh, p, team, ctxo) {
    const j = p.j; if (!j) return
    const f = p.face, z0 = p.z, kit = p.gk ? { ...GK } : team, shirt = kit.c1
    const J = (q, dz) => [q[0], GY - q[1], z0 + dz]
    const hip = J(j.hip, 0), shd = J(j.sh, 0), head = J(j.head, 0)
    const air = clamp(p.h / 140, 0, 1)
    sh.push((c) => { ground(p.x, z0, 26 * (1 - air * .4), 11 * (1 - air * .4), .3 - air * .12, c); if (ctxo.mark) { const A = pj(p.x, 0, z0); if (A) { c.save(); c.strokeStyle = ctxo.mark.color; c.lineWidth = 3 * A[2]; c.globalAlpha = .55 + .35 * Math.sin(tick * 8); const pts = screenPoly(Array.from({ length: 28 }, (_, i) => [p.x + Math.cos(i / 28 * TAU) * 36, .5, z0 + Math.sin(i / 28 * TAU) * 22])); c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); c.restore() } } })
    const dk = (col, d) => (d ? shade(col, -.32) : col)
    for (let i = 0; i < 2; i++) { // kaki
      const dz = i ? 9 : -9, far = i === 1, kn = J(j.knee[i], dz), ft = J(j.foot[i], dz), hp = [hip[0], hip[1], z0 + dz * .8]
      const sP = pj(kn[0], kn[1], kn[2]); if (!sP) continue
      P.push({ d: sP[3], f: (c) => {
        const sx = [lerp(hp[0], kn[0], .62), lerp(hp[1], kn[1], .62), lerp(hp[2], kn[2], .62)]
        tube(c, hp, kn, 7, dk(p.skin, far)); tube(c, [hp[0], hp[1] + 2, hp[2]], sx, 11.8, dk(kit.c2, far))
        tube(c, kn, ft, 6.4, dk(p.skin, far)); tube(c, [lerp(kn[0], ft[0], .5), lerp(kn[1], ft[1], .5), lerp(kn[2], ft[2], .5)], [ft[0], ft[1] + 1, ft[2]], 7.8, dk(kit.c3, far))
        tube(c, [ft[0] - f, ft[1] - 1, ft[2]], [ft[0] + f * 7, ft[1] - 2, ft[2]], 7, far ? '#16181f' : '#0d0f14', false)
      } })
    }
    for (let i = 0; i < 2; i++) { // lengan
      const dz = i ? 15 : -15, far = i === 1, el = J(j.elbow[i], dz), hd = J(j.hand[i], dz), sd = [shd[0], shd[1] - 2, z0 + dz * .6]
      const sP = pj(el[0], el[1], el[2]); if (!sP) continue
      P.push({ d: sP[3] + (far ? 1 : -1), f: (c) => {
        tube(c, sd, el, 7, dk(shirt, far)); tube(c, el, hd, 5.6, dk(p.skin, far))
        const H = pj(hd[0], hd[1], hd[2]); if (H) { c.fillStyle = p.gk ? kit.glove : dk(p.skin, far); c.strokeStyle = OL; c.lineWidth = 1.6 * H[2]; c.beginPath(); c.arc(H[0], H[1], (p.gk ? 5.8 : 3.6) * H[2], 0, TAU); c.fill(); c.stroke() }
      } })
    }
    const tP = pj(shd[0], shd[1], shd[2]); if (!tP) return
    P.push({ d: tP[3], f: (c) => { // badan + kepala
      tube(c, [shd[0], shd[1] + 1, z0], [hip[0], hip[1] - 3, z0], 15, shirt)
      tube(c, [shd[0], shd[1] - 2, z0], [head[0], head[1] - 11, z0], 5.4, p.skin)
      tube(c, [hip[0], hip[1] - 2, z0], [hip[0], hip[1] - 8, z0], 14, kit.c2, false)
      head3(c, head, 13.6, { skin: p.skin, hair: p.hair, view: 'side', f, band: kit.band || team.c1, smile: p.cel > 0 })
    } })
    if (ctxo.mark || p.chg > .02) ctxo.ov.push((c) => {
      const Hh = pj(head[0], head[1], z0); if (!Hh) return
      const k = clamp(Hh[2], .8, 1.6), hx = Hh[0], hy = Hh[1]
      if (ctxo.mark) {
        const by = hy - 30 * k + Math.sin(tick * 7) * 3
        c.fillStyle = ctxo.mark.color; c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(hx - 9 * k, by - 9 * k); c.lineTo(hx + 9 * k, by - 9 * k); c.lineTo(hx, by + 3 * k); c.closePath(); c.fill(); c.stroke()
        if (ctxo.mark.label) { c.font = font(13 * k, "'UI', Poppins"); c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#000a'; c.lineWidth = 3; c.strokeText(ctxo.mark.label, hx, by - 14 * k); c.fillText(ctxo.mark.label, hx, by - 14 * k) }
      }
      if (p.chg > .02) {
        const u = clamp(p.chg / .55, 0, 1), bx = hx - 24 * k, bY = hy - 48 * k, w = 48 * k
        c.fillStyle = '#0d0f14cc'; rr(c, bx - 2, bY - 2, w + 4, 11 * k, 5.5 * k); c.fill()
        const g = c.createLinearGradient(bx, 0, bx + w, 0); g.addColorStop(0, '#23a55a'); g.addColorStop(.6, '#f0b232'); g.addColorStop(1, '#f04747'); c.fillStyle = g; rr(c, bx, bY, w * u, 7 * k, 3.5 * k); c.fill()
      }
    })
  }

  // ======================================================= ADEGAN PERTANDINGAN =======================================================
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3), back = (t) => { t = clamp(t, 0, 1); const s = 1.9; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2) }
  function banner(c, text, sub, color, u, y = 215, size = 168) {
    c.save(); c.translate(W / 2, y); const s = lerp(2.4, 1, back(u * 3)); c.scale(s, s); c.globalAlpha = clamp(u * 6, 0, 1)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(size); c.lineJoin = 'round'
    c.strokeStyle = OL; c.lineWidth = 22; c.strokeText(text, 0, 0); if (color !== '#fff') { c.strokeStyle = '#fff'; c.lineWidth = 9; c.strokeText(text, 0, 0) }
    c.fillStyle = color; c.fillText(text, 0, 0)
    if (sub) { c.font = font(40); c.strokeStyle = OL; c.lineWidth = 10; c.strokeText(sub, 0, size * .62); c.fillStyle = '#fff'; c.fillText(sub, 0, size * .62) }
    c.restore()
  }
  function ptext(c, text, x, y, size, color = '#fff', alpha = 1) {
    c.save(); c.globalAlpha = alpha; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(size); c.lineJoin = 'round'; c.strokeStyle = OL; c.lineWidth = size * .22; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y); c.restore()
  }
  function night(c) { // gelap + sorot lampu stadion
    const T = TH(); if (!T.night) return
    c.save(); c.globalAlpha = T.night * .3; c.fillStyle = '#050a24'; c.fillRect(0, 0, W, H); c.restore()
    const A = pj(640, 0, 0); if (A) { const g = c.createRadialGradient(A[0], A[1] - 40, 20, A[0], A[1] - 40, 620); g.addColorStop(0, `rgba(255,255,220,${.13 * T.night})`); g.addColorStop(1, 'rgba(255,255,220,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H) }
  }
  function matchCam(g) {
    const now = performance.now(); let dt = (now - camT) / 1000; camT = now; dt = dt > 0 && dt < .1 ? dt : .016
    const b = g.ball
    let tx = clamp(b.x + b.vx * .22, 390, 890), dist = 900, hgt = 340, ang = 0
    if (g.phase === 'goal') { tx = clamp(b.x, 300, 980); dist = 700; hgt = 300; ang = Math.sin(g.pt * .8) * .38 * (b.x < 640 ? 1 : -1) }
    else if (g.phase === 'end') { dist = 780; hgt = 330 }
    const a = 1 - Math.exp(-dt * (g.phase === 'goal' ? 2.4 : 4.2))
    cam.x += (tx - cam.x) * a; cam.dist += (dist - cam.dist) * a; cam.h += (hgt - cam.h) * a; cam.ang += (ang - cam.ang) * a
    look(cam.x + (640 - cam.x) * .28 + Math.sin(cam.ang) * cam.dist, cam.h, -Math.cos(cam.ang) * cam.dist, cam.x, 120, 30, 1250)
    return cam.x
  }
  function match(c, g, o = {}) {
    const t = g.t; tick = t; if (!crowd) makeCrowd(g.teams); if (!bt) buildBoards()
    const T = TH(), sh = o.shake || 0; shx = sh ? (Math.random() - .5) * sh : 0; shy = sh ? (Math.random() - .5) * sh : 0
    const cx = matchCam(g); if (o.fx) o.fx.cx = cx
    sky(c)
    const hz = pj(cx, 0, 7000); const yh = hz ? hz[1] : H * .42
    pitchMatch(c); hills(c, yh)
    towers(c, T)
    stand(c, FAR, crowd.far, g.excite, t); stand(c, ENDL, crowd.end, g.excite, t); stand(c, ENDR, crowd.end, g.excite, t)
    boardsX(c, PZ + 24, -40, W + 40, 30, false); boardsZ(c, -42, -PZ, PZ, 30, 1); boardsZ(c, W + 42, -PZ, PZ, 30, -1)
    goalBack(c, 0, g, t); goalBack(c, 1, g, t)
    // bayangan & bola jejak
    const b = g.ball, by = GY - b.y
    const shadows = [], prims = [], ov = []
    for (const p of g.P) addPlayer(prims, shadows, p, g.teams[p.team], { mark: o.marks && o.marks(p), ov })
    flags(prims, T)
    const bh = clamp(by / 420, 0, 1)
    shadows.push((c2) => ground(b.x, b.z, 13 * (1 - bh * .45), 6 * (1 - bh * .45), .38, c2))
    if (b.sp > 600) { trail.push([b.x, by, b.z]); if (trail.length > 7) trail.shift() } else if (trail.length) trail.shift()
    for (const f of shadows) f(c)
    trail.forEach(([x, y, z], i) => { const P = pj(x, y, z); if (!P) return; c.globalAlpha = (i / trail.length) * .3; c.fillStyle = '#fff'; c.beginPath(); c.arc(P[0], P[1], BR * P[2] * (.5 + i / trail.length * .5), 0, TAU); c.fill() }); c.globalAlpha = 1
    const bp = pj(b.x, by, b.z); if (bp) prims.push({ d: bp[3], f: (c2) => ball3(c2, b.x, by, b.z, BR, b.ang) })
    prims.sort((a, d) => d.d - a.d)
    for (const q of prims) q.f(c)
    goalFront(c, 0, g, t); goalFront(c, 1, g, t)
    boardsX(c, -PZ - 26, -40, W + 40, 30, false)
    o.fx && o.fx.draw(c, (x, y, z) => { const P = pj(x, GY - y, z); return P ? [P[0], P[1], P[2]] : [-999, -999, 0] })
    night(c)
    for (const f of ov) f(c)
    // teks
    c.save()
    if (g.phase === 'goal') { banner(c, 'GOL!', g.teams[g.last_scorer].name.toUpperCase(), g.teams[g.last_scorer].c1, g.pt / 2.4, 205, 168) }
    else if (g.phase === 'ready') { const u = g.pt / 1.35; if (u < .72) ptext(c, 'SIAP...', W / 2, 150, 70, '#fff', clamp(u * 6, 0, 1)); else ptext(c, 'MULAI!', W / 2, 150, 86, '#ffe27a', 1) }
    else if (g.phase === 'half') banner(c, 'BABAK PERTAMA SELESAI', g.score[0] + ' - ' + g.score[1], '#fff', g.pt / 2.4, 210, 70)
    else if (g.phase === 'end') banner(c, 'PELUIT PANJANG', g.score[0] + ' - ' + g.score[1], '#fff', Math.min(1, g.pt / 1), 210, 92)
    c.restore()
  }

  // ======================================================= ADEGAN PENALTI (kamera di belakang penendang) =======================================================
  const GX0 = 340, GX1 = 940, GBAR = 170, GGND = 430, GZP = 900, SPOT = 600
  const GW = (GX1 - GX0) / 2, GHP = GGND - GBAR
  // rangka manusia dari depan / belakang. o: {x, y (pinggul), z, sc, view, tilt, arms, legs}
  function rig(P, o) {
    const sc = o.sc, T = o.tilt || 0, ct = Math.cos(T), st = Math.sin(T)
    const L = (lx, ly, lz = 0) => [o.x + (lx * ct + ly * st) * sc, o.y + (-lx * st + ly * ct) * sc, o.z + lz * sc]
    const hip = L(0, 0), sh = L(0, 30), head = L(0, 50)
    const d = pj(...L(0, 20)); if (!d) return
    const kit = o.kit, view = o.view
    const arms = o.arms, legs = o.legs
    const limb = (a, b, w, col, far = false) => (c) => tube(c, a, b, w * sc, far ? shade(col, -.3) : col)
    const items = []
    legs.forEach((lg, i) => { items.push({ d: pj(...L(lg.k[0], lg.k[1], lg.k[2] || 0))?.[3] ?? d[3], f: (c) => { const hp = L(i ? 8 : -8, 0), kn = L(...lg.k), ft = L(...lg.f); tube(c, hp, kn, 11 * sc, kit.c2); tube(c, kn, ft, 8.4 * sc, kit.c3); tube(c, ft, L(lg.f[0], lg.f[1] - 3, (lg.f[2] || 0) + (view === 'back' ? 6 : -6)), 8.6 * sc, '#0d0f14', false) } }) })
    arms.forEach((ar, i) => { items.push({ d: d[3] + (view === 'back' ? -2 : 2), f: (c) => { const s0 = L(i ? 12 : -12, 27), el = L(...ar.e), hd = L(...ar.h); tube(c, s0, el, 8 * sc, kit.c1); tube(c, el, hd, 6.4 * sc, o.skin); const Hh = pj(...hd); if (Hh) { c.fillStyle = o.glove || o.skin; c.strokeStyle = OL; c.lineWidth = 1.8 * Hh[2]; c.beginPath(); c.arc(Hh[0], Hh[1], (o.glove ? 7.2 : 4.6) * sc * Hh[2], 0, TAU); c.fill(); c.stroke() } } }) })
    items.push({ d: d[3], f: (c) => { tube(c, sh, hip, 21 * sc, kit.c1); tube(c, hip, L(0, -6), 19 * sc, kit.c2, false); tube(c, L(0, 32), L(0, 40), 7 * sc, o.skin); head3(c, head, 13.4 * sc, { skin: o.skin, hair: o.hair, view, f: 1, band: o.band }) } })
    // pemain "belakang" (menjauh dari kamera) digambar dulu
    items.sort((a, b) => b.d - a.d); for (const it of items) P.push({ d: it.d + (o.bias || 0), f: it.f })
  }
  function pen(c, s, o = {}) {
    const t = s.t; tick = t; if (!crowd) makeCrowd(s.teams); if (!bt) buildBoards()
    const T = TH(), sh = o.shake || 0; shx = sh ? (Math.random() - .5) * sh : 0; shy = sh ? (Math.random() - .5) * sh : 0
    if (o.fx) o.fx.cx = 640
    look(640, 110, 0, 640, 110, GZP, 900)
    sky(c)
    const hz = pj(640, 0, 9000); pitchPen(c); hills(c, hz ? hz[1] : 300)
    stand(c, PENSTAND, crowd.pen, o.excite || 0, t)
    boardsX(c, 1030, -1800, 3100, 60, false, 480)
    // gawang
    const gz0 = GZP, gz1 = GZP + 110, X0 = GX0, X1 = GX1, hb = GHP * .86
    const rip = o.rip || 0, sx = s.shot ? s.shot.x : 640, sy = s.shot ? GGND - s.shot.y : 100
    const net = (u, v) => { const x = lerp(X0, X1, u), y = lerp(0, hb, v); const dz = rip > .01 ? Math.exp(-(((x - sx) ** 2) + ((y - sy) ** 2)) / 14000) * rip * 26 * Math.sin(t * 24) : 0; return [x, y, gz1 + dz] }
    const S = []
    for (let i = 0; i <= 26; i++) S.push([net(i / 26, 0), net(i / 26, 1)])
    for (let j = 0; j <= 9; j++) S.push([net(0, j / 9), net(1, j / 9)])
    for (let i = 0; i <= 13; i++) { const x = lerp(X0, X1, i / 13); S.push([[x, GHP, gz0], net(i / 13, 1)]) }
    for (let j = 0; j <= 6; j++) { const f = j / 6; S.push([[X0, lerp(GHP, hb, f), lerp(gz0, gz1, f)], [X1, lerp(GHP, hb, f), lerp(gz0, gz1, f)]]) }
    for (const x of [X0, X1]) for (let j = 0; j <= 6; j++) { const f = j / 6; S.push([[x, 0, lerp(gz0, gz1, f)], [x, lerp(GHP, hb, f), lerp(gz0, gz1, f)]]) }
    for (const x of [X0, X1]) for (let i = 0; i <= 8; i++) { const f = i / 8; S.push([[x, f * GHP, gz0], [x, f * hb, gz1]]) }
    lines(c, S, '#ffffff', 1.4, .55)
    lines(c, [[[X0, 0, gz1], [X0, hb, gz1]], [[X1, 0, gz1], [X1, hb, gz1]], [[X0, hb, gz1], [X1, hb, gz1]], [[X0, GHP, gz0], [X0, hb, gz1]], [[X1, GHP, gz0], [X1, hb, gz1]]], '#d9dce6', 4)
    // ---- tokoh & bola (urut kedalaman) ----
    const prims = [], shadows = []
    const st = s.teams[s.k % 2], kt = s.teams[1 - (s.k % 2)], kp = s.keeper
    const tilt = kp.dive ? clamp((kp.x - 640) / 230, -1, 1) * 1.15 : 0
    const upk = kp.dive ? clamp((392 - kp.y) / 120, 0, 1) : 0
    const kcx = kp.x, kcy = GGND - kp.y + 62 + (kp.dive ? 0 : 0)
    const gk = { x: kcx, y: Math.max(kcy - 0, 36), z: gz0 - 22, sc: 1.55, tilt, view: 'front', kit: { c1: '#2b2f3a', c2: '#2b2f3a', c3: '#2b2f3a' }, skin: '#f1c9a0', hair: '#17120d', glove: '#c6f432', band: kt.c1 }
    const sw = Math.sin(t * 6) * .06
    const dive = kp.dive
    gk.arms = dive ? [{ e: [-12, 52 + 12 * upk], h: [-14, 74 + 16 * upk] }, { e: [12, 52 + 12 * upk], h: [14, 74 + 16 * upk] }] : [{ e: [-26, 20 + sw * 20], h: [-33, 8 + sw * 20] }, { e: [26, 20 - sw * 20], h: [33, 8 - sw * 20] }]
    gk.legs = dive ? [{ k: [-10, -22], f: [-13, -46] }, { k: [10, -22], f: [13, -46] }] : [{ k: [-14, -22], f: [-19, -46] }, { k: [14, -22], f: [19, -46] }]
    gk.y = dive ? kcy : 46 * 1.55 + 0
    if (!dive) gk.y = 70
    shadows.push((c2) => ground(kcx, gz0 - 22, 44, 14, .3, c2))
    rig(prims, gk)
    // penendang dari belakang
    const kk = s.phase === 'fly' && s.shot ? s.shot.t : (s.phase === 'result' ? 9 : 0), run = s.phase === 'aim' && s.hold ? s.pow : 0
    const swing = s.phase === 'fly' || s.phase === 'result' ? (kk < .22 ? ease(kk / .1) * (kk > .1 ? clamp(1 - (kk - .1) / .12, 0, 1) : 1) : 0) : 0
    const back0 = s.phase === 'aim' ? -run * .9 : 0, ang = swing * 1.25 + back0
    const px0 = 640 - 52, pz0 = SPOT - 64
    const lk = (a, kn) => ({ k: [-8 + 18, -22 * Math.cos(a), 22 * Math.sin(a)], f: [-8 + 18, -22 * Math.cos(a) - 22 * Math.cos(a - kn), 22 * Math.sin(a) + 22 * Math.sin(a - kn)] })
    const rl = (() => { const a = ang, kn = swing > 0 ? .1 : .25 + Math.abs(back0) * .5; return { k: [0, -22 * Math.cos(a), 22 * Math.sin(a)], f: [0, -22 * Math.cos(a) - 22 * Math.cos(a - kn), 22 * Math.sin(a) + 22 * Math.sin(a - kn)] } })()
    void lk
    const pl = { x: px0, y: 70 * .62, z: pz0, sc: .92, view: 'back', kit: st, skin: '#d9a273', hair: '#17120d', band: null, bias: 0 }
    pl.legs = [{ k: [-7, -22, 0], f: [-8, -45, 0] }, { k: [0, rl.k[1], rl.k[2]], f: [0, rl.f[1], rl.f[2]] }]
    pl.legs[1].k[0] = 8 + swing * 22; pl.legs[1].f[0] = 8 + swing * 46
    pl.arms = [{ e: [-27, 14], h: [-33, 0] }, { e: [27, 14 - swing * 6], h: [33, 0 + swing * 8] }]
    const showP = s.phase !== 'result' || (s.shot && s.shot.res && s.pt < 1.2)
    if (showP) { shadows.push((c2) => ground(px0, pz0, 36, 12, .3, c2)); rig(prims, pl) }
    // bola
    let bx = 640, byy = 11, bz = SPOT
    if (s.phase === 'fly' && s.shot) { const u = clamp(s.shot.t / s.shot.fly, 0, 1); bx = lerp(640, s.shot.x, u); byy = Math.max(11, lerp(11, GGND - s.shot.y, u) + Math.sin(u * Math.PI) * 26); bz = lerp(SPOT, GZP, u) }
    else if (s.phase === 'result' && s.shot) {
      const sh2 = s.shot, tt = s.pt; bx = sh2.x; byy = Math.max(11, GGND - sh2.y); bz = GZP
      if (sh2.res === 'goal') { bz = GZP + Math.min(tt * 240, 80); byy = Math.max(11, byy - tt * tt * 160) }
      else if (sh2.res === 'save') { bz = GZP - tt * 330; byy = Math.max(11, byy - tt * tt * 260); bx = sh2.x + (sh2.x - kp.x) * tt * .9 }
      else if (sh2.res === 'post') { bx = s.ball.x; byy = Math.max(11, GGND - s.ball.y); bz = GZP - tt * 200 }
      else { bz = GZP + tt * 420; byy = Math.max(11, byy + (sh2.res === 'over' ? tt * 80 : 0) - tt * tt * 60) }
    }
    const spinning = s.phase === 'fly' || s.phase === 'result'
    shadows.push((c2) => ground(bx, bz, 11 * (1 - clamp(byy / 400, 0, .5)), 5, .38, c2))
    const bp = pj(bx, byy, bz); if (bp) prims.push({ d: bp[3], f: (c2) => ball3(c2, bx, byy, bz, 11, t * (spinning ? 12 : 0)) })
    for (const f of shadows) f(c)
    prims.sort((a, d) => d.d - a.d); for (const q of prims) q.f(c)
    // bingkai gawang (depan)
    for (const [w, col] of [[15, OL], [10, '#f7f7fa']]) lines(c, [[[X0, 0, gz0], [X0, GHP, gz0]], [[X0, GHP, gz0], [X1, GHP, gz0]], [[X1, GHP, gz0], [X1, 0, gz0]]], col, w)
    o.fx && o.fx.draw(c, (x, y) => [x, y, 1])
    night(c)
    // bidikan & tenaga
    if (s.phase === 'aim' && s.human[s.k % 2]) {
      const sp = 6 + 62 * s.pow * s.pow
      c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.globalAlpha = .95; c.setLineDash([7, 6]); c.beginPath(); c.arc(s.aim.x, s.aim.y, sp + 12, 0, TAU); c.stroke(); c.setLineDash([])
      c.beginPath(); c.moveTo(s.aim.x - 18, s.aim.y); c.lineTo(s.aim.x + 18, s.aim.y); c.moveTo(s.aim.x, s.aim.y - 18); c.lineTo(s.aim.x, s.aim.y + 18); c.stroke(); c.globalAlpha = 1
      c.fillStyle = '#0d0f14cc'; rr(c, 428, 540, 424, 14, 7); c.fill()
      const g = c.createLinearGradient(430, 0, 850, 0); g.addColorStop(0, '#23a55a'); g.addColorStop(.6, '#f0b232'); g.addColorStop(1, '#f04747'); c.fillStyle = g; rr(c, 431, 543, 418 * s.pow, 8, 4); c.fill()
    }
    if (s.phase === 'aim' && s.human[1 - (s.k % 2)] && !s.dived) ptext(c, 'TEKAN ARAH UNTUK MENYELAM!', W / 2, 118, 40, '#fff', .55 + .45 * Math.sin(t * 8))
    if (s.phase === 'intro') ptext(c, 'PENALTI ' + (Math.floor(s.k / 2) + 1) + ' — ' + s.teams[s.k % 2].name.toUpperCase(), W / 2, 118, 52, st.c1)
    if (s.phase === 'result' && s.text) { const gol = s.shot.res === 'goal'; banner(c, s.text.toUpperCase(), '', gol ? '#ffe27a' : '#fff', s.pt / 1.4, 215, gol ? 150 : 100) }
    if (s.phase === 'over') banner(c, s.teams[s.winner].name.toUpperCase() + ' MENANG', s.goals[0] + ' - ' + s.goals[1], s.teams[s.winner].c1, Math.min(1, s.pt), 215, 90)
  }
  return { init(th, teams) { theme = THEMES[th] ? th : 'siang'; makeCrowd(teams); buildBoards(); trail = []; cam.x = 640; cam.dist = 900; cam.h = 340; cam.ang = 0; camT = performance.now() }, setScale() {}, rebuild() { buildBoards() }, match, pen, banner, ptext, THEMES, get tick() { return tick } }
})()
