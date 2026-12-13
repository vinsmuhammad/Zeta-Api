// Email verifikasi akun. Murni tabel + CSS inline supaya tampil sama di Gmail (web & aplikasi), Outlook, Yahoo, dan mode gelap.
// Tanpa gambar eksternal / font eksternal (sering diblokir) dan dengan versi teks biasa sebagai cadangan.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export const maskNumber = (n) => { n = String(n); return n.length > 7 ? `+${n.slice(0, 2)} ${n.slice(2, 5)}-••••-${n.slice(-3)}` : '••••' }
export const maskEmail = (e) => { const [u = '', d = ''] = String(e).split('@'); return `${u.slice(0, 2)}${'•'.repeat(Math.max(2, Math.min(6, u.length - 2)))}@${d}` }

export function buildVerifyMail({ link, number, name, botName, minutes }) {
  const bot = esc(botName || 'Bot WhatsApp')
  const who = esc(name || 'Pengguna')
  const num = esc(maskNumber(number))
  const href = esc(link)
  const subject = `Verifikasi akun ${botName || 'Bot WhatsApp'} kamu`
  const pre = `Tekan tombol untuk memverifikasi akun ${maskNumber(number)} dan membuat password. Berlaku ${minutes} menit.`

  const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
  const point = (title, body) => `
    <tr><td valign="top" style="padding:0 0 14px 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
        <td width="26" valign="top" style="padding:2px 12px 0 0;"><div style="width:20px;height:20px;border-radius:10px;background:#16a34a;color:#ffffff;font:700 12px/20px ${FONT};text-align:center;">&#10003;</div></td>
        <td valign="top" style="font:400 14px/1.6 ${FONT};color:#3f3f46;"><b style="color:#18181b;">${title}</b><br>${body}</td>
      </tr></table>
    </td></tr>`

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f1f1f3;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f1f1f3;font-size:1px;line-height:1px;">${esc(pre)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#f1f1f3" style="background:#f1f1f3;"><tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:100%;max-width:560px;">
    <tr><td style="background:#0b0b0c;border-radius:16px 16px 0 0;padding:26px 32px;" bgcolor="#0b0b0c">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="40" height="40" align="center" valign="middle" bgcolor="#ffffff" style="width:40px;height:40px;border-radius:12px;background:#ffffff;font:900 20px/40px ${FONT};color:#0b0b0c;">${esc([...(botName || 'Z')][0].toUpperCase())}</td>
        <td style="padding-left:12px;font:700 17px/1.2 ${FONT};color:#ffffff;">${bot}</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#ffffff;padding:34px 32px 8px 32px;" bgcolor="#ffffff">
      <div style="font:700 11px/1 ${FONT};letter-spacing:2px;text-transform:uppercase;color:#71717a;">Verifikasi akun</div>
      <h1 style="margin:12px 0 0 0;font:800 26px/1.25 ${FONT};color:#18181b;">Satu langkah lagi, ${who}</h1>
      <p style="margin:14px 0 0 0;font:400 15px/1.65 ${FONT};color:#3f3f46;">Ada permintaan verifikasi untuk akun WhatsApp <b style="color:#18181b;">${num}</b> memakai email ini. Tekan tombol di bawah untuk melanjutkan, lalu buat password akunmu.</p>
    </td></tr>
    <tr><td align="center" style="background:#ffffff;padding:26px 32px 10px 32px;" bgcolor="#ffffff">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" bgcolor="#0b0b0c" style="border-radius:12px;background:#0b0b0c;">
          <a href="${href}" target="_blank" style="display:inline-block;padding:15px 38px;font:700 16px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:12px;">Verifikasi akun &rarr;</a>
        </td>
      </tr></table>
      <p style="margin:14px 0 0 0;font:400 13px/1.5 ${FONT};color:#71717a;">Link berlaku <b>${esc(minutes)} menit</b> dan hanya bisa dipakai sekali.</p>
    </td></tr>
    <tr><td style="background:#ffffff;padding:18px 32px 8px 32px;" bgcolor="#ffffff">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#f6f6f7" style="background:#f6f6f7;border:1px solid #e4e4e7;border-radius:12px;"><tr><td style="padding:20px 20px 6px 20px;">
        <div style="font:700 14px/1.3 ${FONT};color:#18181b;padding-bottom:14px;">Kenapa harus verifikasi email?</div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          ${point('Hanya untuk verifikasi &amp; menyimpan kemajuan', 'Email dipakai untuk memastikan akunmu asli dan menyimpan kemajuanmu (level, saldo, profil) supaya tidak terhapus.')}
          ${point('Password Google / email-mu tidak diminta', 'Kami tidak akan pernah meminta password akun Google atau email-mu. Yang kamu buat nanti hanya password akun bot, terpisah dari email.')}
          ${point('Untuk keamanan fitur ke depan', 'Password akun dipakai untuk membuka pengaturan profil serta desain welcome / bye, dan fitur keamanan lain yang akan hadir.')}
        </table>
      </td></tr></table>
    </td></tr>
    <tr><td style="background:#ffffff;padding:14px 32px 30px 32px;border-radius:0 0 16px 16px;" bgcolor="#ffffff">
      <p style="margin:0;font:400 13px/1.6 ${FONT};color:#71717a;">Tombol tidak berfungsi? Salin link ini ke browser:<br><a href="${href}" target="_blank" style="color:#2563eb;word-break:break-all;">${href}</a></p>
      <p style="margin:16px 0 0 0;padding-top:16px;border-top:1px solid #e4e4e7;font:400 13px/1.6 ${FONT};color:#71717a;">Bukan kamu yang meminta? Abaikan saja email ini, tidak ada yang berubah pada akunmu.</p>
    </td></tr>
    <tr><td align="center" style="padding:18px 12px 0 12px;font:400 12px/1.6 ${FONT};color:#a1a1aa;">Email otomatis dari ${bot}. Mohon tidak membalas email ini.</td></tr>
  </table>
</td></tr></table>
</body></html>`

  const text = [
    `Halo ${name || 'Pengguna'},`, '',
    `Ada permintaan verifikasi untuk akun WhatsApp ${maskNumber(number)} memakai email ini.`,
    'Buka link berikut untuk melanjutkan dan membuat password akun:', '', link, '',
    `Link berlaku ${minutes} menit dan hanya bisa dipakai sekali.`, '',
    'Kenapa harus verifikasi email?',
    '- Hanya untuk verifikasi akun dan menyimpan kemajuan akunmu (level, saldo, profil).',
    '- Kami TIDAK akan meminta password Google / email-mu. Yang dibuat hanya password akun bot, terpisah dari email.',
    '- Password akun dipakai untuk fitur keamanan ke depan, termasuk pengaturan profil dan desain welcome / bye.', '',
    'Bukan kamu? Abaikan email ini, tidak ada yang berubah pada akunmu.', '', `— ${botName || 'Bot WhatsApp'}`
  ].join('\n')
  return { subject, html, text }
}
