(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  const COLORS = window.UTBoard.COLORS
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  let st = null, me = { you: null, loggedIn: false, canJoin: false }, ticket = '', timer = null, closer = null
  let run = 0, over = false, done = false, finale = false, seen = null, pend = '', built = false, armed = 0
  
  async function api(url, body) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
      return await r.json()
    } catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  const B = window.UTBoard
  let busy = false
  const queue = []
  function sync() {
    const ev = st.event
    st.players.forEach((p, i) => B.setOut(i, p.out))
    for (let i = st.players.length; i < 4; i++) B.setOut(i, true)
    if (seen === null) { // baru membuka halaman: langsung di posisi terakhir
      seen = ev ? ev.seq : 0
      if (ev) B.face(ev.dice)
      st.players.forEach((p, i) => B.place(i, p.pos))
      B.settle()
    } else if (ev && ev.seq !== seen) {
      seen = ev.seq
      queue.push(ev)
      play()
    } else if (!busy) {
      st.players.forEach((p, i) => B.place(i, p.pos))
      B.settle()
    }
  }
  // animasi diputar berurutan; lemparan baru menunggu yang sebelumnya selesai
  async function play() {
    if (busy) return
    busy = true
    render()
    while (queue.length) {
      const ev = queue.shift()
      $('status').textContent = `${st.players[ev.player]?.name || 'Pemain'} melempar dadu…`
      await B.throwDie(ev.dice)
      $('status').textContent = ev.text
      await B.move(ev.player, ev.path, ev.dice, st.jumps)
    }
    busy = false
    st.players.forEach((p, i) => B.place(i, p.pos))
    B.settle()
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
    if (!built) { built = true; B.build($('field'), $('die'), st.jumps) }
    sync()
    const you = me.you, playing = st.status === 'playing', ended = st.status === 'over'
    const alive = you !== null && !st.players[you]?.out
    $('players').replaceChildren(...st.players.map((p, i) => {
      const d = document.createElement('span'), dot = document.createElement('i')
      d.className = 'chip' + (playing && st.turn === i ? ' turn' : '') + (p.out ? ' out' : '')
      dot.style.background = COLORS[i]
      d.append(dot, `${p.name}${you === i ? ' (kamu)' : ''} · ${busy ? '…' : p.pos || 'start'}`)
      return d
    }))
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    if (!busy) $('status').textContent = ended ? st.result.text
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
    if (!busy) { renderChat(); ending() }
  }
  function ending() {
    if (finale || st.status !== 'over') return
    finale = true
    const w = st.result.winner, kind = w === null ? 'draw' : me.you !== null && me.you !== w ? 'lose' : 'win'
    const title = w === null ? 'Permainan berakhir' : me.you === null ? 'Kita punya pemenang' : me.you === w ? 'Kamu menang!' : 'Kamu kalah'
    setTimeout(() => { if (done) return; if (kind === 'lose') UTSfx.lose(); else { UTSfx.win(); B.confetti() } CaturEnd.show({ kind, title, name: w === null ? '' : 'Pemenang: ' + st.result.name, reason: st.result.text, button: 'Lihat papan' }) }, 900)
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
    if (!over && !document.hidden) timer = setTimeout(poll, pend ? 350 : j.wait || 1500)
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
  const muteIcon = () => { $('mute').textContent = UTSfx.muted ? '🔇' : '🔊' }
  $('mute').onclick = () => { UTSfx.toggle(); muteIcon() }
  muteIcon()
  $('roll').onclick = () => { if (pend) return; $('roll').disabled = true; if (!busy) $('status').textContent = 'Melempar dadu…'; send('roll') }
  const guard = (btn, fn) => async () => { if (btn.disabled) return; btn.disabled = true; try { await fn() } finally { btn.disabled = false } }
  $('join').onclick = guard($('join'), () => { $('status').textContent = 'Bergabung…'; return send('join') })
  $('start').onclick = guard($('start'), () => send('start'))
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
