// Ikon buatan sendiri untuk halaman game (pengganti emoji). Semua garis tipis, warna mengikuti teks.
window.GIcon = (() => {
  'use strict'
  const wrap = (body) => `<svg class="gi-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
  const ICON = {
    // mata (penonton)
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    // pengeras suara
    on: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11"/>',
    off: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    // panah
    prev: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    fast: '<path d="M5 5l7 7-7 7M12 5l7 7-7 7"/>',
    // judul game
    chess: '<path d="M7 20h11M8.5 20c0-4 .6-6.2 3.2-8.6-1.6.2-3.2.9-4.4 2.1L5 12.6 8.6 6c1-1.8 3-3 5.4-2.5 3 .6 4.6 3.5 4.6 7V20"/><circle cx="13.2" cy="8.2" r=".6"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.3"/><circle cx="15.5" cy="8.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="8.5" cy="15.5" r="1.3"/><circle cx="15.5" cy="15.5" r="1.3"/></g>',
    ball: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.6"/><path d="M6.4 8.2a7 7 0 0 1 3-2.4"/>',
    cards: '<rect x="6.5" y="3.5" width="11" height="17" rx="2.6"/><ellipse cx="12" cy="12" rx="2.8" ry="5.4" transform="rotate(32 12 12)"/>',
    ludo: '<circle cx="12" cy="7.2" r="3.2"/><path d="M8 20.5h8M9.2 20.5c.2-3.4 1.1-5.2 2.8-7.2 1.7 2 2.6 3.8 2.8 7.2"/>',
    // pesan sistem di chat
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    door: '<path d="M6 20V5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V20"/><path d="M4 20h16"/><circle cx="14.6" cy="12.5" r=".7"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    warn: '<path d="M12 4 3 19.5h18z"/><path d="M12 10v4.5M12 17v.2"/>',
    swap: '<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5"/>',
    bot: '<rect x="5" y="8" width="14" height="10.5" rx="3"/><path d="M12 8V4.5"/><circle cx="9.3" cy="13" r=".8"/><circle cx="14.7" cy="13" r=".8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    house: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>'
  }
  // emoji di awal pesan sistem (dibuat server) -> ikon buatan sendiri; emoji lain dibuang. Pesan pemain tidak disentuh.
  const SYS = { '🎲': 'dice', '🚪': 'door', '⏱': 'clock', '⏳': 'clock', '🎯': 'target', '🎱': 'ball', '⚠': 'warn', '🤝': 'swap', '🤖': 'bot', '➕': 'plus', '⚔': 'play' }
  const EMO = /[\p{Extended_Pictographic}\uFE0F\u200D]/gu
  const sys = (text) => {
    const t = String(text ?? ''), m = t.match(/^\s*(\p{Extended_Pictographic})\uFE0F?\s*/u), out = []
    const name = m && SYS[m[1]]
    if (name) { const i = document.createElement('i'); i.className = 'gi'; i.innerHTML = html(name); out.push(i) }
    out.push(t.slice(m ? m[0].length : 0).replace(EMO, '').replace(/\s+([,.!?])/g, '$1').trim())
    return out
  }
  const html = (name) => wrap(ICON[name] || '')
  const mute = (muted) => html(muted ? 'off' : 'on')
  // isi semua <i class="gi" data-gi="nama">
  const fill = (root = document) => root.querySelectorAll('[data-gi]').forEach((el) => { if (!el.firstChild) el.innerHTML = html(el.dataset.gi) })
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fill()); else fill()
  return { html, mute, fill, sys }
})()
