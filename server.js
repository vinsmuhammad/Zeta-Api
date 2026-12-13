// Menjalankan email-api tanpa Vercel (VPS / panel / komputer sendiri):  node server.js   (port dari PORT, bawaan 3000)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const PUB = path.join(ROOT, 'public')
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.json': 'application/json' }
const API = { '/api/email': () => import('./api/email.js'), '/api/session': () => import('./api/session.js'), '/api/editor': () => import('./api/editor.js'), '/api/verify': () => import('./api/verify.js') }

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  res.status = (c) => { res.statusCode = c; return res }
  res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)) }
  try {
    if (API[url.pathname]) {
      const chunks = []; let size = 0
      for await (const c of req) { size += c.length; if (size > 4.5 * 1048576) { res.statusCode = 413; return res.end() } chunks.push(c) }
      try { req.body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {} } catch { req.body = {} }
      req.query = Object.fromEntries(url.searchParams)
      return (await API[url.pathname]()).default(req, res)
    }
    let p = url.pathname
    if (/^\/verify\//.test(p)) p = '/verify.html'
    if (/^\/setting-(profile|welcome)\//.test(p)) p = '/' + p.split('/')[1] + '.html'
    if (p === '/') { res.statusCode = 404; return res.end('email-api') }
    const f = path.join(PUB, path.normalize(decodeURIComponent(p)))
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('Not found') }
    res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream')
    res.setHeader('Referrer-Policy', 'no-referrer')
    fs.createReadStream(f).pipe(res)
  } catch (e) { console.error(e); res.statusCode = 500; res.end('error') }
}).listen(Number(process.env.PORT) || 3000, () => console.log('email-api berjalan di port', process.env.PORT || 3000))
