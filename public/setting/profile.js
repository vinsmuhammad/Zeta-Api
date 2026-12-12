import { drawProfile, LIMITS } from './cardrender.js'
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
  const wrap = h(`<div class="wrap"><div class="pv"><canvas id="cv" width="1280" height="720"></canvas>
    <p class="hint">Preview. Bingkai / badge / banner animasi tampil diam di sini; di WhatsApp <b>.profile</b> dikirim sebagai GIF kalau ada yang beranimasi.</p></div>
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
    let t = tile(none('Putih polos'), st.banner === '', true); t.onclick = () => { st.banner = ''; sync() }; gB.append(t)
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

  const cv = $('#cv'), ctx = cv.getContext('2d')
  let avatar = null, busy = false, again = false
  async function draw() {
    if (busy) { again = true; return }
    busy = true
    do {
      again = false
      const bannerImg = st.banner === 'custom' ? await loadImage(customURL) : st.banner ? await loadImage(url('banners', find('banners', st.banner) || { file: '' })) : null
      const frame = st.frame && find('frames', st.frame) ? await loadImage(url('frames', find('frames', st.frame))) : null
      const badges = await Promise.all(st.badges.map((id) => (find('badges', id) ? loadImage(url('badges', find('badges', id))) : null)))
      ctx.clearRect(0, 0, 1280, 720)
      drawProfile(ctx, { user: { ...S.card, nickname: st.nickname, bio: st.bio }, avatar, banner: bannerImg, frame, badges })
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
