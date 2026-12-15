// Halaman akun: dibuka dari link (/verify/<token>). Satu halaman untuk daftar akun (.daftar, dari tombol di email), login (.login), ganti password & ganti email.
// Daftar / ganti password / ganti email: membuat atau memasukkan password, lalu bot menerapkannya. Login: isi email + password → website memeriksa bersama bot → bot memindahkan akun.
// (versi siap pakai dari src/setting/verify.js: helper common.js digabung ke sini karena build ulang belum dijalankan. `npm run bundle` menggantinya dengan hasil diperkecil)
const $ = (s, r = document) => r.querySelector(s)
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const TOKEN = ((p) => { try { p = decodeURIComponent(p) } catch {} return p.replace(/^.*number=/, '').replace(/[^A-Za-z0-9_-]/g, '') })(location.pathname.split('/')[2] || '') // buang tanda baca / karakter ikutan dari link yang tersalin

const app = $('#app')
const post = async (a, body) => {
  const r = await fetch('/api/verify?a=' + a, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: JSON.stringify({ token: TOKEN, ...body }) })
  return { http: r.status, ...(await r.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }))) }
}
const screen = (icon, title, text, cls = '', brand = '') => { app.innerHTML = ''; app.append(h(`<div class="center"><div class="card vcard ${cls}">${brand ? `<div class="brand">${esc(brand)}</div>` : ''}<div class="vicon">${icon}</div><h1>${esc(title)}</h1><p>${text}</p></div></div>`)) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const NOTE = {
  register: `<div class="vnote"><b>Kenapa daftar email?</b><ul>
  <li>Email ini <b>hanya</b> untuk mendaftarkan akun dan menyimpan kemajuan akunmu (level, saldo, profil) supaya tidak terhapus.</li>
  <li>Kami <b>tidak akan pernah meminta password akun Google / email-mu</b>. Yang kamu buat di sini hanya <b>password akun bot</b>, terpisah dari email.</li>
  <li>Password akun ini dipakai untuk membuka <b>.setprofil</b> dan desain <b>welcome / bye</b>, dan untuk <b>.login</b> kalau kamu pindah nomor.</li></ul></div>`,
  reset: `<div class="vnote"><b>Tips keamanan</b><ul>
  <li>Jangan bagikan link ini ke siapa pun. Link hanya berlaku sekali dan sebentar.</li>
  <li>Pakai password yang unik, <b>berbeda</b> dari password Google / email-mu.</li>
  <li>Setelah berhasil, sesi pengaturan yang sedang terbuka di akunmu otomatis ditutup.</li></ul></div>`,
  email: `<div class="vnote"><b>Tips keamanan</b><ul>
  <li>Email baru hanya berlaku setelah kamu memasukkan <b>password akun</b> di sini.</li>
  <li>Yang diganti hanya <b>alamat email</b>. Password akunmu tetap sama.</li>
  <li>Jangan bagikan link ini ke siapa pun. Link hanya berlaku sekali dan sebentar.</li></ul></div>`,
  login: `<div class="vnote"><b>Yang perlu kamu tahu</b><ul>
  <li>Masukkan <b>email</b> dan <b>password akun bot</b> (bukan password Google / email-mu).</li>
  <li>Kalau berhasil, akunmu <b>pindah ke nomor WhatsApp di atas</b> dan nomor lama otomatis keluar. Tidak ada logout.</li>
  <li>Data yang sudah ada di nomor ini diganti dengan data akunmu.</li>
  <li>Belum punya akun? Ketik <b>.daftar email@kamu.com</b> di bot.</li>
  <li>Jangan bagikan link ini ke siapa pun. Link hanya berlaku sekali dan sebentar.</li></ul></div>`
}
const TXT = {
  register: { icon: '🔐', title: 'Daftar akun', lead: 'Buat password untuk akun bot kamu.', btn: 'Daftar akun', doneTitle: 'Akun terdaftar!', done: 'Kembali ke WhatsApp. Bot akan mengabari dalam beberapa detik, lalu <b>.setprofil</b> dan <b>.setwelcome banner</b> bisa kamu pakai dengan password ini.<br><br>Halaman ini boleh ditutup.', ok: 'Sudah terdaftar' },
  email: { icon: '✉️', title: 'Ganti email', lead: 'Konfirmasi email baru untuk akun bot kamu.', btn: 'Konfirmasi email baru', doneTitle: 'Email diganti!', done: 'Kembali ke WhatsApp. Bot akan mengabari dalam beberapa detik. Password akunmu tidak berubah.<br><br>Halaman ini boleh ditutup.', ok: 'Email sudah diganti' },
  reset: { icon: '🔑', title: 'Ganti password', lead: 'Buat password baru untuk akun bot kamu.', btn: 'Simpan password baru', doneTitle: 'Password diganti!', done: 'Kembali ke WhatsApp. Bot akan mengabari dalam beberapa detik. Pakai password baru ini untuk membuka <b>.setprofil</b> dan <b>.setwelcome banner</b>.<br><br>Halaman ini boleh ditutup.', ok: 'Password sudah diganti' },
  login: { icon: '🔑', title: 'Login akun', lead: 'Masuk ke akun bot yang sudah ada.', btn: 'Login', doneTitle: 'Login diterima!', done: 'Kembali ke WhatsApp. Bot akan memindahkan akunmu ke nomor ini dan mengabari dalam beberapa detik. Nomor lama otomatis keluar.<br><br>Halaman ini boleh ditutup.', ok: 'Login sudah diterima' }
}

;(async () => {
  let info
  // 404 / 410 = jawaban pasti dari server (link memang tidak ada / sudah dipakai). Selain itu (jaringan, 429, 5xx) bersifat sementara → coba lagi otomatis.
  for (let i = 0; i < 3; i++) {
    try { info = await post('info', {}) } catch { info = { ok: false, http: 0, error: 'Tidak bisa menghubungi server. Periksa koneksi internetmu.' } }
    if (info.ok || info.http === 404 || info.http === 410) break
    await wait(1200 * (i + 1))
  }
  const T0 = TXT[info.purpose] || TXT.register
  if (info.botName) document.title = `${info.botName} · ${T0.title}`
  if (!info.ok) {
    const done = info.http === 410 || info.status === 'done'
    if (done) return screen('✅', T0.ok, esc(info.error), 'good')
    const hard = info.http === 404 // link memang tidak ada / kedaluwarsa; selain itu hanya gangguan sementara, bukan salah link
    const title = hard ? (info.code === 'expired' ? 'Link kedaluwarsa' : 'Link tidak berlaku') : info.http === 429 ? 'Terlalu banyak permintaan' : 'Halaman belum bisa dimuat'
    screen(hard ? '⚠️' : '⏳', title, esc(info.error) + (hard ? '' : '<br><br>Linkmu <b>belum tentu</b> bermasalah. <button class="btn pri" id="retry" style="width:100%;margin-top:12px">Coba lagi</button>'), 'bad')
    const rb = $('#retry'); if (rb) rb.onclick = () => location.reload()
    return
  }
  const T = T0

  const isEmail = info.purpose === 'email'
  const isLogin = info.purpose === 'login'
  const eye = (id) => `<button type="button" class="eye" id="eye" aria-label="Tampilkan password" data-for="${id}">👁</button>`
  const fields = isLogin
    ? `<label class="f" for="em">Email akun</label>
    <input type="email" id="em" name="email" autocomplete="username" maxlength="254" placeholder="email@kamu.com" required>
    <label class="f" for="pw">Password akun</label>
    <div class="pwrow"><input type="password" id="pw" name="current-password" autocomplete="current-password" maxlength="${info.max}" placeholder="Password akun bot kamu" required>${eye('pw')}</div>
    <p class="hint">Lupa password? Ketik <b>.changepassword</b> dari nomor yang masih memakai akun itu.</p>`
    : isEmail
      ? `<label class="f" for="pw">Password akun saat ini</label>
    <div class="pwrow"><input type="password" id="pw" name="current-password" autocomplete="current-password" maxlength="${info.max}" placeholder="Password akun bot kamu" required>${eye('pw')}</div>
    <p class="hint">Lupa password? Ketik <b>.changepassword</b> di bot.</p>`
      : `<label class="f" for="pw">${info.purpose === 'reset' ? 'Password baru' : 'Password'}</label>
    <div class="pwrow"><input type="password" id="pw" name="new-password" autocomplete="new-password" minlength="${info.min}" maxlength="${info.max}" placeholder="${info.min}-${info.max} karakter, tanpa spasi" required>${eye('pw')}</div>
    <div class="meter"><i id="mt"></i></div><div class="hint" id="mh">&nbsp;</div>
    <label class="f" for="pw2">Ulangi password</label>
    <input type="password" id="pw2" name="new-password" autocomplete="new-password" maxlength="${info.max}" placeholder="Ketik ulang password" required>`
  const form = h(`<div class="center"><form class="card vcard" autocomplete="on">
    <div class="brand">${esc(info.botName || '')}</div>
    <div class="vicon">${T.icon}</div><h1>${T.title}</h1>
    <p>${T.lead}${isLogin ? '' : ` ${isEmail ? 'Email baru' : 'Email'}: <b>${esc(info.email)}</b>`}</p>
    <label class="f" for="acc">${isLogin ? 'Login ke nomor WhatsApp' : 'Akun (nomor WhatsApp)'}</label>
    <input type="text" id="acc" name="${isLogin ? 'tel' : 'username'}" value="+${esc(info.number)}" readonly autocomplete="${isLogin ? 'off' : 'username'}">
    ${fields}
    <div class="err" id="err"></div>
    <button class="btn pri" id="go" style="width:100%;margin-top:12px">${T.btn}</button>
    <p class="hint" style="text-align:center">Link berlaku ± ${info.minutes} menit lagi · hanya bisa dipakai sekali.</p>
    ${NOTE[info.purpose] || NOTE.register}</form></div>`)
  app.append(form)

  const pw = $('#pw', form), pw2 = $('#pw2', form), em = $('#em', form), err = $('#err', form), mt = $('#mt', form), mh = $('#mh', form)
  $('#eye', form).onclick = () => { const t = pw.type === 'password' ? 'text' : 'password'; pw.type = t; if (pw2) pw2.type = t }
  const score = (p) => { let n = 0; if (p.length >= info.min) n++; if (p.length >= 12) n++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^\w]/.test(p)) n++; return Math.min(n, 4) }
  if (!isEmail && !isLogin) pw.oninput = () => {
    const sc = pw.value ? score(pw.value) : 0
    mt.style.width = sc * 25 + '%'; mt.style.background = ['#555', '#e5484d', '#f0b232', '#4ade80', '#22c55e'][sc]
    mh.textContent = pw.value ? ['Terlalu pendek', 'Lemah', 'Cukup', 'Kuat', 'Sangat kuat'][sc] : ' '
  }

  // login: setelah dikirim, website & bot memeriksa akunnya. Tunggu hasilnya di halaman ini (bot menjawab dalam beberapa detik).
  const waitLogin = async (btn) => {
    for (let i = 0; i < 45; i++) { // ± 90 detik
      await wait(2000)
      let r
      try { r = await post('status', {}) } catch { continue }
      if (r.http === 410 || r.status === 'done') return { done: true }
      if (!r.ok) return { error: r.error || 'Gagal memeriksa status login.' }
      if (r.status === 'pending') return { error: r.error || 'Login gagal. Coba lagi.' }
      btn.textContent = 'Memeriksa akun…'
    }
    return { error: 'Bot belum merespons. Coba lagi sebentar lagi.' }
  }

  form.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); err.textContent = ''
    if (isLogin) { if (!em.value.trim()) return void (err.textContent = 'Masukkan email akun.'); if (!pw.value) return void (err.textContent = 'Masukkan password akun.') }
    else if (isEmail) { if (!pw.value) return void (err.textContent = 'Masukkan password akun.') }
    else {
      if (/\s/.test(pw.value)) return void (err.textContent = 'Password tidak boleh memakai spasi.')
      if (pw.value !== pw2.value) return void (err.textContent = 'Ulangi password tidak sama.')
    }
    const btn = $('#go', form); btn.disabled = true; btn.textContent = 'Memproses…'
    try {
      const r = await post('submit', isLogin ? { email: em.value.trim(), password: pw.value } : isEmail ? { password: pw.value } : { password: pw.value, password2: pw2.value })
      if (!r.ok) throw new Error(r.error || (isLogin ? 'Gagal login' : isEmail ? 'Gagal mengganti email' : 'Gagal menyimpan password'))
      pw.value = ''; if (pw2) pw2.value = ''
      if (isLogin) {
        btn.textContent = 'Memeriksa akun…'
        const w = await waitLogin(btn)
        if (!w.done) throw new Error(w.error)
      }
      screen('✅', T.doneTitle, T.done, 'good', info.botName)
    } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = T.btn }
  }
})()
