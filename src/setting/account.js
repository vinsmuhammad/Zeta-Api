// Bagian login browser yang dipakai bersama oleh dashboard (/) dan editor (setprofil / setwelcome / setbye). Tidak bergantung pada cardrender.
export const $ = (s, r = document) => r.querySelector(s)
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const HTTP_ERR = {
  431: 'Data cookie browser untuk situs ini terlalu besar sehingga ditolak server. Hapus cookie situs ini (Chrome: ikon di kiri address bar → Setelan situs → Hapus data), lalu muat ulang halaman.',
  403: 'Akses ditolak server (mungkin diblokir firewall / proteksi hosting).', 404: 'Alamat API tidak ditemukan di server.', 413: 'Data terlalu besar.',
  429: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.', 500: 'Server sedang bermasalah.', 502: 'Server sedang sibuk.', 503: 'Server sedang tidak tersedia.', 504: 'Server terlalu lama merespons (timeout).'
}
/** pesan untuk balasan yang BUKAN JSON (mis. halaman error platform). Menyertakan kode HTTP supaya penyebabnya bisa dilacak, bukan sekadar "tidak valid". */
export const httpMessage = (status) => `${HTTP_ERR[status] || 'Server membalas dengan data yang tidak terbaca.'} (HTTP ${status}) Coba lagi sebentar lagi.`
/** balasan sementara (jaringan / timeout / 5xx non-JSON) yang layak dicoba ulang */
export const isTransient = (r) => !!r && !r.ok && (r.code === 'NETWORK' || r.code === 'TIMEOUT' || r.code === 'BAD_RESPONSE' || r.http >= 500)

/**
 * fetch + baca JSON yang tidak pernah melempar error. Selalu mengembalikan { http, ok, ...isi }.
 *  - timeout (bawaan 20 dtk): fetch yang menggantung (mis. setelah browser kembali dari background) tidak membuat halaman macet selamanya
 *  - jaringan putus / timeout / balasan bukan JSON → { ok:false, code:'NETWORK'|'TIMEOUT'|'BAD_RESPONSE', error } dengan pesan yang jelas
 *  - retries: ulangi otomatis HANYA untuk permintaan yang aman diulang (GET / info). Login & kirim data tidak diulang otomatis.
 */
/** hapus semua cookie yang terbaca JavaScript untuk situs ini (semua path & domain). Mengembalikan jumlah nama cookie yang dicoba dihapus. */
function clearReadableCookies() {
  const names = document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter(Boolean)
  const parts = location.pathname.split('/').filter(Boolean)
  const paths = ['/', ...parts.map((_, i) => '/' + parts.slice(0, i + 1).join('/'))]
  const host = location.hostname, doms = ['', host, '.' + host]
  for (const n of names) for (const pa of paths) for (const d of doms) document.cookie = `${n}=; Max-Age=0; Path=${pa}${d ? '; Domain=' + d : ''}`
  return names.length
}
// Di Vercel, POST yang membawa cookie SEKALIGUS body dibalas 431 sebelum kode jalan (terbukti lewat /diag.html).
// Body kecil dipindah ke header X-Zeta-Body (base64url). Body besar (upload / simpan desain) tetap di body, tetapi TANPA cookie.
const MAX_HEADER_BODY = 6000
function bodyAman(init) {
  if (init.method !== 'POST' || !init.body) return init
  const bytes = new TextEncoder().encode(init.body)
  if (bytes.length > MAX_HEADER_BODY) return { ...init, credentials: 'omit' }
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  const x = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const { body, ...rest } = init
  return { ...rest, headers: { ...init.headers, 'X-Zeta-Body': x } }
}
// HTTP 431 = header permintaan terlalu besar (cookie menumpuk). Ditolak platform SEBELUM sampai ke kode server, jadi harus dibereskan di browser:
// hapus cookie yang bisa dijangkau JS lalu coba sekali lagi. (Cookie HttpOnly sesi login kecil & tidak ikut jadi masalah.)
export async function request(url, init = {}, opt = {}) {
  init = bodyAman(init)
  const r = await core(url, init, opt)
  if (r.http === 431 && clearReadableCookies() > 0) return core(url, init, opt)
  return r
}
async function core(url, init = {}, { timeout = 20000, retries = 0 } = {}) {
  for (let i = 0; ; i++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout)
    let out
    try {
      const r = await fetch(url, { credentials: 'same-origin', ...init, signal: ctl.signal, cache: 'no-store' })
      const raw = await r.text()
      let j = null
      try { j = raw ? JSON.parse(raw) : null } catch {}
      out = j && typeof j === 'object' && !Array.isArray(j) ? { http: r.status, ...j } : { http: r.status, ok: false, code: 'BAD_RESPONSE', error: httpMessage(r.status) }
    } catch (e) {
      out = e?.name === 'AbortError'
        ? { http: 0, ok: false, code: 'TIMEOUT', error: 'Server terlalu lama merespons. Periksa koneksi lalu coba lagi.' }
        : { http: 0, ok: false, code: 'NETWORK', error: 'Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi.' }
    } finally { clearTimeout(timer) }
    if (out.ok || i >= retries || !isTransient(out)) return out
    await wait(500 * (i + 1))
  }
}

