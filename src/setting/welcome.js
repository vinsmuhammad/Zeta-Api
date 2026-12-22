import { FONTS, LIMITS, PLACEHOLDERS, SHAPE_LIST, ICONS, defaultDesign, sanitizeDesign, renderDesign, designImages, shapePoints } from './cardrender.js'
import { $, h, esc, api, boot, toast, loadImage, prepareImage, pickFile, countdown } from './common.js'

boot('Desain Welcome / Bye', (S) => {
  const W = LIMITS.W, H = LIMITS.H
  const kindName = S.kind === 'goodbye' ? 'Goodbye' : 'Welcome'
  const template = () => defaultDesign(S.kind, S.card)
  // belum ada desain kustom → tampilkan kartu bawaan bot, semua bagiannya sudah jadi blok yang bisa diedit
  let design = sanitizeDesign(S.data?.design || template(), S.kind)
  let caption = S.data?.caption || ''
  let sel = null // id blok terpilih
  const picked = new Set() // id layer yang dicentang
  const members = (b) => (b?.grp ? design.blocks.filter((x) => x.grp === b.grp) : b ? [b] : [])
  const userFrame = S.card?.frame ? loadImage(`/media/profile/frames/${encodeURIComponent(S.card.frame)}`) : Promise.resolve(null)
  const imgs = new Map() // id -> Image
  const sample = { name: 'Nama Member', number: '+62 812-3456-7890', group: S.group || 'Nama Grup', count: 128, date: new Date().toLocaleDateString('id-ID') }
  const undo = [], redo = []
  const snap = () => JSON.stringify(design)
  const pushSnap = (j) => { undo.push(j); if (undo.length > 60) undo.shift(); redo.length = 0 }
  const push = () => pushSnap(snap())
  const restore = (j) => { design = JSON.parse(j); picked.clear(); if (!design.blocks.some((b) => b.id === sel)) sel = null; all() }
  const uid = () => 'b' + Math.random().toString(36).slice(2, 8)
  const cur = () => design.blocks.find((b) => b.id === sel)
  const ratioLocked = (b) => b.lockRatio ?? (b.type === 'avatar' || b.type === 'group')

  const app = $('#app')
  app.append(h(`<header class="bar"><h1>Desain ${kindName} · ${esc(S.group || '')}</h1><small id="exp"></small><span class="sp"></span>
    <button class="btn sm" id="un">↶ Undo</button><button class="btn sm" id="re">↷ Redo</button>
    <button class="btn pri" id="save">Simpan ke bot</button></header>`))
  const ed = h(`<div class="ed noselect"><div class="col" id="L"></div><div class="mid"><div class="stagebox" id="sb"><canvas id="cv" width="${W}" height="${H}"></canvas><div id="ov"></div></div>
    <p class="hint">Klik / sentuh blok untuk memilih · seret untuk memindah · tarik kotak di sudut untuk mengubah ukuran · bulatan atas untuk memutar · panah = geser 1px (Shift = 10) · Delete = hapus · Ctrl+D = gandakan. Bidang latar 🔒 terkunci supaya tidak tergeser: pilih lewat daftar Layer, lalu buka kuncinya.</p></div><div class="col" id="R"></div></div>`)
  app.append(ed)
  countdown($('#exp'), S.expires)
  const cv = $('#cv'), ctx = cv.getContext('2d'), ov = $('#ov'), L = $('#L'), R = $('#R')

  // tahan lama / klik kanan di kanvas jangan memunculkan menu "Salin / Simpan gambar"; jangan mulai seleksi teks atau seret gambar
  for (const t of ['contextmenu', 'selectstart', 'dragstart']) ed.addEventListener(t, (e) => { if (!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.preventDefault() })
  cv.draggable = false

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
    try { do {
      again = false
      for (const id of designImages(design)) await getImg(id)
      const c = await renderDesign({ createCanvas: (w, h2) => Object.assign(document.createElement('canvas'), { width: w, height: h2 }), image: async (id) => imgs.get(id) || null }, design, { ...sample, avatar: null, groupPic: null, userFrame: await userFrame })
      ctx.clearRect(0, 0, W, H); ctx.drawImage(c, 0, 0)
    } while (again) } finally { busy = false }
    overlay()
  }

  // ---------- overlay seleksi ----------
  const k = () => cv.getBoundingClientRect().width / W
  function overlay() {
    ov.innerHTML = ''
    const s = k()
    const b = cur()
    for (const x of design.blocks) {
      if (x.id === sel || !(picked.has(x.id) || (b?.grp && x.grp === b.grp))) continue
      const o = h('<div class="selbox locked"></div>')
      Object.assign(o.style, { left: x.x * s + 'px', top: x.y * s + 'px', width: x.w * s + 'px', height: x.h * s + 'px', transform: `rotate(${x.rot}deg)` })
      ov.append(o)
    }
    if (!b) return
    const box = h(`<div class="selbox ${b.locked ? 'locked' : ''}"></div>`)
    Object.assign(box.style, { left: b.x * s + 'px', top: b.y * s + 'px', width: b.w * s + 'px', height: b.h * s + 'px', transform: `rotate(${b.rot}deg)` })
    ov.append(box)
    if (b.locked) return // terkunci: hanya garis putus-putus, tanpa pegangan
    const hd = (cls, x, y, data) => { const e = h(`<div class="hd ${cls}"></div>`); Object.assign(e.style, { left: x * s + 'px', top: y * s + 'px' }); e.dataset.h = data; ov.append(e); return e }
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, a = b.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a)
    const P = (lx, ly) => ({ x: c.x + lx * cos - ly * sin, y: c.y + lx * sin + ly * cos })
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = P(sx * b.w / 2, sy * b.h / 2); const e = hd('', p.x, p.y, `${sx},${sy}`); e.style.cursor = (sx * sy > 0 ? 'nwse' : 'nesw') + '-resize' }
    const r = P(0, -b.h / 2 - 30 / s); hd('rot', r.x, r.y, 'rot')
  }
  const toDesign = (ev) => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H } }

  // ---------- uji klik yang akurat (bentuk asli, bukan sekadar kotak) ----------
  const pip = (x, y, pts) => { let inn = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inn = !inn } return inn }
  const segDist = (x, y, [x1, y1], [x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy; let t = l ? ((x - x1) * dx + (y - y1) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)) }
  function inShape(b, lx, ly, hw, hh) {
    const sh = b.shape
    if (sh === 'circle') return (lx / hw) ** 2 + (ly / hh) ** 2 <= 1
    const pts = shapePoints(sh, b)
    if (pts) return pip(lx, ly, pts.map(([px, py]) => [-hw + px * 2 * hw, -hh + py * 2 * hh]))
    if (sh === 'star') return Math.abs(lx) / hw + Math.abs(ly) / hh <= 1
    return Math.abs(lx) <= hw && Math.abs(ly) <= hh
  }
  function hitBlock(b, p) {
    if (b.hidden || b.locked || b.opacity <= 0.02) return false
    const a = -b.rot * Math.PI / 180, dx = p.x - (b.x + b.w / 2), dy = p.y - (b.y + b.h / 2)
    let lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a)
    if (b.type === 'rect' && b.skew) lx -= Math.tan(b.skew * Math.PI / 180) * ly
    const tol = 7 / k()
    const hw = Math.max(b.w / 2, tol), hh = Math.max(b.h / 2, tol)
    if (b.type !== 'rect') return Math.abs(lx) <= hw && Math.abs(ly) <= hh && (b.type === 'text' || b.type === 'icon' || inShape(b, lx, ly, hw, hh))
    if (b.shape === 'poly' && b.open) { // garis terbuka: hanya dekat garisnya
      const pts = b.pts.map(([px, py]) => [-b.w / 2 + px * b.w, -b.h / 2 + py * b.h])
      return pts.some((q, i) => i && segDist(lx, ly, pts[i - 1], q) <= tol + (b.strokeW || 0) / 2)
    }
    if (b.shape === 'corners') {
      const t = Math.max(b.strokeW || 0, 0) + tol, Ln = Math.min(b.radius || 40, b.w / 2, b.h / 2) + tol
      return (Math.abs(lx) >= b.w / 2 - t && Math.abs(lx) <= b.w / 2 + t && Math.abs(ly) >= b.h / 2 - Ln) || (Math.abs(ly) >= b.h / 2 - t && Math.abs(ly) <= b.h / 2 + t && Math.abs(lx) >= b.w / 2 - Ln)
    }
    if (!inShape(b, lx, ly, hw, hh)) return false
    const hollow = !b.fill2 && b.alpha === 0 // bingkai kosong: hanya garis tepinya yang bisa diklik, supaya tidak menutupi foto di bawahnya
    if (hollow) { const t = (b.strokeW || 0) + tol; return hw - t <= 0 || hh - t <= 0 || !inShape(b, lx, ly, hw - t, hh - t) }
    return true
  }
  const hit = (p) => { for (let i = design.blocks.length - 1; i >= 0; i--) if (hitBlock(design.blocks[i], p)) return design.blocks[i]; return null }

  // ---------- seret / ubah ukuran / putar ----------
  let drag = null
  ov.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return
    ev.preventDefault() // cegah seleksi teks / menu salin saat ditahan
    document.activeElement?.blur?.()
    const p = toDesign(ev), hd = ev.target.dataset?.h
    const b = cur()
    const base = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, moved: false }
    const small = b && Math.min(b.w, b.h) * k() < 44
    if (hd && b && !b.locked && !(hd !== 'rot' && small && hitBlock(b, p))) {
      try { ov.setPointerCapture(ev.pointerId) } catch {}
      base.p = p
      if (hd === 'rot') drag = { ...base, m: 'rot', b }
      else {
        const [sx, sy] = hd.split(',').map(Number), a = b.rot * Math.PI / 180
        const rot = (x, y) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) })
        const o = rot(-sx * b.w / 2, -sy * b.h / 2)
        drag = { ...base, m: 'size', b, sx, sy, opp: { x: b.x + b.w / 2 + o.x, y: b.y + b.h / 2 + o.y }, ratio: b.w / b.h }
      }
      return
    }
    const top = hit(p)
    // blok terpilih tetap bisa diseret walau tertimpa blok yang lebih besar; ketukan biasa memilih blok paling atas
    const keep = b && hitBlock(b, p) && (!top || top.w * top.h >= b.w * b.h)
    const t = keep ? b : top
    if (keep) { base.p = p; base.tap = true }
    const changed = (t ? t.id : null) !== sel
    sel = t ? t.id : null
    if (t) { try { ov.setPointerCapture(ev.pointerId) } catch {}; drag = { ...base, m: 'move', b: t, ox: p.x - t.x, oy: p.y - t.y, peers: members(t).filter((x) => x !== t && !x.locked).map((x) => [x, x.x - t.x, x.y - t.y]) } }
    if (changed) { inspector(); layers() }
    overlay()
  })
  ov.addEventListener('pointermove', (ev) => {
    if (!drag || ev.pointerId !== drag.id) return
    if (!drag.moved) { // abaikan getaran kecil jari / mouse: sentuhan biasa tidak boleh mengubah apa pun
      if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return
      drag.moved = true; push()
    }
    ev.preventDefault()
    const p = toDesign(ev), b = drag.b
    if (drag.m === 'move') {
      b.x = Math.round(p.x - drag.ox); b.y = Math.round(p.y - drag.oy)
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2
      if (Math.abs(cx - W / 2) < 6) b.x = Math.round(W / 2 - b.w / 2)
      if (Math.abs(cy - H / 2) < 6) b.y = Math.round(H / 2 - b.h / 2)
      for (const [x, dx, dy] of drag.peers) { x.x = b.x + dx; x.y = b.y + dy }
    } else if (drag.m === 'rot') {
      let d = Math.atan2(p.y - (b.y + b.h / 2), p.x - (b.x + b.w / 2)) * 180 / Math.PI + 90
      if (d > 180) d -= 360
      b.rot = Math.round(ev.shiftKey ? Math.round(d / 15) * 15 : d)
    } else {
      const a = -b.rot * Math.PI / 180, dx = p.x - drag.opp.x, dy = p.y - drag.opp.y
      const vx = dx * Math.cos(a) - dy * Math.sin(a), vy = dx * Math.sin(a) + dy * Math.cos(a)
      let w = Math.max(1, drag.sx * vx), hh = Math.max(1, drag.sy * vy)
      if (ratioLocked(b) || ev.shiftKey) { const m = Math.max(w, hh * drag.ratio); w = m; hh = m / drag.ratio }
      const r = b.rot * Math.PI / 180, o = { x: drag.sx * w / 2, y: drag.sy * hh / 2 }
      const cx = drag.opp.x + o.x * Math.cos(r) - o.y * Math.sin(r), cy = drag.opp.y + o.x * Math.sin(r) + o.y * Math.cos(r)
      b.w = Math.round(w * 10) / 10; b.h = Math.round(hh * 10) / 10; b.x = Math.round((cx - w / 2) * 10) / 10; b.y = Math.round((cy - hh / 2) * 10) / 10
    }
    draw(); fillInspector()
  })
  const end = (ev) => {
    if (!drag || ev.pointerId !== drag.id) return
    try { ov.releasePointerCapture(ev.pointerId) } catch {}
    // ketukan tanpa geser di atas pegangan / blok terpilih = pilih blok yang ada di titik itu
    const t = ev.type === 'pointerup' && !drag.moved && (drag.m !== 'move' || drag.tap) ? hit(drag.p) : null
    drag = null
    if (t && t.id !== sel) { sel = t.id; inspector(); layers(); overlay() }
  }
  ov.addEventListener('pointerup', end); ov.addEventListener('pointercancel', end)
  addEventListener('resize', overlay)
  addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (picked.size || cur())) { e.preventDefault(); picked.size ? removePicked() : remove(); return }
    const b = cur(); if (!b) return
    const st = e.shiftKey ? 10 : 1
    if (e.key.startsWith('Arrow')) { e.preventDefault(); if (b.locked) return; push(); for (const x of members(b)) { if (x.locked) continue; if (e.key === 'ArrowLeft') x.x -= st; if (e.key === 'ArrowRight') x.x += st; if (e.key === 'ArrowUp') x.y -= st; if (e.key === 'ArrowDown') x.y += st } draw(); fillInspector() }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dup() }
  })
  const doUndo = () => { if (!undo.length) return; redo.push(snap()); restore(undo.pop()) }
  const doRedo = () => { if (!redo.length) return; undo.push(snap()); restore(redo.pop()) }
  $('#un').onclick = doUndo; $('#re').onclick = doRedo

  // ---------- aksi blok ----------
  const room = () => (design.blocks.length >= LIMITS.maxBlocks ? (toast(`Maksimal ${LIMITS.maxBlocks} blok`, true), false) : true)
  function add(b) {
    if (!room()) return
    push()
    design.blocks.push({ rot: 0, opacity: 1, id: uid(), ...b, x: b.x ?? Math.round(W / 2 - b.w / 2), y: b.y ?? Math.round(H / 2 - b.h / 2) })
    sel = design.blocks.at(-1).id; all()
  }
  const drop = (ids) => { if (!ids.size) return; push(); design.blocks = design.blocks.filter((b) => !ids.has(b.id)); if (ids.has(sel)) sel = null; picked.clear(); all() }
  const remove = () => drop(new Set(members(cur()).map((b) => b.id)))
  const removePicked = () => drop(new Set(picked))
  const dup = () => {
    const list = members(cur()); if (!list.length) return
    if (design.blocks.length + list.length > LIMITS.maxBlocks) return toast(`Maksimal ${LIMITS.maxBlocks} blok`, true)
    push()
    const grp = list[0].grp ? uid() : undefined
    let next = null
    for (const b of list) {
      const c = { ...JSON.parse(JSON.stringify(b)), id: uid(), x: b.x + 20, y: b.y + 20, locked: false }
      if (grp) c.grp = grp
      design.blocks.push(c); if (b.id === sel) next = c.id
    }
    sel = next; all()
  }
  function groupPicked() {
    if (picked.size < 2) return toast('Centang minimal 2 layer dulu', true)
    push(); const grp = uid()
    for (const b of design.blocks) if (picked.has(b.id)) b.grp = grp
    sel = [...picked][0]; picked.clear(); inspector(); layers(); overlay(); toast('Layer digabung jadi grup')
  }
  function ungroupPicked() {
    const ids = new Set(design.blocks.filter((b) => (picked.size ? picked.has(b.id) : b.id === sel) && b.grp).map((b) => b.grp))
    if (!ids.size) return toast('Pilih layer yang sudah digrup', true)
    push()
    for (const b of design.blocks) if (ids.has(b.grp)) delete b.grp
    picked.clear(); layers(); overlay()
  }
  const clampI = (i) => Math.max(0, Math.min(design.blocks.length - 1, i))
  const move = (d) => { const i = design.blocks.findIndex((b) => b.id === sel); if (i < 0) return; const j = d === 'top' ? design.blocks.length - 1 : d === 'bottom' ? 0 : clampI(i + d); push(); const [b] = design.blocks.splice(i, 1); design.blocks.splice(j, 0, b); all() }
  // jadikan sisi sama (1:1) dengan titik tengah tetap
  function square(b) {
    const s = Math.round(Math.max(b.w, b.h) * 10) / 10, cx = b.x + b.w / 2, cy = b.y + b.h / 2
    b.w = b.h = s; b.x = Math.round((cx - s / 2) * 10) / 10; b.y = Math.round((cy - s / 2) * 10) / 10
  }

  const ADD = {
    text: () => add({ type: 'text', name: 'Teks', w: 480, h: 70, text: 'Teks baru', font: 'poppinsb', size: 44, color: '#ffffff', align: 'center', spacing: 0, lineH: 1.2, stroke: '#000000', strokeW: 0 }),
    rect: () => add({ type: 'rect', name: 'Balok', w: 300, h: 100, fill: '#ffffff', fill2: '', angle: 90, shape: 'rect', radius: 20, skew: 0, stroke: '#ffffff', strokeW: 0 }),
    square: () => add({ type: 'rect', name: 'Persegi', w: 200, h: 200, fill: '#ffffff', fill2: '', angle: 90, shape: 'rect', radius: 20, skew: 0, stroke: '#ffffff', strokeW: 0, lockRatio: true }),
    circle: () => add({ type: 'rect', name: 'Lingkaran', w: 200, h: 200, fill: '#ffffff', fill2: '', angle: 90, shape: 'circle', radius: 0, skew: 0, stroke: '#ffffff', strokeW: 0, lockRatio: true }),
    triangle: () => add({ type: 'rect', name: 'Segitiga', w: 200, h: 180, fill: '#ffffff', fill2: '', angle: 90, shape: 'triangle', skew: 0, stroke: '#ffffff', strokeW: 0 }),
    star: () => add({ type: 'rect', name: 'Bintang', w: 200, h: 200, fill: '#ffffff', fill2: '', angle: 90, shape: 'star5', skew: 0, stroke: '#ffffff', strokeW: 0, lockRatio: true }),
    line: () => add({ type: 'rect', name: 'Garis', w: 360, h: 4, fill: '#ffffff', fill2: '', angle: 90, shape: 'rect', radius: 0, skew: 0, stroke: '#ffffff', strokeW: 0 }),
    icon: () => add({ type: 'icon', name: 'Ikon', icon: 'group', w: 60, h: 60, color: '#ffffff', lockRatio: true }),
    avatar: () => add({ type: 'avatar', name: 'Foto member', w: 280, h: 280, shape: 'circle', radius: 40, stroke: '#d4d4d9', strokeW: 5, lockRatio: true }),
    group: () => add({ type: 'group', name: 'Foto grup', w: 180, h: 180, shape: 'circle', radius: 40, stroke: '#d4d4d9', strokeW: 4, lockRatio: true }),
    image: async () => { const id = await upload(); if (id) add({ type: 'image', name: 'Gambar', src: id, w: 320, h: 240, shape: 'rect', radius: 24, fit: 'cover', stroke: '#ffffff', strokeW: 0 }) }
  }

  // ---------- panel kiri: tambah blok, latar, layer ----------
  function leftPanel() {
    L.innerHTML = `<h3>Tambah blok</h3><div class="grid add" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      <button class="btn" data-a="text">＋ Teks</button><button class="btn" data-a="rect">＋ Balok</button>
      <button class="btn" data-a="square">＋ Persegi</button><button class="btn" data-a="circle">＋ Lingkaran</button>
      <button class="btn" data-a="triangle">＋ Segitiga</button><button class="btn" data-a="star">＋ Bintang</button>
      <button class="btn" data-a="line">＋ Garis</button><button class="btn" data-a="icon">＋ Ikon</button>
      <button class="btn" data-a="image">＋ Gambar</button><button class="btn" data-a="avatar">＋ Foto member</button>
      <button class="btn" data-a="group">＋ Foto grup</button></div>
      <h3>Latar</h3><div class="seg" id="bgt"><button data-t="gradient">Gradasi</button><button data-t="solid">Warna</button><button data-t="image">Gambar</button></div>
      <div class="row" style="margin-top:8px"><input type="color" id="c1" class="fix"><input type="color" id="c2" class="fix"><span class="hint" id="bgh"></span></div>
      <div id="bga"><label class="f">Arah gradasi: <span id="angv"></span>°</label><input type="range" id="ang" min="0" max="360"></div>
      <div id="bgi" class="hide"><button class="btn" style="width:100%;margin-top:8px" id="bgup">Pilih gambar latar…</button><label class="f">Gelapkan: <span id="dimv"></span>%</label><input type="range" id="dim" min="0" max="90"></div>
      <h3>Layer (atas → bawah)</h3><div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:6px"><button type="button" class="btn sm" id="pa">Pilih semua</button><button type="button" class="btn sm" id="pg">Grupkan</button><button type="button" class="btn sm" id="pu">Lepas grup</button><button type="button" class="btn sm danger" id="pd">Hapus</button></div><div class="layers" id="ly"></div>
      <h3>Contoh data preview</h3><label class="f">Nama</label><input type="text" id="sn"><label class="f">Nomor</label><input type="text" id="sp"><label class="f">Nama grup</label><input type="text" id="sg"><label class="f">Member ke</label><input type="number" id="sc" min="0">`
    L.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => ADD[b.dataset.a]())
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
    for (const id of ['c1', 'c2', 'ang', 'dim']) $('#' + id, L).addEventListener('pointerdown', push)
    $('#ang', L).oninput = (e) => { bg.angle = +e.target.value; $('#angv', L).textContent = bg.angle; draw() }
    $('#dim', L).oninput = (e) => { bg.dim = e.target.value / 100; $('#dimv', L).textContent = e.target.value; draw() }
    $('#bgup', L).onclick = async () => { const id = await upload(); if (id) { push(); bg.image = id; draw() } }
    $('#sn', L).value = sample.name; $('#sp', L).value = sample.number; $('#sg', L).value = sample.group; $('#sc', L).value = sample.count
    $('#sn', L).oninput = (e) => { sample.name = e.target.value; draw() }; $('#sp', L).oninput = (e) => { sample.number = e.target.value; draw() }
    $('#sg', L).oninput = (e) => { sample.group = e.target.value; draw() }; $('#sc', L).oninput = (e) => { sample.count = e.target.value; draw() }
    $('#pa', L).onclick = () => { const full = picked.size === design.blocks.length; picked.clear(); if (!full) for (const b of design.blocks) picked.add(b.id); layers(); overlay() }
    $('#pg', L).onclick = groupPicked
    $('#pu', L).onclick = ungroupPicked
    $('#pd', L).onclick = () => (picked.size ? removePicked() : toast('Centang layer yang mau dihapus', true))
    sync(); layers()
  }
  const TYPE_ICON = { text: 'T', rect: '▭', image: '🖼', avatar: '👤', group: '👥', icon: '★' }
  const labelOf = (b) => b.name || (b.type === 'text' ? b.text : b.type === 'avatar' ? 'Foto member' : b.type === 'group' ? 'Foto grup' : b.type === 'image' ? 'Gambar' : b.type === 'icon' ? 'Ikon' : b.shape === 'circle' ? 'Lingkaran' : 'Balok')
  function layers() {
    const ly = $('#ly', L); if (!ly) return
    ly.innerHTML = ''
    const groups = [...new Set(design.blocks.map((b) => b.grp).filter(Boolean))]
    $('#pd', L).textContent = picked.size ? `Hapus (${picked.size})` : 'Hapus'
    ;[...design.blocks].reverse().forEach((b) => {
      const e = h(`<div class="layer ${b.id === sel ? 'sel' : ''} ${b.hidden ? 'off' : ''}"><input type="checkbox" style="flex:none;width:auto;margin:0" aria-label="Pilih layer" ${picked.has(b.id) ? 'checked' : ''}><b>${TYPE_ICON[b.type]}</b><span>${esc(labelOf(b))}</span>${b.grp ? `<small>G${groups.indexOf(b.grp) + 1}</small>` : ''}
        <button type="button" class="mini ${b.hidden ? 'on' : ''}" data-t="hidden" title="${b.hidden ? 'Tampilkan' : 'Sembunyikan'}">${b.hidden ? '🚫' : '👁'}</button>
        <button type="button" class="mini ${b.locked ? 'on' : ''}" data-t="locked" title="${b.locked ? 'Buka kunci' : 'Kunci (tidak bisa digeser di kanvas)'}">${b.locked ? '🔒' : '🔓'}</button></div>`)
      e.onclick = () => { sel = b.id; inspector(); layers(); overlay() }
      const c = e.querySelector('input')
      c.onclick = (ev) => ev.stopPropagation()
      c.onchange = () => { for (const x of members(b)) c.checked ? picked.add(x.id) : picked.delete(x.id); c.blur(); layers(); overlay() }
      e.querySelectorAll('.mini').forEach((m) => m.onclick = (ev) => { ev.stopPropagation(); push(); const f = m.dataset.t; b[f] = !b[f]; if (!b[f]) delete b[f]; layers(); if (b.id === sel) { inspector(); overlay() } draw() })
      ly.append(e)
    })
  }

  // ---------- panel kanan: properti ----------
  const PHOTO_SHAPES = [['circle', 'Lingkaran'], ['square', 'Kotak'], ['rounded', 'Kotak tumpul'], ['diamond', 'Belah ketupat'], ['hexagon', 'Segi enam'], ['star5', 'Bintang'], ['triangle', 'Segitiga']]
  function inspector() {
    const b = cur()
    if (!b) { R.innerHTML = `<h3>Teks pesan (caption)</h3><textarea id="cap" style="min-height:130px" placeholder="Kosong = teks bawaan grup">${esc(caption)}</textarea>
      <div class="chips">${['@user', '@group', '@count'].map((x) => `<span class="chip" data-i="${x}">${x}</span>`).join('')}</div>
      <p class="hint">Teks yang menyertai gambar. @user = orang yang masuk/keluar (di-mention), @group = nama grup, @count = jumlah member.</p>
      <h3>Aksi</h3><button class="btn" style="width:100%;margin-bottom:8px" id="tpl">Pakai template bawaan bot</button><button class="btn danger" style="width:100%" id="rst">Kembali ke kartu bawaan bot</button>
      <p class="hint">Template bawaan = kartu ${kindName} asli bot, tiap bagiannya sudah jadi blok yang bisa diedit. Pilih blok di kanvas atau di daftar Layer untuk mengubahnya.</p>`
      $('#cap', R).oninput = (e) => { caption = e.target.value }
      R.querySelectorAll('.chip').forEach((c) => c.onclick = () => { const t = $('#cap', R); t.value += c.dataset.i; caption = t.value })
      $('#tpl', R).onclick = () => { if (confirm('Ganti seluruh desain dengan template bawaan bot?')) { push(); design = sanitizeDesign(template(), S.kind); sel = null; all() } }
      $('#rst', R).onclick = async () => { if (!confirm('Hapus desain kustom dan pakai kartu bawaan bot?')) return; try { await api('save', { body: { data: { reset: true } } }); toast('Dikirim ke bot: kembali ke kartu bawaan.') } catch (x) { toast(x.message, true) } }
      return
    }
    const T = b.type
    const num = (k2, label, min, max, step = 1) => `<label class="f">${label}</label><input type="number" data-k="${k2}" min="${min}" max="${max}" step="${step}">`
    const color = (k2, label) => `<div class="row"><label class="f fix" style="margin:0;width:90px">${label}</label><input type="color" data-k="${k2}" class="fix"></div>`
    const chk = (k2, label) => `<label class="chk"><input type="checkbox" data-k="${k2}"> ${label}</label>`
    const shapeSel = (opts) => `<label class="f">Bentuk</label><select data-k="shape">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}${b.shape === 'poly' ? '<option value="poly">Bebas</option>' : ''}</select>
      <div class="row quick"><button class="btn sm" data-q="circle" title="Bentuk bulat, sisi sama">⬤ Lingkaran</button><button class="btn sm" data-q="square" title="Kotak, sisi sama">■ Persegi</button><button class="btn sm" data-q="equal" title="Samakan lebar & tinggi, bentuk tetap">⇔ 1:1</button></div>`
    const title = { text: 'Teks', rect: 'Balok / bentuk', image: 'Gambar', avatar: 'Foto member', group: 'Foto grup', icon: 'Ikon' }[T]
    let html = `<h3>${title}</h3><label class="f">Nama layer</label><input type="text" data-k="name" maxlength="24" placeholder="${esc(labelOf({ ...b, name: '' }))}">`
    if (b.locked) html += `<p class="hint lockhint">🔒 Terkunci: tidak bisa digeser di kanvas, tapi semua angka di bawah tetap bisa diubah.</p>`
    if (T === 'text') html += `<label class="f">Isi teks</label><textarea data-k="text" maxlength="200"></textarea><div class="chips">${PLACEHOLDERS.map((x) => `<span class="chip" data-i="${x}">${x}</span>`).join('')}</div>
      <label class="f">Font</label><select data-k="font">${FONTS.map((f) => `<option value="${f.id}" style="font-family:'wf-${f.id}'">${f.label}</option>`).join('')}</select>
      ${num('size', 'Ukuran', 8, 400, 0.5)}<label class="f">Rata</label><div class="seg" data-seg="align">${[['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px">${color('color', 'Warna')}</div>${num('spacing', 'Jarak huruf', 0, 80, 0.5)}${num('lineH', 'Tinggi baris', 0.8, 2.5, 0.1)}
      ${chk('italic', 'Miring')}${chk('upper', 'HURUF BESAR')}${chk('wrap', 'Teks turun baris (pakai tinggi kotak)')}${chk('shadow', 'Bayangan')}
      <div class="row">${color('stroke', 'Garis tepi')}</div>${num('strokeW', 'Tebal garis tepi', 0, 20, 0.5)}`
    if (T === 'rect') {
      const corners = b.shape === 'corners', open = b.shape === 'poly' && b.open
      html += shapeSel(SHAPE_LIST)
      if (corners) html += `<p class="hint">Warna siku = <b>Garis tepi</b> di bawah. Panjang lengan = <b>Sudut tumpul</b>.</p>`
      else html += `<div class="row" style="margin-top:8px">${color('fill', 'Warna')}</div>${num('alpha', 'Kepekatan warna 1 (0 = bening)', 0, 1, 0.05)}
        ${chk('grad', 'Gradasi (warna kedua)')}<div id="g2"><div class="row">${color('fill2', 'Warna 2')}</div>${num('alpha2', 'Kepekatan warna 2 (0 = bening)', 0, 1, 0.05)}${num('stop', 'Titik warna 2 (0.01–1)', 0.01, 1, 0.01)}${num('angle', 'Arah gradasi', 0, 360)}</div>`
      html += `${num('radius', corners ? 'Panjang siku' : 'Sudut tumpul', 0, 500)}${num('skew', 'Miring (derajat)', -60, 60)}
      <div class="row">${color('stroke', corners ? 'Warna siku' : 'Garis tepi')}</div>${num('strokeW', corners ? 'Tebal siku' : 'Tebal garis', 0, 40, 0.5)}${corners || open ? '' : chk('shadow', 'Bayangan')}`
    }
    if (T === 'icon') html += `<label class="f">Ikon</label><select data-k="icon">${ICONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><div class="row" style="margin-top:8px">${color('color', 'Warna')}</div>${chk('shadow', 'Bayangan')}`
    if (T === 'image') html += `<button class="btn" style="width:100%;margin-bottom:6px" id="rep">Ganti gambar…</button>` + shapeSel([['rect', 'Kotak'], ...PHOTO_SHAPES.slice(0).filter(([v]) => v !== 'square')]) +
      `<label class="f">Isi</label><div class="seg" data-seg="fit">${[['cover', 'Penuhi'], ['contain', 'Muat']].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>${num('radius', 'Sudut tumpul', 0, 500)}<div class="row">${color('stroke', 'Garis tepi')}</div>${num('strokeW', 'Tebal garis', 0, 40, 0.5)}${chk('shadow', 'Bayangan')}`
    if (T === 'avatar' || T === 'group') html += `<p class="hint">${T === 'avatar' ? 'Diisi foto profil member yang masuk/keluar.' : 'Diisi foto grup.'}</p>` + shapeSel(PHOTO_SHAPES) + `${num('radius', 'Sudut tumpul', 0, 500)}<div class="row">${color('stroke', 'Bingkai')}</div>${num('strokeW', 'Tebal bingkai', 0, 40, 0.5)}${chk('shadow', 'Bayangan')}`
    if (T === 'avatar' && b.shape === 'circle') html += `<button type="button" class="btn ${b.userFrame ? 'pri' : ''}" id="uf" aria-pressed="${!!b.userFrame}" style="width:100%;margin-top:8px">Izinkan bingkai foto user: ${b.userFrame ? 'ON' : 'OFF'}</button><p class="hint">Kalau ON dan member punya bingkai di profilnya, bingkai itu ikut tampil. Bingkai animasi dikirim sebagai GIF. Preview memakai contoh bingkai (diam).</p>`
    html += `<h3>Posisi & ukuran</h3><div class="row">${num('x', 'X', -2560, 3840, 0.5)}${num('y', 'Y', -1280, 1920, 0.5)}</div><div class="row">${num('w', 'Lebar', 1, 3000, 0.5)}${num('h', 'Tinggi', 1, 3000, 0.5)}</div>${chk('lockRatio', 'Kunci rasio lebar : tinggi')}${num('rot', 'Rotasi (°)', -360, 360, 0.5)}
      <label class="f">Transparansi: <span id="opv"></span>%</label><input type="range" data-k="opacity" min="0" max="1" step="0.01">${chk('locked', 'Kunci posisi (tidak bisa digeser di kanvas)')}${chk('hidden', 'Sembunyikan')}
      <h3>Susunan</h3><div class="row"><button class="btn sm" data-m="top">Paling depan</button><button class="btn sm" data-m="1">Naik</button><button class="btn sm" data-m="-1">Turun</button><button class="btn sm" data-m="bottom">Paling belakang</button></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="dup">Gandakan</button><button class="btn sm danger" id="del">Hapus</button></div>`
    R.innerHTML = html

    let armed = null // keadaan sebelum diubah; baru masuk undo kalau nilainya benar-benar berubah
    R.querySelectorAll('[data-k]').forEach((el) => {
      const k2 = el.dataset.k
      const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input'
      const arm = () => { armed = snap() }
      el.addEventListener('pointerdown', arm); el.addEventListener('focus', arm)
      el.addEventListener(ev, () => {
        if (armed !== null) { pushSnap(armed); armed = null }
        const v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? (el.value === '' ? NaN : +el.value) : el.value
        if (Number.isNaN(v)) return
        if (k2 === 'grad') { b.fill2 = v ? (b.fill2 || '#888888') : ''; $('#g2', R)?.classList.toggle('hide', !v) }
        else if ((k2 === 'w' || k2 === 'h') && ratioLocked(b) && b.w > 0 && b.h > 0) {
          const r = b.w / b.h; b[k2] = v
          if (k2 === 'w') b.h = Math.round(v / r * 10) / 10; else b.w = Math.round(v * r * 10) / 10
        } else if (k2 === 'name') { b.name = v.trim() || undefined; if (!b.name) delete b.name }
        else if ((k2 === 'locked' || k2 === 'hidden') && !v) delete b[k2]
        else b[k2] = v
        if (k2 === 'opacity') $('#opv', R).textContent = Math.round(v * 100)
        if (k2 === 'shape' && ['corners', 'rect', 'poly'].some((x) => x === v || x === b.shape)) { inspector(); draw(); layers(); return }
        if (k2 === 'shape' && T === 'avatar') { inspector(); draw(); return }
        if (k2 === 'locked') { inspector(); layers(); overlay(); draw(); return }
        if (k2 === 'hidden') layers()
        if (k2 === 'lockRatio' && v) { /* rasio diambil dari ukuran saat ini */ }
        draw(); if (k2 === 'text' || k2 === 'name') layers(); if (k2 === 'w' || k2 === 'h') fillInspector()
      })
    })
    R.querySelectorAll('[data-seg]').forEach((seg) => seg.querySelectorAll('button').forEach((bt) => bt.onclick = () => { push(); b[seg.dataset.seg] = bt.dataset.v; fillInspector(); draw() }))
    R.querySelectorAll('.chip').forEach((c) => c.onclick = () => { push(); const t = $('[data-k=text]', R); b.text = (b.text + ' ' + c.dataset.i).slice(0, 200); t.value = b.text; draw(); layers() })
    R.querySelectorAll('[data-m]').forEach((bt) => bt.onclick = () => move(isNaN(+bt.dataset.m) ? bt.dataset.m : +bt.dataset.m))
    R.querySelectorAll('[data-q]').forEach((bt) => bt.onclick = () => {
      push()
      const q = bt.dataset.q
      if (q === 'circle') b.shape = 'circle'
      if (q === 'square') b.shape = T === 'avatar' || T === 'group' ? 'square' : 'rect'
      if (T === 'rect' && q !== 'equal') b.skew = 0
      square(b); if (q !== 'equal') b.lockRatio = true
      inspector(); draw(); layers()
    })
    $('#uf', R)?.addEventListener('click', () => { push(); b.userFrame = !b.userFrame; inspector(); draw() })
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
      if (k2 === 'lockRatio') { el.checked = ratioLocked(b); return }
      if (k2 === 'name') { el.value = b.name || ''; return }
      if (k2 === 'locked' || k2 === 'hidden') { el.checked = !!b[k2]; return }
      let v = b[k2]
      if (v === undefined) { if (k2 === 'alpha' || k2 === 'alpha2' || k2 === 'stop') v = 1; else return }
      if (el.type === 'checkbox') el.checked = !!v
      else if (el.tagName === 'SELECT') { el.value = v; if (el.value !== String(v) && k2 === 'shape') el.value = v === 'rect' ? 'square' : v === 'square' ? 'rect' : '' }
      else el.value = v
      if (k2 === 'opacity') $('#opv', R).textContent = Math.round(v * 100)
    })
    R.querySelectorAll('[data-seg]').forEach((seg) => seg.querySelectorAll('button').forEach((bt) => bt.classList.toggle('on', b[seg.dataset.seg] === bt.dataset.v)))
  }

  function all() { leftPanel(); inspector(); draw() }

  // ---------- simpan ----------
  $('#save').onclick = async (e) => {
    const btn = e.target; btn.disabled = true
    try {
      // yang dikirim salinan yang sudah dirapikan; `design` sendiri tidak diganti supaya daftar layer / panel properti tetap menunjuk blok yang sama
      await api('save', { body: { data: { design: sanitizeDesign(design, S.kind), caption } } })
      toast('Tersimpan! Bot akan menerapkannya dalam beberapa detik.')
    } catch (x) { toast(x.message, true) }
    btn.disabled = false
  }
  all()
})
