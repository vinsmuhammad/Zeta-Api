// POST /api/email — kirim email lewat SMTP akun pengirim yang dikirim di body (tanpa environment variable).
// Body JSON:
//  { apikey, email, password, name, to, subject, text?, html?, replyTo?, host?, port?, secure? }
//   apikey   : apikey (config.js → apiKeys)
//   email    : alamat email PENGIRIM (juga username SMTP)
//   password : password SMTP / "App Password" akun pengirim
//   name     : nama pengirim yang tampil di inbox
//   to       : alamat tujuan   subject: judul   text / html: isi (salah satunya wajib)
//   host/port/secure: opsional, otomatis dari domain email (gmail, outlook, yahoo, zoho, icloud)
import nodemailer from 'nodemailer'
import { validApiKey } from '../lib/crypto.js'

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/
const PRESETS = {
  'gmail.com': ['smtp.gmail.com', 465], 'googlemail.com': ['smtp.gmail.com', 465],
  'outlook.com': ['smtp-mail.outlook.com', 587], 'hotmail.com': ['smtp-mail.outlook.com', 587], 'live.com': ['smtp-mail.outlook.com', 587],
  'yahoo.com': ['smtp.mail.yahoo.com', 465], 'zoho.com': ['smtp.zoho.com', 465], 'icloud.com': ['smtp.mail.me.com', 587]
}
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$)/i
const s = (v) => (v == null ? '' : String(v))

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  if (!validApiKey(s(b.apikey))) return res.status(401).json({ ok: false, error: 'Apikey salah' })

  const email = s(b.email).trim(), password = s(b.password), to = s(b.to).trim(), subject = s(b.subject).trim()
  const name = s(b.name ?? b.nama).replace(/[\r\n"<>]/g, '').trim().slice(0, 80)
  const text = s(b.text), html = s(b.html)
  if (!EMAIL_RE.test(email)) return res.status(400).json({ ok: false, error: 'email pengirim tidak valid' })
  if (!password) return res.status(400).json({ ok: false, error: 'password wajib diisi' })
  if (!EMAIL_RE.test(to) || to.length > 254) return res.status(400).json({ ok: false, error: 'Alamat tujuan (to) tidak valid' })
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) return res.status(400).json({ ok: false, error: 'Subject kosong / terlalu panjang' })
  if (!text && !html) return res.status(400).json({ ok: false, error: 'Isi email (text atau html) wajib diisi' })
  if (text.length > 20000 || html.length > 200000) return res.status(400).json({ ok: false, error: 'Isi email terlalu panjang' })

  const domain = email.split('@')[1].toLowerCase()
  const [ph, pp] = PRESETS[domain] || ['smtp.' + domain, 587]
  const host = s(b.host).trim() || ph
  const port = Number(b.port) || pp
  if (PRIVATE_HOST.test(host) || !/^[a-z0-9.-]+$/i.test(host)) return res.status(400).json({ ok: false, error: 'Host SMTP tidak valid' })
  const secure = b.secure == null ? port === 465 : !!b.secure

  const transporter = nodemailer.createTransport({
    host, port, secure,
    auth: { user: email, pass: domain.endsWith('gmail.com') ? password.replace(/\s+/g, '') : password }, // App Password Gmail sering ditulis berspasi
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000
  })
  try {
    const info = await transporter.sendMail({
      from: name ? { name, address: email } : email, to, subject,
      ...(b.replyTo && EMAIL_RE.test(s(b.replyTo)) ? { replyTo: s(b.replyTo) } : {}),
      ...(text ? { text } : {}), ...(html ? { html } : {})
    })
    return res.status(200).json({ ok: true, id: info.messageId })
  } catch (e) {
    console.error('[email] gagal:', e.code || '', e.message)
    const auth = e.code === 'EAUTH'
    return res.status(auth ? 401 : 502).json({ ok: false, error: auth ? 'Login SMTP ditolak (cek email / password / App Password)' : 'Gagal mengirim email', code: e.code || undefined })
  } finally { transporter.close() }
}
