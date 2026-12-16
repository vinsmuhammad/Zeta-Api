// /api/verify — daftar akun (.daftar), login (.login), ganti password & ganti email.
//  BOT (body.apikey):
//   create : { action:'create', purpose?:'register'|'reset'|'email'|'login', number, name, to, pass?, botName?, ... }
//            register (bawaan; 'verify' lama dianggap sama) → email berisi link pendaftaran + buat password pertama (.daftar).
//            login → TIDAK mengirim email. Hanya membuat link halaman login /verify/<vid>; hasilnya { ok, vid, expires, url }. Orang mengisi email + password di website:
//                    website menyimpan sementara (terenkripsi) → result status 'checking' + email → bot mencari akunnya → action 'verdict' → website memeriksa password
//                    terhadap hash dari bot (password asli tidak pernah dikirim ke bot) → status 'done' dengan result { number, email }.   reset → link GANTI PASSWORD (.changepassword) ke email terdaftar.
//            pass (khusus reset) = hash password lama "s1$..." supaya password baru tidak boleh sama dengan yang lama.
//            email (.changeemail) → link dikirim ke email BARU (`to`); pass (WAJIB) = hash password akun sekarang. Di website user harus memasukkan password akun saat ini
//            sebagai konfirmasi. Hasil: { number, email (baru), pass:'' } — password tidak berubah.
//            Akun SMTP pengirim diambil dari config.js (smtp); kalau kosong, dari { email, password } kiriman bot.  → { ok, vid, expires, purpose }
//   result : { action:'result', vid } → { ok, status:'pending'|'done'|'expired', purpose, result?:{ number, email, pass } }   (pass = hash "s1$...")
//   verdict: (login) { action:'verdict', vid, found:true, pass:'s1$...' } akun ketemu, hash password akunnya | { found:false, error? } tidak ketemu / ditolak → { ok, accepted }
//   close  : { action:'close', vid }  → hapus catatan (hash password ikut terhapus)
//  BROWSER (?a=...; body.token dari link di email):
//   info   : { token }                → { ok, purpose, botName, number, email(disamarkan), minutes, status }
//   submit : { token, password, password2 } → { ok }      (login: { token, email, password } → { ok, status:'checking' })
//   status : (login) { token }        → { ok, status:'pending'|'checking', error? }   410 + status 'done' kalau login diterima
import crypto from 'node:crypto'
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, open, newToken, isShortToken, normToken, checkPassword } from '../lib/crypto.js'
import { EMAIL_RE, smtpConfig, sendMail } from '../lib/mailer.js'
import { buildVerifyMail, maskEmail } from '../lib/verifymail.js'
import { applyHeaders, browserOnly, limited, fail, guarded } from '../lib/security.js'

