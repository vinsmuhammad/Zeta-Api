// Halaman verifikasi akun, ganti password & ganti email: dibuka dari tombol di email (/verify/<token>). Membuat password akun, lalu bot menerapkannya.
import { $, h, esc, TOKEN } from './common.js'

const app = $('#app')
const post = async (a, body) => {
  const r = await fetch('/api/verify?a=' + a, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: JSON.stringify({ token: TOKEN, ...body }) })
  return { status: r.status, ...(await r.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }))) }
}
const screen = (icon, title, text, cls = '', brand = '') => { app.innerHTML = ''; app.append(h(`<div class="center"><div class="card vcard ${cls}">${brand ? `<div class="brand">${esc(brand)}</div>` : ''}<div class="vicon">${icon}</div><h1>${esc(title)}</h1><p>${text}</p></div></div>`)) }

const NOTE = {
  verify: `<div class="vnote"><b>Kenapa verifikasi email?</b><ul>
  <li>Verifikasi email ini <b>hanya</b> untuk memverifikasi akun dan menyimpan kemajuan akunmu (level, saldo, profil) supaya tidak terhapus.</li>
  <li>Kami <b>tidak akan pernah meminta password akun Google / email-mu</b>. Yang kamu buat di sini hanya <b>password akun bot</b>, terpisah dari email.</li>
  <li>Password akun ini dipakai untuk keamanan fitur ke depan, termasuk membuka <b>.setprofil</b> dan desain <b>welcome / bye</b>.</li></ul></div>`,
  reset: `<div class="vnote"><b>Tips keamanan</b><ul>
  <li>Jangan bagikan link ini ke siapa pun. Link hanya berlaku sekali dan sebentar.</li>
  <li>Pakai password yang unik, <b>berbeda</b> dari password Google / email-mu.</li>
  <li>Setelah berhasil, sesi pengaturan yang sedang terbuka di akunmu otomatis ditutup.</li></ul></div>`
}
NOTE.email = `<div class="vnote"><b>Tips keamanan</b><ul>
  <li>Email baru hanya berlaku setelah kamu memasukkan <b>password akun</b> di sini.</li>
  <li>Yang diganti hanya <b>alamat email</b>. Password akunmu tetap sama.</li>
  <li>Jangan bagikan link ini ke siapa pun. Link hanya berlaku sekali dan sebentar.</li></ul></div>`
const TXT = {
  verify: { icon: '🔐', title: 'Verifikasi akun', lead: 'Buat password untuk akun bot kamu.', btn: 'Verifikasi akun', doneTitle: 'Akun terverifikasi!', done: 'Kembali ke WhatsApp. Bot akan mengabari dalam beberapa detik, lalu <b>.setprofil</b> dan <b>.setwelcome banner</b> bisa kamu pakai dengan password ini.<br><br>Halaman ini boleh ditutup.', ok: 'Sudah diverifikasi' },
  email: { icon: '✉️', title: 'Ganti email', lead: 'Konfirmasi email baru untuk akun bot kamu.', btn: 'Konfirmasi email baru', doneTitle: 'Email diganti!', done: 'Kembali ke WhatsApp. Bot akan mengabari dalam beberapa detik. Password akunmu tidak berubah.<br><br>Halaman ini boleh ditutup.', ok: 'Email sudah diganti' },
  reset: { icon: '🔑', title: 'Ganti password', lead: 'Buat password baru untuk akun bot kamu.', btn: 'Simpan password baru', doneTitle: 'Password diganti!', done: 'Kembali ke WhatsApp. Bot akan mengabari dalam beberapa detik. Pakai password baru ini untuk membuka <b>.setprofil</b> dan <b>.setwelcome banner</b>.<br><br>Halaman ini boleh ditutup.', ok: 'Password sudah diganti' }
}

