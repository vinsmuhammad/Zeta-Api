// Login website (cookie). Dipakai dashboard (/) dan editor (setprofil / setwelcome / setbye).
//
// Website tidak punya database akun sendiri: akun hidup di bot. Supaya orang bisa login langsung di browser (tanpa bot ikut menjawab satu per satu),
// bot MENYINKRONKAN ringkasan akun ke sini lewat POST /api/account (apikey): { nomor, email, hash password scrypt }. Password asli tidak pernah dikirim ke bot / website
// selain saat orang mengetiknya di halaman login (langsung diperiksa terhadap hash, tidak disimpan).
//
//   acct:n:<nomor>      → { number, email, pass, at }        registri akun (dienkripsi oleh store.js)
//   acct:e:<sha(email)> → nomor                              pencarian lewat email
//   ws:<sha(cookie)>    → { number, pf, at }                 sesi login browser; cookie asli TIDAK disimpan, hanya hash-nya
//   wsa:<nomor>         → sha(cookie)                        sesi yang sedang aktif untuk akun itu (satu akun = satu perangkat aktif)
//   wsv:<tiket>         → { number, email, ch, tries, exp }  tantangan kode email saat login dari perangkat kedua
//   cfg:smtp            → pengaturan SMTP kiriman bot (dipakai kalau config.js `smtp` kosong)
//
// Sesi otomatis tidak berlaku kalau akunnya hilang / pindah nomor / password diganti (sidik jari hash `pf` tidak cocok lagi).
import crypto from 'node:crypto'
import config from '../config.js'
import * as store from './store.js'

export const COOKIE = 'zeta_session'
const REG_TTL = 400 * 86400 // disegarkan tiap bot menyala (sinkron penuh)
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex')
export const fp = (hash) => sha('pf|' + hash).slice(0, 24)
export const digits = (n) => String(n ?? '').replace(/\D/g, '')
export const maskNumber = (n) => (String(n).length > 7 ? `+${String(n).slice(0, 3)}••••${String(n).slice(-3)}` : '••••')
const sessionDays = () => Math.max(1, Number(config.webSessionDays) || 14)
const nKey = (n) => 'acct:n:' + n
const eKey = (e) => 'acct:e:' + sha(String(e).trim().toLowerCase())
export const HASH_RE = /^s1\$[^$]+\$[^$]+$/

// ---------- registri akun (diisi bot) ----------
export async function upsertAccount({ number, email, pass }) {
  number = digits(number); email = String(email || '').trim().toLowerCase()
  if (number.length < 6 || !email || !HASH_RE.test(String(pass))) return false
  const old = await store.get(nKey(number))
  if (old?.email && old.email !== email && (await store.get(eKey(old.email))) === number) await store.del(eKey(old.email))
  await store.set(nKey(number), { number, email, pass: String(pass).slice(0, 300), at: Date.now() }, REG_TTL)
  await store.set(eKey(email), number, REG_TTL)
  return true
}
export async function removeAccount(number) {
  number = digits(number)
  const old = await store.get(nKey(number))
  if (old?.email && (await store.get(eKey(old.email))) === number) await store.del(eKey(old.email))
  await store.del(nKey(number))
}
export async function findAccountByEmail(email) {
  const number = await store.get(eKey(email))
  return number ? await store.get(nKey(number)) : null
}

// ---------- cookie ----------
export function readCookie(req, name = COOKIE) {
  for (const part of String(req.headers?.cookie || '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) { try { return decodeURIComponent(part.slice(i + 1).trim()) } catch { return '' } }
  }
  return ''
}
const isHttps = (req) => {
  if (/^https:/i.test(String(config.baseUrl || ''))) return true
  const p = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
  return p ? p === 'https' : !!req.socket?.encrypted
}
function putCookie(res, req, value, maxAge) {
  // HttpOnly: tidak terbaca JavaScript halaman. SameSite=Strict: tidak ikut terkirim dari situs lain (anti CSRF). Secure: otomatis kalau HTTPS.
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`)
}
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

// ---------- sesi login ----------
export async function startSession(req, res, account) {
  const prev = readCookie(req)
  if (TOKEN_RE.test(prev)) await store.del('ws:' + sha(prev)).catch(() => {})
  const token = crypto.randomBytes(32).toString('base64url')
  await store.set('ws:' + sha(token), { number: account.number, pf: fp(account.pass), at: Date.now() }, sessionDays() * 86400)
  await store.set('wsa:' + account.number, sha(token), sessionDays() * 86400)
  putCookie(res, req, token, sessionDays() * 86400)
}
export async function endSession(req, res) {
  const tok = readCookie(req)
  if (TOKEN_RE.test(tok)) {
    const s = await store.get('ws:' + sha(tok)).catch(() => null)
    await store.del('ws:' + sha(tok)).catch(() => {})
    if (s && (await store.get('wsa:' + s.number).catch(() => null)) === sha(tok)) await store.del('wsa:' + s.number).catch(() => {})
  }
  putCookie(res, req, '', 0)
}
/** ada perangkat LAIN yang sedang login di akun ini? (sesi aktif yang bukan cookie browser ini, dan masih berlaku) */
export async function otherDeviceActive(req, account) {
  const active = await store.get('wsa:' + account.number)
  if (!active) return false
  const mine = readCookie(req)
  if (TOKEN_RE.test(mine) && sha(mine) === active) return false // browser ini sendiri
  const s = await store.get('ws:' + active)
  return !!s && s.pf === fp(account.pass)
}
/** keluarkan semua perangkat yang sedang login di akun ini */
export async function endAllSessions(number) {
  const active = await store.get('wsa:' + number)
  if (active) await store.del('ws:' + active)
  await store.del('wsa:' + number)
}
export const getAccount = (number) => store.get(nKey(digits(number)))
export const hashCode = (ticket, code) => sha('code|' + ticket + '|' + code)

// SMTP kiriman bot (opsional; hanya dipakai kalau config.js `smtp` kosong). Tersimpan terenkripsi di store.
export async function saveBotSmtp(x) {
  const t = (v, n = 200) => String(v ?? '').slice(0, n)
  if (!x || typeof x !== 'object' || !t(x.email) || !t(x.password)) return false
  await store.set('cfg:smtp', { email: t(x.email), password: t(x.password), host: t(x.host), port: Number(x.port) || 0, secure: x.secure == null ? undefined : !!x.secure, fromEmail: t(x.fromEmail), name: t(x.name, 80) }, REG_TTL)
  return true
}
export const loadBotSmtp = () => store.get('cfg:smtp')
/** akun yang sedang login di browser ini → { number, email } atau null */
export async function currentAccount(req) {
  const tok = readCookie(req)
  if (!TOKEN_RE.test(tok)) return null
  const s = await store.get('ws:' + sha(tok))
  if (!s) return null
  const acc = await store.get(nKey(s.number))
  if (!acc || fp(acc.pass) !== s.pf) { await store.del('ws:' + sha(tok)).catch(() => {}); return null } // akun hilang / pindah / password diganti
  return { number: s.number, email: acc.email }
}
