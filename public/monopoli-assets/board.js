window.MPBoard = (() => {
  'use strict'
  const COLORS = ['#a63a2b', '#2f5672', '#4d7042', '#c08a2c'], SETS = ['#7a4a2b', '#7fb7d1', '#b4487a', '#d9822b', '#b5332a', '#d8b72c', '#3f7d47', '#2b4a80']
  const ICON = { go: '🏁', j: '🚔', f: '🅿️', gj: '👮', t: '💰', c: '🃏', s: '🚂', u: '💡' }
  const PIPS = [[5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]
  const TURN = [[0, 0], [-90, 0], [0, -90], [0, 90], [90, 0], [0, 180]]
  const S = window.UTSfx, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const sleep = (ms) => new Promise((r) => setTimeout(r, calm || document.hidden ? 0 : ms))
  const el = (cls, parent, text) => { const d = document.createElement('div'); d.className = cls; if (text !== undefined) d.textContent = text; parent?.append(d); return d }
  const rc = (n) => n <= 10 ? [11, 11 - n] : n <= 20 ? [21 - n, 1] : n <= 30 ? [1, n - 19] : [n - 29, 11]
  const mid = (c) => (c === 1 ? .75 : c === 11 ? 11.25 : c) / 12 * 100 + '%'
  let grid, info, tiles, st, you, sel = null, onBuild
  const cells = [], pawns = [], dice = [], spins = [0, 0]

  function build(field, list, build) {
    tiles = list; onBuild = build
    grid = el('mp', field)
    tiles.forEach((t, n) => {
      const [row, col] = rc(n), c = el('tile', grid)
      c.style.gridArea = `${row}/${col}`
      if (t[0] === 'p') el('band', c).style.background = SETS[t[3]]
      el('ic', c, t[0] === 'p' ? t[1].slice(0, 3) : ICON[t[0]])
      el('own', c); el('lv', c)
      c.onclick = () => { sel = n; detail() }
      cells.push(c)
    })
    const center = el('center', grid)
    el('title', center, 'MONOPOLI')
    const tray = el('tray', center)
    for (let k = 0; k < 2; k++) {
      const die = el('die', tray), cube = el('cube', die)
      PIPS.forEach((pips, f) => { const face = el(`face f${f + 1}`, cube); pips.forEach((p) => { el('pip', face).style.gridArea = `${Math.ceil(p / 3)}/${(p - 1) % 3 + 1}` }) })
      dice.push(cube)
    }
    info = el('info', center)
    COLORS.forEach((color, i) => { const p = el('pawn hide', grid); p.style.setProperty('--c', color); pawns[i] = p })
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
    el('name', info, name)
    if (!['p', 's', 'u'].includes(type)) return
    el('', info, `$${price} · ${o ? 'milik ' + st.players[o[0]].name : 'belum dimiliki'}`)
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
      c.querySelector('.own').style.background = o ? COLORS[o[0]] : 'none'
      c.querySelector('.lv').textContent = !o?.[1] ? '' : o[1] === 5 ? '🏨' : '▪'.repeat(o[1])
    })
    for (let i = 0; i < 4; i++) {
      const p = st.players[i]
      pawns[i].classList.toggle('hide', !p || p.out)
      pawns[i].classList.toggle('turn', st.status === 'playing' && st.turn === i)
      if (p && !moving) place(i, p.pos)
    }
    detail()
  }
  function face(values, spin) {
    values.forEach((v, k) => {
      if (spin) spins[k] += 720 + k * 360
      const [x, y] = TURN[v - 1]
      dice[k].style.transform = `rotateX(${x + spins[k]}deg) rotateY(${y + spins[k]}deg)`
    })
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
      S.shake(); face(ev.dice, true)
      await sleep(900); S.clack(); setTimeout(() => S.clack(.6), 90)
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
  const confetti = () => { for (const n of [12, 18, 32, 38]) burst(n) }
  return { COLORS, build, update, play, face, confetti }
})()
