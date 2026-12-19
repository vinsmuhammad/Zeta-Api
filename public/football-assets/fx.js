// Efek visual FOOTBALL: partikel & efek digambar langsung di kanvas permainan (tanpa gambar / emoji).
// Semua koordinat memakai dunia permainan (1280 x 640).
window.FbFx = (() => {
  'use strict'
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), out = (t) => 1 - (1 - t) ** 3
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const GY = 560
  let list = [], shake = 0, shakeT = 0, flash = 0
  const add = (o) => { if (list.length < 420) list.push(o) }
  const api = {
    clear() { list = []; shake = 0; flash = 0 },
    get shakeAmt() { return shake },
    shake(a = 6, t = .25) { if (calm()) return; shake = Math.max(shake, a); shakeT = Math.max(shakeT, t) },
    flash(a = .5) { if (!calm()) flash = Math.max(flash, a) },
    /** debu lari / mendarat */
    dust(x, n = 4, power = 1) { for (let i = 0; i < n; i++) add({ k: 'dust', x: x + rnd(-8, 8), y: GY + rnd(-2, 6), vx: rnd(-50, 50) * power, vy: rnd(-40, -10), r: rnd(4, 8), life: rnd(.35, .6), t: 0 }) },
    /** serpihan rumput terlempar */
    grass(x, y, n = 6, dir = 0) { for (let i = 0; i < n; i++) add({ k: 'grass', x, y: Math.min(y, GY), vx: rnd(-90, 90) + dir * 120, vy: rnd(-260, -90), r: rnd(2, 3.6), rot: rnd(0, TAU), life: rnd(.5, .9), t: 0 }) },
    /** cincin benturan + percikan */
    hit(x, y, power = .5, color = '#f2f2f5') {
      add({ k: 'ring', x, y, r: 10 + 30 * power, life: .3, t: 0, color })
      for (let i = 0; i < 4 + power * 6; i++) { const a = rnd(0, TAU), v = rnd(100, 280) * (.5 + power); add({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.18, .34), t: 0, color }) }
    },
    /** tendangan keras: garis kecepatan di belakang bola */
    kick(x, y, dir, power) {
      add({ k: 'ring', x, y, r: 16 + 30 * power, life: .26, t: 0, color: '#ffffff' })
      for (let i = 0; i < 5; i++) add({ k: 'streak', x: x - dir * rnd(4, 20), y: y + rnd(-16, 16), len: rnd(40, 90) * (.5 + power), dir, life: rnd(.14, .25), t: 0 })
      api.grass(x, GY, 4 + (power * 6) | 0, dir)
    },
    /** bintang pusing/bunga api kecil saat mengenai tiang */
    post(x, y) { api.hit(x, y, 1, '#ffe27a'); for (let i = 0; i < 8; i++) add({ k: 'star', x, y, vx: rnd(-160, 160), vy: rnd(-220, -40), life: rnd(.4, .7), t: 0, rot: rnd(0, TAU) }) },
    /** konfeti perayaan gol */
    confetti(cols, n = 90) {
      for (let i = 0; i < n; i++) add({ k: 'conf', x: rnd(300, 980), y: rnd(-120, -10), vx: rnd(-90, 90), vy: rnd(60, 220), rot: rnd(0, TAU), vr: rnd(-8, 8), w: rnd(6, 11), h: rnd(4, 7), life: rnd(2.4, 3.6), t: 0, color: cols[i % cols.length] })
    },
    /** kembang api */
    burst(x, y, color, n = 26) {
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(-.1, .1), v = rnd(140, 300); add({ k: 'fw', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.7, 1.2), t: 0, color }) }
    },
    fireworks(cols) { [0, 220, 460, 700].forEach((d, i) => setTimeout(() => api.burst(rnd(260, 1020), rnd(80, 250), cols[i % cols.length]), d)) },
    update(dt) {
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) shake = 0 } else shake = 0
      flash = Math.max(0, flash - dt * 1.8)
      for (const p of list) {
        p.t += dt
        if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt }
        if (p.k === 'grass' || p.k === 'star' || p.k === 'conf') { p.vy += (p.k === 'conf' ? 90 : 900) * dt; if (p.rot !== undefined) p.rot += (p.vr || 8) * dt }
        if (p.k === 'fw') { p.vy += 160 * dt; p.vx *= 1 - 1.4 * dt; p.vy *= 1 - 1.4 * dt }
        if (p.k === 'conf') p.vx += Math.sin(p.t * 5 + p.rot) * 40 * dt
        if (p.k === 'dust') { p.vx *= 1 - 3 * dt; p.vy *= 1 - 2 * dt }
      }
      list = list.filter((p) => p.t < p.life)
    },
    draw(c) {
      for (const p of list) {
        const u = p.t / p.life, a = 1 - u
        c.save()
        if (p.k === 'dust') { c.globalAlpha = .38 * a; c.fillStyle = '#d9cfa8'; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + u * 1.4), 0, TAU); c.fill() }
        else if (p.k === 'grass') { c.globalAlpha = a; c.fillStyle = '#3fae4a'; c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.r, -p.r / 2, p.r * 2, p.r) }
        else if (p.k === 'ring') { c.globalAlpha = .8 * a; c.strokeStyle = p.color; c.lineWidth = 3 * a + .6; c.beginPath(); c.arc(p.x, p.y, p.r * out(u), 0, TAU); c.stroke() }
        else if (p.k === 'spark') { c.globalAlpha = a; c.strokeStyle = p.color; c.lineWidth = 2.4 * a + .4; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); c.stroke() }
        else if (p.k === 'streak') { c.globalAlpha = .7 * a; c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.dir * p.len * (1 - u * .4), p.y); c.stroke() }
        else if (p.k === 'star') { c.globalAlpha = a; c.fillStyle = '#ffe27a'; c.translate(p.x, p.y); c.rotate(p.rot); c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 3 : 7; c.lineTo(Math.cos(i * TAU / 10) * r, Math.sin(i * TAU / 10) * r) } c.closePath(); c.fill() }
        else if (p.k === 'conf') { c.globalAlpha = Math.min(1, a * 3); c.fillStyle = p.color; c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.t * 6 + p.rot)), p.w, p.h * Math.abs(Math.cos(p.t * 6 + p.rot)) + 1) }
        else if (p.k === 'fw') { c.globalAlpha = a; c.strokeStyle = p.color; c.lineWidth = 3 * a + .6; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .05, p.y - p.vy * .05); c.stroke() }
        c.restore()
      }
      if (flash > 0) { c.save(); c.globalAlpha = flash * .5; c.fillStyle = '#fff'; c.fillRect(0, 0, 1280, 640); c.restore() }
    }
  }
  return api
})()
