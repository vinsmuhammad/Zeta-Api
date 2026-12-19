// Dadu 3D (kubus CSS) buatan sendiri: dilempar ke atas, berputar, jatuh, memantul dua kali, lalu berhenti
// tepat di angka dari server. Bayangan di tanah mengecil-membesar mengikuti tinggi dadu.
window.LudoDice = (() => {
  'use strict'
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
  const FIN = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] } // [putar X, putar Y] agar angka n menghadap depan
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  let wrap, cube, shade, cur = 1
  const R = (a, b) => a + Math.random() * (b - a)
  const tf = (x, y) => `rotateX(${x}deg) rotateY(${y}deg)`
  return {
    build(el) {
      el.innerHTML = `<div class="dwrap"><i class="dshade"></i><div class="dtilt"><div class="dcube">${[1, 2, 3, 4, 5, 6].map((n) =>
        `<div class="dface f${n}">${Array.from({ length: 9 }, (_, i) => (PIPS[n].includes(i) ? `<b class="pip${n === 1 ? ' big' : ''}"></b>` : '<s></s>')).join('')}</div>`).join('')}</div></div></div>`
      wrap = el.querySelector('.dwrap'); cube = el.querySelector('.dcube'); shade = el.querySelector('.dshade')
      this.face(1)
    },
    face(n) { cur = n; if (cube) cube.style.transform = tf(...FIN[n]) },
    tint(color) { if (wrap) wrap.style.setProperty('--now', color) },
    pulse() { if (wrap && !calm()) wrap.animate([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], { duration: 380, easing: 'ease-out' }) },
    /** lempar dadu menuju angka n. hooks: shake(), land(power), bounce() */
    async throw(n, hk = {}) {
      if (!cube) return
      const [fx, fy] = FIN[n]
      if (calm()) { this.face(n); hk.land?.(.8); return }
      const T = 1050, sx = fx + 360 * (2 + ((Math.random() * 2) | 0)) * (Math.random() < .5 ? -1 : 1), sy = fy + 360 * (2 + ((Math.random() * 3) | 0)) * (Math.random() < .5 ? -1 : 1)
      const dx = R(-30, 30)
      hk.shake?.()
      const a = wrap.animate([
        { transform: 'translate(0,0) scale(1)', easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `translate(${dx * .5}px,-118px) scale(1.12)`, offset: .27, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: `translate(${dx}px,0) scale(1)`, offset: .54, easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `translate(${dx * .6}px,-40px)`, offset: .68, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: `translate(${dx * .3}px,0)`, offset: .8, easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `translate(${dx * .1}px,-12px)`, offset: .9, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: 'translate(0,0)' }
      ], { duration: T, fill: 'forwards' })
      cube.animate([{ transform: tf(sx, sy) }, { transform: tf(fx, fy) }], { duration: T * .8, easing: 'cubic-bezier(.25,.6,.35,1)', fill: 'forwards' })
      shade.animate([
        { scale: '1', opacity: .5 }, { scale: '.5', opacity: .18, offset: .27 }, { scale: '1', opacity: .5, offset: .54 },
        { scale: '.75', opacity: .32, offset: .68 }, { scale: '1', opacity: .5, offset: .8 }, { scale: '.9', opacity: .42, offset: .9 }, { scale: '1', opacity: .5 }
      ], { duration: T, fill: 'forwards' })
      setTimeout(() => hk.land?.(1), T * .54); setTimeout(() => hk.bounce?.(), T * .8); setTimeout(() => hk.bounce?.(), T * .98)
      await new Promise((r) => setTimeout(r, T + 30))
      // tetapkan hasil akhir, lalu buang animasi supaya tidak menumpuk
      this.face(n)
      a.cancel(); wrap.style.transform = ''; cube.getAnimations().forEach((x) => x.cancel()); shade.getAnimations().forEach((x) => x.cancel())
      this.pulse()
    }
  }
})()
