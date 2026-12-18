(() => {
  'use strict'
  const $ = (id) => document.getElementById(id), room = location.pathname.split('/').filter(Boolean).pop()
  const B = window.BilBoard, FX = window.BilFX, SFX = window.BilSfx
  const COL = [null, '#d9a21b', '#3a6ea5', '#b8432f', '#6b4a8a', '#d9772b', '#4f8a46', '#7a2a26', '#1b1b1d']
  const GN = { s: 'Bulat', t: 'Belang' }
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  let st = null, me = { you: null, loggedIn: false, canJoin: false }, ticket = '', timer = null, closer = null
  let run = 0, over = false, done = false, finale = false, pend = '', armed = 0, seen = null, playing = false, mineShot = false
  let spin = { x: 0, y: 0 }, prevPots = '', lastTurn = -1, hintShown = 0, started = false

  // ---------- jangan biarkan halaman terseleksi / muncul menu saat ditahan ----------
  const typing = (t) => t instanceof Element && !!t.closest('input,textarea')
  document.addEventListener('selectstart', (e) => { if (!typing(e.target)) e.preventDefault() })
  document.addEventListener('contextmenu', (e) => { if (!typing(e.target)) e.preventDefault() })
  document.addEventListener('dragstart', (e) => e.preventDefault())
  document.addEventListener('gesturestart', (e) => e.preventDefault()) // iOS: cubit-zoom tidak ikut menggeser meja

  async function api(url, body) {
    try { return await (await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'same-origin' })).json() }
    catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  async function send(type, extra) {
    const cid = newId()
    if (type !== 'chat') { pend = cid; setTimeout(() => { if (pend === cid) { pend = ''; render(); $('status').textContent = 'Belum diterima server. Coba lagi.' } }, 10000) }
    const j = await api('/api/game?a=act', { id: room, type, cid, ...extra })
    if (!j.ok) { if (pend === cid) pend = ''; $('status').textContent = j.error; SFX.deny(); if (type === 'shoot') { mineShot = false; B.setBalls(st.balls, true); render() } } else poll()
    return j.ok
  }

  // ---------- kotak pemain ----------
  const mini = (n, pop) => { const i = document.createElement('i'); i.className = 'mb' + (n > 8 ? ' st' : '') + (pop ? ' pop' : ''); i.dataset.n = n; i.style.setProperty('--c', COL[n > 8 ? n - 8 : n]); return i }
  function chips(you) {
    const box = $('players'), now = []
    box.replaceChildren(...st.players.map((p, i) => {
      const d = document.createElement('span'), g = st.grp[i]
      d.className = 'chip' + (playing && st.turn === i ? ' turn' : '') + (p.out ? ' out' : '') + (you === i ? ' mine' : ''); d.id = 'chip' + i
      d.append(`${p.name}${you === i ? ' (kamu)' : ''}`)
      if (g) {
        const tag = document.createElement('span'); tag.className = 'g'; tag.textContent = GN[g]; d.append(tag)
        for (let n = 1; n < 16; n++) {
          if (n === 8 || (g === 's') !== (n < 8) || st.balls[n][2]) continue
          now.push(n); d.append(mini(n, !prevPots.split(',').includes(String(n)) && prevPots !== ''))
        }
        if (!st.balls.some((b, n) => n && n !== 8 && b[2] && (g === 's') === (n < 8)) && st.balls[8][2]) { const t = document.createElement('span'); t.className = 'g'; t.textContent = 'tinggal bola 8'; d.append(t) }
      }
      return d
    }))
    prevPots = now.join(',')
  }
  function renderViewers(v) {
    if (!v) return
    $('vcount').textContent = v.total
    $('viewers').textContent = [...v.names, ...(v.guests ? [`${v.guests} tamu (belum login)`] : [])].join(', ') || 'Belum ada penonton'
  }
  function renderChat() {
    const box = $('chat'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40
    box.replaceChildren(...st.chat.map((c) => { const d = document.createElement('div'), who = document.createElement('b'); if (!c.n) d.className = 'sys'; who.textContent = c.n ? c.n + ': ' : ''; d.append(who, c.t); return d }))
    if (stick) box.scrollTop = box.scrollHeight
  }

  // ---------- tampilan ----------
  function render() {
    if (!st) return
    const you = me.you, on = st.status === 'playing', ended = st.status === 'over', busy = B.busy(), mine = on && st.turn === you && !st.players[you]?.out
    const alive = you !== null && !st.players[you]?.out
    playing = on
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    if (!busy) chips(you)
    const aim = mine && !busy && !mineShot && !pend
    B.setMode({ aim, hand: aim && st.hand })
    $('felt').classList.toggle('myturn', aim)
    $('power').classList.toggle('hide', !aim)
    $('aimpad').classList.toggle('hide', !aim)
    $('ctl').classList.toggle('hide', !(on && you !== null))
    $('ff').classList.toggle('hide', !busy)
    $('hint').classList.toggle('hide', !(aim && hintShown < 2))
    if (aim && st.hand) $('hint').textContent = 'Geser bola putih ke tempat yang kamu mau, lalu bidik'
    else $('hint').textContent = 'Geser di meja untuk membidik · tarik bar daya lalu lepas'
    $('join').classList.toggle('hide', !me.canJoin)
    $('start').classList.toggle('hide', true)
    $('resign').classList.toggle('hide', !alive || ended); $('resign').textContent = on ? 'Menyerah' : you === 0 ? 'Batalkan ruang' : 'Keluar'
    $('login').classList.toggle('hide', me.loggedIn || ended); $('say').classList.toggle('hide', you === null || ended)
    if (!busy) {
      const grp = st.grp[st.turn] ? ` · ${st.players[st.turn].name}: bola ${GN[st.grp[st.turn]].toLowerCase()}` : on ? ' · meja masih terbuka' : ''
      $('status').textContent = ended ? st.result.text
        : !on ? `Menunggu pemain (${st.players.length}/${st.max})${st.invited ? ' — mengundang ' + st.invited : ''}`
        : (mine ? (st.hand ? 'Giliranmu! Bola di tangan.' : st.brk ? 'Giliranmu! Pecahkan bola.' : 'Giliranmu!') : `Giliran ${st.players[st.turn].name}.`) + grp + (st.shot?.foul && !mineShot ? ` Foul: ${st.shot.foul}.` : '')
    }
    renderChat(); ending()
    if (on && mine && lastTurn !== st.shot?.seq && started && !busy) { lastTurn = st.shot?.seq ?? 0; SFX.turn(); if (st.hand) FX.text(innerWidth / 2, 130, 'Bola di tangan', '#ffd45e') }
  }
  function ending() {
    if (finale || st.status !== 'over' || B.busy()) return
    finale = true
    const w = st.result.winner, kind = w === null ? 'draw' : me.you !== null && me.you !== w ? 'lose' : 'win'
    const title = w === null ? 'Permainan berakhir' : me.you === null ? 'Kita punya pemenang' : me.you === w ? 'Kamu menang!' : 'Kamu kalah'
    $('felt').classList.add(kind === 'win' ? 'won' : kind === 'lose' ? 'lost' : 'x')
    if (kind === 'win') FX.confetti(['#d9a21b', '#3a6ea5', '#b8432f', '#4f8a46', '#f3ecd2'])
    setTimeout(() => { if (done) return; kind === 'lose' ? SFX.lose() : SFX.win(); CaturEnd.show({ kind, title, name: w === null ? '' : 'Pemenang: ' + st.result.name, reason: st.result.text, button: 'Lihat meja' }) }, 900)
  }
  function closed(j) {
    over = done = true; document.querySelector('main').classList.add('hide'); const n = j.note
    CaturEnd.show(n ? { kind: n.winner ? 'win' : 'draw', title: 'Sesi permainan telah selesai', name: n.winner ? 'Pemenang: ' + n.winner : 'Berakhir tanpa pemenang', reason: n.text }
      : { kind: 'draw', title: 'Link sudah tidak valid', reason: 'Data permainan ini sudah dihapus. Buat ruang baru lewat bot.' })
  }

  // ---------- sinkron dengan server ----------
  function sync() {
    const sh = st.shot
    if (seen === null) { // baru membuka halaman: langsung di posisi terakhir
      seen = sh ? sh.seq : 0; B.setBalls(st.balls, true); if (!sh && st.status === 'playing') B.intro(); started = true; return
    }
    if (sh && sh.seq > seen) {
      const own = mineShot && sh.by === me.you
      seen = sh.seq
      if (own) { mineShot = false; B.setBalls(st.balls) } // animasinya sudah jalan di sini; posisi akhir dari server
      else if (!B.busy() && sh.seq === seen && sh.pre) {
        $('status').textContent = `${st.players[sh.by]?.name || 'Pemain'} membidik…`
        B.replay(sh).then(() => { B.setBalls(st.balls); finishShot(sh) })
      } else B.setBalls(st.balls)
    } else if (!B.busy()) B.setBalls(st.balls, true)
    if (prevStatus === 'waiting' && st.status === 'playing') { B.setBalls(st.balls, true); B.intro() }
    prevStatus = st.status
  }
  let prevStatus = null
  function finishShot(sh) {
    if (sh.foul) { SFX.foul(); FX.flash(); const r = $('felt').getBoundingClientRect(); FX.text(r.left + r.width / 2, r.top + r.height / 2, 'FOUL!', '#e0523f', 34) }
    else if (st.turn === sh.by && st.status === 'playing') SFX.good()
    render()
  }
  function ptsFly(ball, p, at) { // bola yang masuk terbang ke kotak pemain
    const sh = st?.shot, owner = st.grp.findIndex((g) => g && (g === 's') === (ball < 8)), to = ball === 0 || ball === 8 ? null : $('chip' + (owner >= 0 ? owner : sh?.by ?? 0))
    if (ball === 0) { FX.text(at.x, at.y - 30, 'Bola putih masuk!', '#e0523f', 20); return }
    FX.text(at.x, at.y - 30, ball === 8 ? 'Bola 8!' : String(ball), '#ffd45e', 22)
    if (to) { const m = mini(ball); FX.fly(at, to, `--c:${COL[ball > 8 ? ball - 8 : ball]}`, null); m.remove() }
  }
  async function poll() {
    clearTimeout(timer); const mineRun = ++run
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=${guest}`)
    if (mineRun !== run) return
    if (j.ok) {
      renderViewers(j.viewers)
      const changed = !j.same || me.you !== j.you || me.canJoin !== j.canJoin || me.loggedIn !== j.loggedIn
      me = { you: j.you, loggedIn: j.loggedIn, canJoin: j.canJoin }
      if (j.state) { st = j.state; if (pend && st.ack.includes(pend)) pend = '' }
      if (changed && st) { if (j.state) sync(); render() }
      if (j.closeIn && !closer) closer = setTimeout(poll, j.closeIn * 1000 + 1500)
      over = st && st.status === 'over'
    } else { $('status').textContent = j.error; if (j.code === 'ended' || j.code === 'gone') return closed(j) }
    if (!over && !document.hidden) timer = setTimeout(poll, pend ? 350 : j.wait || 1500)
  }

  // ---------- bar daya ----------
  let gr = null
  const gauge = $('power')
  function placeGauge(r) {
    gr = r
    gauge.className = (gauge.classList.contains('hide') ? 'hide ' : '') + (gauge.classList.contains('on') ? 'on ' : '') + (r.vertical ? 'h' : 'vt')
    Object.assign(gauge.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  }
  function setGauge(p) { gauge.style.setProperty('--p', p); gauge.setAttribute('aria-valuenow', Math.round(p * 100)) }
  const gval = (e) => { const b = gauge.getBoundingClientRect(); return gr.vertical ? (e.clientX - b.left) / b.width : (e.clientY - b.top) / b.height }
  let gdrag = false
  gauge.addEventListener('pointerdown', (e) => { e.preventDefault(); gdrag = true; gauge.classList.add('on'); try { gauge.setPointerCapture(e.pointerId) } catch {}; hintShown = 9; $('hint').classList.add('hide'); B.setPower(gval(e)); setGauge(Math.min(1, Math.max(0, gval(e)))) })
  gauge.addEventListener('pointermove', (e) => { if (!gdrag) return; const p = Math.min(1, Math.max(0, gval(e))); B.setPower(p); setGauge(p) })
  const release = () => { if (!gdrag) return; gdrag = false; gauge.classList.remove('on'); if (!B.fire()) { B.setPower(0); setGauge(0) } }
  gauge.addEventListener('pointerup', release); gauge.addEventListener('pointercancel', release)
  addEventListener('keydown', (e) => {
    if (typing(e.target)) return
    if (e.key === 'ArrowLeft') B.nudge(-.004); else if (e.key === 'ArrowRight') B.nudge(.004)
  })

  // ---------- bidik dari bawah: geser kiri / kanan memutar arah tembakan (jari tidak menutupi meja) ----------
  const pad = $('aimpad'); let px = null, acc = 0
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); px = e.clientX; try { pad.setPointerCapture(e.pointerId) } catch {}; pad.classList.add('on'); hintShown = 9; $('hint').classList.add('hide') })
  pad.addEventListener('pointermove', (e) => {
    if (px === null) return
    const dx = e.clientX - px; px = e.clientX
    B.nudge(dx * .0042 * (B.isVertical() ? -1 : 1))
    acc += Math.abs(dx); if (acc > 14) { acc = 0; SFX.nudge() }
  })
  const padEnd = () => { px = null; pad.classList.remove('on') }
  pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd)

  // ---------- spin bola putih ----------
  const spinEl = $('spin')
  function setSpinFrom(e) {
    const b = spinEl.getBoundingClientRect(), r = b.width / 2
    let x = (e.clientX - b.left - r) / r, y = -(e.clientY - b.top - r) / r
    const l = Math.sqrt(x * x + y * y); if (l > .85) { x = x / l * .85; y = y / l * .85 }
    if (l < .12) { x = 0; y = 0 }
    spin = { x, y }; B.setSpin(x, y); SFX.pick()
    spinEl.firstElementChild.style.left = 50 + x * 50 + '%'; spinEl.firstElementChild.style.top = 50 - y * 50 + '%'
    $('spinlbl').textContent = !x && !y ? 'Spin: tengah' : `Spin: ${y > .25 ? 'atas' : y < -.25 ? 'bawah' : ''}${Math.abs(x) > .25 && Math.abs(y) > .25 ? ' ' : ''}${x > .25 ? 'kanan' : x < -.25 ? 'kiri' : ''}`.trim() || 'Spin: tengah'
  }
  let sd = false
  spinEl.addEventListener('pointerdown', (e) => { e.preventDefault(); sd = true; try { spinEl.setPointerCapture(e.pointerId) } catch {}; setSpinFrom(e) })
  spinEl.addEventListener('pointermove', (e) => { if (sd) setSpinFrom(e) })
  spinEl.addEventListener('pointerup', () => { sd = false }); spinEl.addEventListener('pointercancel', () => { sd = false })
  spinEl.addEventListener('dblclick', () => setSpinFrom({ clientX: spinEl.getBoundingClientRect().left + 31, clientY: spinEl.getBoundingClientRect().top + 31 }))

  // ---------- bidik halus (tahan untuk terus memutar) ----------
  function hold(btn, dir) {
    let t = null
    const go = () => { B.nudge(dir * .0035); SFX.nudge(); t = setTimeout(go, 55) }
    const stop = () => { clearTimeout(t); t = null }
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); stop(); B.nudge(dir * .0035); t = setTimeout(go, 280) })
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, stop)
  }
  hold($('fl'), -1); hold($('fr'), 1)
  $('ff').onclick = () => { B.setSpeed(3); $('ff').classList.add('hide') }

  // ---------- tombol ----------
  const icon = () => { $('mute').textContent = SFX.muted ? '🔇' : '🔊' }
  $('mute').onclick = () => { SFX.toggle(); icon() }; icon()
  $('join').onclick = () => { $('status').textContent = 'Bergabung…'; send('join') }
  $('start').onclick = () => send('start')
  $('resign').onclick = () => { if (Date.now() - armed < 4000) return send('resign'); armed = Date.now(); $('resign').textContent = 'Tekan lagi untuk yakin' }
  $('say').onsubmit = async (e) => { e.preventDefault(); const text = $('msg').value.trim(); if (!text) return; $('msg').value = ''; if (!(await send('chat', { text }))) $('msg').value = text }
  $('login').onsubmit = async (e) => {
    e.preventDefault(); $('lerr').textContent = 'Memeriksa…'
    const j = ticket ? await api('/api/account?a=verify', { ticket, code: $('code').value }) : await api('/api/account?a=login', { email: $('email').value, password: $('pass2').value })
    if (!j.ok) { if (j.code === 'expired') { ticket = ''; $('code').classList.add('hide') } $('lerr').textContent = j.error; return }
    if (j.needCode) { ticket = j.ticket; $('code').classList.remove('hide'); $('lerr').textContent = 'Kode dikirim ke ' + j.email; return }
    ticket = ''; $('pass2').value = ''; $('lerr').textContent = ''; over = false; poll()
  }
  // ---------- papan ----------
  B.init({
    felt: $('felt'), canvas: $('table'), fxCanvas: $('fxlayer'),
    handlers: {
      onShot(shot) { mineShot = true; hintShown = 9; render(); $('status').textContent = 'Bola bergerak…'; send('shoot', { shot }) },
      onPocket: ptsFly,
      onSimEnd() { if (mineShot) { /* tunggu posisi akhir dari server */ } $('ff').classList.add('hide'); B.setSpeed(1); render() },
      onPlaced() {},
      onPower(p) { setGauge(p) },
      onLayout(r) { placeGauge(r) }
    }
  })
  document.fonts?.ready.then(() => B.layout())

  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over) poll() })
  poll()
})()
