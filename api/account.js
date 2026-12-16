// /api/account — registri akun & login website (cookie).
//  BOT (body.apikey):
//   sync   : { action:'sync', accounts:[{ number, email, pass:'s1$...' }], smtp?:{ email, password, ... } }   maks 50 per permintaan → { ok, saved }
//            smtp (opsional) = akun pengirim email kode verifikasi login; hanya dipakai kalau config.js `smtp` kosong
//   remove : { action:'remove', number }                                       (akun pindah nomor / dihapus) → { ok }
//  BROWSER (?a=..., header X-Zeta-Client):
//   me     : → { ok, botName, dashboard, loggedIn, account?:{ number, email } (disamarkan) }
//   login  : { email, password } → { ok, account }   (memasang cookie sesi)
//            Kalau akun itu SUDAH login di perangkat lain dan browser ini belum tepercaya → { ok, needCode:true, ticket, email } dan kode 6 digit dikirim ke email akun.
//   verify : { ticket, code } → { ok, account }   kode benar → browser ini login & jadi perangkat tepercaya. Perangkat lain TETAP login.
//   resend : { ticket } → { ok }                                kirim ulang kode (jeda 60 dtk)
//   logout : → { ok }                                (menghapus sesi + cookie)
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, checkPassword } from '../lib/crypto.js'
import { EMAIL_RE } from '../lib/mailer.js'
import { maskEmail } from '../lib/verifymail.js'
import { upsertAccount, removeAccount, findAccountByEmail, startSession, endSession, currentAccount, maskNumber, HASH_RE, needsDeviceCode, getAccount, hashCode, saveBotSmtp, loadBotSmtp } from '../lib/webauth.js'
import { smtpConfig, sendMail } from '../lib/mailer.js'
import { buildCodeMail, deviceLabel } from '../lib/codemail.js'
import { newToken, safeEqual } from '../lib/crypto.js'
import { randomInt } from 'node:crypto'
import { applyHeaders, browserOnly, limited, fail, clientIp, guarded, diagInfo } from '../lib/security.js'
import { createHash } from 'node:crypto'

const MAX_PASSWORD = 64
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// Batas waktu keras. Kalau SMTP lambat, fungsi serverless bisa dimatikan platform di tengah jalan dan browser menerima teks biasa (bukan JSON).
// Dengan batas ini server selalu sempat membalas JSON yang jelas.
const withTimeout = (p, ms, fallback) => { let t; return Promise.race([p, new Promise((r) => { t = setTimeout(() => r(fallback), ms) })]).finally(() => clearTimeout(t)) }
const MAIL_TIMEOUT_MS = 12_000
const pub = (a) => ({ number: maskNumber(a.number), email: maskEmail(a.email) })