/** panggil /api/account?a=<aksi>. Cookie sesi ikut otomatis (HttpOnly, diatur server). */
export function acct(a, body) {
  const post = !!body || a === 'logout'
  return request('/api/account?a=' + a, {
    method: post ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' },
    body: body ? JSON.stringify(body) : a === 'logout' ? '{}' : undefined
  }, { retries: post ? 0 : 2, timeout: a === 'login' || a === 'resend' ? 30000 : 20000 }) // login dari perangkat kedua mengirim email dulu: butuh waktu lebih
}
export const logout = () => acct('logout')

/** kartu login (email + password akun). onDone(account) dipanggil setelah berhasil. */
export function loginCard({ brand = '', title = 'Masuk', lead = '', who = '', whoLabel = 'Akun', onDone, hint = '', cls = '' }) {
  const box = h(`<form class="card ${cls}" autocomplete="on"><div class="brand">${esc(brand)}</div><h1>${esc(title)}</h1>${lead ? `<p>${lead}</p>` : ''}
    ${who ? `<div class="who"><span>${esc(whoLabel)}</span><b>${esc(who)}</b></div>` : ''}
    <label class="f" for="lg-em">Email akun</label>
    <input type="email" id="lg-em" name="email" autocomplete="username" placeholder="email yang kamu daftarkan di bot" required>
    <label class="f" for="lg-pw">Password akun</label>
    <input type="password" id="lg-pw" name="password" autocomplete="current-password" placeholder="Password akun bot (bukan password email)" required>
    <div class="err" id="lg-err" role="alert"></div>
    <button class="btn pri" style="width:100%;margin-top:10px">Masuk</button>
    <p class="hint">${hint || 'Belum punya akun? Ketik <b>.daftar email@kamu.com</b> di bot. Lupa password? Ketik <b>.changepassword</b>.'}</p></form>`)
  box.onsubmit = async (e) => {
    e.preventDefault()
    const err = $('#lg-err', box), btn = $('button', box)
    if (btn.disabled) return
    const label = btn.textContent
    btn.disabled = true; btn.textContent = 'Memproses…'; err.textContent = ''
    let r
    try { r = await acct('login', { email: $('#lg-em', box).value, password: $('#lg-pw', box).value }) } catch { r = { ok: false, error: 'Terjadi kesalahan di browser. Muat ulang halaman lalu coba lagi.' } }
    btn.textContent = label
    if (!r.ok) { err.textContent = r.error || 'Gagal masuk'; btn.disabled = false; return }
    $('#lg-pw', box).value = ''
    if (r.needCode) return codeStep(box, r, onDone) // akun sudah login di perangkat lain → minta kode dari email
    btn.disabled = false
    onDone(r.account)
  }
  return box
}

// Langkah kode email: muncul kalau akun ini sedang login di perangkat lain dan browser ini belum tepercaya. Kode benar → browser ini login; perangkat lain tetap login.
function codeStep(box, first, onDone) {
  let { ticket } = first
  box.innerHTML = `<div class="brand"></div><h1>Verifikasi email</h1>
    <p>Akun ini sedang login di <b>perangkat lain</b>. Kami mengirim kode 6 digit ke <b>${esc(first.email)}</b> (cek juga folder Spam). Kalau kode benar, browser ini ikut login dan perangkat lain tetap login.</p>
    <label class="f" for="lg-cd">Kode verifikasi</label>
    <input type="text" id="lg-cd" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" style="letter-spacing:.35em;text-align:center;font-size:20px" autofocus>
    <div class="err" id="lg-err" role="alert"></div>
    <button class="btn pri" style="width:100%;margin-top:10px">Verifikasi &amp; masuk</button>
    <div class="row" style="justify-content:space-between;margin-top:10px"><button type="button" class="btn sm" id="lg-rs">Kirim ulang kode</button><button type="button" class="btn sm" id="lg-bk">Kembali</button></div>
    <p class="hint">Kode berlaku ± ${first.minutes || 10} menit. Bukan kamu yang login? Abaikan, lalu ketik <b>.changepassword</b> di bot.</p>`
  const err = $('#lg-err', box), rs = $('#lg-rs', box)
  let cool = 60
  const tick = () => { if (cool > 0) { rs.disabled = true; rs.textContent = `Kirim ulang (${cool}s)`; cool--; setTimeout(tick, 1000) } else { rs.disabled = false; rs.textContent = 'Kirim ulang kode' } }
  tick()
  $('#lg-cd', box).oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6) }
  $('#lg-bk', box).onclick = () => location.reload()
  rs.onclick = async () => {
    err.textContent = ''; rs.disabled = true
    const r = await acct('resend', { ticket })
    if (!r.ok) { err.textContent = r.error || 'Gagal mengirim ulang'; if (r.code === 'expired') return; rs.disabled = false; return }
    err.textContent = ''; cool = 60; tick()
  }
  box.onsubmit = async (e) => {
    e.preventDefault()
    const btn = $('button', box); btn.disabled = true; err.textContent = ''
    const r = await acct('verify', { ticket, code: $('#lg-cd', box).value })
    if (!r.ok) {
      err.textContent = r.error || 'Kode salah'; btn.disabled = false
      if (r.code === 'expired') { btn.disabled = true; setTimeout(() => location.reload(), 2500) }
      return
    }
    onDone(r.account)
  }
}
