// Penyimpanan key-value kecil dengan TTL. Backend: Upstash Redis (REST, tanpa library) atau file JSON.
// SEMUA nilai dienkripsi (AES-256-GCM) sebelum disimpan, jadi isi folder data/ / database Redis tidak bisa dibaca tanpa `secret` di config.js.
//
// Perbaikan v3.1 (link "kedaluwarsa / tidak valid" padahal baru):
//  - file: tulis ATOMIK (file sementara lalu rename) + baca ulang kalau file terbaca setengah jadi. Sebelumnya, saat bot / browser membaca di tengah
//    penulisan, JSON rusak dianggap "tidak ada" → link dibilang tidak valid / kedaluwarsa.
//  - Redis: timeout + ulangi otomatis kalau jaringan / Upstash sempat error (sebelumnya langsung gagal).
//  - penghitung pembatas laju: INCR + EXPIRE dijalankan atomik (Lua). Sebelumnya, kalau EXPIRE gagal / fungsi serverless keburu mati, kuncinya
//    tidak pernah kedaluwarsa → IP / nomor / email itu ditolak "terlalu banyak permintaan" selamanya.
//  - lock() atomik untuk jeda 60 detik antar permintaan link (sebelumnya cek-lalu-tulis, bisa lolos dua kali & saling mematikan link).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import config from '../config.js'
import { seal, open } from './crypto.js'
import { LIMITS } from './limits.js'

const up = process.env.STORE !== 'file' && !!(config.store?.url && config.store?.token)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = process.env.VERCEL ? path.join(os.tmpdir(), 'email-api-store') : path.join(ROOT, 'data', 'store')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const storeKind = () => (up ? 'upstash' : 'file')
/** false = penyimpanan tidak akan bertahan antar permintaan (Vercel tanpa Upstash). Link yang dibuat pasti sering "tidak valid". */
export const isDurable = () => up || !process.env.VERCEL

