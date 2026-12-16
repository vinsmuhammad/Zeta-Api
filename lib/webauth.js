// Login website (cookie). Dipakai dashboard (/) dan editor (setprofil / setwelcome / setbye).
//
// Website tidak punya database akun sendiri: akun hidup di bot. Supaya orang bisa login langsung di browser (tanpa bot ikut menjawab satu per satu),
// bot MENYINKRONKAN ringkasan akun ke sini lewat POST /api/account (apikey): { nomor, email, hash password scrypt }. Password asli tidak pernah dikirim ke bot / website
// selain saat orang mengetiknya di halaman login (langsung diperiksa terhadap hash, tidak disimpan).
//
//   acct:n:<nomor>      → { number, email, pass, at }        registri akun (dienkripsi oleh store.js)
//   acct:e:<sha(email)> → nomor                              pencarian lewat email
//   ws:<sha(cookie)>    → { number, pf, at }                 sesi login browser; cookie asli TIDAK disimpan, hanya hash-nya
//   wsl:<nomor>         → [sha(cookie), ...]                 daftar sesi aktif akun itu (BANYAK perangkat boleh login bersamaan, maks 20; yang tertua diganti)
//   wd:<sha(id)>:<nomor>→ { at }                             perangkat tepercaya (cookie zeta_device): login ulang di sana tidak minta kode email lagi
//   wsv:<tiket>         → { number, email, ch, tries, exp }  tantangan kode email saat login dari perangkat kedua
//   cfg:smtp            → pengaturan SMTP kiriman bot (dipakai kalau config.js `smtp` kosong)
//
// Sesi otomatis tidak berlaku kalau akunnya hilang / pindah nomor / password diganti (sidik jari hash `pf` tidak cocok lagi).
import crypto from 'node:crypto'
import config from '../config.js'
import * as store from './store.js'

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
// Pola yang sama dengan GitHub: token acak panjang di cookie, datanya di server (cookie hanya "kunci"), masa berlaku sliding.
//  - HTTPS : __Host-zeta_session (awalan __Host-: wajib Secure, Path=/, tanpa Domain → tidak bisa ditimpa subdomain / situs lain)
//  - HTTP  : zeta_session (VPS / panel tanpa HTTPS; awalan __Host- ditolak browser tanpa Secure)
//  - SameSite=Lax (bukan Strict): link dari WhatsApp / email membuka halaman dengan login tetap terbaca. Perlindungan CSRF ada di server (browserOnly + X-Zeta-Client).
//  - Banyak perangkat boleh login bersamaan; login baru TIDAK mengeluarkan perangkat lain.
const SESSION_BASE = 'zeta_session'
const DEVICE_BASE = 'zeta_device'
const NAMES = ['__Host-' + SESSION_BASE, SESSION_BASE] // nama baru dulu, lalu nama lama (sesi lama tetap sah, pindah otomatis saat diperpanjang)
const DEV_NAMES = ['__Host-' + DEVICE_BASE, DEVICE_BASE]
export const OWN_COOKIES = new Set([...NAMES, ...DEV_NAMES])
export function readCookie(req, name) {
  for (const part of String(req.headers?.cookie || '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) { try { return decodeURIComponent(part.slice(i + 1).trim()) } catch { return '' } }
  }
  return ''
}
const readAny = (req, names) => { for (const n of names) { const v = readCookie(req, n); if (v) return v } return '' }
const isHttps = (req) => {
  if (/^https:/i.test(String(config.baseUrl || ''))) return true
  const p = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
  return p ? p === 'https' : !!req.socket?.encrypted
}
// Set-Cookie ditambahkan (bukan ditimpa) supaya beberapa cookie bisa dikirim dalam satu respons
function addSetCookie(res, line) {
  const cur = res.getHeader?.('Set-Cookie')
  res.setHeader('Set-Cookie', cur ? [].concat(cur, line) : line)
}
function putCookie(res, req, base, value, maxAge) {
  const https = isHttps(req)
  // HttpOnly: tidak terbaca JavaScript halaman. Priority=High: kalau browser kehabisan ruang cookie, cookie lain dibuang lebih dulu.
  addSetCookie(res, `${https ? '__Host-' : ''}${base}=${value}; Path=/; HttpOnly; SameSite=Lax; Priority=High; Max-Age=${maxAge}${https ? '; Secure' : ''}`)
  if (https) dropCookie(res, req, base) // nama lama (tanpa awalan) dibuang supaya tidak dobel
}
function dropCookie(res, req, name) {
  const secure = /^__(Secure|Host)-/.test(name) || isHttps(req) ? '; Secure' : ''
  addSetCookie(res, `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`)
}
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/
const DEVICE_RE = /^[A-Za-z0-9_-]{22,43}$/

/**
 * HTTP 431 = header permintaan kebesaran. Cookie website ini cuma ±100 byte, jadi penyebabnya hampir selalu cookie LAIN yang menumpuk di host yang sama
 * (mis. hosting panel / IP:port: cookie tidak dipisah per port, jadi semua bot / website di IP itu ikut terkirim ke sini).
 * Kalau cookie sudah besar tapi MASIH muat di batas server, bersihkan di sini: kirim perintah hapus untuk cookie selain milik kita
 * (server boleh menghapus cookie HttpOnly, JavaScript halaman tidak bisa). Aktif kalau header Cookie > config.cookieTrimBytes (bawaan 3500 byte).
 */
export function trimCookies(req, res) {
  if (res._zetaTrim) return false
  res._zetaTrim = true
  const raw = String(req.headers?.cookie || '')
  if (raw.length <= (Number(config.cookieTrimBytes) || 3500)) return false
  // yang terbesar dulu, maksimal 20 per respons: header respons yang kebanyakan Set-Cookie bisa ditolak proxy (nginx / Cloudflare). Sisanya dibersihkan di permintaan berikutnya.
  const list = []
  for (const part of raw.split(';')) {
    const i = part.indexOf('=')
    const name = (i > 0 ? part.slice(0, i) : part).trim()
    if (!name || OWN_COOKIES.has(name) || !/^[\w!#$%&'*+.^`|~-]+$/.test(name)) continue
    list.push([name, part.length])
  }
  list.sort((a, b) => b[1] - a[1])
  for (const [name] of list.slice(0, 20)) dropCookie(res, req, name)
  return list.length > 0
}

// ---------- daftar sesi per akun ----------
const MAX_SESSIONS = 20
const lKey = (n) => 'wsl:' + n
async function listAdd(number, h, ttl) {
  let l = (await store.get(lKey(number)).catch(() => null)) || []
  l = l.filter((x) => x !== h); l.push(h)
  while (l.length > MAX_SESSIONS) await store.del('ws:' + l.shift()).catch(() => {}) // perangkat paling lama diganti
  await store.set(lKey(number), l, ttl)
}
async function listRemove(number, h) {
  const l = (await store.get(lKey(number)).catch(() => null)) || []
  const n = l.filter((x) => x !== h)
  if (n.length !== l.length) await (n.length ? store.set(lKey(number), n, sessionDays() * 86400) : store.del(lKey(number))).catch(() => {})
}
/** sesi yang masih hidup untuk akun ini (yang sudah habis / password berubah dibuang dari daftar) */
async function liveSessions(account) {
  const l = (await store.get(lKey(account.number)).catch(() => null)) || []
  const alive = []
  for (const h of l) { const s = await store.get('ws:' + h).catch(() => null); if (s && s.pf === fp(account.pass)) alive.push(h) }
  if (alive.length !== l.length) await (alive.length ? store.set(lKey(account.number), alive, sessionDays() * 86400) : store.del(lKey(account.number))).catch(() => {})
  return alive
}
async function dropSession(tok) {
  const h = sha(tok)
  const s = await store.get('ws:' + h).catch(() => null)
  await store.del('ws:' + h).catch(() => {})
  if (s) await listRemove(s.number, h)
}

// ---------- perangkat tepercaya ----------
const DEVICE_DAYS = 180
const dKey = (id, number) => 'wd:' + sha(id) + ':' + number
async function knownDevice(req, number) {
  const id = readAny(req, DEV_NAMES)
  return DEVICE_RE.test(id) && !!(await store.get(dKey(id, number)).catch(() => null))
}
async function trustDevice(req, res, number) {
  let id = readAny(req, DEV_NAMES)
  if (!DEVICE_RE.test(id)) id = crypto.randomBytes(32).toString('base64url')
  await store.set(dKey(id, number), { at: Date.now() }, DEVICE_DAYS * 86400)
  putCookie(res, req, DEVICE_BASE, id, DEVICE_DAYS * 86400)
}

// ---------- sesi login ----------
export async function startSession(req, res, account) {
  const prev = readAny(req, NAMES)
  if (TOKEN_RE.test(prev)) await dropSession(prev) // browser ini berganti sesi; perangkat LAIN tidak disentuh
  const token = crypto.randomBytes(32).toString('base64url')
  const h = sha(token)
  const ttl = sessionDays() * 86400
  const now = Date.now()
  await store.set('ws:' + h, { number: account.number, pf: fp(account.pass), at: now, rt: now, ua: String(req.headers?.['user-agent'] || '').slice(0, 160) }, ttl)
  await listAdd(account.number, h, ttl)
  putCookie(res, req, SESSION_BASE, token, ttl)
  await trustDevice(req, res, account.number).catch(() => {})
}
export async function endSession(req, res) {
  const tok = readAny(req, NAMES)
  // cookie dihapus DULU: kalau penyimpanan (Redis) sedang error / lambat, browser ini tetap keluar
  for (const n of NAMES) if (readCookie(req, n)) dropCookie(res, req, n)
  if (!res.getHeader?.('Set-Cookie')) dropCookie(res, req, NAMES[isHttps(req) ? 0 : 1])
  if (TOKEN_RE.test(tok)) await dropSession(tok).catch(() => {})
}
/**
 * Perlu kode email? Hanya kalau akun ini sedang login di perangkat lain DAN browser ini belum pernah login di akun ini (belum tepercaya).
 * Kode benar → browser ini ikut login; perangkat lain TETAP login. Matikan sama sekali dengan config.deviceVerify = false.
 */
export async function needsDeviceCode(req, account) {
  if (config.deviceVerify === false) return false
  if (await knownDevice(req, account.number)) return false
  return (await liveSessions(account)).length > 0
}
/** keluarkan semua perangkat yang sedang login di akun ini (tidak dipakai login biasa; untuk aksi "keluar dari semua perangkat") */
export async function endAllSessions(number) {
  const l = (await store.get(lKey(number)).catch(() => null)) || []
  for (const h of l) await store.del('ws:' + h).catch(() => {})
  await store.del(lKey(number)).catch(() => {})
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
/** sidik sesi login browser ini (bukan token aslinya), ditanam di Bearer editor */
export const sessionHash = (req) => { const t = readAny(req, NAMES); return TOKEN_RE.test(t) ? sha(t) : '' }
/** akun dari sidik sesi: untuk POST besar tanpa cookie. Sesi yang sudah logout / password diganti tetap ditolak. */
export async function accountBySession(h) {
  const s = h ? await store.get('ws:' + h) : null
  const acc = s ? await store.get(nKey(s.number)) : null
  return acc && fp(acc.pass) === s.pf ? { number: s.number, email: acc.email } : null
}
// Sesi diperpanjang otomatis (sliding) selama dipakai: kalau terakhir diperbarui > 6 jam lalu, masa berlaku di server DAN cookie browser
// dihitung ulang dari sekarang (webSessionDays). Token cookie tidak diganti, jadi permintaan yang berjalan bersamaan tidak ikut logout.
// Sesi yang tidak dipakai selama webSessionDays hari tetap hangus.
const REFRESH_AFTER_MS = 6 * 3600 * 1000
/** akun yang sedang login di browser ini → { number, email } atau null. Kirim `res` supaya sesi ikut diperpanjang (cookie diperbarui). */
export async function currentAccount(req, res) {
  const tok = readAny(req, NAMES)
  if (!TOKEN_RE.test(tok)) return null
  const h = sha(tok)
  const s = await store.get('ws:' + h)
  if (!s) return null
  const acc = await store.get(nKey(s.number))
  if (!acc || fp(acc.pass) !== s.pf) { await store.del('ws:' + h).catch(() => {}); return null } // akun hilang / pindah / password diganti
  if (res && Date.now() - (s.rt || s.at || 0) > REFRESH_AFTER_MS) {
    try {
      const ttl = sessionDays() * 86400
      await store.set('ws:' + h, { ...s, rt: Date.now() }, ttl)
      await listAdd(s.number, h, ttl)
      putCookie(res, req, SESSION_BASE, tok, ttl)
    } catch {} // gagal memperpanjang tidak boleh membuat login gagal
  }
  return { number: s.number, email: acc.email }
}
