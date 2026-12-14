// Lapisan keamanan website: header, pembatas laju, penjaga endpoint browser, pesan error aman.
// CATATAN JUJUR: apa pun yang dikirim ke browser (HTML / JS / CSS) selalu bisa dilihat pemakainya; "anti inspect" hanya memperlambat pemakai awam.
// Perlindungan sebenarnya ada di SERVER: password di-hash (scrypt), data sesi dienkripsi, semua keputusan & validasi dilakukan di server, bukan di browser.
import config from '../config.js'
import * as store from './store.js'

const sec = () => config.security || {}

export const clientIp = (req) => {
  const h = req.headers || {}
  const ip = String(h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || 'unknown').trim()
  return ip.slice(0, 64)
}

export const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; worker-src 'none'; manifest-src 'none'"
export const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains'
}
export const applyHeaders = (res) => { for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v) }

const deny = (res, status, error) => { res.status(status).json({ ok: false, error }); return true }

/** pembatas laju per IP. Kembalikan true kalau diblokir (respons sudah dikirim). */
export async function limited(req, res, bucket, max, windowSec) {
  if (sec().rateLimit === false) return false
  let n = 0
  try { n = await store.hit(`${bucket}:${clientIp(req)}`, windowSec) } catch { return false } // penyimpanan error → jangan menolak semua orang
  if (n > max) { res.setHeader('Retry-After', String(windowSec)); return deny(res, 429, 'Terlalu banyak permintaan. Coba lagi beberapa saat lagi.') }
  return false
}

const TOOL_UA = /(curl|wget|httpie|python|aiohttp|go-http|okhttp|java\/|libwww|postman|insomnia|burp|sqlmap|nikto|nmap|masscan|zgrab|ffuf|gobuster|dirbuster|wfuzz|httrack|scrapy|axios|node-fetch|undici|got\(|headlesschrome|phantomjs|selenium|puppeteer|playwright|powershell|restsharp|apache-httpclient|scanner|crawler|spider|bot\b)/i

/**
 * Penjaga endpoint yang hanya boleh dipanggil dari halaman website sendiri (/api/editor, /api/verify?a=info|submit).
 * Menolak: alat HTTP umum (User-Agent), permintaan lintas-situs, dan permintaan tanpa penanda halaman. Bot WhatsApp TIDAK lewat sini (memakai apikey).
 * Ini lapisan penghambat (penanda bisa dipalsukan oleh orang yang paham); pengaman utamanya tetap password, pembatas laju & validasi server.
 * Kembalikan true kalau diblokir.
 */
export function browserOnly(req, res) {
  const h = req.headers || {}
  if (sec().blockTools !== false) {
    const ua = String(h['user-agent'] || '')
    if (ua.length < 12 || TOOL_UA.test(ua)) return deny(res, 403, 'Akses ditolak.')
  }
  if (sec().browserOnlyPages === false) return false
  const site = String(h['sec-fetch-site'] || '')
  if (site && site !== 'same-origin') return deny(res, 403, 'Akses ditolak.')
  const host = String(h['x-forwarded-host'] || h.host || '').split(',')[0].trim().toLowerCase()
  const origin = String(h.origin || '')
  if (origin) { try { if (new URL(origin).host.toLowerCase() !== host) return deny(res, 403, 'Akses ditolak.') } catch { return deny(res, 403, 'Akses ditolak.') } }
  if (h['x-zeta-client'] !== '1') return deny(res, 403, 'Akses ditolak.')
  return false
}

/** log detail di server, kirim pesan umum ke klien (jangan bocorkan e.message / path / nama paket) */
export function fail(res, tag, e, status = 500) {
  console.error(`[${tag}]`, e?.message || e)
  return res.status(status).json({ ok: false, error: 'Server sedang bermasalah. Coba lagi nanti.' })
}

/** peringatan konfigurasi lemah saat server menyala */
export function auditConfig() {
  const warn = []
  const k = String(config.apiKeys?.[0] || '')
  if (!k || /GANTI/i.test(k) || k.length < 24) warn.push('apiKeys masih bawaan / terlalu pendek (pakai acak >= 32 karakter)')
  if (!config.secret || String(config.secret).length < 24) warn.push('secret belum diisi / terlalu pendek (isi acak >= 32 karakter di config.js)')
  if (process.env.VERCEL && !(config.store?.url && config.store?.token)) warn.push('Vercel tanpa Upstash: sesi tidak akan bertahan')
  for (const w of warn) console.warn('[security] ⚠', w)
  return warn
}
