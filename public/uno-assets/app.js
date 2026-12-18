(() => {
  const $ = (id) => document.getElementById(id), room = location.pathname.split('/').filter(Boolean).pop()
  const COL = ['#d72600', '#e8b500', '#379711', '#0956bf', '#171512'], NAME = ['Merah', 'Kuning', 'Hijau', 'Biru']
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let st, prev, me = { you: null }, timer, wild = null, pend = false, pile = [], muted = false
  // ---- suara (sintesis WebAudio, tanpa file) ----
  let ac
  const tone = (f, d, type = 'sine', v = .15, to = f, at = 0) => {
    if (muted) return; ac ||= new (window.AudioContext || window.webkitAudioContext)()
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d)
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d)
  }
  const swish = (d = .15, hp = 2500) => {
    if (muted) return; ac ||= new (window.AudioContext || window.webkitAudioContext)()
    const b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), x = b.getChannelData(0)
    for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length)
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = .25; s.connect(f).connect(g).connect(ac.destination); s.start()
  }
  const SFX = {
    draw: () => swish(.14), turn: () => tone(660, .12, 'triangle', .1), play: () => { swish(.07, 1200); tone(170, .1, 'sine', .25, 80) },
    skip: () => tone(320, .25, 'sawtooth', .1, 120), rev: () => tone(300, .3, 'triangle', .15, 900), plus: () => { tone(110, .2, 'square', .12, 60); tone(110, .2, 'square', .12, 60, .15) },
    wild: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .18, 'triangle', .12, f, i * .07)), uno: () => { tone(880, .12, 'square', .08); tone(880, .12, 'square', .08, 880, .15) },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .3, 'triangle', .14, f, i * .11))
  }
  // ---- efek visual ----
  const burst = (x, y, color, n = 14) => { if (calm) return; for (let i = 0; i < n; i++) { const d = document.createElement('i'), a = Math.random() * 6.28, r = 40 + Math.random() * 70; d.className = 'fx'; d.style.cssText = `left:${x}px;top:${y}px;background:${color}`; document.body.append(d); d.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(.2)`, opacity: 0 }], { duration: 600 + Math.random() * 300, easing: 'ease-out' }).onfinish = () => d.remove() } }
  const shake = () => !calm && $('arena').animate([{ translate: '0' }, { translate: '-7px 3px' }, { translate: '6px -3px' }, { translate: '-4px 2px' }, { translate: '0' }], { duration: 380 })
  const flash = (c) => { $('flash').style.background = c; $('flash').animate([{ opacity: .55 }, { opacity: 0 }], { duration: 650 }) }
  const fly = (node, a, b, ms, done, rot = 0) => {
    node.style.cssText += `;position:fixed;left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px;z-index:50;pointer-events:none;margin:0`
    document.body.append(node)
    if (calm) { node.remove(); return done?.() }
    node.animate([{ transform: `translate(${a.x + a.width / 2 - b.x - b.width / 2}px,${a.y + a.height / 2 - b.y - b.height / 2}px) scale(${a.width / b.width}) rotate(${-rot}deg)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => { node.remove(); done?.() }
  }
  const api = async (url, body) => {
    try { return await (await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body && JSON.stringify(body), cache: 'no-store', credentials: 'same-origin' })).json() }
    catch { return { ok: false, error: 'Koneksi bermasalah…' } }
  }
  const card = (k, tag = 'div') => { const d = document.createElement(tag), v = k[1]; d.className = 'uc'; d.style.setProperty('--c', COL[k[0]]); d.dataset.v = v; d.innerHTML = `<i>${v}</i><span>${v}</span><i class="b">${v}</i>`; return d }
  const back = () => { const d = document.createElement('div'); d.className = 'uc back'; return d }
  async function send(type, extra) {
    if (pend) return
    pend = true; SFX.play()
    const j = await api('/api/game?a=act', { id: room, type, cid: Math.random().toString(36).slice(2, 12).padEnd(8, '0'), ...extra })
    pend = false; wild = null
    if (!j.ok) $('status').textContent = j.error; else poll()
  }
  const rect = (el) => el.getBoundingClientRect()
  function slots(n) { return n === 2 ? ['top'] : n === 3 ? ['left', 'right'] : ['left', 'top', 'right'] }
  function layoutSeats(you, on) {
    const n = st.players.length, sl = slots(n), box = $('seats'); box.replaceChildren()
    st.players.forEach((p, i) => {
      if (i === you) return
      const s = document.createElement('div'), rel = (i - (you ?? 0) + n) % n
      s.id = 'seat' + i; s.className = `seat ${sl[rel - 1]}` + (on && st.turn === i ? ' turn' : '') + (p.out ? ' out' : '')
      s.innerHTML = `<b></b><em>${p.count}</em><div class="fan"></div>`; s.firstChild.textContent = p.name
      const fan = s.lastChild; for (let k = 0; k < Math.min(p.count, 8); k++) { const c = back(); c.style.setProperty('--r', (k - (Math.min(p.count, 8) - 1) / 2) * 7 + 'deg'); fan.append(c) }
      box.append(s)
    })
  }
  function layoutHand(you, mine) {
    const h = $('hand'), cards = me.you?.hand || [], n = cards.length, W = h.clientWidth, cw = 66
    const step = n > 1 ? Math.min(46, (W - cw - 10) / (n - 1)) : 0, x0 = (W - (cw + step * (n - 1))) / 2
    h.replaceChildren(...cards.map((k, at) => {
      const b = card(k, 'button'), ok = mine && (k[0] === 4 || k[0] === st.color || k[1] === st.top[1]) && (!st.drawn || at === n - 1), a = (at - (n - 1) / 2) * Math.min(5, 40 / n)
      b.style.cssText += `;left:${x0 + step * at}px;rotate:${a}deg;translate:0 ${Math.abs(a) * 1.2 - (ok ? 16 : 0)}px;z-index:${at}`
      b.disabled = !ok; b.classList.toggle('ok', ok)
      b.onclick = () => { if (k[0] === 4) { wild = at; render() } else { burst(rect(b).x + 33, rect(b).y + 20, COL[k[0]], 8); send('draw', { from: at }) } }
      return b
    }))
  }
  function events(you) {
    const n = st.players.length, deck = rect($('deck')), center = rect($('pile'))
    const seatRect = (i) => (i === you || you === null && i === 0 ? rect($('hand')) : rect($('seat' + i)?.querySelector('.fan') || $('arena')))
    if (st.plays > prev.plays && st.top) {
      const v = st.top[1], from = seatRect(st.last), tl = $('pile').lastChild
      tl?.classList.add('incoming'); const f = card(st.top)
      f.style.setProperty('--rot', '0deg'); SFX.play()
      fly(f, { x: from.x + from.width / 2 - 30, y: from.y, width: 60, height: 90 }, { x: center.x + center.width / 2 - 33, y: center.y + center.height / 2 - 49, width: 66, height: 98 }, 480, () => {
        tl?.classList.remove('incoming'); burst(center.x + center.width / 2, center.y + center.height / 2, COL[st.top[0]] === COL[4] ? '#ffd45e' : COL[st.top[0]], 16)
        if (v === '+2' || v === '+4') { shake(); SFX.plus() } else if (v === '⊘') SFX.skip(); else if (v === '⇄') SFX.rev()
        if (st.top[0] === 4) { SFX.wild(); flash(COL[st.color]) }
        if (st.players[st.last]?.count === 1) { SFX.uno(); burst(center.x + 33, center.y - 10, '#ffd45e', 20) }
      }, 12)
    }
    st.players.forEach((p, i) => {
      const was = prev.players[i]?.count ?? p.count, more = Math.min(p.count - was, 4)
      for (let k = 0; k < more; k++) setTimeout(() => {
        const to = seatRect(i), a = rect($('deck')); SFX.draw()
        const t = { x: to.x + to.width / 2 - 20, y: to.y + (i === you ? 0 : 6), width: 40, height: 60 }
        fly(back(), a, t, 420)
      }, k * 160 + (st.plays > prev.plays ? 500 : 0))
    })
    if (st.turn !== prev.turn && st.turn === you && st.status === 'playing') setTimeout(SFX.turn, 600)
    if (st.status === 'over' && prev.status !== 'over') { SFX.win(); if (!calm) for (let k = 0; k < 6; k++) setTimeout(() => burst(innerWidth * Math.random(), innerHeight * .4, COL[k % 4], 24), k * 220) }
  }
  function render() {
    const you = me.you?.i ?? null, on = st.status === 'playing', mine = on && st.turn === you
    if (st.top && (!pile.length || st.plays !== (prev?.plays ?? st.plays) || !prev)) { pile.push({ k: st.top, r: Math.random() * 50 - 25 }); pile = pile.slice(-4) }
    $('role').textContent = you === null ? 'Menonton' : 'Kamu pemain'
    layoutSeats(you, on); layoutHand(you, mine)
    $('pile').replaceChildren(...pile.map((p) => { const c = card(p.k); c.style.rotate = p.r + 'deg'; return c }))
    $('arena').style.setProperty('--now', COL[st.top ? st.color : 4])
    $('arena').classList.toggle('rev', st.dir < 0); $('arena').classList.toggle('myturn', mine)
    const free = ![...$('hand').children].some((b) => !b.disabled)
    $('deck').disabled = !mine || st.drawn; $('deck').classList.toggle('blink', mine && !st.drawn && free)
    $('pass').classList.toggle('hide', !(mine && st.drawn)); $('pick').classList.toggle('hide', !(mine && wild !== null))
    $('join').classList.toggle('hide', !me.canJoin)
    $('start').classList.toggle('hide', !(st.status === 'waiting' && you === 0 && st.players.length > 1))
    $('resign').classList.toggle('hide', you === null || st.status === 'over'); $('say').classList.toggle('hide', you === null || st.status === 'over')
    $('status').textContent = st.status === 'over' ? st.result.text : !on ? `Menunggu pemain (${st.players.length}/4)`
      : (mine ? 'Giliranmu!' : `Giliran ${st.players[st.turn].name}.`) + (st.top[0] === 4 ? ` Warna: ${NAME[st.color]}` : '')
    $('chat').replaceChildren(...st.chat.map((c) => { const d = document.createElement('div'); d.textContent = (c.n ? c.n + ': ' : '') + c.t; return d }))
  }
  async function poll() {
    clearTimeout(timer)
    const j = await api(`/api/game?a=state&id=${encodeURIComponent(room)}&v=${st ? st.rev : -1}&w=u${room.slice(0, 8)}`)
    if (j.ok) {
      const changed = !j.same || JSON.stringify(me.you) !== JSON.stringify(j.you)
      me = j; if (j.state) { prev = st; st = j.state }
      if (changed && st) { render(); if (prev && st.status !== 'waiting') requestAnimationFrame(() => events(me.you?.i ?? null)) }
    } else $('status').textContent = j.error
    if (!['ended', 'gone'].includes(j.code) && st?.status !== 'over') timer = setTimeout(poll, j.wait || 1500)
  }
  $('deck').onclick = $('pass').onclick = () => send('roll')
  for (const b of $('pick').children) b.onclick = () => send('draw', { from: wild, to: Number(b.dataset.c) })
  for (const k of ['join', 'start', 'resign']) $(k).onclick = () => { if (k !== 'resign' || confirm('Yakin menyerah?')) send(k) }
  $('snd').onclick = () => { muted = !muted; $('snd').textContent = muted ? '🔇' : '🔊' }
  $('say').onsubmit = (e) => { e.preventDefault(); const text = $('msg').value.trim(); if (text) { $('msg').value = ''; send('chat', { text }) } }
  addEventListener('resize', () => st && render())
  poll()
})()
