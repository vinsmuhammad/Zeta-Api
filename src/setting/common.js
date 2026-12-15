import { FONTS } from './cardrender.js'

export const $ = (s, r = document) => r.querySelector(s)
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export const TOKEN = ((p) => { try { p = decodeURIComponent(p) } catch {} return p.replace(/^.*number=/, '').replace(/[^A-Za-z0-9_-]/g, '') })(location.pathname.split('/')[2] || '') // buang tanda baca / karakter ikutan dari link yang tersalin
let AUTH = ''
try { AUTH = sessionStorage.getItem('auth:' + TOKEN.slice(-24)) || '' } catch {}

export async function api(a, { body, method } = {}) {
  const r = await fetch('/api/editor?a=' + a, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1', ...(AUTH ? { Authorization: 'Bearer ' + AUTH } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const j = await r.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }))
  if (!j.ok) { const e = new Error(j.error || 'Gagal'); e.status = r.status; throw e }
  return j
}

export function toast(msg, bad = false) {
  const t = h(`<div class="toast ${bad ? 'bad' : ''}">${esc(msg)}</div>`)
  document.body.append(t); setTimeout(() => t.remove(), 3200)
}

export async function loadFonts() {
  await Promise.all(FONTS.map(async (f) => {
    try { const ff = new FontFace('wf-' + f.id, `url(/fonts/${f.file})`); document.fonts.add(await ff.load()) } catch (e) { console.warn('font gagal', f.id) }
  }))
}

const imgCache = new Map()
export function loadImage(src) {
  if (!src) return Promise.resolve(null)
  if (!imgCache.has(src)) imgCache.set(src, new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src }))
  return imgCache.get(src)
}

// siapkan gambar upload: kecilkan & kompres sampai <= maxBytes. GIF tidak bisa dikompres → ditolak kalau terlalu besar.
export async function prepareImage(file, maxBytes, maxDim = 1600) {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error('Pilih gambar PNG / JPG / WEBP / GIF.')
  const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob) })
  if (file.type === 'image/gif') {
    if (file.size > maxBytes) throw new Error(`GIF terlalu besar (maks ${Math.round(maxBytes / 1024)} KB).`)
    return { b64: await b64(file), mime: file.type }
  }
  const bmp = await createImageBitmap(file)
  let s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height))
  for (let round = 0; round < 6; round++) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s))
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    for (const q of [0.92, 0.8, 0.68, 0.55, 0.4]) {
      const blob = await new Promise((r) => c.toBlob(r, 'image/webp', q))
      if (blob && blob.type === 'image/webp' && blob.size <= maxBytes) return { b64: await b64(blob), mime: blob.type }
      const jb = await new Promise((r) => c.toBlob(r, 'image/jpeg', q))
      if (jb && jb.size <= maxBytes && !/png/.test(file.type)) return { b64: await b64(jb), mime: jb.type }
    }
    s *= 0.75
  }
  throw new Error('Gambar tidak bisa dikecilkan sampai batas ukuran.')
}
export const pickFile = () => new Promise((res) => {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/webp,image/gif'
  i.onchange = () => res(i.files[0] || null); i.click()
})

// layar login → panggil start(data) setelah berhasil
export async function boot(title, start) {
  const app = $('#app')
  let info
  try { info = await fetch('/api/editor?a=info', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: JSON.stringify({ token: TOKEN }) }).then((r) => r.json()) } catch { info = { ok: false, error: 'Tidak bisa menghubungi server.' } }
  if (info.botName) document.title = `${info.botName} · ${title}`
  if (!info.ok) { app.append(h(`<div class="center"><div class="card"><h1>${esc(title)}</h1><p>${esc(info.error)}</p></div></div>`)); return }
  const enter = async () => {
    const data = await api('data')
    app.innerHTML = ''
    await loadFonts()
    start(data)
  }
  if (AUTH) { try { return await enter() } catch { AUTH = '' } }
  const sub = info.type === 'welcome' ? `Grup: <b>${esc(info.group || '-')}</b> · ${info.kind === 'goodbye' ? 'Goodbye' : 'Welcome'}` : 'Profil bot'
  const box = h(`<div class="center"><form class="card"><div class="brand">${esc(info.botName || '')}</div><h1>${esc(title)}</h1><p>${sub}</p>
    <div class="who"><span>Akun</span><b>${esc(info.number)}</b></div>
    <label class="f">Password akun</label>
    <input type="password" id="pw" autocomplete="current-password" placeholder="Password yang dibuat saat verifikasi" autofocus>
    <p class="hint">Password akun dibuat saat <b>.daftar</b>. Lupa? Ketik <b>.changepassword</b> di bot, lalu buat password baru lewat link yang dikirim ke emailmu.</p>
    <div class="err" id="err"></div><button class="btn pri" style="width:100%;margin-top:10px">Lanjut</button>
    <p class="hint" style="text-align:center">Link berlaku ± ${info.minutes} menit.</p></form></div>`)
  app.append(box)
  box.querySelector('form').onsubmit = async (e) => {
    e.preventDefault()
    const err = $('#err', box), btn = $('button', box); btn.disabled = true; err.textContent = ''
    try {
      const r = await fetch('/api/editor?a=login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: JSON.stringify({ token: TOKEN, password: $('#pw', box).value }) }).then(async (x) => ({ ok: x.ok, ...(await x.json().catch(() => ({}))) }))
      if (!r.ok) throw new Error(r.error || 'Gagal masuk')
      AUTH = r.auth
      try { sessionStorage.setItem('auth:' + TOKEN.slice(-24), AUTH) } catch {}
      await enter()
    } catch (x) { err.textContent = x.message; btn.disabled = false }
  }
}

export function countdown(el, expires) {
  const tick = () => { const m = Math.max(0, Math.round((expires - Date.now()) / 60000)); el.textContent = m ? `Link berlaku ± ${m} menit lagi` : 'Link kedaluwarsa — minta link baru ke bot' }
  tick(); setInterval(tick, 20000)
}
