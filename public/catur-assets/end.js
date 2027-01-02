// Layar akhir permainan untuk SEMUA game: piala berkilau (juara 1), perak (juara 2), perunggu (juara 3, makin redup),
// piala retak (kalah), piala pudar (seri). Semua digambar sendiri. Satu fungsi `verdict` menentukan hasilnya
// supaya animasi, judul, dan tulisan selalu sama.
window.CaturEnd = (() => {
  'use strict'
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const V = {
    gold: { t: ['#fff6c2', '#ffd45e', '#a86a00'], glow: '#ffc43a', halo: 1, glint: .95, ray: .11, spark: 42, conf: true, title: '#ffd45e', border: '#ffd45e88', sh: 'drop-shadow(0 0 18px #ffc43acc)', card: '0 0 50px #ffb02055', bg: '#3a2a05f2' },
    silver: { t: ['#ffffff', '#c6cedc', '#677286'], glow: '#b4c3e0', halo: .55, glint: .55, ray: .05, spark: 18, title: '#dfe5f1', border: '#c6cedc66', sh: 'drop-shadow(0 0 12px #b4c3e077)', card: '0 0 34px #b4c3e033', bg: '#222a3cf2' },
    bronze: { t: ['#f6d6b4', '#c98550', '#6f3d1b'], glow: '#d68a52', halo: .3, glint: .28, ray: .02, spark: 7, title: '#e3a77c', border: '#c9855055', sh: 'drop-shadow(0 0 7px #d68a5244)', card: '0 0 22px #c9855022', bg: '#2a1a10f2' },
    lose: { t: ['#9a9ea8', '#666a75', '#2f323a'], glow: '#000', halo: 0, glint: 0, ray: 0, spark: 0, dust: 70, title: '#8fa8d0', border: '#8fa8d033', sh: 'none', card: '0 10px 40px #000a', bg: '#101a30f2' },
    draw: { t: ['#eef1f7', '#b9c0cf', '#5f687a'], glow: '#cfd6e6', halo: .28, glint: .35, ray: 0, spark: 6, title: '#cfd6e6', border: '#cfd6e644', sh: 'drop-shadow(0 0 8px #cfd6e644)', card: 'none', bg: '#1a1d27f2' }
  }
  const SHAPES = `<path d="M31 24H18C12 24 10 30 12 38C15 52 24 58 35 60" fill="none" stroke="url(#twg)" stroke-width="7" stroke-linecap="round"/><path d="M89 24H102C108 24 110 30 108 38C105 52 96 58 85 60" fill="none" stroke="url(#twg)" stroke-width="7" stroke-linecap="round"/><path d="M30 12H90V44C90 70 76 86 60 88C44 86 30 70 30 44Z" fill="url(#twg)"/><path d="M36 18H44V44C44 60 50 72 58 78C46 74 36 62 36 44Z" fill="#fff" opacity=".26"/><path d="M53 86H67V104H53Z" fill="url(#twg)"/><path d="M40 102H80L85 116H35Z" fill="url(#twg)"/><rect x="28" y="116" width="64" height="16" rx="3" fill="url(#twg)"/><rect x="40" y="121" width="40" height="5" rx="2" fill="#000" opacity=".2"/><path d="M60 26l4.4 9 9.8 1.2-7.2 6.8 1.9 9.7L60 47.8l-8.9 4.9 1.9-9.7-7.2-6.8 9.8-1.2z" fill="#fff" opacity=".55"/>`
  const CRACK = 'M60 10 52 28 68 42 54 60 66 76 57 100 62 118 58 134'
  const DEFS = `<defs><linearGradient id="twg" gradientUnits="userSpaceOnUse" x1="10" y1="10" x2="110" y2="132"><stop offset="0" style="stop-color:var(--t1)"/><stop offset=".5" style="stop-color:var(--t2)"/><stop offset="1" style="stop-color:var(--t3)"/></linearGradient><linearGradient id="twl"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="twc"><path d="M30 12H90V44C90 70 76 86 60 88C44 86 30 70 30 44Z"/><path d="M53 86H67V104H53Z"/><path d="M40 102H80L85 116H35Z"/><rect x="28" y="116" width="64" height="16" rx="3"/></clipPath><clipPath id="twcl"><path d="M0 0H60V10L52 28 68 42 54 60 66 76 57 100 62 118 58 134V140H0Z"/></clipPath><clipPath id="twcr"><path d="M120 0H60V10L52 28 68 42 54 60 66 76 57 100 62 118 58 134V140H120Z"/></clipPath></defs>`
  const trophy = (broken) => broken
    ? `<svg viewBox="0 0 120 140">${DEFS}<g class="tw-half l" clip-path="url(#twcl)">${SHAPES}</g><g class="tw-half r" clip-path="url(#twcr)">${SHAPES}</g><path class="tw-crack" pathLength="100" d="${CRACK}"/><g class="tw-bits"><path d="M56 34l9 3-4 8z"/><path d="M62 62l8 2-3 8z"/><path d="M55 92l7 1-3 7z"/></g></svg>`
    : `<svg viewBox="0 0 120 140">${DEFS}<g>${SHAPES}</g><g clip-path="url(#twc)"><g class="tw-gl"><rect x="-40" y="-10" width="20" height="170" transform="skewX(-20)" fill="url(#twl)"/></g></g></svg>`

  const CSS = `
html body .end.tw{background:radial-gradient(circle at 50% 34%,var(--bg1),#05060af5 72%);overflow:auto}
.end.tw .endcard{background:#101014d9;border:1px solid var(--bd);box-shadow:var(--csh);width:min(350px,100%)}
.end.tw h2{color:var(--ttl);font-size:24px;margin:0}
.end.tw .endcard button{margin-top:4px}
.tw-emb{position:relative;width:132px;margin-top:-6px}
.tw-emb::before{content:"";position:absolute;left:50%;top:48%;width:290px;height:290px;translate:-50% -50%;border-radius:50%;background:radial-gradient(circle,var(--glow) 0%,transparent 64%);opacity:var(--halo);animation:tw-pulse 2.2s ease-in-out infinite alternate;pointer-events:none}
.tw-emb svg{position:relative;width:100%;display:block;overflow:visible;filter:var(--sh)}
.tw-emb{animation:tw-in 1s cubic-bezier(.2,1.5,.4,1) both}
.tw-gold .tw-emb svg{animation:tw-float 2.4s 1s ease-in-out infinite}
.tw-silver .tw-emb svg{animation:tw-float 3.2s 1s ease-in-out infinite}
.tw-bronze .tw-emb svg{animation:tw-float 4.4s 1s ease-in-out infinite}
.tw-gl{translate:0 0;opacity:var(--gl);animation:tw-glint var(--gs,2.6s) 1.1s ease-in-out infinite}
.tw-gold{--gs:2.2s}.tw-silver{--gs:3.4s}.tw-bronze{--gs:5s}.tw-draw{--gs:4s}
.tw-half{transform-origin:60px 134px}
.tw-lose .tw-emb svg{animation:tw-shake .45s .55s both}
.tw-half.l{animation:tw-brk-l 1s 1.05s cubic-bezier(.5,0,.8,.5) forwards}
.tw-half.r{animation:tw-brk-r 1s 1.05s cubic-bezier(.5,0,.8,.5) forwards}
.tw-crack{fill:none;stroke:#07080c;stroke-width:2.6;stroke-linejoin:round;stroke-dasharray:100;stroke-dashoffset:100;animation:tw-draw .6s .5s ease-out forwards}
.tw-bits path{fill:var(--t2);opacity:0;animation:tw-drop 1.2s 1.05s ease-in forwards}
.tw-bits path:nth-child(2){animation-delay:1.15s}.tw-bits path:nth-child(3){animation-delay:1.25s}
.tw-lose .tw-emb::after{content:"";position:absolute;left:50%;bottom:-6px;width:110px;height:12px;translate:-50% 0;border-radius:50%;background:#0006;filter:blur(4px)}
.tw-rank{list-style:none;margin:4px 0 0;padding:0;width:100%;display:grid;gap:6px}
.tw-rank li{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:10px;background:#ffffff0d;font-size:14px;text-align:left;animation:card .5s both}
.tw-rank li.me{background:#ffffff1f;outline:1px solid var(--ttl)}
.tw-rank li span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tw-rank li em{font-style:normal;color:var(--mute,#8d8e94);font-size:12px}
.tw-rank b{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:12px;color:#1a1305;background:#5d616b}
.tw-rank li:nth-child(1) b{background:#ffd45e}.tw-rank li:nth-child(2) b{background:#c6cedc}.tw-rank li:nth-child(3) b{background:#c98550}.tw-rank li:nth-child(4) b{color:#e8e8ee}
.tw-rank li:nth-child(2){animation-delay:.1s}.tw-rank li:nth-child(3){animation-delay:.2s}.tw-rank li:nth-child(4){animation-delay:.3s}
@keyframes tw-in{from{translate:0 -190px;rotate:-24deg;scale:1.9;opacity:0}}
@keyframes tw-float{50%{translate:0 -7px}}
@keyframes tw-pulse{from{scale:.88;opacity:calc(var(--halo)*.65)}to{scale:1.06;opacity:var(--halo)}}
@keyframes tw-glint{0%{translate:0 0}55%,100%{translate:190px 0}}
@keyframes tw-draw{to{stroke-dashoffset:0}}
@keyframes tw-shake{25%{translate:-3px 0}50%{translate:3px 1px}75%{translate:-2px 0}}
@keyframes tw-brk-l{to{translate:-7px 3px;rotate:-6deg}}
@keyframes tw-brk-r{to{translate:8px 6px;rotate:8deg}}
@keyframes tw-drop{0%{opacity:1;translate:0 0}to{opacity:0;translate:-6px 110px;rotate:200deg}}
@media (prefers-reduced-motion:reduce){.tw-emb,.tw-emb svg,.tw-emb::before,.tw-gl,.tw-half,.tw-crack,.tw-bits path,.tw-rank li{animation:none!important}.tw-crack{stroke-dashoffset:0}.tw-half.l{translate:-7px 3px;rotate:-6deg}.tw-half.r{translate:8px 6px;rotate:8deg}.tw-bits{display:none}}`

  let box = null, raf = 0, styled = false
  function close() { cancelAnimationFrame(raf); box?.remove(); box = null }
  function inject() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s) }

  function particles(cv, key, emb) {
    const cfg = V[key], c = cv.getContext('2d'), t0 = performance.now()
    let W = 0, H = 0, last = t0
    const fit = () => { W = cv.width = innerWidth; H = cv.height = innerHeight }
    fit()
    const sparks = Array.from({ length: cfg.spark }, () => ({ a: rnd(0, TAU), d: rnd(45, 160), ph: rnd(0, TAU), sp: rnd(.6, 1.3), sz: rnd(3, 8) }))
    const fall = Array.from({ length: cfg.conf ? 100 : cfg.dust || 0 }, () => ({ x: rnd(0, W), y: rnd(-H, 0), v: rnd(.5, 1.4), a: rnd(0, TAU), c: ['#ffd45e', '#fff3b0', '#e0a100', '#f6f0d8', '#d9b56a'][(Math.random() * 5) | 0] }))
    let shards = null
    const star = (x, y, r) => { c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill() }
    const draw = (now) => {
      if (innerWidth !== W || innerHeight !== H) fit()
      const dt = Math.min(40, now - last) / 16, t = (now - t0) / 1000
      last = now
      c.clearRect(0, 0, W, H)
      const r = emb.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2
      if (cfg.ray) {
        c.save(); c.translate(cx, cy); c.rotate(t * .2); c.fillStyle = cfg.glow; c.globalAlpha = cfg.ray * Math.min(1, t / .8)
        for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(0, 0); c.lineTo(H, -H * .07); c.lineTo(H, H * .07); c.fill() }
        c.restore()
      }
      if (t > .9) { // kilau bintang di sekitar piala
        c.fillStyle = cfg.glow
        for (const s of sparks) {
          const k = Math.max(0, Math.sin(t * 3 * s.sp + s.ph)) ** 2
          if (k < .02) continue
          c.globalAlpha = k * Math.min(1, cfg.halo + .3)
          star(cx + Math.cos(s.a) * s.d, cy + Math.sin(s.a) * s.d * .9 - ((t * s.sp * 14) % 30), s.sz * (.5 + k))
        }
      }
      if (key === 'lose' && t > 1.1) { // serpihan beterbangan saat piala pecah
        if (!shards) shards = Array.from({ length: 16 }, () => ({ x: cx, y: cy, vx: rnd(-3, 3), vy: rnd(-5, -1), a: rnd(0, TAU), s: rnd(-.2, .2), z: rnd(3, 6) }))
        c.fillStyle = '#7b808c'
        for (const p of shards) { p.vy += .25 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.s * dt; c.globalAlpha = Math.max(0, 1 - (t - 1.1) / 1.4); c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillRect(-p.z, -p.z / 2, p.z * 2, p.z); c.restore() }
      }
      for (const p of fall) {
        p.a += .08 * dt
        if (cfg.conf) { p.y += p.v * 3 * dt; p.x += Math.sin(p.a) * dt; c.globalAlpha = 1; c.fillStyle = p.c; c.fillRect(p.x, p.y, 7, 11 * Math.abs(Math.cos(p.a))) }
        else { p.y += p.v * 1.3 * dt; p.x += Math.sin(p.a) * .4 * dt; c.globalAlpha = .35; c.fillStyle = '#8fa8d0'; c.fillRect(p.x, p.y, 2.5, 2.5) }
        if (p.y > H) p.y = -20
      }
      c.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
  }

  // ---- hasil ----
  // result: {winner, ranks?}, you: indeks kursi (atau 'w'/'b' di catur) / null, names: nama semua pemain menurut indeks.
  const norm = (w) => (w === 'w' ? 0 : w === 'b' ? 1 : w)
  function verdict({ result, you, names }) {
    const w = norm(result?.winner)
    if (w === null || w === undefined) return { kind: 'draw', place: 0, total: names.length, title: 'Permainan berakhir', name: '', ranks: [] }
    let order = (Array.isArray(result.ranks) ? result.ranks : []).filter((i) => i >= 0 && i < names.length)
    order = [w, ...order.filter((i) => i !== w)]
    for (let i = 0; i < names.length; i++) if (!order.includes(i)) order.push(i)
    const me = norm(you), total = order.length, seat = me === null || me === undefined ? -1 : order.indexOf(me)
    return build({ order: order.map((i) => names[i] ?? ''), seat, total, winner: names[w] ?? result.name ?? '' })
  }
  function build({ order, seat, total, winner }) {
    const place = seat + 1, ranks = order.map((name, k) => ({ name, place: k + 1, me: k === seat }))
    const multi = total > 2, base = { place, total, name: 'Pemenang: ' + winner, ranks: multi ? ranks : [] }
    if (seat < 0) return { ...base, kind: 'watch', place: 1, title: 'Kita punya pemenang' }
    if (place === 1) return { ...base, kind: 'win', title: multi ? 'Juara 1! Kamu menang' : 'Kamu menang!' }
    if (place === total) return { ...base, kind: 'lose', title: 'Kamu kalah' }
    return { ...base, kind: 'place', title: 'Kamu juara ' + place }
  }
  // catatan sesi yang sudah dihapus: note = {winner, text, ranks:[nama], place}
  function fromNote(n) {
    if (!n || !n.winner) return { kind: 'draw', place: 0, total: 0, title: 'Sesi permainan telah selesai', name: 'Berakhir tanpa pemenang', ranks: [], reason: n?.text }
    const order = Array.isArray(n.ranks) && n.ranks.length ? n.ranks : [n.winner]
    const v = build({ order, seat: n.place > 0 ? n.place - 1 : -1, total: order.length, winner: n.winner })
    return { ...v, reason: n.text, title: v.kind === 'watch' ? 'Sesi permainan telah selesai' : v.title }
  }
  const variant = (o) => o.place === 2 && o.kind === 'place' ? 'silver' : o.place === 3 && o.kind === 'place' ? 'bronze' : o.kind === 'lose' ? 'lose' : o.kind === 'draw' ? 'draw' : o.kind === 'place' ? 'bronze' : 'gold'

  // kind: win | place | lose | draw | watch. button = teks tombol tutup (kosong = tidak bisa ditutup)
  function show(o) {
    close(); inject()
    const key = variant(o), v = V[key]
    box = document.createElement('div')
    box.className = `end tw tw-${key}`
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', o.title || '')
    const st = box.style
    ;[['--t1', v.t[0]], ['--t2', v.t[1]], ['--t3', v.t[2]], ['--glow', v.glow], ['--halo', v.halo], ['--gl', v.glint], ['--sh', v.sh], ['--csh', v.card], ['--bd', v.border], ['--ttl', v.title], ['--bg1', v.bg]].forEach(([k, x]) => st.setProperty(k, x))
    box.innerHTML = `<canvas></canvas><div class="endcard"><div class="emblem tw-emb">${trophy(key === 'lose')}</div><h2></h2><strong></strong><p></p><ol class="tw-rank"></ol><button type="button"></button></div>`
    const set = (q, x) => { const el = box.querySelector(q); el.textContent = x || ''; el.hidden = !x }
    set('h2', o.title); set('strong', o.name); set('p', o.reason); set('button', o.button)
    const ol = box.querySelector('ol')
    for (const r of o.ranks || []) { const li = document.createElement('li'), b = document.createElement('b'), n = document.createElement('span'); li.className = r.me ? 'me' : ''; b.textContent = r.place; n.textContent = r.name; li.append(b, n); if (r.me) { const e = document.createElement('em'); e.textContent = 'kamu'; li.append(e) } ol.append(li) }
    ol.hidden = !ol.children.length
    box.querySelector('button').onclick = close
    document.body.append(box)
    if (!calm.matches) particles(box.querySelector('canvas'), key, box.querySelector('.tw-emb'))
  }
  return { show, close, verdict, fromNote, variant }
})()
