// Efek suara catur, disintesis dengan Web Audio (tanpa file audio). Dipasang dengan membungkus CaturFX & CaturEnd.
(() => {
  'use strict'
  let ac = null, out = null, noiseBuf = null, muted = false
  try { muted = localStorage.getItem('catur-mute') === '1' } catch {}
  function unlock() { // browser baru mengizinkan suara setelah halaman disentuh
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    if (!ac) {
      ac = new A()
      const comp = ac.createDynamicsCompressor()
      out = ac.createGain(); out.gain.value = .55
      out.connect(comp); comp.connect(ac.destination)
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ac.state === 'running') flush()
    else ac.resume().then(flush).catch(() => {})
  }
  // iPhone hanya menganggap sentuhan sah saat jari DIANGKAT, bukan saat baru menempel
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true)
  let pending = null // jingle akhir yang belum bisa berbunyi karena halaman belum disentuh
  function flush() {
    if (!pending || muted || ac.state !== 'running') return
    const kind = pending
    pending = null
    if (document.querySelector('.end')) jingle(kind)
  }
  const ready = () => !muted && ac && ac.state === 'running' && !document.hidden
  function env(node, at, dur, vol) {
    const g = ac.createGain()
    g.gain.setValueAtTime(.0001, at)
    g.gain.exponentialRampToValueAtTime(vol, at + Math.min(.02, dur / 4))
    g.gain.exponentialRampToValueAtTime(.0001, at + dur)
    node.connect(g); g.connect(out)
  }
  // nada: meluncur dari f ke f2. t = jeda (detik)
  function tone(f, f2, dur, t = 0, type = 'sine', vol = .3) {
    if (!ready()) return
    const o = ac.createOscillator(), at = ac.currentTime + t
    o.type = type === 'sine' ? 'sine' : 'triangle'
    o.frequency.setValueAtTime(f, at)
    o.frequency.exponentialRampToValueAtTime(f2, at + dur)
    env(o, at, dur, vol); o.start(at); o.stop(at + dur + .05)
  }
  // desis tersaring: angin, debu, benturan
  function noise(f, f2, dur, t = 0, vol = .3, type = 'bandpass') {
    if (!ready()) return
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), at = ac.currentTime + t
    s.buffer = noiseBuf; s.loop = true; fl.type = type
    fl.frequency.setValueAtTime(f, at)
    fl.frequency.exponentialRampToValueAtTime(f2, at + dur)
    s.connect(fl); env(fl, at, dur, vol); s.start(at); s.stop(at + dur + .05)
  }
  const thud = (t, vol = .6, f = 160) => { const j = .96 + Math.random() * .08; tone(f * 1.9 * j, f * 1.7 * j, .09, t, 'sine', vol * .7); tone(f * 4.7 * j, f * 4.5 * j, .035, t, 'sine', vol * .25); noise(2600, 900, .025, t, vol * .7, 'bandpass') }
  const chime = (notes, t = 0, gap = .08, dur = .35, vol = .18) => notes.forEach((f, i) => { const at = t + i * (gap + Math.random() * .008); tone(f, f, dur, at, 'sine', vol); tone(f * 3.93, f * 3.93, dur * .18, at, 'sine', vol * .3) })
  const walk = {
    p: (s) => { thud(s * .5, .35, 220); thud(s, .45, 200) },
    n: (s) => { noise(300, 2400, s * .6, 0, .2); thud(s * .93, .7, 130); thud(s * .93 + .09, .35, 110) }, // derap kuda
    b: (s) => { noise(600, 4000, s, 0, .22); chime([880, 1318], s * .8, .05, .3, .12) },
    r: (s) => { noise(90, 260, s * .9, 0, .5, 'lowpass'); thud(s * .93, .9, 100) },
    q: (s) => { chime([523, 659, 784, 1046, 1318], 0, s / 6, .3, .12, 'sine'); thud(s, .3) },
    k: (s) => { [0, 1, 2].forEach((i) => thud((i + 1) * s / 3 - .05, .35, 150)); chime([392, 587], 0, .1, s, .12) },
  }
  const kill = {
    p: (t) => { noise(5000, 1500, .13, t - .09, .5, 'highpass'); noise(6000, 1800, .13, t + .07, .5, 'highpass'); tone(1900, 1200, .25, t + .07, 'triangle', .15) },
    n: (t) => { thud(t, 1, 110); noise(2000, 200, .35, t, .5, 'lowpass'); tone(500, 70, .3, t + .05, 'square', .12) },
    b: (t) => { chime([1046, 1318, 1568, 2093], t - .15, .07, .8, .14, 'sine'); noise(1000, 7000, .8, t, .15) },
    r: (t) => { thud(t, 1, 90); noise(3000, 100, .6, t, .7, 'lowpass'); tone(300, 1400, .5, t + .1, 'sine', .15) },
    q: (t) => { for (let i = 0; i < 6; i++) tone(2500 - i * 250, 200, .09, t - .06 + i * .045, 'sawtooth', .18); thud(t + .12, .9, 80); noise(5000, 300, .7, t + .12, .45) },
    k: (t) => { chime([392, 523, 659, 784], t - .25, .1, .5, .16, 'sawtooth'); thud(t + .3, .8, 90) },
  }
  const pick = {
    p: () => tone(300, 620, .16, 0, 'square', .12),
    n: () => { tone(700, 1100, .1, 0, 'sawtooth', .14); tone(1100, 500, .28, .09, 'sawtooth', .14) }, // ringkikan
    b: () => chime([988, 1480], 0, .07, .4, .14, 'sine'),
    r: () => noise(120, 300, .22, 0, .5, 'lowpass'),
    q: () => chime([784, 988, 1175, 1568], 0, .05, .3, .12, 'sine'),
    k: () => chime([523, 784], 0, .09, .5, .14),
  }

  const fx = window.CaturFX, { walk: w0, kill: k0, promote: p0, select: s0 } = fx
  let last = ''
  fx.walk = (el, kind, a, b) => { const ms = w0(el, kind, a, b); walk[kind](ms / 1000); return ms }
  fx.kill = (el, kind, pos, hit) => { k0(el, kind, pos, hit); kill[kind](hit / 1000) }
  fx.select = (pos, kind) => { s0(pos, kind); const key = pos ? pos.join() + kind : ''; if (key && key !== last) pick[kind](); last = key }
  fx.promote = (el, pos, delay, swap) => {
    p0(el, pos, delay, swap)
    const t = delay / 1000
    tone(150, 1200, .85, t, 'sawtooth', .12); noise(300, 6000, .85, t, .2); thud(t + .85, .8, 120)
    chime([523, 659, 784, 1046, 1318, 1568], t + .85, .07, .6, .17)
  }
  function jingle(kind) {
    if (kind === 'win') { // terompet kemenangan, simbal, lalu kembang api
      for (const type of ['square', 'triangle']) chime([523, 523, 523, 659, 784, 659, 784, 1046], 0, .15, .4, type === 'square' ? .2 : .35, type)
      chime([523, 659, 784, 1046], 1.25, 0, 1.6, .22)
      noise(8000, 3000, 1.2, 1.25, .3, 'highpass')
      for (let i = 0; i < 7; i++) { tone(400, 1800, .25, 1.8 + i * .45, 'sine', .12); thud(2.05 + i * .45, .5, 180); noise(6000, 1500, .35, 2.07 + i * .45, .25, 'highpass') }
    } else if (kind === 'lose') { // nada turun "wah wah", perisai pecah, hujan
      ;[392, 370, 349].forEach((f, i) => tone(f, f * .96, .42, i * .45, 'sawtooth', .28))
      tone(330, 196, 1.3, 1.35, 'sawtooth', .3)
      thud(.8, 1, 90); noise(5000, 400, .5, .85, .5)
      noise(2500, 1200, 3.5, .2, .12)
    } else { // seri: dua nada bergantian lalu akor menggantung
      chime([440, 554, 440, 554], 0, .22, .45, .3, 'triangle')
      chime([392, 523, 587], .95, 0, 1.4, .22, 'sine')
    }
  }
  const show = window.CaturEnd.show
  window.CaturEnd.show = (o) => {
    show(o)
    if (ready()) return jingle(o.kind)
    pending = o.kind // diputar begitu layar disentuh
    if (!muted) {
      const hint = document.createElement('small')
      hint.textContent = 'Ketuk layar untuk mendengar suaranya'
      document.querySelector('.endcard')?.append(hint)
      addEventListener('pointerup', () => hint.remove(), { once: true })
    }
  }
  // bunyi peringatan saat skak
  const status = document.getElementById('status')
  let check = false
  new MutationObserver(() => {
    const now = status.textContent.includes('SKAK')
    if (now && !check) { tone(880, 880, .14, .7, 'square', .2); tone(880, 880, .2, .9, 'square', .2) }
    check = now
  }).observe(status, { childList: true, characterData: true, subtree: true })
  // tombol suara nyala / mati
  const btn = document.createElement('button')
  btn.type = 'button'
  const label = () => { btn.textContent = muted ? 'Suara: mati' : 'Suara: nyala'; btn.setAttribute('aria-pressed', String(!muted)) }
  btn.onclick = () => { muted = !muted; try { localStorage.setItem('catur-mute', muted ? '1' : '0') } catch {} label(); if (!muted) { unlock(); setTimeout(() => chime([660, 990]), 60) } }
  label()
  document.querySelector('header').insertBefore(btn, document.getElementById('role'))
})()
