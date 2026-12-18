(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  const COLORS = window.MPBoard.COLORS
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  let pulled = 0, opened = 0, auto = 0, st = null, me = { you: null, loggedIn: false, canJoin: false }, ticket = '', timer = null, closer = null
  let run = 0, over = false, done = false, finale = false, seen = null, pend = '', built = false, armed = 0
  
  async function api(url, body) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
      return await r.json()
    } catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  const ICO = {
    up: '<svg viewBox="0 0 64 64"><circle cx="32" cy="34" r="22" fill="#f5c542" stroke="#8a5a00" stroke-width="3"/><circle cx="32" cy="34" r="16" fill="none" stroke="#c98f0a" stroke-width="2"/><path d="M32 20v28M38 26c-2-3-10-3-10 2s12 3 12 8-9 6-12 2" fill="none" stroke="#8a5a00" stroke-width="3.4" stroke-linecap="round"/><path d="M32 2l9 10H23z" fill="#1fa34a" stroke="#0d5a28" stroke-width="2"/></svg>',
    down: '<svg viewBox="0 0 64 64"><circle cx="32" cy="30" r="22" fill="#f5c542" stroke="#8a5a00" stroke-width="3"/><circle cx="32" cy="30" r="16" fill="none" stroke="#c98f0a" stroke-width="2"/><path d="M32 16v28M38 22c-2-3-10-3-10 2s12 3 12 8-9 6-12 2" fill="none" stroke="#8a5a00" stroke-width="3.4" stroke-linecap="round"/><path d="M32 62l9-10H23z" fill="#e0242c" stroke="#7a0d12" stroke-width="2"/></svg>',
    gift: '<svg viewBox="0 0 64 64"><rect x="8" y="26" width="48" height="32" rx="3" fill="#d6338a" stroke="#6a1048" stroke-width="3"/><rect x="5" y="18" width="54" height="12" rx="3" fill="#f06ab4" stroke="#6a1048" stroke-width="3"/><path d="M32 18v40" stroke="#ffd45e" stroke-width="7"/><path d="M32 18c-8-12-20-6-12 0zM32 18c8-12 20-6 12 0z" fill="#ffd45e" stroke="#8a5a00" stroke-width="2.5"/></svg>'
  }
  const B = window.MPBoard
  let busy = false
  const queue = []
  function sync() {
    const ev = st.event
    if (seen === null) { seen = ev ? ev.seq : 0; if (ev?.dice) B.face(ev.dice) }
    else if (ev && ev.seq !== seen) { seen = ev.seq; queue.push(ev) }
    B.update(st, me.you, busy || queue.length > 0)
    if (queue.length) play()
  }
  async function play() {
    if (busy) return
    busy = true
    while (queue.length) {
      const ev = queue.shift()
      $('status').textContent = ev.dice ? `${st.players[ev.player]?.name} melempar dadu…` : ev.text
      await B.play(ev)
    }
    busy = false
    render()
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
    if (!built) { built = true; B.build($('field'), st.tiles, (at) => send('build', { at })) }
    const you = me.you, playing = st.status === 'playing', ended = st.status === 'over'
    const alive = you !== null && !st.players[you]?.out
    sync()
    $('players').replaceChildren(...st.players.map((p, i) => {
      const d = document.createElement('span'), dot = document.createElement('i')
      d.className = 'chip' + (playing && st.turn === i ? ' turn' : '') + (p.out ? ' out' : '')
      dot.style.background = COLORS[i]
      d.append(dot, `${p.name}${you === i ? ' (kamu)' : ''} · ${busy ? '…' : '$' + p.money}${p.jail ? ' (penjara)' : ''}`)
      return d
    }))
    const buying = playing && st.turn === you && st.phase === 'buy' && !busy
    for (const k of ['buy', 'skip']) { $(k).classList.toggle('hide', !buying); $(k).disabled = !!pend }
    if (buying) $('buy').textContent = `Beli ${st.tiles[st.players[you].pos][1]} $${st.tiles[st.players[you].pos][2]}`
    const mine = playing && st.turn === you && !busy, c = !busy && playing && st.card
    const seq = c ? st.event.seq : 0, show = !!c && (!mine || opened === seq)
    $('card').classList.toggle('hide', !show)
    $('card').style.pointerEvents = mine ? '' : 'none'
    B.ask(c && mine && !show ? c.deck : null, () => {
      opened = seq; MPSfx.rung(7); render()
    })
    if (c) {
      $('cdeck').textContent = c.deck; $('cpic').innerHTML = ICO[c.money > 0 ? 'up' : c.money < 0 ? 'down' : 'gift']
      $('ctext').textContent = c.text; if (c.money) { const m = document.createElement('span'); m.className = 'amt ' + (c.money > 0 ? 'pos' : 'neg'); m.textContent = `${c.money > 0 ? '+' : '-'}$${Math.abs(c.money)}`; $('ctext').append(m) }
      $('card').dataset.deck = c.deck === 'Kesempatan' ? 'chance' : 'chest'
      $('flip').classList.toggle('open', auto === seq)
      $('use').classList.toggle('hide', !mine || auto !== seq); $('use').disabled = !!pend
      if (show && pulled !== seq) {
        pulled = seq
        const box = $('card').firstElementChild, to = box.getBoundingClientRect()
        const from = document.querySelector('.deck.' + $('card').dataset.deck).getBoundingClientRect()
        const x = from.x + from.width / 2 - to.x - to.width / 2, y = from.y + from.height / 2 - to.y - to.height / 2
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) box.animate([{ transform: `translate(${x}px, ${y}px) rotate(45deg) scale(.3)` }, { transform: `translate(${x + 90}px, ${y}px) rotate(8deg) scale(.42)`, offset: .4 }, { transform: 'none' }], { duration: 950, easing: 'cubic-bezier(.2,.8,.3,1)' })
        setTimeout(() => { auto = seq; render() }, 1000)
      }
      if (mine && !show) $('status').textContent = `Ketuk kartu ${c.deck} yang berkedip di papan`
    }
    const p = st.players[you]
    $('bail').classList.toggle('hide', !(mine && st.phase === 'roll' && p?.jail && (p.free || p.money >= 50)))
    $('bail').textContent = p?.free ? 'Pakai kartu bebas penjara' : 'Bayar $50, bebas'
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    if (!busy) $('status').textContent = ended ? st.result.text
      : !playing ? `Menunggu pemain (${st.players.length}/${st.max})${st.invited ? ' — mengundang ' + st.invited : ''}`
      : (st.turn === you ? 'Giliranmu! ' : `Giliran ${st.players[st.turn].name}. `) + (st.event?.text || '') + ` · Putaran ${Math.min(st.round, st.maxRound)}/${st.maxRound}`
    $('roll').classList.toggle('hide', !playing || st.turn !== you || st.phase !== 'roll' || busy)
    $('roll').disabled = !!pend
    $('join').classList.toggle('hide', !me.canJoin)
    $('start').classList.toggle('hide', !(st.status === 'waiting' && you === 0 && st.players.length > 1))
    $('resign').classList.toggle('hide', !alive || ended)
    $('resign').textContent = playing ? 'Menyerah' : you === 0 ? 'Batalkan ruang' : 'Keluar'
    $('login').classList.toggle('hide', me.loggedIn || ended)
    $('say').classList.toggle('hide', you === null || ended)
    if (!busy) { renderChat(); ending() }
  }
  function ending() {
    if (finale || st.status !== 'over') return
    finale = true
    const w = st.result.winner, kind = w === null ? 'draw' : me.you !== null && me.you !== w ? 'lose' : 'win'
    const title = w === null ? 'Permainan berakhir' : me.you === null ? 'Kita punya pemenang' : me.you === w ? 'Kamu menang!' : 'Kamu kalah'
    setTimeout(() => { if (done) return; if (kind === 'lose') MPSfx.lose(); else { MPSfx.win(); B.confetti() } CaturEnd.show({ kind, title, name: w === null ? '' : 'Pemenang: ' + st.result.name, reason: st.result.text, button: 'Lihat papan' }) }, 2500)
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
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=${guest}`)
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
    if (!over && !document.hidden) timer = setTimeout(poll, pend ? 350 : j.wait || 1500)
  }
  async function send(type, extra) {
    const cid = newId()
    if (type !== 'chat') {
      pend = cid
      setTimeout(() => { if (pend === cid) { pend = ''; render(); $('status').textContent = 'Belum diterima bot. Coba lagi.' } }, 10000)
    }
    const j = await api('/api/game?a=act', { id: room, type, cid, ...extra })
    if (!j.ok) { if (pend === cid) pend = ''; render(); $('status').textContent = j.error } else poll()
    return j.ok
  }
  const muteIcon = () => { $('mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z"/><path d="${MPSfx.muted ? 'M16 9l6 6m0-6l-6 6' : 'M16 8q4 4 0 8'}" fill="none" stroke="currentColor" stroke-width="2"/></svg>` }
  $('mute').onclick = () => { MPSfx.toggle(); muteIcon() }
  muteIcon()
  $('roll').onclick = () => { if (!pend) { send('roll'); $('roll').disabled = true } }
  $('buy').onclick = () => { if (!pend) send('buy') }
  $('use').onclick = () => { if (!pend) { send('roll'); $('use').disabled = true } }
  $('bail').onclick = () => { if (!pend) send('draw') }
  $('skip').onclick = () => { if (!pend) send('skip') }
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
