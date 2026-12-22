// Gambar FOOTBALL 3D: mesin render perspektif kecil yang digambar langsung di kanvas 2D (tanpa library, tanpa gambar).
// Dunia 3D: X = panjang lapangan, Y = tinggi (ke atas), Z = lebar lapangan / kedalaman (menjauh dari kamera). Kamera bergerak mengikuti bola.
// Isi: stadion bertingkat + penonton 3D, rumput bergaris, gawang berjaring, pemain stickman 3D, bola berputar, adegan adu penalti dari belakang penendang.
window.FbArt = (() => {
  'use strict'
  const W = 1280, H = 640, BR = 14, TAU = Math.PI * 2, NEAR = 24
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t
  const OL = '#0d0f14'
  const THEMES = {
    siang: { sky: ['#4d9bf0', '#aedcff', '#e8f6ff'], sun: ['#fff6c2', 220, 90, 52], stand: ['#a3abbd', '#7d869c', '#646d84'], hill: '#6ea3b4', grass: ['#2f9a3e', '#3bab4a'], night: 0, board: ['#e5484d', '#3b82f6', '#f59e0b', '#22c55e', '#a855f7'] },
    senja: { sky: ['#262a63', '#d9526b', '#ffb260'], sun: ['#ffd9a0', 1000, 250, 46], stand: ['#7a6c8e', '#5d5273', '#483f5e'], hill: '#4d3b63', grass: ['#2a8745', '#339852'], night: .25, board: ['#f59e0b', '#a855f7', '#e5484d', '#22c55e', '#3b82f6'] },
    malam: { sky: ['#04081c', '#0d1a45', '#1b2f66'], moon: [1010, 96], stand: ['#3b4566', '#2c3552', '#212843'], hill: '#0b1330', grass: ['#1f7a3b', '#298a47'], night: 1, board: ['#3b82f6', '#22c55e', '#e5484d', '#facc15', '#a855f7'] }
  }
  const TXT = ['ZETA', 'FOOTBALL', 'GOL!', 'ARENA', 'LIGA', 'BOLA', 'SPORT', 'JUARA']
  const GK = { c1: '#2b2f3a', c2: '#2b2f3a', c3: '#2b2f3a', glove: '#c6f432' }
  let theme = 'siang', crowd = null, bt = null, tick = 0, shx = 0, shy = 0, trail = []
  const cam = { cx: 0, cz: 0, zoom: 1, init: false, pn: 0, kind: 'o', yaw: 0, yawOn: false, bl: 0, last: null, from: null }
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
    // titik potong dibuat sedikit di depan bidang dekat (tanpa ini pj() bisa menolaknya karena pembulatan)
    const n = pts.length, ds = pts.map((p) => depth(p[0], p[1], p[2])), out = []
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], da = ds[i], db = ds[(i + 1) % n]
      if (da >= NEAR) out.push(a)
      if ((da >= NEAR) !== (db >= NEAR)) { const t = (NEAR + .02 - da) / (db - da); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]) }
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
    crowd = { far: grp(mk(9, 150)), end: grp(mk(6, 60)), near: grp(mk(6, 150)), pen: grp(mk(14, 90)) }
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
    const A = pj(cam.cx || 0, 0, 0); if (A) { const g = c.createRadialGradient(A[0], A[1] - 40, 20, A[0], A[1] - 40, 620); g.addColorStop(0, `rgba(255,255,220,${.13 * T.night})`); g.addColorStop(1, 'rgba(255,255,220,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H) }
  }
  // ======================================================= LAPANGAN PENUH (kamera miring dari atas, gaya Stickman Soccer) =======================================================
  const F = window.FBGame, PX = F.PX, PZW = F.PZ, GWd = F.GW, GHt = F.GHT, GDp = F.GD, BOXX = F.BOXX, BOXZ = F.BOXZ, SIXX = F.SIXX, SIXZ = F.SIXZ, PSPOT = F.SPOT, CIRC = F.CIRC
  const FAR = { N: 8, TY: 34, TD: 36, sc: 1.3, p: (u, y, d) => [lerp(-PX - 520, PX + 520, u), y, PZW + 140 + d] }
  const NEARS = { N: 6, TY: 34, TD: 36, sc: 1.3, p: (u, y, d) => [lerp(-PX - 520, PX + 520, u), y, -PZW - 140 - d] }
  const ENDL = { N: 6, TY: 34, TD: 36, sc: 1.3, p: (u, y, d) => [-PX - 150 - d, y, lerp(-PZW - 160, PZW + 160, u)] }
  const ENDR = { N: 6, TY: 34, TD: 36, sc: 1.3, p: (u, y, d) => [PX + 150 + d, y, lerp(-PZW - 160, PZW + 160, u)] }
  const sstep = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u) }
  const rectPts = (x0, z0, x1, z1, y = 0) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]
  const FRONT = { eye: 600, back: 350, tz: 30, f: 900 }

  // pose kamera permainan dari titik fokus (cx, cz) dan zoom
  function gamePose(cx, cz, zoom) {
    const tz = clamp(cz * .95 - 70, -PZW + 30, PZW - 150) // titik pandang agak di depan bola -> bola tampil di atas tengah layar, sisi bawah lapangan terlihat
    return { ex: cx, ey: FRONT.eye * zoom, ez: tz - FRONT.back * zoom, tx: cx, ty: 0, tz, f: FRONT.f * (1 + (cam.pn || 0) * .06) }
  }
  // ===== KAMERA =====
  // 'belakang' = kamera di belakang kepala pemain yang dikendalikan (mengikuti arah hadap) · 'atas' = kamera miring dari atas (lama)
  // offset: back = jarak di belakang pemain · height = tinggi kamera · side = geser kiri(-)/kanan(+) · fov = panjang fokus (besar = zoom) · follow = kecepatan kamera ikut berputar
  const CAMD = { mode: 'atas', back: 190, height: 105, side: 0, fov: 800, follow: .6 }
  const CAMDEF = Object.assign({}, CAMD)
  const camIn = { x: 0, y: 0 } // stik mentah (relatif layar): atas = maju
  function overheadPose(g, dt) {
    const b = g.ball
    let fx = b.x + b.vx * .26, fz = b.z + b.vz * .1, n = 1
    for (let t = 0; t < 2; t++) {
      const a = g.human[t] ? g.act[t] : null
      if (a && Math.hypot(a.x - b.x, a.z - b.z) < 700) { fx += a.x; fz += a.z; n++ }
    }
    fx /= n; fz /= n
    let zoom = 1
    if (b.sp > 620) zoom = 1.07
    if (g.phase === 'goal') zoom = .84
    else if (g.phase === 'end' || g.phase === 'half') zoom = 1.1
    else if (g.phase === 'set') zoom = .96
    const tx = clamp(fx, -PX + 300, PX - 300), tz = clamp(fz, -PZW + 140, PZW - 140)
    if (!cam.init) { cam.cx = tx; cam.cz = tz; cam.zoom = zoom; cam.init = true }
    cam.pn *= Math.exp(-dt * 5)
    const a = 1 - Math.exp(-dt * (g.phase === 'goal' ? 2.2 : 4.4))
    cam.cx += (tx - cam.cx) * a; cam.cz += (tz - cam.cz) * a; cam.zoom += (zoom - cam.zoom) * (1 - Math.exp(-dt * 2.4))
    return gamePose(cam.cx, cam.cz, cam.zoom)
  }
  // pemain yang kameranya diikuti: pemain manusia (1 pemain saja; mode 2 pemain tetap kamera atas). Kiper yang memegang bola / mengambil tendangan gawang ikut.
  function chaseSubject(g) {
    return null // kamera belakang kepala dihapus: selalu kamera atas
    if (g.two || CAMD.mode !== 'belakang') return null
    if (g.phase !== 'play' && g.phase !== 'set' && g.phase !== 'ready') return null
    const t = g.human[0] ? 0 : g.human[1] ? 1 : -1; if (t < 0) return null
    if (g.phase === 'set' && g.sp && g.sp.team === t && g.sp.taker.gk) return g.sp.taker
    if (g.phase === 'play' && g.owner && g.owner.gk && g.owner.team === t) return g.owner
    return g.act[t] || null
  }
  function chasePose(p, dt) {
    const D = CAMD, want = Math.atan2(p.dz, p.dx)
    if (!cam.yawOn) { cam.yaw = want; cam.yawOn = true }
    const df = angDiff(cam.yaw, want), mag = Math.hypot(camIn.x, camIn.y)
    // kamera ikut berputar hanya saat stik ke depan / diam. Stik ke belakang atau murni ke samping: kamera diam (supaya tidak berputar-putar sendiri)
    const k = mag < .2 ? .6 : camIn.y < .25 ? 0 : clamp(camIn.y, 0, 1)
    if (Math.abs(df) > .03) cam.yaw += df * (1 - Math.exp(-D.follow * 3.6 * k * dt))
    const fx = Math.cos(cam.yaw), fz = Math.sin(cam.yaw), rx = fz, rz = -fx
    const ex = clamp(p.x - fx * D.back + rx * D.side, -PX - 140, PX + 140), ez = clamp(p.z - fz * D.back + rz * D.side, -PZW - 100, PZW + 100)
    cam.cx = p.x; cam.cz = p.z; cam.zoom = 1; cam.pn *= Math.exp(-dt * 5)
    const look = 300
    return { ex, ey: D.height, ez, tx: p.x + fx * look + rx * D.side, ty: 14, tz: p.z + fz * look + rz * D.side, f: D.fov * (1 + (cam.pn || 0) * .06) }
  }
  const mixPose = (a, b, u) => { const o = {}; for (const k of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz', 'f']) o[k] = lerp(a[k], b[k], u); return o }
  function followCam(g, dt) {
    const over = overheadPose(g, dt), p = chaseSubject(g)
    let pose = over, kind = 'o'
    if (p) { pose = chasePose(p, dt); kind = 'c' } else cam.yawOn = false
    if (cam.kind !== kind) { if (cam.last) { cam.from = cam.last; cam.bl = 1 } cam.kind = kind }
    if (cam.bl > 0 && cam.from) { cam.bl = Math.max(0, cam.bl - dt * 2.2); pose = mixPose(pose, cam.from, sstep(cam.bl)) }
    cam.last = pose
    return pose
  }
  const INTRO = [
    { t: 0, ex: 0, ey: 3700, ez: -1100, tx: 0, ty: 0, tz: 0, f: 600 },
    { t: 1.9, ex: 0, ey: 1750, ez: -760, tx: 0, ty: 0, tz: 40, f: 760 },
    { t: 3.8, ex: -60, ey: 330, ez: -740, tx: 0, ty: 54, tz: 120, f: 900 },
    { t: 5.6 }
  ]
  function introPose(t) {
    INTRO[3] = Object.assign({ t: 5.6 }, gamePose(0, 0, 1))
    let i = 0; while (i < 2 && t > INTRO[i + 1].t) i++
    const a = INTRO[i], b = INTRO[i + 1], u = sstep((t - a.t) / (b.t - a.t)), o = {}
    for (const k of ['ex', 'ey', 'ez', 'tx', 'ty', 'tz', 'f']) o[k] = lerp(a[k], b[k], u)
    return o
  }

  function pitchFull(c) {
    const T = TH()
    groundPlane(c, -9000, 9000)
    fillPoly(c, rectPts(-PX - 160, -PZW - 150, PX + 160, PZW + 150), shade(T.grass[0], -.24))
    fillPoly(c, rectPts(-PX, -PZW, PX, PZW), T.grass[0])
    const n = 20, sw = 2 * PX / n
    for (let i = 0; i < n; i += 2) fillPoly(c, rectPts(-PX + i * sw, -PZW, -PX + (i + 1) * sw + .6, PZW), shade(T.grass[1], .05))
    const L = [], R = (x0, z0, x1, z1) => { L.push([[x0, 0, z0], [x1, 0, z0]], [[x1, 0, z0], [x1, 0, z1]], [[x1, 0, z1], [x0, 0, z1]], [[x0, 0, z1], [x0, 0, z0]]) }
    R(-PX, -PZW, PX, PZW); L.push([[0, 0, -PZW], [0, 0, PZW]])
    R(-PX, -BOXZ, -PX + BOXX, BOXZ); R(PX - BOXX, -BOXZ, PX, BOXZ); R(-PX, -SIXZ, -PX + SIXX, SIXZ); R(PX - SIXX, -SIXZ, PX, SIXZ)
    polyline(arcPts(0, 0, CIRC, 0, TAU, 72)).forEach((s) => L.push(s))
    const da = Math.acos((BOXX - PSPOT) / CIRC)
    polyline(arcPts(-PX + PSPOT, 0, CIRC, -da, da, 22)).forEach((s) => L.push(s)); polyline(arcPts(PX - PSPOT, 0, CIRC, Math.PI - da, Math.PI + da, 22)).forEach((s) => L.push(s))
    const q = Math.PI / 2
    polyline(arcPts(-PX, -PZW, 26, 0, q, 8)).forEach((s) => L.push(s)); polyline(arcPts(-PX, PZW, 26, -q, 0, 8)).forEach((s) => L.push(s))
    polyline(arcPts(PX, -PZW, 26, q, Math.PI, 8)).forEach((s) => L.push(s)); polyline(arcPts(PX, PZW, 26, Math.PI, Math.PI + q, 8)).forEach((s) => L.push(s))
    lines(c, L, '#ffffff', 4.8, 1)
    for (const x of [0, -PX + PSPOT, PX - PSPOT]) fillPoly(c, arcPts(x, 0, 5.5, 0, TAU, 12).slice(0, 12), '#ffffffee')
  }
  function haze(c) { // kabut tipis di kejauhan + vinyet supaya lapangan terasa dalam
    const g = c.createLinearGradient(0, 0, 0, H * .5); g.addColorStop(0, 'rgba(10,30,12,.22)'); g.addColorStop(1, 'rgba(10,30,12,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H)
    if (QL >= 2) return; const v = c.createRadialGradient(W / 2, H * .55, H * .35, W / 2, H * .55, H * 1.0); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.16)'); c.fillStyle = v; c.fillRect(0, 0, W, H)
  }
  function towersM(c, T) {
    for (const [x, z] of [[-PX - 380, PZW + 330], [PX + 380, PZW + 330], [-PX - 380, -PZW - 330], [PX + 380, -PZW - 330]]) {
      const B = pj(x, 0, z), A = pj(x, 520, z); if (!A || !B) continue
      c.strokeStyle = shade(T.stand[2], -.2); c.lineWidth = 9 * A[2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(B[0], B[1]); c.lineTo(A[0], A[1]); c.stroke()
      const k = A[2]; c.save(); c.translate(A[0], A[1]); c.fillStyle = '#2a2f40'; c.fillRect(-44 * k, -16 * k, 88 * k, 34 * k)
      c.fillStyle = T.night > .5 ? '#fff8c8' : '#d9dcc8'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc((-31 + i * 20) * k, (-6 + j * 15) * k, 6.5 * k, 0, TAU); c.fill() }
      if (T.night > 0) { const g = c.createRadialGradient(0, 0, 0, 0, 0, 160 * k); g.addColorStop(0, `rgba(255,248,200,${.5 * T.night + .08})`); g.addColorStop(1, 'rgba(255,248,200,0)'); c.fillStyle = g; c.fillRect(-160 * k, -160 * k, 320 * k, 320 * k) }
      c.restore()
    }
  }
  function roof(c, alpha, eyeY) { // kanopi tribun (terlihat saat sinematik pembuka)
    if (alpha < .02) return
    const y0 = 470, oX = PX + 700, oZ = PZW + 520, iX = PX + 300, iZ = PZW + 230, top = eyeY > y0
    c.save(); c.globalAlpha = alpha
    const quad = (a, b, col) => fillPoly(c, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[2], y0 + 40, b[3]], [a[2], y0 + 40, a[3]]], col)
    const colA = top ? '#eef1f7' : '#262a35', colB = top ? '#d3d9e6' : '#323847', colC = top ? '#e2e6f0' : '#2c303c'
    fillPoly(c, [[-oX, y0, oZ], [oX, y0, oZ], [iX, y0 + 40, iZ], [-iX, y0 + 40, iZ]], colA)
    fillPoly(c, [[-oX, y0, -oZ], [oX, y0, -oZ], [iX, y0 + 40, -iZ], [-iX, y0 + 40, -iZ]], colB)
    fillPoly(c, [[-oX, y0, -oZ], [-oX, y0, oZ], [-iX, y0 + 40, iZ], [-iX, y0 + 40, -iZ]], colC)
    fillPoly(c, [[oX, y0, -oZ], [oX, y0, oZ], [iX, y0 + 40, iZ], [iX, y0 + 40, -iZ]], colC)
    lines(c, [[[-iX, y0 + 40, -iZ], [iX, y0 + 40, -iZ]], [[iX, y0 + 40, -iZ], [iX, y0 + 40, iZ]], [[iX, y0 + 40, iZ], [-iX, y0 + 40, iZ]], [[-iX, y0 + 40, iZ], [-iX, y0 + 40, -iZ]]], '#1b1e27', 6, .8)
    c.restore(); void quad
  }

  // ----- gawang 3D (sisi sx: -1 kiri, 1 kanan). Bagian jauh digambar sebelum pemain, bagian dekat sesudahnya -----
  function netFn(sx, g, t) {
    const xf = sx * PX, xb = sx * (PX + GDp), hb = GHt - 8, rip = g ? g.rip[sx < 0 ? 0 : 1] : 0, bz = g ? g.ball.z : 0, by = g ? g.ball.y : 0
    const dz = (z, y) => (rip > .02 ? sx * Math.exp(-((z - bz) ** 2 + (y - by) ** 2) / 4200) * rip * 15 * Math.sin(t * 22) : 0)
    return { xf, xb, hb, back: (u, v) => { const z = lerp(-GWd, GWd, u), y = lerp(0, hb, v); return [xb + dz(z, y), y, z] } }
  }
  function goalBack(c, sx, g, t) {
    const N = netFn(sx, g, t), S = [], n = 14, m = 5
    fillPoly(c, [[N.xb, 0, -GWd], [N.xb, 0, GWd], [N.xb, N.hb, GWd], [N.xb, N.hb, -GWd]], 'rgba(255,255,255,.07)')
    for (let i = 0; i <= n; i++) S.push([N.back(i / n, 0), N.back(i / n, 1)])
    for (let j = 0; j <= m; j++) S.push([N.back(0, j / m), N.back(1, j / m)])
    for (let i = 0; i <= 8; i++) { const z = lerp(-GWd, GWd, i / 8); S.push([[N.xf, GHt, z], N.back(i / 8, 1)]) } // atap jaring
    for (let j = 0; j <= 5; j++) { const f = j / 5; S.push([[lerp(N.xf, N.xb, f), lerp(GHt, N.hb, f), -GWd], [lerp(N.xf, N.xb, f), lerp(GHt, N.hb, f), GWd]]) }
    for (let j = 0; j <= 5; j++) { const f = j / 5, x = lerp(N.xf, N.xb, f); S.push([[x, 0, GWd], [x, lerp(GHt, N.hb, f), GWd]]) } // sisi jauh
    for (let i = 0; i <= 5; i++) { const f = i / 5; S.push([[N.xf, f * GHt, GWd], [N.xb, f * N.hb, GWd]]) }
    lines(c, S, '#ffffff', 1.0, .55)
    lines(c, [[[N.xb, 0, GWd], [N.xb, N.hb, GWd]], [[N.xb, N.hb, -GWd], [N.xb, N.hb, GWd]], [[N.xf, GHt, GWd], [N.xb, N.hb, GWd]], [[N.xf, GHt, -GWd], [N.xb, N.hb, -GWd]], [[N.xb, 0, -GWd], [N.xb, N.hb, -GWd]]], '#d9dce6', 3)
    lines(c, [[[N.xf, 0, GWd], [N.xf, GHt, GWd]]], OL, 8.6); lines(c, [[[N.xf, 0, GWd], [N.xf, GHt, GWd]]], '#f7f7fa', 5.2)
  }
  function goalFront(c, sx, g, t) {
    const N = netFn(sx, g, t), S = []
    for (let j = 0; j <= 5; j++) { const f = j / 5, x = lerp(N.xf, N.xb, f); S.push([[x, 0, -GWd], [x, lerp(GHt, N.hb, f), -GWd]]) }
    for (let i = 0; i <= 5; i++) { const f = i / 5; S.push([[N.xf, f * GHt, -GWd], [N.xb, f * N.hb, -GWd]]) }
    lines(c, S, '#ffffff', 1.0, .4)
    for (const [w, col] of [[8.6, OL], [5.2, '#f7f7fa']]) lines(c, [[[N.xf, 0, -GWd], [N.xf, GHt, -GWd]], [[N.xf, GHt, -GWd], [N.xf, GHt, GWd]]], col, w)
  }
  function cornerFlags(P, T) {
    for (const [x, z] of [[-PX, -PZW], [-PX, PZW], [PX, -PZW], [PX, PZW]]) {
      const a = pj(x, 0, z), b = pj(x, 34, z); if (!a || !b) continue
      P.push({ d: a[3], f: (c) => { c.strokeStyle = '#f2f2f5'; c.lineWidth = 2.2 * a[2]; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0] + (x < 0 ? 1 : -1) * 15 * a[2], b[1] + 4 * a[2]); c.lineTo(b[0], b[1] + 9 * a[2]); c.closePath(); c.fill() } })
    }
  }

  // ----- stickman (billboard tegak di atas titik pijakan, tampak samping / depan) -----
  const GKKIT = { c1: '#334155', c2: '#1e293b', c3: '#1e293b', glove: '#c6f432' }
  const REFKIT = { c1: '#d4f03c', c2: '#15171d', c3: '#15171d' } // wasit: kaus hijau-kuning stabilo, celana & kaus kaki hitam
  function limb(c, ax, ay, bx, by, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke() }
  // ----- stickman 3D sungguhan: kerangka sendi di ruang dunia, bisa menghadap ke arah mana pun (360°) -----
  let rdt = .016
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d }
  // ruas tubuh berbentuk kapsul dengan garis tepi tipis; a,b = titik dunia
  function bone(c, a, b, w, col, ol, lite) {
    const A = pj(a[0], a[1], a[2]), B = pj(b[0], b[1], b[2]); if (!A || !B) return
    const k = (A[2] + B[2]) / 2
    c.lineCap = 'round'
    c.strokeStyle = '#0b0d12'; c.lineWidth = (w + (ol == null ? 1.3 : ol)) * k; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke()
    c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke()
    if (lite) { const o = w * k * .2; c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = w * k * .28; c.beginPath(); c.moveTo(A[0] - o, A[1] - o); c.lineTo(B[0] - o, B[1] - o); c.stroke() }
  }

  // ======================================================= SERAGAM, WARNA KULIT & RAMBUT, ANGGOTA BADAN =======================================================
  const SKIN2 = ['#f4cfa9', '#e3b184', '#c78a5b', '#9a6038', '#6f4326', '#f7d9bf'], HAIRC = ['#17110d', '#2b1a10', '#5a3a1e', '#b98d3e', '#0c0c10', '#7c3a1a']
  const seedOf = (p) => (p.ref ? 4 : (p.team + 1) * 17 + (p.k || 0) * 7 + (p.gk ? 5 : 0))
  // Tiap tim punya seragam unik: pola kaos (pat), warna utama (a) & motif (b), celana, kaos kaki + lis, kerah/ujung lengan (trim), dan seragam kiper (gk)
  const KITS = {
    elang: { pat: 'vstripe', n: 5, a: '#e5484d', b: '#fafafa', short: '#fafafa', sock: '#e5484d', band: '#fafafa', trim: '#fafafa', gk: ['#2a2f3b', '#e5484d'] },
    banteng: { pat: 'hoop', n: 7, a: '#3b82f6', b: '#10265a', short: '#10265a', sock: '#3b82f6', band: '#ffffff', trim: '#ffffff', gk: ['#f97316', '#fff1e0'] },
    harimau: { pat: 'tiger', n: 7, a: '#f59e0b', b: '#1a1100', short: '#1a1100', sock: '#f59e0b', band: '#1a1100', trim: '#1a1100', gk: ['#14b8a6', '#042f2e'] },
    naga: { pat: 'sash', n: 5, a: '#22c55e', b: '#f4f5f7', short: '#06260f', sock: '#22c55e', band: '#f4f5f7', trim: '#f4f5f7', gk: ['#d946ef', '#3b0a45'] },
    petir: { pat: 'chevron', n: 5, a: '#facc15', b: '#1d2433', short: '#1d2433', sock: '#facc15', band: '#1d2433', trim: '#1d2433', gk: ['#111827', '#facc15'] },
    badai: { pat: 'half', n: 5, a: '#a855f7', b: '#f4f5f7', short: '#3b0764', sock: '#a855f7', band: '#f4f5f7', trim: '#f4f5f7', gk: ['#84cc16', '#1a2e05'] }
  }
  const REFK = { pat: 'ref', a: '#d4f03c', b: '#15171d', short: '#15171d', sock: '#15171d', band: '#d4f03c', trim: '#15171d' }
  function kitOf(p, tm) {
    if (p.ref) return REFK
    const K = (tm && KITS[tm.id]) || { pat: 'solid', a: tm ? tm.c1 : '#888', b: '#fff', short: tm ? tm.c2 : '#222', sock: tm ? tm.c3 : '#fff', band: '#fff', trim: '#fff', gk: ['#2b2f3a', '#c6f432'] }
    if (p.gk) return { pat: 'solid', a: K.gk[0], b: K.gk[1], short: '#14161c', sock: K.gk[0], band: K.gk[1], trim: K.gk[1], glove: '#c6f432' }
    return K
  }
  let QL = 0, capFlat = false, capHi = false // QL: 0 tinggi · 1 sedang · 2 rendah (diatur app.js secara otomatis); capFlat: kapsul tanpa gradien (pemain jauh / HP lemah)
  // Gaya stickman 3D: semua bagian = kapsul / bola dengan bayangan halus (tanpa garis tepi tebal), jadi mulus & terlihat bervolume
  function capPath(c, A, B, r0, r1) {
    const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1e-3
    if (d <= Math.abs(r0 - r1) + .4) { const big = r0 >= r1 ? A : B; c.beginPath(); c.arc(big[0], big[1], Math.max(r0, r1), 0, TAU); return }
    const phi = Math.atan2(dy, dx), k = Math.acos((r0 - r1) / d)
    c.beginPath(); c.moveTo(A[0] + Math.cos(phi + k) * r0, A[1] + Math.sin(phi + k) * r0)
    c.lineTo(B[0] + Math.cos(phi + k) * r1, B[1] + Math.sin(phi + k) * r1)
    c.arc(B[0], B[1], r1, phi + k, phi - k, true)
    c.lineTo(A[0] + Math.cos(phi - k) * r0, A[1] + Math.sin(phi - k) * r0)
    c.arc(A[0], A[1], r0, phi - k, phi + k, true); c.closePath()
  }
  // kapsul meruncing dari titik 3D a ke b; pat(Q, c) menggambar motif di dalamnya (Q(u,v): u melintang 0..1, v sepanjang 0..1)
  function cap(c, a, b, w0, w1, col, pat) {
    const A = pj(a[0], a[1], a[2]), B = pj(b[0], b[1], b[2]); if (!A || !B) return
    const r0 = w0 * .5 * A[2], r1 = w1 * .5 * B[2], dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1e-3
    let nx = -dy / d, ny = dx / d; if (nx + ny > 0) { nx = -nx; ny = -ny } // sisi terang = kiri-atas
    if (capFlat && !pat) { c.strokeStyle = col; c.lineWidth = r0 + r1; c.lineCap = 'round'; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); if (capHi && r0 + r1 > 7) { const rm2 = (r0 + r1) / 2; c.strokeStyle = 'rgba(255,255,255,.17)'; c.lineWidth = Math.max(1, rm2 * .5); c.beginPath(); c.moveTo(A[0] + nx * r0 * .42, A[1] + ny * r0 * .42); c.lineTo(B[0] + nx * r1 * .42, B[1] + ny * r1 * .42); c.stroke() } return }
    capPath(c, A, B, r0, r1); c.fillStyle = col; c.fill()
    if (false) { if (r0 + r1 > 6) { const rm2 = (r0 + r1) / 2; c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = Math.max(1, rm2 * .55); c.lineCap = 'round'; c.beginPath(); c.moveTo(A[0] + nx * r0 * .45, A[1] + ny * r0 * .45); c.lineTo(B[0] + nx * r1 * .45, B[1] + ny * r1 * .45); c.stroke() } return }
    if (r0 + r1 < 4.2 && !pat) return { A, B, r0, r1 } // terlalu kecil di layar: cukup warna datar (hemat gradien)
    if (pat) { c.save(); capPath(c, A, B, r0, r1); c.clip(); const ux = dx / d, uy = dy / d; pat((u, v) => { const rr = lerp(r0, r1, v) * 1.04, t = (u - .5) * 2; return [A[0] + dx * v + nx * -t * rr, A[1] + dy * v + ny * -t * rr] }, c); c.restore() }
    const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], rm = (r0 + r1) / 2
    const gr = c.createLinearGradient(m[0] + nx * rm, m[1] + ny * rm, m[0] - nx * rm, m[1] - ny * rm)
    gr.addColorStop(0, 'rgba(255,255,255,.36)'); gr.addColorStop(.32, 'rgba(255,255,255,.09)'); gr.addColorStop(.58, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(6,10,28,.5)')
    capPath(c, A, B, r0, r1); c.fillStyle = gr; c.fill()
    return { A, B, r0, r1 }
  }
  function sphere(c, P, R, col) { // bola berkilap: sorot cahaya kiri-atas, bayangan kanan-bawah
    c.fillStyle = col; c.beginPath(); c.arc(P[0], P[1], R, 0, TAU); c.fill()
    const g2 = c.createRadialGradient(P[0] - R * .38, P[1] - R * .42, R * .06, P[0], P[1], R)
    g2.addColorStop(0, 'rgba(255,255,255,.62)'); g2.addColorStop(.3, 'rgba(255,255,255,.14)'); g2.addColorStop(.62, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(6,10,28,.55)')
    c.fillStyle = g2; c.beginPath(); c.arc(P[0], P[1], R, 0, TAU); c.fill()
  }
  // ======================================================= KARAKTER 3D BARU "ZETA CHIBI" =======================================================
  // Rangka: pinggul -> torso (silinder berpenampang elips, terpuntir & condong) -> bahu -> lengan 2 ruas; pinggul -> paha -> betis -> telapak (berguling tumit-ke-ujung).
  // Render: torso & celana adalah mesh cincin 3D (tiap petak diberi cahaya Lambert + motif kaos melilit tubuh), anggota badan = kapsul berbayang halus,
  // kepala = bola hitam mengilap dengan mata besar yang melirik bola & berkedip. Semua tanpa garis tepi kasar, jadi tampak mulus seperti animasi 3D.
  const LIMB = '#1d212c', LV = (() => { const l = Math.hypot(-.42, .64, -.64); return [-.42 / l, .64 / l, -.64 / l] })()
  const rgbCache = {}
  const rgbOf = (h) => rgbCache[h] || (rgbCache[h] = hex(h))
  function lit(col, s) { // s<1 = bayangan (condong biru tua), s>1 = sorot terang
    const [r, g, b] = rgbOf(col)
    if (s <= 1) { const k = 1 - s; return `rgb(${(r * s + k * 8) | 0},${(g * s + k * 14) | 0},${(b * s + k * 38) | 0})` }
    const k = Math.min(1, (s - 1) * 1.6), f = (v) => Math.min(255, (v + (255 - v) * k * .55) | 0)
    return `rgb(${f(r)},${f(g)},${f(b)})`
  }
  const lumOf = (h) => { const [r, g, b] = rgbOf(h); return .299 * r + .587 * g + .114 * b }
  // cincin-cincin elips -> permukaan 3D. rings[j] = {c:titik dunia, L:sumbu samping, Fv:sumbu depan, a,b:setengah lebar/tebal}.
  // colorOf(th, v) -> warna dasar; th: 0 = depan, ±PI = belakang. v: 0 (atas) .. 1 (bawah)
  function ringMesh(c, rings, N, colorOf, litBoost = 1, vs = null, seam = true) {
    const R = rings.length, sc = [], pt = [], nm = []
    for (let j = 0; j < R; j++) {
      const r = rings[j]; sc[j] = []; pt[j] = []; nm[j] = []
      for (let i = 0; i <= N; i++) {
        const th = i / N * TAU, s = Math.sin(th), co = Math.cos(th)
        const x = r.c[0] + r.L[0] * r.a * s + r.Fv[0] * r.b * co, y = r.c[1] + r.L[1] * r.a * s + r.Fv[1] * r.b * co, z = r.c[2] + r.L[2] * r.a * s + r.Fv[2] * r.b * co
        let nx = r.L[0] * s / r.a + r.Fv[0] * co / r.b, ny = r.L[1] * s / r.a + r.Fv[1] * co / r.b, nz = r.L[2] * s / r.a + r.Fv[2] * co / r.b
        const nl = Math.hypot(nx, ny, nz) || 1; nm[j][i] = [nx / nl, ny / nl, nz / nl]; pt[j][i] = [x, y, z]; sc[j][i] = pj(x, y, z)
      }
    }
    c.lineJoin = 'round'
    for (let j = 0; j < R - 1; j++) {
      for (let i = 0; i < N; i++) {
        const A = sc[j][i], B = sc[j][i + 1], D = sc[j + 1][i], E = sc[j + 1][i + 1]; if (!A || !B || !D || !E) continue
        const n0 = nm[j][i], n1 = nm[j][i + 1], n2 = nm[j + 1][i], n3 = nm[j + 1][i + 1]
        const nx = n0[0] + n1[0] + n2[0] + n3[0], ny = n0[1] + n1[1] + n2[1] + n3[1], nz = n0[2] + n1[2] + n2[2] + n3[2]
        const p0 = pt[j][i], p3 = pt[j + 1][i + 1]
        if (nx * (C.px - (p0[0] + p3[0]) / 2) + ny * (C.py - (p0[1] + p3[1]) / 2) + nz * (C.pz - (p0[2] + p3[2]) / 2) <= 0) continue
        const nl = Math.hypot(nx, ny, nz) || 1
        const cx = (nx * C.rx + nz * C.rz) / nl, cy = (nx * C.ux + ny * C.uy + nz * C.uz) / nl, cz = (nx * C.fx + ny * C.fy + nz * C.fz) / nl
        const lam = Math.max(0, cx * LV[0] + cy * LV[1] + cz * LV[2])
        const thm = (i + .5) / N * TAU, vm = vs ? (vs[j] + vs[j + 1]) / 2 : (j + .5) / (R - 1)
        const col = lit(colorOf(thm, vm, j), (.5 + .62 * lam + .08 * cy) * litBoost)
        c.fillStyle = col
        c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.lineTo(E[0], E[1]); c.lineTo(D[0], D[1]); c.closePath(); c.fill()
        if (seam) { c.strokeStyle = col; c.lineWidth = .8; c.stroke() }
      }
    }
  }
  // motif kaos yang melilit badan (x: -PI..PI, 0 = dada; v: 0 = kerah .. 1 = ujung bawah)
  function shirtColor(K, th, v) {
    const x = th > Math.PI ? th - TAU : th, hp = Math.PI / 2
    if (K.trim && v < .13) return K.trim
    switch (K.pat) {
      case 'vstripe': return (Math.floor((x + Math.PI) / TAU * 12) & 1) ? K.b : K.a
      case 'hoop': return (Math.floor(v * 6.5) & 1) ? K.b : K.a
      case 'tiger': { const q = ((x * 2.3 + v * 3.2) % 1 + 1) % 1; return q < .4 ? K.b : K.a }
      case 'sash': return Math.abs(x) < hp * 1.05 && Math.abs(x / hp - (1 - 2 * v)) < .4 ? K.b : K.a
      case 'chevron': { const y = v - Math.abs(x) * .15; return (y > .1 && y < .25) || (y > .46 && y < .61) ? K.b : K.a }
      case 'half': return x > 0 ? K.b : K.a
      case 'ref': return v > .7 ? K.b : K.a
      default: return K.a
    }
  }
  function headGloss(c, H, R, glow) {
    const g = c.createRadialGradient(H[0] - R * .38, H[1] - R * .42, R * .05, H[0] + R * .05, H[1] + R * .05, R * 1.08)
    g.addColorStop(0, '#4a5166'); g.addColorStop(.32, '#1d212d'); g.addColorStop(.72, '#0b0d13'); g.addColorStop(1, '#05060a')
    c.fillStyle = g; c.beginPath(); c.arc(H[0], H[1], R, 0, TAU); c.fill()
    c.save(); c.beginPath(); c.arc(H[0], H[1], R, 0, TAU); c.clip()   // cahaya pantul biru tipis di tepi kanan-bawah
    const rg = c.createRadialGradient(H[0] + R * .45, H[1] + R * .55, R * .55, H[0] + R * .35, H[1] + R * .45, R * 1.05)
    rg.addColorStop(0, 'rgba(120,160,255,0)'); rg.addColorStop(.75, 'rgba(120,160,255,.0)'); rg.addColorStop(1, `rgba(130,170,255,${glow})`)
    c.fillStyle = rg; c.fillRect(H[0] - R, H[1] - R, R * 2, R * 2); c.restore()
    c.fillStyle = 'rgba(255,255,255,.34)'; c.beginPath(); c.ellipse(H[0] - R * .36, H[1] - R * .5, R * .3, R * .15, -.55, 0, TAU); c.fill()
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(H[0] - R * .42, H[1] - R * .55, R * .1, R * .05, -.55, 0, TAU); c.fill()
  }
  // kepala hitam mengilap digambar SEKALI ke kanvas kecil, lalu ditempel (drawImage) ke tiap pemain: jauh lebih murah dari 2 gradien + clip per kepala
  let headSpr = null
  function blackHead(c, H, R) {
    if (!headSpr) { headSpr = document.createElement('canvas'); headSpr.width = headSpr.height = 128; headGloss(headSpr.getContext('2d'), [64, 64], 62, .26) }
    const S = R * 2 * (64 / 62); c.drawImage(headSpr, H[0] - S / 2, H[1] - S / 2, S, S)
  }
  function drawStick(c, p, g, o) {
    const P0 = pj(p.x, 0, p.z); if (!P0) return
    const sp = Math.hypot(p.vx, p.vz), run = clamp(sp / 190, 0, 1.2), kS = P0[2]
    const lod = QL >= 2 || kS < .7 ? 2 : QL >= 1 || kS < 1.1 ? 1 : 0 // 0 penuh · 1 sedang · 2 ringan (pemain jauh / HP lemah)
    const line = p.act === 'line', ph = p.ph, sd = seedOf(p)
    // ---- arah hadap: berputar halus ke arah gerak / arah tendangan ----
    let tgt = Math.atan2(p.dz, p.dx), turn = 15
    if (p.kt >= 0 && p.kick && (p.kick.dx || p.kick.dz) && p.kick.kind !== 'tk') { tgt = Math.atan2(p.kick.dz, p.kick.dx); turn = 26 }
    if (p.hd === undefined || line) p.hd = tgt; else p.hd += angDiff(p.hd, tgt) * (1 - Math.exp(-rdt * turn))
    const Fx = Math.cos(p.hd), Fz = Math.sin(p.hd), Rx = -Fz, Rz = Fx
    // ---- pose global ----
    let lift = 0, tilt = 0, ux = 0, uz = 0, armsUp = false, hold = false, bob = 0
    if (p.cel > 0 && p.act === 'run') { lift = Math.abs(Math.sin(tick * 8 + ph)) * 9; armsUp = true }
    if (p.act === 'slide') { tilt = 1.28; ux = -Fx; uz = -Fz; lift = 1 }
    else if (p.act === 'down') { tilt = 1.5 * (p.t > .18 ? 1 : p.t / .18); ux = -Fx; uz = -Fz }
    else if (p.act === 'dive') { const d = p.dive ? p.dive.dir : 1; tilt = 1.15 * (1 - clamp(p.t / .6, 0, 1) * .25) * (Math.abs(p.vz) > 8 ? 1 : .6); ux = 0; uz = d; lift = p.dive && p.dive.h ? 24 : 12; armsUp = true }
    else if (p.act === 'hold') hold = true
    const running = p.act === 'run' && !line
    if (running) bob = Math.abs(Math.sin(ph)) * 2.2 * run
    const ready = p.gk && p.act === 'run' && run < .35 && !p.cel && !line
    if (ready) bob = -2.6
    const vf = p.vx * Fx + p.vz * Fz
    const lean = clamp(vf / 190, -.2, .6) * (running ? 1 : 0) + (p.kt >= 0 && running ? .12 : 0)
    const cT = Math.cos(tilt), sT = Math.sin(tilt)
    // lokal tubuh (kanan, atas, depan) -> vektor dunia (dengan kemiringan badan); W3 = titik (+loncatan), D3 = arah
    const base = (lx, ly, lz) => {
      let ox = Fx * lz + Rx * lx, oy = ly, oz = Fz * lz + Rz * lx
      if (tilt) { const h = ox * ux + oz * uz, nh = h * cT + oy * sT, ny = oy * cT - h * sT; ox += (nh - h) * ux; oz += (nh - h) * uz; oy = ny }
      return [ox, oy, oz]
    }
    const W3 = (lx, ly, lz) => { const q = base(lx, ly, lz); return [p.x + q[0], Math.max(.7, q[1] + lift), p.z + q[2]] }
    const D3 = (v) => base(v[0], v[1], v[2])
    const idle = !running && !p.gk ? Math.sin(tick * 2.2 + ph) * .012 : 0
    // ---- ukuran & gerak badan ----
    const hipY = 20.4 + bob, hipZ = lean * 3.2, swayX = running ? Math.cos(ph) * .9 * run : 0
    const psiP = running ? Math.sin(ph) * .2 * run : 0, psiC = -psiP * 1.5 // pinggul & dada berputar berlawanan
    const pitP = lean * .25, pitC = lean * .6 + (p.chg > 0 ? -.25 : 0) + (ready ? .18 : 0)
    const H0 = [swayX, hipY, hipZ]
    const frame = (h, psi, pit) => {
      const cp = Math.cos(psi), sp2 = Math.sin(psi), cq = Math.cos(pit), sq = Math.sin(pit)
      const right = [cp, 0, -sp2], fw = [sp2, 0, cp]
      const up = [fw[0] * sq, cq, fw[2] * sq], f2 = [fw[0] * cq, -sq, fw[2] * cq]
      return { right, up, f2, ctr: [H0[0] + up[0] * h, H0[1] + up[1] * h, H0[2] + up[2] * h] }
    }
    const ring = (h, a, b, psi, pit) => { const fr = frame(h, psi, pit); return { c: W3(fr.ctr[0], fr.ctr[1], fr.ctr[2]), L: D3(fr.right), Fv: D3(fr.f2), a, b } }
    const mixP = (t) => [lerp(psiP, psiC, t), lerp(pitP, pitC, t)]
    const shF = frame(12.4, psiC, pitC), nkF = frame(14.4, psiC, pitC)
    const brt = 1 + idle
    const K = kitOf(p, o.team), glove = p.gk ? K.glove : '#1d212c'
    const toCx = C.px - p.x, toCz = C.pz - p.z, tcl = Math.hypot(toCx, toCz) || 1
    const fd = clamp((Fx * toCx + Fz * toCz) / tcl, -1, 1) // >0: menghadap kamera · <0: membelakangi kamera
    const mid3 = (a, b2, u) => [lerp(a[0], b2[0], u), lerp(a[1], b2[1], u), lerp(a[2], b2[2], u)]
    const parts = [], add = (a, b2, f, bias = 0) => parts.push({ d: depth((a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2, (a[2] + b2[2]) / 2) + bias, f })
    const bootC = p.gk ? '#e9edf3' : '#f2f4f8'
    const nseg = lod ? 8 : kS > 2.2 ? 24 : kS > 1.3 ? 16 : 12 // makin jauh makin sedikit petak (hemat render)
    // ---- kaki: paha (celana) + betis (kaos kaki berlis) + sepatu bergulir ----
    const TH = 9.2, SH = 9.2
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1; let a, kb, spread = line ? 3 : 3.2
      if (line) { a = 0; kb = 0 }
      else if (p.act === 'slide') { a = i ? .55 : 1.15; kb = .05 }
      else if (p.act === 'down') { a = .3 * (i ? 1 : -1); kb = .2 }
      else if (lift > 8 && p.act === 'dive') { a = i ? .55 : -.25; kb = .35 }
      else {
        const s2 = ph + i * Math.PI
        a = Math.sin(s2) * (.1 + .85 * run); kb = .14 + Math.max(0, Math.cos(s2)) * 1.0 * run
        if (lift > 0) { a = i ? .5 : -.4; kb = .5 }
      }
      if (i === 0 && p.kt >= 0) {
        const t = p.kt, u = clamp(t / .075, 0, 1), kd = p.kick && p.kick.kind
        if (kd === 'tk') { a = lerp(.2, 1.3, clamp(t / .1, 0, 1)); kb = .08 }
        else if (kd === 'pass') { a = t <= .075 ? lerp(-.55, .95, u * u) : lerp(.95, 0, clamp((t - .075) / .2, 0, 1)); kb = t <= .075 ? lerp(.5, .05, u) : .15 }
        else { a = t <= .075 ? lerp(-1.15, 1.45, u * u) : lerp(1.45, .1, clamp((t - .075) / .24, 0, 1)); kb = t <= .075 ? lerp(1.05, .05, u) : .2 }
      }
      else if (i === 0 && p.chg > 0) { const u = clamp(p.chg / F.CHARGE, 0, 1); a = lerp(a, -1.05, u); kb = lerp(kb, .9, u) }
      else if (i === 0 && p.pchg > 0) { const u = clamp(p.pchg / F.PCH, 0, 1); a = lerp(a, -.5, u); kb = lerp(kb, .45, u) }
      else if (ready) { a = (i ? 1 : -1) * .14; kb = .42; spread = 6.2 }
      const hz = hipZ + Math.sin(psiP) * side * spread * .35 // pinggul ikut berputar
      const hipB = [swayX + side * spread, hipY - 1.8, hz]
      const kneeB = [hipB[0], hipB[1] - Math.cos(a) * TH, hz + Math.sin(a) * TH]
      const ankB = [hipB[0], Math.max(2.2, kneeB[1] - Math.cos(a - kb) * SH), kneeB[2] + Math.sin(a - kb) * SH]
      const phi = clamp(-(a - kb) * .6, -.35, .75) // sudut telapak: ujung turun saat mendorong
      const heelB = [ankB[0], Math.max(.9, ankB[1] - .9 + Math.sin(phi) * 1.6), ankB[2] - Math.cos(phi) * 1.9]
      const toeB = [ankB[0], Math.max(.9, ankB[1] - Math.sin(phi) * 5.4 - .7), ankB[2] + Math.cos(phi) * 5.4]
      const hipP = W3(...hipB), kneeP = W3(...kneeB), ankP = W3(...ankB), heelP = W3(...heelB), toeP = W3(...toeB)
      add(hipP, ankP, () => {
        if (lod === 2) { const A = pj(hipP[0], hipP[1], hipP[2]), Bk = pj(kneeP[0], kneeP[1], kneeP[2]), Cn = pj(ankP[0], ankP[1], ankP[2]); if (A && Bk && Cn) { c.strokeStyle = LIMB; c.lineWidth = 4.2 * Bk[2]; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(Bk[0], Bk[1]); c.lineTo(Cn[0], Cn[1]); c.stroke() } }
        else { cap(c, hipP, kneeP, 4.6, 4.1, LIMB); cap(c, kneeP, ankP, 4.1, 3.3, LIMB) }                  // paha & betis (hitam, tebal bervolume)
        const sk = mid3(kneeP, ankP, .3)
        cap(c, sk, ankP, 4.3, 3.5, K.sock)                                                          // kaos kaki
        if (K.band && !lod) cap(c, mid3(kneeP, ankP, .3), mid3(kneeP, ankP, .42), 4.5, 4.4, K.band)        // lis kaos kaki
        cap(c, mid3(hipP, kneeP, .05), mid3(hipP, kneeP, .72), 6.2, 5.6, K.short)                                     // celana menggembung
        if (!lod) cap(c, heelP, toeP, 4.6, 3.9, '#15171d')                                          // sol
        const hl = [heelP[0], heelP[1] + .55, heelP[2]], tl = [toeP[0], toeP[1] + .55, toeP[2]]
        cap(c, hl, tl, 4.3, 3.6, bootC)                                                             // sepatu
        if (!lod) cap(c, mid3(hl, tl, .15), mid3(hl, tl, .62), 2.2, 2.0, K.a)                       // aksen warna tim
      })
    }
    // ---- celana (pinggul) + kaos: mesh cincin 3D ----
    const sh0 = mixP(0), hipRings = [ring(-4.8, 6.4, 4.4, psiP, pitP * .5), ring(-1.2, 6.3, 4.4, psiP, pitP), ring(2.2, 5.7, 4.0, ...mixP(.2))]
    const trs = [ring(-.4, 6.4, 4.4, psiP, pitP), ring(3.2, 5.6, 4.0, ...mixP(.25)), ring(8.0, 6.7, 4.5, ...mixP(.6)), ring(11.9, 7.3, 4.2, psiC, pitC), ring(14.1, 3.6, 2.9, psiC, pitC)]
    const hipC = W3(H0[0], H0[1] + 2.4, H0[2]), shC = W3(shF.ctr[0], shF.ctr[1], shF.ctr[2])
    void sh0
    add(hipC, shC, () => {
      if (lod === 2) { // pemain jauh: celana + kaos = 2-3 kapsul datar
        const lo = W3(H0[0], H0[1] - 3.2, H0[2])
        cap(c, lo, hipC, 12.6, 12.6, K.short); cap(c, hipC, shC, 12.4, 14, K.a)
        if (K.pat === 'ref') cap(c, hipC, mid3(hipC, shC, .35), 12.4, 12.6, K.b); else if (K.pat !== 'solid') cap(c, mid3(hipC, shC, .12), mid3(hipC, shC, .92), 5.2, 5.6, K.b)
      } else if (lod === 1) { // sedang: 3 petak melingkar, tanpa garis tepi, dengan alas warna agar tidak ada celah
        cap(c, hipC, shC, 12.6, 14, lit(K.a, .72))
        ringMesh(c, [hipRings[0], hipRings[2]], 8, () => K.short, 1.0, null, false)
        ringMesh(c, [trs[0], trs[2], trs[3], trs[4]], 8, (th, v) => shirtColor(K, th, v), brt, [0, .5, .75, 1], false)
      } else {
        ringMesh(c, hipRings, nseg, () => K.short, 1.0)
        ringMesh(c, trs, nseg, (th, v) => shirtColor(K, th, v), brt)
      }
      // nomor punggung (terlihat saat membelakangi kamera)
      if (!lod && fd < -.18 && !p.ref && !p.gk) {
        const bk = frame(7.4, psiC, pitC), cen = W3(bk.ctr[0] - bk.f2[0] * 4.2, bk.ctr[1] - bk.f2[1] * 4.2, bk.ctr[2] - bk.f2[2] * 4.2)
        const Pn = pj(cen[0], cen[1], cen[2]), Ls = pj(cen[0] + D3(bk.right)[0], cen[1] + D3(bk.right)[1], cen[2] + D3(bk.right)[2])
        if (Pn && Ls) {
          const ang = Math.atan2(Ls[1] - Pn[1], Ls[0] - Pn[0]), wl = Math.hypot(Ls[0] - Pn[0], Ls[1] - Pn[1]) / Pn[2]
          c.save(); c.translate(Pn[0], Pn[1]); c.rotate(ang); c.scale(clamp(wl, .15, 1), 1)
          c.font = font(Math.max(6, 7.4 * Pn[2])); c.textAlign = 'center'; c.textBaseline = 'middle'; c.globalAlpha = .9
          c.fillStyle = lumOf(K.a) > 150 ? '#12141a' : '#ffffff'; c.fillText(String(p.num || 1), 0, 0); c.restore()
        }
      }
    }, 0)
    // ---- leher + lengan: bahu bulat, lengan baju pendek (berlis), lengan bawah hitam, tangan bola ----
    const neckP = W3(nkF.ctr[0], nkF.ctr[1] - 1, nkF.ctr[2])
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const shB = [shF.ctr[0] + shF.right[0] * side * 6.3, shF.ctr[1] + shF.right[1] * side * 6.3 - 1.5, shF.ctr[2] + shF.right[2] * side * 6.3]
      const sz = shB[2]; let eB, hB
      const arm = (ang, bend, out = .6) => { const e = [shB[0] + side * out, shB[1] - Math.cos(ang) * 7.0, sz + Math.sin(ang) * 7.0]; return [e, [e[0] - side * .15, e[1] - Math.cos(ang + bend) * 6.6, e[2] + Math.sin(ang + bend) * 6.6]] }
      if (line) [eB, hB] = arm(0, 0, .8)
      else if (armsUp) { const ang = 2.75 + Math.sin(tick * 10 + i) * .22 * (p.cel > 0 ? 1 : 0), ox = Math.sin(ang) * 6.4; eB = [shB[0] + side * (.8 + ox), shB[1] - Math.cos(ang) * 6.4, sz]; hB = [shB[0] + side * (1 + Math.sin(ang) * 12.1), shB[1] - Math.cos(ang) * 12.1, sz] }
      else if (hold) [eB, hB] = arm(.95 + i * .1, -.25)
      else if (ready) { const ang = .95 + Math.sin(tick * 3 + i) * .08; eB = [shB[0] + side * (1.5 + Math.sin(ang) * 5.6), shB[1] - Math.cos(ang) * 5.6, sz + 1]; hB = [shB[0] + side * (2.2 + Math.sin(ang) * 11), shB[1] - Math.cos(ang) * 11, sz + 2.5] }
      else {
        let ang
        if (p.kt >= 0 && i === 1) ang = .9
        else if ((p.chg > 0 || p.pchg > 0) && i === 1) ang = .6
        else { const s2 = ph + (i ? 0 : Math.PI); ang = Math.sin(s2) * (.14 + .95 * run) }
        const bend = running ? .5 + .85 * run : .12;
        [eB, hB] = arm(ang, bend, .6 + run * .6)
      }
      const shP = W3(...shB), eP = W3(...eB), hP = W3(...hB)
      add(shP, hP, () => {
        if (lod === 2) { const A = pj(shP[0], shP[1], shP[2]), Bk = pj(eP[0], eP[1], eP[2]), Cn = pj(hP[0], hP[1], hP[2]); if (A && Bk && Cn) { c.strokeStyle = LIMB; c.lineWidth = 3.1 * Bk[2]; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(Bk[0], Bk[1]); c.lineTo(Cn[0], Cn[1]); c.stroke() } }
        else { cap(c, shP, eP, 3.5, 3.1, LIMB); cap(c, eP, hP, 3.1, 2.9, LIMB) }                    // lengan hitam
        const sl = mid3(shP, eP, .62)
        cap(c, mid3(shP, eP, .08), sl, 5.4, 5.0, K.a)                                                          // lengan baju (bahu bulat)
        if (!lod) cap(c, mid3(shP, eP, .56), sl, 5.1, 5.1, K.trim || K.a)                                // lis ujung lengan
        { const dv = [hP[0] - eP[0], hP[1] - eP[1], hP[2] - eP[2]], dl = Math.hypot(dv[0], dv[1], dv[2]) || 1, tip = [hP[0] + dv[0] / dl * 1.6, hP[1] + dv[1] / dl * 1.6, hP[2] + dv[2] / dl * 1.6]; if (p.gk) cap(c, mid3(eP, hP, .8), tip, 4.6, 5.4, glove); else if (lod < 2) cap(c, mid3(eP, hP, .85), tip, 2.9, 3.0, LIMB) }
      }, -1.2)
    }
    if (lod < 2) add(neckP, neckP, () => { const a = W3(nkF.ctr[0], nkF.ctr[1] - 2.4, nkF.ctr[2]), b2 = W3(nkF.ctr[0] + nkF.f2[0] * .6, nkF.ctr[1] + 1.6, nkF.ctr[2] + nkF.f2[2] * .6); cap(c, a, b2, 4.4, 4.0, LIMB) }, 1.5)
    // ---- kepala: bola hitam mengilap, mata besar melirik bola, kedip, aksesori ----
    const HR = 8.0, hdB = [nkF.ctr[0] + nkF.f2[0] * .9, nkF.ctr[1] + HR * .92 + nkF.up[1] * 0, nkF.ctr[2] + nkF.f2[2] * .9 + lean * 1.6]
    const hc = W3(...hdB)
    parts.push({ d: depth(hc[0], hc[1], hc[2]) - 3, f: () => {
      const H = pj(hc[0], hc[1], hc[2]); if (!H) return
      const R = HR * H[2]
      // arah pandang: kepala menoleh sedikit ke arah bola
      let hy = 0, tx = g.ball.x, tz = g.ball.z
      if (!line && !p.ref) hy = clamp(angDiff(p.hd, Math.atan2(g.ball.z - p.z, g.ball.x - p.x)), -.75, .75) * .7
      const chy = Math.cos(hy), shy = Math.sin(hy)
      const dirOf = (lx, ly, lz) => { const x = lx * chy + lz * shy, z = -lx * shy + lz * chy; const n = Math.hypot(x, ly, z); return D3([x / n, ly / n, z / n]) }
      blackHead(c, H, R)
      // aksesori (bervariasi per pemain)
      const sdv = sd % 4
      if (sdv === 1 && !p.ref) { // ikat kepala warna tim
        c.save(); c.lineCap = 'round'; c.strokeStyle = K.band || K.b; c.lineWidth = R * .26; c.beginPath(); let on = false
        const nb = lod ? 12 : 28
        for (let i = 0; i <= nb; i++) {
          const th = i / nb * TAU, d = dirOf(Math.sin(th) * .84, .53, Math.cos(th) * .84), e = [hc[0] + d[0] * HR * .985, hc[1] + d[1] * HR * .985, hc[2] + d[2] * HR * .985]
          const vis = d[0] * (C.px - e[0]) + d[1] * (C.py - e[1]) + d[2] * (C.pz - e[2]) > 0, E = pj(e[0], e[1], e[2])
          if (vis && E) { on ? c.lineTo(E[0], E[1]) : c.moveTo(E[0], E[1]); on = true } else on = false
        }
        c.globalAlpha = .92; c.stroke(); c.restore()
      }
      // mata
      const blink = ((tick * .31 + sd * .37) % 1) < .035 ? .12 : 1
      for (const sx of [-1, 1]) {
        const d = dirOf(sx * .37, .13, .92), e = [hc[0] + d[0] * HR * .99, hc[1] + d[1] * HR * .99, hc[2] + d[2] * HR * .99]
        const dv = [C.px - e[0], C.py - e[1], C.pz - e[2]], dl = Math.hypot(dv[0], dv[1], dv[2]) || 1, f = (d[0] * dv[0] + d[1] * dv[1] + d[2] * dv[2]) / dl
        if (f < .12) continue
        const E = pj(e[0], e[1], e[2]); if (!E) continue
        const k = E[2], ang = Math.atan2(E[1] - H[1], E[0] - H[0]), fa = clamp((f - .12) / .22, 0, 1)
        const rx = 3.1 * k * Math.max(.28, f), ry = 3.7 * k * blink
        if (fa < 1) c.globalAlpha = fa
        c.fillStyle = '#fbfcff'; c.beginPath(); c.ellipse(E[0], E[1], rx, ry, ang, 0, TAU); c.fill()
        // pupil mengikuti bola (elips di dalam mata, tanpa clip)
        const look = [tx - p.x, 0, tz - p.z], ll = Math.hypot(look[0], look[2]) || 1
        const T2 = pj(e[0] + look[0] / ll * 1.6, e[1] - .2, e[2] + look[2] / ll * 1.6)
        let ox = 0, oy = 0; if (T2) { ox = T2[0] - E[0]; oy = T2[1] - E[1] }
        const ca = Math.cos(ang), sa = Math.sin(ang); let qx = ox * ca + oy * sa, qy = -ox * sa + oy * ca
        const mx = rx * .36, my = ry * .36; qx = clamp(qx, -mx, mx); qy = clamp(qy + ry * .08, -my, my + ry * .1)
        c.fillStyle = '#0a0c11'; c.beginPath(); c.ellipse(E[0] + qx * ca - qy * sa, E[1] + qx * sa + qy * ca, rx * .6, ry * .56, ang, 0, TAU); c.fill()
        if (!lod && blink > .5) { c.fillStyle = '#fff'; c.beginPath(); c.arc(E[0] + (qx - rx * .2) * ca - (qy - ry * .2) * sa, E[1] + (qx - rx * .2) * sa + (qy - ry * .2) * ca, Math.max(.5, .55 * k), 0, TAU); c.fill() }
        if (fa < 1) c.globalAlpha = 1
      }
      if (p.act === 'down') { c.strokeStyle = '#ffe27a'; c.lineWidth = 1.2; for (let i = 0; i < 3; i++) { const a = tick * 6 + i * 2.1; c.beginPath(); c.arc(H[0] + Math.cos(a) * 11 * H[2], H[1] - 12 * H[2] + Math.sin(a) * 2.5 * H[2], 1.5 * H[2], 0, TAU); c.stroke() } }
    } })
    // bola yang sedang dekat pemain ini disisipkan di antara bagian tubuh, supaya tidak tampak tembus
    if (o.ball) parts.push({ d: depth(o.ball.x, o.ball.y, o.ball.z) - 1.5, f: () => ball3(c, o.ball.x, o.ball.y, o.ball.z, 8, o.ang) })
    parts.sort((x, y) => y.d - x.d)
    capFlat = lod > 0; capHi = lod === 1
    for (const q of parts) q.f()
    capFlat = false; capHi = false
  }
  function playerShadow(c, p) {
    const air = clamp((p.act === 'dive' ? 20 : 0) / 60, 0, .5)
    const big = p.act === 'slide' || p.act === 'down' || p.act === 'dive'
    const sx = p.x + (big ? p.fc * 6 : 0)
    if (QL >= 1) { ground(sx, p.z, big ? 20 : 14, big ? 8 : 6.4, .3 - air * .1, c); return } // kualitas sedang/rendah: 1 lapis bayangan
    ground(sx, p.z, big ? 26 : 17, big ? 10 : 8, .1, c); ground(sx, p.z, big ? 20 : 13, big ? 7.5 : 6, .14, c)
    ground(sx, p.z, big ? 17 : 11, 5.2, .3 - air * .1, c)
  }
  // lingkaran tipis di tanah di bawah pemain yang dikendalikan, dengan panah kecil di tepinya yang menunjuk arah (gaya Stickman Soccer).
  // aim: { dx, dz, u, on, k } = arah tembak / oper dari F.arrows; tanpa aim panah mengikuti arah lari.
  function ring(c, p, col, t, aim) {
    const r = 21 + Math.sin(t * 6) * .5
    const pts = Array.from({ length: 34 }, (_, i) => [p.x + Math.cos(i / 34 * TAU) * r, .6, p.z + Math.sin(i / 34 * TAU) * r])
    const S = screenPoly(pts); if (S.length < 3) return
    const k = S[0][2]
    c.save(); c.beginPath(); S.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath()
    c.fillStyle = 'rgba(255,255,255,.09)'; c.fill(); c.lineWidth = Math.max(1.3, 1.9 * k); c.strokeStyle = 'rgba(255,255,255,.92)'; c.stroke(); c.restore()
    let dx = aim ? aim.dx : p.dx, dz = aim ? aim.dz : p.dz; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n
    const u = aim && aim.on ? clamp(aim.u, 0, 1) : 0, pxv = -dz, pzv = dx
    const fc = !aim ? '#ffffff' : aim.k === 'pass' ? (aim.lob ? '#f472b6' : '#38bdf8') : u > .85 ? '#f04747' : u > .55 ? '#f0b232' : '#ffffff'
    const tip = r + 12 + u * 14, base = r - 2, hw = 7 + u * 2.5
    if (aim) fillPoly(c, [[p.x + dx * tip, .8, p.z + dz * tip], [p.x + dx * base + pxv * hw, .8, p.z + dz * base + pzv * hw], [p.x + dx * (base + 3.5) , .8, p.z + dz * (base + 3.5)], [p.x + dx * base - pxv * hw, .8, p.z + dz * base - pzv * hw]], fc, 'rgba(8,16,10,.6)', Math.max(1, 1.4 * k)) // panah kecil di cincin: hanya saat ada bidikan
  }
  function badge(c, x, y, z, team, t, i) { // bendera/lambang melayang di atas barisan pemain (sinematik pembuka)
    const P = pj(x, y + Math.sin(t * 2 + i) * 4, z), G = pj(x, 0, z); if (!P || !G) return
    const k = P[2], r = 30 * k
    c.save(); c.globalAlpha = .28; c.fillStyle = '#000'; c.beginPath(); c.ellipse(G[0], G[1], 24 * G[2], 9 * G[2], 0, 0, TAU); c.fill(); c.restore()
    c.save(); c.translate(P[0], P[1]); c.rotate(Math.sin(t * 1.3 + i) * .14); c.scale(1, .82)
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.save(); c.clip()
    c.fillStyle = team.c1; c.fillRect(-r, -r, 2 * r, 2 * r * .42); c.fillStyle = team.c3; c.fillRect(-r, -r + 2 * r * .42, 2 * r, 2 * r * .3); c.fillStyle = team.c2; c.fillRect(-r, -r + 2 * r * .72, 2 * r, 2 * r * .3)
    const gg = c.createRadialGradient(-r * .4, -r * .5, r * .1, 0, 0, r); gg.addColorStop(0, 'rgba(255,255,255,.35)'); gg.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = gg; c.fillRect(-r, -r, 2 * r, 2 * r)
    c.restore(); c.lineWidth = 3 * k; c.strokeStyle = '#fff'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke()
    c.restore()
  }

  // ----- teks di atas lapangan -----
  const SPN = { throw: 'LEMPARAN KE DALAM', corner: 'SEPAK POJOK', goalkick: 'TENDANGAN GAWANG', free: 'TENDANGAN BEBAS', pen: 'PENALTI' }
  function pill(c, text, x, y, size, a = 1) {
    c.save(); c.globalAlpha = a; c.font = font(size, "'UI', Poppins"); c.textAlign = 'center'; c.textBaseline = 'middle'
    const w = c.measureText(text).width + size * 1.6, h = size * 1.9
    c.fillStyle = 'rgba(18,26,40,.9)'; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.fill(); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.5; c.stroke()
    c.fillStyle = '#fff'; c.fillText(text, x, y + 1); c.restore()
  }
  function goalBanner(c, g, o) {
    const u = g.pt, team = g.teams[g.lastScorer]; if (u > 3.1) return
    const slide = ease(u / .35), out = clamp((3.05 - u) / .3, 0, 1), a = Math.min(slide, out), by = H - 120 + (1 - slide) * 90
    const n = g.score[0] + g.score[1], w = 600, h = 78, x = (W - w) / 2
    c.save(); c.globalAlpha = a
    c.fillStyle = 'rgba(16,24,38,.94)'; rr(c, x, by, w, h, 8); c.fill()
    c.fillStyle = team.c1; c.fillRect(x, by, 8, h)
    c.textAlign = 'left'; c.textBaseline = 'middle'
    c.font = font(30, "'UI', Poppins"); c.fillStyle = '#fff'; c.fillText(`${n}. GOL DI PERTANDINGAN INI`, x + 28, by + 28)
    const by2 = g.goalBy ? `Stickman ${team.code} ${g.goalBy.num}` : `Gol bunuh diri · ${team.name}`
    c.font = 'italic ' + font(22, "'UI', Poppins"); c.fillStyle = '#aab4c6'; c.fillText(by2, x + 28, by + 58)
    // lambang tim
    c.beginPath(); c.arc(x + w - 46, by + h / 2, 27, 0, TAU); c.save(); c.clip(); c.fillStyle = team.c1; c.fillRect(x + w - 80, by, 70, h * .42); c.fillStyle = team.c3; c.fillRect(x + w - 80, by + h * .42, 70, h * .3); c.fillStyle = team.c2; c.fillRect(x + w - 80, by + h * .72, 70, h * .3); c.restore()
    c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(x + w - 46, by + h / 2, 27, 0, TAU); c.stroke()
    c.restore()
  }
  function offscreen(c, p, col, label) { // panah ke pemain yang dikendalikan bila di luar layar
    const P = pj(p.x, 20, p.z); if (!P) return
    const m = 34; if (P[0] > m && P[0] < W - m && P[1] > 70 && P[1] < H - m) return
    const x = clamp(P[0], m, W - m), y = clamp(P[1], 80, H - m), a = Math.atan2(P[1] - y, P[0] - x)
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -12); c.lineTo(-8, 12); c.closePath(); c.fill(); c.stroke(); c.restore()
    c.save(); c.font = font(15, "'UI', Poppins"); c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#000a'; c.lineWidth = 3; c.strokeText(label, x, y - 20); c.fillText(label, x, y - 20); c.restore()
  }

  // radar lapangan (selalu terbaca, tidak tertutup tombol)
  let radarBG = null
  function radar(c, g) {
    const w = 236, h = 128, x = cam.kind === 'c' ? W - w - 10 : (W - w) / 2, y = cam.kind === 'c' ? 72 : H - h - 8, ix = x + 8, iy = y + 8, iw = w - 16, ih = h - 16, mx = (v) => ix + (v + PX) / (2 * PX) * iw, mz = (v) => iy + (v + PZW) / (2 * PZW) * ih
    c.save(); c.globalAlpha = .9
    if (!radarBG) { // papan + lapangan mini tidak berubah: digambar sekali ke kanvas kecil, lalu ditempel tiap frame
      radarBG = document.createElement('canvas'); radarBG.width = w; radarBG.height = h; const r = radarBG.getContext('2d'), ox = -x, oy = -y
      r.save(); r.translate(8 - 8, 0); r.fillStyle = 'rgba(10,18,14,.8)'; rr(r, 0, 0, w, h, 10); r.fill(); r.strokeStyle = 'rgba(255,255,255,.28)'; r.lineWidth = 1.5; r.stroke()
      const lx = 8, ly = 8, lw = w - 16, lh = h - 16, m1 = (v) => lx + (v + PX) / (2 * PX) * lw, m2 = (v) => ly + (v + PZW) / (2 * PZW) * lh
      r.fillStyle = '#1f7a3b'; r.fillRect(lx, ly, lw, lh); r.fillStyle = '#2a8b49'; for (let i = 0; i < 10; i += 2) r.fillRect(lx + i * lw / 10, ly, lw / 10, lh)
      r.strokeStyle = 'rgba(255,255,255,.85)'; r.lineWidth = 1.2; r.strokeRect(lx, ly, lw, lh); r.beginPath(); r.moveTo(m1(0), ly); r.lineTo(m1(0), ly + lh); r.stroke()
      r.beginPath(); r.ellipse(m1(0), m2(0), CIRC / (2 * PX) * lw, CIRC / (2 * PZW) * lh, 0, 0, TAU); r.stroke()
      for (const sx of [-1, 1]) { r.strokeRect(sx < 0 ? lx : m1(PX - BOXX), m2(-BOXZ), BOXX / (2 * PX) * lw, 2 * BOXZ / (2 * PZW) * lh); r.strokeRect(sx < 0 ? lx : m1(PX - SIXX), m2(-SIXZ), SIXX / (2 * PX) * lw, 2 * SIXZ / (2 * PZW) * lh) }
      r.restore(); void ox; void oy
    }
    c.drawImage(radarBG, x, y)
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2
    // area yang terlihat kamera
    const vw = 1250 * (cam.zoom || 1) * 1.35; c.strokeStyle = 'rgba(255,255,255,.4)'; c.setLineDash([3, 3]); c.strokeRect(clamp(mx(cam.cx - vw / 2), ix, ix + iw), iy, clamp(vw / (2 * PX) * iw, 4, iw), ih); c.setLineDash([])
    { const ol = g.off && g.phase === 'play' ? g.off.lx : g.offFx ? g.offFx.lx : null; if (ol !== null) { c.strokeStyle = '#ffd45e'; c.lineWidth = 1.4; c.setLineDash([3, 2]); c.beginPath(); c.moveTo(mx(ol), iy); c.lineTo(mx(ol), iy + ih); c.stroke(); c.setLineDash([]) } }
    for (const p of g.P) {
      if (p.act === 'line') continue
      const tm = g.teams[p.team], px = mx(clamp(p.x, -PX, PX)), pz = mz(clamp(p.z, -PZW, PZW)), me = g.human[p.team] && g.act[p.team] === p
      c.fillStyle = p.gk ? '#c6f432' : tm.c1; c.strokeStyle = '#fff'; c.lineWidth = me ? 2 : 1
      c.beginPath(); c.arc(px, pz, me ? 5.2 : p.gk ? 3.4 : 3.8, 0, TAU); c.fill(); c.stroke()
      if (me) { c.strokeStyle = '#7dff8a'; c.lineWidth = 1.6; c.beginPath(); c.arc(px, pz, 8 + Math.sin(tick * 7), 0, TAU); c.stroke() }
    }
    const b = g.ball, bx = mx(clamp(b.x, -PX, PX)), bz = mz(clamp(b.z, -PZW, PZW))
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.6; c.beginPath(); c.arc(bx, bz, 3.4, 0, TAU); c.fill(); c.stroke()
    c.font = font(10, "'UI', Poppins"); c.fillStyle = '#e8eefb'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(g.teams[g.side ? 1 : 0].code, ix + 2, y + h + 0.5 - 1); c.textAlign = 'right'; c.fillText(g.teams[g.side ? 0 : 1].code, ix + iw - 2, y + h + 0.5 - 1)
    c.restore()
  }

  let lastDraw = 0
  // panah bidikan di lantai lapangan: berputar halus mengikuti stik, menunjuk persis ke arah bola akan meluncur.
  // operan / restart: panah menunjuk rekan sasaran (cincin biru di rekan) · tembakan: panah ke gawang (warna menurut tenaga)
  const arrAng = [null, null], arrT = [-9, -9]
  function arrowShape(c, x, z, ang, len, wShaft, wHead, fill, stroke, k) {
    const dx = Math.cos(ang), dz = Math.sin(ang), nx = -dz, nz = dx, r0 = 24, tip = r0 + len, hl = Math.min(36, Math.max(18, len * .32)), se = tip - hl
    const P = (a, b) => [x + dx * a + nx * b, .7, z + dz * a + nz * b]
    fillPoly(c, [P(r0, -wShaft), P(se, -wShaft), P(se, -wHead), P(tip, 0), P(se, wHead), P(se, wShaft), P(r0, wShaft)], fill, stroke, Math.max(1, 1.5 * k))
  }
  function drawArrows(c, g, t) {
    const seen = [false, false]
    for (const a of F.arrows(g)) {
      if (a.k === 'ptarget') { fillPoly(c, Array.from({ length: 22 }, (_, i) => [a.tx + Math.cos(i / 22 * TAU) * 20, .8, a.tz + Math.sin(i / 22 * TAU) * 20]), 'rgba(56,189,248,.07)', 'rgba(56,189,248,.55)', 1.6); continue }
      if (a.k === 'ball') continue
      const tm = a.team ? 1 : 0, want = Math.atan2(a.dz, a.dx)
      if (arrAng[tm] === null || t - arrT[tm] > .3) arrAng[tm] = want
      let df = want - arrAng[tm]; while (df > Math.PI) df -= TAU; while (df < -Math.PI) df += TAU
      arrAng[tm] += Math.abs(df) < .02 ? df : df * Math.min(1, rdt * 20); arrT[tm] = t; seen[tm] = true
      const col = a.k === 'rshoot' ? ['rgba(255,212,94,.62)', 'rgba(60,40,0,.75)'] : a.k === 'pass' ? (a.lob ? ['rgba(244,114,182,.6)', 'rgba(60,10,40,.75)'] : ['rgba(56,189,248,.6)', 'rgba(5,30,50,.75)'])
        : a.u > .85 ? ['rgba(240,71,71,.62)', 'rgba(50,5,5,.75)'] : a.u > .55 ? ['rgba(240,178,50,.62)', 'rgba(50,30,0,.75)'] : ['rgba(255,255,255,.55)', 'rgba(8,16,10,.7)']
      const len = clamp(a.len - 24, 50, 520), k = clamp((pj(a.x, 0, a.z) || [0, 0, 1])[2], .6, 1.6)
      arrowShape(c, a.x, a.z, arrAng[tm], len, 4.5 + (a.u || 0) * 3, 12 + (a.u || 0) * 4, col[0], col[1], k)
      if (a.k === 'pass' && a.tx !== undefined) fillPoly(c, Array.from({ length: 22 }, (_, i) => [a.tx + Math.cos(i / 22 * TAU) * 26, .8, a.tz + Math.sin(i / 22 * TAU) * 26]), 'rgba(255,255,255,.1)', a.lob ? '#f472b6' : '#38bdf8', 2.6)
      else if (a.k === 'rshoot') fillPoly(c, Array.from({ length: 22 }, (_, i) => [a.tx + Math.cos(i / 22 * TAU) * 16, .8, a.tz + Math.sin(i / 22 * TAU) * 16]), 'rgba(255,212,94,.18)', '#ffd45e', 2.6)
    }
    for (let i = 0; i < 2; i++) if (!seen[i] && t - arrT[i] > .3) arrAng[i] = null
  }
  // ----- offside: garis putus-putus, penanda pemain yang offside, lingkaran merah + bendera setelah peluit -----
  function offsideLine(c, x, col, alpha, wd) {
    const segs = []; for (let z = -PZW; z < PZW; z += 96) segs.push([[x, .5, z], [x, .5, Math.min(z + 58, PZW)]])
    lines(c, segs, col, wd, alpha)
  }
  function drawOffside(c, g) {
    const o = g.off, f = g.offFx
    if (o && g.phase === 'play') { // bola baru dioper: tampilkan garis offside & pemain yang berdiri di posisi offside
      const a = clamp(1 - (g.t - o.t) / 2.6, 0, 1) * .85
      if (a > .02) {
        offsideLine(c, o.lx, '#ffd45e', a, 5)
        for (const q of o.set) {
          const P = pj(q.x, 60, q.z); if (!P || q.act === 'down') continue
          const k = clamp(P[2], .8, 1.6)
          c.save(); c.globalAlpha = a; c.fillStyle = '#ffd45e'; c.strokeStyle = '#0d0f14'; c.lineWidth = 1.6 * k
          c.beginPath(); c.moveTo(P[0], P[1] + 9 * k); c.lineTo(P[0] - 7 * k, P[1] - 5 * k); c.lineTo(P[0] + 7 * k, P[1] - 5 * k); c.closePath(); c.fill(); c.stroke(); c.restore()
        }
      }
    }
    if (f) { // offside sudah ditiup
      const a = clamp((3.4 - f.t) / .6, 0, 1) * clamp(f.t / .08, 0, 1)
      offsideLine(c, f.lx, '#ffd45e', a * .95, 6.5)
      fillPoly(c, Array.from({ length: 26 }, (_, i) => [f.x + Math.cos(i / 26 * TAU) * 30, .8, f.z + Math.sin(i / 26 * TAU) * 30]), `rgba(240,71,71,${.2 * a})`, `rgba(240,71,71,${.95 * a})`, 2.6)
      const P = pj(f.x, 66, f.z)
      if (P) { // bendera hakim garis
        const k = clamp(P[2], .8, 1.6), wv = Math.sin(tick * 9) * 2 * k
        c.save(); c.globalAlpha = a; c.strokeStyle = '#0d0f14'; c.lineWidth = 3.2 * k; c.beginPath(); c.moveTo(P[0], P[1] + 14 * k); c.lineTo(P[0], P[1] - 12 * k); c.stroke()
        c.fillStyle = '#ffd23f'; c.strokeStyle = '#0d0f14'; c.lineWidth = 1.6 * k
        c.beginPath(); c.moveTo(P[0], P[1] - 12 * k); c.lineTo(P[0] + 15 * k, P[1] - 9 * k + wv); c.lineTo(P[0] + 14 * k, P[1] - 1 * k + wv); c.lineTo(P[0], P[1] + 1 * k); c.closePath(); c.fill(); c.stroke()
        c.fillStyle = '#e5303a'; c.beginPath(); c.moveTo(P[0], P[1] - 5 * k); c.lineTo(P[0] + 14.5 * k, P[1] - 5 * k + wv); c.lineTo(P[0] + 14 * k, P[1] - 1 * k + wv); c.lineTo(P[0], P[1] + 1 * k); c.closePath(); c.fill(); c.restore()
      }
    }
  }

  // ======================================================= REPLAY (gaya siaran FIFA) =======================================================
  // potongan 1 'tv'  : kamera siaran di sisi lapangan mengikuti bola dengan gerak halus (jalur fokus dihaluskan maju-mundur, jadi tidak tersentak)
  // potongan 2 'goal': gerak lambat dari belakang gawang yang dibobol · 'foul': gerak lambat mengorbit titik pelanggaran
  function rpFocus(R) {
    if (R.foc) return R.foc
    const n = R.fr.length, xs = new Array(n), zs = new Array(n), k = .14
    let ax = R.fr[0].b[0], az = R.fr[0].b[2]
    for (let i = 0; i < n; i++) { ax += (R.fr[i].b[0] - ax) * k; az += (R.fr[i].b[2] - az) * k; xs[i] = ax; zs[i] = az }
    let bx = R.fr[n - 1].b[0], bz = R.fr[n - 1].b[2]
    for (let i = n - 1; i >= 0; i--) { bx += (R.fr[i].b[0] - bx) * k; bz += (R.fr[i].b[2] - bz) * k; xs[i] = (xs[i] + bx) / 2; zs[i] = (zs[i] + bz) / 2 }
    let ev = 0; for (let i = 0; i < n; i++) if (R.fr[i].t - R.t0 <= R.ev + 1e-6) ev = i
    return (R.foc = { xs, zs, ev })
  }
  function replayPose(R) {
    const F0 = rpFocus(R), n = R.fr.length, i = R.i, j = Math.min(i + 1, n - 1), u = R.u || 0, S = R.seg
    const fx = lerp(F0.xs[i], F0.xs[j], u), fz = lerp(F0.zs[i], F0.zs[j], u), pr = clamp((R.tp - S.a) / Math.max(.01, S.b - S.a), 0, 1)
    cam.cx = fx; cam.cz = fz; cam.zoom = 1
    // Kamera replay TIDAK BOLEH menembus tribun / papan iklan / gawang. Batas aman: papan iklan di x=±(PX+90), z=±(PZW+46); tribun mulai x=±(PX+150), z=±(PZW+140),
    // tribun samping setinggi ±204 dan tembok belakangnya di z=±(PZW+356). Nilai di luar batas ditekuk halus (soft) agar gerak kamera tidak patah.
    const soft = (v, lim) => { const a = Math.abs(v), k = lim * .72; return a <= k ? v : Math.sign(v) * (k + (lim - k) * Math.tanh((a - k) / (lim - k))) }
    const XS = PX + 70, ZS = PZW + 28
    if (S.cam === 'goal') {
      // dari belakang-samping gawang, masih di dalam papan iklan (dulu x=±1300 = di dalam tribun)
      const last = R.fr[n - 1].b, sx = last[0] >= 0 ? 1 : -1, side = last[2] >= 0 ? -1 : 1
      const ex = sx * (PX + 62), ey = 150 - 42 * pr, ez = side * (330 - 70 * pr)
      return { ex, ey, ez, tx: lerp(fx, sx * (PX - 40), .45 + .35 * pr), ty: 22, tz: fz * .45, f: 760 + 260 * pr }
    }
    if (S.cam === 'foul') {
      const cx = F0.xs[F0.ev], cz = F0.zs[F0.ev], th = -2.5 + 1.15 * pr, r = 330 - 50 * pr
      let ex = cx + Math.cos(th) * r, ez = cz + Math.sin(th) * r
      if (Math.abs(ex) > XS) ex = cx - Math.cos(th) * r // di sisi yang menabrak tembok -> pindah ke sisi seberang kejadian
      if (Math.abs(ez) > ZS) ez = cz - Math.sin(th) * r
      return { ex: soft(ex, XS), ey: 92 + 36 * pr, ez: soft(ez, ZS), tx: cx, ty: 22, tz: cz, f: 1280 + 140 * pr }
    }
    // kamera TV tinggi di atas tribun samping (ey >= 255 > tinggi tribun), tidak pernah keluar dari tembok belakang tribun
    const ex = soft(fx * .94 + Math.sin(R.el * .45) * 40, PX + 100), ez = clamp(-PZW - 300 + clamp(fz, -PZW, PZW) * .2, -PZW - 330, -PZW - 150), ey = 285 - 30 * pr, tz = fz * .74 + 36
    const dist = Math.hypot(ex - fx, ey, ez - tz)
    return { ex, ey, ez, tx: fx, ty: 6, tz, f: clamp(dist * 1.24, 1020, 1700) * (1 + .07 * pr) }
  }
  function wipe(c, u, col, cover) { // tirai miring bergaris warna tim; cover = menutup layar, selain itu = membuka
    const s = 200, e = lerp(-s, W + s * 2, u)
    c.save(); c.fillStyle = '#0a0c11'; c.beginPath()
    if (cover) { c.moveTo(-s * 2, 0); c.lineTo(e, 0); c.lineTo(e - s, H); c.lineTo(-s * 2, H) } else { c.moveTo(e, 0); c.lineTo(W + s * 3, 0); c.lineTo(W + s * 3, H); c.lineTo(e - s, H) }
    c.closePath(); c.fill()
    c.fillStyle = col; c.beginPath(); c.moveTo(e, 0); c.lineTo(e + 46, 0); c.lineTo(e + 46 - s, H); c.lineTo(e - s, H); c.closePath(); c.fill()
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(e + 46, 0); c.lineTo(e + 54, 0); c.lineTo(e + 54 - s, H); c.lineTo(e + 46 - s, H); c.closePath(); c.fill()
    c.restore()
  }
  function nameTag(c, p, text, col) {
    const P = pj(p.x, 64, p.z); if (!P) return
    const k = clamp(P[2], .8, 1.5), w = (text.length * 8.2 + 18) * k
    c.save(); c.translate(P[0], P[1] - 8 * k); c.fillStyle = '#0d0f14e6'; rr(c, -w / 2, -13 * k, w, 22 * k, 6 * k); c.fill(); c.fillStyle = col; c.fillRect(-w / 2, -13 * k, 4 * k, 22 * k)
    c.font = font(14 * k, "'UI', Poppins"); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(text, 2 * k, -1.5 * k); c.restore()
    c.save(); c.fillStyle = '#0d0f14e6'; c.beginPath(); c.moveTo(P[0] - 5 * k, P[1] + 8 * k); c.lineTo(P[0] + 5 * k, P[1] + 8 * k); c.lineTo(P[0], P[1] + 15 * k); c.fill(); c.restore()
  }
  function replayMarks(c, g0, R) { // lingkaran + label pemain kunci: pencetak gol / pelanggar (+ korban)
    const V = R.view, I = R.info, T = g0.teams, by = (tm, num) => V.P.find((p) => p.team === tm && p.num === num && !p.gk)
    if (R.kind === 'goal') {
      const p = I.own ? null : by(I.team, I.num); if (!p) return
      ring(c, p, T[I.team].c1, R.el, null); nameTag(c, p, T[I.team].code + ' #' + I.num, T[I.team].c1)
    } else {
      const p = by(I.team, I.num), q = V.P.filter((x) => x.team === I.vteam && x.act === 'down')[0]
      if (p) { ring(c, p, '#ffd23f', R.el, null); nameTag(c, p, T[I.team].code + ' #' + I.num, I.card === 2 ? '#e5303a' : I.card === 1 ? '#ffd23f' : '#fff') }
      if (q) ring(c, q, '#fff', R.el, null)
    }
  }
  function replayHUD(c, g0, R) {
    const S = R.seg, I = R.info, T = g0.teams, a = ease(R.el / .45), tcol = T[I.team] ? T[I.team].c1 : '#fff', slow = S.sp < .6
    // gelap di tepi + sedikit nuansa dingin: tampilan "siaran ulang"
    c.save(); const gr = c.createRadialGradient(W / 2, H * .5, H * .3, W / 2, H * .5, H * .95); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.34)'); c.fillStyle = gr; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(40,90,160,.05)'; c.fillRect(0, 0, W, H); c.restore()
    replayMarks(c, g0, R)
    // lencana REPLAY (miring) di kiri atas
    c.save(); c.translate(-(1 - a) * 340, 0)
    c.fillStyle = '#0d0f14ee'; c.beginPath(); c.moveTo(34, 26); c.lineTo(262, 26); c.lineTo(246, 76); c.lineTo(18, 76); c.closePath(); c.fill()
    c.fillStyle = tcol; c.beginPath(); c.moveTo(34, 26); c.lineTo(46, 26); c.lineTo(30, 76); c.lineTo(18, 76); c.closePath(); c.fill()
    c.font = font(38); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('REPLAY', 62, 52)
    const blink = .55 + .45 * Math.sin(R.el * 7); c.fillStyle = `rgba(240,71,71,${blink})`; c.beginPath(); c.arc(232, 51, 6.5, 0, TAU); c.fill()
    let cap = ''
    if (R.kind === 'goal') cap = I.own ? 'GOL BUNUH DIRI · ' + T[I.team].code : 'GOL · ' + T[I.team].code + ' #' + I.num + ' · ' + I.min + "'"
    else cap = (I.card === 2 ? 'KARTU MERAH' : I.card === 1 ? 'KARTU KUNING' : I.pen ? 'PELANGGARAN · PENALTI' : 'PELANGGARAN') + ' · ' + T[I.team].code + ' #' + I.num
    c.font = font(17, "'UI', Poppins"); const tw = c.measureText(cap).width + 26
    c.fillStyle = '#0d0f14d0'; rr(c, 24, 84, tw, 28, 7); c.fill()
    if (R.kind === 'foul' && I.card) { c.fillStyle = I.card === 2 ? '#e5303a' : '#ffd23f'; rr(c, 32, 89, 11, 17, 2); c.fill() }
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(cap, 24 + (R.kind === 'foul' && I.card ? 28 : 13), 99)
    if (slow) { const sw = 178; c.fillStyle = '#f0b232'; rr(c, 24, 120, sw, 26, 7); c.fill(); c.fillStyle = '#17120a'; c.font = font(17); c.textBaseline = 'middle'; c.fillText('GERAK LAMBAT', 38, 134) }
    c.restore()
    // bilah kemajuan di bawah
    const tot = R.segs.length, seg = R.si, pg = clamp((R.tp - S.a) / Math.max(.01, S.b - S.a), 0, 1)
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, H - 7, W, 7); c.fillStyle = tcol; c.fillRect(0, H - 7, W * (seg + pg) / tot, 7)
    // status lewati (butuh persetujuan semua pemain manusia)
    const hs = [0, 1].filter((t) => g0.human[t])
    let txt
    if (hs.length === 1) txt = R.skip[hs[0]] ? 'MELANJUTKAN…' : 'TEKAN LEWATI UNTUK MELANJUTKAN'
    else txt = R.skip[0] && R.skip[1] ? 'MELANJUTKAN…' : R.skip[0] || R.skip[1] ? 'MENUNGGU ' + (R.skip[0] ? 'PEMAIN 2' : 'PEMAIN 1') + ' IKUT LEWATI' : 'REPLAY BERHENTI JIKA KEDUA PEMAIN MELEWATI'
    pill(c, txt, W / 2, H - 44, 13, a)
    if (hs.length === 2) for (const t of hs) { const x = W / 2 + (t ? 1 : -1) * 150, y = H - 76; c.save(); c.globalAlpha = a; c.fillStyle = '#0d0f14d0'; rr(c, x - 44, y - 13, 88, 26, 13); c.fill(); c.beginPath(); c.arc(x - 26, y, 7, 0, TAU); c.fillStyle = R.skip[t] ? '#36e06a' : 'rgba(255,255,255,.25)'; c.fill(); c.font = font(14, "'UI', Poppins"); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText('P' + (t + 1), x - 12, y + 1); c.fillStyle = R.skip[t] ? '#36e06a' : '#ffffffaa'; c.fillText(R.skip[t] ? 'lewati' : 'tonton', x + 8 - (R.skip[t] ? 3 : 0), y + 1); c.restore() }
    // tirai: membuka di awal tiap potongan, menutup saat replay berakhir
    if (R.ending) wipe(c, clamp(R.endT / .32, 0, 1), tcol, true)
    else if (R.sel < .4) wipe(c, R.sel / .4, tcol, false)
  }
  function match(c, g0, o = {}) {
    const now = performance.now(); let dt = (now - lastDraw) / 1000; lastDraw = now; dt = dt > 0 && dt < .1 ? dt : .016; rdt = dt
    const R = g0.phase === 'replay' && g0.rp && g0.rp.view ? g0.rp : null, g = R ? R.view : g0
    if (!R && cam.rep) { cam.rep = false; cam.init = false; cam.bl = 0; cam.last = cam.from = null; cam.kind = 'o'; cam.yawOn = false; trail = [] } else if (R && !cam.rep) { cam.rep = true; trail = [] }
    const t = g.t; tick = t; if (!crowd) makeCrowd(g.teams); if (!bt) buildBoards()
    const T = TH(), sh = o.shake || 0; shx = sh ? (Math.random() - .5) * sh : 0; shy = sh ? (Math.random() - .5) * sh : 0
    const intro = !R && g.phase === 'intro', E = intro ? introPose(g.pt) : R ? replayPose(R) : followCam(g, dt)
    look(E.ex, E.ey, E.ez, E.tx, E.ty, E.tz, E.f)
    if (o.fx && !R) o.fx.cx = cam.cx
    sky(c)
    const chase = !intro && (!!R || cam.kind === 'c') // replay: kamera bebas di dalam stadion, semua tribun digambar urut kedalaman
    let hz
    if (chase) { const hx = E.tx - E.ex, hzz = E.tz - E.ez, hl = Math.hypot(hx, hzz) || 1; hz = pj(E.ex + hx / hl * 40000, E.ey, E.ez + hzz / hl * 40000) } else hz = pj(E.tx, 0, 9000)
    hills(c, hz ? hz[1] : -200)
    pitchFull(c)
    towersM(c, T)
    if (chase) { // kamera di dalam stadion menghadap ke segala arah: semua tribun digambar dari yang terjauh ke terdekat, semuanya di belakang pemain
      const SS = [[FAR, crowd.far, 0, PZW + 140 + FAR.N * FAR.TD / 2], [NEARS, crowd.near, 0, -PZW - 140 - NEARS.N * NEARS.TD / 2], [ENDL, crowd.end, -PX - 150 - ENDL.N * ENDL.TD / 2, 0], [ENDR, crowd.end, PX + 150 + ENDR.N * ENDR.TD / 2, 0]]
      SS.sort((a, d) => depth(d[2], 0, d[3]) - depth(a[2], 0, a[3]))
      for (const q of SS) stand(c, q[0], q[1], g.excite, t)
      boardsX(c, -PZW - 46, -PX - 120, PX + 120, 26, false, 300)
    } else { stand(c, FAR, crowd.far, g.excite, t); stand(c, ENDL, crowd.end, g.excite, t); stand(c, ENDR, crowd.end, g.excite, t) }
    boardsX(c, PZW + 46, -PX - 120, PX + 120, 26, false, 300); boardsZ(c, -PX - 90, -PZW - 46, PZW + 46, 26, 1, 220); boardsZ(c, PX + 90, -PZW - 46, PZW + 46, 26, -1, 220)
    goalBack(c, -1, g, t); goalBack(c, 1, g, t)
    // bayangan
    const ALL = g.ref ? g.P.concat([g.ref]) : g.P
    const onScr = (p) => { const P = pj(p.x, 0, p.z); return !!P && P[0] > -110 * P[2] && P[0] < W + 110 * P[2] && P[1] > -10 && P[1] - 66 * P[2] < H }
    for (const p of ALL) if (onScr(p)) playerShadow(c, p)
    const b = g.ball
    const bh = clamp(b.y / 200, 0, 1)
    ground(b.x, b.z, 12 * (1 - bh * .3), 6 * (1 - bh * .3), .12, c); ground(b.x, b.z, 8 * (1 - bh * .4), 4.2 * (1 - bh * .4), .4 - bh * .15, c)
    // jejak bola cepat
    if (b.sp > 560) { trail.push([b.x, b.y, b.z]); if (trail.length > 8) trail.shift() } else if (trail.length) trail.shift()
    trail.forEach(([x, y, z], i) => { const P = pj(x, y, z); if (!P) return; c.globalAlpha = (i / trail.length) * .28; c.fillStyle = '#fff'; c.beginPath(); c.arc(P[0], P[1], 8 * P[2] * (.45 + i / trail.length * .5), 0, TAU); c.fill() }); c.globalAlpha = 1
    if (!intro && !o.demo && !R) drawArrows(c, g, t)
    if (!intro && !R) drawOffside(c, g)
    // pemain (urut kedalaman)
    const prims = []
    let near = null, nd = 46; { for (const p of ALL) { if (p.act === 'line') continue; const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < nd && b.y < 70) { nd = d; near = p } } }
    const bAng = b.roll * (Math.cos(b.rd) >= 0 ? 1 : -1)
    for (const p of ALL) { const P = pj(p.x, 0, p.z); if (P && P[0] > -110 * P[2] && P[0] < W + 110 * P[2] && P[1] > -10 && P[1] - 66 * P[2] < H) prims.push({ d: P[3], f: (c2) => drawStick(c2, p, g, { team: p.ref ? null : g.teams[p.team], ball: p === near ? b : null, ang: bAng }) }) }
    cornerFlags(prims, T)
    const bp = pj(b.x, b.y, b.z); if (bp && !near) prims.push({ d: bp[3] - 2, f: (c2) => ball3(c2, b.x, b.y, b.z, 8, bAng) })
    prims.sort((a, d) => d.d - a.d)
    if (!intro && !o.demo && !R) { const AR = F.arrows(g); for (const t2 of [0, 1]) if (g.human[t2] && g.act[t2] && g.phase !== 'goal') { const gkp = g.phase === 'set' && g.sp && g.sp.team === t2 && g.sp.taker.gk ? g.sp.taker : g.phase === 'play' && g.owner && g.owner.gk && g.owner.team === t2 ? g.owner : null; ring(c, gkp || g.act[t2], g.teams[t2].c1, t, AR.find((q) => q.team === t2 && q.k !== 'ball' && q.k !== 'ptarget')) } }
    for (const q of prims) q.f(c)
    goalFront(c, -1, g, t); goalFront(c, 1, g, t)
    if (!chase && E.ez > -700) { stand(c, NEARS, crowd.near, g.excite, t); boardsX(c, -PZW - 46, -PX - 120, PX + 120, 26, false, 300) }
    o.fx && !R && o.fx.draw(c, (x, y, z) => { const P = pj(x, 560 - y, z); return P ? [P[0], P[1], P[2]] : [-999, -999, 0] })
    if (intro) {
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; badge(c, s * 200, 96, 0, g.teams[i], t, i) }
      roof(c, g.pt < 3.2 ? .96 : Math.max(0, .96 - (g.pt - 3.2) * .9), E.ey)
      if (g.pt < 2.4) { c.save(); for (let i = 0; i < 7; i++) { const x = ((i * 233 + t * 38) % (W + 300)) - 150, y = 130 + (i * 71) % 380, a = (1 - g.pt / 2.4) * .3; const gr = c.createRadialGradient(x, y, 0, x, y, 120); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(x - 120, y - 120, 240, 240) } c.restore() }
    }
    night(c); haze(c)
    // lapisan teks / penanda
    if (R) { replayHUD(c, g0, R); return }
    if (!intro && !o.demo) {
      for (const t2 of [0, 1]) {
        const a = g.human[t2] ? g.act[t2] : null; if (!a || g.phase === 'goal') continue
        if (a.chg > .02) {
          const P = pj(a.x, 50, a.z); if (P) { const k = clamp(P[2], .9, 1.5), u = clamp(a.chg / F.CHARGE, 0, 1), bw = 54 * k, bx = P[0] - bw / 2, by = P[1] - 18 * k
            c.fillStyle = '#0d0f14cc'; rr(c, bx - 2, by - 2, bw + 4, 11 * k, 5.5 * k); c.fill(); const gr = c.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#23a55a'); gr.addColorStop(.6, '#f0b232'); gr.addColorStop(1, '#f04747'); c.fillStyle = gr; rr(c, bx, by, bw * u, 7 * k, 3.5 * k); c.fill() }
        }
        if (a.pchg > .02) {
          const P = pj(a.x, 50, a.z); if (P) { const k = clamp(P[2], .9, 1.5), u = clamp(a.pchg / F.PCH, 0, 1), bw = 62 * k, bx = P[0] - bw / 2, by = P[1] - (a.chg > .02 ? 34 : 20) * k
            c.fillStyle = '#0d0f14d0'; rr(c, bx - 2, by - 2, bw + 4, 12 * k, 6 * k); c.fill()
            const gr = c.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#38bdf8'); gr.addColorStop(.6, '#818cf8'); gr.addColorStop(1, '#f472b6'); c.fillStyle = gr; rr(c, bx, by, Math.max(4, bw * u), 8 * k, 4 * k); c.fill()
            c.fillStyle = '#ffffff88'; c.fillRect(bx + bw * (F.TAPP / F.PCH), by, 1.5 * k, 8 * k) // batas: di bawah garis = oper otomatis
            c.font = font(11 * k, "'UI', Poppins"); c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#000b'; c.lineWidth = 3; const tx = u < F.TAPP / F.PCH ? 'OPER' : u > .86 ? 'LAMBUNG ' + Math.round(u * 100) + '%' : 'OPER ' + Math.round(u * 100) + '%'; c.strokeText(tx, P[0], by - 3 * k); c.fillText(tx, P[0], by - 3 * k) }
        }
        if (cam.kind !== 'c') offscreen(c, a, g.teams[t2].c1, g.two ? 'P' + (t2 + 1) : '') // kamera belakang kepala selalu mengikuti pemain, penunjuk tidak perlu
      }
      if (g.phase !== 'goal' && g.phase !== 'end') radar(c, g)
      if (g.phase === 'set' && g.sp) {
        if (g.offFx) { const f = g.offFx, u = f.t, a = clamp((3.1 - u) / .4, 0, 1) * clamp(u / .1, 0, 1), sc = lerp(1.9, 1, ease(u / .25)); c.save(); c.translate(W / 2, 250); c.scale(sc, sc); ptext(c, 'OFFSIDE!', 0, 0, 96, '#ffd45e', a); ptext(c, g.teams[f.team].code + ' #' + f.num + ' · posisi offside', 0, 64, 28, '#fff', a); c.restore() }
        pill(c, g.sp.off ? 'OFFSIDE · TENDANGAN BEBAS' : SPN[g.sp.pen ? 'pen' : g.sp.kind], W / 2, 112, 19, ease(g.sp.t / .25))
        if (!g.sp.ready) pill(c, 'MENUNGGU SEMUA PEMAIN BERBARIS…', W / 2, 150, 14, ease((g.sp.t - .1) / .3))
        const A = g.sp.ready ? g.sp.aim : null; if (A && g.human[g.sp.team]) { const tx = g.sp.pen ? 'GERAKKAN STIK UNTUK MEMILIH ARAH · TEMBAK' : A.canShoot ? 'STIK KE GAWANG = BIDIK TEMBAKAN · STIK KE ARAH LAIN = UMPAN KE REKAN (OPER PENDEK · TEMBAK JAUH)' : g.sp.taker.gk ? 'STIK: PILIH REKAN · OPER = PENDEK · TEMBAK = JAUH' : 'STIK: PILIH REKAN · OPER / TEMBAK'; pill(c, tx, W / 2, 150, 14, ease((g.sp.t - .15) / .3)) }
      }
      else if (g.phase === 'play' && g.owner && g.owner.gk && g.human[g.owner.team]) pill(c, 'KIPER MEMEGANG BOLA · STIK: PILIH REKAN · OPER = PENDEK · TEMBAK = JAUH', W / 2, 112, 14, ease((g.owner.t - .1) / .3))
      if (g.phase === 'ready') { const u = g.pt / 1.15; if (u > .35) { pill(c, 'KICK OFF', W / 2, 112, 20, clamp((u - .35) * 4, 0, 1)); const tk = g.owner; if (tk && g.human[tk.team] && g.act[tk.team] === tk) pill(c, 'OPER BOLA UNTUK MEMULAI', W / 2, 150, 15, clamp((u - .6) * 3, 0, 1)) } }
      if (g.phase === 'goal') goalBanner(c, g, o)
      if (g.cardFx) { const f = g.cardFx, P = pj(f.x, 96 + Math.min(f.t, .4) * 30, f.z); if (P) { const k = clamp(P[2], .9, 1.6), a = clamp(2.4 - f.t, 0, 1); c.save(); c.globalAlpha = a; c.translate(P[0], P[1]); c.rotate(-.12); c.fillStyle = f.card === 2 ? '#e5303a' : '#ffd23f'; c.strokeStyle = '#fff'; c.lineWidth = 2; rr(c, -9 * k, -13 * k, 18 * k, 26 * k, 3 * k); c.fill(); c.stroke(); c.restore() } }
      else if (g.phase === 'half') banner(c, 'BABAK PERTAMA SELESAI', g.score[0] + ' - ' + g.score[1] + ' · TIM BERTUKAR SISI', '#fff', g.pt / 2.4, 250, 64)
      else if (g.phase === 'end' && (g.forfeit === 0 || g.forfeit === 1)) banner(c, g.teams[g.forfeit].name.toUpperCase() + ' KALAH', 'Tersisa 6 pemain · ' + g.score[0] + ' - ' + g.score[1], '#fff', Math.min(1, g.pt / 1), 250, 58)
      else if (g.phase === 'end') banner(c, 'PELUIT PANJANG', g.score[0] + ' - ' + g.score[1], '#fff', Math.min(1, g.pt / 1), 250, 84)
    }
    // transisi potong (sinematik -> permainan)
    let dip = 0
    if (intro && g.pt > 5.1) dip = clamp((g.pt - 5.1) / .5, 0, 1); else if (g.phase === 'ready' && g.pt < .45) dip = 1 - g.pt / .45
    if (dip > 0) { c.save(); c.globalAlpha = dip; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.restore() }
  }

  // ======================================================= ADEGAN PENALTI (kamera di belakang penendang) =======================================================
  const GX0 = 340, GX1 = 940, GBAR = 170, GGND = 430, GZP = 900, SPOT = 600
  const GW = (GX1 - GX0) / 2, GHP = GGND - GBAR
  // rangka manusia dari depan / belakang. o: {x, y (pinggul), z, sc, view, tilt, arms, legs}
  function rig(P, o) {
    const sc = o.sc, T = o.tilt || 0, ct = Math.cos(T), st = Math.sin(T)
    const L = (lx, ly, lz = 0) => [o.x + (lx * ct + ly * st) * sc, o.y + (-lx * st + ly * ct) * sc, o.z + lz * sc]
    const hip = L(0, 0), sh = L(0, 28), head = L(0, 47)
    const d = pj(...L(0, 20)); if (!d) return
    const kit = o.kit, view = o.view
    const arms = o.arms, legs = o.legs, gkp = !!o.glove
    const items = [], mid = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
    // kaki: paha hitam + celana gembung + kaos kaki berwarna + sepatu putih (gaya karakter 3D baru)
    legs.forEach((lg, i) => { items.push({ d: pj(...L(lg.k[0], lg.k[1], lg.k[2] || 0))?.[3] ?? d[3], f: (c) => {
      const hp = L(i ? 8 : -8, 0), kn = L(...lg.k), ft = L(...lg.f), toe = L(lg.f[0], lg.f[1] - 3, (lg.f[2] || 0) + (view === 'back' ? 7 : -7))
      cap(c, hp, kn, 13 * sc, 11.5 * sc, LIMB); cap(c, kn, ft, 11.5 * sc, 9 * sc, LIMB)
      cap(c, mid(kn, ft, .3), ft, 12.5 * sc, 10 * sc, kit.c3)
      cap(c, hp, mid(hp, kn, .74), 18 * sc, 15 * sc, kit.c2)
      cap(c, L(lg.f[0], lg.f[1] - 2.5, lg.f[2] || 0), toe, 11.5 * sc, 10.5 * sc, '#f2f4f8')
    } }) })
    arms.forEach((ar, i) => { items.push({ d: d[3] + (view === 'back' ? -2 : 2), f: (c) => {
      const s0 = L(i ? 15 : -15, 25), el = L(...ar.e), hd = L(...ar.h)
      cap(c, s0, el, 9.5 * sc, 8.5 * sc, LIMB); cap(c, el, hd, 8.5 * sc, 7.5 * sc, LIMB)
      cap(c, s0, mid(s0, el, .62), 14 * sc, 12.5 * sc, kit.c1)
      const Hh = pj(...hd); if (Hh) sphere(c, Hh, (gkp ? 9.2 : 6.4) * sc * Hh[2], gkp ? o.glove : LIMB)
    } }) })
    items.push({ d: d[3], f: (c) => {
      const w = view === 'back' ? -1 : 1
      cap(c, L(0, 0), L(0, -8), 24 * sc, 24 * sc, kit.c2)
      cap(c, L(0, 29), L(0, 1), 27 * sc, 22 * sc, kit.c1, (Q, c2) => { if (kit.c2 && view === 'back') { c2.fillStyle = 'rgba(255,255,255,.0)' } })
      cap(c, L(0, 29), L(0, 36), 9 * sc, 8 * sc, LIMB)
      const H = pj(...head); if (!H) return
      const R = 12.6 * sc * H[2]; blackHead(c, H, R, .26)
      if (view === 'front') for (const sx of [-1, 1]) { // mata menghadap kamera, pupil melirik ke arah bola / bidikan
        const ex = H[0] + sx * R * .38, ey = H[1] + R * .1, rx = R * .27, ry = R * .33
        c.fillStyle = '#fbfcff'; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, TAU); c.fill()
        c.fillStyle = '#0a0c11'; c.beginPath(); c.arc(ex + R * .03, ey + R * .06, R * .17, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(ex - R * .03, ey, R * .055, 0, TAU); c.fill()
      }
      void w
    } })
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
    const gk = { x: kcx, y: Math.max(kcy - 0, 36), z: gz0 - 22, sc: 1.55, tilt, view: 'front', kit: { c1: '#f97316', c2: '#1e293b', c3: '#f97316' }, skin: '#f1c9a0', hair: '#17120d', glove: '#c6f432', band: kt.c1 }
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
      { // panah dari bola menuju titik bidikan (warna sesuai tenaga)
        const bx0 = s.ball.x, by0 = s.ball.y - 18, ax = s.aim.x - bx0, ay = s.aim.y - by0, al = Math.hypot(ax, ay) || 1, ux = ax / al, uy = ay / al, tl = Math.max(20, al - sp - 18), hl = Math.min(34, tl * .5), hw = 15 + s.pow * 6, sw = 4 + s.pow * 3
        const col = s.pow > .85 ? 'rgba(240,71,71,.8)' : s.pow > .55 ? 'rgba(240,178,50,.8)' : 'rgba(255,255,255,.75)', ex = bx0 + ux * tl, ey = by0 + uy * tl, bxh = ex - ux * hl, byh = ey - uy * hl
        c.save(); c.fillStyle = col; c.strokeStyle = 'rgba(8,16,10,.7)'; c.lineWidth = 2; c.beginPath()
        c.moveTo(bx0 - uy * sw, by0 + ux * sw); c.lineTo(bxh - uy * sw, byh + ux * sw); c.lineTo(bxh - uy * hw, byh + ux * hw); c.lineTo(ex, ey); c.lineTo(bxh + uy * hw, byh - ux * hw); c.lineTo(bxh + uy * sw, byh - ux * sw); c.lineTo(bx0 + uy * sw, by0 - ux * sw); c.closePath(); c.fill(); c.stroke(); c.restore()
      }
      c.fillStyle = '#0d0f14cc'; rr(c, 428, 540, 424, 14, 7); c.fill()
      const g = c.createLinearGradient(430, 0, 850, 0); g.addColorStop(0, '#23a55a'); g.addColorStop(.6, '#f0b232'); g.addColorStop(1, '#f04747'); c.fillStyle = g; rr(c, 431, 543, 418 * s.pow, 8, 4); c.fill()
    }
    if (s.phase === 'aim' && s.human[s.k % 2]) ptext(c, 'GERAKKAN STIK UNTUK MEMBIDIK · TAHAN TEMBAK LALU LEPAS', W / 2, 150, 22, '#fff', .8)
    if (s.phase === 'aim' && s.human[1 - (s.k % 2)] && !s.dived) ptext(c, 'TEKAN ARAH UNTUK MENYELAM!', W / 2, 118, 40, '#fff', .55 + .45 * Math.sin(t * 8))
    if (s.phase === 'intro') ptext(c, 'PENALTI ' + (Math.floor(s.k / 2) + 1) + ' — ' + s.teams[s.k % 2].name.toUpperCase(), W / 2, 118, 52, st.c1)
    if (s.phase === 'result' && s.text) { const gol = s.shot.res === 'goal'; banner(c, s.text.toUpperCase(), '', gol ? '#ffe27a' : '#fff', s.pt / 1.4, 215, gol ? 150 : 100) }
    if (s.phase === 'over') banner(c, s.teams[s.winner].name.toUpperCase() + ' MENANG', s.goals[0] + ' - ' + s.goals[1], s.teams[s.winner].c1, Math.min(1, s.pt), 215, 90)
  }
  function setCam(o) { if (!o) return; for (const k of Object.keys(CAMDEF)) if (o[k] !== undefined && o[k] !== null) CAMD[k] = k === 'mode' ? 'atas' : +o[k] }
  return { setCam, getCam() { return Object.assign({}, CAMD) }, camDefaults() { return Object.assign({}, CAMDEF) }, camInput(x, y) { camIn.x = x; camIn.y = y }, chaseYaw() { return cam.kind === 'c' && cam.yawOn ? cam.yaw : null }, init(th, teams) { theme = THEMES[th] ? th : 'siang'; makeCrowd(teams); buildBoards(); trail = []; cam.init = false; cam.kind = 'o'; cam.yawOn = false; cam.bl = 0; cam.last = cam.from = null; lastDraw = performance.now() }, setScale() {}, setQuality(q) { QL = q | 0 }, get quality() { return QL }, punch(v) { cam.pn = Math.max(cam.pn, v) }, rebuild() { buildBoards() }, match, pen, banner, ptext, THEMES, get tick() { return tick } }
})()
