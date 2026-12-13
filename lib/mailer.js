// Pengiriman email lewat SMTP (dipakai /api/email dan /api/verify). Akun pengirim dikirim di setiap permintaan (tanpa environment variable).
import nodemailer from 'nodemailer'

export const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/
const PRESETS = {
  'gmail.com': ['smtp.gmail.com', 465], 'googlemail.com': ['smtp.gmail.com', 465],
  'outlook.com': ['smtp-mail.outlook.com', 587], 'hotmail.com': ['smtp-mail.outlook.com', 587], 'live.com': ['smtp-mail.outlook.com', 587],
  'yahoo.com': ['smtp.mail.yahoo.com', 465], 'zoho.com': ['smtp.zoho.com', 465], 'icloud.com': ['smtp.mail.me.com', 587]
}
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$)/i
const s = (v) => (v == null ? '' : String(v))

/**
 * Cek akun pengirim & siapkan pengaturan SMTP. Mengembalikan { error } (pesan siap tampil) atau { smtp }.
 * b: { email, password, name, host?, port?, secure? }
 */
export function smtpConfig(b) {
  const email = s(b.email).trim(), password = s(b.password)
  if (!EMAIL_RE.test(email)) return { error: 'email pengirim tidak valid' }
  if (!password) return { error: 'password wajib diisi' }
  const domain = email.split('@')[1].toLowerCase()
  const [ph, pp] = PRESETS[domain] || ['smtp.' + domain, 587]
  const host = s(b.host).trim() || ph
  const port = Number(b.port) || pp
  if (PRIVATE_HOST.test(host) || !/^[a-z0-9.-]+$/i.test(host)) return { error: 'Host SMTP tidak valid' }
  const secure = b.secure == null ? port === 465 : !!b.secure
  const name = s(b.name ?? b.nama).replace(/[\r\n"<>]/g, '').trim().slice(0, 80)
  const fromEmail = EMAIL_RE.test(s(b.fromEmail).trim()) ? s(b.fromEmail).trim() : email // alamat pengirim yang tampil (beda dari login SMTP di Brevo dsb.)
  return { smtp: { email, fromEmail, name, host, port, secure, pass: domain.endsWith('gmail.com') ? password.replace(/\s+/g, '') : password } } // App Password Gmail sering ditulis berspasi
}

/** Kirim satu email. mail: { to, subject, text?, html?, replyTo? }. Mengembalikan { ok, id } atau { ok:false, status, error, code } */
export async function sendMail(smtp, mail) {
  const transporter = nodemailer.createTransport({
    host: smtp.host, port: smtp.port, secure: smtp.secure,
    auth: { user: smtp.email, pass: smtp.pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000
  })
  try {
    const info = await transporter.sendMail({
      from: smtp.name ? { name: smtp.name, address: smtp.fromEmail } : smtp.fromEmail, to: mail.to, subject: mail.subject,
      ...(mail.replyTo && EMAIL_RE.test(s(mail.replyTo)) ? { replyTo: s(mail.replyTo) } : {}),
      ...(mail.text ? { text: mail.text } : {}), ...(mail.html ? { html: mail.html } : {})
    })
    const accepted = (info.accepted || []).map(String), rejected = (info.rejected || []).map(String)
    console.log('[email] to=%s accepted=%j rejected=%j response=%s', mail.to, accepted, rejected, info.response || '')
    // SMTP "menerima" belum berarti sampai: tolak hanya kalau tujuan benar-benar ditolak server.
    if (!accepted.length) return { ok: false, status: 502, error: 'Server SMTP menolak alamat tujuan: ' + (rejected.join(', ') || mail.to), code: 'EREJECTED' }
    return { ok: true, id: info.messageId, accepted, rejected, response: String(info.response || '').slice(0, 200) }
  } catch (e) {
    console.error('[email] gagal:', e.code || '', e.message)
    const auth = e.code === 'EAUTH'
    return { ok: false, status: auth ? 401 : 502, error: auth ? 'Login SMTP ditolak (cek email / password / App Password)' : 'Gagal mengirim email', code: e.code || undefined }
  } finally { transporter.close() }
}
