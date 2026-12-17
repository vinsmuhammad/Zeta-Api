// /api/ulartangga — perantara ular tangga. Aturan & dadu ada di BOT; website hanya menyimpan tampilan & antrean aksi.
//  BOT (apikey)  : POST { action:'sync', rooms:[{ id, state, seats, ttl }] } → { ok, actions }
//  BROWSER (?a=) : state (GET, boleh tanpa login = menonton) | act (POST, wajib login)
import * as store from '../lib/store.js'
import { validApiKey } from '../lib/crypto.js'
import { currentAccount } from '../lib/webauth.js'
import { watchers } from '../lib/viewers.js'
import { applyHeaders, browserOnly, limited, fail, guarded } from '../lib/security.js'

const ID = /^[A-Za-z0-9_-]{16}$/
const KEEP_OVER = 180, KEEP_NOTE = 600

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  const a = String(req.query?.a || '')
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    if (!a) {
      if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' })
      if (await limited(req, res, 'ut', 300, 60)) return
      if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'ut-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
      if (!store.isDurable()) return res.status(500).json({ ok: false, error: 'Penyimpanan belum diatur (isi `store` di config.js).' })
      for (const r of (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 20)) {
        if (!ID.test(r?.id)) continue
        if (r.state?.status !== 'over') { await store.set('uls:' + r.id, { state: r.state, seats: r.seats }, Math.min(7200, Number(r.ttl) || 3600)); continue }
        const end = Date.now()
        await store.set('uld:' + r.id, { winner: String(r.state.result?.name || '').slice(0, 40), text: String(r.state.result?.text || '').slice(0, 160), end }, KEEP_OVER + KEEP_NOTE)
        await store.set('uls:' + r.id, { state: r.state, seats: r.seats, end }, KEEP_OVER)
      }
      return res.status(200).json({ ok: true, actions: await store.drain('ulartangga') })
    }

    if (browserOnly(req, res)) return
    if (await limited(req, res, 'utb', 900, 60)) return
    const id = String((a === 'state' ? req.query.id : b.id) || '')
    if (!ID.test(id)) return res.status(400).json({ ok: false, error: 'Link tidak valid.' })
    const [room, acc] = await Promise.all([store.get('uls:' + id), currentAccount(req, res)])
    if (!room) {
      const note = await store.get('uld:' + id)
      if (note) return res.status(410).json({ ok: false, code: 'ended', note, error: 'Sesi permainan telah selesai.' })
      return res.status(404).json({ ok: false, code: 'gone', error: 'Link ular tangga ini sudah tidak valid.' })
    }
    const { seats, state } = room
    const seat = acc ? seats.p.indexOf(acc.number) : -1
    const you = seat < 0 ? null : seat
    const canJoin = !!acc && you === null && state.status === 'waiting' && seats.p.length < seats.max && (!seats.invite || seats.invite === acc.number)

    if (a === 'state') {
      const viewers = await watchers(id, { acc, guest: String(req.query.w || ''), playing: you !== null })
      const closeIn = room.end ? Math.max(1, Math.ceil((room.end + KEEP_OVER * 1000 - Date.now()) / 1000)) : 0
      const same = Number(req.query.v) === state.rev
      return res.status(200).json({ ok: true, viewers, loggedIn: !!acc, you, canJoin, closeIn, ...(same ? { same: true } : { state }) })
    }
    if (a !== 'act' || req.method !== 'POST') return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
    if (!acc) return res.status(401).json({ ok: false, error: 'Login dulu.' })
    const type = String(b.type || '')
    if (!['join', 'start', 'roll', 'chat', 'resign'].includes(type)) return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
    if (type === 'join' ? !canJoin : you === null) return res.status(403).json({ ok: false, error: 'Kamu hanya bisa menonton.' })
    if ((await store.hit('uta:' + acc.number, 60)) > 60) return res.status(429).json({ ok: false, error: 'Terlalu cepat, tunggu sebentar.' })
    const action = { room: id, number: acc.number, type, cid: /^[a-z0-9]{6,20}$/.test(b.cid) ? b.cid : '' }
    if (type === 'chat') action.text = String(b.text || '').slice(0, 200)
    await store.push('ulartangga', action)
    return res.status(200).json({ ok: true })
  } catch (e) {
    return fail(res, 'ulartangga', e)
  }
}
export default guarded('ulartangga', handler)
