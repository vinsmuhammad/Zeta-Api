// /api/account — registri akun & login website (cookie).
//  BOT (body.apikey):
//   sync   : { action:'sync', accounts:[{ number, email, pass:'s1$...' }] }   maks 50 per permintaan → { ok, saved }
//   remove : { action:'remove', number }                                       (akun pindah nomor / dihapus) → { ok }
//  BROWSER (?a=..., header X-Zeta-Client):
//   me     : → { ok, botName, dashboard, loggedIn, account?:{ number, email } (disamarkan) }
//   login  : { email, password } → { ok, account }   (memasang cookie sesi)
//   logout : → { ok }                                (menghapus sesi + cookie)
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, checkPassword } from '../lib/crypto.js'
import { EMAIL_RE } from '../lib/mailer.js'
import { maskEmail } from '../lib/verifymail.js'
import { upsertAccount, removeAccount, findAccountByEmail, startSession, endSession, currentAccount, maskNumber, HASH_RE } from '../lib/webauth.js'
import { applyHeaders, browserOnly, limited, fail } from '../lib/security.js'
import { createHash } from 'node:crypto'

const MAX_PASSWORD = 64
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pub = (a) => ({ number: maskNumber(a.number), email: maskEmail(a.email) })

// pengaturan tampilan dashboard (config.js → dashboard). Hanya link http(s) yang diterima.
function dashboardConfig() {
  const d = config.dashboard || {}
  const links = (Array.isArray(d.links) ? d.links : []).filter((l) => l && /^https?:\/\//i.test(String(l.url || ''))).slice(0, 6).map((l) => ({ label: String(l.label || l.url).slice(0, 40), url: String(l.url).slice(0, 300) }))
  return { tagline: String(d.tagline || '').slice(0, 200), links }
}

export default async function handler(req, res) {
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
        return res.status(200).json({ ok: true, saved })
      }
      if (b.action === 'remove') { await removeAccount(b.number); return res.status(200).json({ ok: true }) }
      return res.status(400).json({ ok: false, error: 'action tidak dikenal' })
    }

    // ---------- BROWSER ----------
    if (browserOnly(req, res)) return
    if (await limited(req, res, 'ab', 600, 60)) return
    if (a === 'me') {
      const acc = await currentAccount(req)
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
      await startSession(req, res, acc)
      return res.status(200).json({ ok: true, account: pub(acc) })
    }
    return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
  } catch (e) {
    return fail(res, 'account', e)
  }
}
