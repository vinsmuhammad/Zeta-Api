// /api/chess — perantara catur. Aturan main ada di BOT; website hanya menyimpan tampilan & antrean aksi.
//  BOT (apikey)     : POST { action:'sync', rooms:[{ id, state, seats, ttl }] } → { ok, actions }
//  BROWSER (?a=...) : state (GET, boleh tanpa login = menonton) | act (POST, wajib login)
import * as store from '../lib/store.js'
import { validApiKey } from '../lib/crypto.js'
import { currentAccount } from '../lib/webauth.js'
import { applyHeaders, browserOnly, limited, fail, guarded } from '../lib/security.js'

const ID = /^[A-Za-z0-9_-]{16}$/
const SQ = /^[a-h][1-8]$/

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  const a = String(req.query?.a || '')
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    if (!a) {
      if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })
      if (await limited(req, res, 'ch', 300, 60)) return
      if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'ch-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
      if (!store.isDurable()) return res.status(500).json({ ok: false, error: 'Penyimpanan belum diatur (isi `store` di config.js).' })
      for (const r of (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 20)) {
        if (ID.test(r?.id)) await store.set('chs:' + r.id, { state: r.state, seats: r.seats }, Math.min(7200, Number(r.ttl) || 3600))
      }
      return res.status(200).json({ ok: true, actions: await store.drain('chess') })
    }

    if (browserOnly(req, res)) return
    if (await limited(req, res, 'chb', 900, 60)) return
    const id = String((a === 'state' ? req.query.id : b.id) || '')
    if (!ID.test(id)) return res.status(400).json({ ok: false, error: 'Link tidak valid.' })
    const [room, acc] = await Promise.all([store.get('chs:' + id), currentAccount(req, res)])
    if (!room) return res.status(404).json({ ok: false, code: 'gone', error: 'Ruang catur tidak ditemukan atau sudah berakhir.' })
    const { seats, state } = room
    const you = acc && seats.w === acc.number ? 'w' : acc && seats.b === acc.number ? 'b' : null
    const canJoin = !!acc && !you && state.status === 'waiting' && (!seats.invite || seats.invite === acc.number)

    if (a === 'state') {
      const same = Number(req.query.v) === state.rev
      return res.status(200).json({ ok: true, loggedIn: !!acc, you, canJoin, ...(same ? { same: true } : { state }) })
    }
    if (a !== 'act' || req.method !== 'POST') return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
    if (!acc) return res.status(401).json({ ok: false, error: 'Login dulu.' })
    const type = String(b.type || '')
    if (!['join', 'move', 'chat', 'resign', 'draw'].includes(type)) return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
    if (type === 'join' ? !canJoin : !you) return res.status(403).json({ ok: false, error: 'Kamu hanya bisa menonton.' })
    if ((await store.hit('cha:' + acc.number, 60)) > 60) return res.status(429).json({ ok: false, error: 'Terlalu cepat, tunggu sebentar.' })
    const cid = /^[a-z0-9]{6,20}$/.test(b.cid) ? b.cid : ''
    const action = { room: id, number: acc.number, type, cid }
    if (type === 'move') {
      if (!SQ.test(b.from) || !SQ.test(b.to)) return res.status(400).json({ ok: false, error: 'Langkah tidak valid.' })
      Object.assign(action, { from: b.from, to: b.to, promo: /^[qrbn]$/.test(b.promo) ? b.promo : 'q' })
    }
    if (type === 'chat') action.text = String(b.text || '').slice(0, 200)
    await store.push('chess', action)
    return res.status(200).json({ ok: true })
  } catch (e) {
    return fail(res, 'chess', e)
  }
}
export default guarded('chess', handler)
