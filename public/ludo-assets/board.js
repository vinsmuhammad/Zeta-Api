// Papan Ludo digambar di kanvas (bukan SVG/DOM): papan statis disimpan sebagai gambar cadangan, bidak dan efek
// digambar ulang tiap frame. Posisi bidak: -1 kandang, 0..50 jalur utama, 51..55 lorong rumah, 56 rumah.
window.LudoBoard = (() => {
  'use strict'
  const PAL = ['#b8432f', '#4f8a46', '#d9a21b', '#3a6ea5'] // merah, hijau, kuning, biru (senada Uno)
  const LIGHT = ['#e0715a', '#7dbb6f', '#f2c94f', '#6a9fd6'], DARK = ['#6d2417', '#2b5226', '#8a6208', '#1d416b']
  const INK = '#22251f', CREAM = '#f3ecd2', PAPER = '#fbf6e4', N = 15
  const NAMES = ['Merah', 'Hijau', 'Kuning', 'Biru']
  const TAU = Math.PI * 2
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  // ---- geometri ----
  const T = []
  const run = (x, y, dx, dy, n) => { for (let i = 0; i < n; i++) T.push([x + dx * i, y + dy * i]) }
  run(1, 6, 1, 0, 5); run(6, 5, 0, -1, 6); run(7, 0, 1, 0, 2); run(8, 1, 0, 1, 5)
  run(9, 6, 1, 0, 6); run(14, 7, 0, 1, 2); run(13, 8, -1, 0, 5); run(8, 9, 0, 1, 6)
  run(7, 14, -1, 0, 2); run(6, 13, 0, -1, 5); run(5, 8, -1, 0, 6); run(0, 7, 0, -1, 2)
  const COLXY = [(j) => [1 + j, 7], (j) => [7, 1 + j], (j) => [13 - j, 7], (j) => [7, 13 - j]]
  const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]]
  const DIR = [[-1, 0], [0, -1], [1, 0], [0, 1]]
  const center = ([x, y]) => [x + .5, y + .5]
  const yardXY = (c, k) => [YARD[c][0] + (k % 2 ? 4 : 2), YARD[c][1] + (k > 1 ? 4 : 2)]
  const homeXY = (c, k) => { const [dx, dy] = DIR[c]; return [7.5 + dx * 1.0 - dy * (k - 1.5) * .3, 7.5 + dy * 1.0 + dx * (k - 1.5) * .3] }
  function spot(c, k, pos) {
    if (pos < 0) return yardXY(c, k)
    if (pos <= 50) return center(T[(13 * c + pos) % 52])
    if (pos <= 55) return center(COLXY[c](pos - 51))
    return homeXY(c, k)
  }
  const STACK = [[], [[0, 0]], [[-.2, 0], [.2, 0]], [[-.22, .09], [.22, .09], [0, -.17]], [[-.2, -.15], [.2, -.15], [-.2, .17], [.2, .17]]]

  // ---- keadaan ----
  let cv, ctx, bg, bgPx = 0, S = 1, dpr = 1
  let pawns = [], col = [0, 1, 2, 3], turn = -1, hl = null, raf = 0, t0 = performance.now(), ro = null
  const ease = { out: (t) => 1 - (1 - t) ** 3, io: (t) => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const P = (p, k) => pawns.find((o) => o.p === p && o.k === k)

  // ---- papan statis ----
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h) }
  function star(g, x, y, r) {
    g.beginPath()
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) }
    g.closePath()
  }
  function paintBoard() {
    const px = Math.round(S * dpr), u = px / N
    bg = document.createElement('canvas'); bg.width = bg.height = bgPx = px
    const g = bg.getContext('2d')
    g.fillStyle = CREAM; g.fillRect(0, 0, px, px)
    const grad = g.createRadialGradient(px / 2, px / 2, px * .1, px / 2, px / 2, px * .75)
    grad.addColorStop(0, '#fffaf0'); grad.addColorStop(1, '#e6d9b4'); g.fillStyle = grad; g.fillRect(0, 0, px, px)
    // serat kertas halus
    g.globalAlpha = .05; g.fillStyle = INK
    for (let i = 0; i < px; i += 5) g.fillRect(0, i, px, 1)
    g.globalAlpha = 1
    g.lineJoin = 'round'
    // kandang
    for (let c = 0; c < 4; c++) {
      const [ox, oy] = YARD[c]
      g.fillStyle = PAL[c]; g.fillRect(ox * u, oy * u, 6 * u, 6 * u)
      const sh = g.createLinearGradient(ox * u, oy * u, (ox + 6) * u, (oy + 6) * u); sh.addColorStop(0, '#ffffff22'); sh.addColorStop(1, '#00000033'); g.fillStyle = sh; g.fillRect(ox * u, oy * u, 6 * u, 6 * u)
      rrect(g, (ox + 1) * u, (oy + 1) * u, 4 * u, 4 * u, .55 * u); g.fillStyle = CREAM; g.fill()
      g.lineWidth = .06 * u; g.strokeStyle = DARK[c]; g.stroke()
      for (let k = 0; k < 4; k++) {
        const [sx, sy] = yardXY(c, k)
        g.beginPath(); g.arc(sx * u, sy * u, .64 * u, 0, TAU); g.fillStyle = PAL[c] + '30'; g.fill()
        g.lineWidth = .07 * u; g.strokeStyle = PAL[c]; g.stroke()
        g.beginPath(); g.arc(sx * u, sy * u, .36 * u, 0, TAU); g.strokeStyle = PAL[c] + '66'; g.lineWidth = .04 * u; g.stroke()
      }
    }
    // petak jalur utama
    g.lineWidth = .035 * u
    const cellAt = (x, y, fill) => { g.fillStyle = fill; g.fillRect(x * u, y * u, u, u); g.strokeStyle = INK + '55'; g.strokeRect(x * u, y * u, u, u) }
    T.forEach(([x, y]) => cellAt(x, y, PAPER))
    for (let c = 0; c < 4; c++) for (let j = 0; j < 5; j++) { const [x, y] = COLXY[c](j); cellAt(x, y, LIGHT[c]) }
    for (let c = 0; c < 4; c++) { const [x, y] = T[13 * c]; cellAt(x, y, PAL[c]) }
    // tanda: panah masuk lorong & bintang aman
    for (let c = 0; c < 4; c++) {
      const [sx, sy] = center(T[13 * c]) // petak start: cincin putih
      g.beginPath(); g.arc(sx * u, sy * u, .26 * u, 0, TAU); g.lineWidth = .07 * u; g.strokeStyle = '#fffbe9'; g.stroke()
      const [bx, by] = center(T[(13 * c + 8) % 52]); star(g, bx * u, by * u, .34 * u); g.fillStyle = INK + 'aa'; g.fill()
      const [ex, ey] = center(T[(13 * c + 50) % 52]), [dx, dy] = DIR[c] // panah masuk lorong rumah
      g.save(); g.translate(ex * u, ey * u); g.rotate(Math.atan2(-dy, -dx)); g.beginPath()
      g.moveTo(.26 * u, 0); g.lineTo(-.14 * u, -.22 * u); g.lineTo(-.14 * u, .22 * u); g.closePath(); g.fillStyle = PAL[c] + 'cc'; g.fill(); g.restore()
    }
    // pusat rumah
    const cx = 7.5 * u, cy = 7.5 * u, A = 6 * u, B = 9 * u
    const tri = (pts, c) => { g.beginPath(); g.moveTo(pts[0] * u, pts[1] * u); g.lineTo(pts[2] * u, pts[3] * u); g.lineTo(cx, cy); g.closePath(); g.fillStyle = PAL[c]; g.fill(); g.strokeStyle = CREAM; g.lineWidth = .06 * u; g.stroke() }
    tri([6, 6, 6, 9], 0); tri([6, 6, 9, 6], 1); tri([9, 6, 9, 9], 2); tri([6, 9, 9, 9], 3)
    g.beginPath(); g.arc(cx, cy, .3 * u, 0, TAU); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = .04 * u; g.stroke()
    star(g, cx, cy, .2 * u); g.fillStyle = '#d9a21b'; g.fill()
    // garis tepi
    g.strokeStyle = INK; g.lineWidth = .08 * u; g.strokeRect(0, 0, px, px)
  }

  // ---- bidak ----
  function pawnShape(g, x, y, s, c, o) {
    // x,y = titik pijakan (tengah dasar), s = ukuran satu petak (px)
    const k = s * (o.sc || 1), lift = (o.lift || 0) * s, sq = o.sq || 1
    g.save()
    g.globalAlpha = o.a ?? 1
    // bayangan di tanah
    g.beginPath(); g.ellipse(x, y + .06 * k, .3 * k * (1 - Math.min(.4, lift / s * .5)), .1 * k, 0, 0, TAU); g.fillStyle = `rgba(20,14,6,${.34 - Math.min(.2, lift / s * .3)})`; g.fill()
    g.translate(x, y - lift); if (o.rot) g.rotate(o.rot); g.scale(1 / Math.sqrt(sq), sq)
    // alas
    g.beginPath(); g.ellipse(0, -.02 * k, .29 * k, .12 * k, 0, 0, TAU); g.fillStyle = DARK[c]; g.fill()
    // badan (kerucut melengkung)
    g.beginPath(); g.moveTo(-.27 * k, -.02 * k)
    g.bezierCurveTo(-.2 * k, -.1 * k, -.1 * k, -.2 * k, -.09 * k, -.36 * k)
    g.lineTo(.09 * k, -.36 * k)
    g.bezierCurveTo(.1 * k, -.2 * k, .2 * k, -.1 * k, .27 * k, -.02 * k)
    g.quadraticCurveTo(0, .12 * k, -.27 * k, -.02 * k); g.closePath()
    const bd = g.createLinearGradient(-.27 * k, 0, .27 * k, 0); bd.addColorStop(0, DARK[c]); bd.addColorStop(.35, LIGHT[c]); bd.addColorStop(1, DARK[c])
    g.fillStyle = bd; g.fill(); g.lineWidth = Math.max(1, .035 * k); g.strokeStyle = INK; g.stroke()
    // kepala
    g.beginPath(); g.arc(0, -.45 * k, .17 * k, 0, TAU)
    const hd = g.createRadialGradient(-.06 * k, -.52 * k, .02 * k, 0, -.45 * k, .2 * k); hd.addColorStop(0, '#fff'); hd.addColorStop(.25, LIGHT[c]); hd.addColorStop(1, PAL[c])
    g.fillStyle = hd; g.fill(); g.stroke()
    // kilau
    g.beginPath(); g.ellipse(-.06 * k, -.5 * k, .045 * k, .03 * k, -.6, 0, TAU); g.fillStyle = '#ffffffcc'; g.fill()
    g.restore()
  }

  // ---- gambar tiap frame ----
  function draw(now) {
    raf = 0
    if (!ctx) return
    const px = cv.width, u = px / N, t = (now - t0) / 1000
    if (!bg || bgPx !== px) paintBoard()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(bg, 0, 0)
    // kandang giliran sekarang berdenyut
    if (turn >= 0 && col[turn] !== undefined) {
      const c = col[turn], [ox, oy] = YARD[c], a = .5 + .5 * Math.sin(t * 4)
      ctx.save(); ctx.lineWidth = .16 * u; ctx.strokeStyle = '#ffd45e'; ctx.globalAlpha = .35 + .5 * a
      ctx.shadowColor = '#ffb020'; ctx.shadowBlur = .5 * u * a
      rrect(ctx, (ox + .08) * u, (oy + .08) * u, 5.84 * u, 5.84 * u, .12 * u); ctx.stroke(); ctx.restore()
    }
    // kelompokkan bidak diam di petak yang sama supaya tidak menumpuk persis
    const groups = new Map()
    for (const o of pawns) {
      if (o.hide || o.moving || o.pos < 0 || o.pos > 55) { o.tx = 0; o.ty = 0; o.ts = 1; continue }
      const key = Math.round(o.x * 10) + ',' + Math.round(o.y * 10)
      ;(groups.get(key) || groups.set(key, []).get(key)).push(o)
    }
    for (const arr of groups.values()) arr.forEach((o, i) => { const n = Math.min(4, arr.length), s = STACK[n][i % 4] || [0, 0]; o.tx = s[0]; o.ty = s[1]; o.ts = n > 1 ? .8 : 1 })
    for (const o of pawns) { o.ox += ((o.tx || 0) - o.ox) * .3; o.oy += ((o.ty || 0) - o.oy) * .3; o.os += ((o.ts || 1) - o.os) * .3 }
    // sorotan bidak yang boleh dipilih
    const bob = (o) => (hl && hl.p === o.p && hl.ks.has(o.k) && !o.moving ? Math.abs(Math.sin(t * 5 + o.k)) * .14 : 0)
    const order = pawns.filter((o) => !o.hide).sort((a, b) => (a.moving - b.moving) || (a.y + a.oy) - (b.y + b.oy))
    for (const o of order) {
      const x = (o.x + o.ox) * u, y = (o.y + o.oy) * u + .34 * u
      if (hl && hl.p === o.p && hl.ks.has(o.k) && !o.moving) { // cincin emas di bawah bidak
        const a = .5 + .5 * Math.sin(t * 6)
        ctx.save(); ctx.beginPath(); ctx.ellipse(x, y + .04 * u, (.46 + .06 * a) * u, (.2 + .03 * a) * u, 0, 0, TAU)
        ctx.lineWidth = .08 * u; ctx.strokeStyle = '#ffd45e'; ctx.shadowColor = '#ffb020'; ctx.shadowBlur = .35 * u; ctx.globalAlpha = .6 + .4 * a; ctx.stroke(); ctx.restore()
      }
      o.sx = x; o.sy = y - .34 * u
      pawnShape(ctx, x, y, u * 1.22, col[o.p] ?? o.p, { sc: o.sc * o.os, lift: o.lift + bob(o), sq: o.sq, rot: o.rot, a: o.a })
    }
    if (needFrame()) raf = requestAnimationFrame(draw)
  }
  const needFrame = () => !document.hidden && cv && cv.isConnected
  const kick = () => { if (!raf && needFrame()) raf = requestAnimationFrame(draw) }
  document.addEventListener('visibilitychange', kick)

  // ---- animasi ----
  function tween(ms, step) {
    if (calm()) ms = Math.min(ms, 60)
    return new Promise((res) => {
      const s = performance.now()
      const f = (now) => { const k = Math.min(1, (now - s) / ms); step(k); k < 1 ? requestAnimationFrame(f) : res() }
      requestAnimationFrame(f)
    })
  }
  async function hop(o, [tx, ty], ms, h, squash = .12) {
    const fx = o.x, fy = o.y
    o.moving = true
    await tween(ms, (k) => {
      const e = ease.io(k)
      o.x = fx + (tx - fx) * e; o.y = fy + (ty - fy) * e
      o.lift = Math.sin(Math.PI * k) * h
      o.sq = 1 - squash * (k < .15 ? k / .15 : k > .85 ? (1 - k) / .15 : 0)
    })
    o.x = tx; o.y = ty; o.lift = 0; o.sq = 1
  }
  function put(o, pos) { const [x, y] = spot(col[o.p] ?? o.p, o.k, pos); o.pos = pos; o.x = x; o.y = y; o.lift = 0; o.sq = 1; o.rot = 0; o.a = 1; o.sc = 1 }

  const api = {
    NAMES, PAL, LIGHT,
    init(canvas) {
      cv = canvas; ctx = cv.getContext('2d')
      const fit = () => {
        S = Math.max(200, Math.floor(cv.parentElement.clientWidth)); dpr = Math.min(devicePixelRatio || 1, 2.5)
        cv.style.width = cv.style.height = S + 'px'; cv.width = cv.height = Math.round(S * dpr); bg = null; kick()
      }
      ro = new ResizeObserver(fit); ro.observe(cv.parentElement); fit()
      kick()
    },
    /** susun ulang semua bidak persis sesuai data server (tanpa animasi) */
    snap(players, colors) {
      col = colors.slice()
      const keep = new Map(pawns.map((o) => [o.p + '.' + o.k, o]))
      pawns = []
      players.forEach((pl, p) => pl.pw.forEach((pos, k) => {
        const o = keep.get(p + '.' + k) || { p, k, ox: 0, oy: 0, os: 1, tx: 0, ty: 0, ts: 1 }
        o.moving = false; o.hide = !!pl.out; put(o, pos); pawns.push(o)
      }))
      kick()
    },
    setTurn(p) { turn = p; kick() },
    /** sorot bidak milik pemain p yang boleh dipilih; null untuk mematikan */
    highlight(p, ks) { hl = ks && ks.length ? { p, ks: new Set(ks) } : null; kick() },
    /** bidak mana yang ada di titik layar (clientX/Y)? hanya yang sedang disorot */
    hit(cx, cy) {
      if (!hl) return -1
      const r = cv.getBoundingClientRect(), x = (cx - r.left) * (cv.width / r.width), y = (cy - r.top) * (cv.height / r.height), lim = (cv.width / N) * .72
      let best = -1, bd = Infinity
      for (const o of pawns) {
        if (o.p !== hl.p || !hl.ks.has(o.k)) continue
        const d = Math.hypot(x - o.sx, y - o.sy)
        if (d < lim && d < bd) { bd = d; best = o.k }
      }
      return best
    },
    cursor(on) { cv.style.cursor = on ? 'pointer' : '' },
    /** titik layar (px halaman) dari koordinat petak */
    page(x, y) { const r = cv.getBoundingClientRect(); return [r.left + (x / N) * r.width, r.top + (y / N) * r.height] },
    pawnAt(p, k) { const o = P(p, k); return o ? [o.x, o.y] : [7.5, 7.5] },
    spotOf: (p, k, pos) => spot(col[p] ?? p, k, pos),
    colorOf: (p) => col[p] ?? p,
    /** satu langkah bidak; hooks.step(pos) dipanggil tiap kali mendarat */
    async move(p, k, from, to, hk = {}) {
      const o = P(p, k); if (!o) return
      o.hide = false
      if (from < 0) {
        await hop(o, spot(col[p], k, 0), 420, 1.4, .2); o.pos = 0
        hk.step?.(0, o)
      } else {
        for (let pos = from + 1; pos <= to; pos++) {
          const last = pos === to
          await hop(o, spot(col[p], k, pos), last ? 200 : 170, last ? .5 : .42)
          o.pos = pos; hk.step?.(pos, o, last)
        }
      }
      o.moving = false; o.pos = to
      if (to === 56) { // masuk rumah: mengecil sedikit dan berputar
        await tween(260, (e) => { o.sc = 1 - .25 * ease.out(e); o.rot = Math.sin(e * Math.PI * 2) * .25 })
        o.rot = 0; o.sc = .75
      }
      o.sq = 1; o.lift = 0
    },
    /** bidak yang dimakan terlempar pulang ke kandang */
    async sendHome(p, k, hk = {}) {
      const o = P(p, k); if (!o) return
      const [fx, fy] = [o.x, o.y], [tx, ty] = yardXY(col[p], k)
      o.moving = true; hk.start?.(o)
      await tween(640, (e) => {
        const q = ease.io(e)
        o.x = fx + (tx - fx) * q; o.y = fy + (ty - fy) * q
        o.lift = Math.sin(Math.PI * e) * 3.2; o.rot = e * TAU * 1.5; o.sq = 1
        o.sc = 1 - .12 * Math.sin(Math.PI * e)
      })
      o.moving = false; put(o, -1); o.sq = .8
      await tween(220, (e) => { o.sq = .8 + .2 * ease.out(e); o.lift = Math.sin(Math.PI * e) * .14 })
      o.sq = 1; o.lift = 0
      hk.land?.(o)
    },
    wait
  }
  return api
})()
