// Satu handler untuk semua game.
//  BOT (apikey)     : POST { action:'open'|'leave', game, number, name, mode, level, invite }
//  BROWSER (?a=...) : state (GET, boleh tanpa login = menonton) | act (POST, wajib login)
import * as store from './store.js'
import * as rooms from './rooms.js'
import { validApiKey } from './crypto.js'
import { currentAccount, maskNumber } from './webauth.js'
import { watchers } from './viewers.js'
import { applyHeaders, browserOnly, limited, clientIp, fail, guarded } from './security.js'

const ID = /^[A-Za-z0-9_-]{16}$/, SQ = /^[a-h][1-8]$/
// cache singkat di memori: inilah yang menghemat kuota database saat halaman terus mengecek
const memo = new Map()
async function cached(key, ms, fn) {
  const c = memo.get(key)
  if (c && c.exp > Date.now()) return c.v
  const v = await fn()
  if (v === null || v === undefined) return v // hasil kosong (mis. login gagal terbaca sesaat) jangan disimpan
  if (memo.size > 1000) memo.clear()
  memo.set(key, { v, exp: Date.now() + ms })
  return v
}
const hits = new Map()
function flood(key, max) {
  const now = Date.now(), c = hits.get(key)
  if (!c || c.exp < now) { if (hits.size > 2000) hits.clear(); hits.set(key, { n: 1, exp: now + 60_000 }); return false }
  return ++c.n > max
}

async function bot(req, res, b, fixed) {
  if (await limited(req, res, 'gm', 300, 60)) return
  if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'gm-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
  if (!store.isDurable()) return res.status(500).json({ ok: false, error: 'Penyimpanan belum diatur (isi `store` di config.js).' })
  const game = fixed || String(b.game || ''), number = String(b.number || '').replace(/\D/g, '')
  const def = Object.hasOwn(rooms.GAMES, game) && rooms.GAMES[game]
  if (!def || !number) return res.status(400).json({ ok: false, error: 'game / nomor tidak valid' })
  if (b.action === 'leave') {
    const cur = await rooms.activeRoom(number, game)
    if (cur) await rooms.mutate(cur.id, (r, d, g) => { const i = r.players.findIndex((p) => p.n === number); if (i >= 0) d.leave(r, i, 'menyerah', g) })
    return res.status(200).json({ ok: true, left: !!cur })
  }
  if (b.action !== 'open' || !['public', 'teman', 'bot'].includes(b.mode)) return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
  if (def.botOnly && b.mode !== 'bot') return res.status(400).json({ ok: false, error: `${game} hanya bisa lawan komputer (mode bot).` })
  const level = def.levels && Object.hasOwn(def.levels, b.level) ? b.level : 'sedang'
  const out = await rooms.openRoom({ game, mode: b.mode, level, number, name: String(b.name || 'Pemain').slice(0, 24), invite: String(b.invite || '').replace(/\D/g, '') })
  if (out.full) return res.status(503).json({ ok: false, error: 'Server game sedang penuh, coba lagi beberapa menit.' })
  return res.status(200).json({ ok: true, path: rooms.pathOf(out.room), joined: !!out.joined, existing: !!out.existing })
}