async function redis(cmd) {
  let last
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(config.store.url, {
        method: 'POST', headers: { Authorization: `Bearer ${config.store.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(cmd), signal: AbortSignal.timeout(3500)
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok && !j.error) return j.result
      last = new Error('store: ' + (j.error || r.status))
      if (r.status < 500 && r.status !== 429) throw last // salah perintah / token: percuma diulang
    } catch (e) {
      if (e === last) throw e
      last = e // jaringan / timeout → coba lagi
    }
    await sleep(200 * (i + 1))
  }
  throw last
}

// cache baca (mode file): dipakai hanya kalau file belum berubah, jadi aman walau prosesnya lebih dari satu
const cache = new Map()
const stamp = (f) => { try { const s = fs.statSync(f); return `${s.mtimeMs}:${s.ino}:${s.size}` } catch { return '' } }
const file = (k) => path.join(DIR, crypto.createHash('sha256').update(k).digest('hex') + '.json')
// data lama (belum terenkripsi) tetap terbaca; setiap tulis berikutnya sudah terenkripsi
const unwrap = (raw) => { const o = open(raw); if (o && 'v' in o) return o.v; try { return JSON.parse(raw) } catch { return null } }

function writeAtomic(f, text) {
  const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`
  try {
    fs.writeFileSync(tmp, text, { mode: 0o600 })
    fs.renameSync(tmp, f)
  } catch {
    try { fs.rmSync(tmp, { force: true }) } catch {}
    fs.writeFileSync(f, text, { mode: 0o600 }) // cadangan (mis. rename gagal di sebagian sistem file)
  }
}

export async function get(key) {
  if (up) { const v = await redis(['GET', key]); return v ? unwrap(v) : null }
  const f = file(key), mark = stamp(f)
  if (!mark) { cache.delete(f); return null }
  const c = cache.get(f)
  if (c && c.mark === mark && c.exp > Date.now()) return structuredClone(c.v)
  for (let i = 0; i < 4; i++) {
    let raw
    try { raw = fs.readFileSync(f, 'utf8') } catch { return null } // file memang tidak ada
    try {
      const o = JSON.parse(raw)
      if (o.exp && o.exp < Date.now()) { fs.rmSync(f, { force: true }); return null }
      const v = o.e ? (open(o.e)?.v ?? null) : o.v
      cache.delete(f); cache.set(f, { mark, v, exp: o.exp || Infinity })
      if (cache.size > LIMITS.cacheItems) cache.delete(cache.keys().next().value)
      return structuredClone(v)
    } catch { await sleep(25 * (i + 1)) } // terbaca setengah jadi (sedang ditulis proses lain) → coba lagi
  }
  return null
}
export async function set(key, value, ttlSec = 3600) {
  ttlSec = Math.max(1, Math.floor(Number(ttlSec) || 3600))
  if (up) return void (await redis(['SET', key, seal({ v: value }), 'EX', String(ttlSec)]))
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  writeAtomic(file(key), JSON.stringify({ exp: Date.now() + ttlSec * 1000, e: seal({ v: value }) }))
}
export async function del(key) {
  if (up) return void (await redis(['DEL', key]))
  fs.rmSync(file(key), { force: true })
}

// penghitung untuk pembatas laju: kembalikan jumlah hit dalam jendela `ttlSec`. Redis = atomik & dibagi antar instance; tanpa Redis = memori proses.
const mem = new Map()
const HIT_LUA = "local n=redis.call('INCR',KEYS[1]) if n==1 or redis.call('TTL',KEYS[1])<0 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end return n"
export async function hit(key, ttlSec) {
  if (up) {
    try { return Number(await redis(['EVAL', HIT_LUA, '1', 'rl:' + key, String(ttlSec)])) } catch {}
    // cadangan kalau EVAL tidak tersedia: tetap pastikan kunci punya masa berlaku
    const n = Number(await redis(['INCR', 'rl:' + key]))
    if (n === 1 || Number(await redis(['TTL', 'rl:' + key]).catch(() => 1)) < 0) await redis(['EXPIRE', 'rl:' + key, String(ttlSec)]).catch(() => {})
    return n
  }
  const now = Date.now()
  if (mem.size > 5000) for (const [k, v] of mem) if (v.exp < now) mem.delete(k)
  const cur = mem.get(key)
  if (!cur || cur.exp < now) { mem.set(key, { n: 1, exp: now + ttlSec * 1000 }); return 1 }
  cur.n += 1
  return cur.n
}

// kunci sesaat (jeda antar permintaan). true = berhasil mengunci (belum ada yang memegang). Atomik di Redis.
const locks = new Map()
export async function lock(key, ttlSec) {
  if (up) return (await redis(['SET', 'lk:' + key, '1', 'NX', 'EX', String(Math.max(1, Math.floor(ttlSec)))])) === 'OK'
  if (!process.env.VERCEL) return fileLock(key, ttlSec) // berlaku juga antar proses (cPanel / cluster)
  const now = Date.now()
  if (locks.size > 5000) for (const [k, exp] of locks) if (exp < now) locks.delete(k)
  if ((locks.get(key) || 0) > now) return false
  locks.set(key, now + ttlSec * 1000)
  return true
}
export async function unlock(key) {
  if (up) return void (await redis(['DEL', 'lk:' + key]).catch(() => {}))
  if (!process.env.VERCEL) fs.rmSync(file('lk:' + key), { force: true })
  locks.delete(key)
}
function fileLock(key, ttlSec) {
  const f = file('lk:' + key)
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  try { if (Date.now() - fs.statSync(f).mtimeMs > ttlSec * 1000) fs.rmSync(f, { force: true }) } catch {}
  try { fs.writeFileSync(f, JSON.stringify({ exp: Date.now() + ttlSec * 1000 }), { flag: 'wx' }); return true } catch { return false }
}

// bersihkan file kedaluwarsa / sisa penulisan di folder data/store (hanya mode file; Redis mengurus TTL sendiri)
function sweep() {
  try {
    const now = Date.now()
    for (const n of fs.readdirSync(DIR)) {
      const f = path.join(DIR, n)
      try {
        if (n.endsWith('.tmp')) { if (now - fs.statSync(f).mtimeMs > 3600_000) fs.rmSync(f, { force: true }); continue }
        const o = JSON.parse(fs.readFileSync(f, 'utf8'))
        if (o.exp && o.exp < now) fs.rmSync(f, { force: true })
      } catch {}
    }
  } catch {}
}
if (!up && !process.env.VERCEL) { sweep(); setInterval(sweep, 30 * 60_000).unref?.() }

// antrean sederhana (dipakai catur): push dari banyak permintaan sekaligus, drain mengambil lalu mengosongkan (atomik di Redis)
const queues = new Map()
const DRAIN_LUA = "local v=redis.call('LRANGE',KEYS[1],0,199) redis.call('LTRIM',KEYS[1],200,-1) return v"
export async function push(key, value, ttlSec = 600) {
  if (up) { await redis(['RPUSH', 'q:' + key, seal({ v: value })]); return void (await redis(['EXPIRE', 'q:' + key, String(ttlSec)])) }
  const q = queues.get(key) || []
  if (q.length < 1000) q.push(value)
  queues.set(key, q)
}
export async function drain(key) {
  if (up) return ((await redis(['EVAL', DRAIN_LUA, '1', 'q:' + key])) || []).map((x) => open(x)?.v).filter(Boolean)
  return (queues.get(key) || []).splice(0, 200)
}
