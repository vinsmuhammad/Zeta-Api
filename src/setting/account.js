// Bagian login browser yang dipakai bersama oleh dashboard (/) dan editor (setprofil / setwelcome / setbye). Tidak bergantung pada cardrender.
export const $ = (s, r = document) => r.querySelector(s)
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/** panggil /api/account?a=<aksi>. Cookie sesi ikut otomatis (HttpOnly, diatur server). */
export async function acct(a, body) {
  const r = await fetch('/api/account?a=' + a, {
    method: body || a === 'logout' ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' },
    body: body ? JSON.stringify(body) : a === 'logout' ? '{}' : undefined
  })
  const j = await r.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }))
  return { http: r.status, ...j }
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
    btn.disabled = true; err.textContent = ''
    const r = await acct('login', { email: $('#lg-em', box).value, password: $('#lg-pw', box).value })
    if (!r.ok) { err.textContent = r.error || 'Gagal masuk'; btn.disabled = false; return }
    $('#lg-pw', box).value = ''
    if (r.needCode) return codeStep(box, r, onDone) // akun sudah login di perangkat lain → minta kode dari email
    onDone(r.account)
  }
  return box
}

// Langkah kode email: muncul kalau akun ini sedang login di perangkat lain. Kode benar → perangkat lama otomatis keluar.
function codeStep(box, first, onDone) {
  let { ticket } = first
  box.innerHTML = `<div class="brand"></div><h1>Verifikasi email</h1>
    <p>Akun ini sedang login di <b>perangkat lain</b>. Kami mengirim kode 6 digit ke <b>${esc(first.email)}</b> (cek juga folder Spam). Kalau kode benar, perangkat lain otomatis keluar.</p>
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
