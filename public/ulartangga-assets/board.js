// Gambar & animasi papan: tangga, ular bersisik, pion, dadu 3D, partikel. Semua digambar sendiri (SVG + CSS 3D).
window.UTBoard = (() => {
  'use strict'
  const COLORS = ['#a63a2b', '#2f5672', '#4d7042', '#c08a2c']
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
    const tints = ['#e4e5e9', '#d3d4d9', '#dcdde2', '#cbccd2']
    for (let n = 1; n <= 100; n++) {
      const [x, y] = xy(n)
      svg('rect', { x: x - 5, y: y - 5, width: 10, height: 10, fill: tints[(n + Math.floor((n - 1) / 10) * 2) % 4], stroke: '#8d8e94', 'stroke-width': .22 }, root)
      const w = (k) => Math.sin(n * k) * .28 // garis tinta agak goyang
      svg('path', { d: `M${x - 4.4 + w(3)} ${y - 4.4 + w(5)}L${x + 4.4 + w(7)} ${y - 4.4 + w(2)}L${x + 4.4 + w(11)} ${y + 4.4 + w(13)}L${x - 4.4 + w(17)} ${y + 4.4 + w(19)}Z`, fill: 'none', stroke: '#8d8e94', 'stroke-opacity': .35, 'stroke-width': .18 }, root)
      svg('text', { x: x - 4, y: y - 1.8, 'font-size': 2.8, 'font-family': 'UI, system-ui, sans-serif', fill: '#4b4c52' }, root).textContent = n
    }
    svg('text', { x: xy(100)[0], y: xy(100)[1] + 3.6, 'font-size': 3.6, 'font-weight': 800, 'text-anchor': 'middle', fill: '#c0392b' }, root).textContent = 'FINIS'
  }
  function drawLadder(from, to) {
    const a = xy(from), b = xy(to), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    const px = (-dy / len) * 1.9, py = (dx / len) * 1.9
    const g = svg('g', { 'stroke-linecap': 'round' }, root)
    const line = (x1, y1, x2, y2, stroke, w, extra) => svg('line', { x1, y1, x2, y2, stroke, 'stroke-width': w, ...extra }, g)
    const j = (k) => Math.sin(k * 12.9 + from * 4.7) * .32
    const rail = (side, o, stroke, w, extra) => svg('path', { d: `M${a[0] + px * side + o} ${a[1] + py * side + o}Q${(a[0] + b[0]) / 2 + px * (side + j(side + 2)) + o} ${(a[1] + b[1]) / 2 + py * (side + j(side + 2)) + o} ${b[0] + px * side * .9 + o} ${b[1] + py * side * .9 + o}`, fill: 'none', stroke, 'stroke-width': w, ...extra }, g)
    for (const side of [1, -1]) rail(side, .9, '#000', 1.3, { 'stroke-opacity': .2 })
    for (let d = 2, n = 0; d < len - 1; d += 3.1 + j(n), n++) {
      const x = a[0] + (dx * d) / len, y = a[1] + (dy * d) / len, t = j(n * 3) * .9, ux = (dx / len) * t, uy = (dy / len) * t
      line(x + px * 1.2 + ux, y + py * 1.2 + uy, x - px * 1.2 - ux, y - py * 1.2 - uy, '#4e2d10', 1.15)
      line(x + px + ux, y + py + uy, x - px - ux, y - py - uy, n % 3 ? '#b5793a' : '#99602b', .7)
    }
    for (const side of [1, -1]) { rail(side, 0, '#4e2d10', 1.6); rail(side, -.1, '#a86c31', .9); rail(side, -.25, '#d9a866', .2, { 'stroke-dasharray': '5 2 9 3' }) }
    ladders.set(from, { a, b, len })
  }
  const SKINS = [['#66753b', '#333d1c', '#cdb45f'], ['#a4512f', '#552514', '#e0b57a'], ['#6f4a5c', '#372230', '#c9a3a8'], ['#46706a', '#1f3834', '#b9c9a4']]
  function drawSnake(from, to, i) {
    const a = xy(from), b = xy(to), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    const nx = -dy / len, ny = dx / len, wave = Math.min(5.5, len * .2)
    const [main, dark, spot] = SKINS[i % SKINS.length]
    const freq = [2.6, 1.7, 3.3, 2.1][i % 4], bend = [1, -1.25, .8, -1][i % 4]
    const at = (k) => { const s = (Math.sin(k * Math.PI * freq) * wave * bend + Math.sin(k * 11 + i * 2) * .5) * Math.sin(k * Math.PI) ** .6; return [a[0] + dx * k + nx * s, a[1] + dy * k + ny * s] }
    const g = svg('g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, root), N = 70
    const pts = Array.from({ length: N + 1 }, (_, n) => { const k = n / N, p = at(k), q = at(Math.min(1, k + .004)), o = at(Math.max(0, k - .004)), l = Math.hypot(q[0] - o[0], q[1] - o[1]); return { k, x: p[0], y: p[1], ux: -(q[1] - o[1]) / l, uy: (q[0] - o[0]) / l } })
    const shade = svg('path', { fill: '#2a1a0a', opacity: .22, transform: 'translate(.7 1)' }, g)
    const skin = svg('path', { fill: main, stroke: dark, 'stroke-width': .45 }, g)
    const belly = svg('path', { fill: 'none', stroke: spot, 'stroke-width': .5, opacity: .7 }, g)
    const marks = svg('path', { fill: i % 2 ? spot : dark, stroke: dark, 'stroke-width': .2 }, g)
    const scales = svg('path', { fill: 'none', stroke: dark, 'stroke-width': .16, opacity: .6 }, g)
    const bulge = (c, ox = 0, oy = 0) => {
      const R = (p) => (2.1 * (1 - p.k) ** .65 + .15) * (1 + 1.1 * Math.max(0, 1 - Math.abs(p.k - c) / .09))
      const n = (p) => Math.max(0, 1 - p.k / .3) ** 2
      const P = (p, m) => `${(p.x + ox * n(p) + p.ux * R(p) * m).toFixed(2)} ${(p.y + oy * n(p) + p.uy * R(p) * m).toFixed(2)}`
      const d = 'M' + pts.map((p) => P(p, 1)).concat(pts.map((p) => P(p, -1)).reverse()).join('L') + 'Z'
      skin.setAttribute('d', d); shade.setAttribute('d', d)
      belly.setAttribute('d', 'M' + pts.slice(3, -6).map((p) => P(p, -.55)).join('L'))
      let m = '', sc = ''
      for (let n = 4; n < N - 6; n++) {
        const p = pts[n]
        if (n % (5 + (i % 2)) === 0) m += `M${P(pts[n - 2], .1)}L${P(p, .8)}L${P(pts[n + 2], .1)}L${P(p, -.3)}Z`
        else if (n % 2) sc += `M${P(p, .75)}Q${P(pts[n + 1], .35)} ${P(p, 0)}`
      }
      marks.setAttribute('d', m); scales.setAttribute('d', sc)
    }
    bulge(9)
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
    snakes.set(from, { bulge, lunge: (ox, oy) => { bulge(9, ox, oy); head.setAttribute('transform', `translate(${hx + ox} ${hy + oy}) rotate(${angle})`) }, open, at, head: [hx, hy], tail: at(1), color: main })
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
    float(a[0], a[1], 'Naik', '#3f5e30')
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
    float(hx, hy - 3, 'Hap!', '#8f2f22')
    S.hiss()
    const gx = x0 - hx, gy = y0 - 2 - hy
    await tween(520, (k) => { s.open(ease(k)); s.lunge(-gx * .12 * ease(k), -gy * .12 * ease(k)); put(i, x0 + Math.sin(k * 40) * .5, y0) }) // ancang-ancang, pion gemetar
    await tween(170, (k) => s.lunge(gx * (1.12 * k * k - .12), gy * (1.12 * k * k - .12))) // menyambar
    S.chomp(); p.g.classList.add('hide'); burst(x0, y0 - 2, s.color, 12, 6)
    root.classList.add('quake'); setTimeout(() => root.classList.remove('quake'), 350)
    await tween(140, (k) => s.open(1 - k * k)) // rahang menghentak tutup
    await tween(380, (k) => s.lunge(gx * (1 - ease(k)), gy * (1 - ease(k))))
    s.lunge(0, 0)
    for (let n = 0; n < 4; n++) S.gulp(n * .4)
    await tween(1700, (k) => s.bulge(k * 1.08 + Math.sin(k * Math.PI * 8) * .025)) // ditelan tersendat-sendat
    p.pos = to
    const [tx, ty] = s.tail, [ex, ey] = spot(i, to)
    p.g.classList.remove('hide')
    S.spit(); burst(tx, ty, s.color, 12, 7)
    await tween(420, (k) => put(i, lerp(tx, ex, k), lerp(ty, ey, k), { h: Math.sin(Math.PI * k) * 6, scale: .2 + .8 * k, rot: 360 * k }))
    for (const [ms, h] of [[300, 3.2], [210, 1.3]]) { S.clack(.5); await tween(ms, (k) => put(i, ex, ey, { h: Math.sin(Math.PI * k) * h })) } // memantul dua kali
    await tween(600, (k) => put(i, ex, ey, { rot: Math.sin(k * 16) * 22 * (1 - k) })) // oleng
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
  // dadu berputar di tempat: melayang sedikit, berputar makin pelan, lalu berhenti di angkanya
  async function throwDie(n) {
    const [rx, ry] = SHOW[n]
    S.shake()
    let landed = false, tick = 0
    await tween(1300, (k) => {
      const left = (1 - k) ** 3, h = Math.sin(Math.PI * Math.min(1, k / .85)) * 30
      if (!landed && k >= .85) { landed = true; S.clack(1) }
      const turn = Math.floor((1 - left) * 8)
      if (turn > tick && !landed) { tick = turn; S.clack(.3) }
      die.style.transform = `translateY(${-h}px)`
      ground.style.transform = `scale(${1 - h / 90})`
      cube.style.transform = `rotateX(-18deg) rotateY(${16 + 1440 * left}deg) rotateX(${rx + 720 * left}deg) rotateY(${ry}deg)`
    })
    die.style.transform = ground.style.transform = ''
    face(n)
    die.classList.remove('pop'); void die.offsetWidth; die.classList.add('pop')
    if (n === 6) S.six()
  }

  function build(field, dieHost, jumps) {
    root = svg('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Papan ular tangga' })
    defs = svg('defs', {}, root)
    COLORS.forEach((c, i) => gradient('pawn' + i, [['0', '#fff'], ['.18', c], ['1', '#2a1a10']], { cx: '.32', cy: '.28', r: '.95' }))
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
