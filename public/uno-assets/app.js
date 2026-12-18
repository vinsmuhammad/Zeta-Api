(() => {
  'use strict'
  const $ = (id) => document.getElementById(id), room = location.pathname.split('/').filter(Boolean).pop()
  const COL = ['#b8432f', '#d9a21b', '#4f8a46', '#3a6ea5', '#22251f'], NAME = ['Merah', 'Kuning', 'Hijau', 'Biru']
  const VN = { '⊘': 'Lewati', '⇄': 'Balik arah', '+2': 'Ambil 2', '+4': 'Ambil 4', '★': 'Pilih warna' }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  let guest = ''
  try { guest = sessionStorage.getItem('zeta-guest') || '' } catch {}
  if (!guest) { guest = newId(); try { sessionStorage.setItem('zeta-guest', guest) } catch {} }
  let st = null, prev = null, me = { you: null, loggedIn: false, canJoin: false }, ticket = '', timer = null, closer = null
  let run = 0, over = false, done = false, finale = false, pend = '', armed = 0, wild = null, wildEl = null
  let pile = [], pileN = -1, flying = 0, mineN = -1, ready = false
  const nodes = new Map(), holds = []
  const rect = (el) => el.getBoundingClientRect()
  async function api(url, body) {
    try { return await (await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'same-origin' })).json() }
    catch { return { ok: false, code: 'NET', error: 'Koneksi bermasalah…' } }
  }
  // ---- kartu (SVG untuk simbol aksi, tanpa emoji) ----
  const P = (d, w, k) => `<path class="k" d="${d}" fill="none" stroke="#22251f" stroke-width="${w + 3}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
  const ICON = {
    '⊘': () => `<svg viewBox="0 0 24 24"><circle class="k" cx="12" cy="12" r="8" fill="none" stroke="#22251f" stroke-width="6.4"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3.4"/>${P('M6.5 17.5 17.5 6.5', 3.4)}</svg>`,
    '⇄': () => `<svg viewBox="0 0 24 24">${P('M4 8.5h14M14 4.5l4 4-4 4M20 15.5H6M10 11.5l-4 4 4 4', 3)}</svg>`,
    '★': () => '<svg viewBox="0 0 24 24"><path d="M12 12V3a9 9 0 0 1 9 9z" fill="#b8432f"/><path d="M12 12h9a9 9 0 0 1-9 9z" fill="#3a6ea5"/><path d="M12 12v9a9 9 0 0 1-9-9z" fill="#d9a21b"/><path d="M12 12H3a9 9 0 0 1 9-9z" fill="#4f8a46"/><circle cx="12" cy="12" r="9" fill="none" stroke="#fff" stroke-width="1.4"/></svg>'
  }
  const glyph = (v, corner) => ICON[v] && !(v === '★' && !corner) ? ICON[v]() : v === '★' ? '' : v
  const card = (k, tag = 'div') => {
    const d = document.createElement(tag), v = k[1]
    d.className = 'uc'; d.style.setProperty('--c', COL[k[0]]); d.dataset.c = k[0]; d.dataset.v = v
    d.setAttribute('aria-label', `${k[0] === 4 ? '' : NAME[k[0]] + ' '}${VN[v] || v}`)
    d.innerHTML = `<i class="c">${glyph(v, 1)}</i><span class="m">${glyph(v)}</span><i class="c b">${glyph(v, 1)}</i>`
    return d
  }
  const back = () => { const d = document.createElement('div'); d.className = 'uc back'; return d }
  // ---- animasi kartu terbang (busur + putar balik), memakai Web Animations ----
  function fly({ face, from, to, ms = 520, flip, r0 = 0, r1 = 0, arc = 46, done }) {
    if (calm()) return done?.()
    const w = document.createElement('div'), inn = document.createElement('div')
    w.className = 'fl3'; w.style.cssText = `left:${to.x}px;top:${to.y}px;width:${to.width}px;height:${to.height}px`
    inn.className = 'in' + (flip ? ' flip' : ''); inn.append(face ? card(face) : back()); if (flip) inn.append(back())
    w.append(inn); document.body.append(w)
    const dx = from.x + from.width / 2 - to.x - to.width / 2, dy = from.y + from.height / 2 - to.y - to.height / 2, s = from.width / to.width
    w.animate([{ transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(${r0}deg)` }, { transform: `translate(${dx * .45}px,${dy * .45 - arc}px) scale(1.14) rotate(${(r0 + r1) / 2}deg)`, offset: .5 }, { transform: `rotate(${r1}deg)` }], { duration: ms, easing: 'cubic-bezier(.3,.75,.3,1)' }).onfinish = () => { w.remove(); done?.() }
    if (flip) inn.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg)' }], { duration: ms * .75, delay: ms * .12, fill: 'both', easing: 'ease-in-out' })
  }
  const float = (x, y, text, color) => {
    if (calm()) return
    const d = document.createElement('div'); d.className = 'ftxt'; d.textContent = text; d.style.cssText = `left:${x}px;top:${y}px;--c:${color}`; document.body.append(d)
    d.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.2)', offset: .25 }, { opacity: 0, transform: 'translateY(-60px) scale(1)' }], { duration: 1100, easing: 'ease-out' }).onfinish = () => d.remove()
  }
  const shake = () => calm() || $('arena').animate([{ translate: '0' }, { translate: '-7px 3px' }, { translate: '6px -3px' }, { translate: '-4px 2px' }, { translate: '0' }], { duration: 400 })
  function impact(k, col, uno, who) { // tepat saat kartu mendarat di tumpukan
    const c = rect($('pile')), x = c.x + c.width / 2, y = c.y + c.height / 2, v = k[1], cc = COL[k[0] === 4 ? col : k[0]]
    UnoSfx.play(); UnoFX.ring(x, y, cc); UnoFX.sparks(x, y, cc, 14)
    if (v === '+2' || v === '+4') { shake(); UnoSfx.plus(v === '+4' ? 4 : 2); UnoFX.shards(x, y, [cc, '#f3ecd2'], 16); float(x, y - 50, v, cc); hit(who) }
    else if (v === '⊘') { UnoSfx.skip(); float(x, y - 50, 'Lewati!', cc); hit(who) }
    else if (v === '⇄') { UnoSfx.rev(); float(x, y - 50, 'Balik!', cc) }
    if (k[0] === 4) { UnoSfx.wild(); UnoFX.wash(x, y, COL[col]) }
    if (uno) setTimeout(() => { UnoSfx.uno(); float(x, y + 70, 'UNO!', '#d9a21b'); UnoFX.sparks(x, y, '#ffd45e', 22, 0, 150) }, 380)
  }
  const hit = (who) => { const s = $('seat' + (((who ?? 0) + st.dir + st.players.length) % st.players.length)); if (s && !calm()) { s.classList.remove('hit'); void s.offsetWidth; s.classList.add('hit') } }
  const target = (i, you) => { const r = i === you ? rect($('hand')) : rect($('seat' + i)?.querySelector('.fan') || $('arena')); return { x: r.x + r.width / 2 - 20, y: r.y + (i === you ? 36 : 0), width: 40, height: 60 } }
  function flyPlay(k, from, col, r, flip, onland, uno, who) {
    const c = rect($('pile')); flying++
    fly({ face: k, from, to: { x: c.x, y: c.y, width: 66, height: 98 }, flip, r0: flip ? -18 : 0, r1: r, done: () => { onland?.(); flying--; renderPile(); impact(k, col, uno, who) } })
  }
  function drawTo(i, you, deal) {
    deal ? UnoSfx.deal() : UnoSfx.draw()
    const d = rect($('deck')), mineHand = i === you
    const reveal = () => { if (mineHand) holds.shift()?.classList.remove('hold') }
    fly({ from: d, to: target(i, you), ms: deal ? 380 : 480, flip: mineHand && !deal, r1: mineHand ? 0 : 8, arc: 30, done: reveal })
  }
  function events(you) {
    if (!prev || st.status === 'waiting') return
    if (prev.status === 'waiting' && st.status === 'playing') {
      UnoSfx.shuffle(); let t = 300
      for (let r = 0; r < 7; r++) st.players.forEach((_, i) => { setTimeout(() => drawTo(i, you, true), t); t += 85 })
      return
    }
    let delay = 0
    const played = st.plays > prev.plays && st.top
    if (played && !(st.last === you && mineN === st.plays)) {
      const f = target(st.last, you), r = pile.at(-1)?.r ?? 0
      flyPlay(st.top, f, st.color, r, true, null, st.players[st.last]?.count === 1, st.last); delay = 560
    }
    st.players.forEach((p, i) => {
      const want = p.count - (prev.players[i]?.count ?? p.count) + (played && st.last === i ? 1 : 0)
      for (let k = 0; k < Math.min(want, 5); k++) setTimeout(() => drawTo(i, you), delay + k * 150)
    })
    if (st.turn !== prev.turn && st.turn === you && st.status === 'playing') setTimeout(UnoSfx.turn, delay + 300)
  }
  // ---- aksi pemain ----
  async function send(type, extra) {
    const cid = newId()
    if (type !== 'chat') { pend = cid; setTimeout(() => { if (pend === cid) { pend = ''; render(); $('status').textContent = 'Belum diterima bot. Coba lagi.' } }, 10000) }
    const j = await api('/api/game?a=act', { id: room, type, cid, ...extra })
    if (!j.ok) { if (pend === cid) pend = ''; render(); $('status').textContent = j.error } else poll()
    return j.ok
  }
  async function play(at, el, to) {
    if (pend) return
    const k = me.you.hand[at], from = rect(el), r = Math.random() * 50 - 25, col = to ?? k[0], uno = me.you.hand.length === 2
    mineN = st.plays + 1; wild = null; el.remove(); nodes.delete(el.dataset.key); me.you.hand.splice(at, 1)
    const was = ready; ready = false; render(); ready = was
    flyPlay(k, from, col, r, false, () => { if (pileN < mineN) { pile.push({ k, r, n: mineN }); pile = pile.slice(-4); pileN = mineN } }, uno, me.you.i)
    if (!(await send('draw', { from: at, ...(to != null && { to }) }))) {
      me.you.hand.splice(at, 0, k); if (pileN === mineN) { pile.pop(); pileN = st.plays } mineN = -1; render(); UnoSfx.deny()
    }
  }
  // ---- tampilan ----
  function renderPile() { $('pile').replaceChildren(...pile.map((p, i) => { const c = card(p.k); c.style.rotate = p.r + 'deg'; if (flying && i === pile.length - 1) c.classList.add('incoming'); return c })) }
  function layoutSeats(you, on) {
    const n = st.players.length, sl = n === 2 ? ['top'] : n === 3 ? ['left', 'right'] : ['left', 'top', 'right'], box = $('seats'); box.replaceChildren()
    st.players.forEach((p, i) => {
      if (i === you) return
      const s = document.createElement('div'), rel = (i - (you ?? 0) + n) % n, nm = document.createElement('div'), em = document.createElement('em'), fan = document.createElement('div')
      s.id = 'seat' + i; s.className = `seat ${sl[rel - 1]}` + (on && st.turn === i ? ' turn' : '') + (p.out ? ' out' : '')
      nm.className = 'nm'; nm.textContent = p.name; em.textContent = p.count; nm.append(em); fan.className = 'fan'
      const m = Math.min(p.count, 8); for (let k = 0; k < m; k++) { const c = back(); c.style.setProperty('--r', (k - (m - 1) / 2) * 7 + 'deg'); fan.append(c) }
      s.append(nm, fan); box.append(s)
    })
  }
  function layoutHand(mine) {
    const h = $('hand'), cards = me.you?.hand || [], n = cards.length, W = h.clientWidth, cw = 66
    const step = n > 1 ? Math.min(46, (W - cw - 10) / (n - 1)) : 0, x0 = (W - (cw + step * (n - 1))) / 2, seen = {}, keep = new Set()
    cards.forEach((k, at) => {
      const base = k[0] + '.' + k[1], key = base + '.' + (seen[base] = (seen[base] ?? -1) + 1); keep.add(key)
      let b = nodes.get(key)
      if (!b) { b = card(k, 'button'); nodes.set(key, b); b.dataset.key = key; h.append(b); if (ready && !calm()) { b.classList.add('hold'); holds.push(b) } }
      const ok = mine && !pend && (k[0] === 4 || k[0] === st.color || k[1] === st.top[1]) && (!st.drawn || at === n - 1), a = (at - (n - 1) / 2) * Math.min(5, 40 / n)
      b.style.left = x0 + step * at + 'px'; b.style.rotate = a + 'deg'; b.style.translate = `0 ${Math.abs(a) * 1.2 - (ok ? 16 : 0)}px`; b.style.zIndex = at
      b.disabled = !ok; b.classList.toggle('ok', ok); b.classList.toggle('dim', mine && !ok)
      b.onclick = () => { if (k[0] === 4) { wild = at; wildEl = b; UnoSfx.pick(); render() } else play(at, b) }
    })
    for (const [key, b] of nodes) if (!keep.has(key)) { b.remove(); nodes.delete(key) }
    setTimeout(() => holds.splice(0).forEach((b) => b.classList.remove('hold')), 1800)
  }
  function renderChat() {
    const box = $('chat'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40
    box.replaceChildren(...st.chat.map((c) => { const d = document.createElement('div'), who = document.createElement('b'); if (!c.n) d.className = 'sys'; who.textContent = c.n ? c.n + ': ' : ''; d.append(who, c.t); return d }))
    if (stick) box.scrollTop = box.scrollHeight
  }
  function render() {
    if (!st) return
    const you = me.you?.i ?? null, on = st.status === 'playing', ended = st.status === 'over', mine = on && st.turn === you, alive = you !== null && !st.players[you]?.out
    if (st.top && st.plays > pileN) { pile.push({ k: st.top, r: Math.random() * 50 - 25, n: st.plays }); pile = pile.slice(-4); pileN = st.plays }
    if (!mine) wild = null
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    $('players').replaceChildren(...st.players.map((p, i) => {
      const d = document.createElement('span'), dot = document.createElement('i')
      d.className = 'chip' + (on && st.turn === i ? ' turn' : '') + (p.out ? ' out' : ''); dot.style.background = COL[i]
      d.append(dot, `${p.name}${you === i ? ' (kamu)' : ''} · ${p.count}`); return d
    }))
    layoutSeats(you, on); layoutHand(mine); renderPile(); ready = true
    const a = $('arena'); a.style.setProperty('--now', COL[st.top ? st.color : 4])
    a.classList.toggle('rev', st.dir < 0); a.classList.toggle('myturn', mine)
    const free = ![...$('hand').children].some((b) => !b.disabled)
    $('deck').disabled = !mine || st.drawn || !!pend; $('deck').classList.toggle('blink', mine && !st.drawn && free && !pend)
    $('pass').classList.toggle('hide', !(mine && st.drawn)); $('pick').classList.toggle('hide', !(mine && wild !== null))
    $('join').classList.toggle('hide', !me.canJoin); $('start').classList.toggle('hide', !(st.status === 'waiting' && you === 0 && st.players.length > 1))
    $('resign').classList.toggle('hide', !alive || ended); $('resign').textContent = on ? 'Menyerah' : you === 0 ? 'Batalkan ruang' : 'Keluar'
    $('login').classList.toggle('hide', me.loggedIn || ended); $('say').classList.toggle('hide', you === null || ended)
    $('status').textContent = ended ? st.result.text : !on ? `Menunggu pemain (${st.players.length}/${st.max})${st.invited ? ' — mengundang ' + st.invited : ''}`
      : (mine ? 'Giliranmu!' : `Giliran ${st.players[st.turn].name}.`) + (st.top[0] === 4 ? ` Warna: ${NAME[st.color]}` : '')
    renderChat(); ending()
  }
  function ending() { // layar menang / kalah (sama dengan game lain)
    if (finale || st.status !== 'over') return
    finale = true
    const w = st.result.winner, kind = w === null ? 'draw' : me.you !== null && me.you !== w ? 'lose' : 'win'
    const title = w === null ? 'Permainan berakhir' : me.you === null ? 'Kita punya pemenang' : me.you === w ? 'Kamu menang!' : 'Kamu kalah'
    $('arena').classList.add(kind === 'win' ? 'won' : kind === 'lose' ? 'lost' : 'x')
    if (kind === 'win') UnoFX.confetti(COL.slice(0, 4))
    setTimeout(() => { if (done) return; kind === 'lose' ? UnoSfx.lose() : UnoSfx.win(); CaturEnd.show({ kind, title, name: w === null ? '' : 'Pemenang: ' + st.result.name, reason: st.result.text, button: 'Lihat meja' }) }, 1100)
  }
  function closed(j) {
    over = done = true; document.querySelector('main').classList.add('hide'); const n = j.note
    CaturEnd.show(n ? { kind: n.winner ? 'win' : 'draw', title: 'Sesi permainan telah selesai', name: n.winner ? 'Pemenang: ' + n.winner : 'Berakhir tanpa pemenang', reason: n.text }
      : { kind: 'draw', title: 'Link sudah tidak valid', reason: 'Data permainan ini sudah dihapus. Buat ruang baru lewat bot.' })
  }
  async function poll() {
    clearTimeout(timer); const mineRun = ++run
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=${guest}`)
    if (mineRun !== run) return
    if (j.ok) {
      if (j.viewers) { $('vcount').textContent = j.viewers.total; $('viewers').textContent = [...j.viewers.names, ...(j.viewers.guests ? [`${j.viewers.guests} tamu (belum login)`] : [])].join(', ') || 'Belum ada penonton' }
      const changed = !j.same || JSON.stringify(me.you) !== JSON.stringify(j.you) || me.canJoin !== j.canJoin || me.loggedIn !== j.loggedIn
      me = { you: j.you, loggedIn: j.loggedIn, canJoin: j.canJoin }
      if (j.state) { prev = st; st = j.state; if (pend && st.ack.includes(pend)) pend = '' }
      if (changed && st) { render(); if (j.state) requestAnimationFrame(() => events(me.you?.i ?? null)) }
      if (j.closeIn && !closer) closer = setTimeout(poll, j.closeIn * 1000 + 1500)
      over = st && st.status === 'over'
    } else { $('status').textContent = j.error; if (j.code === 'ended' || j.code === 'gone') return closed(j) }
    if (!over && !document.hidden) timer = setTimeout(poll, pend ? 350 : j.wait || 1500)
  }
  // ---- tombol ----
  $('deck').onclick = $('pass').onclick = () => { if (!pend) send('roll') }
  for (const b of $('pick').children) b.onclick = () => { const c = Number(b.dataset.c), at = wild, el = wildEl; UnoSfx.color(c); if (at !== null && el) play(at, el, c) }
  $('arena').onclick = (e) => { if (wild !== null && !e.target.closest('#pick')) { wild = null; render() } }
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
  const icon = () => { $('mute').textContent = UnoSfx.muted ? '🔇' : '🔊' }
  $('mute').onclick = () => { UnoSfx.toggle(); icon() }; icon()
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !over) poll() })
  addEventListener('resize', () => st && render())
  poll()
})()
