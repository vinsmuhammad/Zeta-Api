import { drawProfile, LIMITS, PROFILE, frameRect, badgeRect } from './cardrender.js'
import { $, h, esc, api, boot, toast, loadImage, prepareImage, pickFile, countdown } from './common.js'

boot('Pengaturan Profil', (S) => {
  const cat = S.catalog || {}
  const st = { ...{ nickname: '', bio: '', banner: '', frame: '', badges: [] }, ...S.data }
  let customURL = ''
  const dirs = { banners: 'banners', frames: 'frames', badges: 'badges' }
  const url = (kind, item) => `/media/profile/${dirs[kind]}/${encodeURIComponent(item.file)}`
  const find = (kind, id) => (cat[kind] || []).find((x) => x.id === id)

  const app = $('#app')
  app.append(h(`<header class="bar"><h1>Profil saya</h1><small id="exp"></small><span class="sp"></span><button class="btn pri" id="save">Simpan ke bot</button></header>`))
  // Preview berlapis seperti hasil di WhatsApp: banner animasi → kartu (canvas) → bingkai animasi → badge animasi → titik status.
  // Bagian yang beranimasi ditampilkan sebagai <img> (GIF / APNG bergerak sendiri), sisanya digambar di canvas.
  const wrap = h(`<div class="wrap"><div class="pv"><div class="pstage" id="ps">
      <img class="lay" id="pb" alt="" draggable="false" hidden><canvas class="lay" id="cv" width="1280" height="720"></canvas>
      <img class="lay" id="pf" alt="" draggable="false" hidden><div id="pbd"></div><canvas class="lay" id="ct" width="1280" height="720"></canvas></div>
    <p class="hint" id="pvh">Preview — banner, bingkai dan badge animasi bergerak di sini sama seperti hasil <b>.profile</b> di WhatsApp.</p></div>
    <div class="panel" id="pn"></div></div>`)
  app.append(wrap)
  countdown($('#exp'), S.expires)
  const pn = $('#pn', wrap)

  pn.append(h(`<div><h3>Nama tampilan</h3><input type="text" id="nick" maxlength="${LIMITS.maxName}" placeholder="${esc(S.card?.nama || 'Nama')}" value="${esc(st.nickname)}"><p class="hint">Kosongkan untuk memakai nama WhatsApp. Maks ${LIMITS.maxName} huruf.</p>
    <h3>Bio</h3><textarea id="bio" maxlength="${LIMITS.maxBio}" placeholder="Tulis bio kamu…">${esc(st.bio)}</textarea><p class="hint"><span id="bc">0</span>/${LIMITS.maxBio}</p></div>`))
  const gridOf = (id, cls = '') => { const g = h(`<div class="grid ${cls}" id="${id}"></div>`); return g }
  const q = { banners: '', frames: '', badges: '' } // kata kunci pencarian per bagian
  const nav = [] // fungsi pembaruan tombol panah
  // Baris yang bisa digeser: swipe di HP, tombol ‹ › di layar lebar
  const rowbox = (g) => {
    const b = h('<div class="rowbox"><button type="button" class="nav l hide" aria-label="Geser kiri">‹</button><button type="button" class="nav r hide" aria-label="Geser kanan">›</button></div>')
    const [bl, br] = b.querySelectorAll('.nav')
    b.prepend(g)
    const upd = () => { bl.classList.toggle('hide', g.scrollLeft < 4); br.classList.toggle('hide', g.scrollLeft + g.clientWidth >= g.scrollWidth - 4) }
    const step = (d) => g.scrollBy({ left: d * Math.max(120, g.clientWidth * 0.8), behavior: 'smooth' })
    bl.onclick = () => step(-1); br.onclick = () => step(1)
    g.addEventListener('scroll', upd, { passive: true }); nav.push(upd)
    return b
  }
  const searchBox = (kind, label) => {
    const i = h(`<input type="text" class="srch hide" placeholder="Cari ${label}…" aria-label="Cari ${label}" autocomplete="off">`)
    i.oninput = () => { q[kind] = i.value.trim().toLowerCase(); renderGrids() }
    return i
  }
  const match = (kind, it) => !q[kind] || it.id.toLowerCase().includes(q[kind]) || String(it.name).toLowerCase().includes(q[kind])
  pn.append(h('<h3>Banner</h3>')); const sB = searchBox('banners', 'banner'); const gB = gridOf('gB', 'banners'); pn.append(sB, rowbox(gB))
  pn.append(h('<h3>Bingkai foto</h3>')); const sF = searchBox('frames', 'bingkai'); const gF = gridOf('gF'); pn.append(sF, rowbox(gF))
  pn.append(h(`<h3>Badge <span style="text-transform:none;letter-spacing:0">(maks ${LIMITS.maxBadges}, urutan sesuai pilihan)</span></h3>`)); const sG = searchBox('badges', 'badge'); const gG = gridOf('gG'); pn.append(sG, rowbox(gG))

  const tile = (inner, sel, wide, tag, no) => { const t = h(`<button class="tile ${wide ? 'wide' : ''} ${sel ? 'sel' : ''}" type="button">${inner}${tag ? '<span class="tag">GIF</span>' : ''}${no ? `<span class="no">${no}</span>` : ''}</button>`); return t }
  function renderGrids() {
    const keep = [gB.scrollLeft, gF.scrollLeft, gG.scrollLeft]
    gB.innerHTML = ''; gF.innerHTML = ''; gG.innerHTML = ''
    sB.classList.toggle('hide', (cat.banners || []).length <= 8); sF.classList.toggle('hide', (cat.frames || []).length <= 8); sG.classList.toggle('hide', (cat.badges || []).length <= 8)
    const none = (txt) => `<span>${txt}</span>`
    let t = tile(none('Bawaan'), st.banner === '', true); t.onclick = () => { st.banner = ''; sync() }; gB.append(t)
    for (const it of (cat.banners || []).filter((x) => match('banners', x))) { t = tile(`<img src="${url('banners', it)}" alt="${esc(it.name)}" loading="lazy" onerror="this.replaceWith(document.createTextNode('${esc(it.name)}'))">`, st.banner === it.id, true, it.animated); t.title = it.name; t.onclick = () => { st.banner = it.id; sync() }; gB.append(t) }
    t = tile(customURL ? `<img src="${customURL}">` : none('+ Upload banner'), st.banner === 'custom', true); t.onclick = async () => {
      if (customURL && st.banner !== 'custom') { st.banner = 'custom'; return sync() }
      const f = await pickFile(); if (!f) return
      try {
        const p = await prepareImage(f, LIMITS.maxImageBytes, 1600)
        await api('upload', { body: { b64: p.b64 } })
        customURL = `data:${p.mime};base64,${p.b64}`; st.banner = 'custom'; sync(); toast('Banner diunggah')
      } catch (e) { toast(e.message, true) }
    }; gB.append(t)
    t = tile(none('Tanpa'), st.frame === ''); t.onclick = () => { st.frame = ''; sync() }; gF.append(t)
    for (const it of (cat.frames || []).filter((x) => match('frames', x))) { t = tile(`<img src="${url('frames', it)}" loading="lazy" onerror="this.replaceWith(document.createTextNode('${esc(it.name)}'))">`, st.frame === it.id, false, it.animated); t.title = it.name; t.onclick = () => { st.frame = it.id; sync() }; gF.append(t) }
    for (const it of (cat.badges || []).filter((x) => match('badges', x))) {
      const i = st.badges.indexOf(it.id)
      t = tile(`<img src="${url('badges', it)}" loading="lazy" onerror="this.replaceWith(document.createTextNode('${esc(it.name)}'))">`, i >= 0, false, it.animated, i >= 0 ? i + 1 : 0); t.title = it.name
      t.onclick = () => { if (i >= 0) st.badges.splice(i, 1); else if (st.badges.length < LIMITS.maxBadges) st.badges.push(it.id); else return toast(`Maksimal ${LIMITS.maxBadges} badge`, true); sync() }
      gG.append(t)
    }
    if (!(cat.badges || []).length) gG.append(h('<p class="hint">Belum ada badge di media/profile/badges bot.</p>'))
    ;[gB, gF, gG].forEach((g, k) => { g.scrollLeft = keep[k] })
    requestAnimationFrame(() => nav.forEach((f) => f()))
  }

  const cv = $('#cv'), ctx = cv.getContext('2d'), ct = $('#ct'), tctx = ct.getContext('2d')
  const pb = $('#pb'), pf = $('#pf'), pbd = $('#pbd')
  const { W: PW_, H: PH_, BANNER_H } = PROFILE
  const place = (el, r) => Object.assign(el.style, { left: r.x / PW_ * 100 + '%', top: r.y / PH_ * 100 + '%', width: r.w / PW_ * 100 + '%', height: r.h / PH_ * 100 + '%' })
  // src hanya diganti kalau berbeda, supaya GIF tidak mulai dari awal tiap kali mengetik nama / bio
  const setImg = (el, src) => { if (!src) { el.hidden = true; el.removeAttribute('src'); delete el.dataset.src; return } if (el.dataset.src !== src) { el.dataset.src = src; el.src = src } el.hidden = false }
  let avatar = null, busy = false, again = false
  async function draw() {
    if (busy) { again = true; return }
    busy = true
    do {
      again = false
      const bIt = st.banner && st.banner !== 'custom' ? find('banners', st.banner) : null
      const bannerSrc = st.banner === 'custom' ? customURL : bIt ? url('banners', bIt) : '/media/profile/banner-default.jpg'
      const fIt = st.frame ? find('frames', st.frame) : null
      const gIts = st.badges.map((id) => find('badges', id) || null)
      const [bannerImg, frame, ...badges] = await Promise.all([bannerSrc ? loadImage(bannerSrc) : null, fIt ? loadImage(url('frames', fIt)) : null, ...gIts.map((it) => (it ? loadImage(url('badges', it)) : null))])
      // animasi dikenali dari katalog bot (isi file GIF / APNG); banner upload GIF dikenali dari jenisnya
      const animBanner = !!bannerImg && (st.banner === 'custom' ? /^data:image\/gif/i.test(customURL) : !!bIt?.animated)
      const skip = { banner: animBanner, frame: !!frame && !!fIt?.animated, badges: gIts.map((it, i) => !!it?.animated && !!badges[i]) }
      ctx.clearRect(0, 0, PW_, PH_); tctx.clearRect(0, 0, PW_, PH_)
      drawProfile(ctx, { user: { ...S.card, nickname: st.nickname, bio: st.bio }, avatar, banner: bannerImg, frame, badges, skip, top: skip.frame ? tctx : undefined })
      setImg(pb, skip.banner ? bannerSrc : ''); if (skip.banner) place(pb, { x: 0, y: 0, w: PW_, h: BANNER_H })
      setImg(pf, skip.frame ? url('frames', fIt) : ''); if (skip.frame) place(pf, frameRect())
      const want = gIts.map((it, i) => (skip.badges[i] ? { i, src: url('badges', it) } : null)).filter(Boolean)
      for (const el of [...pbd.children]) if (!want.some((w) => w.i === +el.dataset.slot && w.src === el.dataset.src)) el.remove()
      for (const w of want) if (!pbd.querySelector(`[data-slot="${w.i}"]`)) { const el = h(`<img class="lay" alt="" draggable="false" data-slot="${w.i}" data-src="${w.src}">`); el.src = w.src; place(el, badgeRect(w.i)); pbd.append(el) }
      $('#pvh').innerHTML = skip.banner || skip.frame || skip.badges.some(Boolean)
        ? 'Preview beranimasi — <b>.profile</b> dikirim sebagai GIF di WhatsApp, gerakannya sama seperti ini.'
        : 'Preview — hasilnya sama seperti <b>.profile</b> di WhatsApp.'
    } while (again)
    busy = false
  }
  const sync = () => { renderGrids(); draw() }
  $('#nick').oninput = (e) => { st.nickname = e.target.value; draw() }
  $('#bio').oninput = (e) => { st.bio = e.target.value; $('#bc').textContent = [...e.target.value].length; draw() }
  $('#bc').textContent = [...st.bio].length

  $('#save').onclick = async (e) => {
    const b = e.target; b.disabled = true
    try { await api('save', { body: { data: st } }); toast('Tersimpan! Bot akan menerapkannya dalam beberapa detik.') } catch (x) { toast(x.message, true) }
    b.disabled = false
  }
  loadImage(S.avatar).then((i) => { avatar = i; draw() })
  if (st.banner === 'custom') {
    if (S.images?.length) api('image&id=' + S.images[0]).then((r) => { customURL = `data:${r.mime};base64,${r.b64}`; sync() }).catch(() => { st.banner = ''; sync() })
    else st.banner = ''
  }
  sync()
  for (const g of [gB, gF, gG]) { const el = g.querySelector('.sel'); if (el) g.scrollLeft = Math.max(0, el.offsetLeft - g.clientWidth / 2 + el.offsetWidth / 2) }
  addEventListener('resize', () => nav.forEach((f) => f()))
  requestAnimationFrame(() => nav.forEach((f) => f()))
})
