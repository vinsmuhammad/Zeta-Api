// Efek suara UNO, disintesis dengan Web Audio (tanpa file audio). Pola sama dengan UTSfx (ular tangga / monopoli).
window.UnoSfx = (() => {
  'use strict'
  let ac = null, out = null, nb = null, muted = false
  try { muted = localStorage.getItem('uno-mute') === '1' } catch {}
  function unlock() {
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    if (!ac) {
      ac = new A(); const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .6; out.connect(comp); comp.connect(ac.destination)
      nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ac.state !== 'running') ac.resume().catch(() => {})
  }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true)
  const ready = () => !muted && ac && ac.state === 'running' && !document.hidden
  const env = (n, at, dur, v) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + Math.min(.012, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, at + dur); n.connect(g); g.connect(out) }
  const tone = (f, f2, dur, t = 0, type = 'sine', v = .25) => {
    if (!ready()) return
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f2, at + dur)
    env(o, at, dur, v); o.start(at); o.stop(at + dur + .03)
  }
  const noise = (f, f2, dur, t = 0, v = .3, q = 1, type = 'bandpass') => {
    if (!ready()) return
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = nb; s.loop = true; b.type = type; b.Q.value = q
    b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(f2, at + dur)
    env(b, at, dur, v); s.connect(b); s.start(at); s.stop(at + dur + .03)
  }
  const j = () => .92 + Math.random() * .16
  const chime = (ns, t = 0, gap = .07, dur = .3, v = .16) => ns.forEach((f, i) => { tone(f, f, dur, t + i * gap, 'sine', v); tone(f * 3.93, f * 3.93, dur * .2, t + i * gap, 'sine', v * .3) })
  return {
    get muted() { return muted },
    toggle() { muted = !muted; try { localStorage.setItem('uno-mute', muted ? '1' : '0') } catch {} return muted },
    shuffle() { for (let i = 0; i < 16; i++) noise(2600 + Math.random() * 1800, 5200, .04, i * .045, .22, 2) },
    deal() { noise(3000 * j(), 6000, .06, 0, .3, 2); tone(900 * j(), 700, .03, 0, 'sine', .06) },
    draw() { noise(1400, 4200, .14, 0, .32, 1.5); tone(240 * j(), 200, .05, .08, 'sine', .12) },
    play() { noise(2800 * j(), 900, .05, 0, .5, 2); noise(500, 220, .07, 0, .55, 1, 'lowpass'); tone(190 * j(), 95, .1, 0, 'sine', .3) },
    pick() { tone(620, 820, .06, 0, 'triangle', .12) },
    color(i = 0) { tone([440, 554, 659, 784][i] || 520, [440, 554, 659, 784][i] || 520, .16, 0, 'triangle', .22) },
    plus(n = 2) { for (let i = 0; i < n; i++) { tone(120, 55, .16, i * .11, 'square', .13); noise(500, 140, .1, i * .11, .5, 1, 'lowpass') } tone(420, 90, .3, 0, 'sawtooth', .1) },
    skip() { tone(560, 170, .28, 0, 'triangle', .26); noise(1800, 300, .2, .02, .3, 1.5); tone(170, 110, .12, .26, 'sine', .3) },
    rev() { tone(280, 920, .22, 0, 'triangle', .2); tone(920, 280, .22, .2, 'triangle', .2); noise(800, 4000, .4, 0, .18) },
    wild() { chime([523, 659, 784, 1046, 1318], 0, .065, .4, .15); noise(3000, 9000, .5, 0, .12) },
    uno() { tone(740, 740, .14, 0, 'square', .1); tone(990, 990, .22, .16, 'square', .1); chime([1318, 1568], .3, .08, .4, .1) },
    turn() { tone(660, 660, .12, 0, 'triangle', .14); tone(880, 880, .16, .1, 'triangle', .14) },
    deny() { tone(150, 110, .14, 0, 'sawtooth', .12) },
    win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, f, .3, i * .13, 'triangle', .28)); chime([1568, 2093], .9, .12, .8, .12) },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * .94, .4, i * .22, 'sawtooth', .13)) }
  }
})()
