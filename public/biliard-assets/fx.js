// Efek visual biliard, digambar sendiri di canvas (tanpa gambar / emoji):
//  - lapisan di atas meja (cincin tumbukan, percikan, debu kapur & kain, riak lubang, jejak bola cepat)
//  - satu kanvas layar penuh untuk konfeti & kembang api saat menang
//  - teks melayang (DOM) dan bola mini yang terbang ke kotak pemain
window.BilFX = (() => {
  'use strict'
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), out = (t) => 1 - (1 - t) ** 3
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  let cv = null, c = null, map = null, list = [], raf = 0
  // ---------- lapisan meja ----------
  function attach(canvas, mapper) { cv = canvas; c = canvas.getContext('2d'); map = mapper }
  function frame(now) {
    raf = 0
    if (!cv) return
    const d = map.dpr()
    if (cv.width !== Math.round(map.w() * d)) { cv.width = Math.round(map.w() * d); cv.height = Math.round(map.h() * d) }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, map.w(), map.h())
    list = list.filter((e) => now < e.t0 + e.ms)
    for (const e of list) if (now >= e.t0) { c.save(); e.draw((now - e.t0) / e.ms); c.restore() }
    if (list.length) raf = requestAnimationFrame(frame)
  }
  const add = (ms, delay, draw) => { if (!cv || calm()) return; list.push({ t0: performance.now() + delay, ms, draw }); raf ||= requestAnimationFrame(frame) }
  const P = (x, y) => map.p(x, y), K = () => map.k()
  const soft = (x, y, r, color) => { const g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); g.addColorStop(0, color); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.beginPath(); c.arc(x, y, Math.max(1, r), 0, TAU); c.fill() }
  const fx = {
    attach,
    /** cincin tumbukan antar bola; power 0..1 */
    ring(x, y, power = .5, color = '#f3ecd2') {
      add(420, 0, (t) => { const [px, py] = P(x, y), r = (16 + 46 * power) * K() * out(t); c.globalAlpha = (.55 * power + .15) * (1 - t); c.strokeStyle = color; c.lineWidth = 3.2 * (1 - t) + .6; c.beginPath(); c.arc(px, py, r, 0, TAU); c.stroke() })
    },
    sparks(x, y, color, n = 8, power = 1) {
      const p = Array.from({ length: n }, () => [rnd(0, TAU), rnd(.4, 1) * 60 * power])
      add(520, 0, (t) => {
        const [px, py] = P(x, y), k = K(); c.strokeStyle = color; c.lineCap = 'round'; c.globalAlpha = 1 - t * t; c.lineWidth = 2.6 * (1 - t) + .5
        for (const [a, v] of p) { const at = (q) => [px + Math.cos(a) * v * k * out(q), py + Math.sin(a) * v * k * out(q)]; c.beginPath(); c.moveTo(...at(Math.max(0, t - .12))); c.lineTo(...at(t)); c.stroke() }
      })
    },
    /** debu kain / kapur: lembut, naik pelan */
    puff(x, y, color = '#d8e8d4', n = 6, power = .5) {
      const p = Array.from({ length: n }, () => [rnd(-1, 1), rnd(-1, 1), rnd(.5, 1)])
      add(620, 0, (t) => { const [px, py] = P(x, y), k = K(); c.globalAlpha = (.38 * power + .08) * (1 - t); for (const [dx, dy, s] of p) soft(px + dx * 22 * k * out(t), py + dy * 22 * k * out(t) - 10 * k * t, (7 + 14 * s * t) * k, color) })
    },
    /** bola masuk lubang: riak + percikan warna bola */
    pocket(x, y, color) {
      add(760, 0, (t) => { const [px, py] = P(x, y), k = K(); for (let i = 0; i < 2; i++) { const u = Math.max(0, t - i * .18); c.globalAlpha = .6 * (1 - u); c.strokeStyle = i ? '#ffd45e' : color; c.lineWidth = 3 * (1 - u) + .6; c.beginPath(); c.arc(px, py, (14 + 62 * out(u)) * k, 0, TAU); c.stroke() } })
      fx.sparks(x, y, '#ffd45e', 12, 1.6); fx.sparks(x, y, color, 10, 1.1)
    },
    /** kilau putih saat bola putih dipukul */
    chalk(x, y, power) { fx.puff(x, y, '#9cc0e8', 8, .7 + power * .3); fx.ring(x, y, power * .6, '#9cc0e8') },
    /** bola yang muncul / dikembalikan ke meja */
    appear(x, y) { add(600, 0, (t) => { const [px, py] = P(x, y), k = K(); c.globalAlpha = .8 * (1 - t); c.strokeStyle = '#ffd45e'; c.lineWidth = 3 * (1 - t) + .5; c.beginPath(); c.arc(px, py, (14 + 40 * out(t)) * k, 0, TAU); c.stroke() }) },
    /** foul: kilat merah tipis di seluruh meja */
    flash(color = '#d33a2c') { add(520, 0, (t) => { c.globalAlpha = .28 * (1 - t) ** 2; c.fillStyle = color; c.fillRect(0, 0, map.w(), map.h()) }) },
    /** jejak bola yang melaju cepat: garis memudar di belakangnya */
    streak(x0, y0, x1, y1, power) {
      add(260, 0, (t) => { const [a, b] = P(x0, y0), [e, f] = P(x1, y1); c.globalAlpha = .4 * power * (1 - t); c.strokeStyle = '#f3ecd2'; c.lineWidth = 6 * K() * (1 - t * .5); c.lineCap = 'round'; c.beginPath(); c.moveTo(a, b); c.lineTo(e, f); c.stroke() })
    },
    /** denyut cincin di sekitar bola putih (bola di tangan) */
    ripple(x, y) { add(900, 0, (t) => { const [px, py] = P(x, y), k = K(); c.globalAlpha = .7 * (1 - t); c.strokeStyle = '#ffd45e'; c.lineWidth = 2.4; c.beginPath(); c.arc(px, py, (22 + 44 * out(t)) * k, 0, TAU); c.stroke() }) },
    // ---------- kanvas layar penuh ----------
    confetti(colors, ms = 4600) {
      if (calm()) return
      const cvs = document.createElement('canvas'), g = cvs.getContext('2d'); cvs.id = 'fxc'; document.body.append(cvs)
      const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2)
      cvs.width = Math.round(w * d); cvs.height = Math.round(h * d)
      const bits = Array.from({ length: 130 }, () => ({ x: rnd(0, 1), y: rnd(-.6, 0), v: rnd(.5, 1.2), a: rnd(0, TAU), s: rnd(-.12, .12), c: colors[(Math.random() * colors.length) | 0], d: rnd(0, 900) }))
      const rockets = Array.from({ length: 6 }, (_, i) => ({ x: rnd(.15, .85) * w, y: rnd(.12, .5) * h, t: 400 + i * 520, c: colors[i % colors.length] }))
      const t0 = performance.now()
      const run = (now) => {
        const el = now - t0
        if (el > ms) return cvs.remove()
        g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
        for (const q of bits) {
          const k = Math.max(0, el - q.d) / 1000, y = (q.y + k * .32 * q.v) * h, x = (q.x + Math.sin(q.a + k * 3) * .03) * w
          if (y > h) continue
          g.globalAlpha = Math.min(1, (ms - el) / 600); g.fillStyle = q.c; g.save(); g.translate(x, y); g.rotate(q.a + k * q.s * 40); g.scale(1, Math.abs(Math.cos(k * 4 + q.a))); g.fillRect(-4, -6, 8, 12); g.restore()
        }
        for (const r of rockets) { // kembang api kecil
          const u = (el - r.t) / 1100
          if (u < 0 || u > 1) continue
          g.globalAlpha = 1 - u; g.strokeStyle = r.c; g.lineWidth = 2.4; g.lineCap = 'round'
          for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, v = 110 * out(u); g.beginPath(); g.moveTo(r.x + Math.cos(a) * v * .72, r.y + Math.sin(a) * v * .72 + 40 * u * u); g.lineTo(r.x + Math.cos(a) * v, r.y + Math.sin(a) * v + 40 * u * u); g.stroke() }
        }
        requestAnimationFrame(run)
      }
      requestAnimationFrame(run)
    },
    /** teks melayang di layar (x, y = piksel layar) */
    text(x, y, text, color = '#ffd45e', size = 22) {
      if (calm()) return
      const d = document.createElement('div'); d.className = 'bt'; d.textContent = text
      d.style.cssText = `left:${x}px;top:${y}px;color:${color};font-size:${size}px`; document.body.append(d)
      d.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.18)', offset: .22 }, { opacity: 1, transform: 'scale(1)', offset: .6 }, { opacity: 0, transform: 'translateY(-46px) scale(1)' }], { duration: 1500, easing: 'ease-out' }).onfinish = () => d.remove()
    },
    /** bola mini terbang dari titik layar ke elemen tujuan (kotak pemain) */
    fly(from, toEl, css, done, ms = 700) {
      const t = toEl?.getBoundingClientRect()
      if (!t || calm()) return done?.()
      const e = document.createElement('i'); e.className = 'mb fl'; e.style.cssText = css + `;left:${from.x - 8}px;top:${from.y - 8}px`; document.body.append(e)
      const dx = t.x + t.width / 2 - from.x, dy = t.y + t.height / 2 - from.y
      e.animate([{ transform: 'scale(1.6)' }, { transform: `translate(${dx * .5}px,${dy * .5 - 60}px) scale(1.5)`, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(.8)` }], { duration: ms, easing: 'cubic-bezier(.4,.1,.5,1)' }).onfinish = () => { e.remove(); done?.() }
    }
  }
  return fx
})()
