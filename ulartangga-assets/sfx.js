// Efek suara disintesis dengan Web Audio (tanpa file audio).
window.UTSfx = (() => {
  'use strict'
  let ac = null, out = null, noiseBuf = null, muted = false
  try { muted = localStorage.getItem('ut-mute') === '1' } catch {}
  function unlock() { // browser baru mengizinkan suara setelah layar disentuh
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    if (!ac) {
      ac = new A()
      const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .6
      out.connect(comp); comp.connect(ac.destination)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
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
  function env(node, at, dur, vol) {
    const g = ac.createGain()
    g.gain.setValueAtTime(.0001, at)
    g.gain.exponentialRampToValueAtTime(vol, at + Math.min(.015, dur / 4))
    g.gain.exponentialRampToValueAtTime(.0001, at + dur)
    node.connect(g); g.connect(out)
  }
  function tone(f, f2, dur, t = 0, type = 'sine', vol = .3) {
    if (!ready()) { hold(() => tone(f, f2, dur, t, type, vol)); return }
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type === 'sine' ? 'sine' : 'triangle'
    o.frequency.setValueAtTime(f, at)
    o.frequency.exponentialRampToValueAtTime(f2, at + dur)
    env(o, at, dur, vol); o.start(at); o.stop(at + dur + .02)
  }
  function noise(f, f2, dur, t = 0, vol = .3, q = 1) {
    if (!ready()) { hold(() => noise(f, f2, dur, t, vol, q)); return }
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = noiseBuf; s.loop = true
    b.type = 'bandpass'; b.Q.value = q
    b.frequency.setValueAtTime(f, at)
    b.frequency.exponentialRampToValueAtTime(f2, at + dur)
    s.connect(b); env(b, at, dur, vol); s.start(at); s.stop(at + dur + .02)
  }
  return {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('ut-mute', muted ? '1' : '0') } catch {} return muted },
    shake() { for (let i = 0; i < 7; i++) noise(2600 - i * 90, 1500, .045, i * .06, .35, 3) },
    clack(power = 1) { const j = .9 + Math.random() * .2; noise(2400 * j, 1100, .025, 0, .6 * power, 2); tone(420 * j, 380 * j, .07, 0, 'sine', .3 * power); tone(1150 * j, 1100 * j, .03, 0, 'sine', .12 * power) },
    hop(n = 0) { const f = 300 + n * 28; tone(f, f * .96, .1, .17, 'sine', .3); tone(f * 3.9, f * 3.8, .03, .17, 'sine', .1); noise(2200, 900, .02, .17, .35, 2) },
    rung(n = 0) { const f = 392 * 2 ** (n / 12); tone(f, f, .16, 0, 'sine', .28); tone(f * 3.93, f * 3.93, .04, 0, 'sine', .09); noise(1800, 1000, .018, 0, .2, 3) },
    top() { [660, 880, 1320].forEach((f, i) => tone(f, f, .22, i * .08, 'triangle', .22)) },
    hiss() { noise(5200, 7500, .8, 0, .28, 1.5) },
    chomp() { noise(900, 200, .16, 0, .7); tone(150, 50, .22, 0, 'sawtooth', .35) },
    gulp(t = 0) { tone(260, 90, .2, t, 'sine', .4) },
    spit() { noise(400, 2600, .2, 0, .4); tone(180, 520, .2, 0, 'square', .15) },
    six() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, .16, i * .07, 'square', .12)) },
    win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, f, .3, i * .14, 'triangle', .3)) },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * .94, .4, i * .22, 'sawtooth', .14)) }
  }
})()
