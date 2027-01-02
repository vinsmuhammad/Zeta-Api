// Efek suara UNO, disintesis dengan Web Audio (tanpa file audio). Pola sama dengan UTSfx (ular tangga / monopoli).
window.UnoSfx = (() => {
  'use strict'
  let ac = null, out = null, nb = null, muted = false
  try { muted = localStorage.getItem('uno-mute') === '1' } catch {}
  const flushers = []
  function make() { // buat mesin suara; boleh masih 'suspended' sampai layar disentuh
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return false
    if (!ac) {
      ac = new A(); const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .6; out.connect(comp); comp.connect(ac.destination)
      nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0)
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
  const env = (n, at, dur, v) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + Math.min(.012, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, at + dur); n.connect(g); g.connect(out) }
  const tone = (f, f2, dur, t = 0, type = 'sine', v = .25) => {
    if (!ready()) { hold(() => tone(f, f2, dur, t, type, v)); return }
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f2, at + dur)
    env(o, at, dur, v); o.start(at); o.stop(at + dur + .03)
  }
  const noise = (f, f2, dur, t = 0, v = .3, q = 1, type = 'bandpass') => {
    if (!ready()) { hold(() => noise(f, f2, dur, t, v, q, type)); return }
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = nb; s.loop = true; b.type = type; b.Q.value = q
    b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(f2, at + dur)
    env(b, at, dur, v); s.connect(b); s.start(at); s.stop(at + dur + .03)
  }
  const j = () => .92 + Math.random() * .16
  const chime = (ns, t = 0, gap = .07, dur = .3, v = .16) => ns.forEach((f, i) => { tone(f, f, dur, t + i * gap, 'sine', v); tone(f * 3.93, f * 3.93, dur * .2, t + i * gap, 'sine', v * .3) })
  const sq = (f, f2, d, t = 0, v = .1) => tone(f, f2, d, t, 'square', v)
  const arp = (ns, t = 0, gap = .06, d = .09, v = .09) => ns.forEach((f, i) => sq(f, f, d, t + i * gap, v))
  return {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('uno-mute', muted ? '1' : '0') } catch {} return muted },
    shuffle() { for (let i = 0; i < 22; i++) noise(2200 + i * 160, 6500, .03, i * .036, .22, 1.2, 'highpass'); noise(300, 120, .12, .85, .4, 1, 'lowpass') },
    deal() { noise(5200 * j(), 7000, .025, 0, .35, 1, 'highpass'); sq(1500 * j(), 800, .02, 0, .04) },
    draw() { noise(900, 2800, .17, 0, .3, .7); tone(300, 520, .07, 0, 'triangle', .1) },
    play() { noise(4500, 2500, .03, 0, .5, 1, 'highpass'); noise(600, 200, .06, .01, .5, 1, 'lowpass'); sq(140 * j(), 70, .07, 0, .12) },
    pick() { sq(880, 1320, .05, 0, .09) },
    color(i = 0) { arp([[523, 659], [659, 784], [784, 988], [988, 1175]][i] || [523, 659], 0, .05, .08) },
    plus(n = 2) { for (let i = 0; i < n; i++) { sq(1000 - i * 90, 110, .13, i * .1, .13); noise(2600, 300, .1, i * .1, .25) } },
    skip() { noise(3400, 260, .22, 0, .4, 1.6); sq(240, 110, .16, .16, .14) },
    rev() { arp([392, 523, 659, 784], 0, .05); arp([784, 659, 523, 392], .22, .05) },
    wild() { tone(300, 2400, .4, 0, 'sawtooth', .08); arp([1046, 1318, 1568, 2093, 2637], .15, .05, .12, .08) },
    uno() { tone(520, 760, .13, 0, 'sawtooth', .09); tone(760, 1020, .2, .14, 'sawtooth', .09); arp([1318, 1568, 2093], .34, .06, .14, .07) },
    turn() { tone(520, 700, .09, 0, 'triangle', .13); tone(780, 1040, .12, .1, 'triangle', .13) },
    deny() { sq(120, 90, .16, 0, .1); sq(95, 80, .16, .05, .08) },
    win() { arp([523, 659, 784, 1046, 1318, 1046, 1318, 1568], 0, .07, .12, .09); [523, 659, 784, 1046].forEach((f) => tone(f, f, .9, .6, 'triangle', .1)); arp([2093, 2637, 3136], .8, .08, .2, .05) },
    lose() { [392, 349, 311, 262].forEach((f, i) => { sq(f, f * .94, .24, i * .2, .1); sq(f / 2, f / 2 * .94, .24, i * .2, .07) }) }
  }
})()
