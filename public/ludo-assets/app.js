(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const room = location.pathname.split('/').filter(Boolean).pop()
  const B = window.LudoBoard, FX = window.LudoFX, SFX = window.LudoSfx, D = window.LudoDice
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  let st = null, me = { you: null, loggedIn: false, canJoin: false }, ticket = '', timer = null, closer = null
  let run = 0, over = false, done = false, finale = false, seat = null, seen = null, pend = '', built = false, armed = 0, ping = ''
  let busy = false, shown = -1
  const queue = []

  async function api(url, body) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
      return await r.json()
    } catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  const colorOf = (p) => B.PAL[B.colorOf(p)]
  const homeCount = (p) => p.pw.filter((x) => x === 56).length

  // ---------- memutar event dari server (lempar dadu, langkah bidak, dimakan) ----------
  function sync() {
    if (seen === null) { // baru membuka halaman: langsung di posisi terakhir
      seen = st.seq
      B.snap(st.players, st.col)
      const last = [...st.ev].reverse().find((e) => e.k === 'roll')
      D.face(last ? last.dice : 1)
      return
    }
    const fresh = st.ev.filter((e) => e.seq > seen)
    if (!fresh.length) { if (!busy) B.snap(st.players, st.col); return }
    if (st.seq - seen > st.ev.length) { // ketinggalan terlalu jauh: tidak usah diputar ulang
      seen = st.seq
      if (!busy) B.snap(st.players, st.col)
      return
    }
    seen = st.seq
    queue.push(...fresh)
    play()
  }
  async function play() {
    if (busy) return
    busy = true
    B.highlight(null)
    render()
    while (queue.length) await show(queue.shift())
    busy = false; shown = -1
    B.snap(st.players, st.col)
    render()
  }
  const shake = () => { const f = $('field'); f.classList.remove('quake'); void f.offsetWidth; f.classList.add('quake'); setTimeout(() => f.classList.remove('quake'), 400) }
  async function show(ev) {
    if (ev.k === 'out') return
    const who = st.players[ev.p]?.name || 'Pemain', col = colorOf(ev.p)
    shown = ev.p; B.setTurn(ev.p); D.tint(col); markTurn()
    if (ev.k === 'roll') {
      $('status').textContent = `${who} melempar dadu…`
      await D.throw(ev.dice, { shake: () => SFX.shake(), land: (p) => SFX.land(p), bounce: () => SFX.bounce() })
      $('status').textContent = ev.text
      if (ev.dice === 6) {
        SFX.six()
        const r = $('dice').getBoundingClientRect(); FX.text(r.left + r.width / 2, r.top + 8, 'ENAM!', '#ffd45e', 0, 24); FX.sparks(r.left + r.width / 2, r.top + r.height / 2, '#ffd45e', 12, 70)
      }
      if (ev.skip) { SFX.skip(); await wait(750) } else await wait(ev.legal.length > 1 ? 200 : 320)
      return
    }
    if (ev.k !== 'move') return
    $('status').textContent = ev.text
    const at = (o) => B.page(o.x, o.y)
    await B.move(ev.p, ev.pawn, ev.from, ev.to, {
      step(pos, o, last) {
        const [x, y] = at(o)
        if (pos === 0 && ev.from < 0) { SFX.exit(); FX.beam(x, y + 10, col); FX.ring(x, y, col, 54) } else SFX.step(pos)
        if (last && !(pos === 0 && ev.from < 0)) FX.puff(x, y + 12)
      }
    })
    if (ev.to === 56) {
      const [x, y] = B.page(...B.pawnAt(ev.p, ev.pawn))
      SFX.home(); FX.stars(x, y, col); FX.text(x, y - 18, 'RUMAH!', '#ffe27a', 120, 22)
    }
    if (ev.caps && ev.caps.length) {
      const [x, y] = B.page(...B.pawnAt(ev.p, ev.pawn))
      SFX.capture(); shake(); FX.smash(x, y, col); FX.text(x, y - 26, 'MAKAN!', '#ff8a6b', 80, 26)
      if (navigator.vibrate) try { navigator.vibrate(40) } catch {}
      await Promise.all(ev.caps.map((cp, i) => (async () => {
        await wait(120 + i * 90)
        const [vx, vy] = B.page(...B.pawnAt(cp.p, cp.pawn)), vc = colorOf(cp.p)
        FX.sparks(vx, vy, vc, 10, 80)
        SFX.fly()
        await B.sendHome(cp.p, cp.pawn, { land() { const [lx, ly] = B.page(...B.pawnAt(cp.p, cp.pawn)); SFX.land(.5); FX.puff(lx, ly + 10, 4) } })
      })()))
    }
    await wait(ev.extra ? 140 : 260)
  }

  // ---------- tampilan ----------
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
      d.append(who, ...(c.n ? [c.t] : GIcon.sys(c.t)))
      return d
    }))
    if (stick) box.scrollTop = box.scrollHeight
  }
  const markTurn = () => document.querySelectorAll('#players .chip').forEach((el, i) => el.classList.toggle('turn', st.status === 'playing' && i === shown))
  function render() {
    if (!st) return
    if (!built) { built = true; B.init($('lboard')); D.build($('dice')) }
    sync()
    const you = me.you, playing = st.status === 'playing', ended = st.status === 'over'
    const alive = you !== null && !st.players[you]?.out
    $('players').replaceChildren(...st.players.map((p, i) => {
      const d = document.createElement('span'), dot = document.createElement('i'), n = document.createElement('em')
      d.className = 'chip' + (playing && (busy && shown >= 0 ? shown : st.turn) === i ? ' turn' : '') + (p.out ? ' out' : '')
      dot.style.background = B.PAL[st.col[i]]
      n.textContent = playing || ended ? `${homeCount(p)}/4` : ''
      d.append(dot, `${p.name}${you === i ? ' (kamu)' : ''}`, n)
      return d
    }))
    const mine = you !== null ? B.NAMES[st.col[you]] : ''
    $('role').textContent = you === null ? 'Menonton' : `Kamu ${mine.toLowerCase()}`
    const myTurn = playing && st.turn === you && !busy
    const canRoll = myTurn && st.phase === 'roll' && !pend, choose = myTurn && st.phase === 'move' && !pend
    if (!busy) {
      B.setTurn(playing ? st.turn : -1)
      D.tint(colorOf(playing ? st.turn : 0))
      B.highlight(choose ? you : null, choose ? st.legal : null)
      B.cursor(false)
      $('status').textContent = ended ? st.result.text
        : !playing ? `Menunggu pemain (${st.players.length}/${st.max})${st.invited ? ' — mengundang ' + st.invited : ''}`
        : myTurn ? (st.phase === 'move' ? 'Pilih bidak yang mau dijalankan.' : 'Giliranmu! Lempar dadu.')
        : `Giliran ${st.players[st.turn].name}.`
    }
    $('tray').classList.toggle('myturn', myTurn)
    $('tray').classList.toggle('canroll', canRoll)
    $('hint').textContent = canRoll ? 'Ketuk dadu untuk melempar' : choose ? 'Ketuk bidak yang bersinar' : ''
    $('roll').classList.toggle('hide', !canRoll)
    $('join').classList.toggle('hide', !me.canJoin)
    $('start').classList.toggle('hide', !(st.status === 'waiting' && you === 0 && st.players.length > 1))
    $('resign').classList.toggle('hide', !alive || ended)
    $('resign').textContent = playing ? 'Menyerah' : you === 0 ? 'Batalkan ruang' : 'Keluar'
    $('login').classList.toggle('hide', me.loggedIn || ended)
    $('say').classList.toggle('hide', you === null || ended)
    const sig = playing && myTurn ? `${st.seq}:${st.turn}:${st.phase}` : ''
    if (sig && sig !== ping) { ping = sig; if (seen !== null) SFX.turn() }
    if (!sig) ping = ''
    if (!busy) { renderChat(); ending() }
  }
  function ending() { // layar akhir: satu sumber hasil (verdict) untuk animasi, suara, dan tulisan
    if (finale || st.status !== 'over') return
    finale = true
    const v = CaturEnd.verdict({ result: st.result, you: seat, names: st.players.map((p) => p.name) }), k = v.kind
    $('field').classList.add(k === 'lose' ? 'lost' : v.place === 1 && k !== 'draw' ? 'won' : 'x')
    setTimeout(() => {
      if (done) return
      if (k === 'lose') SFX.lose(); else { SFX.win(); if (v.place === 1 && k !== 'draw') FX.confetti(B.PAL.concat(['#f3ecd2', '#ffd45e'])) }
      CaturEnd.show({ ...v, reason: st.result.text, button: 'Lihat papan' })
    }, 900)
  }
  function closed(j) {
    over = done = true
    document.querySelector('main').classList.add('hide')
    const n = j.note
    CaturEnd.show(n ? CaturEnd.fromNote(n) : { kind: 'draw', title: 'Link sudah tidak valid', reason: 'Data permainan ini sudah dihapus. Buat ruang baru lewat bot.' })
  }

  // ---------- jaringan ----------
  async function poll() {
    clearTimeout(timer)
    const mine = ++run
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=${guest}`)
    if (mine !== run) return
    if (j.ok) {
      renderViewers(j.viewers)
      const changed = !j.same || me.you !== j.you || me.canJoin !== j.canJoin || me.loggedIn !== j.loggedIn
      me = { you: j.you, loggedIn: j.loggedIn, canJoin: j.canJoin }
      if (j.you !== null && j.you !== undefined) seat = j.you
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
      setTimeout(() => { if (pend === cid) { pend = ''; render(); $('status').textContent = 'Belum diterima server. Coba lagi.' } }, 10000)
    }
    const j = await api('/api/game?a=act', { id: room, type, cid, ...extra })
    if (!j.ok) { if (pend === cid) pend = ''; render(); $('status').textContent = j.error } else poll()
    return j.ok
  }

  // ---------- kontrol ----------
  const muteIcon = () => { $('mute').innerHTML = GIcon.mute(SFX.muted); $('mute').setAttribute('aria-pressed', String(!SFX.muted)); $('mute').title = SFX.muted ? 'Suara mati' : 'Suara menyala' }
  $('mute').onclick = () => { SFX.toggle(); muteIcon() }
  muteIcon()
  const canRollNow = () => st && st.status === 'playing' && me.you === st.turn && st.phase === 'roll' && !busy && !pend
  const rollNow = () => { if (canRollNow()) { SFX.pick(); $('roll').classList.add('hide'); $('tray').classList.remove('canroll'); send('roll') } }
  $('roll').onclick = rollNow
  $('dice').onclick = rollNow
  const board = $('lboard')
  const choosing = () => st && st.status === 'playing' && me.you === st.turn && st.phase === 'move' && !busy && !pend
  board.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') B.cursor(choosing() && B.hit(e.clientX, e.clientY) >= 0) })
  board.addEventListener('pointerdown', (e) => {
    if (!choosing()) return
    const k = B.hit(e.clientX, e.clientY)
    if (k < 0) return
    e.preventDefault()
    SFX.pick(); B.highlight(null); B.cursor(false)
    send('move', { at: k })
  })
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
