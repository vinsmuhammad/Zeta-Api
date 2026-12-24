// FOOTBALL — antarmuka, kontrol (sentuh / keyboard / mouse), alur permainan, dan layout landscape untuk semua perangkat.
;(() => {
  'use strict'
  const $ = (id) => document.getElementById(id), F = window.FBGame, SFX = window.FbSfx, FX = window.FbFx, ART = window.FbArt
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), W = 1280, H = 640
  const stage = $('stage'), box = $('box'), cv = $('cv'), ctx = cv.getContext('2d'), pad = $('pad')
  const LEVELS = ['mudah', 'sedang', 'susah'], LNAME = { mudah: 'Mudah', sedang: 'Sedang', susah: 'Susah' }
  let set = { team: 0, level: 'sedang', dur: 120, form: '4-3-3', tac: 'seimbang', cam: null }
  const DURS = [60, 120, 180, 300, 600]
  const TACN = { seimbang: 'Seimbang', menyerang: 'Menyerang', bertahan: 'Bertahan', balik: 'Serang balik', tekan: 'Tekan tinggi' }
  try { Object.assign(set, JSON.parse(localStorage.getItem('fb-set') || '{}')) } catch {}
  set.cam = Object.assign(ART.camDefaults(), set.cam && typeof set.cam === 'object' ? set.cam : {}); set.cam.mode = 'atas'; ART.setCam(set.cam) // kamera belakang kepala dihapus: selalu kamera atas
  set.dur = DURS.reduce((a, b) => (Math.abs(b - set.dur) < Math.abs(a - set.dur) ? b : a), DURS[1]) // nilai lama (60/90/150) dipetakan ke yang terdekat
  // ----- cegah zoom: ketuk dua kali, cubit, dan gestur zoom Safari -----
  {
    let lastT = 0, lx = 0, ly = 0
    const opt = { passive: false }
    document.addEventListener('touchend', (e) => {
      const t = e.changedTouches && e.changedTouches[0], now = Date.now()
      if (t && now - lastT < 350 && Math.hypot(t.clientX - lx, t.clientY - ly) < 60) e.preventDefault()
      lastT = now; if (t) { lx = t.clientX; ly = t.clientY }
    }, opt)
    document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault() }, opt)
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), opt)
    document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault() }, opt)
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault() })
    document.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  const save = () => { try { localStorage.setItem('fb-set', JSON.stringify(set)) } catch {} }
  let touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
  const ico = (b) => `<svg class="gi-svg" viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`
  const IC = { pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M8 5.5v13l10.5-6.5z"/>', fs: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', up: '<path d="M6 14l6-6 6 6"/>', kick: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5l3.2 2.3-1.2 3.7h-4l-1.2-3.7z"/>',
    cam: '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3V18H4z"/><circle cx="12" cy="13" r="3.2"/>',
    cup: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3"/><path d="M12 13v4M8.5 20h7M10 17h4"/>' }

  // ================= kualitas grafis: otomatis menurun bila HP tidak sanggup 60fps =================
  // lv 0 = tinggi · 1 = sedang · 2 = rendah (resolusi kecil + 30fps + pemain/efek paling ringan). pref: 'auto' | 0 | 1 | 2 (disimpan di localStorage)
  const Q = { lv: 0, pref: 'auto', slow: 0, ema: 16.7, skip: false, settle: 150 }
  const QN = ['Tinggi', 'Sedang', 'Rendah']
  try { const v = localStorage.getItem('fbq'); if (v === '0' || v === '1' || v === '2') Q.pref = +v; else if (v === 'auto') Q.pref = 'auto'; const a = localStorage.getItem('fbqa'); if (Q.pref === 'auto' && (a === '1' || a === '2')) Q.lv = +a } catch (e) { /* penyimpanan diblokir */ }
  if (Q.pref === 'auto' && Q.lv === 0) { // tebakan awal dari spesifikasi perangkat
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4
    if (mem <= 2 || cores <= 4) Q.lv = 1
  }
  if (Q.pref !== 'auto') Q.lv = Q.pref
  FX.setQuality && FX.setQuality(Q.lv)
  function applyQ() { ART.setQuality(Q.lv); FX.setQuality && FX.setQuality(Q.lv); layout(); const b = $('pq'); if (b) b.textContent = 'Kualitas: ' + (Q.pref === 'auto' ? 'Otomatis (' + QN[Q.lv] + ')' : QN[Q.lv]) }
  function setQPref(v) { Q.pref = v; Q.slow = 0; Q.ema = 16.7; Q.settle = 90; if (v !== 'auto') Q.lv = v; else Q.lv = 0; try { localStorage.setItem('fbq', String(v)); localStorage.removeItem('fbqa') } catch (e) { /* abaikan */ } applyQ() }
  function watchPerf(rawMs) { // dipanggil tiap frame dengan jeda antar-frame asli
    if (Q.pref !== 'auto' || document.hidden) return
    if (Q.settle > 0) { Q.settle--; return }
    if (rawMs > 250) return // tab baru dibuka kembali / layar terkunci: abaikan
    Q.ema += (rawMs - Q.ema) * .08
    const lim = Q.lv >= 1 ? 40 : 24 // lv0: di bawah ±42fps -> turun; lv1: di bawah ±25fps -> turun (lv2 sudah 30fps penuh)
    if (Q.ema > lim && Q.lv < 2) { if (++Q.slow > 50) { Q.lv++; Q.slow = 0; Q.ema = 16.7; Q.settle = 120; try { localStorage.setItem('fbqa', String(Q.lv)) } catch (e) { /* abaikan */ } applyQ() } } else Q.slow = Math.max(0, Q.slow - 2)
  }

  // ================= layout: SELALU landscape (HP berdiri otomatis diputar lewat CSS) =================
  let started = false
  const L = { left: 0, top: 0, bw: 1280, bh: 640, rot: false, iw: 1, k: 1 }
  function layout() {
    const vv = window.visualViewport, iw = vv ? Math.round(vv.width * vv.scale) : innerWidth, ih = vv ? Math.round(vv.height * vv.scale) : innerHeight, rot = false, SW = iw, SH = ih
    stage.style.width = SW + 'px'; stage.style.height = SH + 'px'; stage.style.transform = rot ? `translate(${iw}px,0) rotate(90deg)` : 'none'
    const bw = Math.min(SW, SH * 2), bh = bw / 2
    Object.assign(L, { left: (SW - bw) / 2, top: (SH - bh) / 2, bw, bh, rot, iw })
    box.style.left = L.left + 'px'; box.style.top = L.top + 'px'; box.style.width = bw + 'px'; box.style.height = bh + 'px'
    const ub = clamp(Math.min(SW / 800, SH / 400), .6, 2.1) + 'px'; stage.style.setProperty('--u', ub); stage.style.setProperty('--ub', ub)
    let dpr = Math.min(devicePixelRatio || 1, 2); const maxPx = Q.lv >= 2 ? 960 : Q.lv === 1 ? 1280 : 1920; if (bw * dpr > maxPx) dpr = maxPx / bw // makin rendah kualitas, makin kecil resolusi kanvas (hemat fill-rate GPU)
    L.k = bw * dpr / W; cv.width = Math.round(W * L.k); cv.height = Math.round(H * L.k); ART.setScale(L.k)
  }
  const portrait = () => innerHeight > innerWidth
  function rotCheck() {
    const need = started && portrait() && FbRoom.role === 'play'; $('rot').classList.toggle('hide', !need)
    if (need && S.run && !S.paused) setPause(true)
  }
  addEventListener('resize', () => { layout(); rotCheck() }); window.visualViewport?.addEventListener('resize', layout); document.addEventListener('fullscreenchange', () => setTimeout(layout, 250))
  addEventListener('orientationchange', () => setTimeout(() => { layout(); rotCheck() }, 150))
  const toLogical = (e) => { const sx = L.rot ? e.clientY : e.clientX, sy = L.rot ? L.iw - e.clientX : e.clientY; return [(sx - L.left) / L.bw * W, (sy - L.top) / L.bh * H] }
  const toStage = (e) => (L.rot ? [e.clientY, L.iw - e.clientX] : [e.clientX, e.clientY])

  // ================= kontrol =================
  const mkc = () => ({ l: 0, r: 0, u: 0, d: 0, k: 0, p: 0, s: 0, a: 0, w: 0, ax: 0, ay: 0 })
  const ctl = [mkc(), mkc()]
  const clr = () => { for (const c of ctl) Object.assign(c, mkc()) }
  let S = { mode: null, g: null, pen: null, run: false, paused: false, two: false }
  const KEYS = {
    KeyA: [0, 'l'], KeyD: [0, 'r'], KeyW: [0, 'u'], KeyS: [0, 'd'], KeyF: [0, 'k'], KeyJ: [0, 'k'], KeyG: [0, 'p'], KeyK: [0, 'p'], ShiftLeft: [0, 's'], KeyH: [0, 's'], KeyE: [0, 'a'], KeyC: [0, 'a'], KeyQ: [0, 'w'], Tab: [0, 'w'],
    ArrowLeft: [1, 'l'], ArrowRight: [1, 'r'], ArrowUp: [1, 'u'], ArrowDown: [1, 'd'], Enter: [1, 'k'], KeyL: [1, 'k'], Slash: [1, 'p'], ShiftRight: [1, 's'], Period: [1, 'a'], Comma: [1, 'w']
  }
  const keyOf = (code) => {
    let m = KEYS[code]; if (!m) { if (code === 'Space' || code === 'KeyZ') m = [0, 'k']; else if (code === 'KeyX') m = [0, 'p']; else return null }
    return S.two ? m : [0, m[1]] // 1 pemain: kedua set tombol milik pemain 1
  }
  const tacTeam = (p) => (S.online ? S.me : S.two ? p : S.g && !S.g.human[0] && S.g.human[1] ? 1 : 0)
  const meP = (p) => (S.online ? S.me : p)
  const paintAuto = () => {
    for (const b of pad.querySelectorAll('.pt')) {
      if (b.classList.contains('pk')) { if (S.g && S.g.tac) b.textContent = (TACN[S.g.tac[tacTeam(+b.dataset.p)]] || 'TAKTIK').toUpperCase(); continue }
      const on = !S.g || S.g.autoSw[meP(+b.dataset.p)] !== false; b.classList.toggle('on2', on); b.textContent = on ? 'AUTO' : 'MANUAL'
    }
  }
  const cycleTac = (p) => {
    if (!S.g || S.mode !== 'match') return
    if (S.online && S.me) return FbNet.send({ tac: 1 })
    const t = tacTeam(p), ks = F.TAC_KEYS, nx = ks[(ks.indexOf(S.g.tac[t]) + 1) % ks.length]
    F.setTactic(S.g, t, nx); paintAuto(); toast((S.two ? 'P' + (t + 1) + ' · ' : '') + 'Taktik: ' + TACN[nx], 1600)
  }
  const toggleAuto = (p) => { if (!S.g || S.mode !== 'match') return; if (S.online && S.me) return FbNet.send({ auto: 1 }); const i = S.two ? p : 0; S.g.autoSw[i] = !(S.g.autoSw[i] !== false); paintAuto(); toast((S.two ? 'P' + (i + 1) + ': ' : '') + (S.g.autoSw[i] ? 'Ganti pemain otomatis AKTIF' : 'Ganti pemain MANUAL'), 1400) }
  addEventListener('keydown', (e) => {
    if (S.run && !S.paused && S.mode === 'match' && !e.repeat && (e.code === 'KeyR' || e.code === 'KeyN')) { e.preventDefault(); cycleTac(e.code === 'KeyN' ? 1 : 0); return }
    if (S.run && !S.paused && S.mode === 'match' && !e.repeat && (e.code === 'KeyT' || e.code === 'KeyM')) { e.preventDefault(); toggleAuto(e.code === 'KeyM' ? 1 : 0); return }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (S.run) setPause(!S.paused); return }
    if (S.g && S.g.phase === 'intro' && ['Space', 'Enter'].includes(e.code)) { e.preventDefault(); F.skip(S.g); return }
    if (S.run && !S.paused && S.mode === 'match' && S.g && S.g.phase === 'replay') { const m = keyOf(e.code); if (m && !e.repeat && (m[1] === 'k' || m[1] === 'p')) { e.preventDefault(); rSkip(m[0]) } return } // replay: tombol tembak / oper = lewati
    if (!S.run || S.paused) return
    const m = keyOf(e.code); if (!m) return
    e.preventDefault(); if (e.repeat) return
    ctl[m[0]][m[1]] = 1; if (m[1] === 'u') keeperDive(m[0], 'u'); else if (m[1] === 'l' || m[1] === 'r') keeperDive(m[0], m[1])
  })
  addEventListener('keyup', (e) => { const m = keyOf(e.code); if (m) ctl[m[0]][m[1]] = 0 })
  addEventListener('blur', clr)
  addEventListener('touchstart', () => { if (!touch) { touch = true; padShow() } }, { passive: true })
  const offs = (el) => { let x = 0, y = 0; while (el && el !== stage) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent } return [x, y] }
  // tombol sentuh: LARI (tahan), OPER, SERANG (tekel), TEMBAK (tahan = lebih keras)
  for (const b of pad.querySelectorAll('.pb')) {
    const p = +b.dataset.p, a = b.dataset.a
    if (b.classList.contains('pt')) { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.contains('pk') ? cycleTac(p) : toggleAuto(p) }); b.addEventListener('contextmenu', (e) => e.preventDefault()); continue }
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId) } catch {} b.classList.add('on'); ctl[p][a] = 1; if (a === 'k' && S.pen) keeperDive(p, 'k') })
    const up = () => { b.classList.remove('on'); ctl[p][a] = 0 }
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up)
    b.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  // joystik analog
  for (const d of pad.querySelectorAll('.stick')) {
    const p = +d.dataset.p, nub = d.querySelector('.nub'); let id = null
    const set2 = (e) => {
      const [ox, oy] = offs(d), R = d.offsetWidth / 2, [sx, sy] = toStage(e)
      let vx = (sx - ox - R) / R, vy = (sy - oy - R) / R; const m = Math.hypot(vx, vy); if (m > 1) { vx /= m; vy /= m }
      ctl[p].ax = vx; ctl[p].ay = -vy; nub.style.transform = `translate(${vx * R * .5}px,${vy * R * .5}px)`
    }
    const off = () => { id = null; ctl[p].ax = ctl[p].ay = 0; nub.style.transform = '' }
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; try { d.setPointerCapture(id) } catch {} set2(e) })
    d.addEventListener('pointermove', (e) => { if (id === e.pointerId) set2(e) })
    d.addEventListener('pointerup', off); d.addEventListener('pointercancel', off); d.addEventListener('lostpointercapture', off)
  }
  const padShow = () => { pad.classList.toggle('pen', !!S && S.mode === 'pen'); paintAuto(); pad.classList.toggle('hide', !(touch && S.run && !(S.g && (S.g.phase === 'intro' || S.g.phase === 'replay')))) }
  // vektor gerak (tombol arah + joystik); atas layar = sisi jauh lapangan (+z)
  const vec = (c) => { let x = c.r - c.l + c.ax, y = c.u - c.d + c.ay; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m } return [x, y] }
  // penalti: bidik / menyelam
  const penShooter = () => F.shooter(S.pen), keeperTeam = () => 1 - penShooter()
  function keeperDive(p, a) {
    const s = S.pen; if (!s || !S.run || S.paused || (s.phase !== 'aim' && s.phase !== 'fly') || s.shot && s.shot.t > s.shot.fly * .5) return
    const kt = keeperTeam(); if (!s.human[kt] || (S.two ? p !== kt : p !== 0)) return
    const c = ctl[p], [vx, vy] = vec(c); F.penDive(s, c.l || a === 'l' || vx < -.4 ? 440 : c.r || a === 'r' || vx > .4 ? 840 : 640, c.u || a === 'u' || vy > .5 ? 262 : 392)
  }
  cv.addEventListener('pointerdown', (e) => { if (S.g && S.g.phase === 'intro') F.skip(S.g); canvasPoint(e, true) }); cv.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') canvasPoint(e, false) })
  function canvasPoint(e, down) {
    const s = S.pen; if (!s || !S.run || S.paused || s.phase === 'result') return
    const [x, y] = toLogical(e), sh = penShooter()
    if (s.human[sh]) { if (s.phase === 'aim') { s.aim.x = clamp(x, F.GX0 - 60, F.GX1 + 60); s.aim.y = clamp(y, F.GBAR - 50, F.GGND) } }
    else if (down && s.human[1 - sh]) F.penDive(s, x, y)
  }
  $('skip').onclick = () => { if (S.online && S.me) FbNet.send({ skip: 1 }); else if (S.g) F.skip(S.g) }
  // ----- replay: tiap pemain manusia punya tombol LEWATI; replay berhenti lebih awal hanya bila semua pemain manusia sudah melewati (komputer otomatis setuju) -----
  function rSkip(p) {
    const g = S.g; if (!g || g.phase !== 'replay') return
    const team = S.two ? p : g.human[0] ? 0 : 1
    if (F.replaySkip(g, team)) { SFX.click(); paintRSkip(g, true) }
  }
  function paintRSkip(g, force) {
    const R = g.rp; if (!R) return
    const key = R.skip.join() + (S.two ? 'T' : 'S'); if (!force && S.rkey === key) return; S.rkey = key
    for (const t of [0, 1]) {
      const b = $('rskip' + t), team = S.two ? t : g.human[0] ? 0 : 1, done = R.skip[team]
      b.classList.toggle('done', !!done); b.disabled = !!done
      b.textContent = done ? (S.two && !(R.skip[0] && R.skip[1]) ? 'P' + (t + 1) + ' ✓ menunggu lawan' : 'Melanjutkan…') : S.two ? 'P' + (t + 1) + ' · Lewati ›' : 'Lewati replay ›'
    }
  }
  $('rskip0').onclick = () => rSkip(0); $('rskip1').onclick = () => rSkip(1)

  // ================= HUD / menu =================
  const syncMute = () => { const h = window.GIcon.mute(SFX.muted); $('bmute').innerHTML = h; $('mmute').innerHTML = h }
  const toast = (t, ms = 1800) => { const el = $('toast'); el.textContent = t; el.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hide'), ms) }
  for (const id of ['bmute', 'mmute']) $(id).onclick = () => { SFX.toggle(); syncMute(); SFX.click() }
  const fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled)
  function fullscreen(on) {
    try {
      const d = document, el = d.documentElement
      if (on) { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); screen.orientation?.lock?.('landscape').catch(() => {}) } else (d.exitFullscreen || d.webkitExitFullscreen)?.call(d)
    } catch {}
  }
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement)
  for (const id of ['bfs', 'mfs']) { $(id).innerHTML = ico(IC.fs); if (!fsOK) $(id).classList.add('hide'); $(id).onclick = () => { fullscreen(!isFs()); SFX.click() } }
  $('bpause').innerHTML = ico(IC.pause)
  addEventListener('game-start', () => { started = true; if (touch && fsOK && !isFs()) fullscreen(true); rotCheck() })

  const TEAMS = F.TEAMS
  $('teams').innerHTML = TEAMS.map((t, i) => `<button type="button" data-i="${i}" style="--c:${t.c1}" aria-label="${t.name}" title="${t.name}"></button>`).join('')
  function paintMenu() {
    for (const b of $('teams').children) b.classList.toggle('on', +b.dataset.i === set.team)
    $('tname').textContent = TEAMS[set.team].name
    for (const b of $('lvl').children) b.classList.toggle('on', b.dataset.v === set.level)
    for (const b of $('dur').children) b.classList.toggle('on', +b.dataset.v === set.dur)
    for (const b of $('form').children) b.classList.toggle('on', b.dataset.v === set.form)
    for (const b of $('tac').children) b.classList.toggle('on', b.dataset.v === set.tac)
    $('keys').innerHTML = touch ? 'Layar sentuh: joystik kiri untuk bergerak. TEMBAK (tahan = lebih keras, hanya menendang). OPER: ketuk = oper otomatis, tahan = atur kecepatan oper (bar biru, penuh = bola lambung). Panah di lantai hanya muncul saat kamu menahan TEMBAK / OPER (arah bola mengikuti joystik). Setiap gol dan pelanggaran (kecuali offside) diputar ulang seperti di FIFA: kamera siaran lalu gerak lambat dari sudut lain. Ketuk LEWATI untuk melewatinya (di mode 2 pemain, replay baru berhenti bila kedua pemain melewati). Saat bola keluar / pelanggaran, semua pemain berbaris dulu baru bisa dioper. Saat lemparan, sepak pojok, tendangan gawang/bebas, penalti, atau kiper memegang bola: gerakkan joystik untuk memilih rekan / arah tembak lalu tekan OPER atau TEMBAK. SERANG (tekel), GANTI (pindah pemain), LARI (tahan). Ada offside (garis kuning = garis offside, pemain yang menyentuh bola dari posisi offside = tendangan bebas untuk lawan), tembok tendangan bebas, dan menekel dari belakang = pelanggaran. Setelah bola keluar / offside / pelanggaran semua pemain menata formasi dan menatap pemegang bola.' : 'Keyboard: <b>WASD</b> / <b>panah</b> bergerak, <b>F</b> / <b>Spasi</b> tembak (tahan = keras), <b>G</b> oper (tahan = atur kecepatan), panah di lantai hanya muncul saat menahan tembak / oper; saat restart (setelah semua pemain berbaris) / kiper pegang bola arahkan dengan <b>WASD</b> lalu <b>G</b> / <b>F</b>, <b>E</b> serang (tekel), <b>Q</b> ganti pemain, <b>T</b> auto/manual, <b>R</b> ganti taktik, <b>Shift</b> lari. <b>P</b> jeda.'
    syncMute()
  }
  $('teams').onclick = (e) => { const b = e.target.closest('button'); if (b) { set.team = +b.dataset.i; save(); paintMenu(); SFX.click() } }
  $('lvl').onclick = (e) => { const b = e.target.closest('button'); if (b) { set.level = b.dataset.v; save(); paintMenu(); SFX.click() } }
  $('form').onclick = (e) => { const b = e.target.closest('button'); if (b) { set.form = b.dataset.v; save(); paintMenu(); SFX.click() } }
  $('tac').onclick = (e) => { const b = e.target.closest('button'); if (b) { set.tac = b.dataset.v; save(); paintMenu(); SFX.click() } }
  $('dur').onclick = (e) => { const b = e.target.closest('button'); if (b) { set.dur = +b.dataset.v; save(); paintMenu(); SFX.click() } }
  $('mgo').onclick = () => { if (FbRoom.role !== 'play') return; if (FbRoom.pvp) return ready(); SFX.click(); set.level = FbRoom.level || set.level; newMode('quick'); $('igo').onclick() }
  FbRoom.on('role', (r) => { if (r === 'play') { if (FbRoom.pvp) onlineMenu(); paintMenu(); rotCheck() } else $('rot').classList.add('hide') })
  FbRoom.on('over', (res) => { if (S.online && S.run && !S.done) { S.done = true; chatShow(false); $('pause').classList.add('hide'); return onlineResult(res ? res.winner : null, res && res.text) } if (S.run && !S.done && S.mode === 'match') { S.done = true; $('pause').classList.add('hide'); chatShow(false); const c = cfg, sc = S.g.score; showResult({ kind: 'lose', title: 'Pertandingan berakhir', n0: c.teams[0].name, n1: c.teams[1].name, score: sc[0] + ' – ' + sc[1], sub: (FbRoom.st && FbRoom.st.result && FbRoom.st.result.text) || 'Ruang ditutup server.', next: { label: '', go() {} } }) } })
  const beat = () => { const g = S.g; if (FbRoom.pvp) { FbRoom.sync({ ping: 1, lost: net.lost || undefined }); if (FbRoom.you) return } if (S.run && S.mode === 'match' && g) FbRoom.sync({ s: g.score.slice(), c: Math.floor(g.clock / g.T * 5400), p: !!S.paused && !S.online, t: set.team, o: TEAMS.indexOf(cfg.teams[1]) }) }
  setInterval(beat, 6000)

  // ================= online 2 pemain =================
  const net = { on: false, lost: 0, sdp: '', hello: null, q: [], last: '', sent: 0 }
  function onlineMenu() {
    $('menu').querySelector('.modes').style.display = 'none'; $('lvl').parentNode.style.display = 'none'
    if (FbRoom.you) { $('dur').parentNode.style.display = 'none' } // lama main ditentukan pembuat ruang
    $('mgo').textContent = 'Siap main'; beat()
  }
  const link = { open() { net.lost = 0; if (FbRoom.you) FbNet.send({ hello: { team: set.team, form: set.form, tac: set.tac } }) }, msg: onMsg, lost() { net.lost = S.run ? 1 : 0; if (S.run) toast('Koneksi ke lawan terputus. Bila lawan tidak kembali, kamu menang otomatis.', 6000); else { net.on = false; $('mgo').disabled = false; $('mgo').textContent = 'Gagal tersambung · coba lagi' } beat() } }
  async function ready() {
    SFX.click(); net.on = true; $('mgo').disabled = true; $('mgo').textContent = 'Menyambungkan ke lawan…'
    if (FbRoom.you) { const sdp = await FbNet.offer(link); FbRoom.sync({ sdp }) } else onRtc(FbRoom.st.rtc)
  }
  async function onRtc(sdp) {
    if (!net.on || !sdp || sdp === net.sdp) return
    net.sdp = sdp
    try { if (FbRoom.you) await FbNet.accept(sdp); else FbRoom.sync({ sdp: await FbNet.answer(sdp, link) }) } catch (e) { console.error(e); link.lost() }
  }
  FbRoom.on('rtc', onRtc)
  function begin(teams, theme, extra) {
    const c = { mode: 'online', online: true, label: 'Online', teams: teams.map((i) => TEAMS[i]), human: [true, true], theme, level: 'sedang', sub: [] }
    cfg = Object.assign(c, extra); $('menu').classList.add('hide'); $('res').classList.add('hide'); dispatchEvent(new Event('game-start'))
  }
  function onMsg(m) {
    const me = FbRoom.you
    if (me === 0) {
      const g = S.online ? S.g : null
      if (m.hello && !g) {
        const h = m.hello, n = TEAMS.length, t1 = TEAMS[h.team] && h.team !== set.team ? h.team : (set.team + 1) % n, theme = pickT()
        begin([set.team, t1], theme, { forms: [set.form, h.form], tacs: [set.tac, h.tac] })
        FbNet.send({ start: { teams: [set.team, t1], theme } }); startMatch(cfg)
      } else if (!g) return
      else if (m.c) net.q.push(m.c)
      else if (m.tac) { const ks = F.TAC_KEYS; F.setTactic(g, 1, ks[(ks.indexOf(g.tac[1]) + 1) % ks.length]) }
      else if (m.auto) g.autoSw[1] = g.autoSw[1] === false
      else if (m.skip) F.skip(g)
    } else if (m.start) {
      begin(m.start.teams, m.start.theme); chatReset(); FX.clear(); FX.world = true; ART.init(cfg.theme, cfg.teams); hudNames(cfg)
      S = { mode: 'match', g: null, wait: { map: {}, teams: cfg.teams }, online: true, me: 1, pen: null, run: true, paused: false, two: false, done: false, ui: '' }
      FbRoom.started(); net.last = ''
      $('marks').classList.add('hide'); pad.classList.remove('two'); $('who1').classList.add('hide'); camShow(false); $('bcam').classList.add('hide'); $('rskips').classList.add('hide'); SFX.crowd(.25)
    } else if (S.online && m.s) {
      const first = !S.g, m2 = S.g || S.wait
      FbNet.state(m2, m.s); S.g = m2; F.side(m2); if (first) { syncUI(); paintAuto() }
      for (const [i, v] of [...$('sb').querySelectorAll('.sc b')].entries()) v.textContent = m2.score[i]
    } else if (S.online && S.g && m.e) evMatch(m.e, FbNet.value(S.g, m.d))
  }
  const BTN = ['sprint', 'shoot', 'pass', 'attack', 'swap']
  function onlineFrame(dt) { // true = HP ini tidak menghitung pertandingan (tamu)
    const g = S.g
    if (!S.me) {
      const q = net.q
      while (q.length > 1 && BTN.every((k) => q[0][k] === q[1][k])) q.shift()
      if (q.length) Object.assign(g.ctrl[1], q.shift())
      return false
    }
    const c = ctl[0], [mx, mz] = vec(c), o = { mx: +mx.toFixed(2), mz: +mz.toFixed(2), sprint: !!c.s, shoot: !!c.k, pass: !!c.p, attack: !!c.a, swap: !!c.w }, str = JSON.stringify(o)
    if (str !== net.last) { net.last = str; FbNet.send({ c: o }) }
    for (const p of g.P) { p.x += (p.vx || 0) * dt; p.z += (p.vz || 0) * dt }
    g.ball.x += g.ball.vx * dt; g.ball.z += g.ball.vz * dt
    return true
  }
  function sendState(g) { const now = performance.now(); if (now - net.sent > 48) { net.sent = now; FbNet.send({ s: FbNet.pack(g, g) }, true) } }
  function onlineResult(w, sub) {
    const c = cfg, me = S.me, sc = S.g ? S.g.score : [0, 0]
    const kind = w === null || w === undefined ? 'draw' : w === me ? 'win' : 'lose'
    showResult({ kind, title: { draw: 'Seri', win: 'Kamu menang!', lose: 'Kamu kalah' }[kind], n0: c.teams[0].name, n1: c.teams[1].name, score: sc[0] + ' – ' + sc[1], sub: sub || '', next: { label: '', go() {} } })
  }
  $('menu').querySelector('.modes').onclick = (e) => { const b = e.target.closest('.mode'); if (b) { SFX.click(); newMode(b.dataset.mode) } }

  // ================= kamera: mode + offset =================
  const CAMS = [['back', 'Jarak belakang', 60, 400, 5], ['height', 'Tinggi kamera', 40, 320, 5], ['side', 'Geser samping', -160, 160, 5], ['fov', 'Zoom', 500, 1200, 20], ['follow', 'Ikut berputar', 0, 100, 5]]
  const camPanel = $('campanel')
  camPanel.querySelector('.cs').innerHTML = CAMS.map(([k, n, lo, hi, st]) => `<label>${n}<output id="cv-${k}"></output><input type="range" id="cr-${k}" min="${lo}" max="${hi}" step="${st}"></label>`).join('')
  const camVal = (k) => (k === 'follow' ? Math.round(set.cam.follow * 100) : Math.round(set.cam[k]))
  function paintCam() {
    for (const b of $('cammode').children) b.classList.toggle('on', b.dataset.v === set.cam.mode)
    for (const [k] of CAMS) { $('cr-' + k).value = camVal(k); $('cv-' + k).textContent = camVal(k) + (k === 'follow' ? '%' : '') }
    camPanel.classList.toggle('flat', set.cam.mode === 'atas')
  }
  function camApply() { ART.setCam(set.cam); paintCam(); save() }
  function camMode(m) { set.cam.mode = 'atas'; camApply() }
  for (const [k] of CAMS) $('cr-' + k).addEventListener('input', (e) => { set.cam[k] = k === 'follow' ? +e.target.value / 100 : +e.target.value; camApply() })
  $('cammode').onclick = (e) => { const b = e.target.closest('button'); if (b) { SFX.click(); camMode(b.dataset.v) } }
  $('camreset').onclick = () => { SFX.click(); const m = set.cam.mode; set.cam = Object.assign(ART.camDefaults(), { mode: m }); camApply() }
  $('bcam').innerHTML = ico(IC.cam)
  const camShow = (v) => { camPanel.classList.toggle('hide', !v); $('bcam').classList.toggle('on', v); if (v) paintCam() }
  $('bcam').onclick = () => { SFX.click(); camShow(camPanel.classList.contains('hide')) }
  $('camx').onclick = () => { SFX.click(); camShow(false) }
  paintCam()

  // ================= alur permainan =================
  const THEMES = ['siang', 'senja', 'malam'], pickT = () => THEMES[(Math.random() * 3) | 0]
  const others = (n, mine) => { const a = TEAMS.map((t, i) => i).filter((i) => i !== mine).sort(() => Math.random() - .5); return a.slice(0, n).map((i) => TEAMS[i]) }
  let cfg = null, tour = null, demo = null
  function newMode(mode) {
    const mine = TEAMS[set.team]
    if (mode === 'tourn') { const [a, b] = others(2, set.team); tour = { stage: 0, opp: [a, b] }; return setup(tourCfg()) }
    if (mode === 'two') return setup({ mode, label: '2 Pemain', teams: [mine, others(1, set.team)[0]], human: [true, true], theme: pickT(), sub: ['Pemain 1', 'Pemain 2'] })
    if (mode === 'pen') return setup({ mode, label: 'Adu Penalti', teams: [mine, others(1, set.team)[0]], human: [true, false], theme: pickT(), sub: ['Kamu', 'Komputer · ' + LNAME[set.level]] })
    setup({ mode: 'quick', label: 'Pertandingan Cepat', teams: [mine, others(1, set.team)[0]], human: [true, false], theme: pickT(), sub: ['Kamu', 'Komputer · ' + LNAME[set.level]] })
  }
  function tourCfg() {
    const fin = tour.stage === 1, li = Math.min(2, LEVELS.indexOf(set.level) + (fin ? 1 : 0)), lv = LEVELS[li]
    return { mode: 'tourn', label: fin ? 'Final' : 'Semifinal', teams: [TEAMS[set.team], tour.opp[tour.stage]], human: [true, false], level: lv, theme: fin ? 'malam' : 'senja', sub: ['Kamu', 'Komputer · ' + LNAME[lv]] }
  }
  function setup(c) {
    cfg = c; cfg.level = cfg.level || set.level; S.two = c.mode === 'two'
    $('istage').textContent = c.label; $('ib0').style.setProperty('--c', c.teams[0].c1); $('ib1').style.setProperty('--c', c.teams[1].c1)
    $('in0').textContent = c.teams[0].name; $('in1').textContent = c.teams[1].name; $('ir0').textContent = c.sub[0]; $('ir1').textContent = c.sub[1]
    const kb = c.mode === 'two' ? 'Pemain 1: WASD + F tembak, G oper, E serang, Q ganti, Shift lari. Pemain 2: panah + Enter tembak, / oper, . serang, , ganti, Shift kanan lari.' : 'WASD / panah bergerak, F / Spasi tembak, G oper, Shift lari.'
    $('ihint').textContent = c.mode === 'pen' ? (touch ? 'Sentuh gawang untuk membidik, tahan tombol tendang untuk tenaga, lepas untuk menembak. Saat menjaga, sentuh arah untuk menyelam.' : 'Gerakkan mouse / panah untuk membidik, tahan tendang untuk tenaga, lepas untuk menembak. Saat menjaga, tekan arah untuk menyelam.')
      : c.mode === 'two' ? (touch ? 'Pemain 1 di kiri layar, pemain 2 di kanan. Joystik untuk bergerak, TEMBAK / OPER / SERANG / GANTI / LARI di sampingnya.' : kb) : touch ? 'Joystik kiri untuk bergerak. TEMBAK (tahan untuk tembakan keras), OPER ke rekan (ketuk = otomatis, tahan = atur kecepatan, penuh = lambung), SERANG untuk menekel, GANTI untuk pindah ke pemain terdekat (AUTO = otomatis), LARI untuk berlari cepat.' : kb + ' Tahan tembak untuk tembakan keras.'
    $('menu').classList.add('hide'); $('res').classList.add('hide'); $('intro').classList.remove('hide'); $('igo').focus?.()
  }
  $('igo').onclick = () => { SFX.click(); $('intro').classList.add('hide'); cfg.mode === 'pen' ? startPen(cfg, false) : startMatch(cfg) }
  $('iback').onclick = () => { SFX.back(); toMenu() }
  const crest = (el, t) => { el.style.setProperty('--c1', t.c1); el.style.setProperty('--c2', t.c2); el.style.setProperty('--c3', t.c3) }
  function hudNames(c) {
    $('n0').textContent = c.teams[0].code; $('n1').textContent = c.teams[1].code
    for (const [i, el] of [...$('sb').querySelectorAll('.cr')].entries()) crest(el, c.teams[i])
    $('s0').textContent = $('s1').textContent = '0'; $('clk').textContent = '00:00'
  }
  function startMatch(c, secs) {
    chatReset()
    FX.clear(); FX.world = true; ART.init(c.theme, c.teams); hudNames(c)
    const g = F.create({ teams: c.teams, human: c.human, level: c.level, secs: secs || set.dur, theme: c.theme, forms: c.forms || [0, 1].map((t) => (c.human[t] ? set.form : undefined)), tacs: c.tacs || [0, 1].map((t) => (c.human[t] ? set.tac : undefined)), replay: !c.online, on: evMatch }); g.two = c.mode === 'two'
    S = { mode: 'match', g, pen: null, run: true, paused: false, two: c.mode === 'two', online: !!c.online, me: 0, done: false, ui: '' }
    net.q = []
    FbRoom.started(); beat()
    $('marks').classList.add('hide'); pad.classList.toggle('two', S.two); $('who1').classList.toggle('hide', !S.two); camShow(false); $('bcam').classList.add('hide'); stage.classList.remove('rp'); $('rskips').classList.add('hide'); $('rskips').classList.toggle('two', S.two); syncUI(); SFX.crowd(.25)
  }
  function startPen(c, tie) {
    chatReset()
    FX.clear(); FX.world = false; ART.init(c.theme, c.teams); hudNames(c)
    const s = F.createPen({ teams: c.teams, human: c.human, level: c.level, on: evPen })
    S = { mode: 'pen', g: null, pen: s, run: true, paused: false, two: c.mode === 'two', done: false, tie, wh: false, seen: '' }
    camShow(false); $('bcam').classList.add('hide'); $('hud').classList.remove('hide'); $('marks').classList.remove('hide'); $('who0').classList.add('hide'); $('who1').classList.add('hide'); $('clk').textContent = 'PEN'; padShow(); pad.classList.toggle('two', S.two); SFX.crowd(.3)
  }
  function toMenu() {
    S = { mode: null, g: null, pen: null, run: false, paused: false, two: false }
    clr(); $('skip').classList.add('hide'); camShow(false); stage.classList.remove('rp'); $('rskips').classList.add('hide')
    $('hud').classList.add('hide'); $('pad').classList.add('hide'); $('intro').classList.add('hide'); $('res').classList.add('hide'); $('pause').classList.add('hide'); $('menu').classList.remove('hide')
    SFX.crowd(0); FX.clear(); newDemo(); paintMenu()
  }
  function newDemo() { FX.world = true; ART.init('senja', [TEAMS[set.team], TEAMS[(set.team + 2) % 6]]); demo = F.create({ teams: [TEAMS[set.team], TEAMS[(set.team + 2) % 6]], human: [false, false], level: 'sedang', secs: 99999, intro: false, on: () => {} }) }
  function setPause(v) {
    if (!S.run) return; S.paused = v; pausedAt = v ? Date.now() : 0; $('pwarn').textContent = S.online ? 'Pertandingan online tetap berjalan.' : ''; $('pause').querySelector('h2').textContent = S.online ? 'Menu' : 'Jeda'; setTimeout(beat, 0); $('pause').classList.toggle('hide', !v); $('bpause').innerHTML = ico(v ? IC.play : IC.pause); if (v) SFX.crowd(0); else SFX.crowd(.25)
    clr()
  }
  $('bpause').onclick = () => { SFX.click(); setPause(!S.paused) }
  $('pres').onclick = () => { SFX.click(); setPause(false) }
  const PS = [[.85, 'Kecil'], [1, 'Sedang'], [1.2, 'Besar'], [1.4, 'Sangat besar']]
  const paintPS = () => { const k = PS.findIndex((v) => v[0] === set.ps); if (k < 0) set.ps = 1; const v = PS[PS.findIndex((v) => v[0] === set.ps)]; $('pad').style.setProperty('--ps', v[0]); $('pps').textContent = 'Ukuran tombol: ' + v[1] }
  $('pps').onclick = () => { SFX.click(); const k = PS.findIndex((v) => v[0] === set.ps); set.ps = PS[(k + 1) % PS.length][0]; save(); paintPS() }
  paintPS()
  const GX = [[0, 'Normal'], [18, 'Agak ke tengah'], [36, 'Ke tengah'], [54, 'Paling tengah']], GY = [[0, 'Normal'], [16, 'Agak naik'], [32, 'Naik'], [48, 'Paling atas']]
  for (const [id, key, list, label] of [['pgx', 'gx', GX, 'Tombol samping: '], ['pgy', 'gy', GY, 'Tinggi tombol: ']]) {
    const b = document.createElement('button'); b.id = id; b.type = 'button'; $('pps').after(b)
    const paint = () => { const v = list.find((x) => x[0] === set[key]) || list[0]; set[key] = v[0]; pad.style.setProperty('--' + key, v[0]); b.textContent = label + v[1] }
    b.onclick = () => { SFX.click(); set[key] = list[(list.findIndex((x) => x[0] === set[key]) + 1) % list.length][0]; save(); paint() }
    paint()
  }
  $('pq').onclick = () => { SFX.click(); const order = ['auto', 0, 1, 2]; setQPref(order[(order.indexOf(Q.pref) + 1) % 4]) }
  $('psur').onclick = () => { SFX.back(); forfeit('menyerah') }
  // ===== jeda terlalu lama = kalah =====
  const PAUSE_MAX = 60
  let pausedAt = 0
  function pauseWatch() {
    $('chatb').classList.toggle('hide', !(S.run && S.mode === 'match' && !S.paused && !(S.g && S.g.phase === 'intro')) || !chatp.classList.contains('hide'))
    if (!S.run || !S.paused || !pausedAt) return
    const left = PAUSE_MAX - Math.floor((Date.now() - pausedAt) / 1000)
    if (S.online) return
    if (left <= 0) return forfeit('jeda')
    $('pwarn').textContent = left <= 30 ? `Jeda terlalu lama: kalah otomatis dalam ${left} dtk` : ''
  }
  setInterval(pauseWatch, 500)
  function forfeit(why) {
    if (!S.run) return
    const c = cfg, g = S.g, sc = g ? g.score : [0, 0]
    $('pause').classList.add('hide'); pausedAt = 0; chatShow(false)
    S.done = true; FbRoom.resign()
    showResult({ kind: 'lose', title: why === 'jeda' ? 'Kalah: jeda terlalu lama' : 'Kamu menyerah', n0: c.teams[0].name, n1: c.teams[1].name, score: sc[0] + ' – ' + sc[1], sub: c.teams[1 - (S.me || 0)].name + ' dinyatakan menang.', next: { label: 'Main lagi', go: () => { newMode(c.mode === 'tourn' ? 'tourn' : c.mode); $('igo').onclick() } } })
  }
  // ===== chat (pojok kanan tengah) =====
  const chatp = $('chatp'), chatlog = $('chatlog')
  const QUICK = ['Halo!', 'Good game', 'Ayo serang!', 'Mantap 👏', 'Sial 😅']
  $('chatq').innerHTML = QUICK.map((t) => `<button type="button">${t}</button>`).join('')
  function chatAdd(who, t, cls) { const p = document.createElement('p'); if (cls) p.className = cls; if (who) { const b = document.createElement('b'); b.textContent = who + ': '; p.appendChild(b) } p.appendChild(document.createTextNode(t)); chatlog.appendChild(p); while (chatlog.children.length > 40) chatlog.firstChild.remove(); chatlog.scrollTop = 1e9 }
  function chatShow(v) { chatp.classList.toggle('hide', !v); $('chatb').classList.toggle('hide', v || !(S.run && !S.paused)); if (v) { $('chatdot').classList.add('hide'); if (S.run && !S.paused) setPause(true); $('pause').classList.add('hide'); pausedAt = 0 } }
  function chatReset() { chatShow(false) }
  FbRoom.on('chat', (list) => { chatlog.textContent = ''; chatAdd('', 'Chat ruang. Penonton ikut membaca.', 's'); for (const c of list) chatAdd(c.n, c.t, c.n ? '' : 's'); if (chatp.classList.contains('hide') && list.length && list[list.length - 1].n && S.run) $('chatdot').classList.remove('hide') })
  function chatSend(t) {
    t = String(t || '').trim().slice(0, 120); if (!t) return
    FbRoom.say(t)
  }
  $('chatb').onclick = () => { SFX.click(); chatShow(true) }
  $('chatx').onclick = () => { SFX.click(); chatShow(false); if (S.run && S.paused) setPause(false) }
  $('chatq').onclick = (e) => { const b = e.target.closest('button'); if (b) { SFX.click(); chatSend(b.textContent) } }
  $('chatf').onsubmit = (e) => { e.preventDefault(); chatSend($('chati').value); $('chati').value = '' }
  $('chati').addEventListener('keydown', (e) => e.stopPropagation())
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.run && !S.paused && !S.online) setPause(true); else pauseWatch() })

  // ================= kejadian pertandingan -> suara & efek =================
  const dnY = (y) => 560 - y // FX memakai y ke bawah dengan tanah di 560
  function evMatch(n, d) {
    const g = S.g || demo; if (!g || g !== S.g) return
    if (S.online && !S.me) FbNet.send({ e: n, d: FbNet.pack(g, d) })
    switch (n) {
      case 'kick': FX.z = d.z; SFX.kick(Math.min(1, d.ch)); FX.kick(d.x, dnY(d.y), d.p.fc, Math.min(1, d.ch)); if (d.ch > .85) { FX.shake(3, .1); ART.punch(1) } break
      case 'swing': if (d.ch > .5) SFX.swing(); break
      case 'touch': SFX.touch(d.v); FX.z = d.z; if (d.v > 350) FX.hit(d.x, dnY(d.y), .3); break
      case 'head': SFX.head(d.v); FX.z = d.z; FX.hit(d.x, dnY(d.y), .4); break
      case 'save': SFX.save(d.v); FX.z = d.z; FX.hit(d.x, dnY(d.y), .6, '#c6f432'); break
      case 'bounce': SFX.bounce(d.v); if (d.v > 260) FX.dust(d.x, 3, .8, d.z); break
      case 'post': SFX.post(d.v); FX.z = d.z; FX.post(d.x, dnY(d.y)); FX.shake(4, .2); break
      case 'jump': SFX.jump(); FX.dust(d.p.x, 3, 1, d.p.z); break
      case 'slide': SFX.swing(); FX.dust(d.p.x, 6, 1.4, d.p.z); break
      case 'tackle': SFX.touch(420); if (d.ok) FX.dust(d.o.x, 4, 1, d.o.z); break
      case 'fall': SFX.land(500); FX.dust(d.p.x, 4, 1.2, d.p.z); break
      case 'switch': SFX.switch(); break
      case 'foul': SFX.whistle('start'); FX.dust(d.q.x, 5, 1.2, d.q.z); toast((d.card === 2 ? 'KARTU MERAH' : d.card === 1 ? 'KARTU KUNING' : 'PELANGGARAN') + ' · ' + g.teams[d.p.team].code + ' #' + d.p.num + (d.pen ? ' · PENALTI' : ''), 2200); break
      case 'out': SFX.whistle('start'); break
      case 'offside': SFX.whistle('start'); FX.dust(d.p.x, 3, 1, d.p.z); toast('OFFSIDE · ' + g.teams[d.p.team].code + ' #' + d.p.num + ' · tendangan bebas untuk ' + g.teams[1 - d.p.team].code, 2600); break
      case 'whistle': SFX.whistle(d.kind); break
      case 'replay': SFX.swing(); break
      case 'replay-end': SFX.swing(); break
      case 'sendoff': { const tm = g.teams[d.team]; if (d.left >= 7) toast(tm.code + ' tersisa ' + d.left + ' pemain' + (d.left === 7 ? ' · satu kartu merah lagi = KALAH' : ''), 2600); break }
      case 'forfeit': { toast(g.teams[d.team].name + ' tersisa 6 pemain · DINYATAKAN KALAH', 3200); for (const i of [0, 1]) $('s' + i).textContent = d.score[i]; break }
      case 'half': toast('Babak pertama selesai'); break
      case 'swap': toast('Babak kedua · tim bertukar sisi lapangan', 2600); break
      case 'goal': {
        const t = g.teams[d.team]; SFX.goal(); SFX.net(g.ball.sp); FX.confetti([t.c1, t.c2 === '#f2f2f5' ? '#fff' : t.c2, '#ffe27a', '#fff'], 70); FX.shake(8, .4); FX.flash(.35); ART.punch(1.8)
        const el = $('s' + d.team); el.textContent = g.score[d.team]; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); break
      }
      case 'end': { const [a, b] = d.score; if (a === b) SFX.draw(); break }
    }
  }
  function evPen(n, d) {
    const s = S.pen; FX.z = 0
    switch (n) {
      case 'pwhistle': SFX.pen(); break
      case 'pkick': SFX.kick(d.pow); FX.shake(3, .1); break
      case 'pdive': SFX.jump(); break
      case 'presult': {
        const t = s.teams[d.team]
        if (d.res === 'goal') { SFX.goal(); SFX.net(900); FX.confetti([t.c1, '#ffe27a', '#fff']); FX.fireworks([t.c1, '#fff']); FX.shake(8, .4); FX.flash(.35) }
        else if (d.res === 'save') { SFX.save(700); SFX.groan(); FX.hit(s.keeper.x, s.keeper.y, .8, '#c6f432') }
        else if (d.res === 'post') { SFX.post(900); SFX.ooh(); FX.post(s.ball.x, s.ball.y); FX.shake(5, .2) }
        else SFX.groan()
        $('s' + d.team).textContent = s.goals[d.team]; if (d.res === 'goal') { const el = $('s' + d.team); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop') }
        break
      }
    }
  }
  function marksDom() {
    const s = S.pen, key = s.marks.map((m) => m.join('')).join('|'); if (key === S.seen) return; S.seen = key
    for (let t = 0; t < 2; t++) { const n = Math.max(5, s.marks[t].length + (s.marks[t].length < 5 ? 0 : 1)); $('m' + t).innerHTML = Array.from({ length: n }, (_, i) => `<span class="${s.marks[t][i] || ''}"></span>`).join('') }
  }

  // ================= hasil =================
  function showResult(o) {
    S.run = false; SFX.crowd(0); $('pad').classList.add('hide'); $('hud').classList.add('hide'); $('marks').classList.add('hide')
    $('trophy').innerHTML = ico(IC.cup); $('trophy').style.setProperty('--tc', o.kind === 'win' ? '#ffd45e' : o.kind === 'draw' ? '#c6cedc' : '#6b6c72')
    $('rt').textContent = o.title; $('rn0').textContent = o.n0; $('rn1').textContent = o.n1; $('rs').textContent = o.score; $('rsub').textContent = o.sub || ''
    $('rnext').textContent = o.next.label; $('rnext').onclick = () => { SFX.click(); o.next.go() }; $('rmenu').onclick = () => { SFX.back(); toMenu() }
    $('rnext').classList.add('hide'); $('rmenu').classList.add('hide'); $('rsub').textContent = ((o.sub || '') + ' Ruang selesai — buat ruang baru lewat bot (.football public / teman / bot).').trim() // satu ruang = satu pertandingan
    $('res').classList.remove('hide'); o.kind === 'win' ? (SFX.win(), confetti()) : o.kind === 'lose' ? SFX.lose() : SFX.draw()
  }
  function confetti() {
    const c = $('conf'), x = c.getContext('2d'); c.width = 800; c.height = 400; const cols = ['#ffd45e', '#fff', '#4da3ff', '#23a55a', '#f04747'], P = Array.from({ length: 70 }, (_, i) => ({ x: Math.random() * 800, y: -Math.random() * 400, v: 60 + Math.random() * 120, a: Math.random() * 6, c: cols[i % 5] }))
    let last = performance.now(); const run = (n) => { if ($('res').classList.contains('hide')) return; const dt = (n - last) / 1000; last = n; x.clearRect(0, 0, 800, 400); for (const p of P) { p.y += p.v * dt; p.a += dt * 6; p.x += Math.sin(p.a) * .6; if (p.y > 410) p.y = -10; x.fillStyle = p.c; x.fillRect(p.x, p.y, 7, 10 * Math.abs(Math.cos(p.a)) + 1) } requestAnimationFrame(run) }
    requestAnimationFrame(run)
  }
  const again = () => ({ label: 'Main lagi', go: () => setup(cfg) })
  function matchEnded() {
    if (!(S.online && S.me)) FbRoom.finish(S.g.score.slice())
    const g = S.g, [a, b] = g.score, c = cfg, n0 = c.teams[0].name, n1 = c.teams[1].name
    const ff = g.forfeit === 0 || g.forfeit === 1 ? c.teams[g.forfeit].name + ' tersisa 6 pemain karena kartu merah, dinyatakan kalah.' : ''
    if (S.online) return onlineResult(a === b ? null : a > b ? 0 : 1, ff)
    if (c.mode === 'two') return showResult({ kind: 'win', title: a === b ? 'Seri' : (a > b ? 'Pemain 1' : 'Pemain 2') + ' menang!', n0, n1, score: a + ' – ' + b, sub: ff, next: again() })
    if (a === b) {
      if (c.mode === 'tourn') { toast('Seri! Lanjut adu penalti', 2400); return startPen(c, true) }
      return showResult({ kind: 'draw', title: 'Seri', n0, n1, score: a + ' – ' + b, sub: 'Skor imbang setelah waktu habis.', next: again() })
    }
    outcome(a > b, a + ' – ' + b, ff)
  }
  function outcome(win, score, sub) {
    const c = cfg, n0 = c.teams[0].name, n1 = c.teams[1].name
    if (c.mode === 'tourn') {
      if (!win) return showResult({ kind: 'lose', title: 'Tersingkir di ' + c.label, n0, n1, score, sub, next: { label: 'Coba lagi', go: () => newMode('tourn') } })
      if (tour.stage === 0) { tour.stage = 1; return showResult({ kind: 'win', title: 'Lolos ke final!', n0, n1, score, sub, next: { label: 'Lanjut ke final', go: () => setup(tourCfg()) } }) }
      return showResult({ kind: 'win', title: 'Juara turnamen!', n0, n1, score, sub: c.teams[0].name + ' membawa pulang piala.', next: { label: 'Main lagi', go: () => newMode('tourn') } })
    }
    showResult({ kind: win ? 'win' : 'lose', title: win ? 'Kamu menang!' : 'Kamu kalah', n0, n1, score, sub, next: again() })
  }
  function penEnded() {
    const s = S.pen, w = s.winner, sc = s.goals[0] + ' – ' + s.goals[1]
    if (S.tie) return outcome(w === 0, sc, 'Ditentukan lewat adu penalti.')
    if (S.two) return showResult({ kind: 'win', title: (w === 0 ? 'Pemain 1' : 'Pemain 2') + ' menang!', n0: cfg.teams[0].name, n1: cfg.teams[1].name, score: sc, sub: 'Adu penalti', next: again() })
    outcome(w === 0, sc, 'Adu penalti')
  }

  // ================= HUD pertandingan =================
  function syncUI() {
    const g = S.g; if (!g) return
    const intro = g.phase === 'intro', rp = g.phase === 'replay', k = intro ? 'i' : rp ? 'r' : 'g'
    if (S.ui === k) { if (rp) paintRSkip(g); return }
    S.ui = k
    $('hud').classList.toggle('hide', intro); $('skip').classList.toggle('hide', !intro); stage.classList.toggle('rp', rp); $('rskips').classList.toggle('hide', !rp); padShow()
    if (rp) { clr(); FX.clear(); camShow(false); S.rkey = ''; S.rsi = 0; paintRSkip(g, true) }
    if (intro) SFX.crowd(.5)
  }
  function hudMatch(g) {
    $('clk').textContent = g.phase === 'half' ? 'HT' : g.phase === 'end' ? 'FT' : F.clockText(g)
    for (let t = 0; t < (S.two ? 2 : 1); t++) {
      const a = g.act[meP(t)], el = $('who' + t); if (!a) continue
      el.firstChild.textContent = `Stickman ${g.teams[meP(t)].code} ${a.num}`; el.lastChild.firstChild.style.width = Math.round(a.st * 100) + '%'
      el.lastChild.firstChild.style.background = a.st > .35 ? '#36e06a' : '#f04747'
    }
  }

  // ================= loop =================
  let last = performance.now(), hudT = 0
  function frame(now) {
    requestAnimationFrame(frame)
    const raw = now - last; watchPerf(raw)
    if (Q.lv >= 2) { Q.skip = !Q.skip; if (Q.skip) return } // kualitas rendah: gambar 30fps (frame selang-seling dilewati, waktu game tetap akurat)
    const dt = Math.min(.05, raw / 1000); last = now
    ctx.setTransform(L.k, 0, 0, L.k, 0, 0)
    if (S.run && S.mode === 'match') {
      const g = S.g
      if (!g) return // tamu: menunggu data pertama
      if (!S.paused || S.online) {
        const remote = S.online && onlineFrame(dt)
        const yaw = S.two ? null : ART.chaseYaw(); ART.camInput(...vec(ctl[0]))
        for (let t = 0; t < 2; t++) if (!remote && g.human[t] && !(S.online && t)) { const c = ctl[S.two ? t : 0], q = g.ctrl[t]; let [mx, mz] = vec(c); if (yaw !== null) { const sx = mx, sy = mz; mx = sy * Math.cos(yaw) + sx * Math.sin(yaw); mz = sy * Math.sin(yaw) - sx * Math.cos(yaw) } /* kamera belakang kepala: stik relatif ke arah kamera (atas = maju) */ q.mx = mx; q.mz = mz; q.sprint = !!c.s; q.shoot = !!c.k; q.pass = !!c.p; q.attack = !!c.a; q.swap = !!c.w }
        if (!remote) F.update(g, dt); if (S.online && !remote) sendState(g); FX.update(dt); syncUI()
        for (const bp of pad.querySelectorAll('.bp')) { const t = meP(S.two ? +bp.dataset.p : 0), a = g.human[t] ? g.act[t] : null; bp.style.setProperty('--pw', a ? Math.min(1, a.pchg / F.PCH).toFixed(3) : 0) }
        if (g.phase === 'replay' && g.rp && S.rsi !== g.rp.si) { S.rsi = g.rp.si; if (S.rsi > 0) SFX.swing() }
        if (g.phase !== 'replay') for (const p of g.P) if (p.act === 'run' && Math.hypot(p.vx, p.vz) > 150 && Math.random() < dt * 7) FX.dust(p.x - p.fc * 6, 1, .6, p.z)
        SFX.crowd(clamp(.22 + g.excite * .78 + (Math.abs(g.ball.x) > 600 ? .1 : 0), 0, 1))
        hudT -= dt; if (hudT <= 0) { hudT = .1; hudMatch(g) }
        if (g.phase === 'end' && g.pt > 2.4 && !S.done) { S.done = true; matchEnded() }
      }
      ART.match(ctx, g, { shake: FX.shakeAmt, fx: FX })
    } else if (S.run && S.mode === 'pen') {
      const s = S.pen
      if (!S.paused) {
        const sh = F.shooter(s)
        if (s.phase === 'aim' && s.human[sh]) {
          const c = ctl[S.two ? sh : 0]; const [vx, vy] = vec(c); s.aim.x = clamp(s.aim.x + vx * 560 * dt, F.GX0 - 60, F.GX1 + 60); s.aim.y = clamp(s.aim.y - vy * 440 * dt, F.GBAR - 50, F.GGND)
          s.hold = !!c.k; if (S.wh && !c.k) { F.penShoot(s, s.aim.x, s.aim.y, Math.max(.3, s.pow), true); s.hold = false } S.wh = !!c.k
        } else S.wh = false
        F.penUpdate(s, dt); FX.update(dt); marksDom()
        $('s0').textContent = s.goals[0]; $('s1').textContent = s.goals[1]
        if (s.phase === 'over' && s.pt > 1.8 && !S.done) { S.done = true; penEnded() }
      }
      ART.pen(ctx, s, { shake: FX.shakeAmt, fx: FX, rip: s.phase === 'result' && s.shot && s.shot.res === 'goal' ? Math.max(0, 1 - s.pt * .8) : 0, excite: s.phase === 'result' && s.shot.res === 'goal' ? 1 : .15 })
    } else {
      if (demo) { F.update(demo, dt); ART.match(ctx, demo, { demo: true }) }
    }
  }
  applyQ(); paintMenu(); syncMute(); padShow()
  const boot = () => { ART.rebuild(); toMenu() }
  boot()
  ;(document.fonts?.load ? Promise.all([document.fonts.load('40px Anton'), document.fonts.load('13px UI')]) : Promise.resolve()).catch(() => {}).then(() => ART.rebuild())
  requestAnimationFrame(frame)
  window.__fb = { get S() { return S } }
})()
