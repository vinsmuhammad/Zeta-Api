// Efek suara FOOTBALL — disintesis dengan Web Audio (tanpa file audio). Pola sama dengan BilSfx / UnoSfx.
window.FbSfx = (() => {
  'use strict'
  let ac = null, out = null, nb = null, muted = false, crowd = null, cl = 0
  try { muted = localStorage.getItem('fb-mute') === '1' } catch {}
  const flushers = []
  function make() {
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return false
    if (!ac) {
      ac = new A()
      const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = .6; out.connect(comp); comp.connect(ac.destination)
      nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
      const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      ac.onstatechange = () => { if (ac.state === 'running') flushers.forEach((f) => f()) }
    }
    return true
  }
  function unlock() {
    if (!make()) return
    if (ac.state !== 'running') ac.resume().catch(() => {})
    try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0) } catch {}
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true)
  addEventListener('game-start', unlock)
  let waking = null
  const wake = () => {
    if (!ac) return Promise.resolve(false)
    if (ac.state === 'running') return Promise.resolve(true)
    if (!waking) { const done = () => { waking = null; return !!ac && ac.state === 'running' }; let p; try { p = ac.resume() } catch { p = Promise.resolve() }; waking = Promise.race([p, new Promise((r) => setTimeout(r, 1200))]).then(done, done) }
    return waking
  }
  const pending = []
  const flush = () => { if (!ac || ac.state !== 'running' || muted || document.hidden) { pending.length = 0; return } const n = performance.now(); while (pending.length) { const p = pending.shift(); if (n - p.t < 2500) p.fn() } }
  flushers.push(flush)
  const hold = (fn) => { if (muted || document.hidden || !make()) return; pending.push({ t: performance.now(), fn }); if (pending.length > 40) pending.shift(); wake().then((ok) => { if (ok) flush() }) }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); else api.crowd(0) })
  addEventListener('pageshow', wake); addEventListener('focus', wake)
  const ready = () => !muted && ac && ac.state === 'running' && !document.hidden
  const env = (n, at, dur, v, atk = .006) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), at + Math.min(atk, dur / 3)); g.gain.exponentialRampToValueAtTime(.0001, at + dur); n.connect(g); g.connect(out); return g }
  const tone = (f, f2, dur, t = 0, type = 'sine', v = .25, atk) => {
    if (!ready()) { hold(() => tone(f, f2, dur, t, type, v, atk)); return }
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), at + dur)
    env(o, at, dur, v, atk); o.start(at); o.stop(at + dur + .03)
  }
  const noise = (f, f2, dur, t = 0, v = .3, q = 1, type = 'bandpass', atk = .003) => {
    if (!ready()) { hold(() => noise(f, f2, dur, t, v, q, type, atk)); return }
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = nb; s.loop = true; b.type = type; b.Q.value = q
    b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(Math.max(30, f2), at + dur)
    env(b, at, dur, v, atk); s.connect(b); s.start(at, Math.random() * 1.5); s.stop(at + dur + .03)
  }
  const j = () => .94 + Math.random() * .12
  const arp = (ns, t = 0, gap = .07, d = .22, v = .14, type = 'triangle') => ns.forEach((f, i) => tone(f, f, d, t + i * gap, type, v))
  const lvl = (v, ref) => Math.min(1, Math.max(.08, (v / ref) ** .6))

  // peluit: nada tinggi bergetar + hembusan napas
  function whistle(dur = .45, t = 0, f = 2950) {
    if (!ready()) { hold(() => whistle(dur, t, f)); return }
    const at = ac.currentTime + t, o = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain()
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 1.02
    lfo.frequency.value = 38; lg.gain.value = 70; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency)
    const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.2, at + .02); g.gain.setValueAtTime(.2, at + dur - .05); g.gain.exponentialRampToValueAtTime(.0001, at + dur)
    o.connect(g); o2.connect(g); g.connect(out); o.start(at); o2.start(at); lfo.start(at); o.stop(at + dur + .05); o2.stop(at + dur + .05); lfo.stop(at + dur + .05)
    noise(4200, 3600, dur, t, .05, 2, 'highpass', .02)
  }
  // sorak penonton: kebisingan disaring, naik-turun mengikuti tingkat kegembiraan
  function crowdOn() {
    if (crowd || !ac) return
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain()
    s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .5; f2.type = 'lowpass'; f2.frequency.value = 1800; g.gain.value = 0
    lfo.frequency.value = .23; lg.gain.value = 90; lfo.connect(lg); lg.connect(f.frequency); lfo.start()
    s.connect(f); f.connect(f2); f2.connect(g); g.connect(out); s.start()
    crowd = { g, f }
  }
  const api = {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('fb-mute', muted ? '1' : '0') } catch {} if (muted) api.crowd(0); else api.crowd(cl); return muted },
    crowd(v) { // 0..1
      cl = v
      if (!ac) return
      if (!crowd) { if (v > 0 && ready()) crowdOn(); if (!crowd) return }
      const on = ready() && v > 0
      crowd.g.gain.setTargetAtTime(on ? .018 + v * .1 : 0, ac.currentTime, .25)
      crowd.f.frequency.setTargetAtTime(430 + v * 650, ac.currentTime, .3)
    },
    kick(ch = .5) { const v = .45 + .55 * ch; tone(190 * j(), 70, .11, 0, 'sine', .55 * v); noise(1200, 300, .05, 0, .5 * v, 1, 'lowpass'); noise(3000, 1800, .02, 0, .3 * v, 2) },
    swing() { noise(1800, 500, .09, 0, .08, 1.2, 'bandpass', .03) },
    touch(v = 300) { const k = lvl(v, 600); tone(150 * j(), 90, .07, 0, 'sine', .3 * k); noise(900, 400, .04, 0, .2 * k, 1, 'lowpass') },
    head(v = 300) { const k = lvl(v, 600); tone(240 * j(), 140, .08, 0, 'sine', .32 * k); noise(1500, 700, .05, 0, .22 * k, 1.2) },
    bounce(v = 400) { const k = lvl(v, 900); tone(130 * j(), 70, .1, 0, 'sine', .4 * k); noise(500, 200, .06, 0, .18 * k, 1, 'lowpass') },
    post(v = 500) { const k = lvl(v, 900), f = j(); tone(880 * f, 860 * f, .55, 0, 'sine', .22 * k); tone(1320 * f, 1300 * f, .4, 0, 'sine', .12 * k); tone(2210 * f, 2190 * f, .25, 0, 'triangle', .06 * k); noise(5000, 3000, .02, 0, .3 * k, 1.5, 'highpass') },
    save(v = 400) { const k = lvl(v, 700); noise(2200, 900, .06, 0, .45 * k, 1.2); tone(300, 180, .08, 0, 'square', .08 * k) },
    net(v = 600) { const k = lvl(v, 1000); noise(3200, 900, .5, 0, .34 * k, .6, 'bandpass', .02); noise(7000, 2500, .22, 0, .12 * k, .8, 'highpass'); tone(95, 50, .2, 0, 'sine', .3 * k) },
    jump() { noise(700, 1300, .09, 0, .1, 1, 'bandpass', .03) },
    land(v = 500) { const k = lvl(v, 900); tone(110, 60, .08, 0, 'sine', .22 * k); noise(500, 200, .06, 0, .13 * k, 1, 'lowpass') },
    switch() { tone(1200, 1500, .05, 0, 'triangle', .05) },
    whistle(kind = 'start') { if (kind === 'end') { whistle(.38, 0); whistle(.38, .5); whistle(.8, 1) } else if (kind === 'half') { whistle(.4, 0); whistle(.7, .5) } else whistle(.55) },
    pen() { whistle(.9) },
    goal() { // sorak panjang + terompet
      if (!ac) return
      api.crowd(1); setTimeout(() => api.crowd(.4), 3200)
      noise(500, 1800, 1.2, 0, .5, .4, 'bandpass', .25); noise(900, 400, 2.4, .6, .3, .5, 'bandpass', .3)
      arp([392, 392, 523, 523, 659, 784], 0, .12, .3, .09, 'sawtooth'); tone(784, 784, .8, .72, 'sawtooth', .09)
      for (let i = 0; i < 14; i++) noise(2200 + Math.random() * 1500, 1200, .035, .3 + i * .09 + Math.random() * .05, .13, 3)
    },
    ooh() { api.crowd(.8); setTimeout(() => api.crowd(.35), 1200); noise(700, 450, .9, 0, .3, .8, 'bandpass', .25); tone(520, 330, .8, 0, 'sawtooth', .03) },
    groan() { api.crowd(.6); setTimeout(() => api.crowd(.3), 1500); noise(500, 250, 1.1, 0, .3, .6, 'bandpass', .2); tone(300, 150, 1, 0, 'sawtooth', .025) },
    beep(n = 0) { tone(n ? 880 : 660, n ? 880 : 660, .12, 0, 'square', .08) },
    click() { tone(900, 1200, .035, 0, 'triangle', .1) },
    back() { tone(700, 480, .05, 0, 'triangle', .09) },
    deny() { tone(120, 90, .14, 0, 'square', .09) },
    tick() { tone(1500, 1300, .018, 0, 'square', .03) },
    win() { arp([523, 659, 784, 1046, 1318, 1046, 1318, 1568], 0, .08, .18, .1, 'square'); [523, 659, 784, 1046].forEach((f) => tone(f, f, .9, .65, 'triangle', .09)); api.goal() },
    lose() { [392, 349, 311, 262].forEach((f, i) => { tone(f, f * .94, .26, i * .22, 'square', .08); tone(f / 2, f / 2 * .94, .26, i * .22, 'square', .06) }); api.groan() },
    draw() { arp([523, 494, 440], 0, .14, .3, .09, 'triangle') }
  }
  return api
})()
