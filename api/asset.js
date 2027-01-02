import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validApiKey } from '../lib/crypto.js'
import { applyHeaders, limited, guarded } from '../lib/security.js'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bot-assets')
const ALLOWED = /^(data\/[\w-]+\.json|song\/[\w-]+\.mp3|jkt48\/[\w-]+\.jpg)$/

async function handler(req, res) {
  applyHeaders(res)
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })
  const b = req.body || {}
  if (await limited(req, res, 'as', 600, 60)) return
  if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'as-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
  const file = String(b.file || '')
  if (!ALLOWED.test(file) || !fs.existsSync(path.join(ROOT, file))) return res.status(404).json({ ok: false, error: 'Aset tidak ada' })
  res.setHeader('Content-Type', 'application/octet-stream')
  res.end(fs.readFileSync(path.join(ROOT, file)))
}

export default guarded('asset', handler)
