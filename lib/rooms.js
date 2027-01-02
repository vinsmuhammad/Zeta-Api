// Pengelola ruang untuk SEMUA game. Tanpa timer: batas waktu & giliran bot dijalankan saat ada yang meminta data,
// jadi sama jalannya di Vercel maupun server biasa. Game baru: buat file di lib/games/ lalu daftarkan di GAMES.
import crypto from 'node:crypto'
import * as store from './store.js'
import { LIMITS } from './limits.js'
import chess from './games/chess.js'
import ulartangga from './games/ulartangga.js'
import monopoli from './games/monopoli.js'

import uno from './games/uno.js'
import biliard from './games/biliard.js'
import ludo from './games/ludo.js'
import football from './games/football.js'

export const GAMES = { chess, ulartangga, monopoli, uno, biliard, ludo, football }
const PAGE = { chess: 'catur' }
export const pathOf = (r) => `/${PAGE[r.game] || r.game}/${r.id}`
const WAIT_MS = 10 * 60_000, KEEP_OVER = 180, KEEP_NOTE = 600, TTL = 7200
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// urutan juara (indeks pemain, terbaik -> terburuk). Pemenang selalu pertama; yang masih bermain diurutkan oleh
// game.score (angka lebih besar = lebih baik); yang sudah keluar di bawah, yang keluar lebih akhir = lebih baik.
const norm = (w) => (w === 'w' ? 0 : w === 'b' ? 1 : w)
function standings(r, result) {
  const w = norm(result.winner)
  if (w === null || w === undefined || !r.players[w]) return null
  const score = GAMES[r.game].score, alive = [], gone = []
  r.players.forEach((p, i) => { if (i !== w) (p.out ? gone : alive).push(i) })
  alive.sort((a, b) => (score ? score(r, b) - score(r, a) : 0) || a - b)
  gone.sort((a, b) => (r.players[b].outAt || 0) - (r.players[a].outAt || 0) || a - b)
  return [w, ...alive, ...gone]
}
const g = {
  bump: (r) => { r.rev++ },
  touch: (r) => { r.at = Date.now(); r.rev++ },
  say: (r, t) => { r.chat = [...r.chat, { n: '', t }].slice(-60) },
  begin(r) { r.status = 'playing'; GAMES[r.game].begin?.(r); g.say(r, `⚔️ Permainan dimulai. ${r.players[0].name} jalan dulu.`); g.touch(r) },
  end(r, result) { const ranks = standings(r, result); r.status = 'over'; r.draw = null; r.result = ranks ? { ...result, ranks } : result; r.end = Date.now(); g.say(r, '🏁 ' + result.text); g.touch(r) }
}
// Kunci punya token pemilik. Semua penyimpanan di bawah kunci memakai `fence`: kalau kunci sudah kedaluwarsa / diambil orang lain,
// penyimpanan DITOLAK (tidak menimpa state yang lebih baru) dan pemanggil mendapat null (→ "Sedang sibuk", bisa dicoba lagi).
class Lost extends Error {}
async function locked(key, fn, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const token = await store.lock(key, 20)
    if (token) {
      try { return await fn({ key, token }) } catch (e) { if (e instanceof Lost) return null; throw e } finally { await store.unlock(key, token) }
    }
    await sleep(60 + i * 15)
  }
  return null
}
const put = async (fence, key, value, ttl) => {
  if (!fence) return store.set(key, value, ttl)
  if (!(await store.setIfLocked(fence.key, fence.token, key, value, ttl))) throw new Lost()
}
export const load = (id) => store.get('room:' + id)
async function save(r, fence) {
  if (r.status !== 'over') return put(fence, 'room:' + r.id, r, TTL)
  const i = r.result.winner === 'w' ? 0 : r.result.winner === 'b' ? 1 : r.result.winner
  await put(fence, 'room:' + r.id, r, KEEP_OVER) // dulu yang berpagar: kalau ditolak, catatan akhir tidak ikut tertulis
  const ranks = (r.result.ranks || []).map((k) => ({ n: String(r.players[k]?.n || ''), name: r.players[k]?.name || '' })) // nomor hanya disimpan di server
  await store.set('note:' + r.id, { winner: i === null || i === undefined ? '' : r.players[i]?.name || '', text: r.result.text, end: r.end, ranks }, KEEP_OVER + KEEP_NOTE)
  await index((all) => { delete all[r.id] })
}
// daftar kecil ruang aktif: untuk cari lawan, cek "masih bermain", dan batas jumlah ruang
async function index(fn) {
  const out = await locked('gidx', async (f) => {
    const all = (await store.get('gidx')) || {}
    for (const [id, e] of Object.entries(all)) if (e.exp < Date.now()) delete all[id]
    const result = await fn(all)
    await put(f, 'gidx', all, TTL)
    return { result }
  })
  if (!out) throw new Error('indeks ruang sibuk')
  return out.result
}
const entry = (r) => ({ g: r.game, mode: r.mode, open: r.status === 'waiting' && !r.invite, p: r.players.filter((p) => !p.out).map((p) => p.n), exp: Date.now() + (r.status === 'waiting' ? WAIT_MS : TTL * 1000) })

