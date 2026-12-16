// POST /api/email — kirim email lewat SMTP akun pengirim yang dikirim di body (tanpa environment variable).
// Body JSON:
//  { apikey, email, password, name, to, subject, text?, html?, replyTo?, host?, port?, secure? }
//   apikey   : apikey (config.js → apiKeys)
//   email    : alamat email PENGIRIM (juga username SMTP) — boleh kosong kalau `smtp` sudah diisi di config.js
//   password : password SMTP / "App Password" akun pengirim — boleh kosong kalau `smtp` sudah diisi di config.js
//   name     : nama pengirim yang tampil di inbox
//   to       : alamat tujuan   subject: judul   text / html: isi (salah satunya wajib)
//   host/port/secure: opsional, otomatis dari domain email (gmail, outlook, yahoo, zoho, icloud)
import { validApiKey } from '../lib/crypto.js'
import { applyHeaders, limited, guarded } from '../lib/security.js'
import { EMAIL_RE, smtpConfig, sendMail } from '../lib/mailer.js'

const s = (v) => (v == null ? '' : String(v))

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  if (await limited(req, res, 'em', 60, 60)) return
  if (!validApiKey(s(b.apikey))) { await limited(req, res, 'em-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }

  const to = s(b.to).trim(), subject = s(b.subject).trim()
  const text = s(b.text), html = s(b.html)
  const c = smtpConfig(b)
  if (c.error) return res.status(400).json({ ok: false, error: c.error })
  if (!EMAIL_RE.test(to) || to.length > 254) return res.status(400).json({ ok: false, error: 'Alamat tujuan (to) tidak valid' })
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) return res.status(400).json({ ok: false, error: 'Subject kosong / terlalu panjang' })
  if (!text && !html) return res.status(400).json({ ok: false, error: 'Isi email (text atau html) wajib diisi' })
  if (text.length > 20000 || html.length > 200000) return res.status(400).json({ ok: false, error: 'Isi email terlalu panjang' })

  const r = await sendMail(c.smtp, { to, subject, text, html, replyTo: b.replyTo })
  if (r.ok) return res.status(200).json({ ok: true, id: r.id })
  return res.status(r.status).json({ ok: false, error: r.error, code: r.code })
}

export default guarded('email', handler)