export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 64
const s = (v, n = 200) => [...String(v ?? '')].slice(0, n).join('')
const botName = (b = {}) => s(config.BotName || b.botName || b.from || 'Bot WhatsApp', 40)
const baseUrl = (req) => {
  if (config.baseUrl) return config.baseUrl.replace(/\/+$/, '')
  const host = req.headers['x-forwarded-host'] || req.headers.host || ''
  const proto = req.headers['x-forwarded-proto'] || (/^localhost|^127\./.test(host) ? 'http' : 'https')
  return `${String(proto).split(',')[0]}://${host}`
}
// hash password format "s1$<salt b64>$<hash b64>" — sama dengan database.js bot & lib/crypto.js (checkPassword)
const hashPassword = (pw) => { const salt = crypto.randomBytes(16); return `s1$${salt.toString('base64')}$${crypto.scryptSync(String(pw), salt, 32).toString('base64')}` }
const minutesFor = (purpose) => (purpose === 'reset' ? config.resetMinutes || 15 : purpose === 'email' ? config.emailMinutes || 15 : purpose === 'login' ? config.loginMinutes || 15 : config.verifyMinutes || 30)
const PURPOSES = ['register', 'reset', 'email', 'login']
const norm = (p) => (p === 'verify' || !p ? 'register' : p) // 'verify' = nama lama untuk pendaftaran
const LABEL = { register: '.daftar <email>', reset: '.changepassword', email: '.changeemail <email baru>', login: '.login' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CHECK_TIMEOUT = 60_000 // login: bot tidak menjawab dalam 60 dtk → percobaan dibatalkan, password sementara dihapus
const COMMON = new Set(['password', 'password1', '12345678', '123456789', '1234567890', 'qwerty123', 'iloveyou', 'admin123', 'passw0rd', 'abc12345', '11111111', '00000000', 'qwertyui', 'password123'])

export function checkNewPassword(pw, pw2, number, oldHash = '') {
  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD || pw.length > MAX_PASSWORD) return `Password harus ${MIN_PASSWORD}-${MAX_PASSWORD} karakter.`
  if (/\s/.test(pw)) return 'Password tidak boleh memakai spasi.'
  const low = pw.toLowerCase(), digits = String(number || '')
  if (low === 'nopassword' || COMMON.has(low) || pw === digits || pw === '+' + digits || (digits && low.includes(digits.slice(-8)))) return 'Password terlalu mudah ditebak, pilih yang lain.'
  if (/^(.)\1+$/.test(pw)) return 'Password terlalu mudah ditebak, pilih yang lain.'
  if (pw !== pw2) return 'Ulangi password tidak sama.'
  if (oldHash && checkPassword(pw, oldHash)) return 'Password baru tidak boleh sama dengan password lama.'
  return ''
}

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const a = String(req.query?.a || '')
  try {
    if (a === 'info' || a === 'submit' || a === 'status') {
      if (browserOnly(req, res)) return
      if (await limited(req, res, 'vb-' + a, a === 'submit' ? 40 : a === 'status' ? 900 : 300, 600)) return
      return await browser(a, b, res)
    }
    if (await limited(req, res, 'va', 120, 60)) return
    if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'va-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
    if (b.action === 'create') return await create(req, res, b)
    const vid = normToken(s(b.vid, 80))
    const rec = await store.get('vf:' + vid)
    if (b.action === 'result') {
      if (!rec || (rec.status !== 'done' && Date.now() > rec.expires)) return res.status(200).json({ ok: true, status: 'expired', reason: rec ? 'expired' : (await store.get('vfx:' + vid)) || 'missing' })
      const purpose = norm(rec.purpose)
      if (rec.status === 'done') return res.status(200).json({ ok: true, status: 'done', purpose, result: { number: rec.number, email: rec.email, pass: rec.pass } })
      if (rec.status === 'checking') return res.status(200).json({ ok: true, status: 'checking', purpose, result: { email: rec.cred?.email || '', attempt: rec.attempt || 0 } })
      return res.status(200).json({ ok: true, status: 'pending', purpose })
    }
    if (b.action === 'verdict') return await verdict(rec, b, res)
    if (b.action === 'close') { if (rec) await clear(rec); return res.status(200).json({ ok: true }) }
    return res.status(400).json({ ok: false, error: 'action tidak dikenal' })
  } catch (e) {
    return fail(res, 'verify', e)
  }
}

// catatan kecil kenapa sebuah link sudah tidak ada ('replaced' = diganti link yang lebih baru, 'closed' = sudah selesai / dibatalkan bot).
// Hanya dipakai untuk pesan yang jelas di halaman & field `reason`; tidak berisi data apa pun.
const tomb = (vid, why) => store.set('vfx:' + vid, why, 24 * 3600).catch(() => {})
async function clear(rec, why = 'closed') {
  await store.del('vf:' + rec.vid)
  await tomb(rec.vid, why)
  if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
}

