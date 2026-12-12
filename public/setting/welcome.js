import { FONTS, LIMITS, PLACEHOLDERS, defaultDesign, sanitizeDesign, renderDesign, designImages } from './cardrender.js'
import { $, h, esc, api, boot, toast, loadImage, prepareImage, pickFile, countdown } from './common.js'

boot('Desain Welcome / Bye', (S) => {
  const W = LIMITS.W, H = LIMITS.H
  const kindName = S.kind === 'goodbye' ? 'Goodbye' : 'Welcome'
  let design = sanitizeDesign(S.data?.design || defaultDesign(S.kind), S.kind)
  let caption = S.data?.caption || ''
  const hadDesign = !!S.data?.design
  let sel = null // id blok terpilih
  const imgs = new Map() // id -> Image
  const sample = { name: 'Nama Member', number: '+62 812-3456-7890', group: S.group || 'Nama Grup', count: 128, date: new Date().toLocaleDateString('id-ID') }
  const undo = [], redo = []
  const snap = () => JSON.stringify(design)
  const push = () => { undo.push(snap()); if (undo.length > 60) undo.shift(); redo.length = 0 }
  const restore = (j) => { design = JSON.parse(j); if (!design.blocks.some((b) => b.id === sel)) sel = null; all() }
  const uid = () => 'b' + Math.random().toString(36).slice(2, 8)
  const cur = () => design.blocks.find((b) => b.id === sel)

  const app = $('#app')
  app.append(h(`<header class="bar"><h1>Desain ${kindName} · ${esc(S.group || '')}</h1><small id="exp"></small><span class="sp"></span>
    <button class="btn sm" id="un">↶ Undo</button><button class="btn sm" id="re">↷ Redo</button>
    <button class="btn pri" id="save">Simpan ke bot</button></header>`))
  const ed = h(`<div class="ed"><div class="col" id="L"></div><div><div class="stagebox" id="sb"><canvas id="cv" width="${W}" height="${H}"></canvas><div id="ov"></div></div>
    <p class="hint">Klik blok untuk memilih · seret untuk memindah · tarik kotak di sudut untuk mengubah ukuran · bulatan atas untuk memutar · panah = geser 1px (Shift = 10) · Delete = hapus · Ctrl+D = gandakan.</p></div><div class="col" id="R"></div></div>`)
  app.append(ed)
  countdown($('#exp'), S.expires)
  const cv = $('#cv'), ctx = cv.getContext('2d'), ov = $('#ov'), L = $('#L'), R = $('#R')

  // ---------- gambar upload ----------
  const getImg = async (id) => {
    if (imgs.has(id)) return imgs.get(id)
    try { const r = await api('image&id=' + id); const i = await loadImage(`data:${r.mime};base64,${r.b64}`); imgs.set(id, i); return i } catch { return null }
  }
  const upload = async () => {
    const f = await pickFile(); if (!f) return null
    try {
      const p = await prepareImage(f, LIMITS.maxImageBytes, 1600)
      const r = await api('upload', { body: { b64: p.b64 } })
      imgs.set(r.id, await loadImage(`data:${p.mime};base64,${p.b64}`)); return r.id
    } catch (e) { toast(e.message, true); return null }
  }

  // ---------- render ----------
  let busy = false, again = false
  async function draw() {
    if (busy) { again = true; return }
    busy = true
    do {
      again = false
      for (const id of designImages(design)) await getImg(id)
      const c = await renderDesign({ createCanvas: (w, h2) => Object.assign(document.createElement('canvas'), { width: w, height: h2 }), image: async (id) => imgs.get(id) || null }, design, { ...sample, avatar: null, groupPic: null })
      ctx.clearRect(0, 0, W, H); ctx.drawImage(c, 0, 0)
    } while (again)
    busy = false
    overlay()
  }

  // ---------- overlay seleksi ----------
  const k = () => cv.getBoundingClientRect().width / W
  function overlay() {
    ov.innerHTML = ''
    const b = cur(); if (!b) return
    const s = k()
    const box = h(`<div class="selbox"></div>`)
    Object.assign(box.style, { left: b.x * s + 'px', top: b.y * s + 'px', width: b.w * s + 'px', height: b.h * s + 'px', transform: `rotate(${b.rot}deg)` })
    ov.append(box)
    const hd = (cls, x, y, data) => { const e = h(`<div class="hd ${cls}"></div>`); Object.assign(e.style, { left: x * s + 'px', top: y * s + 'px', transform: `rotate(${b.rot}deg)`, transformOrigin: '0 0' }); e.dataset.h = data; ov.append(e); return e }
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, a = b.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a)
    const P = (lx, ly) => ({ x: c.x + lx * cos - ly * sin, y: c.y + lx * sin + ly * cos })
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = P(sx * b.w / 2, sy * b.h / 2); const e = hd('', p.x, p.y, `${sx},${sy}`); e.style.transform = ''; e.style.cursor = (sx * sy > 0 ? 'nwse' : 'nesw') + '-resize' }
    const r = P(0, -b.h / 2 - 28 / s); const e = hd('rot', r.x, r.y, 'rot'); e.style.transform = ''
  }
  const toDesign = (ev) => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H } }
  function hit(p) {
    for (let i = design.blocks.length - 1; i >= 0; i--) {
      const b = design.blocks[i], a = -b.rot * Math.PI / 180, dx = p.x - (b.x + b.w / 2), dy = p.y - (b.y + b.h / 2)
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a)
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b
    }
    return null
  }
  let drag = null
  ov.addEventListener('pointerdown', (ev) => {
    const p = toDesign(ev), hd = ev.target.dataset?.h
    const b = cur()
    if (hd && b) {
      push(); ov.setPointerCapture(ev.pointerId)
      if (hd === 'rot') drag = { m: 'rot', b }
      else {
        const [sx, sy] = hd.split(',').map(Number), a = b.rot * Math.PI / 180
        const rot = (x, y) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) })
        const o = rot(-sx * b.w / 2, -sy * b.h / 2)
        drag = { m: 'size', b, sx, sy, opp: { x: b.x + b.w / 2 + o.x, y: b.y + b.h / 2 + o.y }, ratio: b.w / b.h }
      }
      return
    }
    const t = hit(p)
    sel = t ? t.id : null
    if (t) { push(); ov.setPointerCapture(ev.pointerId); drag = { m: 'move', b: t, ox: p.x - t.x, oy: p.y - t.y } }
    inspector(); layers(); overlay()
  })
  ov.addEventListener('pointermove', (ev) => {
    if (!drag) return
    const p = toDesign(ev), b = drag.b
    if (drag.m === 'move') {
      b.x = Math.round(p.x - drag.ox); b.y = Math.round(p.y - drag.oy)
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2
      if (Math.abs(cx - W / 2) < 6) b.x = Math.round(W / 2 - b.w / 2)
      if (Math.abs(cy - H / 2) < 6) b.y = Math.round(H / 2 - b.h / 2)
    } else if (drag.m === 'rot') {
      let d = Math.atan2(p.y - (b.y + b.h / 2), p.x - (b.x + b.w / 2)) * 180 / Math.PI + 90
      if (d > 180) d -= 360
      b.rot = Math.round(ev.shiftKey ? Math.round(d / 15) * 15 : d)
    } else {
      const a = -b.rot * Math.PI / 180, dx = p.x - drag.opp.x, dy = p.y - drag.opp.y
      const vx = dx * Math.cos(a) - dy * Math.sin(a), vy = dx * Math.sin(a) + dy * Math.cos(a)
      let w = Math.max(8, drag.sx * vx), hh = Math.max(8, drag.sy * vy)
      if (['avatar', 'group'].includes(b.type) || ev.shiftKey) { const m = Math.max(w, hh * drag.ratio); w = m; hh = m / drag.ratio }
      const r = b.rot * Math.PI / 180, o = { x: drag.sx * w / 2, y: drag.sy * hh / 2 }
      const cx = drag.opp.x + o.x * Math.cos(r) - o.y * Math.sin(r), cy = drag.opp.y + o.x * Math.sin(r) + o.y * Math.cos(r)
      b.w = Math.round(w); b.h = Math.round(hh); b.x = Math.round(cx - w / 2); b.y = Math.round(cy - hh / 2)
    }
    draw(); fillInspector()
  })
  const end = () => { drag = null }
  ov.addEventListener('pointerup', end); ov.addEventListener('pointercancel', end)
  addEventListener('resize', overlay)
  addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return
    const b = cur(); if (!b) return
    const st = e.shiftKey ? 10 : 1
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove() }
    else if (e.key.startsWith('Arrow')) { e.preventDefault(); push(); if (e.key === 'ArrowLeft') b.x -= st; if (e.key === 'ArrowRight') b.x += st; if (e.key === 'ArrowUp') b.y -= st; if (e.key === 'ArrowDown') b.y += st; draw(); fillInspector() }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dup() }
  })
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo() } else if (e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo() }
  })
  const doUndo = () => { if (!undo.length) return; redo.push(snap()); restore(undo.pop()) }
  const doRedo = () => { if (!redo.length) return; undo.push(snap()); restore(redo.pop()) }
  $('#un').onclick = doUndo; $('#re').onclick = doRedo

  // ---------- aksi blok ----------
  const room = () => (design.blocks.length >= LIMITS.maxBlocks ? (toast(`Maksimal ${LIMITS.maxBlocks} blok`, true), false) : true)
  function add(b) { if (!room()) return; push(); design.blocks.push({ rot: 0, opacity: 1, id: uid(), ...b }); sel = design.blocks.at(-1).id; all() }
  const remove = () => { const i = design.blocks.findIndex((b) => b.id === sel); if (i < 0) return; push(); design.blocks.splice(i, 1); sel = null; all() }
  const dup = () => { const b = cur(); if (!b || !room()) return; push(); const c = { ...JSON.parse(JSON.stringify(b)), id: uid(), x: b.x + 20, y: b.y + 20 }; design.blocks.push(c); sel = c.id; all() }
  const move = (d) => { const i = design.blocks.findIndex((b) => b.id === sel); if (i < 0) return; const j = d === 'top' ? design.blocks.length - 1 : d === 'bottom' ? 0 : clampI(i + d); push(); const [b] = design.blocks.splice(i, 1); design.blocks.splice(j, 0, b); all() }
  const clampI = (i) => Math.max(0, Math.min(design.blocks.length - 1, i))

  // ---------- panel kiri: tambah blok, latar, layer ----------
  function leftPanel() {
    L.innerHTML = `<h3>Tambah blok</h3><div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <button class="btn" data-a="text">＋ Teks</button><button class="btn" data-a="rect">＋ Balok</button>
      <button class="btn" data-a="image">＋ Gambar</button><button class="btn" data-a="avatar">＋ Foto member</button>
      <button class="btn" data-a="group">＋ Foto grup</button><button class="btn" data-a="circle">＋ Lingkaran</button></div>
      <h3>Latar</h3><div class="seg" id="bgt"><button data-t="gradient">Gradasi</button><button data-t="solid">Warna</button><button data-t="image">Gambar</button></div>
      <div class="row" style="margin-top:8px"><input type="color" id="c1" class="fix"><input type="color" id="c2" class="fix"><span class="hint" id="bgh"></span></div>
      <div id="bga"><label class="f">Arah gradasi: <span id="angv"></span>°</label><input type="range" id="ang" min="0" max="360"></div>
      <div id="bgi" class="hide"><button class="btn" style="width:100%;margin-top:8px" id="bgup">Pilih gambar latar…</button><label class="f">Gelapkan: <span id="dimv"></span>%</label><input type="range" id="dim" min="0" max="90"></div>
      <h3>Layer (atas → bawah)</h3><div class="layers" id="ly"></div>
      <h3>Contoh data preview</h3><label class="f">Nama</label><input type="text" id="sn"><label class="f">Nama grup</label><input type="text" id="sg"><label class="f">Member ke</label><input type="number" id="sc" min="0">`
    L.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
      const a = b.dataset.a
      if (a === 'text') add({ type: 'text', x: 400, y: 260, w: 480, h: 70, text: 'Teks baru', font: 'poppinsb', size: 44, color: '#ffffff', align: 'center', spacing: 0, lineH: 1.2, stroke: '#000000', strokeW: 0 })
      else if (a === 'rect') add({ type: 'rect', x: 400, y: 260, w: 300, h: 100, fill: '#ffffff', fill2: '', angle: 90, shape: 'rect', radius: 20, skew: 0, stroke: '#ffffff', strokeW: 0 })
      else if (a === 'circle') add({ type: 'rect', x: 500, y: 220, w: 200, h: 200, fill: '#ffffff', fill2: '', angle: 90, shape: 'circle', radius: 0, skew: 0, stroke: '#ffffff', strokeW: 0 })
      else if (a === 'avatar') add({ type: 'avatar', x: 100, y: 150, w: 280, h: 280, shape: 'circle', radius: 40, stroke: '#d4d4d9', strokeW: 5 })
      else if (a === 'group') add({ type: 'group', x: 1000, y: 200, w: 180, h: 180, shape: 'circle', radius: 40, stroke: '#d4d4d9', strokeW: 4 })
      else if (a === 'image') { const id = await upload(); if (id) add({ type: 'image', src: id, x: 440, y: 200, w: 320, h: 240, shape: 'rect', radius: 24, fit: 'cover', stroke: '#ffffff', strokeW: 0 }) }
    })
    const bg = design.bg
    const sync = () => {
      L.querySelectorAll('#bgt button').forEach((b) => b.classList.toggle('on', b.dataset.t === bg.type))
      $('#c1', L).value = bg.c1; $('#c2', L).value = bg.c2; $('#c2', L).classList.toggle('hide', bg.type !== 'gradient')
      $('#bga', L).classList.toggle('hide', bg.type !== 'gradient'); $('#bgi', L).classList.toggle('hide', bg.type !== 'image')
      $('#ang', L).value = bg.angle; $('#angv', L).textContent = bg.angle; $('#dim', L).value = Math.round(bg.dim * 100); $('#dimv', L).textContent = Math.round(bg.dim * 100)
      $('#bgh', L).textContent = bg.type === 'gradient' ? 'atas / bawah' : bg.type === 'solid' ? 'warna latar' : 'warna cadangan'
    }
    L.querySelectorAll('#bgt button').forEach((b) => b.onclick = () => { push(); bg.type = b.dataset.t; sync(); draw() })
    $('#c1', L).oninput = (e) => { bg.c1 = e.target.value; draw() }; $('#c2', L).oninput = (e) => { bg.c2 = e.target.value; draw() }
    for (const id of ['c1', 'c2', 'ang', 'dim']) $('#' + id, L).addEventListener('pointerdown', push, { once: false })
    $('#ang', L).oninput = (e) => { bg.angle = +e.target.value; $('#angv', L).textContent = bg.angle; draw() }
    $('#dim', L).oninput = (e) => { bg.dim = e.target.value / 100; $('#dimv', L).textContent = e.target.value; draw() }
    $('#bgup', L).onclick = async () => { const id = await upload(); if (id) { push(); bg.image = id; draw() } }
    $('#sn', L).value = sample.name; $('#sg', L).value = sample.group; $('#sc', L).value = sample.count
    $('#sn', L).oninput = (e) => { sample.name = e.target.value; draw() }; $('#sg', L).oninput = (e) => { sample.group = e.target.value; draw() }; $('#sc', L).oninput = (e) => { sample.count = e.target.value; draw() }
    sync(); layers()
  }
  function layers() {
    const ly = $('#ly', L); if (!ly) return
    ly.innerHTML = ''
    const icon = { text: 'T', rect: '▭', image: '🖼', avatar: '👤', group: '👥' }
    ;[...design.blocks].reverse().forEach((b) => {
      const label = b.type === 'text' ? b.text : b.type === 'avatar' ? 'Foto member' : b.type === 'group' ? 'Foto grup' : b.type === 'image' ? 'Gambar' : b.shape === 'circle' ? 'Lingkaran' : 'Balok'
      const e = h(`<div class="layer ${b.id === sel ? 'sel' : ''}"><b>${icon[b.type]}</b><span>${esc(label)}</span></div>`)
      e.onclick = () => { sel = b.id; inspector(); layers(); overlay() }; ly.append(e)
    })
  }

  // ---------- panel kanan: properti ----------
  const fld = {}
  function inspector() {
    const b = cur()
    if (!b) { R.innerHTML = `<h3>Teks pesan (caption)</h3><textarea id="cap" style="min-height:130px" placeholder="Kosong = teks bawaan grup">${esc(caption)}</textarea>
      <div class="chips">${['@user', '@group', '@count'].map((x) => `<span class="chip" data-i="${x}">${x}</span>`).join('')}</div>
      <p class="hint">Teks yang menyertai gambar. @user = orang yang masuk/keluar (di-mention), @group = nama grup, @count = jumlah member.</p>
      <h3>Aksi</h3><button class="btn" style="width:100%;margin-bottom:8px" id="tpl">Pakai template bawaan</button><button class="btn danger" style="width:100%" id="rst">Kembali ke kartu bawaan bot</button>
      <p class="hint">Pilih blok di kanvas untuk mengubah propertinya.</p>`
      $('#cap', R).oninput = (e) => { caption = e.target.value }
      R.querySelectorAll('.chip').forEach((c) => c.onclick = () => { const t = $('#cap', R); t.value += c.dataset.i; caption = t.value })
      $('#tpl', R).onclick = () => { if (confirm('Ganti seluruh desain dengan template bawaan?')) { push(); design = sanitizeDesign(defaultDesign(S.kind), S.kind); sel = null; all() } }
      $('#rst', R).onclick = async () => { if (!confirm('Hapus desain kustom dan pakai kartu bawaan bot?')) return; try { await api('save', { body: { data: { reset: true } } }); toast('Dikirim ke bot: kembali ke kartu bawaan.') } catch (x) { toast(x.message, true) } }
      return
    }
    const T = b.type
    const num = (k, label, min, max, step = 1) => `<label class="f">${label}</label><input type="number" data-k="${k}" min="${min}" max="${max}" step="${step}">`
    const color = (k, label) => `<div class="row"><label class="f fix" style="margin:0;width:90px">${label}</label><input type="color" data-k="${k}" class="fix"></div>`
    const chk = (k, label) => `<label class="chk"><input type="checkbox" data-k="${k}"> ${label}</label>`
    const shapeSeg = (opts) => `<label class="f">Bentuk</label><div class="seg" data-seg="shape">${opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`
    let html = `<h3>${{ text: 'Teks', rect: 'Balok', image: 'Gambar', avatar: 'Foto member', group: 'Foto grup' }[T]}</h3>`
    if (T === 'text') html += `<label class="f">Isi teks</label><textarea data-k="text" maxlength="200"></textarea><div class="chips">${PLACEHOLDERS.map((x) => `<span class="chip" data-i="${x}">${x}</span>`).join('')}</div>
      <label class="f">Font</label><select data-k="font">${FONTS.map((f) => `<option value="${f.id}" style="font-family:'wf-${f.id}'">${f.label}</option>`).join('')}</select>
      ${num('size', 'Ukuran', 8, 400)}<label class="f">Rata</label><div class="seg" data-seg="align">${[['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px">${color('color', 'Warna')}</div>${num('spacing', 'Jarak huruf', 0, 80)}
      ${chk('italic', 'Miring')}${chk('upper', 'HURUF BESAR')}${chk('wrap', 'Teks turun baris (pakai tinggi kotak)')}${chk('shadow', 'Bayangan')}
      <div class="row">${color('stroke', 'Garis tepi')}</div>${num('strokeW', 'Tebal garis tepi', 0, 20)}`
    if (T === 'rect') html += shapeSeg([['rect', 'Kotak'], ['rounded', 'Tumpul'], ['circle', 'Bulat']]) + `<div class="row" style="margin-top:8px">${color('fill', 'Warna')}</div>
      ${chk('grad', 'Gradasi (warna kedua)')}<div id="g2" class="row">${color('fill2', 'Warna 2')}</div>${num('angle', 'Arah gradasi', 0, 360)}${num('radius', 'Sudut tumpul', 0, 500)}${num('skew', 'Miring (derajat)', -60, 60)}
      <div class="row">${color('stroke', 'Garis tepi')}</div>${num('strokeW', 'Tebal garis', 0, 40)}${chk('shadow', 'Bayangan')}`
    if (T === 'image') html += `<button class="btn" style="width:100%;margin-bottom:6px" id="rep">Ganti gambar…</button>` + shapeSeg([['rect', 'Kotak'], ['rounded', 'Tumpul'], ['circle', 'Bulat']]) +
      `<label class="f">Isi</label><div class="seg" data-seg="fit">${[['cover', 'Penuhi'], ['contain', 'Muat']].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>${num('radius', 'Sudut tumpul', 0, 500)}<div class="row">${color('stroke', 'Garis tepi')}</div>${num('strokeW', 'Tebal garis', 0, 40)}${chk('shadow', 'Bayangan')}`
    if (T === 'avatar' || T === 'group') html += `<p class="hint">${T === 'avatar' ? 'Diisi foto profil member yang masuk/keluar.' : 'Diisi foto grup.'}</p>` + shapeSeg([['circle', 'Lingkaran'], ['square', 'Kotak'], ['rounded', 'Kotak tumpul']]) + `${num('radius', 'Sudut tumpul', 0, 500)}<div class="row">${color('stroke', 'Bingkai')}</div>${num('strokeW', 'Tebal bingkai', 0, 40)}${chk('shadow', 'Bayangan')}`
    html += `<h3>Posisi & ukuran</h3><div class="row">${num('x', 'X', -2560, 3840)}${num('y', 'Y', -1280, 1920)}</div><div class="row">${num('w', 'Lebar', 4, 3000)}${num('h', 'Tinggi', 4, 3000)}</div>${num('rot', 'Rotasi (°)', -360, 360)}
      <label class="f">Transparansi: <span id="opv"></span>%</label><input type="range" data-k="opacity" min="0" max="1" step="0.01">
      <h3>Susunan</h3><div class="row"><button class="btn sm" data-m="top">Paling depan</button><button class="btn sm" data-m="1">Naik</button><button class="btn sm" data-m="-1">Turun</button><button class="btn sm" data-m="bottom">Paling belakang</button></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="dup">Gandakan</button><button class="btn sm danger" id="del">Hapus</button></div>`
    R.innerHTML = html
    R.querySelectorAll('[data-k]').forEach((el) => {
      const k2 = el.dataset.k
      const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input'
      el.addEventListener('pointerdown', push); el.addEventListener('focus', push)
      el.addEventListener(ev, () => {
        const v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? +el.value : el.value
        if (k2 === 'grad') { b.fill2 = v ? (b.fill2 || '#888888') : ''; $('#g2', R)?.classList.toggle('hide', !v) } else b[k2] = v
        if (k2 === 'opacity') $('#opv', R).textContent = Math.round(v * 100)
        draw(); if (k2 === 'text') layers()
      })
    })
    R.querySelectorAll('[data-seg]').forEach((seg) => seg.querySelectorAll('button').forEach((bt) => bt.onclick = () => { push(); b[seg.dataset.seg] = bt.dataset.v; fillInspector(); draw() }))
    R.querySelectorAll('.chip').forEach((c) => c.onclick = () => { push(); const t = $('[data-k=text]', R); b.text = (b.text + ' ' + c.dataset.i).slice(0, 200); t.value = b.text; draw(); layers() })
    R.querySelectorAll('[data-m]').forEach((bt) => bt.onclick = () => move(isNaN(+bt.dataset.m) ? bt.dataset.m : +bt.dataset.m))
    $('#dup', R).onclick = dup; $('#del', R).onclick = remove
    $('#rep', R)?.addEventListener('click', async () => { const id = await upload(); if (id) { push(); b.src = id; draw() } })
    fillInspector()
  }
  function fillInspector() {
    const b = cur(); if (!b) return
    R.querySelectorAll('[data-k]').forEach((el) => {
      const k2 = el.dataset.k
      if (document.activeElement === el) return
      if (k2 === 'grad') { el.checked = !!b.fill2; $('#g2', R)?.classList.toggle('hide', !b.fill2); return }
      const v = b[k2]; if (v === undefined) return
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v
      if (k2 === 'opacity') $('#opv', R).textContent = Math.round(v * 100)
    })
    R.querySelectorAll('[data-seg]').forEach((seg) => seg.querySelectorAll('button').forEach((bt) => bt.classList.toggle('on', b[seg.dataset.seg] === bt.dataset.v)))
  }

  function all() { leftPanel(); inspector(); draw() }

  // ---------- simpan ----------
  $('#save').onclick = async (e) => {
    const btn = e.target; btn.disabled = true
    try {
      design = sanitizeDesign(design, S.kind)
      await api('save', { body: { data: { design, caption } } })
      toast('Tersimpan! Bot akan menerapkannya dalam beberapa detik.')
    } catch (x) { toast(x.message, true) }
    btn.disabled = false
  }
  all()
})
