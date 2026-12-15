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
    onDone(r.account)
  }
  return box
}