export const gameHandler = (fixed) => guarded(fixed || 'game', async (req, res) => {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  const q = req.query || {}, a = String(q.a || ''), b = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    if (!a) return req.method === 'POST' ? await bot(req, res, b, fixed) : res.status(405).json({ ok: false, error: 'Method not allowed' })
    if (browserOnly(req, res)) return
    const ip = clientIp(req)
    if (flood(ip, 900)) return res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan.' })
    const id = String((a === 'state' ? q.id : b.id) || '')
    if (!ID.test(id)) return res.status(400).json({ ok: false, error: 'Link tidak valid.' })
    const cookie = String(req.headers.cookie || '')
    const who = () => currentAccount(req, res)
    const [found, acc] = await Promise.all([rooms.load(id), a === 'state' && cookie ? cached('c:' + cookie, 15_000, who) : who()])
    if (!found) {
      const note = await store.get('note:' + id)
      if (note) {
        // nomor peserta tidak pernah dikirim; hanya nama urutan juara dan posisi akun yang sedang melihat
        const ranks = Array.isArray(note.ranks) ? note.ranks : [], mine = acc ? String(acc.number) : ''
        const place = mine ? ranks.findIndex((x) => x.n === mine) + 1 : 0
        return res.status(410).json({ ok: false, code: 'ended', note: { winner: note.winner, text: note.text, end: note.end, ranks: ranks.map((x) => x.name), place }, error: 'Sesi permainan telah selesai.' })
      }
      return res.status(404).json({ ok: false, code: 'gone', error: 'Link permainan ini sudah tidak valid.' })
    }
    const number = acc ? String(acc.number) : ''
    const def = rooms.GAMES[found.game]

    if (a === 'state') {
      const r = await rooms.tick(found)
      const i = r.players.findIndex((p) => p.n === number)
      const canJoin = !!acc && i < 0 && rooms.joinable(r, number)
      const viewers = await cached(`v:${id}:${number || q.w}`, 6000, () => watchers(id, { acc, guest: String(q.w || ''), playing: i >= 0 }))
      const closeIn = r.end ? Math.max(1, Math.ceil((r.end + 180_000 - Date.now()) / 1000)) : 0
      const same = Number(q.v) === r.rev
      const state = same ? null : { mode: r.mode, status: r.status, rev: r.rev, result: r.result, chat: r.chat, ack: r.ack, invited: r.invite && r.players.length < 2 ? maskNumber(r.invite) : null, ...def.view(r, i) }
      return res.status(200).json({ ok: true, viewers, loggedIn: !!acc, you: def.you(i, r), canJoin, closeIn, wait: def.wait(r, i), ...(same ? { same: true } : { state }) })
    }
    if (a !== 'act' || req.method !== 'POST') return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
    if (!acc) return res.status(401).json({ ok: false, error: 'Login dulu.' })
    if (flood('a:' + number, 60)) return res.status(429).json({ ok: false, error: 'Terlalu cepat, tunggu sebentar.' })
    const type = String(b.type || '')
    if (!['join', 'move', 'roll', 'start', 'chat', 'resign', 'draw', 'buy', 'skip', 'build', 'shoot', 'sync'].includes(type)) return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
    const seated = found.players.some((p) => p.n === number)
    if (type === 'join' ? !rooms.joinable(found, number) || (await rooms.busy(number, found.game)) : !seated) return res.status(403).json({ ok: false, error: type === 'join' ? 'Tidak bisa bergabung (penuh, atau kamu masih punya permainan lain).' : 'Kamu hanya bisa menonton.' })
    if (type === 'move' && found.game === 'chess' && (!SQ.test(b.from) || !SQ.test(b.to))) return res.status(400).json({ ok: false, error: 'Langkah tidak valid.' })
    const cid = /^[a-z0-9]{6,20}$/.test(b.cid) ? b.cid : ''
    const done = await rooms.mutate(id, (r, d, g) => {
      if (cid) { if (r.ack.includes(cid)) return; r.ack = [...r.ack, cid].slice(-30); g.bump(r) }
      if (type === 'join') { if (rooms.joinable(r, number)) rooms.join(r, d, { n: number, name: String(acc.name || maskNumber(number)).slice(0, 24) }); return }
      const i = r.players.findIndex((p) => p.n === number)
      if (i < 0) return
      if (type === 'chat') { const t = String(b.text || '').replace(/\s+/g, ' ').trim().slice(0, 200); if (t) { r.chat = [...r.chat, { n: r.players[i].name, t, cid }].slice(-60); g.bump(r) } return }
      if (type === 'resign') { if (!r.players[i].out) d.leave(r, i, 'menyerah', g); return }
      d.action(r, i, { type, at: Number.isInteger(b.at) ? b.at : -1, from: b.from, to: b.to, promo: /^[qrbn]$/.test(b.promo) ? b.promo : 'q', shot: b.shot && typeof b.shot === 'object' ? b.shot : null }, g)
    })
    if (!done) return res.status(503).json({ ok: false, error: 'Sedang sibuk, coba lagi.' })
    return res.status(200).json({ ok: true })
  } catch (e) {
    return fail(res, fixed || 'game', e)
  }
})
