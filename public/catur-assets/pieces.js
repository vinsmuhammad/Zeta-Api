// Bidak catur gambar sendiri (SVG bergradasi), pengganti karakter simbol.
window.CaturPieces = (() => {
  'use strict'
  const base = '<path d="M10 40.500h25v-3.500l-3-2.500H13l-3 2.500z"/><path d="M13.500 34.500h18l-1.500-3H15z"/>'
  const ball = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`
  const SHAPE = {
    p: '<path d="M16 31.500c0-5 4-7 4-12h5c0 5 4 7 4 12z"/><path d="M17 20.500h11l-1.500-2.500h-8z"/>' + ball(22.5, 13, 5.5),
    r: '<path d="M15.500 31.500l1.500-15h11l1.500 15z"/><path d="M12.500 16.500V7h4.500v3.500h3.500V7h4v3.500H28V7h4.500v9.500z"/>',
    n: '<path d="M15 31.500c0-7 8-8 7.500-13l-6 4.500-5-2.500 1-4 7-8 2-4.500 3 3.500c7 1.500 9.500 8 9.500 13 0 5-2 7-2 11z"/><circle class="eye" cx="20" cy="13.500" r="1.400"/><path class="ln" d="M27 11c4 4 4 11 2 17"/>',
    b: '<path d="M16.500 31.500c1-4 2-5 2-7h8c0 2 1 3 2 7z"/><path d="M22.500 8c6 4.500 8 9 6 13.500-1 2.200-3 3-6 3s-5-.800-6-3c-2-4.500 0-9 6-13.500z"/><path class="ln" d="M25 11.500l-4.500 8"/>' + ball(22.5, 6, 2.6),
    q: '<path d="M15 31.500L9.500 12l7 9 1-12.500 5 11.500 5-11.500 1 12.500 7-9L30 31.500z"/>' + [[9.5, 10.5], [17.5, 7], [27.5, 7], [35.5, 10.5]].map(([x, y]) => ball(x, y, 2.4)).join('') + ball(22.5, 14.5, 2),
    k: '<path d="M15 31.500c-7-7-6-14 0-14.500 4-.300 6.500 2 7.500 4 1-2 3.500-4.300 7.500-4 6 .500 7 7.500 0 14.500z"/><path d="M20.500 20V11h-4V7h4V2.500h4V7h4v4h-4v9z"/>'
  }
  const NS = 'http://www.w3.org/2000/svg'
  const defs = document.createElementNS(NS, 'svg')
  defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.setAttribute('class', 'defs'); defs.setAttribute('aria-hidden', 'true')
  const grad = (id, a, b, c) => `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2=".35"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`
  defs.innerHTML = '<defs>' + grad('cw', '#f8edcf', '#e6cf9c', '#b39460') + grad('cb', '#6a4a37', '#3a2619', '#1c100a') + '</defs>'
  document.body.append(defs)
  return { svg: (k) => `<svg viewBox="0 0 45 45">${SHAPE[k]}${base}</svg>` }
})()
