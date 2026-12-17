(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
  let st = null, me = { you: null, loggedIn: false, canJoin: false }, sel = '', pending = '', promo = null, ticket = '', timer = null, run = 0, over = false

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
      if (j.state) { st = j.state; pending = ''; promo = null; $('promo').classList.add('hide') }
      if (changed) render()
      over = st && st.status === 'over'
    } else {
      $('status').textContent = j.error
      if (j.code === 'gone') { $('role').textContent = ''; return }
    }
    if (!over && !document.hidden) timer = setTimeout(poll, st && st.status === 'playing' ? 1500 : 3500)
  }
  async function act(body) {
    const j = await api('/api/chess?a=act', { id: room, ...body })
    if (!j.ok) { pending = ''; render(); $('status').textContent = j.error } else {
      setTimeout(poll, 800)
      // kalau bot tidak menerima langkah (mis. jaringan), papan jangan terkunci
      if (body.type === 'move') { const n = pending; setTimeout(() => { if (pending && pending === n) { pending = ''; render() } }, 8000) }
    }
  }
  function pieces(fen) {
    const out = []
    for (const c of fen.split(' ')[0].replace(/\//g, '')) { if (/\d/.test(c)) for (let i = 0; i < +c; i++) out.push(''); else out.push(c) }
    return out
  }
  const nameAt = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3))
  function drawBoard() {
    const board = pieces(st.fen), flip = me.you === 'b'
    const targets = sel ? st.legal.filter((m) => m.startsWith(sel)).map((m) => m.slice(2, 4)) : []
    const cells = []
    for (let k = 0; k < 64; k++) {
      const i = flip ? 63 - k : k, n = nameAt(i), p = board[i], el = document.createElement('button')
      el.type = 'button'
      el.dataset.sq = n
      el.setAttribute('aria-label', n)
      el.textContent = p ? GLYPH[p.toLowerCase()] + '\uFE0E' : ''
      const cls = [((i % 8) + (i >> 3)) % 2 ? 'd' : 'l', p ? (p === p.toUpperCase() ? 'w' : 'b') : '']
      if (st.last && st.last.includes(n)) cls.push('last')
      if (st.check && p === (st.turn === 'w' ? 'K' : 'k')) cls.push('chk')
      if (sel === n || pending === n) cls.push('sel')
      if (targets.includes(n)) cls.push('to')
      el.className = cls.join(' ')
      el.onclick = () => tap(n)
      cells.push(el)
    }
    $('board').replaceChildren(...cells)
  }
  function tap(n) {
    if (!me.you || st.status !== 'playing' || st.turn !== me.you || pending) return
    const moves = sel ? st.legal.filter((m) => m.startsWith(sel) && m.slice(2, 4) === n) : []
    if (moves.length) {
      const from = sel
      sel = ''
      if (moves[0].length === 5) { promo = { from, to: n }; $('promo').classList.remove('hide') } else { pending = n; act({ type: 'move', from, to: n }) }
    } else sel = st.legal.some((m) => m.startsWith(n)) ? n : ''
    drawBoard()
  }
  function render() {
    if (!st) return
    if (st.turn !== me.you) sel = ''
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
    const box = $('chat'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40
    box.replaceChildren(...st.chat.map((c) => {
      const d = document.createElement('div')
      if (!c.n) { d.className = 'sys'; d.textContent = c.t; return d }
      const who = document.createElement('b')
      who.textContent = c.n + ': '
      d.append(who, c.t)
      return d
    }))
    if (stick) box.scrollTop = box.scrollHeight
    $('moves').textContent = st.moves.join('  ') || '—'
  }
  $('promo').onclick = (e) => {
    const p = e.target.dataset.p
    if (!p || !promo) return
    pending = promo.to
    act({ type: 'move', ...promo, promo: p })
    promo = null
    $('promo').classList.add('hide')
  }
  $('join').onclick = () => act({ type: 'join' })
  $('draw').onclick = () => act({ type: 'draw' })
  let armed = 0
  $('resign').onclick = () => {
    if (Date.now() - armed < 4000) return act({ type: 'resign' })
    armed = Date.now()
    $('resign').textContent = 'Tekan lagi untuk yakin'
  }
  $('say').onsubmit = (e) => {
    e.preventDefault()
    const text = $('msg').value.trim()
    if (text) act({ type: 'chat', text })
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
