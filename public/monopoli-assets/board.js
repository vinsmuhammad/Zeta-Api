window.MPBoard = (() => {
  'use strict'
  const COLORS = ['#e53935', '#1e73e8', '#1fa34a', '#f5a800'], SETS = ['#8b4a2b', '#a9dcf3', '#d6338a', '#f28c28', '#e0242c', '#fce500', '#1f9d55', '#1c4fa0']
  const svg = (body, box = '0 0 24 24') => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`
  const INK = '#171512', RED = '#d3232a'
  const ICON = {
    go: svg(`<path d="M22 9H10V4L1 12l9 8v-5h12z" fill="${RED}" stroke="${INK}"/>`),
    j: svg(`<rect x="3" y="3" width="18" height="18" fill="#f28c28" stroke="${INK}" stroke-width="1.5"/><path d="M8 3v18M12 3v18M16 3v18" stroke="${INK}" stroke-width="1.5"/>`),
    f: svg(`<path d="M3 17v-5l3-1 2-5h8l2 5 3 1v5z" fill="${RED}" stroke="${INK}"/><path d="M9 8h6l1.500 3h-9z" fill="#fff"/><circle cx="7" cy="17" r="2.500" fill="${INK}"/><circle cx="17" cy="17" r="2.500" fill="${INK}"/>`),
    gj: svg(`<path d="M3 10c0-8 18-8 18 0l-2 4H5z" fill="#1f4e9c" stroke="${INK}"/><path d="M4 15h16l-2 4H6z" fill="${INK}"/><circle cx="12" cy="9" r="2.500" fill="#f4c430"/>`),
    tax: svg(`<path d="M9 3h6l-2 4c11 5 9 14-1 14S0 12 11 7z" fill="#e8d9a8" stroke="${INK}" stroke-width="1.5"/><path d="M15 11H9.500v3h5v3H9" fill="none" stroke="${INK}" stroke-width="1.5"/>`),
    lux: svg(`<circle cx="12" cy="15" r="6" fill="none" stroke="#b8860b" stroke-width="2.5"/><path d="M8 6l2-3h4l2 3-4 5z" fill="#7fd0f0" stroke="${INK}"/>`),
    chance: svg(`<path d="M7 8c0-7 11-6 10 0-.500 4-5 4-5 8" fill="none" stroke="#e8701a" stroke-width="4"/><circle cx="12" cy="21" r="2.500" fill="#e8701a"/>`),
    chest: svg(`<path d="M3 10c0-8 18-8 18 0v10H3z" fill="#4a90d9" stroke="${INK}" stroke-width="1.5"/><path d="M3 11h18" stroke="${INK}" stroke-width="1.5"/><rect x="10" y="9" width="4" height="5" fill="#f4c430" stroke="${INK}"/>`),
    s: svg(`<path d="M3 17V8h8V4h8v4h-2v3h4l1 6z" fill="${INK}"/><rect x="5" y="10" width="4" height="3" fill="#fff"/><circle cx="7" cy="19" r="2.500" fill="${INK}"/><circle cx="17" cy="19" r="2.500" fill="${INK}"/>`),
    pln: svg(`<path d="M13 2L5 14h6l-1 8 9-13h-6z" fill="#f4c430" stroke="${INK}" stroke-width="1.3"/>`),
    pdam: svg(`<path d="M12 2c5 7 7 10 7 13a7 7 0 01-14 0c0-3 2-6 7-13z" fill="#3b9bd6" stroke="${INK}" stroke-width="1.3"/>`)
  }
  const art = (d, c) => svg(`<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`)
  const LM = {
    masjid: art('M3 21V11h3c0-8 12-8 12 0h3v10h-7v-4h-4v4z', '#3f9c8f'), jembatan: art('M1 19v-4C6 5 18 5 23 15v4h-4c-2-7-12-7-14 0z', '#c0492f'),
    candi: art('M3 21v-4h3v-4h3V8l3-6 3 6v5h3v4h3v4z', '#9a8f84'), gunung: art('M1 20L9 5l4 7 3-4 7 12z', '#5f8f4e'),
    kapal: art('M2 15h20l-4 6H6zM11 2v11H4zM13 5l6 8h-6z', '#3b7fc4'), pantai: art('M11 21l1-11-7 2 6-5-4-4 6 2 5-3-2 5 6 4-8-1-1 11z', '#2f9e5b'),
    monas: art('M7 21v-3h3l1-11-2-1 3-4 3 4-2 1 1 11h3v3z', '#e8b931'), gadang: art('M1 3q4 8 11 8T23 3l-3 10v8H4v-8z', '#8b4a2b')
  }
  const CITY = { Ambon: 'pantai', Kupang: 'pantai', Jayapura: 'gunung', Manado: 'kapal', Palu: 'jembatan', Pontianak: 'monas', Banjarmasin: 'kapal', Samarinda: 'masjid', Padang: 'gadang', Pekanbaru: 'masjid', Palembang: 'jembatan', Malang: 'gunung', Solo: 'gadang', Semarang: 'masjid', Makassar: 'kapal', Medan: 'masjid', Balikpapan: 'pantai', Yogyakarta: 'candi', Denpasar: 'candi', Surabaya: 'jembatan', Bandung: 'gunung', Jakarta: 'monas' }
  const HOUSE = svg('<path d="M1 11L12 2l11 9h-3v11H4V11z"/><path d="M10 22v-7h4v7z" class="door"/>')
  const HOTEL = svg('<path d="M2 22V7l10-5 10 5v15z"/><path d="M6 10h3v3H6zM15 10h3v3h-3zM10 22v-6h4v6z" class="door"/>')
  const PAWN = svg('<circle cx="12" cy="7" r="5.5"/><path d="M9 12h6c0 5 2 7 4 8v3H5v-3c2-1 4-3 4-8z"/>')
  const iconFor = (t) => t[0] === 't' ? (t[2] > 150 ? ICON.tax : ICON.lux) : t[0] === 'c' ? (t[1] === 'Kesempatan' ? ICON.chance : ICON.chest) : t[0] === 'u' ? (t[1] === 'PLN' ? ICON.pln : ICON.pdam) : ICON[t[0]]
  const CORNER = { go: 'Mulai', j: 'Penjara', f: 'Parkir bebas', gj: 'Masuk penjara' }
  const PIPS = [[5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]
  const TURN = [[0, 0], [-90, 0], [0, -90], [0, 90], [90, 0], [0, 180]]
  const S = window.MPSfx, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const sleep = (ms) => new Promise((r) => setTimeout(r, calm || document.hidden ? 0 : ms))
  const el = (cls, parent, text) => { const d = document.createElement('div'); d.className = cls; if (text !== undefined) d.textContent = text; parent?.append(d); return d }
  const rc = (n) => n <= 10 ? [11, 11 - n] : n <= 20 ? [21 - n, 1] : n <= 30 ? [1, n - 19] : [n - 29, 11]
  const mid = (c) => (c === 1 ? .75 : c === 11 ? 11.25 : c) / 12 * 100 + '%'
  let grid, info, tiles, st, you, sel = null, onBuild
  const cells = [], pawns = [], dice = []

  function build(field, list, build) {
    tiles = list; onBuild = build
    grid = el('mp', field)
    tiles.forEach((t, n) => {
      const [row, col] = rc(n), corner = n % 10 === 0
      const c = el(`tile ${corner ? 'corner' : ['b', 'l', 't', 'r'][Math.floor(n / 10)]}`, grid)
      c.style.gridArea = `${row}/${col}`
      if (t[0] === 'p') el('band', c).style.background = SETS[t[3]]
      const face = el('art', c)
      el('ico', face).innerHTML = t[0] === 'p' ? LM[CITY[t[1]]] : iconFor(t)
      if (corner) el('nm', face, CORNER[t[0]])
      else if (t[0] === 'p' || t[0] === 's') el('nm', face, t[1].replace('Stasiun ', ''))
      el('own', c)
      c.onclick = () => { sel = n; detail() }
      cells.push(c)
    })
    const center = el('center', grid)
    el('deck chance', center).innerHTML = ICON.chance + '<span>Kesempatan</span>'
    el('title', center, 'MONOPOLI')
    el('deck chest', center).innerHTML = ICON.chest + '<span>Dana Umum</span>'
    const tray = el('mtray', center)
    for (let k = 0; k < 2; k++) {
      const wrap = el('mdie', tray), shade = el('mshade', wrap), tilt = el('mtilt', wrap), cube = el('mcube', tilt)
      PIPS.forEach((pips, f) => { const face = el(`mface mf${f + 1}`, cube); pips.forEach((p) => { el(f === 0 ? 'mpip big' : 'mpip', face).style.gridArea = `${Math.ceil(p / 3)}/${(p - 1) % 3 + 1}` }) })
      dice.push({ wrap, cube, shade })
    }
    info = el('info'); field.after(info)
    COLORS.forEach((color, i) => { const p = el('pawn hide', grid); p.innerHTML = svg(`<defs><radialGradient id="pg${i}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="${color}"/><stop offset="1" stop-color="#1d120a"/></radialGradient></defs><ellipse cx="12" cy="21.500" rx="9" ry="2.500" fill="#0005"/><path d="M9.500 9h5c0 5 1.500 8 4.500 10v3H5v-3c3-2 4.500-5 4.500-10z" fill="url(#pg${i})" stroke="#1d120a"/><circle cx="12" cy="6.500" r="5" fill="url(#pg${i})" stroke="#1d120a"/>`); p.style.setProperty('--c', color); pawns[i] = p })
  }
  function place(i, n) {
    const [row, col] = rc(n), p = pawns[i]
    p.style.left = `calc(${mid(col)} + ${i % 2 ? 4 : -4}px)`
    p.style.top = `calc(${mid(row)} + ${i > 1 ? 4 : -4}px)`
  }
  function detail() {
    if (sel === null) return
    cells.forEach((c, n) => c.classList.toggle('sel', n === sel))
    const [type, name, price, set] = tiles[sel], o = st.own[sel]
    info.replaceChildren()
    const head = el('nama', info, name)
    if (type === 'p') { head.style.background = SETS[set]; head.style.color = [1, 3, 5].includes(set) ? '#171512' : '#fff' }
    if (type === 'p') el('pic', info).innerHTML = LM[CITY[name]]
    if (!['p', 's', 'u'].includes(type)) return
    el('', info, `$${price} · ${o ? 'milik ' + st.players[o[0]].name : 'belum dimiliki'}`)
    if (type === 'p') {
      const base = Math.round(price / 10)
      el('rent', info, `Sewa $${base} · hotel $${base * 45} · rumah $${price / 2}`)
    } else el('rent', info, type === 's' ? 'Sewa $25, 50, 100, 200' : 'Sewa dadu x4 atau x10')
    const full = type === 'p' && tiles.every((t, n) => t[0] !== 'p' || t[3] !== set || st.own[n]?.[0] === you)
    if (full && o?.[1] < 5 && st.turn === you && st.phase === 'roll' && st.status === 'playing' && st.players[you].money >= price / 2) {
      const b = document.createElement('button')
      b.textContent = `Bangun $${price / 2}`
      b.onclick = () => { b.disabled = true; onBuild(sel) }
      info.append(b)
    }
  }
  function update(state, me, moving) {
    st = state; you = me
    cells.forEach((c, n) => {
      const o = st.own[n]
      const box = c.querySelector('.own'), key = o ? `${o[0]}-${o[1]}` : ''
      if (box.dataset.key === key) return
      box.dataset.key = key
      box.innerHTML = !o ? '' : (o[1] === 5 ? HOTEL : HOUSE) + (o[1] > 0 && o[1] < 5 ? `<b>${o[1]}</b>` : '')
      if (o) box.style.setProperty('--c', COLORS[o[0]])
    })
    for (let i = 0; i < 4; i++) {
      const p = st.players[i]
      pawns[i].classList.toggle('hide', !p || p.out)
      pawns[i].classList.toggle('turn', st.status === 'playing' && st.turn === i)
      if (p && !moving) place(i, p.pos)
    }
    detail()
  }
  const rnd = (a, b) => a + Math.random() * (b - a)
  const tf = (x, y) => `rotateX(${x}deg) rotateY(${y}deg)`
  function face(values) { values.forEach((v, k) => { if (dice[k]) dice[k].cube.style.transform = tf(...TURN[v - 1]) }) }
  /** dadu dilempar ke atas, berputar, jatuh, memantul dua kali, lalu berhenti di angka dari server */
  async function throwDice(values) {
    if (calm) return face(values)
    const T = 1050
    await Promise.all(values.map(async (v, k) => {
      const d = dice[k]; if (!d) return
      const [fx, fy] = TURN[v - 1], dir = () => (Math.random() < .5 ? -1 : 1)
      const sx = fx + 360 * (2 + ((Math.random() * 2) | 0)) * dir(), sy = fy + 360 * (2 + ((Math.random() * 3) | 0)) * dir(), dx = rnd(-22, 22) + (k ? 14 : -14)
      await sleep(k * 90)
      const u = d.wrap.offsetWidth / 46
      const a = d.wrap.animate([
        { transform: 'translate(0,0) scale(1)', easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `translate(${dx * .5 * u}px,${-56 * u}px) scale(1.14)`, offset: .27, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: `translate(${dx * u}px,0) scale(1)`, offset: .54, easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `translate(${dx * .6 * u}px,${-20 * u}px)`, offset: .68, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: `translate(${dx * .3 * u}px,0)`, offset: .8, easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `translate(${dx * .1 * u}px,${-6 * u}px)`, offset: .9, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: 'translate(0,0)' }
      ], { duration: T, fill: 'forwards' })
      d.cube.animate([{ transform: tf(sx, sy) }, { transform: tf(fx, fy) }], { duration: T * .8, easing: 'cubic-bezier(.25,.6,.35,1)', fill: 'forwards' })
      d.shade.animate([
        { scale: '1', opacity: .5 }, { scale: '.5', opacity: .18, offset: .27 }, { scale: '1', opacity: .5, offset: .54 },
        { scale: '.75', opacity: .32, offset: .68 }, { scale: '1', opacity: .5, offset: .8 }, { scale: '.9', opacity: .42, offset: .9 }, { scale: '1', opacity: .5 }
      ], { duration: T, fill: 'forwards' })
      await new Promise((r) => setTimeout(r, T + 30))
      face(values)
      a.cancel(); d.wrap.style.transform = ''; d.cube.getAnimations().forEach((x) => x.cancel()); d.shade.getAnimations().forEach((x) => x.cancel())
    }))
  }
  function float(n, text, color) {
    const [row, col] = rc(n), f = el('float', grid, text)
    Object.assign(f.style, { left: mid(col), top: mid(row), color })
    setTimeout(() => f.remove(), 1300)
  }
  function burst(n, color) {
    if (calm) return
    const [row, col] = rc(n)
    for (let k = 0; k < 18; k++) {
      const d = el('spark', grid)
      Object.assign(d.style, { left: mid(col), top: mid(row), background: color || COLORS[k % 4] })
      d.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(${Math.cos(k) * (30 + k * 3)}px, ${Math.sin(k) * (30 + k * 3)}px) rotate(${k * 90}deg)`, opacity: 0 }], { duration: 800, easing: 'ease-out' }).onfinish = () => d.remove()
    }
  }
  async function play(ev) {
    const i = ev.player
    if (ev.dice) {
      S.shake(); setTimeout(() => S.clack(), 570); setTimeout(() => S.clack(.6), 880); setTimeout(() => S.clack(.4), 1030)
      await throwDice(ev.dice)
      if (ev.dice[0] === ev.dice[1]) S.six()
    }
    for (let k = 0; k < ev.path.length; k++) {
      if (ev.fx === 'jail' && k === ev.path.length - 1) break
      place(i, ev.path[k]); pawns[i].classList.remove('hop'); void pawns[i].offsetWidth; pawns[i].classList.add('hop'); S.hop(k % 12)
      await sleep(200)
    }
    const end = st.players[i]?.pos ?? 0
    if (ev.fx === 'jail') { S.chomp(); grid.classList.add('quake'); place(i, end); setTimeout(() => grid.classList.remove('quake'), 400) }
    if (ev.fx === 'buy' || ev.fx === 'build') { S.top(); burst(end, COLORS[i]) }
    if (ev.fx === 'card') { S.rung(7); burst(end) }
    if (ev.fx === 'pay') S.gulp()
    ev.cash.forEach(({ i: who, v }) => float(st.players[who]?.pos ?? end, `${v > 0 ? '+' : '-'}$${Math.abs(v)}`, v > 0 ? '#7dff9b' : '#ff8070'))
    await sleep(400)
  }
  function ask(deck, cb) {
    for (const [cls, name] of [['chance', 'Kesempatan'], ['chest', 'Dana Umum']]) {
      const d = grid.querySelector('.deck.' + cls), on = deck === name
      d.classList.toggle('blink', on); d.onclick = on ? cb : null
    }
  }
  const confetti = () => { for (const n of [12, 18, 32, 38]) burst(n) }
  return { COLORS, ask, build, update, play, face, confetti }
})()
