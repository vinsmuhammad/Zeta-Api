// Layar akhir permainan (menang / kalah / seri / sesi selesai). Semua digambar sendiri.
window.CaturEnd = (() => {
  'use strict'
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const CROWN = '<svg viewBox="0 0 120 90"><path d="M12 72 6 20l30 24L60 6l24 38 30-24-6 52z" fill="#d9b56a" stroke="#8a5a00" stroke-width="3"/><rect x="12" y="74" width="96" height="11" rx="3" fill="#e0a100"/><circle cx="6" cy="18" r="6" fill="#fff3b0"/><circle cx="60" cy="6" r="6" fill="#fff3b0"/><circle cx="114" cy="18" r="6" fill="#fff3b0"/><circle cx="60" cy="58" r="8" fill="#9c3328"/><circle cx="32" cy="60" r="5" fill="#3f6377"/><circle cx="88" cy="60" r="5" fill="#3f6377"/></svg>'
  const SHIELD = '<svg viewBox="0 0 100 100"><g class="l"><path d="M50 6 10 18v30c0 24 17 39 40 47L44 70l10-18-12-18z" fill="#6b7a99"/></g><g class="r"><path d="M50 6l40 12v30c0 24-17 39-40 47l-6-25 10-18-12-18z" fill="#56627d"/></g></svg>'
  const SCALE = '<svg viewBox="0 0 100 100" fill="none" stroke="#cfd6e6" stroke-width="5" stroke-linecap="round"><g class="beam"><path d="M14 28h72M14 28 4 56h20zM86 28 76 56h20z"/></g><path d="M50 16v70M30 88h40"/></svg>'
  let box = null, raf = 0
  function close() { cancelAnimationFrame(raf); box?.remove(); box = null }
  function particles(cv, kind) {
    const c = cv.getContext('2d'), W = (cv.width = innerWidth), H = (cv.height = innerHeight), t0 = performance.now()
    const col = ['#d9b56a', '#b5654f', '#7e9ea6', '#8fa878', '#e9dcbc']
    const fall = Array.from({ length: kind === 'win' ? 110 : 90 }, () => ({ x: rnd(0, W), y: rnd(-H, 0), v: rnd(.6, 1.4), a: rnd(0, TAU), c: col[(Math.random() * 5) | 0] }))
    let works = [], next = 0, last = t0
    const draw = (now) => {
      const dt = Math.min(40, now - last) / 16, t = (now - t0) / 1000
      last = now
      c.clearRect(0, 0, W, H)
      if (kind === 'win') {
        c.save(); c.translate(W / 2, H * .36); c.rotate(t * .25); c.fillStyle = '#d9b56a14'
        for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(0, 0); c.lineTo(H, -H * .09); c.lineTo(H, H * .09); c.fill() }
        c.restore()
        if (t > next && t < 9) { next = t + .45; const x = rnd(W * .1, W * .9), y = rnd(H * .08, H * .5), color = col[(Math.random() * 5) | 0]; works.push({ x, y, color, t }) }
        works = works.filter((w) => t - w.t < 1.1)
        for (const w of works) {
          const k = (t - w.t) / 1.1, r = 110 * (1 - (1 - k) ** 3)
          c.strokeStyle = w.color; c.globalAlpha = 1 - k; c.lineWidth = 2.5
          for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, at = (q) => [w.x + Math.cos(a) * r * q, w.y + Math.sin(a) * r * q + k * k * 50]; c.beginPath(); c.moveTo(...at(.75)); c.lineTo(...at(1)); c.stroke() }
        }
        c.globalAlpha = 1
      }
      for (const p of fall) {
        p.a += .08 * dt
        if (kind === 'win') { p.y += p.v * 3 * dt; p.x += Math.sin(p.a) * dt; c.fillStyle = p.c; c.fillRect(p.x, p.y, 7, 11 * Math.abs(Math.cos(p.a))) }
        else if (kind === 'lose') { p.y += p.v * 11 * dt; p.x -= 1.5 * dt; c.strokeStyle = '#8fa8d055'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + 3, p.y - 20); c.stroke() }
        else { p.y += p.v * dt; p.x += Math.sin(p.a) * dt; c.fillStyle = '#cfd6e655'; c.beginPath(); c.arc(p.x, p.y, 2.5, 0, TAU); c.fill() }
        if (p.y > H) p.y = -20
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
  }
  // kind: win | lose | draw. button = teks tombol tutup (kosong = tidak bisa ditutup)
  function show({ kind, title, name, reason, button }) {
    close()
    box = document.createElement('div')
    box.className = 'end ' + kind
    box.innerHTML = `<canvas></canvas><div class="endcard"><div class="emblem">${kind === 'win' ? CROWN : kind === 'lose' ? SHIELD : SCALE}</div><h2></h2><strong></strong><p></p><button type="button"></button></div>`
    const set = (q, v) => { const el = box.querySelector(q); el.textContent = v || ''; el.hidden = !v }
    set('h2', title); set('strong', name); set('p', reason); set('button', button)
    box.querySelector('button').onclick = close
    document.body.append(box)
    if (!calm.matches) particles(box.querySelector('canvas'), kind)
  }
  return { show, close }
})()
