// Dashboard (halaman utama /). Tautan yang dipasang di menu bot ("Website: <link>") mengarah ke sini.
// Isinya: pengenalan singkat + cara pakai, dan login akun (opsional — login juga akan diminta otomatis saat membuka link .setprofil / .setwelcome / .setbye).
import { $, h, esc, acct, logout, loginCard } from './account.js'

const app = $('#app')
let me = { botName: 'Bot', dashboard: { tagline: '', links: [] }, loggedIn: false }

const FEATURES = [
  ['🪪', 'Profil', 'Atur nama tampilan, bio, banner, bingkai & badge. Ketik <b>.setprofil</b> di chat pribadi bot.'],
  ['👋', 'Welcome & Bye', 'Desain kartu sambutan / perpisahan grup dengan editor visual. Admin grup: <b>.setwelcome banner</b> / <b>.setbye banner</b>.'],
  ['🔐', 'Akun', 'Daftar dengan <b>.daftar email</b>, pindah nomor dengan <b>.login</b>, ganti password <b>.changepassword</b>, ganti email <b>.changeemail</b>.']
]
const STEPS = [
  'Daftar akun di chat pribadi bot: <b>.daftar email@kamu.com</b>',
  'Ketik <b>.setprofil</b> (atau <b>.setwelcome banner</b> di grup) lalu buka link yang dikirim bot',
  'Belum login di browser? Login dulu. Sudah login? Langsung edit, lalu tekan <b>Simpan</b>'
]

function accountCard() {
  if (me.loggedIn) {
    const a = me.account
    const c = h(`<div class="card dcard"><h3 style="margin-top:0">Akun</h3>
      <div class="who"><span>Nomor</span><b>${esc(a.number)}</b></div>
      <div class="who"><span>Email</span><b>${esc(a.email)}</b></div>
      <p class="hint" style="margin:0 0 12px">Kamu sedang login di browser ini, jadi link <b>.setprofil</b> / <b>.setwelcome</b> milik akun ini langsung terbuka tanpa login lagi. Link milik akun lain akan ditolak.</p>
      <button class="btn danger" id="lo" style="width:100%">Keluar</button>
      <p class="hint" style="margin:8px 0 0">Keluar hanya mengakhiri login di browser ini. Akun WhatsApp-mu tetap terikat ke nomormu.</p></div>`)
    $('#lo', c).onclick = async (e) => {
      e.target.disabled = true
      const r = await logout()
      if (!r.ok) { // gagal (mis. HTTP 431 / jaringan): tampilkan alasannya, jangan reload seolah-olah berhasil
        e.target.disabled = false
        const er = $('.lerr', c) || h('<p class="hint lerr" style="color:#ff6b6b;margin:8px 0 0"></p>')
        er.textContent = r.error || 'Gagal keluar. Coba lagi.'
        c.append(er)
        return
      }
      reload()
    }
    return c
  }
  const c = loginCard({
    title: 'Masuk', cls: 'dcard', lead: 'Login di sini <b>tidak wajib</b>. Kalau belum, kamu akan diminta login saat membuka link pengaturan dari bot.',
    onDone: () => reload()
  })
  return c
}

function render() {
  document.title = `${me.botName} · Dashboard`
  app.innerHTML = ''
  const links = (me.dashboard.links || []).map((l) => `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('')
  const page = h(`<div class="dash">
    <header class="dtop"><div class="brand" style="margin:0">${esc(me.botName)}</div><span class="sp"></span><span class="pill ${me.loggedIn ? 'on' : ''}">${me.loggedIn ? 'Sudah login · ' + esc(me.account.number) : 'Belum login'}</span></header>
    <section class="hero"><h1>${esc(me.botName)}</h1><p>${esc(me.dashboard.tagline || 'Atur profil, kartu welcome & goodbye, dan kelola akun botmu dari browser.')}</p>${links ? `<div class="row" style="justify-content:center;margin-top:14px;flex-wrap:wrap">${links}</div>` : ''}</section>
    <section class="dgrid" id="ft">${FEATURES.map(([i, t, d]) => `<div class="card dcard"><div class="vicon" style="font-size:26px">${i}</div><h3 style="margin:8px 0 6px">${t}</h3><p style="margin:0">${d}</p></div>`).join('')}</section>
    <section class="dcols"><div class="card dcard"><h3 style="margin-top:0">Cara pakai</h3><ol class="steps">${STEPS.map((s) => `<li>${s}</li>`).join('')}</ol></div><div id="acc"></div></section>
    <footer class="hint" style="text-align:center;margin:24px 0">© ${esc(me.botName)}</footer></div>`)
  $('#acc', page).append(accountCard())
  app.append(page)
}

async function load() {
  const r = await acct('me')
  if (!r.ok) throw new Error(r.error || 'Gagal memuat data')
  me = r
  render()
}
// Gagal memuat (jaringan / server) → tampilkan penyebabnya + tombol coba lagi. Jangan pernah biarkan halaman kosong.
function fail(msg) {
  app.innerHTML = ''
  const c = h(`<div class="center"><div class="card"><h1>Dashboard</h1><p>${esc(msg || 'Tidak bisa menghubungi server.')}</p><button class="btn pri" id="rt" style="width:100%">Coba lagi</button></div></div>`)
  $('#rt', c).onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Memuat…'; reload() }
  app.append(c)
}
const reload = () => load().catch((e) => fail(e.message))
reload()
