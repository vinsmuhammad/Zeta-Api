// Gambar FOOTBALL: stadion, rumput, gawang, pemain stik, bola, dan adegan adu penalti. Semua digambar sendiri di kanvas.
window.FbArt = (() => {
  'use strict'
  const W = 1280, H = 640, GY = 560, GL = 64, BR = 14, BAR = GY - 160, TAU = Math.PI * 2
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t
  const OL = '#0d0f14'
  const THEMES = {
    siang: { sky: ['#4d9bf0', '#aedcff', '#e8f6ff'], sun: ['#fff6c2', 220, 90, 52], stand: ['#a3abbd', '#7d869c', '#646d84'], roof: '#2c3242', grass: ['#2f9a3e', '#3bab4a'], night: 0, board: ['#e5484d', '#3b82f6', '#f59e0b', '#22c55e', '#a855f7'] },
    senja: { sky: ['#262a63', '#d9526b', '#ffb260'], sun: ['#ffd9a0', 1000, 250, 46], stand: ['#7a6c8e', '#5d5273', '#483f5e'], roof: '#1e1a30', grass: ['#2a8745', '#339852'], night: .25, board: ['#f59e0b', '#a855f7', '#e5484d', '#22c55e', '#3b82f6'] },
    malam: { sky: ['#04081c', '#0d1a45', '#1b2f66'], moon: [1010, 96], stand: ['#3b4566', '#2c3552', '#212843'], roof: '#0f1424', grass: ['#1f7a3b', '#298a47'], night: 1, board: ['#3b82f6', '#22c55e', '#e5484d', '#facc15', '#a855f7'] }
  }
  const TXT = ['ZETA', 'FOOTBALL', 'GOL!', 'ARENA', 'LIGA', 'BOLA', 'SPORT', 'JUARA']
  let theme = 'siang', k = 1, bg = null, bgKey = '', pbg = null, crowd = [], trail = [], cam = { z: 1, x: 640, y: 320 }, tick = 0
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c }
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath() }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const shade = (h, a) => { const [r, g, b] = hex(h), f = (v) => Math.round(clamp(a < 0 ? v * (1 + a) : v + (255 - v) * a, 0, 255)); return `rgb(${f(r)},${f(g)},${f(b)})` }
  const font = (px, fam = 'Anton') => `${px}px ${fam}, 'Archivo Black', Impact, sans-serif`

  // ---------- latar stadion (digambar sekali, lalu disalin tiap frame) ----------
  function sky(c, T) {
    const g = c.createLinearGradient(0, 0, 0, 400); T.sky.forEach((s, i) => g.addColorStop(i / (T.sky.length - 1), s)); c.fillStyle = g; c.fillRect(0, 0, W, 420)
    if (T.sun) { const [col, x, y, r] = T.sun, rg = c.createRadialGradient(x, y, 0, x, y, r * 3.4); rg.addColorStop(0, col); rg.addColorStop(.3, col + 'cc'); rg.addColorStop(1, col + '00'); c.fillStyle = rg; c.fillRect(0, 0, W, 420); c.fillStyle = col; c.beginPath(); c.arc(x, y, r * .55, 0, TAU); c.fill() }
    if (T.moon) { const [x, y] = T.moon; c.fillStyle = '#f4f1de'; c.beginPath(); c.arc(x, y, 26, 0, TAU); c.fill(); c.fillStyle = '#0d1a45'; c.beginPath(); c.arc(x + 11, y - 6, 22, 0, TAU); c.fill(); const rg = c.createRadialGradient(x, y, 20, x, y, 130); rg.addColorStop(0, '#f4f1de33'); rg.addColorStop(1, '#f4f1de00'); c.fillStyle = rg; c.fillRect(x - 130, y - 130, 260, 260) }
    if (T.night) { c.fillStyle = '#fff'; let s = 7; for (let i = 0; i < 90; i++) { s = (s * 16807) % 2147483647; const x = s % W; s = (s * 16807) % 2147483647; const y = s % 150; c.globalAlpha = .25 + (i % 5) * .13; c.fillRect(x, y, i % 7 ? 1.4 : 2.2, i % 7 ? 1.4 : 2.2) } c.globalAlpha = 1 }
    else { c.fillStyle = '#ffffffb0'; for (const [x, y, s] of [[170, 60, 1], [520, 36, .8], [860, 70, 1.2], [1120, 40, .9]]) { c.beginPath(); c.ellipse(x, y, 60 * s, 14 * s, 0, 0, TAU); c.ellipse(x - 30 * s, y + 4 * s, 38 * s, 12 * s, 0, 0, TAU); c.ellipse(x + 34 * s, y + 5 * s, 40 * s, 11 * s, 0, 0, TAU); c.fill() } }
    c.fillStyle = T.night > .5 ? '#0a1130' : T.night ? '#2c2347' : '#8ea3c4'; c.beginPath(); c.moveTo(0, 170); for (let x = 0; x <= W; x += 40) c.lineTo(x, 150 - ((x * 7) % 31) - ((x / 40) % 3) * 8); c.lineTo(W, 230); c.lineTo(0, 230); c.fill()
  }
  function stands(c, T) {
    // dinding belakang + tiga tingkat tempat duduk
    const wall = c.createLinearGradient(0, 130, 0, 400); wall.addColorStop(0, T.stand[2]); wall.addColorStop(1, T.stand[0]); c.fillStyle = wall; c.fillRect(0, 130, W, 270)
    for (let t = 0; t < 3; t++) {
      const y = 155 + t * 80, g = c.createLinearGradient(0, y, 0, y + 80); g.addColorStop(0, T.stand[2 - t > 1 ? 2 : 1]); g.addColorStop(1, T.stand[Math.min(2, 2 - t)]); c.fillStyle = g; c.fillRect(0, y, W, 80)
      c.fillStyle = '#00000033'; c.fillRect(0, y + 74, W, 6); c.fillStyle = '#ffffff22'; c.fillRect(0, y + 70, W, 2)
      c.strokeStyle = '#00000022'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x < W; x += 64) { c.moveTo(x, y); c.lineTo(x, y + 74) } c.stroke()
    }
    // atap + lampu sorot
    c.fillStyle = T.roof; c.fillRect(0, 96, W, 40); c.fillStyle = '#00000055'; c.fillRect(0, 130, W, 8)
    c.fillStyle = T.night ? '#fff4c2' : '#ffffffaa'; for (let x = 20; x < W; x += 34) { c.globalAlpha = T.night ? 1 : .55; c.beginPath(); c.arc(x, 130, 2.6, 0, TAU); c.fill() } c.globalAlpha = 1
    for (const x of [86, W - 86]) {
      c.fillStyle = '#20263a'; c.fillRect(x - 5, 60, 10, 340)
      c.fillStyle = '#10131f'; rr(c, x - 38, 30, 76, 44, 6); c.fill()
      for (let i = 0; i < 12; i++) { c.fillStyle = T.night ? '#fffbe0' : '#e8ecf5'; c.beginPath(); c.arc(x - 26 + (i % 4) * 17.3, 42 + ((i / 4) | 0) * 13, 4.4, 0, TAU); c.fill() }
      if (T.night) { const rg = c.createRadialGradient(x, 52, 4, x, 52, 150); rg.addColorStop(0, '#fffbe0aa'); rg.addColorStop(1, '#fffbe000'); c.fillStyle = rg; c.fillRect(x - 160, 0, 320, 220) }
    }
  }
  function boards(c, T) {
    c.fillStyle = '#10131c'; c.fillRect(0, 396, W, 40)
    for (let i = 0; i < 8; i++) {
      const x = i * 160, col = T.board[i % T.board.length]
      const g = c.createLinearGradient(0, 398, 0, 432); g.addColorStop(0, col); g.addColorStop(1, shade(col, -.35)); c.fillStyle = g; c.fillRect(x + 2, 398, 156, 32)
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(24); c.fillText(TXT[i], x + 80, 416)
    }
    c.fillStyle = '#00000044'; c.fillRect(0, 430, W, 8)
  }
  function grass(c, T) {
    const g = c.createLinearGradient(0, 432, 0, H); g.addColorStop(0, shade(T.grass[0], -.18)); g.addColorStop(.35, T.grass[0]); g.addColorStop(1, shade(T.grass[0], .08)); c.fillStyle = g; c.fillRect(0, 432, W, H - 432)
    c.fillStyle = shade(T.grass[1], 0); c.globalAlpha = .55; for (let x = 0; x < W; x += 160) c.fillRect(x, 432, 80, H - 432); c.globalAlpha = 1
    const sh = c.createLinearGradient(0, 432, 0, 480); sh.addColorStop(0, '#00000055'); sh.addColorStop(1, '#00000000'); c.fillStyle = sh; c.fillRect(0, 432, W, 48)
    c.strokeStyle = '#ffffffd0'; c.lineWidth = 3.4; c.lineCap = 'round'
    c.beginPath(); c.moveTo(0, 446); c.lineTo(W, 446); c.moveTo(0, 634); c.lineTo(W, 634); c.moveTo(640, 446); c.lineTo(640, 634); c.moveTo(GL, 446); c.lineTo(GL, 634); c.moveTo(W - GL, 446); c.lineTo(W - GL, 634); c.stroke()
    c.beginPath(); c.ellipse(640, 540, 120, 44, 0, 0, TAU); c.stroke()
    c.beginPath(); c.ellipse(640, 540, 4, 3, 0, 0, TAU); c.fillStyle = '#fff'; c.fill()
    for (const s of [0, 1]) {
      const x0 = s ? W - GL : GL, d = s ? -1 : 1
      c.beginPath(); c.moveTo(x0, 474); c.lineTo(x0 + d * 232, 474); c.lineTo(x0 + d * 232, 612); c.lineTo(x0, 612); c.moveTo(x0, 506); c.lineTo(x0 + d * 96, 506); c.lineTo(x0 + d * 96, 580); c.lineTo(x0, 580); c.stroke()
      c.beginPath(); c.ellipse(x0 + d * 168, 543, 3.4, 2.6, 0, 0, TAU); c.fill()
      c.beginPath(); c.ellipse(x0 + d * 232, 543, 40, 40, 0, d > 0 ? -1.2 : Math.PI - 1.2, d > 0 ? 1.2 : Math.PI + 1.2); c.stroke()
    }
    if (T.night) { for (const x of [320, 960]) { const rg = c.createRadialGradient(x, 520, 10, x, 520, 420); rg.addColorStop(0, '#fffbe022'); rg.addColorStop(1, '#fffbe000'); c.fillStyle = rg; c.fillRect(0, 432, W, 208) } }
    else if (T.night > 0) { c.fillStyle = '#ff8a3d14'; c.fillRect(0, 432, W, 208) }
    const vg = c.createLinearGradient(0, 560, 0, H); vg.addColorStop(0, '#00000000'); vg.addColorStop(1, '#00000044'); c.fillStyle = vg; c.fillRect(0, 560, W, 80)
  }
  function buildBg() {
    const key = theme + '|' + k.toFixed(3)
    if (bg && bgKey === key) return
    bgKey = key; const T = THEMES[theme]
    bg = mk(W * k, H * k); const c = bg.getContext('2d'); c.scale(k, k)
    sky(c, T); stands(c, T); boards(c, T); grass(c, T)
    // latar adegan penalti (pandangan depan)
    pbg = mk(W * k, H * k); const p = pbg.getContext('2d'); p.scale(k, k)
    sky(p, T); stands(p, T)
    p.fillStyle = '#10131c'; p.fillRect(0, 386, W, 40); for (let i = 0; i < 8; i++) { const col = T.board[i % T.board.length]; p.fillStyle = col; p.fillRect(i * 160 + 2, 388, 156, 32); p.fillStyle = '#fff'; p.textAlign = 'center'; p.textBaseline = 'middle'; p.font = font(24); p.fillText(TXT[i], i * 160 + 80, 406) }
    const g = p.createLinearGradient(0, 426, 0, H); g.addColorStop(0, shade(T.grass[0], -.2)); g.addColorStop(.4, T.grass[0]); g.addColorStop(1, shade(T.grass[0], .1)); p.fillStyle = g; p.fillRect(0, 426, W, H - 426)
    p.globalAlpha = .45; p.fillStyle = T.grass[1]; for (let i = 0, y = 426, h = 14; y < H; i++, y += h, h *= 1.16) if (i % 2) p.fillRect(0, y, W, h); p.globalAlpha = 1
    p.strokeStyle = '#ffffffd0'; p.lineWidth = 4; p.beginPath(); p.moveTo(0, 436); p.lineTo(W, 436); p.moveTo(250, 436); p.lineTo(120, 640); p.moveTo(1030, 436); p.lineTo(1160, 640); p.moveTo(250, 520); p.lineTo(1030, 520); p.stroke()
    p.fillStyle = '#fff'; p.beginPath(); p.ellipse(640, 548, 7, 4, 0, 0, TAU); p.fill()
    p.strokeStyle = '#ffffff90'; p.lineWidth = 3; p.beginPath(); p.moveTo(340, 436); p.lineTo(300, 482); p.lineTo(980, 482); p.lineTo(940, 436); p.stroke()
  }
  function makeCrowd(teams) {
    crowd = []; let s = 11
    const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    const pal = [teams[0].c1, teams[1].c1, teams[0].c1, teams[1].c1, '#d9d9e0', '#8d8e94', '#2a2f45', '#caa86a']
    for (let t = 0; t < 3; t++) for (let r = 0; r < 3; r++) {
      const y = 175 + t * 80 + r * 22
      for (let x = 6 + (r % 2) * 5; x < W; x += 11 + rand() * 2) crowd.push({ x: x + rand() * 3, y, c: pal[(rand() * pal.length) | 0], ph: rand() * TAU, sk: (rand() * 4) | 0 })
    }
  }
  function drawCrowd(c, t, excite, y0 = 0, y1 = 400) {
    const amp = 1 + excite * 5, sp = 2.2 + excite * 7
    const by = {}
    for (const q of crowd) { if (q.y < y0 || q.y > y1) continue; (by[q.c] || (by[q.c] = [])).push(q) }
    for (const col in by) {
      c.fillStyle = col; c.beginPath()
      for (const q of by[col]) { const dy = Math.sin(t * sp + q.ph + q.x * .02) * amp * .5 - Math.max(0, Math.sin(t * sp * 1.3 + q.ph)) * excite * 6; c.rect(q.x - 3.2, q.y - 2 + dy, 6.4, 11) }
      c.fill()
    }
    c.fillStyle = '#e6c3a0'; c.beginPath()
    for (const q of crowd) { if (q.y < y0 || q.y > y1) continue; const dy = Math.sin(t * sp + q.ph + q.x * .02) * amp * .5 - Math.max(0, Math.sin(t * sp * 1.3 + q.ph)) * excite * 6; c.moveTo(q.x + 3, q.y - 6 + dy); c.arc(q.x, q.y - 6 + dy, 3, 0, TAU) }
    c.fill()
    if (excite > .3) { c.strokeStyle = '#ffffffcc'; c.lineWidth = 1.4; c.beginPath(); for (let i = 0; i < crowd.length; i += 9) { const q = crowd[i]; if (q.y < y0 || q.y > y1) continue; const w = Math.sin(t * sp * 1.3 + q.ph) * excite; c.moveTo(q.x + 3, q.y); c.lineTo(q.x + 6 + w * 2, q.y - 8 - Math.abs(w) * 5) } c.stroke() }
  }

  // ---------- gawang ----------
  function goalNet(c, side, g, t) {
    const x0 = side ? W - GL : 0, dir = side ? -1 : 1, rip = g.rip ? g.rip[side] : 0, b = g.ball
    c.save()
    c.fillStyle = '#0a1a1033'; c.fillRect(x0, BAR, GL, GY - BAR)
    c.strokeStyle = '#ffffff99'; c.lineWidth = 1.2
    const cols = 7, rows = 14, cw = GL / (cols - 1), rh = (GY - BAR) / (rows - 1)
    const pt = (i, j) => {
      let x = x0 + i * cw, y = BAR + j * rh
      if (rip > 0) { const d2 = (x - b.x) ** 2 + (y - b.y) ** 2, w = Math.exp(-d2 / 5200) * rip * 13; x += dir * w * Math.sin(t * 26 + j) * .4 - dir * w * .5; y += Math.cos(t * 22 + i) * w * .3 }
      return [x, y]
    }
    c.beginPath()
    for (let j = 0; j < rows; j++) { for (let i = 0; i < cols; i++) { const [x, y] = pt(i, j); i ? c.lineTo(x, y) : c.moveTo(x, y) } }
    for (let i = 0; i < cols; i++) { for (let j = 0; j < rows; j++) { const [x, y] = pt(i, j); j ? c.lineTo(x, y) : c.moveTo(x, y) } }
    c.stroke(); c.restore()
  }
  function goalFrame(c, side) {
    const xf = side ? W - GL : GL, xb = side ? W : 0
    c.save(); c.lineCap = 'round'
    for (const [w, col] of [[10, OL], [6.5, '#f7f7fa']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(xf, GY + 2); c.lineTo(xf, BAR); c.lineTo(xb, BAR); c.stroke() }
    c.strokeStyle = '#d7d9e0'; c.lineWidth = 3; c.beginPath(); c.moveTo(xb + (side ? -2 : 2), BAR); c.lineTo(xb + (side ? -2 : 2), GY); c.stroke()
    c.restore()
  }

  // ---------- pemain ----------
  function poly(c, pts, w, col) {
    c.lineCap = 'round'; c.lineJoin = 'round'
    for (const [lw, s] of [[w + 3.4, OL], [w, col]]) { c.strokeStyle = s; c.lineWidth = lw; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke() }
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const GK = { c1: '#2b2f3a', c2: '#2b2f3a', c3: '#2b2f3a', glove: '#c6f432' }
  function player(c, p, team, o = {}) {
    const j = p.j; if (!j) return
    const kit = p.gk ? { ...GK, band: team.c1 } : { ...team, band: team.c1 }, f = p.face
    c.save()
    // bayangan
    const air = clamp(p.h / 140, 0, 1)
    c.fillStyle = '#00000055'; c.beginPath(); c.ellipse(p.x, GY + 3, 26 * (1 - air * .4), 6 * (1 - air * .4), 0, 0, TAU); c.fill()
    if (o.mark) { c.strokeStyle = o.mark.color; c.lineWidth = 3; c.globalAlpha = .55 + .35 * Math.sin(o.t * 8); c.beginPath(); c.ellipse(p.x, GY + 3, 34, 9, 0, 0, TAU); c.stroke(); c.globalAlpha = 1 }
    const shirt = kit.c1, far = (col) => shade(col, -.3)
    const leg = (i, dark) => {
      const hp = j.hip, kn = j.knee[i], ft = j.foot[i], skin = dark ? far(p.skin) : p.skin
      const sx = lerp(hp[0], kn[0], .62), sy = lerp(hp[1], kn[1], .62)
      poly(c, [hp, [kn[0], kn[1]]], 6.5, skin); poly(c, [[hp[0], hp[1] - 2], [sx, sy]], 11.5, dark ? far(kit.c2) : kit.c2)
      poly(c, [kn, ft], 6, skin)
      const mx = lerp(kn[0], ft[0], .5), my = lerp(kn[1], ft[1], .5)
      poly(c, [[mx, my], [ft[0], ft[1] - 1]], 7.4, dark ? far(kit.c3) : kit.c3)
      poly(c, [[ft[0] - f * 1, ft[1] + 1], [ft[0] + f * 6, ft[1] + 2]], 6.6, dark ? '#16181f' : '#0d0f14')
    }
    const arm = (i, dark) => {
      const sh = j.sh, el = j.elbow[i], hd = j.hand[i], skin = dark ? far(p.skin) : p.skin
      poly(c, [[sh[0], sh[1] + 2], el], 6.6, dark ? far(shirt) : shirt); poly(c, [el, hd], 5.2, skin)
      c.fillStyle = p.gk ? kit.glove : skin; c.strokeStyle = OL; c.lineWidth = 1.6; c.beginPath(); c.arc(hd[0], hd[1], p.gk ? 5.6 : 3.4, 0, TAU); c.fill(); c.stroke()
    }
    arm(1, true); leg(1, true)
    poly(c, [[j.sh[0], j.sh[1] + 1], [j.hip[0], j.hip[1] - 3]], 13.5, shirt)
    c.strokeStyle = shade(shirt, .45); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(j.sh[0] - f * 4, j.sh[1] + 6); c.lineTo(j.hip[0] - f * 4, j.hip[1] - 6); c.stroke()
    leg(0, false)
    poly(c, [[j.sh[0], j.sh[1] - 2], [j.head[0], j.head[1] + 11]], 5, p.skin)
    arm(0, false)
    // kepala
    const [hx, hy] = j.head
    c.fillStyle = p.skin; c.strokeStyle = OL; c.lineWidth = 2.6; c.beginPath(); c.arc(hx, hy, 14, 0, TAU); c.fill(); c.stroke()
    c.fillStyle = p.hair; c.beginPath(); c.arc(hx - f * 1.5, hy - 1.5, 14.4, Math.PI * (f > 0 ? 1.02 : 1.0) , Math.PI * (f > 0 ? 2.05 : 2.0)); c.lineTo(hx - f * 9, hy - 3); c.closePath(); c.fill()
    c.strokeStyle = OL; c.lineWidth = 2.6; c.beginPath(); c.arc(hx, hy, 14, 0, TAU); c.stroke()
    c.fillStyle = kit.band; c.fillRect(hx - 14, hy - 6.5, 28, 4.4); c.save(); c.beginPath(); c.arc(hx, hy, 13.4, 0, TAU); c.clip(); c.fillStyle = kit.band; c.fillRect(hx - 14, hy - 6.5, 28, 4.4); c.restore()
    c.fillStyle = '#10131a'; c.beginPath(); c.arc(hx + f * 5.4, hy + 1.6, 1.8, 0, TAU); c.fill()
    c.strokeStyle = '#10131a'; c.lineWidth = 1.4; c.beginPath(); c.arc(hx + f * 5, hy + 6, p.cel > 0 ? 3.6 : 2.4, .15 * Math.PI, .85 * Math.PI); c.stroke()
    // penanda pemain yang dikendalikan + bar tenaga
    if (o.mark) {
      const by = Math.min(hy - 30, GY - 140) + Math.sin(o.t * 7) * 3
      c.fillStyle = o.mark.color; c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(hx - 9, by - 9); c.lineTo(hx + 9, by - 9); c.lineTo(hx, by + 3); c.closePath(); c.fill(); c.stroke()
      if (o.mark.label) { c.font = font(13, "'UI', Poppins"); c.textAlign = 'center'; c.fillStyle = '#fff'; c.strokeStyle = '#000a'; c.lineWidth = 3; c.strokeText(o.mark.label, hx, by - 14); c.fillText(o.mark.label, hx, by - 14) }
    }
    if (p.chg > .02) {
      const u = clamp(p.chg / .55, 0, 1), bx = hx - 22, bY = hy - 44
      c.fillStyle = '#0d0f14cc'; rr(c, bx - 2, bY - 2, 48, 9, 4.5); c.fill()
      const g = c.createLinearGradient(bx, 0, bx + 44, 0); g.addColorStop(0, '#23a55a'); g.addColorStop(.6, '#f0b232'); g.addColorStop(1, '#f04747'); c.fillStyle = g; rr(c, bx, bY, 44 * u, 5, 2.5); c.fill()
    }
    c.restore()
  }
  function ball(c, b, t, big) {
    const hAbove = clamp((GY - b.y) / 420, 0, 1)
    c.fillStyle = '#00000055'; c.beginPath(); c.ellipse(b.x, GY + 3, 13 * (1 - hAbove * .45), 4 * (1 - hAbove * .45), 0, 0, TAU); c.fill()
    if (b.sp > 600) { trail.push([b.x, b.y]); if (trail.length > 7) trail.shift() } else if (trail.length) trail.shift()
    trail.forEach(([x, y], i) => { c.globalAlpha = (i / trail.length) * .28; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, BR * (.5 + i / trail.length * .5), 0, TAU); c.fill() }); c.globalAlpha = 1
    c.save(); c.translate(b.x, b.y); c.rotate(b.ang)
    c.fillStyle = '#f6f6f8'; c.beginPath(); c.arc(0, 0, BR, 0, TAU); c.fill()
    c.fillStyle = '#16181f'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * 5.4, Math.sin(a) * 5.4) } c.closePath(); c.fill()
    c.save(); c.beginPath(); c.arc(0, 0, BR - .6, 0, TAU); c.clip()
    c.strokeStyle = '#16181f'; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.moveTo(Math.cos(a) * 5.4, Math.sin(a) * 5.4); c.lineTo(Math.cos(a) * 10, Math.sin(a) * 10) } c.stroke()
    c.fillStyle = '#16181f'; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2 + TAU / 10; c.beginPath(); c.arc(Math.cos(a) * 14, Math.sin(a) * 14, 5.2, 0, TAU); c.fill() }
    c.restore(); c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, BR, 0, TAU); c.stroke(); c.restore()
    if (b.y < 22) { c.fillStyle = '#f2f2f5'; c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.moveTo(b.x - 9, 30); c.lineTo(b.x + 9, 30); c.lineTo(b.x, 14); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, 40, 4.5, 0, TAU); c.fill() }
  }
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

  // ---------- adegan pertandingan ----------
  function match(c, g, o = {}) {
    const t = g.t; tick = t
    buildBg()
    c.save()
    // kamera: zoom halus ke bola saat gol
    let tz = 1, tx = 640, ty = 320
    if (g.phase === 'goal' && g.pt < 2.3) { tz = 1 + .26 * ease(g.pt / .5) * (g.pt > 1.9 ? 1 - (g.pt - 1.9) / .4 : 1); tx = g.ball.x < 640 ? Math.min(g.ball.x + 120, 520) : Math.max(g.ball.x - 120, 760); ty = 400 }
    const a = g.phase === 'goal' ? .09 : .2
    cam.z += (tz - cam.z) * a; cam.x += (tx - cam.x) * a; cam.y += (ty - cam.y) * a
    const z = cam.z, cx = clamp(cam.x, W / 2 / z, W - W / 2 / z), cy = clamp(cam.y, H / 2 / z, H - H / 2 / z)
    const sh = o.shake || 0
    c.translate(W / 2 + (sh ? (Math.random() - .5) * sh : 0), H / 2 + (sh ? (Math.random() - .5) * sh : 0)); c.scale(z, z); c.translate(-cx, -cy)
    c.drawImage(bg, 0, 0, bg.width, bg.height, 0, 0, W, H)
    drawCrowd(c, t, g.excite)
    goalNet(c, 0, g, t); goalNet(c, 1, g, t)
    const order = g.P.slice().sort((p, q) => p.h - q.h)
    for (const p of order) player(c, p, g.teams[p.team], { t, mark: o.marks && o.marks(p) })
    ball(c, g.ball, t)
    goalFrame(c, 0); goalFrame(c, 1)
    o.fx && o.fx.draw(c)
    c.restore()
    // teks (tanpa kamera)
    c.save()
    if (g.phase === 'goal') { banner(c, 'GOL!', g.teams[g.last_scorer].name.toUpperCase(), g.teams[g.last_scorer].c1, g.pt / 2.4, 205, 168) }
    else if (g.phase === 'ready') { const u = g.pt / 1.35; if (u < .72) ptext(c, 'SIAP...', W / 2, 150, 70, '#fff', clamp(u * 6, 0, 1)); else ptext(c, 'MULAI!', W / 2, 150, 86, '#ffe27a', 1) }
    else if (g.phase === 'half') banner(c, 'BABAK PERTAMA SELESAI', g.score[0] + ' - ' + g.score[1], '#fff', g.pt / 2.4, 210, 70)
    else if (g.phase === 'end') banner(c, 'PELUIT PANJANG', g.score[0] + ' - ' + g.score[1], '#fff', Math.min(1, g.pt / 1), 210, 92)
    c.restore()
  }

  // ---------- adegan penalti (pandangan depan) ----------
  const GX0 = 340, GX1 = 940, GBAR = 170, GGND = 430
  function keeperFront(c, k, kit, t, jumping) {
    const dx = k.x - 640, tilt = k.dive ? clamp(dx / 230, -1, 1) * 1.15 : 0
    c.save(); c.translate(k.x, k.y); c.rotate(tilt)
    const up = k.dive ? clamp((392 - k.y) / 120, 0, 1) : 0, sw = Math.sin(t * 6) * (k.dive ? 0 : .06)
    const arms = k.dive ? [[-34 - 6 * up, -62 - 30 * up], [34 + 6 * up, -62 - 30 * up]] : [[-40, -2 + sw * 20], [40, -2 - sw * 20]]
    const col = kit.c1
    poly(c, [[-8, 12], [-12, 42]], 8, '#f1c9a0'); poly(c, [[8, 12], [12, 42]], 8, '#f1c9a0')
    poly(c, [[-10, 36], [-12, 42]], 9, kit.c1); poly(c, [[10, 36], [12, 42]], 9, kit.c1)
    poly(c, [[-14, 44], [-20, 46]], 7, '#0d0f14'); poly(c, [[14, 44], [20, 46]], 7, '#0d0f14')
    poly(c, [[0, -44], [0, 14]], 26, col)
    poly(c, [[-12, -38], [arms[0][0], arms[0][1]]], 7, col); poly(c, [[12, -38], [arms[1][0], arms[1][1]]], 7, col)
    for (const a of arms) { c.fillStyle = '#c6f432'; c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.arc(a[0] + Math.sign(a[0]) * 2, a[1], 9, 0, TAU); c.fill(); c.stroke() }
    c.fillStyle = '#f1c9a0'; c.strokeStyle = OL; c.lineWidth = 2.6; c.beginPath(); c.arc(0, -64, 15, 0, TAU); c.fill(); c.stroke()
    c.fillStyle = '#17120d'; c.beginPath(); c.arc(0, -66, 15.4, Math.PI * 1.02, Math.PI * 1.98); c.fill()
    c.fillStyle = '#10131a'; c.beginPath(); c.arc(-5, -62, 1.8, 0, TAU); c.arc(5, -62, 1.8, 0, TAU); c.fill()
    c.restore(); void jumping
  }
  function pen(c, s, o = {}) {
    const t = s.t; buildBg()
    c.save()
    const sh = o.shake || 0; if (sh) c.translate((Math.random() - .5) * sh, (Math.random() - .5) * sh)
    c.drawImage(pbg, 0, 0, pbg.width, pbg.height, 0, 0, W, H)
    drawCrowd(c, t, o.excite || 0, 0, 330)
    // gawang: jaring belakang + sisi + bingkai
    const bx0 = GX0 + 34, bx1 = GX1 - 34, by0 = GBAR + 22, by1 = GGND - 14
    c.fillStyle = '#05100a30'; c.fillRect(GX0, GBAR, GX1 - GX0, GGND - GBAR)
    c.strokeStyle = '#ffffff88'; c.lineWidth = 1.2; c.beginPath()
    const sh2 = o.rip || 0, sx = s.shot ? s.shot.x : 640, sy = s.shot ? s.shot.y : 300
    const nx = (x, y) => { const d = Math.exp(-(((x - sx) ** 2) + ((y - sy) ** 2)) / 9000) * sh2 * 10; return [x, y + d * Math.sin(t * 24)] }
    for (let i = 0; i <= 24; i++) { const x = lerp(bx0, bx1, i / 24); const [a, b] = nx(x, by0), [c2, d] = nx(x, by1); c.moveTo(a, b); c.lineTo(c2, d) }
    for (let j = 0; j <= 9; j++) { const y = lerp(by0, by1, j / 9); const [a, b] = nx(bx0, y), [c2, d] = nx(bx1, y); c.moveTo(a, b); c.lineTo(c2, d) }
    c.moveTo(GX0, GBAR); c.lineTo(bx0, by0); c.moveTo(GX1, GBAR); c.lineTo(bx1, by0); c.moveTo(GX0, GGND); c.lineTo(bx0, by1); c.moveTo(GX1, GGND); c.lineTo(bx1, by1); c.stroke()
    // kiper
    const gkT = s.teams[1 - (s.k % 2)]
    keeperFront(c, s.keeper, { c1: '#2b2f3a' }, t); void gkT
    // pemain penendang dari belakang
    const st = s.teams[s.k % 2], sx0 = 596, kk = s.phase === 'fly' && s.shot && s.shot.t < .16 ? s.shot.t / .16 : 0
    c.save(); c.translate(sx0, 600)
    poly(c, [[-10, 0], [-14, 52]], 10, '#f1c9a0'); poly(c, [[10, 0], [kk ? 24 - kk * 10 : 14, kk ? 52 - kk * 34 : 52]], 10, '#f1c9a0')
    poly(c, [[0, -70], [0, 4]], 34, st.c1); poly(c, [[0, -2], [0, 18]], 36, st.c2)
    poly(c, [[-16, -60], [-34, -22]], 8, st.c1); poly(c, [[16, -60], [34, -22]], 8, st.c1)
    c.fillStyle = '#f1c9a0'; c.strokeStyle = OL; c.lineWidth = 2.6; c.beginPath(); c.arc(0, -96, 18, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#17120d'; c.beginPath(); c.arc(0, -98, 18.4, Math.PI * .85, Math.PI * 2.15); c.fill()
    c.restore()
    // bola
    const b = s.ball, r = 17 * b.s
    c.fillStyle = '#00000055'; c.beginPath(); c.ellipse(b.x, Math.max(b.y + r * .8, s.phase === 'fly' || s.phase === 'result' ? b.y + r * .8 : 548), r * .9, r * .3, 0, 0, TAU); c.fill()
    c.save(); c.translate(b.x, b.y); c.rotate(t * (s.phase === 'fly' ? 12 : 0)); c.scale(r / BR, r / BR)
    c.fillStyle = '#f6f6f8'; c.beginPath(); c.arc(0, 0, BR, 0, TAU); c.fill(); c.fillStyle = '#16181f'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * 5.4, Math.sin(a) * 5.4) } c.closePath(); c.fill()
    c.strokeStyle = OL; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, BR, 0, TAU); c.stroke(); c.restore()
    // bingkai gawang (depan)
    c.lineCap = 'round'; c.lineJoin = 'round'
    for (const [w, col] of [[15, OL], [10, '#f7f7fa']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(GX0, GGND + 4); c.lineTo(GX0, GBAR); c.lineTo(GX1, GBAR); c.lineTo(GX1, GGND + 4); c.stroke() }
    // bidikan & tenaga
    if (s.phase === 'aim' && s.human[s.k % 2]) {
      const sp = 6 + 62 * s.pow * s.pow
      c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.globalAlpha = .95; c.setLineDash([7, 6]); c.beginPath(); c.arc(s.aim.x, s.aim.y, sp + 12, 0, TAU); c.stroke(); c.setLineDash([])
      c.beginPath(); c.moveTo(s.aim.x - 18, s.aim.y); c.lineTo(s.aim.x + 18, s.aim.y); c.moveTo(s.aim.x, s.aim.y - 18); c.lineTo(s.aim.x, s.aim.y + 18); c.stroke(); c.globalAlpha = 1
      c.fillStyle = '#0d0f14cc'; rr(c, 428, 456, 424, 14, 7); c.fill()
      const g = c.createLinearGradient(430, 0, 850, 0); g.addColorStop(0, '#23a55a'); g.addColorStop(.6, '#f0b232'); g.addColorStop(1, '#f04747'); c.fillStyle = g; rr(c, 431, 459, 418 * s.pow, 8, 4); c.fill()
    }
    if (s.phase === 'aim' && s.human[1 - (s.k % 2)] && !s.dived) ptext(c, 'TEKAN ARAH UNTUK MENYELAM!', W / 2, 118, 40, '#fff', .55 + .45 * Math.sin(t * 8))
    if (s.phase === 'intro') ptext(c, 'PENALTI ' + (Math.floor(s.k / 2) + 1) + ' — ' + s.teams[s.k % 2].name.toUpperCase(), W / 2, 118, 52, st.c1)
    o.fx && o.fx.draw(c)
    c.restore()
    if (s.phase === 'result' && s.text) { c.save(); const gol = s.shot.res === 'goal'; banner(c, s.text.toUpperCase(), '', gol ? '#ffe27a' : '#fff', s.pt / 1.4, 215, gol ? 150 : 100); c.restore() }
    if (s.phase === 'over') banner(c, s.teams[s.winner].name.toUpperCase() + ' MENANG', s.goals[0] + ' - ' + s.goals[1], s.teams[s.winner].c1, Math.min(1, s.pt), 215, 90)
  }
  return { init(th, teams) { theme = THEMES[th] ? th : 'siang'; makeCrowd(teams); bgKey = ''; cam = { z: 1, x: 640, y: 320 }; trail = [] }, setScale(v) { k = v; bgKey = '' }, rebuild() { bgKey = '' }, match, pen, banner, ptext, THEMES, get tick() { return tick } }
})()
