// Efek visual Ludo: satu kanvas layar penuh. Debu pendaratan, gelombang kejut + serpihan saat bidak dimakan,
// bintang naik saat sampai rumah, teks melayang, dan konfeti kemenangan. Semua digambar sendiri.
window.LudoFX = (() => {
  'use strict'
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), TAU = Math.PI * 2
  cv.id = 'fxc'
  let list = [], raf = 0
  const rnd = (a, b) => a + Math.random() * (b - a)
  const out = (t) => 1 - (1 - t) ** 3, back = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  function frame(now) {
    if (!cv.isConnected) document.body.append(cv)
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2)
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h)
    list = list.filter((e) => now < e.t0 + e.ms)
    for (const e of list) if (now >= e.t0) { c.save(); e.draw(Math.min(1, (now - e.t0) / e.ms), w, h); c.restore() }
    raf = list.length ? requestAnimationFrame(frame) : 0
  }
  const add = (ms, delay, draw, force) => {
    if (calm() && !force) return
    list.push({ t0: performance.now() + delay, ms, draw })
    raf ||= requestAnimationFrame(frame)
  }
  const star = (r, spikes = 5) => {
    c.beginPath()
    for (let i = 0; i < spikes * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / spikes, rr = i % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) }
    c.closePath()
  }
  return {
    // lingkaran melebar
    ring(x, y, color, size = 60, delay = 0) {
      add(560, delay, (t) => { c.globalAlpha = .75 * (1 - t); c.strokeStyle = color; c.lineWidth = 5 * (1 - t) + 1; c.beginPath(); c.arc(x, y, size * out(t), 0, TAU); c.stroke() })
    },
    // debu kecil saat bidak mendarat
    puff(x, y, n = 5, delay = 0) {
      const p = Array.from({ length: n }, (_, i) => [(i / (n - 1 || 1) - .5) * 2 + rnd(-.2, .2), rnd(.6, 1.1), rnd(3, 6)])
      add(380, delay, (t) => { c.fillStyle = '#e9dfc0'; for (const [dx, k, r] of p) { c.globalAlpha = .5 * (1 - t); c.beginPath(); c.arc(x + dx * 22 * out(t) * k, y - 4 * out(t) - 5 * t * k, r * (1 + t), 0, TAU); c.fill() } })
    },
    // percikan garis
    sparks(x, y, color, n = 14, power = 90, delay = 0) {
      const p = Array.from({ length: n }, () => [rnd(0, TAU), rnd(.45, 1) * power])
      add(640, delay, (t) => {
        c.strokeStyle = color; c.lineCap = 'round'; c.globalAlpha = 1 - t * t; c.lineWidth = 3.2 * (1 - t) + .6
        for (const [a, v] of p) { const at = (k) => [x + Math.cos(a) * v * out(k), y + Math.sin(a) * v * out(k) + 60 * k * k]; c.beginPath(); c.moveTo(...at(Math.max(0, t - .12))); c.lineTo(...at(t)); c.stroke() }
      })
    },
    // bidak dimakan: gelombang kejut + serpihan berlian berputar + percikan
    smash(x, y, color) {
      this.ring(x, y, '#fff8dc', 74)
      this.ring(x, y, color, 104, 70)
      this.sparks(x, y, '#ffe9a0', 12, 110)
      const sh = Array.from({ length: 12 }, (_, i) => [rnd(-130, 130), rnd(-170, -30), rnd(-10, 10), rnd(5, 10), i])
      add(850, 0, (t) => { c.fillStyle = color; for (const [vx, vy, sp, s] of sh) { c.save(); c.translate(x + vx * t, y + vy * t + 300 * t * t); c.rotate(sp * t); c.globalAlpha = 1 - t ** 3; c.beginPath(); c.moveTo(0, -s); c.lineTo(s * .7, 0); c.lineTo(0, s); c.lineTo(-s * .7, 0); c.closePath(); c.fill(); c.restore() } })
      add(220, 0, (t, w, h) => { c.fillStyle = '#fff'; c.globalAlpha = .22 * (1 - t); c.fillRect(0, 0, w, h) })
    },
    // bidak sampai rumah: bintang-bintang naik berputar
    stars(x, y, color, n = 9) {
      this.ring(x, y, color, 80)
      const p = Array.from({ length: n }, (_, i) => [((i / n) - .5) * 150 + rnd(-10, 10), rnd(70, 150), rnd(6, 12), rnd(-3, 3), rnd(0, 220)])
      add(1200, 0, (t) => {
        for (const [dx, up, r, sp, d] of p) {
          const k = Math.max(0, Math.min(1, (t * 1200 - d) / 980)); if (!k) continue
          c.save(); c.translate(x + dx * out(k) * .6, y - up * out(k) + 50 * k * k); c.rotate(sp * k * 2)
          c.globalAlpha = Math.min(1, (1 - k) * 2.2); c.scale(back(Math.min(1, k * 2.4)), back(Math.min(1, k * 2.4)))
          c.fillStyle = '#ffe27a'; c.strokeStyle = color; c.lineWidth = 1.6; star(r); c.fill(); c.stroke(); c.restore()
        }
      })
    },
    // teks melayang ("MAKAN!", "+6", dsb.)
    text(x, y, str, color = '#ffd45e', delay = 0, size = 26) {
      add(1000, delay, (t) => {
        const s = back(Math.min(1, t * 4)), dy = -46 * out(t)
        c.translate(x, y + dy); c.scale(s, s)
        c.globalAlpha = t > .72 ? 1 - (t - .72) / .28 : 1
        c.font = `${size}px Klub, Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
        c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#22251f'; c.strokeText(str, 0, 0)
        c.fillStyle = color; c.fillText(str, 0, 0)
      })
    },
    // sinar tipis di bawah bidak yang baru keluar kandang
    beam(x, y, color) {
      add(520, 0, (t) => { const g = c.createLinearGradient(0, y - 120, 0, y + 6); g.addColorStop(0, '#0000'); g.addColorStop(1, color); c.globalAlpha = .55 * (1 - t); c.fillStyle = g; const w = 26 * (1 - t * .6); c.fillRect(x - w / 2, y - 120 * out(t) - 4, w, 124 * out(t)) })
    },
    confetti(colors, ms = 4600) {
      const p = Array.from({ length: 140 }, () => ({ x: rnd(0, 1), y: rnd(-.7, 0), v: rnd(.5, 1.2), a: rnd(0, TAU), s: rnd(-.12, .12), c: colors[(Math.random() * colors.length) | 0], d: rnd(0, 1000), w: rnd(6, 11) }))
      add(ms, 0, (t, w, h) => {
        for (const q of p) {
          const k = Math.max(0, t * ms - q.d) / 1000, y = (q.y + k * .32 * q.v) * h, x = (q.x + Math.sin(q.a + k * 3) * .03) * w
          if (y > h) continue
          c.globalAlpha = Math.min(1, (ms - t * ms) / 600); c.fillStyle = q.c
          c.save(); c.translate(x, y); c.rotate(q.a + k * q.s * 40); c.scale(1, Math.abs(Math.cos(k * 4 + q.a))); c.fillRect(-q.w / 2, -q.w * .7, q.w, q.w * 1.4); c.restore()
        }
      })
    }
  }
})()
