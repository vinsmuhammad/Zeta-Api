// /api/verify — verifikasi akun lewat email.
//  BOT (body.apikey):
//   create : { action:'create', number, name, to, email, password, from?, botName?, host?, port?, secure? }
//            → membuat link verifikasi & mengirimnya ke email `to` lewat SMTP akun pengirim (email / password). → { ok, vid, expires }
//   result : { action:'result', vid } → { ok, status:'pending'|'done'|'expired', result?:{ number, email, pass } }   (pass = hash "s1$...")
//   close  : { action:'close', vid }  → hapus catatan (hash password ikut terhapus)
//  BROWSER (?a=...; body.token dari link di email):
//   info   : { token }                → { ok, number, email(disamarkan), minutes, status }
//   submit : { token, password, password2 } → { ok }
import crypto from 'node:crypto'
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, open, newToken, isShortToken } from '../lib/crypto.js'
import { EMAIL_RE, smtpConfig, sendMail } from '../lib/mailer.js'
import { buildVerifyMail, maskEmail } from '../lib/verifymail.js'

export const MIN_PASSWORD = 6
export const MAX_PASSWORD = 64
const s = (v, n = 200) => [...String(v ?? '')].slice(0, n).join('')
const baseUrl = (req) => {
  if (config.baseUrl) return config.baseUrl.replace(/\/+$/, '')
  const host = req.headers['x-forwarded-host'] || req.headers.host || ''
  const proto = req.headers['x-forwarded-proto'] || (/^localhost|^127\./.test(host) ? 'http' : 'https')
  return `${String(proto).split(',')[0]}://${host}`
}
// hash password format "s1$<salt b64>$<hash b64>" — sama dengan database.js bot & lib/crypto.js (checkPassword)
const hashPassword = (pw) => { const salt = crypto.randomBytes(16); return `s1$${salt.toString('base64')}$${crypto.scryptSync(String(pw), salt, 32).toString('base64')}` }
const minutes = () => config.verifyMinutes || 30

export function checkNewPassword(pw, pw2, number) {
  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD || pw.length > MAX_PASSWORD) return `Password harus ${MIN_PASSWORD}-${MAX_PASSWORD} karakter.`
  if (/\s/.test(pw)) return 'Password tidak boleh memakai spasi.'
  if (pw.toLowerCase() === 'nopassword' || pw === number || pw === '+' + number) return 'Password terlalu mudah ditebak, pilih yang lain.'
  if (pw !== pw2) return 'Ulangi password tidak sama.'
  return ''
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  const a = String(req.query?.a || '')
  try {
    if (a === 'info' || a === 'submit') return await browser(a, b, res)
    if (!validApiKey(String(b.apikey || ''))) return res.status(401).json({ ok: false, error: 'Apikey salah' })
    if (b.action === 'create') return await create(req, res, b)
    const rec = await store.get('vf:' + s(b.vid, 40))
    if (b.action === 'result') {
      if (!rec || (rec.status === 'pending' && Date.now() > rec.expires)) return res.status(200).json({ ok: true, status: 'expired' })
      if (rec.status === 'done') return res.status(200).json({ ok: true, status: 'done', result: { number: rec.number, email: rec.email, pass: rec.pass } })
      return res.status(200).json({ ok: true, status: 'pending' })
    }
    if (b.action === 'close') { if (rec) await clear(rec); return res.status(200).json({ ok: true }) }
    return res.status(400).json({ ok: false, error: 'action tidak dikenal' })
  } catch (e) {
    console.error('[verify]', e.message)
    return res.status(500).json({ ok: false, error: 'Server bermasalah: ' + e.message })
  }
}

async function clear(rec) {
  await store.del('vf:' + rec.vid)
  if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
}

async function create(req, res, b) {
  const number = String(b.number || '').replace(/\D/g, '')
  const to = s(b.to, 254).trim().toLowerCase()
  if (number.length < 6) return res.status(400).json({ ok: false, error: 'number tidak valid' })
  if (!EMAIL_RE.test(to)) return res.status(400).json({ ok: false, error: 'Alamat email tujuan tidak valid' })
  const c = smtpConfig({ ...b, name: b.from ?? b.botName })
  if (c.error) return res.status(400).json({ ok: false, error: c.error })
  // cegah spam: satu permintaan per nomor tiap 60 detik
  if (await store.get('vfc:' + number)) return res.status(429).json({ ok: false, error: 'Tunggu sebentar sebelum meminta link verifikasi lagi.' })
  await store.set('vfc:' + number, 1, 60)

  const vid = newToken(), ttl = minutes() * 60
  const rec = { vid, number, email: to, name: s(b.name, 60), status: 'pending', created: Date.now(), expires: Date.now() + ttl * 1000, pass: '' }
  const old = await store.get('vfn:' + number) // link lama untuk nomor ini dimatikan
  if (old) await store.del('vf:' + old)
  await store.set('vf:' + vid, rec, ttl + 600)
  await store.set('vfn:' + number, vid, ttl + 600)

  const link = `${baseUrl(req)}/verify/${vid}`
  const mail = buildVerifyMail({ link, number, name: rec.name, botName: s(b.botName || b.from, 40), minutes: minutes() })
  const r = await sendMail(c.smtp, { to, ...mail })
  if (!r.ok) { await clear(rec); return res.status(r.status).json({ ok: false, error: r.error, code: r.code }) }
  return res.status(200).json({ ok: true, vid, expires: rec.expires, smtp: { from: c.smtp.fromEmail, to: r.accepted, response: r.response, id: r.id } })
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
  if (!rec || Date.now() > rec.expires) return res.status(404).json({ ok: false, error: 'Link tidak valid atau sudah kedaluwarsa. Ketik .verify <email> di bot untuk meminta link baru.' })
  if (rec.status === 'done') return res.status(410).json({ ok: false, status: 'done', error: 'Link ini sudah dipakai. Akunmu sudah diverifikasi.' })
  if (a === 'info') return res.status(200).json({ ok: true, number: rec.number, email: maskEmail(rec.email), name: rec.name, minutes: Math.max(1, Math.ceil((rec.expires - Date.now()) / 60000)), min: MIN_PASSWORD, max: MAX_PASSWORD })
  const err = checkNewPassword(b.password, b.password2, rec.number)
  if (err) return res.status(400).json({ ok: false, error: err })
  rec.pass = hashPassword(b.password)
  rec.status = 'done'
  rec.doneAt = Date.now()
  await store.set('vf:' + rec.vid, rec, 6 * 3600) // menunggu bot mengambil hasilnya
  if ((await store.get('vfn:' + rec.number)) === rec.vid) await store.del('vfn:' + rec.number)
  return res.status(200).json({ ok: true })
}
