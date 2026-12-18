// Layar loading semua game (catur, uno, ular tangga, monopoli, biliard).
// 1) memuat sumber daya (CSS, skrip, font, data ruang) sambil menampilkan progres,
// 2) setelah siap, minta pemain MENGETUK sekali. Ketukan itu yang membangunkan mesin suara browser,
//    jadi suara game tidak lagi hilang di awal permainan. Tanpa ketukan, browser memang melarang bunyi.
(() => {
  'use strict'
  if (window.__gameLoader) return
  window.__gameLoader = true
  const doc = document
  let ov = null
  try {
    const title = (doc.title || 'Game').trim()
    const st = doc.createElement('style')
    st.textContent = `
#gload{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom));background:#0b0b0c;color:#f3ecd2;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;transition:opacity .25s}
#gload.out{opacity:0;pointer-events:none}
#gload .ring{width:46px;height:46px;border-radius:50%;border:4px solid #2a2a2e;border-top-color:#d9a21b;animation:gl-spin .9s linear infinite}
#gload.ready .ring{animation:none;border-color:#d9a21b}
#gload h2{margin:6px 0 0;font-size:26px;letter-spacing:.3px}
#gload .bar{width:min(280px,72vw);height:8px;border-radius:99px;background:#222226;overflow:hidden}
#gload .bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#b8801a,#ffd45e);transition:width .25s ease-out}
#gload .msg{margin:0;min-height:1.3em;font-size:14px;color:#b9b2a0}
#gload button{display:none;margin-top:6px;padding:14px 34px;border:0;border-radius:12px;background:#d9a21b;color:#1a1204;font-weight:700;font-size:17px;font-family:inherit;cursor:pointer;box-shadow:0 4px 18px rgba(217,162,27,.35)}
#gload button:active{transform:scale(.97)}
#gload.ready button{display:inline-block}
#gload small{display:none;max-width:280px;font-size:12px;color:#8d8777}
#gload.ready small{display:block}
@keyframes gl-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#gload .ring{animation:none}#gload .bar i,#gload{transition:none}}`
    ;(doc.head || doc.documentElement).appendChild(st)

    ov = doc.createElement('div')
    ov.id = 'gload'
    ov.setAttribute('role', 'dialog')
    ov.setAttribute('aria-modal', 'true')
    ov.setAttribute('aria-label', 'Memuat ' + title)
    const ring = doc.createElement('div'); ring.className = 'ring'
    const h = doc.createElement('h2'); h.textContent = title
    const bar = doc.createElement('div'); bar.className = 'bar'
    const fill = doc.createElement('i'); bar.appendChild(fill)
    const msg = doc.createElement('p'); msg.className = 'msg'; msg.setAttribute('aria-live', 'polite'); msg.textContent = 'Memuat sumber daya…'
    const btn = doc.createElement('button'); btn.type = 'button'; btn.textContent = '▶ Ketuk untuk mulai'
    const note = doc.createElement('small'); note.textContent = 'Ketukan ini mengaktifkan suara permainan.'
    ov.append(ring, h, bar, msg, btn, note)
    doc.documentElement.appendChild(ov)

    let total = 0, done = 0, finished = false
    const render = () => { fill.style.width = Math.round((total ? done / total : 0) * 100) + '%' }
    const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))])
    const track = (label, p) => {
      total++; render()
      return p.catch(() => {}).then(() => { done++; if (!finished) msg.textContent = label; render() })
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
      fill.style.width = '100%'
      ov.classList.add('ready')
      msg.textContent = 'Siap dimainkan'
      try { btn.focus({ preventScroll: true }) } catch {}
    }
    Promise.all([css, page, fonts, room]).then(() => setTimeout(ready, Math.max(0, 450 - (performance.now() - start))))
    setTimeout(ready, 20000) // jaring pengaman: jangan pernah menahan pemain selamanya

    btn.addEventListener('click', () => {
      ov.classList.add('out')
      setTimeout(() => ov.remove(), 300)
      window.dispatchEvent(new Event('game-start'))
    })
  } catch (e) {
    if (ov) ov.remove() // loader gagal → game tetap jalan seperti biasa
  }
})()
