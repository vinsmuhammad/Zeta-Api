// Penyimpanan key-value kecil dengan TTL. Backend: Upstash Redis (REST, tanpa library) atau file JSON.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import config from '../config.js'

const up = config.store?.url && config.store?.token
const DIR = process.env.VERCEL ? path.join(os.tmpdir(), 'email-api-store') : path.resolve('data', 'store')

async function redis(cmd) {
  const r = await fetch(config.store.url, { method: 'POST', headers: { Authorization: `Bearer ${config.store.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new Error('store: ' + (j.error || r.status))
  return j.result
}
const file = (k) => path.join(DIR, crypto.createHash('sha1').update(k).digest('hex') + '.json')

export const storeKind = () => (up ? 'upstash' : 'file')

export async function get(key) {
  if (up) { const v = await redis(['GET', key]); return v ? JSON.parse(v) : null }
  try {
    const o = JSON.parse(fs.readFileSync(file(key), 'utf8'))
    if (o.exp && o.exp < Date.now()) { fs.rmSync(file(key), { force: true }); return null }
    return o.v
  } catch { return null }
}
export async function set(key, value, ttlSec = 3600) {
  if (up) return void (await redis(['SET', key, JSON.stringify(value), 'EX', String(ttlSec)]))
  fs.mkdirSync(DIR, { recursive: true })
  fs.writeFileSync(file(key), JSON.stringify({ exp: Date.now() + ttlSec * 1000, v: value }))
}
export async function del(key) {
  if (up) return void (await redis(['DEL', key]))
  fs.rmSync(file(key), { force: true })
}
