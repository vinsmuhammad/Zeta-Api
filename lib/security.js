// Lapisan keamanan website: header, pembatas laju, penjaga endpoint browser, pesan error aman.
// CATATAN JUJUR: apa pun yang dikirim ke browser (HTML / JS / CSS) selalu bisa dilihat pemakainya; "anti inspect" hanya memperlambat pemakai awam.
// Perlindungan sebenarnya ada di SERVER: password di-hash (scrypt), data sesi dienkripsi, semua keputusan & validasi dilakukan di server, bukan di browser.
import config from '../config.js'
import * as store from './store.js'
import { trimCookies } from './webauth.js'

const sec = () => config.security || {}

// IP asli klien. Header proxy (x-forwarded-for dst.) MUDAH DIPALSUKAN kalau server dibuka langsung ke internet, dan itu bisa dipakai
// untuk menembus pembatas laju / kunci percobaan login. Jadi header hanya dipercaya di Vercel atau kalau config.trustProxy diisi.
//   trustProxy: false (bawaan di VPS tanpa proxy) | true (nginx / proxy sendiri: dipakai entri TERAKHIR x-forwarded-for) | 'cloudflare'
export const clientIp = (req) => {
  const h = req.headers || {}
  const sock = String(req.socket?.remoteAddress || 'unknown')
  const last = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean).pop() || ''
  let ip = ''
  if (process.env.VERCEL) ip = String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || '').split(',')[0].trim() || last(h['x-forwarded-for'])
  else if (config.trustProxy === 'cloudflare') ip = String(h['cf-connecting-ip'] || '').trim()
  else if (config.trustProxy) ip = last(h['x-forwarded-for']) || String(h['x-real-ip'] || '').trim()
  return (ip || sock).replace(/[^0-9a-fA-F:.]/g, '').slice(0, 45) || 'unknown'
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
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Origin-Agent-Cluster': '?1'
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

/** POST dari browser bisa mengirim JSON lewat header X-Zeta-Body (lihat src/setting/account.js) */
function bacaBodyHeader(req) {
  const x = req.method === 'POST' && req.headers?.['x-zeta-body']
  if (!x) return
  let value = {}
  try { value = JSON.parse(Buffer.from(String(x), 'base64url').toString()) } catch {}
  Object.defineProperty(req, 'body', { value, writable: true, configurable: true, enumerable: true })
}

/**
 * Bungkus handler API supaya SELALU membalas JSON, apa pun yang terjadi (exception di mana saja, termasuk di luar try/catch handler).
 * Tanpa ini, error yang lolos membuat Vercel / Node membalas teks biasa ("error", "FUNCTION_INVOCATION_FAILED"), dan browser
 * menampilkannya sebagai \"Respons server tidak valid\".
 */
export const guarded = (tag, handler) => async (req, res) => {
  try { bacaBodyHeader(req); trimCookies(req, res); return await handler(req, res) } catch (e) {
    console.error(`[${tag}]`, e?.message || e)
    try {
      if (!res.headersSent) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.statusCode = 500; res.end(JSON.stringify({ ok: false, code: 'SERVER', error: 'Server sedang bermasalah. Coba lagi nanti.' })) }
      else if (!res.writableEnded) res.end()
    } catch {}
  }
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
  if (!process.env.VERCEL && !config.trustProxy) warn.push('trustProxy mati: kalau website ada di belakang nginx / Cloudflare, isi trustProxy (true / \'cloudflare\') supaya pembatas laju memakai IP asli pengunjung')
  for (const w of warn) console.warn('[security] ⚠', w)
  return warn
}

/** diagnosa 431: ukuran (bukan isi) tiap header permintaan yang benar-benar sampai ke server, dipakai halaman /diag.html */
export function diagInfo(req) {
  const raw = req.rawHeaders || []
  let total = 0
  const list = []
  for (let i = 0; i + 1 < raw.length; i += 2) { const n = String(raw[i]).toLowerCase(), len = String(raw[i + 1]).length; total += n.length + len + 4; list.push({ n, len }) }
  list.sort((a, b) => b.len - a.len)
  const cookies = String(req.headers?.cookie || '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf('='); return { n: (i > 0 ? x.slice(0, i) : x).slice(0, 40), len: x.length } }).sort((a, b) => b.len - a.len)
  return { ok: true, method: req.method, host: String(req.headers?.host || '').slice(0, 80), total, count: list.length, biggest: list.slice(0, 8), cookieCount: cookies.length, cookies: cookies.slice(0, 10) }
}
