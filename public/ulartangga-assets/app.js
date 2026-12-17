(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  const COLORS = ['#e5383b', '#2f7bff', '#1faa59', '#f5a400']
  const FACE = ['🎲', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  let st = null, me = { you: null, loggedIn: false, canJoin: false }, ticket = '', timer = null, closer = null
  let run = 0, over = false, done = false, finale = false, seen = null, pend = '', built = false, armed = 0
  const tokens = [], shownPos = [], walking = []

  async function api(url, body) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
      return await r.json()
    } catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  // posisi petak 1..100 pada kanvas 100x100 (baris bawah ke atas, zig-zag)
  const xy = (n) => { const i = n - 1, row = Math.floor(i / 10), col = row % 2 ? 9 - (i % 10) : i % 10; return [col * 10 + 5, 95 - row * 10] }
  const svg = (tag, attr, parent) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v)
    parent?.append(el)
    return el
  }
  function build() {
    built = true
    const root = svg('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Papan ular tangga' })
    for (let n = 1; n <= 100; n++) {
      const [x, y] = xy(n)
      svg('rect', { x: x - 5, y: y - 5, width: 10, height: 10, fill: (Math.floor((n - 1) / 10) + n) % 2 ? '#e9d8b6' : '#d9b98a' }, root)
      svg('text', { x: x - 4.3, y: y - 1.8, 'font-size': 2.6, fill: '#4a3520' }, root).textContent = n
    }
    for (const [from, to] of Object.entries(st.jumps)) {
      const [x1, y1] = xy(+from), [x2, y2] = xy(to), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy)
      const px = (-dy / len) * 1.6, py = (dx / len) * 1.6
      if (to > +from) { // tangga
        const g = svg('g', { stroke: '#7a4a12', 'stroke-width': .9, 'stroke-linecap': 'round', opacity: .9 }, root)
        for (const s of [1, -1]) svg('line', { x1: x1 + px * s, y1: y1 + py * s, x2: x2 + px * s, y2: y2 + py * s }, g)
        for (let d = 3; d < len - 1; d += 3.5) {
          const x = x1 + (dx * d) / len, y = y1 + (dy * d) / len
          svg('line', { x1: x + px, y1: y + py, x2: x - px, y2: y - py }, g)
        }
      } else { // ular: kepala di petak asal
        const d = `M${x1} ${y1} C${x1 + dx * .3 + px * 4} ${y1 + dy * .3 + py * 4} ${x1 + dx * .7 - px * 4} ${y1 + dy * .7 - py * 4} ${x2} ${y2}`
        const color = +from % 2 ? '#2e8b57' : '#8e44ad'
        svg('path', { d, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: .85 }, root)
        svg('circle', { cx: x1, cy: y1, r: 2, fill: color }, root)
        for (const s of [1, -1]) svg('circle', { cx: x1 + s * .8, cy: y1 - .5, r: .5, fill: '#fff' }, root)
      }
    }
    for (let i = 0; i < 4; i++) tokens.push(svg('circle', { class: 'token hide', r: 2.3, fill: COLORS[i], stroke: '#fff', 'stroke-width': .6 }, root))
    $('field').replaceChildren(root)
  }
  const OFFSET = [[-2, -1], [2, -1], [-2, 2.5], [2, 2.5]]
  function place(i, n) {
    const [x, y] = n > 0 ? xy(n) : [5, 95]
    tokens[i].style.transform = `translate(${x + OFFSET[i][0]}px, ${y + OFFSET[i][1]}px)`
    shownPos[i] = n
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  // jalan petak demi petak, lalu naik tangga / turun ular
  async function walk(i, path) {
    const mine = (walking[i] = Symbol())
    for (const n of path) {
      if (walking[i] !== mine) return
      place(i, n)
      await wait(230)
    }
  }
  function movePieces() {
    const ev = st.event
    const fresh = ev && seen !== null && ev.seq !== seen
    if (fresh) { $('die').classList.remove('spin'); void $('die').offsetWidth; $('die').classList.add('spin') }
    seen = ev ? ev.seq : 0
    $('die').textContent = FACE[ev ? ev.dice : 0]
    st.players.forEach((p, i) => {
      tokens[i].classList.toggle('hide', !!p.out)
      if (fresh && ev.player === i) walk(i, ev.path)
      else if (shownPos[i] !== p.pos && !(ev && ev.player === i)) place(i, p.pos)
      else if (shownPos[i] === undefined) place(i, p.pos)
    })
  }
  function renderViewers(v) {
    if (!v) return
    $('vcount').textContent = v.total
    const list = [...v.names, ...(v.guests ? [`${v.guests} tamu (belum login)`] : [])]
    $('viewers').textContent = list.join(', ') || 'Belum ada penonton'
  }
  function renderChat() {
    const box = $('chat'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40
    box.replaceChildren(...st.chat.map((c) => {
      const d = document.createElement('div'), who = document.createElement('b')
      if (!c.n) d.className = 'sys'
      who.textContent = c.n ? c.n + ': ' : ''
      d.append(who, c.t)
      return d
    }))
    if (stick) box.scrollTop = box.scrollHeight
  }
  function render() {
    if (!st) return
    if (!built) build()
    movePieces()
    const you = me.you, playing = st.status === 'playing', ended = st.status === 'over'
    const alive = you !== null && !st.players[you]?.out
    $('players').replaceChildren(...st.players.map((p, i) => {
      const d = document.createElement('span'), dot = document.createElement('i')
      d.className = 'chip' + (playing && st.turn === i ? ' turn' : '') + (p.out ? ' out' : '')
      dot.style.background = COLORS[i]
      d.append(dot, `${p.name}${you === i ? ' (kamu)' : ''} · ${p.pos || 'start'}`)
      return d
    }))
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    $('status').textContent = ended ? st.result.text
      : !playing ? `Menunggu pemain (${st.players.length}/${st.max})${st.invited ? ' — mengundang ' + st.invited : ''}`
      : (st.turn === you ? 'Giliranmu! ' : `Giliran ${st.players[st.turn].name}. `) + (st.event?.text || '')
    $('roll').classList.toggle('hide', !playing || st.turn !== you)
    $('roll').disabled = !!pend
    $('join').classList.toggle('hide', !me.canJoin)
    $('start').classList.toggle('hide', !(st.status === 'waiting' && you === 0 && st.players.length > 1))
    $('resign').classList.toggle('hide', !alive || ended)
    $('resign').textContent = playing ? 'Menyerah' : you === 0 ? 'Batalkan ruang' : 'Keluar'
    $('login').classList.toggle('hide', me.loggedIn || ended)
    $('say').classList.toggle('hide', you === null || ended)
    renderChat()
    ending()
  }
  function ending() {
    if (finale || st.status !== 'over') return
    finale = true
    const w = st.result.winner, kind = w === null ? 'draw' : me.you !== null && me.you !== w ? 'lose' : 'win'
    const title = w === null ? 'Permainan berakhir' : me.you === null ? 'Kita punya pemenang' : me.you === w ? 'Kamu menang!' : 'Kamu kalah'
    setTimeout(() => { if (!done) CaturEnd.show({ kind, title, name: w === null ? '' : 'Pemenang: ' + st.result.name, reason: st.result.text, button: 'Lihat papan' }) }, 2500)
  }
  function closed(j) {
    over = done = true
    document.querySelector('main').classList.add('hide')
    const n = j.note
    CaturEnd.show(n
      ? { kind: n.winner ? 'win' : 'draw', title: 'Sesi permainan telah selesai', name: n.winner ? 'Pemenang: ' + n.winner : 'Berakhir tanpa pemenang', reason: n.text }
      : { kind: 'draw', title: 'Link sudah tidak valid', reason: 'Data permainan ini sudah dihapus. Buat ruang baru lewat bot.' })
  }
  async function poll() {
    clearTimeout(timer)
    const mine = ++run
    const j = await api(`/api/ulartangga?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=${guest}`)
    if (mine !== run) return
    if (j.ok) {
      renderViewers(j.viewers)
      const changed = !j.same || me.you !== j.you || me.canJoin !== j.canJoin || me.loggedIn !== j.loggedIn
      me = { you: j.you, loggedIn: j.loggedIn, canJoin: j.canJoin }
      if (j.state) {
        st = j.state
        if (pend && st.ack.includes(pend)) pend = ''
      }
      if (changed) render()
      if (j.closeIn && !closer) closer = setTimeout(poll, j.closeIn * 1000 + 1500)
      over = st && st.status === 'over'
    } else {
      $('status').textContent = j.error
      if (j.code === 'ended' || j.code === 'gone') return closed(j)
    }
    if (!over && !document.hidden) timer = setTimeout(poll, pend ? 350 : st && st.status === 'playing' ? 900 : 1800)
  }
  async function send(type, extra) {
    const cid = newId()
    if (type !== 'chat') {
      pend = cid
      setTimeout(() => { if (pend === cid) { pend = ''; render(); $('status').textContent = 'Belum diterima bot. Coba lagi.' } }, 10000)
    }
    const j = await api('/api/ulartangga?a=act', { id: room, type, cid, ...extra })
    if (!j.ok) { if (pend === cid) pend = ''; render(); $('status').textContent = j.error } else poll()
    return j.ok
  }
  $('roll').onclick = () => { if (!pend) { send('roll'); $('roll').disabled = true } }
  $('join').onclick = () => { $('status').textContent = 'Bergabung…'; send('join') }
  $('start').onclick = () => send('start')
  $('resign').onclick = () => {
    if (Date.now() - armed < 4000) return send('resign')
    armed = Date.now()
    $('resign').textContent = 'Tekan lagi untuk yakin'
  }
  $('say').onsubmit = async (e) => {
    e.preventDefault()
    const text = $('msg').value.trim()
    if (!text) return
    $('msg').value = ''
    if (!(await send('chat', { text }))) $('msg').value = text
  }
  $('login').onsubmit = async (e) => {
    e.preventDefault()
    $('lerr').textContent = 'Memeriksa…'
    const j = ticket
      ? await api('/api/account?a=verify', { ticket, code: $('code').value })
      : await api('/api/account?a=login', { email: $('email').value, password: $('pass').value })
    if (!j.ok) { if (j.code === 'expired') { ticket = ''; $('code').classList.add('hide') } $('lerr').textContent = j.error; return }
    if (j.needCode) { ticket = j.ticket; $('code').classList.remove('hide'); $('lerr').textContent = 'Kode dikirim ke ' + j.email; return }
    ticket = ''
    $('pass').value = ''
    $('lerr').textContent = ''
    over = false
    poll()
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over) poll() })
  poll()
})()
