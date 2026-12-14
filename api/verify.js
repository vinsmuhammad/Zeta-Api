// /api/verify — verifikasi akun & ganti password lewat email.
//  BOT (body.apikey):
//   create : { action:'create', purpose?:'verify'|'reset'|'email', number, name, to, pass?, botName?, ... }
//            verify (bawaan) → link verifikasi + buat password pertama.   reset → link GANTI PASSWORD (.changepassword) ke email terdaftar.
//            pass (khusus reset) = hash password lama "s1$..." supaya password baru tidak boleh sama dengan yang lama.
//            email (.changeemail) → link dikirim ke email BARU (`to`); pass (WAJIB) = hash password akun sekarang. Di website user harus memasukkan password akun saat ini
//            sebagai konfirmasi. Hasil: { number, email (baru), pass:'' } — password tidak berubah.
//            Akun SMTP pengirim diambil dari config.js (smtp); kalau kosong, dari { email, password } kiriman bot.  → { ok, vid, expires, purpose }
//   result : { action:'result', vid } → { ok, status:'pending'|'done'|'expired', purpose, result?:{ number, email, pass } }   (pass = hash "s1$...")
//   close  : { action:'close', vid }  → hapus catatan (hash password ikut terhapus)
//  BROWSER (?a=...; body.token dari link di email):
//   info   : { token }                → { ok, purpose, botName, number, email(disamarkan), minutes, status }
//   submit : { token, password, password2 } → { ok }
import crypto from 'node:crypto'
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, open, newToken, isShortToken, checkPassword } from '../lib/crypto.js'
import { EMAIL_RE, smtpConfig, sendMail } from '../lib/mailer.js'
import { buildVerifyMail, maskEmail } from '../lib/verifymail.js'
import { applyHeaders, browserOnly, limited, fail } from '../lib/security.js'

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
const minutesFor = (purpose) => (purpose === 'reset' ? config.resetMinutes || 15 : purpose === 'email' ? config.emailMinutes || 15 : config.verifyMinutes || 30)
const PURPOSES = ['verify', 'reset', 'email']
const LABEL = { verify: '.verify <email>', reset: '.changepassword', email: '.changeemail <email baru>' }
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

export default async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const a = String(req.query?.a || '')
  try {
    if (a === 'info' || a === 'submit') {
      if (browserOnly(req, res)) return
      if (await limited(req, res, 'vb-' + a, a === 'submit' ? 12 : 60, 600)) return
      return await browser(a, b, res)
    }
    if (await limited(req, res, 'va', 120, 60)) return
    if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'va-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
    if (b.action === 'create') return await create(req, res, b)
    const rec = await store.get('vf:' + s(b.vid, 40))
    if (b.action === 'result') {
      if (!rec || (rec.status === 'pending' && Date.now() > rec.expires)) return res.status(200).json({ ok: true, status: 'expired' })
      if (rec.status === 'done') return res.status(200).json({ ok: true, status: 'done', purpose: rec.purpose || 'verify', result: { number: rec.number, email: rec.email, pass: rec.pass } })
      return res.status(200).json({ ok: true, status: 'pending', purpose: rec.purpose || 'verify' })
    }
    if (b.action === 'close') { if (rec) await clear(rec); return res.status(200).json({ ok: true }) }
    return res.status(400).json({ ok: false, error: 'action tidak dikenal' })
  } catch (e) {
    return fail(res, 'verify', e)
  }
}

async function clear(rec) {
  await store.del('vf:' + rec.vid)
  if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
}

async function create(req, res, b) {
  const purpose = PURPOSES.includes(b.purpose) ? b.purpose : 'verify'
  const number = String(b.number || '').replace(/\D/g, '')
  const to = s(b.to, 254).trim().toLowerCase()
  if (number.length < 6) return res.status(400).json({ ok: false, error: 'number tidak valid' })
  if (!EMAIL_RE.test(to)) return res.status(400).json({ ok: false, error: 'Alamat email tujuan tidak valid' })
  const oldPass = (purpose === 'reset' || purpose === 'email') && typeof b.pass === 'string' && b.pass.startsWith('s1$') ? b.pass.slice(0, 300) : ''
  if (purpose === 'email' && !oldPass) return res.status(400).json({ ok: false, error: 'Akun belum punya password, tidak bisa ganti email.' })
  const c = smtpConfig({ ...b, name: b.from ?? b.botName })
  if (c.error) return res.status(400).json({ ok: false, error: c.error })
  // cegah spam / email-bombing: 1 permintaan per nomor tiap 60 dtk, maks 5 per jam per email & 12 per hari per nomor
  if (await store.get(`vfc:${purpose}:${number}`)) return res.status(429).json({ ok: false, error: 'Tunggu sebentar sebelum meminta link lagi.' })
  if ((await store.hit('mail:' + to, 3600)) > 5 || (await store.hit('num:' + number, 86400)) > 12) return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan untuk akun / email ini. Coba lagi nanti.' })
  await store.set(`vfc:${purpose}:${number}`, 1, 60)

  const vid = newToken(), ttl = minutesFor(purpose) * 60
  const rec = { vid, purpose, number, email: to, name: s(b.name, 60), status: 'pending', created: Date.now(), expires: Date.now() + ttl * 1000, pass: '', oldPass, fails: 0, lockedUntil: 0 }
  const old = await store.get('vfn:' + number) // link lama untuk nomor ini dimatikan
  if (old) await store.del('vf:' + old)
  await store.set('vf:' + vid, rec, ttl + 600)
  await store.set('vfn:' + number, vid, ttl + 600)

  const link = `${baseUrl(req)}/verify/${vid}`
  const mail = buildVerifyMail({ link, number, name: rec.name, botName: botName(b), minutes: minutesFor(purpose), purpose })
  const r = await sendMail(c.smtp, { to, ...mail })
  if (!r.ok) { await clear(rec); return res.status(r.status).json({ ok: false, error: r.error, code: r.code }) }
  return res.status(200).json({ ok: true, vid, purpose, expires: rec.expires, smtp: { from: c.smtp.fromEmail, to: r.accepted, response: r.response, id: r.id } })
}

async function recordFromToken(token) {
  if (isShortToken(token)) { const r = await store.get('vf:' + token); return r || null }
  const t = open(String(token || ''))
  if (!t || t.t !== 'verify' || t.exp < Date.now()) return null
  const rec = await store.get('vf:' + t.vid)
  return rec && rec.number === t.n ? rec : null
}

async function browser(a, b, res) {
  const rec = await recordFromToken(b.token)
  const label = LABEL[rec?.purpose] || LABEL.verify
  if (!rec || Date.now() > rec.expires) return res.status(404).json({ ok: false, error: `Link tidak valid atau sudah kedaluwarsa. Ketik ${label} di bot untuk meminta link baru.` })
  const purpose = rec.purpose || 'verify'
  if (rec.status === 'done') return res.status(410).json({ ok: false, status: 'done', purpose, error: purpose === 'reset' ? 'Link ini sudah dipakai. Passwordmu sudah diganti.' : purpose === 'email' ? 'Link ini sudah dipakai. Emailmu sudah diganti.' : 'Link ini sudah dipakai. Akunmu sudah diverifikasi.' })
  if (a === 'info') return res.status(200).json({ ok: true, purpose, botName: botName(), number: rec.number, email: maskEmail(rec.email), name: rec.name, minutes: Math.max(1, Math.ceil((rec.expires - Date.now()) / 60000)), min: MIN_PASSWORD, max: MAX_PASSWORD })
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