// pengaturan tampilan dashboard (config.js → dashboard). Hanya link http(s) yang diterima.
function dashboardConfig() {
  const d = config.dashboard || {}
  const links = (Array.isArray(d.links) ? d.links : []).filter((l) => l && /^https?:\/\//i.test(String(l.url || ''))).slice(0, 6).map((l) => ({ label: String(l.label || l.url).slice(0, 40), url: String(l.url).slice(0, 300) }))
  return { tagline: String(d.tagline || '').slice(0, 200), links }
}

const CODE_MINUTES = 10
const MAX_CODE_TRIES = 5

/** buat kode baru & kirim ke email akun. Mengembalikan { ticket } atau { status, error, code } */
async function sendCode(req, acc, ticket = '') {
  // akun pengirim: config.js (utama) → kalau kosong pakai SMTP kiriman bot
  const botSmtp = await loadBotSmtp().catch(() => null)
  const c = smtpConfig({ ...(botSmtp || {}), name: botSmtp?.name || config.BotName })
  if (c.error) return { status: 503, code: 'NO_SMTP', error: 'Login dari perangkat kedua butuh verifikasi email, tapi pengirim email belum diatur. Owner: isi `smtp` di config.js website.' }
  const lock = 'wvc:' + acc.number
  if (!(await store.lock(lock, 60))) return { status: 429, error: 'Tunggu sebentar (±1 menit) sebelum meminta kode lagi.' }
  if ((await store.hit('wvm:' + createHash('sha256').update(acc.email).digest('hex'), 3600)) > 5) { await store.unlock(lock); return { status: 429, error: 'Terlalu banyak permintaan kode untuk akun ini. Coba lagi nanti.' } }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const old = await store.get('wsvn:' + acc.number)
  const id = ticket || newToken()
  const ttl = CODE_MINUTES * 60
  await store.set('wsv:' + id, { number: acc.number, email: acc.email, ch: hashCode(id, code), tries: 0, exp: Date.now() + ttl * 1000 }, ttl + 60)
  await store.set('wsvn:' + acc.number, id, ttl + 60)
  const mail = buildCodeMail({ code, botName: config.BotName || 'Bot', minutes: CODE_MINUTES, device: deviceLabel(req.headers['user-agent']), ip: clientIp(req), maskedNumber: maskNumber(acc.number) })
  const r = await withTimeout(sendMail(c.smtp, { to: acc.email, ...mail }), MAIL_TIMEOUT_MS, { ok: false, status: 504, code: 'ETIMEDOUT' })
  if (!r.ok) {
    await store.unlock(lock)
    if (!ticket) await store.del('wsv:' + id)
    if (old && !ticket) await store.set('wsvn:' + acc.number, old, ttl + 60); else if (!ticket) await store.del('wsvn:' + acc.number)
    return { status: r.status || 502, error: r.code === 'ETIMEDOUT' ? 'Server email terlalu lama merespons, kode belum terkirim. Coba lagi sebentar lagi.' : 'Kode verifikasi gagal dikirim ke email. Coba lagi sebentar lagi.', code: r.code }
  }
  if (old && old !== id) await store.del('wsv:' + old) // kode lama dimatikan
  return { ticket: id }
}

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  const a = String(req.query?.a || '')
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    // ---------- BOT ----------
    if (!a) {
      if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
      if (await limited(req, res, 'ac', 300, 60)) return
      if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'ac-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
      if (!store.isDurable()) return res.status(500).json({ ok: false, error: 'Penyimpanan belum diatur (isi `store` di config.js).', code: 'NO_STORE' })
      if (b.action === 'sync') {
        let saved = 0
        for (const x of (Array.isArray(b.accounts) ? b.accounts : []).slice(0, 50)) {
          if (!x || !EMAIL_RE.test(String(x.email || '')) || !HASH_RE.test(String(x.pass || ''))) continue
          if (await upsertAccount(x)) saved++
        }
        if (b.smtp) await saveBotSmtp(b.smtp)
        return res.status(200).json({ ok: true, saved })
      }
      if (b.action === 'remove') { await removeAccount(b.number); return res.status(200).json({ ok: true }) }
      return res.status(400).json({ ok: false, error: 'action tidak dikenal' })
    }

    // ---------- DIAGNOSA (GET / POST ?a=diag): hanya nama & ukuran header permintaan, tanpa isi ----------
    if (a === 'diag') {
      if (await limited(req, res, 'adiag', 60, 60)) return
      return res.status(200).json(diagInfo(req))
    }

    // ---------- BROWSER ----------
    if (browserOnly(req, res)) return
    if (await limited(req, res, 'ab', 600, 60)) return
    if (a === 'me') {
      const acc = await currentAccount(req, res)
      return res.status(200).json({ ok: true, botName: config.BotName || 'Bot', dashboard: dashboardConfig(), loggedIn: !!acc, ...(acc ? { account: pub(acc) } : {}) })
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })
    if (a === 'logout') { await endSession(req, res); return res.status(200).json({ ok: true }) }
    if (a === 'login') {
      if (await limited(req, res, 'ablogin', 40, 600)) return // tebak password: maks 40x / 10 menit per IP
      const email = String(b.email ?? '').trim().toLowerCase().slice(0, 254)
      const pw = typeof b.password === 'string' ? b.password : ''
      if (!EMAIL_RE.test(email)) return res.status(400).json({ ok: false, error: 'Format email tidak valid.' })
      if (!pw) return res.status(400).json({ ok: false, error: 'Masukkan password akun.' })
      if ((await store.hit('wl:' + createHash('sha256').update(email).digest('hex'), 900)) > 10) return res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan untuk email ini. Coba lagi beberapa menit lagi.' })
      const acc = pw.length <= MAX_PASSWORD ? await findAccountByEmail(email) : null
      if (!acc || !checkPassword(pw, acc.pass)) {
        await sleep(600) // perlambat tebakan beruntun; pesan sama untuk "email tidak ada" dan "password salah" (tidak membocorkan email mana yang terdaftar)
        return res.status(401).json({ ok: false, error: 'Email atau password salah. Belum punya akun? Ketik .daftar email@kamu.com di bot. Lupa password? Ketik .changepassword.' })
      }
      // akun ini sudah login di perangkat lain → wajib kode dari email dulu (perangkat lain TETAP login setelah kode benar)
      if (await needsDeviceCode(req, acc)) {
        const r = await sendCode(req, acc)
        if (!r.ticket) return res.status(r.status).json({ ok: false, error: r.error, code: r.code })
        return res.status(200).json({ ok: true, needCode: true, ticket: r.ticket, email: maskEmail(acc.email), minutes: CODE_MINUTES })
      }
      await startSession(req, res, acc)
      return res.status(200).json({ ok: true, account: pub(acc) })
    }
    if (a === 'verify' || a === 'resend') {
      if (await limited(req, res, 'abverify', 40, 600)) return
      const ticket = String(b.ticket ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)
      const rec = ticket ? await store.get('wsv:' + ticket) : null
      if (!rec || rec.exp < Date.now()) return res.status(410).json({ ok: false, code: 'expired', error: 'Kode kedaluwarsa. Login ulang untuk meminta kode baru.' })
      const acc = await getAccount(rec.number)
      if (!acc || acc.email !== rec.email) { await store.del('wsv:' + ticket); return res.status(410).json({ ok: false, code: 'expired', error: 'Data akun berubah. Login ulang.' }) }
      if (a === 'resend') {
        const r = await sendCode(req, acc, ticket)
        return r.ticket ? res.status(200).json({ ok: true, minutes: CODE_MINUTES }) : res.status(r.status).json({ ok: false, error: r.error, code: r.code })
      }
      const code = String(b.code ?? '').replace(/\D/g, '').slice(0, 6)
      if (code.length !== 6 || !safeEqual(hashCode(ticket, code), rec.ch)) {
        rec.tries = (rec.tries || 0) + 1
        if (rec.tries >= MAX_CODE_TRIES) { await store.del('wsv:' + ticket); await sleep(400); return res.status(429).json({ ok: false, code: 'expired', error: 'Terlalu banyak kode salah. Login ulang untuk meminta kode baru.' }) }
        await store.set('wsv:' + ticket, rec, Math.max(60, Math.ceil((rec.exp - Date.now()) / 1000) + 60))
        await sleep(400)
        return res.status(401).json({ ok: false, error: `Kode salah. Sisa percobaan: ${MAX_CODE_TRIES - rec.tries}.` })
      }
      await store.del('wsv:' + ticket); await store.del('wsvn:' + acc.number)
      await startSession(req, res, acc)
      return res.status(200).json({ ok: true, account: pub(acc) })
    }
    return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
  } catch (e) {
    return fail(res, 'account', e)
  }
}

export default guarded('account', handler)
