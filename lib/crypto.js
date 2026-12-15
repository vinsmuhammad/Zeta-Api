import crypto from 'node:crypto'
import config from '../config.js'

const secret = () => crypto.createHash('sha256').update('email-api|' + (config.secret || config.apiKeys[0] || '')).digest()

export function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest()
  const y = crypto.createHash('sha256').update(String(b)).digest()
  return crypto.timingSafeEqual(x, y)
}
// apikey bawaan / pendek DITOLAK (fail closed): kalau lupa diganti, tidak ada yang bisa memakai API ini dengan tebakan umum.
const strongKey = (x) => typeof x === 'string' && x.length >= 32 && !/GANTI|CHANGE|example|apikey|password/i.test(x)
export const validApiKey = (k) => typeof k === 'string' && k.length <= 256 && config.apiKeys.some((x) => strongKey(x) && safeEqual(k, x))

// enkripsi AES-256-GCM → string base64url (dipakai untuk token di link: nomor ikut terenkripsi)
export function seal(obj) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', secret(), iv)
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url')
}
export function open(token) {
  try {
    const b = Buffer.from(String(token), 'base64url')
    if (b.length < 29) return null
    const d = crypto.createDecipheriv('aes-256-gcm', secret(), b.subarray(0, 12))
    d.setAuthTag(b.subarray(12, 28))
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'))
  } catch { return null }
}

// token login (setelah password benar): payload.sig, HMAC-SHA256
export function signAuth(payload) {
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return p + '.' + crypto.createHmac('sha256', secret()).update(p).digest('base64url')
}
export function verifyAuth(tok) {
  const [p, s] = String(tok || '').split('.')
  if (!p || !s) return null
  const good = crypto.createHmac('sha256', secret()).update(p).digest('base64url')
  if (!safeEqual(s, good)) return null
  try { const v = JSON.parse(Buffer.from(p, 'base64url').toString()); return v.exp > Date.now() ? v : null } catch { return null }
}

// hash password format "s1$<salt b64>$<hash b64>" (dibuat bot dengan scrypt yang sama)
export function checkPassword(password, stored) {
  try {
    const [v, salt, hash] = String(stored).split('$')
    if (v !== 's1') return false
    const got = crypto.scryptSync(String(password), Buffer.from(salt, 'base64'), 32)
    const want = Buffer.from(hash, 'base64')
    return got.length === want.length && crypto.timingSafeEqual(got, want)
  } catch { return false }
}
export const newId = (n = 16) => crypto.randomBytes(n).toString('hex')

// token pendek untuk link: 16 byte acak (22 karakter). Datanya disimpan di server, jadi link tidak perlu memuat apa pun.
export const newToken = () => crypto.randomBytes(16).toString('base64url')
export const isShortToken = (t) => /^[A-Za-z0-9_-]{22}$/.test(String(t || ''))
// Bersihkan token dari link: buang awalan "number=", escape URL, spasi, tanda baca / karakter tak terlihat yang kadang ikut tersalin
// bersama link (WhatsApp, email, aplikasi catatan). Token asli hanya berisi A-Z a-z 0-9 _ -, jadi karakter lain pasti bukan bagian token.
export function normToken(t) {
  let v = String(t ?? '').slice(0, 2000)
  try { v = decodeURIComponent(v) } catch {}
  return v.replace(/^.*number=/, '').replace(/[^A-Za-z0-9_-]/g, '')
}
