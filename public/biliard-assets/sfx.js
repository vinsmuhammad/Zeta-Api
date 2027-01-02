// Efek suara biliard, disintesis dengan Web Audio (tanpa file audio). Pola sama dengan UnoSfx / UTSfx.
window.BilSfx = (() => {
  'use strict'
  let ac = null, out = null, nb = null, muted = false, hum = null
  try { muted = localStorage.getItem('bil-mute') === '1' } catch {}
  const flushers = []
  function make() { // buat mesin suara; boleh masih 'suspended' sampai layar disentuh
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return false
    if (!ac) {
      ac = new A()
      const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .62; out.connect(comp); comp.connect(ac.destination)
      nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = nb.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      ac.onstatechange = () => { if (ac.state === 'running') flushers.forEach((f) => f()) }
    }
    return true
  }
  function unlock() { // browser baru mengizinkan suara setelah layar disentuh (iPhone: saat jari DIANGKAT)
    if (!make()) return
    if (ac.state !== 'running') ac.resume().catch(() => {})
    try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0) } catch {} // buffer kosong: membuka kunci iOS
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true)
  addEventListener('game-start', unlock) // ketukan "Mulai" di layar loading

  // Konteks suara bisa tertidur lagi (tab di-background, layar terkunci, telepon masuk). Bangunkan saat halaman kembali,
  // dan bunyi yang datang selagi masih tidur DITUNDA sebentar sampai bangun, bukan dibuang begitu saja.
  let waking = null
  const wake = () => {
    if (!ac) return Promise.resolve(false)
    if (ac.state === 'running') return Promise.resolve(true)
    if (!waking) {
      const done = () => { waking = null; return !!ac && ac.state === 'running' }
      let p; try { p = ac.resume() } catch { p = Promise.resolve() }
      waking = Promise.race([p, new Promise((r) => setTimeout(r, 1200))]).then(done, done)
    }
    return waking
  }
  const pending = []
  const flush = () => { if (!ac || ac.state !== 'running' || muted || document.hidden) { pending.length = 0; return } const now = performance.now(); while (pending.length) { const p = pending.shift(); if (now - p.t < 2500) p.fn() } }
  flushers.push(flush)
  const hold = (fn) => { // bunyi yang datang sebelum layar disentuh / selagi mesin tidur: ditunda, bukan dibuang
    if (muted || document.hidden) return
    if (!make()) return
    pending.push({ t: performance.now(), fn }); if (pending.length > 40) pending.shift()
    wake().then((ok) => { if (ok) flush() })
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })
  addEventListener('pageshow', () => { wake() })
  addEventListener('focus', () => { wake() })
  const ready = () => !muted && ac && ac.state === 'running' && !document.hidden
  const env = (n, at, dur, v, atk = .006) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), at + Math.min(atk, dur / 3)); g.gain.exponentialRampToValueAtTime(.0001, at + dur); n.connect(g); g.connect(out) }
  const tone = (f, f2, dur, t = 0, type = 'sine', v = .25) => {
    if (!ready()) { hold(() => tone(f, f2, dur, t, type, v)); return }
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), at + dur)
    env(o, at, dur, v); o.start(at); o.stop(at + dur + .03)
  }
  const noise = (f, f2, dur, t = 0, v = .3, q = 1, type = 'bandpass') => {
    if (!ready()) { hold(() => noise(f, f2, dur, t, v, q, type)); return }
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = nb; s.loop = true; s.loopStart = Math.random() * .5; b.type = type; b.Q.value = q
    b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), at + dur)
    env(b, at, dur, v, .003); s.connect(b); s.start(at, Math.random() * .5); s.stop(at + dur + .03)
  }
  const j = () => .94 + Math.random() * .12
  const arp = (ns, t = 0, gap = .07, d = .22, v = .14, type = 'triangle') => ns.forEach((f, i) => tone(f, f, d, t + i * gap, type, v))
  const lvl = (v, ref) => Math.min(1, Math.max(.06, (v / ref) ** .6)) // kecepatan → keras suara
  // suara gulir kain: kebisingan lembut, keras-pelannya mengikuti bola tercepat
  function humOn() {
    if (hum || !ac) return
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = 260; f.Q.value = .7; g.gain.value = 0
    s.connect(f); f.connect(g); g.connect(out); s.start()
    hum = { g, f }
  }
  const api = {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('bil-mute', muted ? '1' : '0') } catch {} if (muted) api.roll(0); return muted },
    roll(v) { // v = kecepatan bola tercepat (satuan meja / detik); 0 = diam
      if (!ac) return
      if (!hum) { if (v > 0 && ready()) humOn(); if (!hum) return }
      const on = ready() && v > 30
      hum.g.gain.setTargetAtTime(on ? Math.min(.05, .006 + v / 90000) : 0, ac.currentTime, .06)
      hum.f.frequency.setTargetAtTime(180 + Math.min(900, v * .28), ac.currentTime, .08)
    },
    cue(p = .5) { const v = .35 + .65 * p; noise(3400, 1800, .014, 0, .5 * v, 2); noise(900, 400, .04, 0, .5 * v, 1); tone(210 * j(), 95, .09, 0, 'sine', .45 * v); tone(1400 * j(), 900, .025, 0, 'sine', .12 * v) },
    clack(v = 800) { const k = lvl(v, 1500), f = j(); noise(7200, 3500, .012, 0, .75 * k, 1.5, 'highpass'); tone(2650 * f, 2300 * f, .06, 0, 'sine', .3 * k); tone(3350 * f, 3000 * f, .035, 0, 'sine', .16 * k); tone(1080 * f, 900 * f, .05, 0, 'sine', .14 * k) },
    rail(v = 500) { const k = lvl(v, 1200); tone(150 * j(), 62, .13, 0, 'sine', .5 * k); noise(700, 220, .09, 0, .5 * k, .8, 'lowpass'); noise(2500, 1200, .015, 0, .2 * k, 2) },
    pocket(v = 400) { // bola jatuh: berguling di jaring, memantul kecil, lalu berdebum
      const k = lvl(v, 1200)
      noise(420, 180, .32, 0, .3 * k, 1.2); noise(1500, 500, .12, 0, .22 * k, 2)
      for (let i = 0; i < 3; i++) { tone(1900 * j() * (1 - i * .08), 1500, .03, .1 + i * .075 + i * i * .02, 'sine', .14 * (1 - i * .25) * k) }
      tone(105, 52, .22, .32, 'sine', .5 * k); noise(260, 110, .12, .32, .32 * k, 1, 'lowpass')
    },
    rack() { for (let i = 0; i < 15; i++) { const t = i * .035; noise(6500, 3500, .01, t, .3, 1.5, 'highpass'); tone((2300 + (i % 5) * 90) * j(), 2000, .04, t, 'sine', .11) } tone(150, 80, .1, .55, 'sine', .3) },
    break() { api.cue(1); noise(900, 120, .5, .05, .6, .7); for (let i = 0; i < 9; i++) api.clack(1400 - i * 90, i * .03) },
    place() { noise(5200, 3000, .012, 0, .35, 1.5, 'highpass'); tone(520, 440, .05, 0, 'sine', .14) },
    pick() { tone(880, 1180, .05, 0, 'triangle', .1) },
    tick() { tone(1500, 1300, .018, 0, 'square', .035) },
    nudge() { tone(700, 640, .02, 0, 'square', .03) },
    good() { arp([523, 659, 784], 0, .06, .2, .11, 'triangle'); tone(1568, 1568, .3, .2, 'sine', .06) },
    foul() { tone(190, 150, .22, 0, 'sawtooth', .17); tone(150, 105, .3, .2, 'sawtooth', .17); noise(300, 100, .4, 0, .15, 1, 'lowpass') },
    turn() { tone(560, 740, .09, 0, 'triangle', .13); tone(840, 1120, .12, .1, 'triangle', .13) },
    deny() { tone(120, 90, .16, 0, 'square', .1) },
    ring() { arp([1046, 1318, 1568], 0, .055, .16, .07, 'sine') },
    win() { arp([523, 659, 784, 1046, 1318, 1046, 1318, 1568], 0, .08, .18, .11, 'square'); [523, 659, 784, 1046].forEach((f) => tone(f, f, .9, .65, 'triangle', .1)); arp([2093, 2637, 3136], .85, .08, .22, .05, 'sine') },
    lose() { [392, 349, 311, 262].forEach((f, i) => { tone(f, f * .94, .26, i * .22, 'square', .09); tone(f / 2, f / 2 * .94, .26, i * .22, 'square', .07) }) }
  }
  // clack / break menerima jeda (detik) lewat argumen kedua
  const c0 = api.clack
  api.clack = (v, t = 0) => (t ? setTimeout(() => c0(v), t * 1000) : c0(v))
  const hide = () => { if (document.hidden) api.roll(0) }
  document.addEventListener('visibilitychange', hide)
  return api
})()
