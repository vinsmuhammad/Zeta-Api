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
    house: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>'
  }
  const html = (name) => wrap(ICON[name] || '')
  const mute = (muted) => html(muted ? 'off' : 'on')
  // isi semua <i class="gi" data-gi="nama">
  const fill = (root = document) => root.querySelectorAll('[data-gi]').forEach((el) => { if (!el.firstChild) el.innerHTML = html(el.dataset.gi) })
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fill()); else fill()
  return { html, mute, fill }
})()
