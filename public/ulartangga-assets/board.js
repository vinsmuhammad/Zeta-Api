// Gambar & animasi papan: tangga, ular bersisik, pion, dadu 3D, partikel. Semua digambar sendiri (SVG + CSS 3D).
window.UTBoard = (() => {
  'use strict'
  const COLORS = ['#e5383b', '#2f7bff', '#1faa59', '#f5a400']
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const S = window.UTSfx
  const lerp = (a, b, k) => a + (b - a) * k
  const ease = (k) => (k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)
  // posisi petak 1..100 pada kanvas 100x100 (bawah ke atas, zig-zag)
  const xy = (n) => { if (n < 1) return [5, 96]; const i = n - 1, row = Math.floor(i / 10), col = row % 2 ? 9 - (i % 10) : i % 10; return [col * 10 + 5, 95 - row * 10] }
  const tween = (ms, fn) => new Promise((done) => {
    if (calm.matches || document.hidden) { fn(1); return done() }
    const t0 = performance.now()
    const step = (now) => { const k = Math.min(1, Math.max(0, (now - t0) / ms)); fn(k); k < 1 ? requestAnimationFrame(step) : done() }
    requestAnimationFrame(step)
  })
  const svg = (tag, attr, parent) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [k, v] of Object.entries(attr || {})) el.setAttribute(k, v)
    parent?.append(el)
    return el
  }
  let root, fxLayer, defs
  const snakes = new Map(), ladders = new Map(), pawns = []

  function gradient(id, stops, attr, tag = 'radialGradient') {
    const g = svg(tag, { id, ...attr }, defs)
    stops.forEach(([offset, color]) => svg('stop', { offset, 'stop-color': color }, g))
  }
  function drawTiles() {
    const tints = ['#f6e3b4', '#e8c98c', '#cfe3b0', '#f2cfa0']
    for (let n = 1; n <= 100; n++) {
      const [x, y] = xy(n)
      svg('rect', { x: x - 5, y: y - 5, width: 10, height: 10, fill: tints[(n + Math.floor((n - 1) / 10) * 2) % 4] }, root)
      svg('rect', { x: x - 4.7, y: y - 4.7, width: 9.4, height: 9.4, rx: 1, fill: 'none', stroke: '#fff', 'stroke-opacity': .45, 'stroke-width': .35 }, root)
      svg('text', { x: x - 4, y: y - 1.8, 'font-size': 2.4, 'font-weight': 700, fill: '#6b4a22' }, root).textContent = n
    }
    svg('text', { x: xy(100)[0], y: xy(100)[1] + 3.6, 'font-size': 2.3, 'font-weight': 800, 'text-anchor': 'middle', fill: '#c0392b' }, root).textContent = 'FINIS'
  }
  function drawLadder(from, to) {
    const a = xy(from), b = xy(to), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    const px = (-dy / len) * 1.9, py = (dx / len) * 1.9
    const g = svg('g', { 'stroke-linecap': 'round' }, root)
    const line = (x1, y1, x2, y2, stroke, w, extra) => svg('line', { x1, y1, x2, y2, stroke, 'stroke-width': w, ...extra }, g)
    for (const s of [1, -1]) line(a[0] + px * s + .8, a[1] + py * s + 1, b[0] + px * s + .8, b[1] + py * s + 1, '#000', 1.3, { 'stroke-opacity': .22 })
    for (let d = 2; d < len - 1; d += 3) {
      const x = a[0] + (dx * d) / len, y = a[1] + (dy * d) / len
      line(x + px, y + py, x - px, y - py, '#8a5418', 1)
      line(x + px, y + py - .25, x - px, y - py - .25, '#e0a458', .35)
    }
    for (const s of [1, -1]) {
      line(a[0] + px * s, a[1] + py * s, b[0] + px * s, b[1] + py * s, '#6e3f10', 1.4)
      line(a[0] + px * s - .2, a[1] + py * s - .2, b[0] + px * s - .2, b[1] + py * s - .2, '#c98a3c', .55)
    }
    ladders.set(from, { a, b, len })
  }
  const SKINS = [['#3f9b46', '#1f5a2a', '#e9d85a'], ['#c8642c', '#6e2a12', '#ffd08a'], ['#7b4bb0', '#3c1f63', '#f0a6ff'], ['#2c8f98', '#104750', '#a8f0e0']]
  function drawSnake(from, to, i) {
    const a = xy(from), b = xy(to), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    const nx = -dy / len, ny = dx / len, wave = Math.min(5.5, len * .2)
    const [main, dark, spot] = SKINS[i % SKINS.length]
    const at = (k) => { const s = Math.sin(k * Math.PI * (len > 30 ? 3 : 2)) * wave * Math.sin(k * Math.PI) ** .5; return [a[0] + dx * k + nx * s, a[1] + dy * k + ny * s] }
    const g = svg('g', {}, root), count = Math.round(len * 1.7), segs = []
    for (let n = count; n >= 0; n--) { // dari ekor ke kepala supaya sisik menumpuk
      const k = n / count, [x, y] = at(k), r = 1.9 * (1 - k * .78)
      const seg = svg('g', { transform: `translate(${x} ${y})` }, g)
      svg('circle', { r: r + .28, fill: dark }, seg)
      svg('circle', { r, fill: main }, seg)
      svg('circle', { cx: -r * .25, cy: -r * .3, r: r * .4, fill: '#fff', opacity: .16 }, seg)
      if (n % 5 === 2) svg('circle', { r: r * .62, fill: spot, stroke: dark, 'stroke-width': .25 }, seg)
      segs[n] = { seg, x, y, k }
    }
    const [hx, hy] = at(0), [ix, iy] = at(.06)
    const angle = (Math.atan2(hy - iy, hx - ix) * 180) / Math.PI
    const head = svg('g', { transform: `translate(${hx} ${hy}) rotate(${angle})` }, root)
    const inner = svg('g', {}, head)
    const mouth = svg('ellipse', { cx: 2.2, cy: 0, rx: 2, ry: 0, fill: '#5c0b16' }, inner)
    const tongue = svg('path', { class: 'tongue', d: 'M3 0H5.6L6.8-1M5.6 0L6.8 1', fill: 'none', stroke: '#e11d48', 'stroke-width': .45, 'stroke-linecap': 'round' }, inner)
    tongue.style.animationDelay = `${-i * .7}s`
    const jaw = (side) => {
      const j = svg('g', {}, inner)
      svg('path', { d: `M-1.6 0C-1.8 ${3 * side} 2 ${3.1 * side} 4.3 ${.9 * side}Q4.7 0 3.8 0Z`, fill: main, stroke: dark, 'stroke-width': .35 }, j)
      svg('path', { d: `M2.2 ${.15 * side}l.4 ${.9 * side}.4 ${-.9 * side}z`, fill: '#fff' }, j)
      svg('circle', { cx: .9, cy: 1.35 * side, r: .75, fill: '#ffe14d', stroke: dark, 'stroke-width': .2 }, j)
      svg('ellipse', { cx: 1.05, cy: 1.35 * side, rx: .2, ry: .55, fill: '#111' }, j)
      return j
    }
    const up = jaw(-1), low = jaw(1)
    const open = (k) => {
      up.setAttribute('transform', `rotate(${-34 * k} -1.2 0)`)
      low.setAttribute('transform', `rotate(${34 * k} -1.2 0)`)
      mouth.setAttribute('ry', 2.3 * k)
      inner.setAttribute('transform', `scale(${1 + k * .7})`)
      tongue.style.opacity = k > .1 ? 0 : ''
    }
    snakes.set(from, { segs, open, at, head: [hx, hy], tail: at(1), color: main })
  }
  function makePawn(i) {
    const g = svg('g', { class: 'hide' }, root), shadow = svg('ellipse', { rx: 2.8, ry: .9, fill: '#000', opacity: .3 }, g)
    const body = svg('g', {}, g), c = `url(#pawn${i})`, line = { stroke: '#1b1b1f', 'stroke-width': .35, 'stroke-linejoin': 'round' }
    // alas, badan, kerah, kepala — kaki pion berada di titik (0,0)
    svg('path', { d: 'M-2.9-.2Q-2.9-1.5-1.8-1.6H1.8Q2.9-1.5 2.9-.2Q0 1-2.9-.2Z', fill: c, ...line }, body)
    svg('path', { d: 'M-1.9-1.5C-.9-2.8-.8-4-1-5.2H1C.8-4 .9-2.8 1.9-1.5Z', fill: c, ...line }, body)
    svg('ellipse', { cy: -5.2, rx: 1.8, ry: .6, fill: c, ...line }, body)
    svg('circle', { cy: -7.2, r: 2.1, fill: c, ...line }, body)
    svg('ellipse', { cx: -.8, cy: -8, rx: .6, ry: .4, fill: '#fff', opacity: .8 }, body)
    pawns[i] = { g, body, shadow, x: 5, y: 96, pos: 0, out: true }
    put(i, 5, 96)
  }
  /** x,y = titik kaki; h = tinggi lompatan; sx,sy = gepeng/lonjong; scale & rot */
  function put(i, x, y, { h = 0, sx = 1, sy = 1, scale = 1, rot = 0 } = {}) {
    const p = pawns[i]
    p.x = x; p.y = y
    p.g.setAttribute('transform', `translate(${x} ${y})`)
    p.body.setAttribute('transform', `translate(0 ${-h}) rotate(${rot}) scale(${sx * scale} ${sy * scale})`)
    p.shadow.setAttribute('transform', `scale(${scale * Math.max(.35, 1 - h / 12)})`)
  }
  const OFF = [[-2.3, 1.6], [2.3, 1.6], [-2.3, 4], [2.3, 4]]
  function spot(i, n) {
    const [x, y] = xy(n), crowd = pawns.filter((p, k) => k !== i && !p.out && p.pos === n).length
    return crowd || n === 0 ? [x + OFF[i][0], y + OFF[i][1]] : [x, y + 3.6]
  }
  function place(i, n) { pawns[i].pos = n; put(i, ...spot(i, n)) }
  const settle = () => pawns.forEach((p, i) => !p.out && put(i, ...spot(i, p.pos)))

  function burst(x, y, color, n = 14, reach = 9) {
    if (calm.matches || document.hidden) return
    const bits = Array.from({ length: n }, (_, k) => ({ el: svg('circle', { fill: k % 3 ? color : '#fff' }, fxLayer), a: (k / n) * Math.PI * 2 + Math.random() * .5, v: reach * (.5 + Math.random() * .7) }))
    tween(650, (k) => bits.forEach((b) => {
      b.el.setAttribute('cx', x + Math.cos(b.a) * b.v * k)
      b.el.setAttribute('cy', y + Math.sin(b.a) * b.v * k + 6 * k * k)
      b.el.setAttribute('r', .9 * (1 - k))
    })).then(() => bits.forEach((b) => b.el.remove()))
  }
  function float(x, y, text, color) {
    const t = svg('text', { x: Math.min(85, Math.max(15, x)), y, 'font-size': 5, 'font-weight': 900, 'text-anchor': 'middle', fill: color, stroke: '#fff', 'stroke-width': .8, 'paint-order': 'stroke' }, fxLayer)
    t.textContent = text
    tween(1100, (k) => { t.setAttribute('transform', `translate(0 ${-8 * k})`); t.setAttribute('opacity', Math.min(1, 3 - 3 * k)) }).then(() => t.remove())
  }
  async function hop(i, n, step) {
    const p = pawns[i], x0 = p.x, y0 = p.y
    p.pos = n
    const [x1, y1] = spot(i, n)
    S.hop(step)
    await tween(210, (k) => put(i, lerp(x0, x1, k), lerp(y0, y1, k), { h: Math.sin(Math.PI * k) * 5.5, sx: 1 - .12 * Math.sin(Math.PI * k), sy: 1 + .18 * Math.sin(Math.PI * k) }))
    burst(x1, y1, '#b08d5a', 6, 3.5)
    await tween(80, (k) => { const q = Math.sin(Math.PI * k); put(i, x1, y1, { sx: 1 + .25 * q, sy: 1 - .25 * q }) })
  }
  async function climb(i, from, to) {
    const { a, b, len } = ladders.get(from), steps = Math.max(5, Math.round(len / 5))
    float(a[0], a[1], 'NAIK! 🪜', '#1f8a4c')
    for (let s = 0; s < steps; s++) {
      S.rung(s)
      const side = s % 2 ? 1 : -1
      await tween(150, (k) => {
        const t = (s + ease(k)) / steps
        put(i, lerp(a[0], b[0], t), lerp(a[1], b[1], t) + 2, { rot: side * 14 * Math.sin(Math.PI * k), h: Math.sin(Math.PI * k) * 1.2, scale: 1.1 })
      })
    }
    S.top(); burst(b[0], b[1], '#ffd45e', 22, 11)
    await hop(i, to, 4)
  }
  async function eaten(i, from, to) {
    const s = snakes.get(from), p = pawns[i], [hx, hy] = s.head, x0 = p.x, y0 = p.y
    float(hx, hy - 3, 'HAP! 🐍', '#c0392b')
    S.hiss()
    await tween(550, (k) => { s.open(ease(k)); put(i, x0 + Math.sin(k * 40) * .5, y0) }) // ular menganga, pion gemetar
    await tween(260, (k) => put(i, lerp(x0, hx, k), lerp(y0, hy + 2, k), { scale: 1 - .85 * k * k, rot: 260 * k }))
    p.g.classList.add('hide')
    S.chomp()
    await tween(160, (k) => s.open(1 - k))
    burst(hx, hy, s.color, 16, 8)
    root.classList.add('quake'); setTimeout(() => root.classList.remove('quake'), 350)
    for (let n = 0; n < 4; n++) S.gulp(n * .35)
    const bulge = (c) => s.segs.forEach((q) => q.seg.setAttribute('transform', `translate(${q.x} ${q.y}) scale(${1 + 1.1 * Math.max(0, 1 - Math.abs(q.k - c) / .09)})`))
    await tween(1400, (k) => bulge(k * 1.08)) // benjolan turun di badan ular
    bulge(9)
    p.pos = to
    const [tx, ty] = s.tail, [ex, ey] = spot(i, to)
    p.g.classList.remove('hide')
    S.spit(); burst(tx, ty, s.color, 12, 7)
    await tween(420, (k) => put(i, lerp(tx, ex, k), lerp(ty, ey, k), { h: Math.sin(Math.PI * k) * 6, scale: .2 + .8 * k, rot: 360 * k }))
    await tween(500, (k) => put(i, ex, ey, { rot: Math.sin(k * 18) * 18 * (1 - k) })) // pusing
  }
  /** jalankan satu lemparan: lompat petak demi petak, lalu naik tangga / dimakan ular */
  async function move(i, path, dice, jumps) {
    const walk = path.slice(0, dice)
    for (let s = 0; s < walk.length; s++) await hop(i, walk[s], s)
    if (path.length > dice) {
      const from = path[dice - 1], to = path[dice]
      await (jumps[from] > from ? climb : eaten)(i, from, to)
    }
    settle()
  }

  // ---------- dadu 3D ----------
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
  const SHOW = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] } // putaran kubus supaya angka itu di depan
  let cube, die, ground
  const rest = (n) => `rotateX(-18deg) rotateY(16deg) rotateX(${SHOW[n][0]}deg) rotateY(${SHOW[n][1]}deg)`
  function buildDie(host) {
    die = document.createElement('div'); die.className = 'die'
    cube = document.createElement('div'); cube.className = 'cube'
    for (let n = 1; n <= 6; n++) {
      const f = document.createElement('div'); f.className = 'face f' + n
      for (let c = 0; c < 9; c++) { const d = document.createElement('i'); if (PIPS[n].includes(c)) d.className = 'pip'; f.append(d) }
      cube.append(f)
    }
    die.append(cube)
    ground = document.createElement('div'); ground.className = 'ground'
    host.replaceChildren(ground, die)
    face(1)
  }
  const face = (n) => { cube.style.transform = rest(n) }
  async function throwDie(n) {
    const dir = Math.random() < .5 ? -1 : 1, spins = 2 + ((Math.random() * 2) | 0)
    const [rx, ry] = SHOW[n]
    S.shake()
    // kocok kiri-kanan dulu
    await tween(420, (k) => {
      die.style.transform = `translate(${Math.sin(k * 30) * 16}px, ${-Math.abs(Math.sin(k * 15)) * 8}px)`
      cube.style.transform = `rotateX(${-18 + Math.sin(k * 24) * 40}deg) rotateY(${16 + Math.cos(k * 19) * 50}deg) rotateZ(${Math.sin(k * 30) * 25}deg)`
    })
    // dilempar dari samping, memantul tiga kali, lalu berhenti di angkanya
    let bounce = 0
    await tween(1150, (k) => {
      const out = 1 - (1 - k) ** 3, x = dir * 120 * (1 - out)
      const b = k < .45 ? 0 : k < .75 ? 1 : k < .92 ? 2 : 3
      if (b !== bounce) { bounce = b; S.clack(1 / b) }
      const [s, e, hgt] = [[0, .45, 62], [.45, .75, 30], [.75, .92, 11], [.92, 1, 3]][b]
      const h = Math.sin(Math.PI * ((k - s) / (e - s))) * hgt, left = 1 - out
      die.style.transform = `translate(${x}px, ${-h}px)`
      ground.style.transform = `translateX(${x}px) scale(${1 - h / 110})`
      cube.style.transform = `rotateX(-18deg) rotateY(16deg) rotateZ(${dir * 200 * left}deg) rotateX(${rx + spins * 360 * left}deg) rotateY(${ry + dir * spins * 360 * left}deg)`
    })
    die.style.transform = ground.style.transform = ''
    face(n)
    die.classList.remove('pop'); void die.offsetWidth; die.classList.add('pop')
    if (n === 6) S.six()
  }

  function build(field, dieHost, jumps) {
    root = svg('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Papan ular tangga' })
    defs = svg('defs', {}, root)
    COLORS.forEach((c, i) => gradient('pawn' + i, [['0', '#fff'], ['.35', c], ['1', '#15151a']], { cx: '.32', cy: '.28', r: '.95' }))
    drawTiles()
    const list = Object.entries(jumps).map(([a, b]) => [+a, b])
    list.filter(([a, b]) => b > a).forEach(([a, b]) => drawLadder(a, b))
    list.filter(([a, b]) => b < a).forEach(([a, b], i) => drawSnake(a, b, i))
    for (let i = 0; i < 4; i++) makePawn(i)
    fxLayer = svg('g', { 'pointer-events': 'none' }, root)
    field.replaceChildren(root)
    buildDie(dieHost)
  }
  function setOut(i, out) { pawns[i].out = out; pawns[i].g.classList.toggle('hide', out) }
  function confetti() { for (let n = 0; n < 6; n++) setTimeout(() => burst(10 + Math.random() * 80, 10 + Math.random() * 50, COLORS[n % 4], 26, 16), n * 220) }

  return { COLORS, build, place, move, setOut, settle, throwDie, face, confetti }
})()
