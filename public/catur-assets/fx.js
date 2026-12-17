// Animasi & efek catur. Semua efek digambar sendiri di canvas (tanpa emoji / simbol).
window.CaturFX = (() => {
  'use strict'
  const TAU = Math.PI * 2, board = () => document.getElementById('board')
  const cv = document.createElement('canvas'), c = cv.getContext('2d')
  cv.className = 'fxc'
  let list = [], raf = 0, aura = null, S = 1
  const rnd = (a, b) => a + Math.random() * (b - a)
  const out = (t) => 1 - (1 - t) ** 3
  const io = (t) => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
  function frame(now) {
    if (!cv.isConnected) board().append(cv)
    const w = board().clientWidth, d = Math.min(devicePixelRatio || 1, 2)
    if (cv.width !== Math.round(w * d)) cv.width = cv.height = Math.round(w * d)
    S = w / 8
    c.setTransform(d, 0, 0, d, 0, 0)
    c.clearRect(0, 0, w, w)
    if (aura) { c.save(); drawAura(now - aura.t0); c.restore() }
    list = list.filter((e) => now < e.t0 + e.ms)
    for (const e of list) if (now >= e.t0) { c.save(); e.draw((now - e.t0) / e.ms); c.restore() }
    raf = list.length || aura ? requestAnimationFrame(frame) : 0
  }
  const add = (ms, delay, draw) => { list.push({ t0: performance.now() + delay, ms, draw }); raf ||= requestAnimationFrame(frame) }
  const glow = (color, blur = .25) => { c.shadowColor = '#1a0f0799'; c.shadowBlur = blur * S * .3; c.shadowOffsetY = 2 }
  const disc = (x, y, r, fill) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fillStyle = fill; c.fill() }
  const soft = (x, y, r, color) => { const g = c.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); g.addColorStop(0, color); g.addColorStop(1, 'transparent'); disc(x, y, r, g) }
  const star = (x, y, r, color) => { c.beginPath(); c.moveTo(x, y - r); for (const [u, v] of [[r, 0], [0, r], [-r, 0], [0, -r]]) c.quadraticCurveTo(x, y, x + u, y + v); c.fillStyle = color; c.fill() }
  // ----- efek dasar (x,y = tengah petak, satuan petak) -----
  const ring = (x, y, _c, delay = 0, size = 1.1, ms = 550) => add(ms, delay, (t) => {
    c.globalAlpha = .5 * (1 - t); c.strokeStyle = '#22251f'; c.lineWidth = S * .04
    c.beginPath(); c.ellipse(x * S, y * S, S * size * out(t), S * size * out(t) * .6, 0, 0, TAU); c.stroke()
  })
  const flash = () => {}
  function dust(x, y, delay = 0, n = 10) {
    const p = Array.from({ length: n }, () => [rnd(-.8, .8), rnd(-.3, .05), rnd(.08, .2)])
    add(650, delay, (t) => { c.globalAlpha = .65 * (1 - t); for (const [dx, dy, r] of p) soft((x + dx * out(t)) * S, (y + .32 + dy * out(t)) * S, r * S * (1 + t), '#e8d3ac') })
  }
  function sparks(x, y, color, n, delay = 0, power = 1.6) {
    const p = Array.from({ length: n }, () => [rnd(0, TAU), rnd(.4, 1) * power])
    add(700, delay, (t) => {
      c.strokeStyle = color; c.lineCap = 'round'; c.globalAlpha = 1 - t * t; glow(color, .15); c.lineWidth = S * .045 * (1 - t) + .5
      for (const [a, v] of p) {
        const at = (k) => [(x + Math.cos(a) * v * out(k)) * S, (y + Math.sin(a) * v * out(k) + 1.1 * k * k) * S]
        c.beginPath(); c.moveTo(...at(Math.max(0, t - .09))); c.lineTo(...at(t)); c.stroke()
      }
    })
  }
  function shards(x, y, colors, n, delay = 0) {
    const p = Array.from({ length: n }, (_, i) => [rnd(-1.5, 1.5), rnd(-2.2, -.4), rnd(.07, .18), rnd(-12, 12), colors[i % colors.length]])
    add(850, delay, (t) => {
      c.globalAlpha = 1 - t ** 3
      for (const [vx, vy, r, spin, color] of p) {
        c.save(); c.translate((x + vx * t) * S, (y + vy * t + 3 * t * t) * S); c.rotate(spin * t); c.fillStyle = color
        c.beginPath(); c.moveTo(0, -r * S); c.lineTo(r * S * .8, r * S * .5); c.lineTo(-r * S * .5, r * S * .8); c.fill(); c.restore()
      }
    })
  }
  function cracks(x, y, delay) {
    const lines = Array.from({ length: 7 }, (_, i) => { let a = i * TAU / 7 + rnd(-.3, .3), px = 0, py = 0; return [[0, 0], ...[1, 2, 3].map(() => { a += rnd(-.6, .6); px += Math.cos(a) * .24; py += Math.sin(a) * .17; return [px, py] })] })
    add(1100, delay, (t) => {
      c.globalAlpha = t < .6 ? 1 : (1 - t) / .4; c.strokeStyle = '#2b1a0e'
      for (const l of lines) for (let k = 1; k < l.length; k++) {
        if (t * 14 < k - 1) break
        c.lineWidth = S * .06 / k; c.beginPath(); c.moveTo((x + l[k - 1][0]) * S, (y + .2 + l[k - 1][1]) * S); c.lineTo((x + l[k][0]) * S, (y + .2 + l[k][1]) * S); c.stroke()
      }
    })
  }
  // ----- jurus membunuh -----
  function slash(x, y, delay, angle, color) {
    add(380, delay, (t) => {
      c.translate(x * S, y * S); c.rotate(angle); c.globalAlpha = t < .55 ? 1 : (1 - t) / .45; glow(color, .35)
      const head = -1 + 2 * out(Math.min(1, t * 1.8)), L = S * .85
      c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo((head - 1) * L / 2, -S * .22, head * L, 0); c.quadraticCurveTo((head - 1) * L / 2, -S * .04, -L, 0)
      c.fillStyle = '#fff'; c.fill()
    })
  }
  function bolts(x, y, delay) {
    add(420, delay, () => {
      c.strokeStyle = '#f1e3d6'; c.lineWidth = S * .035; glow('#7d5670', .3); c.globalAlpha = rnd(.4, 1)
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6 + rnd(-.3, .3)
        c.beginPath(); c.moveTo(x * S, y * S)
        for (let k = 1; k <= 5; k++) c.lineTo((x + Math.cos(a) * k * .24 + rnd(-.1, .1)) * S, (y + Math.sin(a) * k * .24 + rnd(-.1, .1)) * S)
        c.stroke()
      }
    })
  }
  function beam(x, y, delay) {
    const motes = Array.from({ length: 18 }, () => [rnd(-.4, .4), rnd(0, 1), rnd(.04, .1)])
    add(1000, delay, (t) => {
      const k = Math.sin(Math.PI * Math.min(1, t * 1.1)), w = S * .5 * k
      c.globalCompositeOperation = 'lighter'
      const g = c.createLinearGradient(x * S - w, 0, x * S + w, 0)
      g.addColorStop(0, 'transparent'); g.addColorStop(.5, `rgba(255,236,170,${.95 * k})`); g.addColorStop(1, 'transparent')
      c.fillStyle = g; c.fillRect(x * S - w, 0, w * 2, (y + .35) * S)
      for (const [dx, o, r] of motes) star((x + dx) * S, (y + .4 - ((t * 1.6 + o) % 1) * 2) * S, r * S * k, '#fff6c9')
    })
  }
  function crown(x, y, delay) {
    add(1150, delay, (t) => {
      const drop = out(Math.min(1, t / .35)), s = S * (1.4 - .65 * drop)
      c.translate(x * S, (y - 1.8 + 1.35 * drop) * S); c.globalAlpha = t < .8 ? Math.min(1, t * 6) : (1 - t) / .2; glow('#a8802f', .4)
      const g = c.createLinearGradient(0, -s / 2, 0, s / 2); g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#d99000')
      c.beginPath();[[-.5, .3], [-.55, -.25], [-.25, .02], [0, -.45], [.25, .02], [.55, -.25], [.5, .3]].forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](u * s, v * s)); c.closePath()
      c.fillStyle = g; c.fill(); c.strokeStyle = '#7a4d00'; c.lineWidth = s * .03; c.stroke()
      for (const [u, v] of [[-.55, -.25], [0, -.45], [.55, -.25]]) disc(u * s, v * s, s * .07, '#fff3b0')
      for (const u of [-.25, 0, .25]) disc(u * s, s * .18, s * .055, u ? '#3f6377' : '#9c3328')
    })
    add(900, delay + 350, (t) => { // segel emas berputar
      c.translate(x * S, y * S); c.scale(1, .6); c.rotate(t * 3); c.globalAlpha = 1 - t * t; c.strokeStyle = '#d9b56a'; glow('#a8802f'); c.lineWidth = S * .05
      for (const r of [.55, .9]) { c.beginPath(); c.arc(0, 0, r * S * out(Math.min(1, t * 2.5)), 0, TAU); c.stroke() }
      for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.fillStyle = '#d9b56a'; c.fillRect(S * .65 * out(Math.min(1, t * 2.5)), -S * .025, S * .18, S * .05) }
    })
  }
  // ----- aura bidak yang dipilih -----
  function drawAura(ms) {
    const { x, y, kind } = aura, X = x * S, Y = y * S, t = ms / 1000
    if (kind === 'p' || kind === 'r') { // bayangan mengikuti lompatan, debu saat mendarat
      const p = (ms % (kind === 'p' ? 850 : 1100)) / (kind === 'p' ? 850 : 1100), air = p > .15 && p < .7 ? Math.sin((p - .15) / .55 * Math.PI) : 0
      c.globalAlpha = .45 - .25 * air; c.fillStyle = '#000'; c.beginPath(); c.ellipse(X, Y + S * .36, S * (.34 - .14 * air), S * .09 * (1 - .4 * air), 0, 0, TAU); c.fill()
      if (p >= .7) { const k = (p - .7) / .3; c.globalAlpha = .8 * (1 - k); for (const d of [-1, -.55, .55, 1]) soft(X + d * S * (.2 + .35 * out(k)), Y + S * .34, S * .1 * (1 + k), '#f1ddb8') }
      return
    }
    const color = { n: '#9db38a', b: '#a9bfc4', q: '#b08a9e', k: '#d9b56a' }[kind]
    c.globalAlpha = .55; soft(X, Y + S * .15, S * .6, color); c.globalAlpha = 1; glow(color, .2)
    for (let i = 0; i < 6; i++) {
      const a = t * (kind === 'q' ? 3.2 : 1.5) + i * TAU / 6
      if (kind === 'n') { const k = (t * 1.3 + i / 6) % 1; c.globalAlpha = 1 - k; disc(X + Math.cos(i * 2.4) * S * .4, Y + S * (.35 - .8 * k), S * .03, color) }
      else star(X + Math.cos(a) * S * .46, Y + Math.sin(a) * S * .18 + S * (kind === 'k' ? -.3 : .1), S * (.06 + .03 * Math.sin(t * 5 + i)), color)
    }
  }
  function select(pos, kind) {
    const key = pos ? pos.join() + kind : ''
    if ((aura?.key || '') === key) return
    aura = pos ? { key, x: pos[0] + .5, y: pos[1] + .5, kind, t0: performance.now() } : null
    raf ||= requestAnimationFrame(frame)
  }
  const shake = (delay, power) => setTimeout(() => board().animate(
    [0, 1, -.8, .6, -.4, .2, 0].map((v) => ({ translate: `${v * power}px ${-v * power * .6}px` })), { duration: 420 }), delay)

  // ----- cara berjalan: jalur dihitung per titik supaya mulus -----
  const DUR = { p: 640, n: 820, b: 620, r: 700, q: 850, k: 900 }
  function walk(el, kind, a, b) {
    const ms = DUR[kind], g = el.firstChild, dx = b[0] - a[0], dy = b[1] - a[1], mid = [a[0] + .5, a[1] + .5], end = [b[0] + .5, b[1] + .5]
    const corner = Math.abs(dx) > Math.abs(dy) ? [b[0], a[1]] : [a[0], b[1]]
    const path = (t) => {
      let k = io(t), lift = 0
      if (kind === 'p') { const h = Math.min(1, Math.floor(t * 2)), u = t * 2 - h; k = (h + io(u)) / 2; lift = 4 * u * (1 - u) * .55 }
      if (kind === 'n') { const q = (i) => (1 - k) ** 2 * a[i] + 2 * k * (1 - k) * (2 * corner[i] - (a[i] + b[i]) / 2) + k * k * b[i]; return [q(0), q(1) - Math.sin(Math.PI * t) * 1.1] }
      if (kind === 'r') k = t < .3 ? -.12 * Math.sin(t / .3 * Math.PI / 2) : -.12 + 1.12 * ((t - .3) / .7) ** 3
      if (kind === 'q') lift = Math.sin(Math.PI * t) ** .6 * .6
      if (kind === 'k') lift = Math.abs(Math.sin(t * Math.PI * 3)) * .16
      return [a[0] + dx * k, a[1] + dy * k - lift]
    }
    el.animate(Array.from({ length: 41 }, (_, i) => { const [x, y] = path(i / 40); return { transform: `translate(${x * 100}%, ${y * 100}%)` } }), { duration: ms })
    const pose = {
      p: ['none', 'scale(.88,1.15)', 'scale(1.25,.72)', 'scale(.88,1.15)', 'scale(1.25,.72)', 'none'],
      n: ['scale(1.25,.7)', 'rotate(-28deg) scale(1.3)', 'rotate(180deg) scale(1.55)', 'rotate(360deg) scale(1.3)', 'rotate(360deg) scale(1.3,.7)', 'rotate(360deg)'],
      b: ['none', `rotate(${dx > 0 ? 26 : -26}deg) scale(.85,1.2)`, `rotate(${dx > 0 ? -8 : 8}deg)`, 'none'],
      r: ['none', 'scale(1.25,.75)', 'scale(.85,1.2)', 'scale(1.35,.68)', 'none'],
      q: ['none', 'rotateY(360deg) scale(1.35)', 'rotateY(720deg) scale(1.35)', 'rotateY(1080deg)'],
      k: ['none', 'rotate(-10deg) scale(1.15)', 'rotate(10deg) scale(1.15)', 'rotate(-7deg)', 'none'],
    }[kind]
    g.animate(pose.map((transform) => ({ transform })), { duration: ms, easing: 'ease-in-out' })
    el.classList.add('moving')
    setTimeout(() => el.classList.remove('moving'), ms)
    // jejak cahaya mengikuti jalur asli
    const color = '#22251f33'
    add(ms + 250, 0, (t) => {
      const head = t * (ms + 250) / ms
      c.strokeStyle = color; c.lineCap = 'round'; 
      for (let i = 0; i < 16; i++) {
        const u = head - i * .022, v = u - .022
        if (v < 0 || u > 1) continue
        const p = path(u), q = path(v)
        c.globalAlpha = (1 - i / 16) * .65; c.lineWidth = S * .07 * (1 - i / 16)
        c.beginPath(); c.moveTo((p[0] + .5) * S, (p[1] + .5) * S); c.lineTo((q[0] + .5) * S, (q[1] + .5) * S); c.stroke()
      }
    })
    if (kind === 'p') { dust(a[0] + dx / 2 + .5, a[1] + dy / 2 + .5, ms / 2, 6); dust(...end, ms, 8) }
    if (kind === 'n') { dust(...mid); dust(...end, ms - 40, 14); ring(...end, '#e8d3ac', ms - 40) }
    if (kind === 'r') { dust(...mid, ms * .25); dust(...end, ms * .95, 16); shake(ms * .95, 4) }
    if (kind === 'q') sparks(...end, color, 14, ms - 60, .8)
    if (kind === 'k') { ring(...mid, color); ring(...end, color, ms - 80); ring(...end, color, ms + 80, .8) }
    return ms
  }
  // ----- korban: menunggu sampai penyerang tiba -----
  function kill(el, kind, pos, hit) {
    const g = el.firstChild, x = pos[0] + .5, y = pos[1] + .5
    const die = (frames, duration) => g.animate(frames, { duration, delay: hit, fill: 'forwards', easing: 'cubic-bezier(.4,0,.8,.6)' })
    el.classList.add('dying')
    flash(x, y, { p: '#d69a8c', n: '#fff', b: '#ffe9a8', r: '#cf9a58', q: '#b08a9e', k: '#d9b56a' }[kind], hit)
    if (kind === 'p') { // tebasan silang
      slash(x, y, hit - 90, -.75, '#a8352a'); slash(x, y, hit + 70, .75, '#a8352a')
      sparks(x, y, '#c4685a', 18, hit + 70)
      die([{ transform: 'none' }, { transform: 'translate(18%,0) rotate(20deg)', offset: .3 }, { transform: 'translate(-20%,55%) rotate(-95deg) scale(.5)', opacity: 0 }], 650)
    } else if (kind === 'n') { // injakan
      cracks(x, y, hit); ring(x, y, '#fff', hit, 1.6); dust(x, y, hit, 18); shake(hit, 7)
      die([{ transform: 'none' }, { transform: 'scale(1.7,.14)', offset: .25 }, { transform: 'scale(1.8,.1)', offset: .7 }, { transform: 'scale(2,0)', opacity: 0 }], 800)
    } else if (kind === 'b') { // pilar cahaya
      beam(x, y, hit - 150); ring(x, y, '#ffe9a8', hit)
      die([{ transform: 'none' }, { transform: 'translateY(-35%)', filter: 'none' }, { transform: 'translateY(-170%) scale(.2,1.8)', opacity: 0, filter: 'none' }], 800)
    } else if (kind === 'r') { // hantaman
      cracks(x, y, hit); ring(x, y, '#b9773f', hit, 1.8); shards(x, y, ['#8b5a2b', '#c98d52', '#ffd9a0'], 22, hit); sparks(x, y, '#cf9a58', 20, hit, 2); shake(hit, 11)
      die([{ transform: 'none' }, { transform: 'translate(110%,-170%) rotate(420deg) scale(1.3)', offset: .6 }, { transform: 'translate(250%,-110%) rotate(820deg) scale(.2)', opacity: 0 }], 800)
    } else if (kind === 'q') { // nova petir
      bolts(x, y, hit - 60); ring(x, y, '#b08a9e', hit, 1.8); ring(x, y, '#fff', hit + 120, 1.3); shards(x, y, ['#d3b0c0', '#6e4a63', '#fff'], 24, hit + 120); sparks(x, y, '#d3b0c0', 24, hit + 120, 2); shake(hit, 8)
      die([{ transform: 'none' }, { transform: 'scale(1.6) rotate(-10deg)', filter: 'none', offset: .5 }, { transform: 'scale(0) rotate(200deg)', opacity: 0 }], 520)
    } else { // titah mahkota
      crown(x, y, hit - 250); sparks(x, y, '#d9b56a', 20, hit + 200)
      die([{ transform: 'none' }, { transform: 'translateY(15%) scale(1.1,.85)', offset: .3 }, { transform: 'translateY(25%) rotate(80deg)', offset: .65 }, { transform: 'translateY(45%) rotate(90deg) scale(.2)', opacity: 0 }], 950)
    }
    setTimeout(() => el.remove(), hit + 1000)
  }
  // ----- pion naik pangkat -----
  function promote(el, pos, delay, swap) {
    const x = pos[0] + .5, y = pos[1] + .5
    beam(x, y, delay); beam(x, y, delay + 450)
    add(1300, delay, (t) => { // pusaran cahaya naik
      c.globalAlpha = 0
      for (let i = 0; i < 0; i++) {
        const k = (t * 1.5 + i / 28) % 1, a = i * 1.3 + t * 14, r = .6 * (1 - k)
        c.globalAlpha = Math.sin(Math.PI * t) * (1 - k)
        star((x + Math.cos(a) * r) * S, (y + .4 - k * 1.4 + Math.sin(a) * r * .3) * S, S * .08, i % 2 ? '#d9b56a' : '#a9bfc4')
      }
    })
    for (let i = 0; i < 3; i++) ring(x, y, '#d9b56a', delay + i * 220)
    flash(x, y, '#fff', delay + 800, 2); ring(x, y, '#fff', delay + 850, 2); sparks(x, y, '#ffe9a8', 30, delay + 850, 2.2); shake(delay + 850, 7)
    setTimeout(() => el.firstChild.animate([
      { transform: 'none' }, { transform: 'translateY(-45%) rotateY(720deg) scale(1.3)', filter: 'none', offset: .45 },
      { transform: 'translateY(-50%) rotateY(1440deg) scale(1.7)', filter: 'none', offset: .62 },
      { transform: 'translateY(0) scale(1.35,.7)', offset: .85 }, { transform: 'none' },
    ], { duration: 1350, easing: 'ease-in-out' }), delay)
    setTimeout(swap, delay + 835)
  }
  // ----- gaya meja kayu: goresan tinta, serpihan, debu (menimpa efek fantasi) -----
  const INK = '#22251f', WOOD = ['#b98a54', '#8a5a34', '#e4c48e']
  sparks = (x, y, color, n, delay = 0) => shards(x, y, WOOD, Math.min(8, n), delay)
  bolts = (x, y, delay) => dust(x, y, delay, 12)
  beam = () => {}
  crown = (x, y, delay) => dust(x, y, delay + 250, 12)
  slash = (x, y, delay, angle) => add(420, delay, (t) => { c.translate(x * S, y * S); c.rotate(angle); c.globalAlpha = t < .5 ? .85 : (1 - t) * 1.7; c.strokeStyle = '#a63a2b'; c.lineCap = 'round'; c.lineWidth = S * .07; c.beginPath(); c.moveTo(-S * .42, 0); c.quadraticCurveTo(0, -S * .08, S * (-.42 + .84 * out(Math.min(1, t * 2.5))), 0); c.stroke() })
  drawAura = () => { const { x, y } = aura; c.globalAlpha = .28; c.fillStyle = INK; c.beginPath(); c.ellipse(x * S, (y + .36) * S, S * .34, S * .1, 0, 0, TAU); c.fill() }
  return { walk, kill, select, promote }
})()
