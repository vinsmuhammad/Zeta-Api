// Layar loading semua game (catur, uno, ular tangga, monopoli, biliard, ludo, football).
// 1) menampilkan logo + nama game, lalu memuat sumber daya (CSS, skrip, font, data ruang) dengan progres nyata,
// 2) setelah siap, minta pemain MENGETUK sekali. Ketukan itu yang membangunkan mesin suara browser,
//    jadi suara game tidak lagi hilang di awal permainan. Tanpa ketukan, browser memang melarang bunyi.
// Gaya mengikuti website: gelap polos, panel + garis tipis, aksen putih, font Poppins.
(() => {
  'use strict'
  if (window.__gameLoader) return
  window.__gameLoader = true
  const doc = document
  let ov = null
  try {
    // logo tiap game: ikon garis yang sama dengan ikon judul di game-icons.js (viewBox 24)
    const GAMES = {
      ludo: { name: 'Ludo', ln: '<circle cx="12" cy="7.2" r="3.2"/><path d="M8 20.5h8M9.2 20.5c.2-3.4 1.1-5.2 2.8-7.2 1.7 2 2.6 3.8 2.8 7.2"/>' },
      football: { name: 'Football', ln: '<circle cx="12" cy="12" r="9.5"/><path d="M12 8.3l3.5 2.6-1.3 4.1H9.8l-1.3-4.1z"/><path d="M12 8.3V2.8M15.5 10.9l5.2-1.8M14.2 15l3.2 4.5M9.8 15l-3.2 4.5M8.5 10.9L3.3 9.1"/>' },
      uno: { name: 'Uno', ln: '<rect x="6.5" y="3.5" width="11" height="17" rx="2.6"/><ellipse cx="12" cy="12" rx="2.8" ry="5.4" transform="rotate(32 12 12)"/>' },
      biliard: { name: 'Biliard', ln: '<circle cx="12" cy="12" r="9.5"/>', dots: '<circle cx="12" cy="12" r="4.6"/>', cut: '<circle cx="12" cy="10.4" r="1.2"/><circle cx="12" cy="13.7" r="1.5"/>' },
      catur: { name: 'Catur', ln: '<path d="M7 20h11M8.5 20c0-4 .6-6.2 3.2-8.6-1.6.2-3.2.9-4.4 2.1L5 12.6 8.6 6c1-1.8 3-3 5.4-2.5 3 .6 4.6 3.5 4.6 7V20"/><circle cx="13.2" cy="8.2" r=".6"/>' },
      monopoli: { name: 'Monopoli', ln: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>' },
      ulartangga: { name: 'Ular Tangga', ln: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/>', dots: '<circle cx="8.5" cy="8.5" r="1.3"/><circle cx="15.5" cy="8.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="8.5" cy="15.5" r="1.3"/><circle cx="15.5" cy="15.5" r="1.3"/>' }
    }
    const key = (location.pathname.split('/')[1] || '').replace(/\.html$/, '')
    const game = GAMES[key] || { name: (doc.title || 'Game').trim(), ln: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M10 8.5l6 3.5-6 3.5z"/>' }
    const title = game.name

    const st = doc.createElement('style')
    st.textContent = `
@font-face{font-family:GLoadUI;src:url(/fonts/Poppins-Medium.ttf);font-weight:400 600;font-display:swap}
@font-face{font-family:GLoadUI;src:url(/fonts/Poppins-Bold.ttf);font-weight:700;font-display:swap}
#gload{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom));color:#ececef;font:500 14px/1.45 GLoadUI,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;overflow:hidden;
background:radial-gradient(circle at 50% 36%,#18181b 0,#0b0b0c 60%);transition:opacity .35s ease}
#gload::before{content:'';position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:44px 44px;-webkit-mask-image:radial-gradient(circle at 50% 38%,#000 0,transparent 68%);mask-image:radial-gradient(circle at 50% 38%,#000 0,transparent 68%)}
#gload.out{opacity:0;pointer-events:none}
#gload.out .gl-wrap{transform:scale(1.04);transition:transform .35s ease}
#gload .gl-wrap{position:relative;display:flex;flex-direction:column;align-items:center;width:min(300px,78vw);animation:gl-in .5s cubic-bezier(.2,.8,.2,1) both}
#gload .gl-logo{position:relative;width:136px;height:136px;display:grid;place-items:center;margin-bottom:22px}
#gload .gl-ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
#gload .gl-ring circle{fill:none;stroke-width:2.5;stroke-linecap:round}
#gload .gl-ring .tr{stroke:#2a2b2f}
#gload .gl-ring .pg{stroke:#f2f2f5;stroke-dasharray:402;stroke-dashoffset:402}
#gload .gl-tile{width:102px;height:102px;border-radius:50%;display:grid;place-items:center;background:#141416;border:1px solid #2a2b2f;color:#f2f2f5;box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.04);animation:gl-breathe 2.6s ease-in-out infinite}
#gload .gl-tile svg{width:60px;height:60px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
#gload .gl-tile .ln>*{opacity:0;stroke-dasharray:1;stroke-dashoffset:1;animation:gl-draw 1.1s cubic-bezier(.4,0,.2,1) forwards,gl-show .01s forwards}
#gload .gl-tile .dots{fill:currentColor;stroke:none;opacity:0;animation:gl-show .45s ease .9s forwards}
#gload .gl-tile .cut{fill:none;stroke:#141416;stroke-width:.85;opacity:0;animation:gl-show .45s ease 1s forwards}
#gload.ready .gl-tile{animation:gl-pop .55s cubic-bezier(.2,1.4,.4,1)}
#gload.ready .gl-logo::after{content:'';position:absolute;inset:0;border-radius:50%;border:2px solid #f2f2f5;animation:gl-burst .7s ease-out forwards;pointer-events:none}
#gload h2{margin:0;font-size:28px;line-height:1.15;font-weight:700;letter-spacing:.2px;color:#f2f2f5}
#gload .gl-sub{margin:6px 0 26px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:700;color:#8d8e94}
#gload .gl-load{width:100%}
#gload .gl-bar{height:6px;border-radius:99px;background:#1b1b1e;border:1px solid #2a2b2f;overflow:hidden}
#gload .gl-bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#9a9ba1,#f2f2f5)}
#gload .gl-info{display:flex;justify-content:space-between;gap:12px;margin-top:10px;font-size:12px;color:#8d8e94}
#gload .gl-msg{min-height:1.3em;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gload .gl-pct{font-variant-numeric:tabular-nums;color:#ececef;font-weight:600}
#gload .gl-go,#gload .gl-note{display:none}
#gload.ready .gl-load{display:none}
#gload.ready .gl-go{display:flex;animation:gl-up .45s cubic-bezier(.2,.8,.2,1) both,gl-ping 2.2s ease-out .6s infinite}
#gload.ready .gl-note{display:flex;animation:gl-up .45s ease .12s both}
#gload .gl-go{width:100%;height:50px;align-items:center;justify-content:center;gap:10px;padding:0 20px;border-radius:12px;border:1px solid #f2f2f5;background:#f2f2f5;color:#0b0b0c;font:700 16px/1 GLoadUI,system-ui,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .15s,transform .1s}
#gload .gl-go:hover{background:#fff}
#gload .gl-go:active{transform:scale(.97)}
#gload .gl-go:focus-visible{outline:2px solid rgba(255,255,255,.55);outline-offset:3px}
#gload .gl-go svg{width:18px;height:18px;fill:currentColor}
#gload .gl-note{align-items:center;justify-content:center;gap:7px;margin-top:14px;font-size:12px;white-space:nowrap;color:#8d8e94}
#gload .gl-note svg{width:15px;height:15px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
@keyframes gl-in{from{opacity:0;transform:translateY(10px)}}
@keyframes gl-up{from{opacity:0;transform:translateY(8px)}}
@keyframes gl-draw{to{stroke-dashoffset:0}}
@keyframes gl-show{to{opacity:1}}
@keyframes gl-breathe{50%{transform:scale(1.035)}}
@keyframes gl-pop{40%{transform:scale(1.1)}}
@keyframes gl-burst{from{opacity:.55;transform:scale(.8)}to{opacity:0;transform:scale(1.3)}}
@keyframes gl-ping{0%{box-shadow:0 0 0 0 rgba(242,242,245,.4)}70%,100%{box-shadow:0 0 0 14px rgba(242,242,245,0)}}
@media (prefers-reduced-motion:reduce){#gload,#gload *,#gload::before{animation:none!important;transition:none!important}#gload .gl-tile .ln>*{opacity:1;stroke-dashoffset:0}#gload .gl-tile .dots,#gload .gl-tile .cut{opacity:1}}`
    ;(doc.head || doc.documentElement).appendChild(st)

    ov = doc.createElement('div')
    ov.id = 'gload'
    ov.setAttribute('role', 'dialog')
    ov.setAttribute('aria-modal', 'true')
    ov.setAttribute('aria-label', 'Memuat ' + title)
    ov.innerHTML = `<div class="gl-wrap">
<div class="gl-logo"><svg class="gl-ring" viewBox="0 0 136 136" aria-hidden="true"><circle class="tr" cx="68" cy="68" r="64"/><circle class="pg" cx="68" cy="68" r="64"/></svg>
<div class="gl-tile"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="ln">${game.ln}</g>${game.dots ? `<g class="dots">${game.dots}</g>` : ''}${game.cut ? `<g class="cut">${game.cut}</g>` : ''}</svg></div></div>
<h2></h2><p class="gl-sub">Memuat permainan</p>
<div class="gl-load"><div class="gl-bar"><i></i></div><div class="gl-info"><span class="gl-msg" aria-live="polite">Memuat sumber daya…</span><span class="gl-pct">0%</span></div></div>
<button class="gl-go" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg><span>Mulai bermain</span></button>
<div class="gl-note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"/></svg><span>Mengaktifkan suara permainan</span></div>
</div>`
    ov.querySelector('h2').textContent = title
    ov.querySelectorAll('.ln > *').forEach((el, i) => { el.setAttribute('pathLength', '1'); el.style.animationDelay = (.12 + i * .14) + 's,0s' })
    doc.documentElement.appendChild(ov)

    const $ = (s) => ov.querySelector(s)
    const pg = $('.gl-ring .pg'), fill = $('.gl-bar i'), pct = $('.gl-pct'), msg = $('.gl-msg'), btn = $('.gl-go')

    let total = 0, done = 0, finished = false, shown = 0
    const paint = () => { const p = Math.max(0, Math.min(100, shown)); pg.style.strokeDashoffset = String(402 * (1 - p / 100)); fill.style.width = p + '%'; pct.textContent = Math.round(p) + '%' }
    // angka progres bergerak halus menuju target (bukan loncat per langkah)
    const tick = () => {
      if (finished) return
      const target = total ? (done / total) * 100 : 0
      // merayap pelan di depan target supaya terasa hidup, tapi tidak pernah melewati langkah berikutnya
      const cap = Math.min(96, target + (total ? 100 / total : 0) * .85)
      const goal = shown < target ? target : Math.min(cap, shown + .12)
      shown += (goal - shown) * .1
      paint(); requestAnimationFrame(tick)
    }
    paint(); requestAnimationFrame(tick)

    const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))])
    const track = (label, p) => {
      total++
      return p.catch(() => {}).then(() => { done++; if (!finished) msg.textContent = label })
    }
    const when = (ok, ev, el) => new Promise((r) => { if (ok()) return r(); el.addEventListener(ev, r, { once: true }) })

    // 1. stylesheet
    const links = [...doc.querySelectorAll('link[rel="stylesheet"]')]
    const cssAll = links.map((l) => withTimeout(new Promise((r) => { if (l.sheet) return r(); l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }) }), 10000))
    const css = track('Tampilan dimuat', Promise.all(cssAll))

    // 2. seluruh skrip game
    const page = track('Skrip game dimuat', withTimeout(when(() => doc.readyState === 'complete', 'load', window), 15000))

    // 3. font yang dipakai stylesheet (dibaca otomatis dari @font-face)
    const fonts = track('Font dimuat', css.then(() => {
      const fam = new Set()
      for (const s of doc.styleSheets) {
        let rules; try { rules = s.cssRules } catch { continue }
        for (const r of rules || []) if (r.type === 5) fam.add(r.style.getPropertyValue('font-family').replace(/["']/g, '').trim())
      }
      const all = [...fam].filter(Boolean).map((f) => doc.fonts.load('16px "' + f + '"').catch(() => {}))
      all.push(doc.fonts.load('700 16px GLoadUI').catch(() => {}))
      return withTimeout(Promise.all(all).then(() => doc.fonts.ready), 8000)
    }))

    // 4. data ruang permainan: halaman menulis "Memuat…" di #role sampai data pertama datang
    const room = track('Menyambung ke ruang permainan', withTimeout(when(() => doc.readyState !== 'loading', 'DOMContentLoaded', doc).then(() => new Promise((r) => {
      const role = doc.getElementById('role')
      const loaded = () => !role || !/^\s*Memuat/i.test(role.textContent)
      if (loaded()) return r()
      const mo = new MutationObserver(() => { if (loaded()) { mo.disconnect(); r() } })
      mo.observe(role, { childList: true, characterData: true, subtree: true })
    })), 8000))

    const start = performance.now()
    const ready = () => {
      if (finished) return
      finished = true
      shown = 100; paint()
      ov.classList.add('ready')
      ov.querySelector('.gl-sub').textContent = 'Siap dimainkan'
      try { btn.focus({ preventScroll: true }) } catch {}
    }
    // beri waktu ring terisi penuh dulu sebelum tombol muncul
    Promise.all([css, page, fonts, room]).then(() => { done = total; setTimeout(ready, Math.max(350, 700 - (performance.now() - start))) })
    setTimeout(ready, 20000) // jaring pengaman: jangan pernah menahan pemain selamanya

    btn.addEventListener('click', () => {
      ov.classList.add('out')
      setTimeout(() => ov.remove(), 400)
      window.dispatchEvent(new Event('game-start'))
    })
  } catch (e) {
    if (ov) ov.remove() // loader gagal → game tetap jalan seperti biasa
  }
})()
