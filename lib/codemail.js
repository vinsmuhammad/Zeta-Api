// Email kode verifikasi login (login dari perangkat kedua). Tabel + CSS inline, tanpa gambar / font eksternal, dengan versi teks cadangan.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

export function deviceLabel(ua = '') {
  const u = String(ua)
  const br = /Edg\//.test(u) ? 'Edge' : /OPR\/|Opera/.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser'
  const os = /Android/.test(u) ? 'Android' : /iPhone|iPad|iOS/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : 'perangkat lain'
  return `${br} di ${os}`
}

export function buildCodeMail({ code, botName, minutes, device, ip, maskedNumber }) {
  const bot = esc(botName || 'Bot WhatsApp')
  const subject = `Kode login ${botName || 'Bot WhatsApp'}: ${code}`
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f1f1f3;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#f1f1f3"><tr><td align="center" style="padding:28px 12px;">
 <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="520" style="width:100%;max-width:520px;">
  <tr><td bgcolor="#0b0b0c" style="background:#0b0b0c;border-radius:16px 16px 0 0;padding:22px 30px;font:700 17px/1.2 ${FONT};color:#ffffff;">${bot}</td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 30px 8px 30px;">
   <div style="font:700 11px/1 ${FONT};letter-spacing:2px;text-transform:uppercase;color:#71717a;">Verifikasi login</div>
   <h1 style="margin:12px 0 0 0;font:800 24px/1.25 ${FONT};color:#18181b;">Ada login baru di akunmu</h1>
   <p style="margin:12px 0 0 0;font:400 15px/1.65 ${FONT};color:#3f3f46;">Akun <b>${esc(maskedNumber)}</b> sedang dibuka dari perangkat lain. Masukkan kode ini di halaman login untuk melanjutkan.</p>
  </td></tr>
  <tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;padding:20px 30px 6px 30px;">
   <div style="display:inline-block;background:#f6f6f7;border:1px solid #e4e4e7;border-radius:12px;padding:16px 26px;font:800 34px/1 'Courier New',monospace;letter-spacing:10px;color:#18181b;">${esc(code)}</div>
   <p style="margin:12px 0 0 0;font:400 13px/1.5 ${FONT};color:#71717a;">Berlaku <b>${esc(minutes)} menit</b> dan hanya bisa dipakai sekali.</p>
  </td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:16px 30px 28px 30px;border-radius:0 0 16px 16px;">
   <p style="margin:0;font:400 13px/1.6 ${FONT};color:#3f3f46;">Perangkat: <b>${esc(device)}</b><br>Alamat IP: <b>${esc(ip)}</b></p>
   <p style="margin:14px 0 0 0;padding-top:14px;border-top:1px solid #e4e4e7;font:400 13px/1.6 ${FONT};color:#71717a;">Kalau kode ini dipakai, perangkat lain yang sedang login otomatis keluar. <b>Bukan kamu?</b> Abaikan email ini lalu segera ketik <b>.changepassword</b> di bot untuk mengganti password. Jangan berikan kode ini ke siapa pun.</p>
  </td></tr>
 </table></td></tr></table></body></html>`
  const text = [`Kode login ${botName || 'Bot WhatsApp'}: ${code}`, '', `Akun ${maskedNumber} sedang dibuka dari perangkat lain (${device}, IP ${ip}).`, `Kode berlaku ${minutes} menit dan hanya bisa dipakai sekali.`, '', 'Kalau kode ini dipakai, perangkat lain yang sedang login otomatis keluar.', 'Bukan kamu? Abaikan email ini lalu segera ketik .changepassword di bot. Jangan berikan kode ini ke siapa pun.'].join('\n')
  return { subject, html, text }
}
