// Menjalankan email-api tanpa Vercel (VPS / panel / komputer sendiri):  node server.js   (port dari PORT, bawaan 3000)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyHeaders, auditConfig, limited, clientIp } from './lib/security.js'
import { trimCookies } from './lib/webauth.js'
import config from './config.js'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const PUB = path.join(ROOT, 'public')
// hanya jenis file ini yang pernah dikirim ke browser (selain itu 404): tidak ada .map, .json, .env, dll
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const API = { '/api/asset': () => import('./api/asset.js'), '/api/toko': () => import('./api/toko.js'), '/api/game': () => import('./api/game.js'), '/api/session': () => import('./api/session.js'), '/api/editor': () => import('./api/editor.js'), '/api/verify': () => import('./api/verify.js'), '/api/passkey': () => import('./api/passkey.js'), '/api/account': () => import('./api/account.js'), '/api/chess': () => import('./api/chess.js'), '/api/ulartangga': () => import('./api/ulartangga.js') }
const HIDDEN = /^\/setting\/(common|cardrender)\.js$/ // sudah digabung ke bundel; salinan lama tidak boleh dilayani
const MAX_BODY = { '/api/toko': 512 * 1024, '/api/asset': 4096, '/api/editor': 4.5 * 1048576, '/api/session': 4.5 * 1048576, '/api/email': 512 * 1024, '/api/verify': 64 * 1024, '/api/account': 256 * 1024, '/api/chess': 512 * 1024, '/api/ulartangga': 512 * 1024, '/api/game': 512 * 1024 }

auditConfig()

// batas header Node bawaan 16 KB (di atasnya langsung 431 sebelum kode jalan). Dinaikkan supaya cookie menumpuk tetap sampai ke trimCookies() dan dibersihkan.
const server = http.createServer({ maxHeaderSize: (Number(config.maxHeaderKB) || 64) * 1024 }, async (req, res) => {
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (o) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)) }
  applyHeaders(res)
  trimCookies(req, res) // cookie menumpuk (penyebab HTTP 431) dibersihkan di sini
  try {
    let url
    try { url = new URL(req.url, 'http://x') } catch { return res.status(400).end() }
    if (await limited(req, res, 'srv', 2400, 60)) return

    if (API[url.pathname]) {
      // /api/editor dipanggil browser dengan GET (a=data, a=image) dan POST (info, login, upload, save); endpoint lain hanya POST
      const allowed = url.pathname === '/api/editor' || url.pathname === '/api/account' || url.pathname === '/api/chess' || url.pathname === '/api/ulartangga' || url.pathname === '/api/game' || url.pathname === '/api/toko' ? ['GET', 'POST'] : ['POST']
      if (!allowed.includes(req.method)) { res.setHeader('Allow', allowed.join(', ')); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
      const max = MAX_BODY[url.pathname]
      const chunks = []; let size = 0
      if (req.method === 'POST') for await (const c of req) { size += c.length; if (size > max) { res.statusCode = 413; return res.end() } chunks.push(c) }
      try { req.body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {} } catch { req.body = {} }
      req.query = Object.fromEntries(url.searchParams)
      return (await API[url.pathname]()).default(req, res)
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return res.status(405).end() }
    let p
    try { p = decodeURIComponent(url.pathname) } catch { return res.status(400).end() }
    if (/^\/verify\//.test(p)) p = '/verify.html'
    if (/^\/setting-(profile|welcome)\//.test(p)) p = '/' + p.split('/')[1] + '.html'
    if (/^\/catur\//.test(p)) p = '/catur.html'
    if (/^\/uno\//.test(p)) p = '/uno.html'
    if (/^\/ulartangga\//.test(p)) p = '/ulartangga.html'
    if (/^\/monopoli\//.test(p)) p = '/monopoli.html'
    if (/^\/biliard\//.test(p)) p = '/biliard.html'
    if (/^\/ludo\//.test(p)) p = '/ludo.html'
    if (/^\/football(\/|$)/.test(p)) p = '/football.html'
    if (/^\/store\/?$/.test(p)) p = '/store.html'
    if (p === '/') p = '/index.html' // dashboard
    if (p.includes('\0') || p.split('/').some((x) => x.startsWith('.')) || HIDDEN.test(p)) { res.statusCode = 404; return res.end('Not found') }
    const f = path.join(PUB, path.normalize(p))
    const type = MIME[path.extname(f).toLowerCase()]
    if (!type || !f.startsWith(PUB + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('Not found') }
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', type.startsWith('text/html') ? 'no-store' : 'public, max-age=3600')
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(f).pipe(res)
  } catch (e) {
    console.error('[server]', clientIp(req), e?.message || e)
    if (res.headersSent) return void res.end()
    // API → JSON (browser membaca JSON); halaman biasa → teks
    if (String(req.url || '').startsWith('/api/')) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.statusCode = 500; return res.end(JSON.stringify({ ok: false, code: 'SERVER', error: 'Server sedang bermasalah. Coba lagi nanti.' })) }
    res.statusCode = 500; res.end('error')
  }
})
server.requestTimeout = 30_000 // anti slowloris: seluruh request harus selesai dalam 30 dtk
server.headersTimeout = 15_000
server.listen(Number(process.env.PORT) || 3000, () => console.log('email-api berjalan di port', process.env.PORT || 3000))
