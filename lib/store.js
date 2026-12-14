// Penyimpanan key-value kecil dengan TTL. Backend: Upstash Redis (REST, tanpa library) atau file JSON.
// SEMUA nilai dienkripsi (AES-256-GCM) sebelum disimpan, jadi isi folder data/ / database Redis tidak bisa dibaca tanpa `secret` di config.js.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import config from '../config.js'
import { seal, open } from './crypto.js'

const up = config.store?.url && config.store?.token
const DIR = process.env.VERCEL ? path.join(os.tmpdir(), 'email-api-store') : path.resolve('data', 'store')

async function redis(cmd) {
  const r = await fetch(config.store.url, { method: 'POST', headers: { Authorization: `Bearer ${config.store.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new Error('store: ' + (j.error || r.status))
  return j.result
}
const file = (k) => path.join(DIR, crypto.createHash('sha256').update(k).digest('hex') + '.json')
// data lama (belum terenkripsi) tetap terbaca; setiap tulis berikutnya sudah terenkripsi
const unwrap = (raw) => { const o = open(raw); if (o && 'v' in o) return o.v; try { return JSON.parse(raw) } catch { return null } }

export const storeKind = () => (up ? 'upstash' : 'file')

export async function get(key) {
  if (up) { const v = await redis(['GET', key]); return v ? unwrap(v) : null }
  try {
    const o = JSON.parse(fs.readFileSync(file(key), 'utf8'))
    if (o.exp && o.exp < Date.now()) { fs.rmSync(file(key), { force: true }); return null }
    return o.e ? (open(o.e)?.v ?? null) : o.v
  } catch { return null }
}
export async function set(key, value, ttlSec = 3600) {
  if (up) return void (await redis(['SET', key, seal({ v: value }), 'EX', String(ttlSec)]))
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  fs.writeFileSync(file(key), JSON.stringify({ exp: Date.now() + ttlSec * 1000, e: seal({ v: value }) }), { mode: 0o600 })
}
export async function del(key) {
  if (up) return void (await redis(['DEL', key]))
  fs.rmSync(file(key), { force: true })
}

// penghitung untuk pembatas laju: kembalikan jumlah hit dalam jendela `ttlSec`. Redis = atomik & dibagi antar instance; tanpa Redis = memori proses.
const mem = new Map()
export async function hit(key, ttlSec) {
  if (up) { const n = await redis(['INCR', 'rl:' + key]); if (n === 1) await redis(['EXPIRE', 'rl:' + key, String(ttlSec)]); return Number(n) }
  const now = Date.now()
  if (mem.size > 5000) for (const [k, v] of mem) if (v.exp < now) mem.delete(k)
  const cur = mem.get(key)
  if (!cur || cur.exp < now) { mem.set(key, { n: 1, exp: now + ttlSec * 1000 }); return 1 }
  cur.n += 1
  return cur.n
}