const stale = (r, now) => (r.status === 'waiting' && now - r.at > WAIT_MS) || GAMES[r.game].due(r, now)
/** jalankan batas waktu / giliran bot kalau sudah saatnya. Kunci hanya diambil saat memang perlu. */
export async function tick(r) {
  if (!r || r.status === 'over' || !stale(r, Date.now())) return r
  const fresh = await locked('r:' + r.id, async (f) => {
    const x = await load(r.id)
    if (!x || x.status === 'over' || !stale(x, Date.now())) return x
    if (x.status === 'waiting') g.end(x, { winner: null, name: '', text: 'tidak ada penantang, ruang ditutup' })
    else await GAMES[x.game].advance(x, g)
    await save(x, f)
    return x
  }, 1)
  return fresh || r
}
/** ubah satu ruang dengan aman (dua aksi bersamaan tidak saling menimpa) */
export const mutate = (id, fn) => locked('r:' + id, async (f) => {
  const r = await load(id)
  if (!r || r.status === 'over') return r
  const before = r.rev, seats = JSON.stringify(entry(r).p) + r.status
  await fn(r, GAMES[r.game], g)
  if (r.rev !== before) await save(r, f)
  if (r.status !== 'over' && JSON.stringify(entry(r).p) + r.status !== seats) await index((all) => { all[r.id] = entry(r) })
  return r
})
export function join(r, def, player) {
  r.players.push(player); g.say(r, `➕ ${player.name} bergabung.`); g.touch(r)
  if (def.autoStart(r)) g.begin(r)
}
export const joinable = (r, n) => r.status === 'waiting' && r.players.length < GAMES[r.game].max && !r.players.some((p) => p.n === n) && (!r.invite || r.invite === n)
export async function activeRoom(n, game) {
  const all = (await store.get('gidx')) || {}
  for (const [id, e] of Object.entries(all)) {
    if (e.g !== game || e.exp < Date.now() || !e.p.includes(n)) continue
    const r = await tick(await load(id))
    if (r && r.status !== 'over' && r.players.some((p) => p.n === n && !p.out)) return r
  }
  return null
}
export const busy = activeRoom
export async function openRoom({ game, mode, level, invite, number, name }) {
  const def = GAMES[game]
  const current = await activeRoom(number, game)
  if (current) return { room: current, existing: true }
  const me = { n: number, name }
  if (mode === 'public') {
    const all = (await store.get('gidx')) || {}
    for (const [id, e] of Object.entries(all)) {
      if (e.g !== game || e.mode !== 'public' || !e.open || e.exp < Date.now()) continue
      const r = await mutate(id, (x) => { if (joinable(x, number)) join(x, def, { ...me }) })
      if (r?.players.some((p) => p.n === number) && r.status !== 'over') return { room: r, joined: true }
    }
  }
  const r = { id: crypto.randomBytes(12).toString('base64url'), game, mode, level: mode === 'bot' ? level : '', invite: invite || '', players: [me], status: 'waiting', result: null, chat: [], ack: [], rev: 0, at: Date.now() }
  def.setup(r)
  g.say(r, mode === 'bot' ? '🤖 Kamu jalan dulu.' : '⏳ Menunggu pemain…'); g.touch(r)
  if (mode === 'bot') { r.players.push({ n: 'bot', name: game === 'chess' ? `Bot (${level})` : 'Bot' }); g.begin(r) }
  const ok = await index((all) => (Object.keys(all).length >= LIMITS.maxRooms ? false : ((all[r.id] = entry(r)), true)))
  if (!ok) return { full: true }
  await save(r)
  return { room: r }
}