;(async () => {
  let info
  try { info = await post('info', {}) } catch { info = { ok: false, error: 'Tidak bisa menghubungi server.' } }
  if (info.botName) document.title = `${info.botName} · ${(TXT[info.purpose] || TXT.verify).title}`
  if (!info.ok) return screen(info.status === 410 ? '✅' : '⚠️', info.status === 410 ? (TXT[info.purpose] || TXT.verify).ok : 'Link tidak berlaku', esc(info.error), info.status === 410 ? 'good' : 'bad')
  const T = TXT[info.purpose] || TXT.verify

  const isEmail = info.purpose === 'email'
  const fields = isEmail
    ? `<label class="f" for="pw">Password akun saat ini</label>
    <div class="pwrow"><input type="password" id="pw" name="current-password" autocomplete="current-password" maxlength="${info.max}" placeholder="Password akun bot kamu" required><button type="button" class="eye" id="eye" aria-label="Tampilkan password">👁</button></div>
    <p class="hint">Lupa password? Ketik <b>.changepassword</b> di bot.</p>`
    : `<label class="f" for="pw">${info.purpose === 'reset' ? 'Password baru' : 'Password'}</label>
    <div class="pwrow"><input type="password" id="pw" name="new-password" autocomplete="new-password" minlength="${info.min}" maxlength="${info.max}" placeholder="${info.min}-${info.max} karakter, tanpa spasi" required><button type="button" class="eye" id="eye" aria-label="Tampilkan password">👁</button></div>
    <div class="meter"><i id="mt"></i></div><div class="hint" id="mh">&nbsp;</div>
    <label class="f" for="pw2">Ulangi password</label>
    <input type="password" id="pw2" name="new-password" autocomplete="new-password" maxlength="${info.max}" placeholder="Ketik ulang password" required>`
  const form = h(`<div class="center"><form class="card vcard" autocomplete="on">
    <div class="brand">${esc(info.botName || '')}</div>
    <div class="vicon">${T.icon}</div><h1>${T.title}</h1>
    <p>${T.lead} ${isEmail ? 'Email baru' : 'Email'}: <b>${esc(info.email)}</b></p>
    <label class="f" for="acc">Akun (nomor WhatsApp)</label>
    <input type="text" id="acc" name="username" value="+${esc(info.number)}" readonly autocomplete="username">
    ${fields}
    <div class="err" id="err"></div>
    <button class="btn pri" id="go" style="width:100%;margin-top:12px">${T.btn}</button>
    <p class="hint" style="text-align:center">Link berlaku ± ${info.minutes} menit lagi · hanya bisa dipakai sekali.</p>
    ${NOTE[info.purpose] || NOTE.verify}</form></div>`)
  app.append(form)

  const pw = $('#pw', form), pw2 = $('#pw2', form), err = $('#err', form), mt = $('#mt', form), mh = $('#mh', form)
  $('#eye', form).onclick = () => { const t = pw.type === 'password' ? 'text' : 'password'; pw.type = t; if (pw2) pw2.type = t }
  const score = (p) => { let n = 0; if (p.length >= info.min) n++; if (p.length >= 12) n++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^\w]/.test(p)) n++; return Math.min(n, 4) }
  if (!isEmail) pw.oninput = () => {
    const sc = pw.value ? score(pw.value) : 0
    mt.style.width = sc * 25 + '%'; mt.style.background = ['#555', '#e5484d', '#f0b232', '#4ade80', '#22c55e'][sc]
    mh.textContent = pw.value ? ['Terlalu pendek', 'Lemah', 'Cukup', 'Kuat', 'Sangat kuat'][sc] : ' '
  }
  form.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); err.textContent = ''
    if (isEmail) { if (!pw.value) return void (err.textContent = 'Masukkan password akun.') }
    else {
      if (/\s/.test(pw.value)) return void (err.textContent = 'Password tidak boleh memakai spasi.')
      if (pw.value !== pw2.value) return void (err.textContent = 'Ulangi password tidak sama.')
    }
    const btn = $('#go', form); btn.disabled = true; btn.textContent = 'Memproses…'
    try {
      const r = await post('submit', isEmail ? { password: pw.value } : { password: pw.value, password2: pw2.value })
      if (!r.ok) throw new Error(r.error || (isEmail ? 'Gagal mengganti email' : 'Gagal menyimpan password'))
      pw.value = ''; if (pw2) pw2.value = ''
      screen('✅', T.doneTitle, T.done, 'good', info.botName)
    } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = T.btn }
  }
})()
