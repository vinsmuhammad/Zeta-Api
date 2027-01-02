// Efek visual UNO: satu kanvas layar penuh (cincin, percikan, serpihan kartu, gelombang warna, konfeti).
window.UnoFX = (() => {
  'use strict'
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), TAU = Math.PI * 2
  cv.id = 'fxc'
  let list = [], raf = 0
  const rnd = (a, b) => a + Math.random() * (b - a), out = (t) => 1 - (1 - t) ** 3
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  function frame(now) {
    if (!cv.isConnected) document.body.append(cv)
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2)
    if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h)
    list = list.filter((e) => now < e.t0 + e.ms)
    for (const e of list) if (now >= e.t0) { c.save(); e.draw((now - e.t0) / e.ms, w, h); c.restore() }
    raf = list.length ? requestAnimationFrame(frame) : 0
  }
  const add = (ms, delay, draw) => { if (calm()) return; list.push({ t0: performance.now() + delay, ms, draw }); raf ||= requestAnimationFrame(frame) }
  return {
    ring(x, y, color, delay = 0, size = 90) {
      add(600, delay, (t) => { c.globalAlpha = .7 * (1 - t); c.strokeStyle = color; c.lineWidth = 5 * (1 - t) + 1; c.beginPath(); c.ellipse(x, y, size * out(t), size * out(t) * .62, 0, 0, TAU); c.stroke() })
    },
    sparks(x, y, color, n = 14, delay = 0, power = 110) {
      const p = Array.from({ length: n }, () => [rnd(0, TAU), rnd(.4, 1) * power])
      add(700, delay, (t) => {
        c.strokeStyle = color; c.lineCap = 'round'; c.globalAlpha = 1 - t * t; c.lineWidth = 3.4 * (1 - t) + .5
        for (const [a, v] of p) { const at = (k) => [x + Math.cos(a) * v * out(k), y + Math.sin(a) * v * out(k) + 70 * k * k]; c.beginPath(); c.moveTo(...at(Math.max(0, t - .1))); c.lineTo(...at(t)); c.stroke() }
      })
    },
    shards(x, y, colors, n = 16, delay = 0) { // serpihan kartu untuk +2 / +4
      const p = Array.from({ length: n }, (_, i) => [rnd(-150, 150), rnd(-190, -40), rnd(-9, 9), colors[i % colors.length]])
      add(900, delay, (t) => { c.globalAlpha = 1 - t ** 3; for (const [vx, vy, sp, col] of p) { c.save(); c.translate(x + vx * t, y + vy * t + 260 * t * t); c.rotate(sp * t); c.fillStyle = col; c.fillRect(-5, -8, 10, 16); c.restore() } })
    },
    wash(x, y, color, delay = 0) { // gelombang warna saat kartu wild
      add(800, delay, (t, w, h) => { const r = Math.hypot(w, h) * .6 * out(t), g = c.createRadialGradient(x, y, r * .55, x, y, r); g.addColorStop(0, '#0000'); g.addColorStop(.85, color); g.addColorStop(1, '#0000'); c.globalAlpha = .32 * (1 - t); c.fillStyle = g; c.fillRect(0, 0, w, h) })
    },
    confetti(colors, ms = 4200) {
      const p = Array.from({ length: 120 }, () => ({ x: rnd(0, 1), y: rnd(-.6, 0), v: rnd(.5, 1.2), a: rnd(0, TAU), s: rnd(-.12, .12), c: colors[(Math.random() * colors.length) | 0], d: rnd(0, 900) }))
      add(ms, 0, (t, w, h) => { for (const q of p) { const k = Math.max(0, t * ms - q.d) / 1000, y = (q.y + k * .32 * q.v) * h, x = (q.x + Math.sin(q.a + k * 3) * .03) * w; if (y > h) continue; c.globalAlpha = Math.min(1, (ms - t * ms) / 600); c.fillStyle = q.c; c.save(); c.translate(x, y); c.rotate(q.a + k * q.s * 40); c.scale(1, Math.abs(Math.cos(k * 4 + q.a))); c.fillRect(-4, -6, 8, 12); c.restore() } })
    }
  }
})()
