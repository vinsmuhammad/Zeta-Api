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

// kunci sesaat. Berhasil = mengembalikan TOKEN pemilik (teks, selalu benar-secara-logika); gagal = false.
// Kode lama yang hanya memeriksa benar/salah tetap jalan. unlock(key, token) hanya menghapus kunci KALAU token masih milik kita;
// unlock(key) tanpa token = perilaku lama (hapus langsung).
const locks = new Map()
const LOCK_FREE = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0"
const SET_IF_LOCKED = "if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('SET',KEYS[2],ARGV[2],'EX',ARGV[3]) return 1 end return 0"
const lockFile = (key) => file('lk:' + key)
const fileOwner = (key) => { try { return JSON.parse(fs.readFileSync(lockFile(key), 'utf8')).t } catch { return null } }
export async function lock(key, ttlSec) {
  const ttl = Math.max(1, Math.floor(ttlSec)), token = crypto.randomBytes(12).toString('hex')
  if (up) {
    if ((await redis(['SET', 'lk:' + key, token, 'NX', 'EX', String(ttl)])) === 'OK') return token
    // permintaan yang diulang otomatis (jaringan putus setelah Redis sempat menerima) bisa terlihat gagal padahal kunci milik kita
    try { if ((await redis(['GET', 'lk:' + key])) === token) return token } catch {}
    return false
  }
  if (!process.env.VERCEL) return fileLock(key, ttl, token) // berlaku juga antar proses (cPanel / cluster)
  const now = Date.now()
  if (locks.size > 5000) for (const [k, v] of locks) if (v.exp < now) locks.delete(k)
  if ((locks.get(key)?.exp || 0) > now) return false
  locks.set(key, { exp: now + ttl * 1000, token })
  return token
}
export async function unlock(key, token) {
  if (up) return void (await (token ? redis(['EVAL', LOCK_FREE, '1', 'lk:' + key, token]) : redis(['DEL', 'lk:' + key])).catch(() => {}))
  if (!process.env.VERCEL) { if (!token || fileOwner(key) === token) fs.rmSync(lockFile(key), { force: true }); return }
  if (!token || locks.get(key)?.token === token) locks.delete(key)
}
/** simpan HANYA kalau kunci masih milik token ini (atomik di Redis). false = kunci sudah hilang / diambil orang lain → jangan dianggap tersimpan. */
export async function setIfLocked(lockKey, token, key, value, ttlSec) {
  ttlSec = Math.max(1, Math.floor(Number(ttlSec) || 3600))
  if (up) return Number(await redis(['EVAL', SET_IF_LOCKED, '2', 'lk:' + lockKey, key, token, seal({ v: value }), String(ttlSec)])) === 1
  if (!process.env.VERCEL ? fileOwner(lockKey) !== token : locks.get(lockKey)?.token !== token) return false
  await set(key, value, ttlSec)
  return true
}
/** seperti setIfLocked untuk beberapa key sekaligus (atomik di Redis) */
export async function setManyIfLocked(lockKey, token, entries, ttlSec) {
  ttlSec = Math.max(1, Math.floor(Number(ttlSec) || 3600))
  if (up) {
    const lua = "if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end for i=2,#KEYS do redis.call('SET',KEYS[i],ARGV[i],'EX',ARGV[#ARGV]) end return 1"
    return Number(await redis(['EVAL', lua, String(entries.length + 1), 'lk:' + lockKey, ...entries.map((e) => e[0]), token, ...entries.map((e) => seal({ v: e[1] })), String(ttlSec)])) === 1
  }
  if (!process.env.VERCEL ? fileOwner(lockKey) !== token : locks.get(lockKey)?.token !== token) return false
  for (const [key, value] of entries) await set(key, value, ttlSec)
  return true
}
function fileLock(key, ttlSec, token) {
  const f = lockFile(key)
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  try { // kunci basi dinilai dari masa berlaku milik pemiliknya sendiri, bukan dari TTL peminta
    let exp = 0; try { exp = Number(JSON.parse(fs.readFileSync(f, 'utf8')).exp) || 0 } catch {}
    if (exp ? exp < Date.now() : Date.now() - fs.statSync(f).mtimeMs > ttlSec * 1000) fs.rmSync(f, { force: true })
  } catch {}
  try { fs.writeFileSync(f, JSON.stringify({ t: token, exp: Date.now() + ttlSec * 1000 }), { flag: 'wx' }); return token } catch { return false }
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

/** semua key berawalan prefix (hanya Upstash) */
export async function scan(prefix) {
  if (!up) throw new Error('scan hanya untuk Upstash')
  const out = new Set()
  let cur = '0'
  do {
    const [next, keys] = await redis(['SCAN', cur, 'MATCH', prefix + '*', 'COUNT', '500'])
    cur = String(next)
    for (const k of keys) out.add(k)
  } while (cur !== '0')
  return [...out]
}