async function create(req, res, b) {
  const purpose = PURPOSES.includes(norm(b.purpose)) ? norm(b.purpose) : 'register'
  const login = purpose === 'login'
  const number = String(b.number || '').replace(/\D/g, '')
  const to = login ? '' : s(b.to, 254).trim().toLowerCase()
  if (number.length < 6) return res.status(400).json({ ok: false, error: 'number tidak valid' })
  if (!login && !EMAIL_RE.test(to)) return res.status(400).json({ ok: false, error: 'Alamat email tujuan tidak valid' })
  const oldPass = (purpose === 'reset' || purpose === 'email') && typeof b.pass === 'string' && b.pass.startsWith('s1$') ? b.pass.slice(0, 300) : ''
  if (purpose === 'email' && !oldPass) return res.status(400).json({ ok: false, error: 'Akun belum punya password, tidak bisa ganti email.' })
  let c = null
  if (!login) { c = smtpConfig({ ...b, name: b.from ?? b.botName }); if (c.error) return res.status(400).json({ ok: false, error: c.error }) }
  // cegah spam / email-bombing: 1 permintaan per nomor tiap 60 dtk, maks 5 per jam per email & 12 per hari per nomor (login tidak mengirim email, jadi tidak kena batas email)
  if (!store.isDurable()) return res.status(500).json({ ok: false, error: 'Penyimpanan belum diatur: di Vercel isi `store` (Upstash Redis) di config.js. Tanpa itu link buatan server tidak bisa dibuka (selalu "tidak valid").', code: 'NO_STORE' })
  // jeda 60 dtk antar permintaan — dikunci ATOMIK (dulu cek-lalu-tulis: dua permintaan serentak sama-sama lolos & saling mematikan link)
  const lockKey = `vfc:${purpose}:${number}`
  if (!(await store.lock(lockKey, 60))) return res.status(429).json({ ok: false, error: 'Tunggu sebentar sebelum meminta link lagi.' })
  if ((!login && (await store.hit('mail:' + to, 3600)) > 5) || (await store.hit('num:' + number, 86400)) > 12) { await store.unlock(lockKey); return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan untuk akun / email ini. Coba lagi nanti.' }) }

  const vid = newToken(), ttl = minutesFor(purpose) * 60
  const rec = { vid, purpose, number, email: to, name: s(b.name, 60), status: 'pending', created: Date.now(), expires: Date.now() + ttl * 1000, pass: '', oldPass, fails: 0, lockedUntil: 0 }
  const old = await store.get('vfn:' + number) // link lama untuk nomor ini baru dimatikan SETELAH link baru benar-benar jadi (lihat di bawah)
  await store.set('vf:' + vid, rec, ttl + 600)
  await store.set('vfn:' + number, vid, ttl + 600)

  const link = `${baseUrl(req)}/verify/${vid}`
  const retire = async () => { if (old && old !== vid) { await store.del('vf:' + old); await tomb(old, 'replaced') } }
  if (login) { await retire(); return res.status(200).json({ ok: true, vid, purpose, expires: rec.expires, url: link }) }
  const mail = buildVerifyMail({ link, number, name: rec.name, botName: botName(b), minutes: minutesFor(purpose), purpose })
  const r = await sendMail(c.smtp, { to, ...mail })
  if (!r.ok) { // email gagal terkirim: link baru dibuang, link lama TETAP berlaku, dan user boleh langsung mencoba lagi
    await store.del('vf:' + vid)
    if (old) await store.set('vfn:' + number, old, ttl + 600) // dikembalikan
    else await store.del('vfn:' + number)
    await store.unlock(lockKey)
    return res.status(r.status).json({ ok: false, error: r.error, code: r.code })
  }
  await retire()
  return res.status(200).json({ ok: true, vid, purpose, expires: rec.expires, smtp: { from: c.smtp.fromEmail, to: r.accepted, response: r.response, id: r.id } })
}

// login: bot menjawab percobaan yang sedang 'checking'. Password yang diketik orang HANYA ada di sini (terenkripsi di store) dan dihapus begitu dijawab.
async function verdict(rec, b, res) {
  if (!rec || norm(rec.purpose) !== 'login' || rec.status !== 'checking' || Date.now() > rec.expires) return res.status(200).json({ ok: true, accepted: false })
  const cred = rec.cred
  rec.cred = null
  const ttl = Math.max(60, Math.ceil((rec.expires - Date.now()) / 1000) + 600)
  const refuse = async (msg, count = true) => {
    rec.status = 'pending'; rec.lastError = msg
    if (count) {
      rec.fails = (rec.fails || 0) + 1
      if (rec.fails >= (config.maxLoginTries || 5)) { rec.fails = 0; rec.lockedUntil = Date.now() + 10 * 60000; rec.lastError = 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.' }
    }
    await store.set('vf:' + rec.vid, rec, ttl)
    return res.status(200).json({ ok: true, accepted: false })
  }
  if (!cred) return refuse('Sesi login tidak valid, coba kirim ulang.', false)
  if (b.found !== true) return refuse(s(b.error, 200) || 'Email ini belum terdaftar. Ketik .daftar email@kamu.com di bot untuk mendaftar.')
  const hash = typeof b.pass === 'string' && b.pass.startsWith('s1$') ? b.pass.slice(0, 300) : ''
  if (!hash) return refuse('Akun tidak bisa diperiksa sekarang. Coba lagi.', false)
  if (!checkPassword(cred.password, hash)) { await sleep(600); return refuse('Password salah. Lupa password? Ketik .changepassword dari nomor yang masih memakai akun itu.') }
  rec.status = 'done'; rec.email = cred.email; rec.pass = ''; rec.fails = 0; rec.lastError = ''; rec.doneAt = Date.now()
  await store.set('vf:' + rec.vid, rec, 6 * 3600) // menunggu bot memindahkan akun
  if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
  return res.status(200).json({ ok: true, accepted: true })
}

async function recordFromToken(raw) {
  const token = normToken(raw)
  if (isShortToken(token)) { const r = await store.get('vf:' + token); return r || null }
  const t = open(token)
  if (!t || t.t !== 'verify' || t.exp < Date.now()) return null
  const rec = await store.get('vf:' + t.vid)
  return rec && rec.number === t.n ? rec : null
}

async function browser(a, b, res) {
  let rec = await recordFromToken(b.token)
  if (!rec) { await sleep(350); rec = await recordFromToken(b.token) } // jaga-jaga pembacaan sesaat gagal; hanya menunda kasus yang memang tidak ada
  const purpose = norm(rec?.purpose)
  const label = LABEL[purpose] || LABEL.register
  if (!rec) {
    const why = isShortToken(normToken(b.token)) ? await store.get('vfx:' + normToken(b.token)).catch(() => null) : null
    const msg = why === 'replaced' ? `Link ini sudah diganti dengan link yang lebih baru. Pakai link TERBARU dari bot / email (yang paling akhir), atau ketik perintahnya lagi untuk meminta link baru.`
      : why === 'closed' ? 'Link ini sudah selesai dipakai atau dibatalkan. Kalau belum berhasil, minta link baru ke bot.'
      : `Link tidak ditemukan. Salin link secara utuh (jangan terpotong), atau ketik perintahnya lagi di bot untuk meminta link baru.`
    return res.status(404).json({ ok: false, code: why || 'missing', error: msg })
  }
  if (Date.now() > rec.expires) return res.status(404).json({ ok: false, code: 'expired', error: `Link sudah kedaluwarsa (berlaku ${minutesFor(purpose)} menit). Ketik ${label} di bot untuk meminta link baru.` })
  if (rec.status === 'done') return res.status(410).json({ ok: false, status: 'done', purpose, error: purpose === 'reset' ? 'Link ini sudah dipakai. Passwordmu sudah diganti.' : purpose === 'email' ? 'Link ini sudah dipakai. Emailmu sudah diganti.' : purpose === 'login' ? 'Link ini sudah dipakai. Login diterima, cek WhatsApp untuk hasilnya.' : 'Link ini sudah dipakai. Akunmu sudah terdaftar.' })
  if (a === 'info') return res.status(200).json({ ok: true, purpose, botName: botName(), number: rec.number, email: purpose === 'login' ? '' : maskEmail(rec.email), name: rec.name, minutes: Math.max(1, Math.ceil((rec.expires - Date.now()) / 60000)), min: MIN_PASSWORD, max: MAX_PASSWORD })

  if (purpose === 'login') return await loginBrowser(a, rec, b, res)

  if (a === 'status') return res.status(400).json({ ok: false, error: 'Permintaan tidak valid.' })
  if (purpose === 'email') { // ganti email: cukup konfirmasi dengan password akun SAAT INI (password tidak berubah)
    if (rec.lockedUntil > Date.now()) return res.status(429).json({ ok: false, error: 'Terlalu banyak salah password. Coba lagi beberapa menit lagi.' })
    const pw = typeof b.password === 'string' ? b.password.slice(0, MAX_PASSWORD) : ''
    if (!rec.oldPass || !pw || !checkPassword(pw, rec.oldPass)) {
      rec.fails = (rec.fails || 0) + 1
      if (rec.fails >= (config.maxLoginTries || 5)) { rec.fails = 0; rec.lockedUntil = Date.now() + 10 * 60000 }
      await store.set('vf:' + rec.vid, rec, Math.max(60, Math.ceil((rec.expires - Date.now()) / 1000) + 600))
      await new Promise((r) => setTimeout(r, 600)) // perlambat tebakan beruntun
      return res.status(401).json({ ok: false, error: 'Password akun salah. Lupa password? Ketik .changepassword di bot.' })
    }
    rec.pass = ''
    rec.status = 'done'
    rec.doneAt = Date.now()
    rec.oldPass = ''
    await store.set('vf:' + rec.vid, rec, 6 * 3600)
    if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
    return res.status(200).json({ ok: true, purpose })
  }
  const err = checkNewPassword(b.password, b.password2, rec.number, rec.oldPass)
  if (err) return res.status(400).json({ ok: false, error: err })
  rec.pass = hashPassword(b.password)
  rec.status = 'done'
  rec.doneAt = Date.now()
  rec.oldPass = ''
  await store.set('vf:' + rec.vid, rec, 6 * 3600) // menunggu bot mengambil hasilnya
  if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
  return res.status(200).json({ ok: true, purpose })
}

// halaman login: submit (email + password) → 'checking' → bot menjawab lewat action 'verdict' → halaman memeriksa status tiap beberapa detik
async function loginBrowser(a, rec, b, res) {
  const save = () => store.set('vf:' + rec.vid, rec, Math.max(60, Math.ceil((rec.expires - Date.now()) / 1000) + 600))
  const stale = rec.status === 'checking' && Date.now() - (rec.checkingAt || 0) > CHECK_TIMEOUT
  if (stale) { // password sementara dihapus — tapi baca ulang dulu: kalau bot sempat menjawab (done / ditolak), jangan ditimpa
    const fresh = await store.get('vf:' + rec.vid)
    if (fresh) Object.assign(rec, fresh)
    if (rec.status === 'checking' && Date.now() - (rec.checkingAt || 0) > CHECK_TIMEOUT) { rec.cred = null; rec.status = 'pending'; rec.lastError = 'Bot belum merespons. Coba lagi sebentar lagi.'; await save() }
    else if (rec.status === 'done') return res.status(410).json({ ok: false, status: 'done', error: 'Link ini sudah dipakai. Login diterima, cek WhatsApp untuk hasilnya.' })
  }
  if (a === 'status') return res.status(200).json({ ok: true, status: rec.status, error: rec.status === 'pending' ? rec.lastError || '' : '' })

  if (rec.lockedUntil > Date.now()) return res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' })
  if (rec.status === 'checking') return res.status(409).json({ ok: false, error: 'Sedang diperiksa, tunggu sebentar.' })
  const email = s(b.email, 254).trim().toLowerCase()
  const pw = typeof b.password === 'string' ? b.password : ''
  if (!EMAIL_RE.test(email)) return res.status(400).json({ ok: false, error: 'Format email tidak valid.' })
  if (!pw) return res.status(400).json({ ok: false, error: 'Masukkan password akun.' })
  if (pw.length > MAX_PASSWORD) { await sleep(600); return res.status(401).json({ ok: false, error: 'Password salah.' }) }
  if ((await store.hit('lg:' + email, 900)) > 10) return res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan untuk email ini. Coba lagi beberapa menit lagi.' })
  rec.status = 'checking'; rec.cred = { email, password: pw }; rec.attempt = (rec.attempt || 0) + 1; rec.checkingAt = Date.now(); rec.lastError = ''
  await save()
  return res.status(200).json({ ok: true, purpose: 'login', status: 'checking' })
}

export default guarded('verify', handler)
