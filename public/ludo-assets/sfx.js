// Efek suara Ludo — disintesis sendiri dengan Web Audio (tanpa file audio).
// Dadu dikocok di cangkir kayu, bidak berdetak di papan, dimakan = desis + pukulan, sampai rumah = denting.
window.LudoSfx = (() => {
  'use strict'
  let ac = null, out = null, noiseBuf = null, muted = false
  try { muted = localStorage.getItem('ludo-mute') === '1' } catch {}
  function unlock() { // browser baru mengizinkan suara setelah layar disentuh
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    if (!ac) {
      ac = new A()
      const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .62
      out.connect(comp); comp.connect(ac.destination)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ac.state !== 'running') ac.resume().catch(() => {})
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true)

  // konteks suara bisa tertidur (tab di-background, layar terkunci): bangunkan, dan tunda bunyi yang datang saat tidur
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

  const env = (node, at, dur, vol, atk = .012) => {
    const g = ac.createGain()
    g.gain.setValueAtTime(.0001, at)
    g.gain.exponentialRampToValueAtTime(vol, at + Math.min(atk, dur / 3))
    g.gain.exponentialRampToValueAtTime(.0001, at + dur)
    node.connect(g); g.connect(out)
  }
  function tone(f, f2, dur, t = 0, type = 'sine', vol = .3) {
    if (!ready()) { hold(() => tone(f, f2, dur, t, type, vol)); return }
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type
    o.frequency.setValueAtTime(f, at)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), at + dur)
    env(o, at, dur, vol); o.start(at); o.stop(at + dur + .03)
  }
  function noise(f, f2, dur, t = 0, vol = .3, q = 1, type = 'bandpass') {
    if (!ready()) { hold(() => noise(f, f2, dur, t, vol, q, type)); return }
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = noiseBuf; s.loop = true; s.loopStart = Math.random() * .5
    b.type = type; b.Q.value = q
    b.frequency.setValueAtTime(f, at)
    b.frequency.exponentialRampToValueAtTime(Math.max(20, f2), at + dur)
    s.connect(b); env(b, at, dur, vol, .006); s.start(at, Math.random() * .5); s.stop(at + dur + .03)
  }
  const jit = (v, k = .08) => v * (1 + (Math.random() * 2 - 1) * k)
  // satu "tok" kayu: pukulan pendek + denging rendah
  const wood = (f, t = 0, vol = .3) => { noise(jit(2300), 1200, .02, t, vol * .9, 2.5); tone(jit(f), f * .8, .07, t, 'sine', vol); tone(jit(f * 2.4), f * 2.2, .03, t, 'sine', vol * .3) }

  return {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('ludo-mute', muted ? '1' : '0') } catch {} return muted },
    // dadu: dikocok lalu jatuh memantul
    shake() { for (let i = 0; i < 9; i++) wood(jit(520 + (i % 3) * 90, .12), i * .065 + Math.random() * .02, .17 + (i % 2) * .06) },
    land(power = 1) { noise(900, 220, .09, 0, .5 * power, 1.4); tone(150, 62, .16, 0, 'sine', .46 * power); wood(420, .01, .22 * power) },
    bounce() { wood(560, 0, .14); tone(260, 180, .05, 0, 'sine', .12) },
    // bidak
    step(n = 0) { const f = 380 + (n % 6) * 22; wood(f, 0, .27); tone(f * 2, f * 1.9, .05, .01, 'triangle', .08) },
    exit() { tone(260, 760, .14, 0, 'sine', .3); tone(780, 1560, .12, .09, 'triangle', .15); noise(3200, 7600, .16, .04, .13, 2) },
    capture() {
      noise(4200, 260, .34, 0, .42, .9) // desis
      tone(210, 52, .3, .03, 'sawtooth', .3) // pukulan
      noise(700, 180, .12, .02, .5, 1.2)
      tone(520, 140, .4, .16, 'triangle', .12) // korban melayang pulang
    },
    fly() { noise(1200, 4200, .28, 0, .1, 1.4); tone(300, 780, .28, 0, 'sine', .08) },
    home() { [523, 659, 784, 1046].forEach((f, i) => { tone(f, f, .26, i * .085, 'triangle', .22); tone(f * 2, f * 2, .12, i * .085, 'sine', .05) }) },
    six() { [440, 554, 659].forEach((f, i) => tone(f, f * 1.01, .15, i * .06, 'square', .09)); tone(880, 880, .22, .2, 'triangle', .14) },
    skip() { tone(300, 190, .22, 0, 'triangle', .16); tone(220, 140, .26, .14, 'triangle', .12) },
    // antarmuka
    turn() { tone(784, 784, .16, 0, 'sine', .2); tone(1175, 1175, .22, .11, 'sine', .16) },
    pick() { tone(880, 1180, .06, 0, 'sine', .16); wood(700, 0, .1) },
    deny() { tone(190, 150, .1, 0, 'square', .08) },
    win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => { tone(f, f, .3, i * .13, 'triangle', .26); tone(f * 2, f * 2, .18, i * .13, 'sine', .05) }) },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * .93, .42, i * .22, 'sawtooth', .13)) }
  }
})()
