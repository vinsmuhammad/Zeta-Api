import crypto from 'node:crypto'
import * as store from '../lib/store.js'
import { validApiKey } from '../lib/crypto.js'
import { startSession, getAccount, upsertAccount } from '../lib/webauth.js'
import { applyHeaders, browserOnly, limited, guarded } from '../lib/security.js'

const YEARS = 3650 * 86400
const sha = (v) => crypto.createHash('sha256').update(v).digest()
const b64 = (v) => Buffer.from(String(v || ''), 'base64url')
const rand = (n = 32) => crypto.randomBytes(n).toString('base64url')
const digits = (v) => String(v || '').replace(/\D/g, '')
const hashPw = (p) => { const s = crypto.randomBytes(16); return `s1$${s.toString('base64')}$${crypto.scryptSync(p, s, 32).toString('base64')}` }

export async function passkeyTicket(number, purpose) {
  const t = rand()
  await store.set('pkl:' + t, { number, purpose, proven: false }, 600)
  return t
}

function checkClient(b, type, challenge, origin) {
  const c = JSON.parse(b64(b.clientData).toString())
  const a = b64(b.authData)
  return c.type === type && c.challenge === challenge && c.origin === origin && a.length >= 37 &&
    a.subarray(0, 32).equals(sha(new URL(origin).hostname)) && (a[32] & 5) === 5
}

async function queue(item) {
  const list = (await store.get('pkout')) || []
  await store.set('pkout', [...list.filter((x) => x.number !== item.number), item], YEARS)
}

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  const out = (s, d) => res.status(s).json({ ok: s === 200, ...d })
  if (req.method !== 'POST') return out(405, { error: 'Gunakan POST.' })
  const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
  const origin = process.env.PASSKEY_ORIGIN || `https://${req.headers.host}`

  if (b.action === 'link' || b.action === 'pull' || b.action === 'done') {
    if (!validApiKey(b.apikey)) return out(401, { error: 'apikey salah' })
    if (b.action === 'pull') return out(200, { items: (await store.get('pkout')) || [] })
    if (b.action === 'done') {
      const list = (await store.get('pkout')) || []
      await store.set('pkout', list.filter((x) => !(b.ids || []).includes(x.id)), YEARS)
      return out(200, {})
    }
    const number = digits(b.number)
    if (number.length < 7) return out(400, { error: 'Nomor tidak valid.' })
    return out(200, { url: `${origin}/passkey.html#t=${await passkeyTicket(number, 'password')}` })
  }
  if (browserOnly(req, res) || (await limited(req, res, 'pk', 40, 600))) return

  const t = String(b.token || '')
  const link = await store.get('pkl:' + t)
  if (!link) return out(410, { error: 'Link kedaluwarsa. Ulangi dari awal.' })
  const userKey = 'pku:' + link.number
  const user = await store.get(userKey)
  const save = () => store.set('pkl:' + t, link, 600)
  const step = user && !link.proven ? 'verify' : !link.passkey && !user ? 'create' : link.purpose === 'password' ? 'password' : 'create'

  if (b.action === 'options') {
    link.challenge = rand()
    await save()
    return out(200, { step, number: link.number, needPassword: link.purpose === 'password', challenge: link.challenge, rpId: new URL(origin).hostname })
  }
  if (b.action === 'recover') {
    if ((await store.hit('pkr:' + link.number, 3600)) > 5) return out(429, { error: 'Terlalu banyak percobaan. Coba 1 jam lagi.' })
    const h = sha(String(b.code || '').trim().toLowerCase()).toString('hex')
    if (!user?.codes.includes(h)) return out(401, { error: 'Kode cadangan salah.' })
    await store.del(userKey) // passkey & kode lama hangus, lanjut buat yang baru
    return out(200, {})
  }

  const id = String(b.id || '').slice(0, 1400)
  const key = 'pkk:' + sha(id).toString('hex')
  const finish = async () => {
    const old = await getAccount(link.number)
    await store.del('pkl:' + t)
    if (old) await startSession(req, res, old)
  }

  if (b.action === 'assert') {
    const cred = await store.get(key)
    const ok = user && cred?.number === link.number && cred.gen === user.gen && checkClient(b, 'webauthn.get', link.challenge, origin) &&
      crypto.verify('sha256', Buffer.concat([b64(b.authData), sha(b64(b.clientData))]), { key: b64(cred.pub), format: 'der', type: 'spki' }, b64(b.signature))
    if (!ok) return out(401, { error: 'Passkey tidak cocok. Coba lagi atau pakai kode cadangan.' })
    link.proven = true
    link.challenge = ''
    if (link.purpose !== 'password') { await finish(); return out(200, { done: true }) }
    await save()
    return out(200, {})
  }

  const pw = typeof b.password === 'string' ? b.password : ''
  const needPw = link.purpose === 'password'
  if (needPw && (pw.length < 8 || pw.length > 128)) return out(400, { error: 'Password 8 sampai 128 karakter.' })

  const setPassword = async () => {
    const old = await getAccount(link.number)
    const item = { id: rand(8), number: link.number, email: old?.email || `${link.number}@wa.local`, pass: hashPw(pw) }
    await upsertAccount(item)
    await queue(item)
  }

  if (b.action === 'create') {
    const a = b64(b.authData)
    const len = a.length > 55 ? a.readUInt16BE(53) : 0
    if (step !== 'create' || !checkClient(b, 'webauthn.create', link.challenge, origin) || !(a[32] & 64) ||
      a.subarray(55, 55 + len).toString('base64url') !== id || ![-7, -257].includes(b.alg)) return out(400, { error: 'Passkey ditolak. Coba lagi.' })
    crypto.createPublicKey({ key: b64(b.publicKey), format: 'der', type: 'spki' })
    const gen = rand(8)
    const codes = Array.from({ length: 8 }, () => crypto.randomBytes(8).toString('hex'))
    await store.set(key, { number: link.number, pub: b.publicKey, gen }, YEARS)
    await store.set(userKey, { gen, codes: codes.map((c) => sha(c).toString('hex')) }, YEARS)
    if (needPw) await setPassword()
    await finish()
    return out(200, { done: true, codes })
  }
  if (b.action === 'password' && step === 'password') {
    await setPassword()
    await finish()
    return out(200, { done: true })
  }
  return out(400, { error: 'action tidak dikenal' })
}

export default guarded('passkey', handler)
