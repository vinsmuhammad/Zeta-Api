// POST /api/session — dipanggil BOT (bukan browser). Body JSON selalu memuat { apikey, action }.
//   create : { type:'profile'|'welcome', kind?:'welcome'|'goodbye', number, name, group?:{jid,name}, pass?:'s1$..', data, card?, avatar?, catalog?, caption?, images?:{img1:{mime,b64}} }
//            → { ok, sid, url, expires }
//   result : { sid, since }  → { ok, status:'open'|'expired', rev, result }   (result hanya ada kalau rev > since)
//   image  : { sid, id }     → { ok, mime, b64 }
//   close  : { sid }
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, newToken, normToken } from '../lib/crypto.js'
import { sanitizeDesign, LIMITS } from '../src/setting/cardrender.js'
import { applyHeaders, limited, fail, guarded } from '../lib/security.js'

const s = (v, n = 200) => [...String(v ?? '')].slice(0, n).join('')
const baseUrl = (req) => {
  if (config.baseUrl) return config.baseUrl.replace(/\/+$/, '')
  const host = req.headers['x-forwarded-host'] || req.headers.host || ''
  const proto = req.headers['x-forwarded-proto'] || (/^localhost|^127\./.test(host) ? 'http' : 'https')
  return `${String(proto).split(',')[0]}://${host}`
}
const SNIFF = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif' : b[0] === 0x52 && b[8] === 0x57 ? 'image/webp' : null)
export const sniffImage = SNIFF

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }) }
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  if (await limited(req, res, 'sa', 600, 60)) return
  if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'sa-bad', 10, 600); return res.status(401).json({ ok: false, error: 'Apikey salah' }) }
  try {
    if (b.action === 'create') return await create(req, res, b)
    const sess = await store.get('s:' + normToken(s(b.sid, 80)))
    if (!sess) return res.status(200).json({ ok: true, status: 'expired' })
    if (b.action === 'result') {
      const status = Date.now() > sess.expires ? 'expired' : 'open'
      const out = { ok: true, status, rev: sess.rev }
      if (sess.result && sess.rev > Number(b.since || 0)) out.result = sess.result
      return res.status(200).json(out)
    }
    if (b.action === 'image') {
      const img = await store.get(`i:${sess.sid}:${s(b.id, 10)}`)
      return img ? res.status(200).json({ ok: true, ...img }) : res.status(404).json({ ok: false, error: 'Gambar tidak ada' })
    }
    if (b.action === 'close') {
      for (const id of sess.images || []) await store.del(`i:${sess.sid}:${id}`)
      await store.del('s:' + sess.sid)
      return res.status(200).json({ ok: true })
    }
    return res.status(400).json({ ok: false, error: 'action tidak dikenal' })
  } catch (e) {
    return fail(res, 'session', e)
  }
}

async function create(req, res, b) {
  const type = b.type === 'welcome' ? 'welcome' : b.type === 'profile' ? 'profile' : null
  const number = String(b.number || '').replace(/\D/g, '')
  if (!type || number.length < 6) return res.status(400).json({ ok: false, error: 'type / number tidak valid' })
  if (config.requireVerified !== false && !(typeof b.pass === 'string' && b.pass.startsWith('s1$'))) return res.status(403).json({ ok: false, error: 'Akun belum terdaftar / belum punya password. Daftar dulu dengan .daftar <email>, atau .login kalau sudah punya akun.' })
  if (!store.isDurable()) return res.status(500).json({ ok: false, error: 'Penyimpanan belum diatur: di Vercel isi `store` (Upstash Redis) di config.js. Tanpa itu link buatan server tidak bisa dibuka (selalu "tidak valid").', code: 'NO_STORE' })
  const kind = b.kind === 'goodbye' ? 'goodbye' : 'welcome'
  const sid = newToken()
  const ttl = (Number(config.sessionMinutes) || 30) * 60
  const sess = {
    sid, type, kind, number, name: s(b.name, 60),
    group: type === 'welcome' ? { jid: s(b.group?.jid, 60), name: s(b.group?.name, 80) } : null,
    pass: '', // hash password tidak lagi disimpan di sesi; login memakai cookie + registri akun (lib/webauth.js)
    data: type === 'welcome' ? { design: b.data?.design ? sanitizeDesign(b.data.design, kind) : null, caption: s(b.data?.caption, 1000) } : b.data && typeof b.data === 'object' ? b.data : {},
    card: b.card && typeof b.card === 'object' ? b.card : {},
    avatar: typeof b.avatar === 'string' && b.avatar.startsWith('data:image/') && b.avatar.length < 400_000 ? b.avatar : '',
    catalog: b.catalog && typeof b.catalog === 'object' ? b.catalog : {},
    created: Date.now(), expires: Date.now() + ttl * 1000, rev: 0, result: null, images: [], fails: 0, lockedUntil: 0
  }
  for (const [id, img] of Object.entries(b.images && typeof b.images === 'object' ? b.images : {}).slice(0, LIMITS.maxImages)) {
    if (!/^img\d{1,3}$/.test(id)) continue
    const bytes = Buffer.from(String(img?.b64 || ''), 'base64')
    const mime = SNIFF(bytes)
    if (!mime || bytes.length > LIMITS.maxImageBytes) continue
    await store.set(`i:${sid}:${id}`, { mime, b64: bytes.toString('base64') }, ttl + 600)
    sess.images.push(id)
  }
  await store.set('s:' + sid, sess, ttl + 600)
  return res.status(200).json({ ok: true, sid, url: `${baseUrl(req)}/setting-${type}/${sid}`, expires: sess.expires })
}

export default guarded('session', handler)
