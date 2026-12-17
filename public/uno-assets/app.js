(() => {
  const $ = (id) => document.getElementById(id), room = location.pathname.split('/').filter(Boolean).pop()
  const COL = ['#d72600', '#e8b500', '#379711', '#0956bf', '#171512'], NAME = ['Merah', 'Kuning', 'Hijau', 'Biru']
  let st, me = { you: null }, timer, wild = null, pend = false
  const api = async (url, body) => {
    try { return await (await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'same-origin' })).json() }
    catch { return { ok: false, error: 'Koneksi bermasalah…' } }
  }
  const card = (k, tag = 'div') => { const d = document.createElement(tag); d.className = 'uc'; d.style.setProperty('--c', COL[k[0]]); d.dataset.v = k[1]; d.innerHTML = `<span>${k[1]}</span>`; return d }
  async function send(type, extra) {
    if (pend) return
    pend = true
    const j = await api('/api/game?a=act', { id: room, type, cid: Math.random().toString(36).slice(2, 12).padEnd(8, '0'), ...extra })
    pend = false; wild = null
    if (!j.ok) $('status').textContent = j.error; else poll()
  }
  function render() {
    const you = me.you?.i ?? null, on = st.status === 'playing', mine = on && st.turn === you
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    $('players').replaceChildren(...st.players.map((p, i) => { const s = document.createElement('span'); s.className = 'chip' + (on && st.turn === i ? ' turn' : '') + (p.out ? ' out' : ''); s.textContent = `${p.name}${i === you ? ' (kamu)' : ''} · ${p.count} kartu`; return s }))
    $('top').replaceChildren(...(st.top ? [card(st.top)] : []))
    $('table').style.setProperty('--now', COL[st.top ? st.color : 4])
    $('hand').replaceChildren(...(me.you?.hand || []).map((k, at, all) => {
      const b = card(k, 'button'), ok = mine && (k[0] === 4 || k[0] === st.color || k[1] === st.top[1]) && (!st.drawn || at === all.length - 1)
      b.disabled = !ok
      b.onclick = () => { if (k[0] === 4) { wild = at; render() } else send('draw', { from: at }) }
      return b
    }))
    $('deck').disabled = !mine || st.drawn
    $('deck').classList.toggle('blink', mine && !st.drawn && ![...$('hand').children].some((b) => !b.disabled))
    $('pass').classList.toggle('hide', !(mine && st.drawn))
    $('pick').classList.toggle('hide', !(mine && wild !== null))
    $('join').classList.toggle('hide', !me.canJoin)
    $('start').classList.toggle('hide', !(st.status === 'waiting' && you === 0 && st.players.length > 1))
    $('resign').classList.toggle('hide', you === null || st.status === 'over')
    $('say').classList.toggle('hide', you === null || st.status === 'over')
    $('status').textContent = st.status === 'over' ? st.result.text : !on ? `Menunggu pemain (${st.players.length}/4)`
      : (mine ? 'Giliranmu!' : `Giliran ${st.players[st.turn].name}.`) + (st.top[0] === 4 ? ` Warna: ${NAME[st.color]}` : '')
    $('chat').replaceChildren(...st.chat.map((c) => { const d = document.createElement('div'); d.textContent = (c.n ? c.n + ': ' : '') + c.t; return d }))
  }
  async function poll() {
    clearTimeout(timer)
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=u${room.slice(0, 8)}`)
    if (j.ok) {
      const changed = !j.same || JSON.stringify(me.you) !== JSON.stringify(j.you)
      me = j; if (j.state) st = j.state
      if (changed && st) render()
    } else $('status').textContent = j.error
    if (!['ended', 'gone'].includes(j.code) && st?.status !== 'over') timer = setTimeout(poll, j.wait || 1500)
  }
  $('deck').onclick = $('pass').onclick = () => send('roll')
  for (const b of $('pick').children) b.onclick = () => send('draw', { from: wild, to: Number(b.dataset.c) })
  for (const k of ['join', 'start', 'resign']) $(k).onclick = () => { if (k !== 'resign' || confirm('Yakin menyerah?')) send(k) }
  $('say').onsubmit = (e) => { e.preventDefault(); const text = $('msg').value.trim(); if (text) { $('msg').value = ''; send('chat', { text }) } }
  poll()
})()
