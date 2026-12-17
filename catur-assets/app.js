(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
  let pend = null, outbox = [], lastChange = Date.now(), drag = null
  const cells = new Map(), chatNodes = new Map()
  let pcs = [], flipped = null
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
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
    const j = await api(`/api/chess?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}`)
    if (mine !== run) return
    if (j.ok) {
      const changed = !j.same || me.you !== j.you || me.canJoin !== j.canJoin || me.loggedIn !== j.loggedIn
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
      over = st && st.status === 'over'
    } else {
      $('status').textContent = j.error
      if (j.code === 'gone') { $('role').textContent = ''; return }
    }
    if (!over && !document.hidden) timer = setTimeout(poll, delay())
  }
  // cepat saat ramai / menunggu jawaban, santai saat sepi (hemat kuota server)
  const delay = () => (pend || outbox.some((m) => !m.failed) ? 300 : Date.now() - lastChange < 30000 ? 600 : st && st.status === 'playing' ? 1200 : 2000)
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
      el.setAttribute('aria-label', nameAt(i))
      cells.set(nameAt(i), el)
    }
    $('board').replaceChildren(...cells.values())
  }
  const glyph = (el, p) => { const g = el.firstChild || el.appendChild(document.createElement('i')); g.textContent = GLYPH[p.toLowerCase()] + '\uFE0E'; el.className = `pc ${p === p.toUpperCase() ? 'w' : 'b'} t-${p.toLowerCase()}` }
  // ===== animasi bidak =====
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const DUR = { p: 420, n: 680, b: 480, r: 520, q: 700, k: 760 }
  const at = (i, dy = 0) => { const [x, y] = xy(i); return `translate(${x * 100}%, ${y * 100 + dy}%)` }
  const mix = (a, b, t, lift = 0) => { const [x, y] = xy(a), [u, v] = xy(b); return `translate(${(x + (u - x) * t) * 100}%, ${(y + (v - y) * t - lift) * 100}%)` }
  // efek sekali jalan di satu petak
  function fx(cls, i, ms, delay = 0, text = '', vars = {}) {
    setTimeout(() => {
      const d = document.createElement('span')
      d.className = 'fx ' + cls
      d.textContent = text
      d.style.transform = at(i)
      const c = document.createElement('u')
      for (const k in vars) c.style.setProperty(k, vars[k])
      c.textContent = text
      d.textContent = ''
      d.append(c)
      $('board').append(d)
      setTimeout(() => d.remove(), ms)
    }, delay)
  }
  const burst = (i, n, color, delay, ch = '') => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * .5, r = 60 + Math.random() * 70
      fx('bit', i, 700, delay, ch, { '--x': Math.cos(a) * r + '%', '--y': Math.sin(a) * r + '%', '--c': color })
    }
  }
  const shake = (delay, power) => setTimeout(() => $('board').animate(
    [0, 1, -1, .6, -.4, 0].map((v) => ({ translate: `${v * power}px ${-v * power * .6}px` })), { duration: 340 }), delay)
  // cara berjalan tiap bidak
  function walk(el, kind, a, b) {
    const ms = DUR[kind], g = el.firstChild
    const go = (frames, easing = 'ease-in-out') => el.animate(frames.map(([transform, offset]) => ({ transform, offset })), { duration: ms, easing })
    const act = (frames) => g.animate(frames.map((transform) => ({ transform })), { duration: ms })
    el.classList.add('moving')
    setTimeout(() => el.classList.remove('moving'), ms)
    if (kind === 'p') { // baris-berbaris: dua lompatan kecil
      go([[at(a), 0], [mix(a, b, .25, .28), .25], [mix(a, b, .5), .5], [mix(a, b, .75, .28), .75], [at(b), 1]], 'linear')
      act(['none', 'rotate(-14deg)', 'scale(1.15,.82)', 'rotate(14deg)', 'none'])
    } else if (kind === 'n') { // lompat tinggi mengikuti huruf L
      const df = (b % 8) - (a % 8), dr = (b >> 3) - (a >> 3)
      const corner = Math.abs(df) > Math.abs(dr) ? (a >> 3) * 8 + (b % 8) : (b >> 3) * 8 + (a % 8)
      go([[at(a), 0], [mix(a, corner, .6, .7), .3], [mix(corner, b, 0, 1.1), .55], [mix(corner, b, .7, .6), .78], [at(b), 1]])
      act(['scale(1.2,.75)', 'rotate(-30deg) scale(1.35)', 'rotate(200deg) scale(1.6)', 'rotate(360deg) scale(1.3)', 'rotate(360deg)'])
      fx('ring', b, 500, ms - 40, '', { '--c': '#d6c3a1' })
    } else if (kind === 'b') { // meluncur miring dengan bayangan
      const lean = xy(b)[0] > xy(a)[0] ? 28 : -28
      go([[at(a), 0], [at(b), 1]], 'cubic-bezier(.7,0,.2,1)')
      act(['none', `rotate(${lean}deg) scale(.85,1.2)`, `rotate(${-lean / 3}deg)`, 'none'])
      for (let k = 1; k < 5; k++) fx('ghost', a, 450, k * 55, g.textContent, { '--x': (xy(b)[0] - xy(a)[0]) * k * 20 + '%', '--y': (xy(b)[1] - xy(a)[1]) * k * 20 + '%' })
    } else if (kind === 'r') { // ancang-ancang lalu menyeruduk
      go([[at(a), 0], [mix(a, b, -.12), .35], [mix(a, b, 1.08), .75], [at(b), 1]])
      act(['none', 'scale(1.2,.8)', 'scale(.9,1.15)', 'scale(1.35,.7)', 'none'])
      shake(ms * .75, 4)
      fx('ring', b, 500, ms * .75, '', { '--c': '#8b6b4a' })
    } else if (kind === 'q') { // melayang berputar dengan percikan
      go([[at(a), 0], [mix(a, b, 0, .45), .2], [mix(a, b, .8, .45), .7], [at(b), 1]])
      act(['none', 'rotateY(360deg) scale(1.4)', 'rotateY(720deg) scale(1.4)', 'rotateY(1080deg)'])
      for (let k = 0; k <= 6; k++) fx('bit', k < 3 ? a : b, 600, k * 90, '✦', { '--x': (Math.random() - .5) * 120 + '%', '--y': (Math.random() - .5) * 120 + '%', '--c': '#e9a8ff' })
    } else { // raja: langkah agung
      go([[at(a), 0], [mix(a, b, .35, .15), .35], [mix(a, b, .65, .15), .65], [at(b), 1]])
      act(['none', 'scale(1.45) rotate(-8deg)', 'scale(1.45) rotate(8deg)', 'scale(.95)', 'none'])
      fx('ring', a, 600, 0, '', { '--c': '#ffd45e' })
      fx('ring', b, 600, ms - 100, '', { '--c': '#ffd45e' })
    }
    return ms
  }
  // cara membunuh, sesuai bidak penyerang; korban menunggu sampai dihantam
  function kill(victim, kind, i, hit) {
    const g = victim.el.firstChild
    const die = (frames, ms = 520) => g.animate(frames, { duration: ms, delay: hit, fill: 'forwards', easing: 'ease-in' })
    victim.el.classList.add('dying')
    if (kind === 'p') { // tebasan pedang
      fx('slash', i, 420, hit)
      die([{ transform: 'none' }, { transform: 'translate(25%,10%) rotate(35deg)' }, { transform: 'translate(-10%,60%) rotate(-90deg) scale(.5)', opacity: 0 }])
      burst(i, 7, '#e53e3e', hit)
    } else if (kind === 'n') { // diinjak sampai gepeng
      die([{ transform: 'none' }, { transform: 'translateY(35%) scale(1.7,.15)', offset: .3 }, { transform: 'translateY(35%) scale(1.8,.1)', opacity: 0 }], 650)
      fx('ring', i, 500, hit, '', { '--c': '#fff' })
      burst(i, 8, '#c9b08a', hit)
      shake(hit, 6)
    } else if (kind === 'b') { // diangkat pilar cahaya
      fx('beam', i, 750, Math.max(0, hit - 120))
      die([{ transform: 'none' }, { transform: 'translateY(-40%)', filter: 'brightness(3)' }, { transform: 'translateY(-160%) scale(.3,1.6)', opacity: 0, filter: 'brightness(4)' }], 700)
    } else if (kind === 'r') { // dihantam sampai terpental
      die([{ transform: 'none' }, { transform: 'translate(120%,-180%) rotate(400deg) scale(1.3)', offset: .6 }, { transform: 'translate(260%,-120%) rotate(800deg) scale(.2)', opacity: 0 }], 750)
      fx('boom', i, 450, hit)
      shake(hit, 10)
    } else if (kind === 'q') { // meledak
      die([{ transform: 'none' }, { transform: 'scale(1.9)', filter: 'brightness(3)' }, { transform: 'scale(0) rotate(180deg)', opacity: 0 }], 450)
      fx('boom magic', i, 550, hit)
      burst(i, 14, '#c86bff', hit, '✦')
      shake(hit, 7)
    } else { // raja: titah mahkota
      fx('crown', i, 900, Math.max(0, hit - 200), '♛')
      die([{ transform: 'none' }, { transform: 'translateY(20%) rotate(75deg)' }, { transform: 'translateY(45%) rotate(90deg) scale(.2)', opacity: 0 }], 800)
      burst(i, 10, '#ffd45e', hit + 100, '✦')
    }
    setTimeout(() => victim.el.remove(), hit + 850)
  }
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
      if (o.p !== n.p) glyph(o.el, n.p)
      o.p = n.p
      o.i = n.i
      place(o.el, n.i)
      if (from !== undefined && from !== n.i && !calm.matches) moved.push({ o, from, to: n.i, kind, ms: walk(o.el, kind, from, n.i) })
      next.push(o)
    }
    for (const v of free) {
      const enemy = moved.filter((m) => (m.o.p === m.o.p.toUpperCase()) !== (v.p === v.p.toUpperCase()))
      const m = enemy.find((x) => x.to === v.i) || enemy.find((x) => x.kind === 'p' && x.to % 8 === v.i % 8 && Math.abs(x.to - v.i) === 8) // en passant
      if (m) kill(v, m.kind, v.i, m.ms * .8)
      else { v.el.classList.add('gone'); setTimeout(() => v.el.remove(), 250) }
    }
    pcs = next
  }
  const canPlay = () => me.you && st.status === 'playing' && st.turn === me.you && !pend && !promo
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
    const label = (s) => `${s === 'w' ? '⚪' : '⚫'} ${st.players[s] || (st.invited ? 'Menunggu ' + st.invited : 'Menunggu penantang…')}`
    $('top').textContent = label(high)
    $('bottom').textContent = label(low)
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
