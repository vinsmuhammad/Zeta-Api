import { FONTS } from './cardrender.js'
import { $, h, esc, loginCard, logout } from './account.js'
export { $, h, esc }

export const TOKEN = ((p) => { try { p = decodeURIComponent(p) } catch {} return p.replace(/^.*number=/, '').replace(/[^A-Za-z0-9_-]/g, '') })(location.pathname.split('/')[2] || '') // buang tanda baca / karakter ikutan dari link yang tersalin
let AUTH = '' // hanya di memori halaman; yang bertahan antar kunjungan adalah cookie login (HttpOnly, diatur server)

export async function api(a, { body, method } = {}) {
  const r = await fetch('/api/editor?a=' + a, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1', ...(AUTH ? { Authorization: 'Bearer ' + AUTH } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const j = await r.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }))
  if (!j.ok) {
    const e = new Error(j.error || 'Gagal'); e.status = r.status; e.code = j.code
    if (j.code === 'login' || j.code === 'mismatch') { AUTH = ''; setTimeout(() => location.reload(), 1500) } // sesi login berakhir / beda akun → kembali ke layar login
    throw e
  }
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

// Layar masuk editor. Alurnya:
//   1. browser belum login (tidak ada cookie)  → form login (email + password akun), lalu lanjut
//   2. sudah login & akunnya = pemilik link    → langsung buka editor, tanpa login lagi
//   3. sudah login tapi akunnya BEDA            → ditolak (ada tombol Keluar untuk ganti akun)
export async function boot(title, start) {
  const app = $('#app')
  const post = (a) => fetch('/api/editor?a=' + a, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: JSON.stringify({ token: TOKEN }) })
    .then(async (r) => ({ http: r.status, ...(await r.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }))) }))
  const screen = (html) => { app.innerHTML = ''; app.append(h(`<div class="center">${html}</div>`)) }
  async function run() {
    let info
    try { info = await post('info') } catch { info = { ok: false, error: 'Tidak bisa menghubungi server.' } }
    if (info.botName) document.title = `${info.botName} · ${title}`
    if (!info.ok) return screen(`<div class="card"><h1>${esc(title)}</h1><p>${esc(info.error)}</p></div>`)
    const sub = info.type === 'welcome' ? `Grup: <b>${esc(info.group || '-')}</b> · ${info.kind === 'goodbye' ? 'Goodbye' : 'Welcome'}` : 'Profil bot'

    if (!info.account) { // belum login → wajib login dulu
      app.innerHTML = ''
      const box = loginCard({ brand: info.botName || '', title, lead: `Login dulu untuk melanjutkan.<br>${sub}`, who: info.number, whoLabel: 'Link untuk akun', onDone: run,
        hint: `Hanya akun <b>${esc(info.number)}</b> yang bisa membuka link ini. Login sekali, lain kali langsung bisa mengedit. Link berlaku ± ${info.minutes} menit.` })
      const wrap = h('<div class="center"></div>'); wrap.append(box); app.append(wrap)
      return
    }
    if (!info.account.match) { // login sebagai akun lain → tolak
      screen(`<div class="card"><div class="brand">${esc(info.botName || '')}</div><h1>Akses ditolak</h1>
        <p>Link ini dibuat untuk akun <b>${esc(info.number)}</b>, sedangkan browser ini sedang login sebagai <b>${esc(info.account.number)}</b>. Beda akun, jadi tidak bisa dibuka.</p>
        <button class="btn pri" id="sw" style="width:100%">Keluar &amp; ganti akun</button><p class="hint">Keluar hanya mengakhiri login di browser ini. Akun WhatsApp-mu tidak berubah.</p></div>`)
      $('#sw', app).onclick = async (e) => { e.target.disabled = true; await logout(); run() }
      return
    }
    // akun cocok → langsung edit
    try {
      const o = await post('open')
      if (!o.ok) throw new Error(o.error || 'Gagal membuka editor')
      AUTH = o.auth
      const data = await api('data')
      app.innerHTML = ''
      await loadFonts()
      start(data)
      const bar = $('header.bar', app)
      if (bar) {
        const out = h(`<button class="btn sm" type="button" title="Keluar dari akun ${esc(info.account.number)} di browser ini">Keluar</button>`)
        out.onclick = async () => { out.disabled = true; await logout(); location.reload() }
        bar.append(out)
      }
    } catch (x) { screen(`<div class="card"><h1>${esc(title)}</h1><p>${esc(x.message)}</p><button class="btn pri" id="rt" style="width:100%">Coba lagi</button></div>`); $('#rt', app).onclick = run }
  }
  await run()
}

export function countdown(el, expires) {
  const tick = () => { const m = Math.max(0, Math.round((expires - Date.now()) / 60000)); el.textContent = m ? `Link berlaku ± ${m} menit lagi` : 'Link kedaluwarsa — minta link baru ke bot' }
  tick(); setInterval(tick, 20000)
}
