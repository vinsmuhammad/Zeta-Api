// Suara Monopoli: koin, mesin kasir, dadu di kayu, fanfare kuningan. Disintesis Web Audio (tanpa file).
window.MPSfx = (() => {
  'use strict'
  let ac = null, out = null, echo = null, nb = null, muted = false
  try { muted = localStorage.getItem('mp-mute') === '1' } catch {}
  function unlock() {
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    if (!ac) {
      ac = new A(); const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .6; out.connect(comp); comp.connect(ac.destination)
      echo = ac.createDelay(); echo.delayTime.value = .14; const fb = ac.createGain(), wet = ac.createGain(); fb.gain.value = .3; wet.gain.value = .22
      echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(out)
      nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ac.state !== 'running') ac.resume().catch(() => {})
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true)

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
  const hold = (fn) => {
    if (muted || !ac || document.hidden || ac.state === 'running') return
    const t0 = performance.now()
    wake().then((ok) => { if (ok && performance.now() - t0 < 900 && !muted && !document.hidden) fn() })
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })
  addEventListener('pageshow', () => { wake() })
  addEventListener('focus', () => { wake() })
  const ready = () => !muted && ac && ac.state === 'running' && !document.hidden
  const env = (n, at, dur, v, wet) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + Math.min(.01, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, at + dur); n.connect(g); g.connect(out); if (wet) g.connect(echo) }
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
  // nada logam (FM): dasar bunyi lonceng, koin, dan gong
  const fm = (f, ratio, idx, dur, t = 0, v = .2) => {
    if (!ready()) { hold(() => fm(f, ratio, idx, dur, t, v)); return }
    const c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), at = ac.currentTime + t
    c.frequency.value = f; m.frequency.value = f * ratio; mg.gain.setValueAtTime(f * idx, at); mg.gain.exponentialRampToValueAtTime(1, at + dur)
    m.connect(mg); mg.connect(c.frequency); env(c, at, dur, v, true); c.start(at); m.start(at); c.stop(at + dur + .03); m.stop(at + dur + .03)
  }
  const j = () => .94 + Math.random() * .12
  const coin = (t = 0, v = .13) => { fm(2637 * j(), 2.76, 1.2, .5, t, v); fm(3520 * j(), 2.76, 1, .7, t + .06, v * .9); noise(7000, 9000, .03, t, .15, 4, 'highpass') }
  const brass = (ns, t, dur, v = .1) => ns.forEach((f) => { tone(f, f * 1.003, dur, t, 'sawtooth', v); tone(f * 2, f * 2, dur, t, 'square', v * .3) })
  return {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('mp-mute', muted ? '1' : '0') } catch {} return muted },
    shake() { for (let i = 0; i < 10; i++) { const t = i * .05 + Math.random() * .02; noise(1400 * j(), 900, .03, t, .3, 2.5); tone(320 * j(), 260, .04, t, 'triangle', .1) } },
    clack(p = 1) { tone(170 * j(), 95, .1, 0, 'triangle', .4 * p); noise(900, 300, .08, 0, .5 * p, 1, 'lowpass'); noise(3200, 2000, .015, 0, .3 * p, 3) },
    hop(n = 0) { const f = 480 + n * 22; tone(f, f * .7, .08, .15, 'triangle', .3); noise(700, 350, .05, .15, .35, 1, 'lowpass') },
    six() { coin(0); coin(.1, .11); coin(.2, .1); fm(1568, 3.5, 1.4, .9, .28, .14) },
    chomp() { fm(98, 1.41, 3.2, 1, 0, .4); noise(500, 100, .5, 0, .5, 1, 'lowpass'); for (let i = 0; i < 6; i++) noise(2800, 1800, .02, .3 + i * .05, .25, 4) },
    top() { for (let i = 0; i < 5; i++) noise(2400 + i * 120, 1800, .02, i * .035, .3, 5); fm(1760, 3.5, 1.5, 1, .2, .2); fm(2349, 3.5, 1.2, 1.1, .26, .16); coin(.3, .1) },
    rung() { noise(600, 5200, .2, 0, .3, .8); fm(988, 3, 1, .5, .12, .12); fm(1318, 3, 1, .6, .2, .1) },
    gulp() { for (let i = 0; i < 4; i++) coin(i * .09, .09 - i * .015); tone(150, 60, .22, .35, 'sine', .3) },
    win() { brass([262, 330, 392], 0, .28, .1); brass([262, 330, 392, 523], .3, .28, .1); brass([330, 392, 523, 659], .6, .75, .11); for (let i = 0; i < 6; i++) coin(.75 + i * .08, .1) },
    lose() { [233, 220, 208].forEach((f, i) => tone(f, f * .97, .38, i * .4, 'sawtooth', .12)); tone(196, 130, 1.1, 1.2, 'sawtooth', .13); noise(300, 200, 1, 1.2, .08, 1, 'lowpass') }
  }
})()
