(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  let pend = null, outbox = [], lastChange = Date.now(), drag = null
  const cells = new Map(), chatNodes = new Map()
  let pcs = [], flipped = null
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  function renderViewers(v) {
    if (!v) return
    $('vcount').textContent = v.total
    const list = [...v.names, ...(v.guests ? [`${v.guests} tamu (belum login)`] : [])]
    $('viewers').textContent = list.join(', ') || 'Belum ada penonton'
  }
  let animUntil = 0 // sampai kapan animasi langkah masih berjalan; langkah berikutnya (mis. balasan bot) menunggu
  let st = null, me = { you: null, loggedIn: false, canJoin: false }, sel = '', promo = null, ticket = '', timer = null, run = 0, over = false

  async function api(url, body) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
      return await r.json()
    } catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  async function poll() {
    clearTimeout(timer)
    const mine = ++run
    const j = await api(`/api/chess?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=${guest}`)
    if (mine !== run) return
    // animasi langkahmu belum kelar -> tahan dulu hasil dari server, supaya bot tidak ikut bergerak bersamaan
    if (j.ok && j.state && st && st.mode === 'bot' && Date.now() < animUntil) {
      await new Promise((r) => setTimeout(r, animUntil - Date.now()))
      if (mine !== run) return
    }
    if (j.ok) {
      renderViewers(j.viewers)
      const changed = !j.same || me.you !== j.you || me.canJoin !== j.canJoin || me.loggedIn !== j.loggedIn
      hint = j.wait || 1500
      me = { you: j.you, loggedIn: j.loggedIn, canJoin: j.canJoin }
      if (j.state) {
        st = j.state
        lastChange = Date.now()
        const ack = st.ack || []
        if (pend && (ack.includes(pend.cid) || st.fen !== pend.fen)) pend = null
        outbox = outbox.filter((m) => !ack.includes(m.cid) && !st.chat.some((c) => c.cid === m.cid))
        if (promo && st.fen !== promo.fen) hidePromo()
      }
      if (changed) render()
      if (j.closeIn && !closer) closer = setTimeout(poll, j.closeIn * 1000 + 1500) // papan yang masih terbuka ikut ditutup
      over = st && st.status === 'over'
    } else {
      $('status').textContent = j.error
      if (j.code === 'ended' || j.code === 'gone') return closed(j)
    }
    if (!over && !document.hidden) timer = setTimeout(poll, delay())
  }
  let closer = null, finale = false
  function closed(j) {
    over = closed.done = true
    document.querySelector('main').classList.add('hide')
    const n = j.note
    CaturEnd.show(n
      ? { kind: n.winner ? 'win' : 'draw', title: 'Sesi permainan telah selesai', name: n.winner ? 'Pemenang: ' + n.winner : 'Berakhir tanpa pemenang', reason: n.text }
      : { kind: 'draw', title: 'Link sudah tidak valid', reason: 'Data permainan ini sudah dihapus. Buat ruang catur baru lewat bot.' })
  }
  function ending() {
    if (finale || st.status !== 'over') return
    finale = true
    const w = st.result.winner, kind = !w ? 'draw' : me.you && me.you !== w ? 'lose' : 'win'
    const title = !w ? 'Permainan berakhir' : !me.you ? 'Kita punya pemenang' : kind === 'win' ? 'Kamu menang!' : 'Kamu kalah'
    setTimeout(() => { if (!closed.done) CaturEnd.show({ kind, title, name: w ? 'Pemenang: ' + st.players[w] : 'Seri', reason: st.result.text, button: 'Lihat papan' }) }, 2200)
  }
  // cepat saat ramai / menunggu jawaban, santai saat sepi (hemat kuota server)
  let hint = 1500
  const delay = () => (pend || outbox.some((m) => !m.failed) ? 300 : Date.now() - lastChange < 90000 ? hint : Math.max(hint, 3000))
  const hidePromo = () => { promo = null; $('promo').classList.add('hide') }
  async function act(body) {
    const j = await api('/api/chess?a=act', { id: room, ...body })
    if (j.ok) { lastChange = Date.now(); poll() }
    return j
  }
  async function send(body) {
    const j = await act(body)
    if (!j.ok) $('status').textContent = j.error
  }
  async function sendMove(from, to, pr) {
    const p = (pend = { cid: newId(), from, to, pr, fen: st.fen })
    sel = ''
    render() // bidak langsung jalan, tanpa menunggu server
    const fail = (text) => { if (pend !== p) return; pend = null; render(); $('status').textContent = text }
    setTimeout(() => fail('Langkah belum diterima bot. Coba lagi.'), 10000)
    const j = await act({ type: 'move', from, to, promo: pr || 'q', cid: p.cid })
    if (!j.ok) fail(j.error)
  }
  async function sendChat(m) {
    m.failed = false
    renderChat(true)
    const fail = () => { if (outbox.includes(m)) { m.failed = true; renderChat() } }
    setTimeout(fail, 10000)
    const j = await act({ type: 'chat', text: m.t, cid: m.cid })
    if (!j.ok) fail()
  }
  function pieces(fen) {
    const out = []
    for (const c of fen.split(' ')[0].replace(/\//g, '')) { if (/\d/.test(c)) for (let i = 0; i < +c; i++) out.push(''); else out.push(c) }
    return out
  }
  const nameAt = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3))
  const xy = (i) => (flipped ? [7 - (i % 8), 7 - (i >> 3)] : [i % 8, i >> 3])
  const place = (el, i) => { const [x, y] = xy(i); el.style.transform = `translate(${x * 100}%, ${y * 100}%)` }
  const idx = (n) => 'abcdefgh'.indexOf(n[0]) + (8 - +n[1]) * 8
  // papan yang ditampilkan = posisi dari server + langkahmu yang masih dikirim
  function shown() {
    const b = pieces(st.fen)
    if (!pend) return b
    const f = idx(pend.from), t = idx(pend.to), p = b[f], kind = p.toLowerCase()
    if (kind === 'p' && f % 8 !== t % 8 && !b[t]) b[(f & ~7) + (t % 8)] = '' // en passant
    if (kind === 'k' && Math.abs(t - f) === 2) { const r = t > f ? f + 3 : f - 4; b[t > f ? f + 1 : f - 1] = b[r]; b[r] = '' } // rokade
    b[t] = pend.pr ? (p === p.toUpperCase() ? pend.pr.toUpperCase() : pend.pr) : p
    b[f] = ''
    return b
  }
  function buildBoard() {
    flipped = me.you === 'b'
    cells.clear()
    pcs = []
    for (let k = 0; k < 64; k++) {
      const i = flipped ? 63 - k : k, el = document.createElement('button')
      el.type = 'button'
      el.dataset.sq = nameAt(i)
      if (k % 8 === 0) el.dataset.rank = nameAt(i)[1]
      if (k >= 56) el.dataset.file = nameAt(i)[0]
      el.setAttribute('aria-label', nameAt(i))
      cells.set(nameAt(i), el)
    }
    $('board').replaceChildren(...cells.values())
  }
  const glyph = (el, p) => { const g = el.firstChild || el.appendChild(document.createElement('i')); g.innerHTML = CaturPieces.svg(p.toLowerCase()); el.className = `pc ${p === p.toUpperCase() ? 'w' : 'b'} t-${p.toLowerCase()}` }
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  // cocokkan bidak lama dengan posisi baru: yang berpindah meluncur, yang dimakan memudar
  function movePieces(board) {
    const first = !pcs.length, free = new Set(pcs), next = [], need = [], moved = []
    board.forEach((p, i) => {
      if (!p) return
      const same = pcs.find((o) => o.i === i && o.p === p)
      if (same) { free.delete(same); next.push(same) } else need.push({ p, i })
    })
    const dist = (a, b) => Math.hypot((a % 8) - (b % 8), (a >> 3) - (b >> 3))
    for (const n of need) {
      const pick = (test) => [...free].filter(test).sort((a, b) => dist(a.i, n.i) - dist(b.i, n.i))[0]
      const pawn = n.p === n.p.toUpperCase() ? 'P' : 'p'
      let o = pick((x) => x.p === n.p) || (n.i < 8 || n.i > 55 ? pick((x) => x.p === pawn) : null)
      if (o) free.delete(o)
      else {
        o = { el: document.createElement('span') }
        if (!first) o.el.classList.add('new')
        $('board').append(o.el)
      }
      const from = o.i, kind = (o.p || n.p).toLowerCase()
      const promoted = !calm.matches && from !== undefined && o.p && kind === 'p' && n.p.toLowerCase() !== 'p'
      if (o.p !== n.p && !promoted) glyph(o.el, n.p)
      o.p = n.p
      o.i = n.i
      place(o.el, n.i)
      if (from !== undefined && from !== n.i && !calm.matches) {
        const ms = CaturFX.walk(o.el, kind, xy(from), xy(n.i))
        moved.push({ o, from, to: n.i, kind, ms })
        animUntil = Math.max(animUntil, Date.now() + ms + 300)
      }
      if (promoted) {
        const piece = o, hit = from !== n.i ? moved[moved.length - 1].ms : 0
        CaturFX.promote(piece.el, xy(n.i), hit, () => glyph(piece.el, piece.p))
        animUntil = Math.max(animUntil, Date.now() + hit + 1400)
      }
      next.push(o)
    }
    for (const v of free) {
      const enemy = moved.filter((m) => (m.o.p === m.o.p.toUpperCase()) !== (v.p === v.p.toUpperCase()))
      const m = enemy.find((x) => x.to === v.i) || enemy.find((x) => x.kind === 'p' && x.to % 8 === v.i % 8 && Math.abs(x.to - v.i) === 8) // en passant
      if (m) CaturFX.kill(v.el, m.kind, xy(v.i), m.ms - (m.kind === 'n' ? m.ms * .12 : m.ms * .2 / Math.max(1, Math.abs(m.to % 8 - m.from % 8), Math.abs((m.to >> 3) - (m.from >> 3)))))
      else { v.el.classList.add('gone'); setTimeout(() => v.el.remove(), 250) }
    }
    pcs = next
  }
  const canPlay = () => me.you && st.status === 'playing' && st.turn === me.you && !pend && !promo && (st.mode !== 'bot' || Date.now() >= animUntil)
  function drawBoard() {
    if (flipped !== (me.you === 'b')) buildBoard()
    const board = shown()
    const targets = sel ? st.legal.filter((m) => m.startsWith(sel)).map((m) => m.slice(2, 4)) : []
    const last = pend ? [pend.from, pend.to] : st.last || []
    cells.forEach((el, n) => {
      const i = idx(n), p = board[i]
      const cls = [((i % 8) + (i >> 3)) % 2 ? 'd' : 'l']
      if (last.includes(n)) cls.push('last')
      if (!pend && st.check && p === (st.turn === 'w' ? 'K' : 'k')) cls.push('chk')
      if (sel === n) cls.push('sel')
      if (targets.includes(n)) cls.push(p ? 'to cap' : 'to')
      el.className = cls.join(' ')
    })
    movePieces(board)
    const mated = st.status === 'over' && st.check ? (st.turn === 'w' ? 'K' : 'k') : ''
    for (const o of pcs) {
      o.el.classList.toggle('sel', sel === nameAt(o.i))
      o.el.classList.toggle('mated', o.p === mated)
    }
    CaturFX.select(sel && !calm.matches ? xy(idx(sel)) : null, sel && board[idx(sel)].toLowerCase())
  }
  function tap(n) {
    if (!canPlay()) return
    const moves = sel ? st.legal.filter((m) => m.startsWith(sel) && m.slice(2, 4) === n) : []
    if (moves.length) {
      const from = sel
      sel = ''
      if (moves[0].length === 5) { promo = { from, to: n, fen: st.fen }; $('promo').classList.remove('hide') } else return sendMove(from, n)
    } else sel = sel !== n && st.legal.some((m) => m.startsWith(n)) ? n : ''
    drawBoard()
  }
  // ketuk atau seret bidak
  const board = $('board')
  const sqAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('#board button')?.dataset.sq
  board.onpointerdown = (e) => {
    const n = sqAt(e)
    if (!n || e.button || !st || !canPlay()) return
    const own = st.legal.some((m) => m.startsWith(n))
    if (!own || sel === n) return tap(n)
    tap(n)
    const o = pcs.find((x) => x.i === idx(n))
    if (o) drag = { n, o, x: e.clientX, y: e.clientY }
    board.setPointerCapture(e.pointerId)
  }
  board.onpointermove = (e) => {
    if (!drag) return
    const r = board.getBoundingClientRect(), el = drag.o.el
    el.classList.add('drag')
    el.getAnimations().forEach((a) => a.cancel())
    el.style.transform = `translate(${((e.clientX - r.left) / r.width) * 800 - 50}%, ${((e.clientY - r.top) / r.height) * 800 - 50}%)`
  }
  board.onpointerup = board.onpointercancel = (e) => {
    if (!drag) return
    const { n, o } = drag, to = e.type === 'pointerup' && sqAt(e)
    drag = null
    o.el.classList.remove('drag')
    place(o.el, o.i)
    if (to && to !== n) tap(to)
  }
  board.onclick = (e) => { if (e.detail === 0 && e.target.dataset.sq) tap(e.target.dataset.sq) } // keyboard
  function renderChat(force) {
    const box = $('chat'), stick = force || box.scrollHeight - box.scrollTop - box.clientHeight < 40
    const list = [...(st ? st.chat : []), ...outbox], keep = new Set()
    const nodes = list.map((c) => {
      const key = c.cid || c.n + '|' + c.t
      let d = chatNodes.get(key)
      if (!d || keep.has(key)) { d = document.createElement('div'); chatNodes.set(key, d) }
      keep.add(key)
      const mine = outbox.includes(c)
      d.className = !c.n && !mine ? 'sys' : mine ? (c.failed ? 'fail' : 'wait') : ''
      const who = document.createElement('b')
      who.textContent = mine ? 'Kamu: ' : c.n ? c.n + ': ' : ''
      d.replaceChildren(who, c.t + (mine ? (c.failed ? ' (gagal, ketuk untuk ulangi)' : ' 🕓') : ''))
      d.onclick = c.failed ? () => sendChat(c) : null
      return d
    })
    for (const k of chatNodes.keys()) if (!keep.has(k)) chatNodes.delete(k)
    // hanya tambah / buang yang berubah, supaya animasi tidak berulang
    for (const el of [...box.children]) if (!nodes.includes(el)) el.remove()
    nodes.forEach((el, i) => { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null) })
    if (stick) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
  }
  function render() {
    if (!st) return
    if (st.turn !== me.you) { sel = ''; drag = null }
    drawBoard()
    const low = me.you === 'b' ? 'b' : 'w', high = low === 'w' ? 'b' : 'w'
    const label = (s) => `${st.players[s] || (st.invited ? 'Menunggu ' + st.invited : 'Menunggu penantang…')}`
    $('top').textContent = label(high)
    $('bottom').textContent = label(low)
    for (const [id, side] of [['top', high], ['bottom', low]]) $(id).className = `name side-${side}${st.status === 'playing' && st.turn === side ? ' turn' : ''}`
    $('role').textContent = me.you ? `Kamu: ${me.you === 'w' ? 'Putih' : 'Hitam'}` : 'Menonton'
    $('status').textContent = st.status === 'over' ? st.result.text : st.status === 'waiting' ? 'Menunggu penantang…'
      : (me.you ? (st.turn === me.you ? 'Giliranmu' : 'Giliran lawan') : `Giliran ${st.turn === 'w' ? 'putih' : 'hitam'}`) + (st.check ? ' — SKAK!' : '')
    const playing = st.status === 'playing'
    $('join').classList.toggle('hide', !me.canJoin)
    $('resign').classList.toggle('hide', !me.you || st.status === 'over')
    $('resign').textContent = playing ? 'Menyerah' : 'Batalkan ruang'
    $('draw').classList.toggle('hide', !me.you || !playing || st.mode === 'bot')
    $('draw').textContent = st.draw && st.draw !== me.you ? 'Terima seri' : st.draw ? 'Menunggu jawaban…' : 'Tawarkan seri'
    $('login').classList.toggle('hide', me.loggedIn || st.status === 'over')
    $('say').classList.toggle('hide', !me.you || st.status === 'over')
    ending()
    renderChat()
    $('moves').textContent = st.moves.join('  ') || '—'
  }
  $('promo').onclick = (e) => {
    const p = e.target.dataset.p
    if (!p || !promo) return
    const { from, to } = promo
    hidePromo()
    sendMove(from, to, p)
  }
  $('join').onclick = () => { $('status').textContent = 'Bergabung…'; send({ type: 'join' }) }
  $('draw').onclick = () => { $('status').textContent = 'Mengirim…'; send({ type: 'draw' }) }
  let armed = 0
  $('resign').onclick = () => {
    if (Date.now() - armed < 4000) return send({ type: 'resign' })
    armed = Date.now()
    $('resign').textContent = 'Tekan lagi untuk yakin'
  }
  $('say').onsubmit = (e) => {
    e.preventDefault()
    const text = $('msg').value.trim()
    if (text) { const m = { cid: newId(), t: text }; outbox.push(m); sendChat(m) }
    $('msg').value = ''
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
