// Ruang football: kepemilikan, chat, penonton, login. Hanya PEMILIK ruang (yang sudah login) yang boleh main.
// Selain itu hanya menonton: papan skor langsung + chat, tanpa kontrol.
(() => {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const id = location.pathname.split('/').filter(Boolean).pop() || ''
  const valid = /^[A-Za-z0-9_-]{16}$/.test(id)
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch (e) { /* abaikan */ }
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch (e) { /* abaikan */ } }

  const ls = {}
  const R = window.FbRoom = {
    id, role: 'load', level: 'sedang', st: null, loggedIn: false, ended: false,
    on(ev, fn) { (ls[ev] = ls[ev] || []).push(fn) },
    emit(ev, d) { for (const fn of ls[ev] || []) try { fn(d) } catch (e) { console.error(e) } },
    sync(shot) { return valid && R.role === 'play' ? act('sync', { shot }) : Promise.resolve(false) },
    finish(s) { return R.role === 'play' ? act('sync', { shot: { s, end: true } }) : Promise.resolve(false) },
    resign() { return act('resign') },
    say(text) { return act('chat', { text }) }
  }

  let st = null, me = { you: null, loggedIn: false }, ticket = '', timer = null, run = 0, over = false, started = false, view = null

  async function api(url, body) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'same-origin' })
      return await r.json()
    } catch (e) { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  async function act(type, extra) {
    if (!valid) return false
    const j = await api('/api/game?a=act', { id, type, cid: newId(), ...extra })
    if (!j.ok && type !== 'sync') setMsg(j.error || 'Gagal.')
    if (j.ok && type !== 'sync') poll()
    return !!j.ok
  }

  const teamOf = (i) => (window.FBGame && window.FBGame.TEAMS && window.FBGame.TEAMS[i]) || null
  const clock = (c) => { const m = Math.floor(c / 60), s = c % 60; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') }
  const setMsg = (t) => { $('wmsg').textContent = t }

  function paintViewers(v) {
    if (!v) return
    $('wvc').textContent = v.total
    $('wv').textContent = [...v.names, ...(v.guests ? [`${v.guests} tamu (belum login)`] : [])].join(', ') || 'Belum ada penonton'
  }
  function paintChat() {
    if (!st) return
    const box = $('wchat'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40
    box.replaceChildren(...st.chat.map((c) => {
      const d = document.createElement('div'), who = document.createElement('b')
      if (!c.n) d.className = 'sys'
      who.textContent = c.n ? c.n + ': ' : ''
      d.append(who, c.t)
      return d
    }))
    if (stick) box.scrollTop = box.scrollHeight
  }
  function paintScore() {
    const show = !!st && (st.st || st.status === 'over')
    $('wscore').classList.toggle('hide', !show)
    if (!show) return
    const a = teamOf(st.t), b = teamOf(st.o)
    $('wn0').textContent = a ? a.code : 'TIM 1'; $('wn1').textContent = b ? b.code : 'TIM 2'
    $('wc0').style.background = a ? a.c1 : '#555'; $('wc1').style.background = b ? b.c1 : '#555'
    $('ws0').textContent = st.s[0]; $('ws1').textContent = st.s[1]
    $('wclk').textContent = st.status === 'over' ? 'Selesai' : st.p ? 'Jeda' : clock(st.c)
  }

  function setRole(role) {
    if (R.role === role) return
    R.role = role
    document.documentElement.classList.toggle('fb-play', role === 'play')
    $('watch').classList.toggle('hide', role === 'play')
    R.emit('role', role)
  }

  function render() {
    if (!st) return
    const you = me.you, ended = st.status === 'over', owner = you === 0
    R.level = st.level || 'sedang'; R.st = st; R.you = you; R.pvp = st.mode !== 'bot'
    const seated = you === 0 || you === 1
    $('wjoin').classList.toggle('hide', !me.canJoin); R.loggedIn = me.loggedIn; R.ended = ended
    $('wrole').textContent = ended ? 'Selesai' : owner ? 'Kamu pemain' : 'Menonton'
    $('wowner').textContent = ended || owner ? '' : 'Pemain: ' + (st.owner || '')
    paintScore(); paintChat()
    $('wlogin').classList.toggle('hide', me.loggedIn || ended)
    $('wend').classList.add('hide')
    if (R.pvp && !ended) {
      if (st.status === 'waiting') { setMsg(seated ? (st.mode === 'public' ? 'Menunggu lawan acak… biarkan halaman ini terbuka.' : 'Kirim link halaman ini ke temanmu, lalu tunggu di sini.') : me.canJoin ? (st.owner + ' mengajakmu bermain.') : 'Login untuk ikut bermain.'); setRole('watch'); return }
      if (seated && (!st.st || started)) { setRole('play'); R.emit('rtc', st.rtc); return }
      if (!seated) { setMsg('Pertandingan sedang berlangsung. Kamu hanya bisa menonton.'); setRole('watch'); return }
      setMsg('Koneksi pertandingan terputus karena halaman dimuat ulang.'); $('wend').classList.remove('hide'); setRole('watch'); return
    }
    if (ended) { setMsg(st.result ? st.result.text : 'Pertandingan selesai.'); if (!started) setRole('watch'); R.emit('over', st.result); return }
    if (owner && !st.st) { setRole('play'); return }
    if (owner && st.st) { // sudah pernah mulai di HP/tab ini?
      if (started) { setRole('play'); return }
      setMsg('Pertandingan sebelumnya terputus. Tidak bisa dilanjutkan dari awal; akhiri untuk dihitung kalah, atau tunggu otomatis.')
      $('wend').classList.remove('hide'); setRole('watch'); return
    }
    setMsg(st.st ? 'Pertandingan sedang berlangsung. Kamu hanya bisa menonton.' : 'Menunggu pemilik ruang memilih tim…')
    if (!me.loggedIn) setMsg($('wmsg').textContent + ' Login hanya diperlukan kalau ini ruang milikmu.')
    setRole('watch')
  }
  R.started = () => { started = true }

  function closed(j) {
    over = true; R.role = 'none'
    $('watch').classList.remove('hide'); $('wscore').classList.add('hide'); $('wlogin').classList.add('hide'); $('wend').classList.add('hide')
    $('wrole').textContent = 'Selesai'
    setMsg(j.note ? (j.note.winner ? j.note.winner + ' menang. ' : '') + (j.note.text || '') : 'Link permainan ini sudah tidak valid. Buat ruang baru lewat bot.')
  }

  async function poll() {
    clearTimeout(timer)
    const mine = ++run
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(id)}&v=${st ? st.rev : -1}&w=${guest}`)
    if (mine !== run) return
    if (j.ok) {
      paintViewers(j.viewers)
      me = { you: j.you, loggedIn: j.loggedIn, canJoin: j.canJoin }
      if (j.state) { st = j.state; R.emit('chat', st.chat) }
      render()
      over = !!st && st.status === 'over'
    } else if (j.code === 'ended' || j.code === 'gone') return closed(j)
    else setMsg(j.error || 'Gagal memuat ruang.')
    if (!over) timer = setTimeout(poll, document.hidden && R.role !== 'play' ? 6000 : (j && j.wait) || 2000)
  }

  if (!valid) {
    over = true; R.role = 'none'
    $('wrole').textContent = 'Tidak ada ruang'
    setMsg('Football dimainkan lewat ruang pribadi. Buka link ruang dari bot WhatsApp (ketik .football public, teman, atau bot), bukan alamat umum.')
    $('wlogin').classList.add('hide'); $('wend').classList.add('hide')
  } else {
    $('wlogin').onsubmit = async (e) => {
      e.preventDefault()
      $('wlerr').textContent = 'Memeriksa…'
      const j = ticket
        ? await api('/api/account?a=verify', { ticket, code: $('wcode').value })
        : await api('/api/account?a=login', { email: $('wemail').value, password: $('wpass').value })
      if (!j.ok) { if (j.code === 'expired') { ticket = ''; $('wcode').classList.add('hide') } $('wlerr').textContent = j.error; return }
      if (j.needCode) { ticket = j.ticket; $('wcode').classList.remove('hide'); $('wlerr').textContent = 'Kode dikirim ke ' + j.email; return }
      ticket = ''; $('wpass').value = ''; $('wlerr').textContent = ''; over = false; poll()
    }
    $('wjoin').onclick = () => act('join')
    $('wend').onclick = async () => { if (await act('resign')) setMsg('Diakhiri.') }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !over) poll() })
    poll()
  }
})()
