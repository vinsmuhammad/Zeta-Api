// /api/editor?a=<aksi> — dipanggil BROWSER (halaman setting-profile / setting-welcome).
//   info   POST {token}                 → info link + status login browser { account:null | { number, match } }  (tanpa data sensitif)
//   open   POST {token}                 → { auth }   hanya kalau browser SUDAH login (cookie) & akunnya SAMA dengan pemilik link
//   data   GET  (Bearer auth + cookie)  → isi editor
//   image  GET  &id=imgN (Bearer)       → { mime, b64 }
//   upload POST {b64}  (Bearer)         → { id }
//   save   POST {data} (Bearer)         → { rev }
import config from '../config.js'
import * as store from '../lib/store.js'
import { open, isShortToken, normToken, signAuth, verifyAuth } from '../lib/crypto.js'
import { currentAccount, maskNumber, sessionHash, accountBySession } from '../lib/webauth.js'
import { sanitizeDesign, designImages, LIMITS } from '../src/setting/cardrender.js'
import { applyHeaders, browserOnly, limited, fail, guarded } from '../lib/security.js'
import { sniffImage } from './session.js'

const mask = maskNumber
const str = (v, n) => [...String(v ?? '')].slice(0, n).join('').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const oneLine = (v, n) => [...String(v ?? '').replace(/\s+/g, ' ').trim()].slice(0, n).join('')

// kembalikan { sess } kalau berlaku, { expired:true } kalau ada tapi sudah lewat waktu, {} kalau tidak ditemukan
async function sessionFromToken(raw) {
  const token = normToken(raw) // buang karakter ikutan (tanda baca / spasi / "number=") dari link yang tersalin
  if (isShortToken(token)) { // link pendek: token = id sesi
    const s = await store.get('s:' + token)
    return !s ? {} : s.expires > Date.now() ? { sess: s } : { expired: true }
  }
  const t = open(token) // link lama (terenkripsi) tetap diterima
  if (!t) return {}
  if (t.exp < Date.now()) return { expired: true }
  const sess = await store.get('s:' + t.sid)
  return !sess || sess.number !== t.n ? {} : sess.expires > Date.now() ? { sess } : { expired: true }
}
// editor hanya boleh dipakai kalau (1) Bearer dari `open` valid DAN (2) cookie login browser masih berlaku DAN akunnya = pemilik link.
// Cek cookie dilakukan di SETIAP permintaan, jadi logout / ganti akun langsung memutus akses.
async function sessionFromAuth(req, res) {
  const a = verifyAuth(String(req.headers.authorization || '').replace(/^Bearer /, ''))
  if (!a) return { code: 'login' }
  const sess = await store.get('s:' + a.sid)
  if (!sess || sess.expires <= Date.now()) return { code: 'login' }
  const acc = (await currentAccount(req, res)) || (req.method === 'POST' ? await accountBySession(a.w) : null)
  if (!acc) return { code: 'login' }
  if (acc.number !== sess.number) return { code: 'mismatch' }
  return { sess }
}
const ttlLeft = (sess) => Math.max(60, Math.ceil((sess.expires - Date.now()) / 1000) + 600)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  if (browserOnly(req, res)) return // hanya dari halaman website ini (menolak curl / postman / skrip biasa)
  const a = String(req.query?.a || '')
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    if (await limited(req, res, 'ed', 600, 60)) return
    if (a === 'info' || a === 'open') {
      if (req.method !== 'POST') return res.status(405).json({ ok: false })
      let found = await sessionFromToken(String(b.token || ''))
      if (!found.sess && !found.expired) { await sleep(350); found = await sessionFromToken(String(b.token || '')) } // jaga-jaga pembacaan sesaat gagal
      const sess = found.sess
      if (!sess) return res.status(404).json({ ok: false, code: found.expired ? 'expired' : 'missing', error: found.expired ? `Link sudah kedaluwarsa (berlaku ${config.sessionMinutes || 30} menit). Ketik perintahnya lagi di bot untuk meminta link baru.` : 'Link tidak ditemukan. Salin link secara utuh (jangan terpotong) atau ketik perintahnya lagi di bot untuk meminta link baru.' })
      const acc = await currentAccount(req, res)
      const match = !!acc && acc.number === sess.number
      if (a === 'info') return res.status(200).json({ ok: true, botName: config.BotName || 'Bot', type: sess.type, kind: sess.kind, number: mask(sess.number), group: match ? sess.group?.name || '' : '', minutes: Math.ceil((sess.expires - Date.now()) / 60000), account: acc ? { number: mask(acc.number), match } : null })
      if (!acc) return res.status(401).json({ ok: false, code: 'login', error: 'Login dulu untuk membuka halaman ini.' })
      if (!match) return res.status(403).json({ ok: false, code: 'mismatch', error: 'Akses ditolak: link ini milik akun lain.' })
      return res.status(200).json({ ok: true, auth: signAuth({ sid: sess.sid, w: sessionHash(req), exp: Math.min(sess.expires, Date.now() + 2 * 3600_000) }) })
    }

    const { sess, code } = await sessionFromAuth(req, res)
    if (!sess) return res.status(code === 'mismatch' ? 403 : 401).json({ ok: false, code, error: code === 'mismatch' ? 'Akses ditolak: akun yang login berbeda dengan pemilik link ini.' : 'Sesi login habis. Login lagi, lalu buka ulang link dari bot.' })

    if (a === 'data') {
      const d = sess.draft || sess.data
      return res.status(200).json({ ok: true, type: sess.type, kind: sess.kind, name: sess.name, group: sess.group?.name || '', data: d, card: sess.card, avatar: sess.avatar, catalog: sess.catalog, images: sess.images, rev: sess.rev, expires: sess.expires, limits: LIMITS })
    }
    if (a === 'image') {
      const img = await store.get(`i:${sess.sid}:${str(req.query.id, 10)}`)
      return img ? res.status(200).json({ ok: true, ...img }) : res.status(404).json({ ok: false })
    }
    if (a === 'upload' && req.method === 'POST') {
      const bytes = Buffer.from(String(b.b64 || ''), 'base64')
      const mime = sniffImage(bytes)
      if (!mime) return res.status(400).json({ ok: false, error: 'File bukan gambar (png / jpg / webp / gif).' })
      if (bytes.length > LIMITS.maxImageBytes) return res.status(413).json({ ok: false, error: `Gambar terlalu besar (maks ${Math.round(LIMITS.maxImageBytes / 1024)} KB).` })
      const max = sess.type === 'profile' ? 1 : LIMITS.maxImages
      let n = 1
      while (sess.images.includes('img' + n)) n++
      let id = 'img' + n
      if (sess.images.length >= max) {
        if (sess.type !== 'profile') return res.status(400).json({ ok: false, error: `Maksimal ${max} gambar.` })
        id = sess.images[0] // profil: hanya 1 banner custom → ganti
      }
      await store.set(`i:${sess.sid}:${id}`, { mime, b64: bytes.toString('base64') }, ttlLeft(sess))
      if (!sess.images.includes(id)) sess.images.push(id)
      await store.set('s:' + sess.sid, sess, ttlLeft(sess))
      return res.status(200).json({ ok: true, id, mime })
    }
    if (a === 'save' && req.method === 'POST') {
      const d = b.data && typeof b.data === 'object' ? b.data : {}
      let result
      if (sess.type === 'profile') {
        const cat = sess.catalog || {}
        const has = (list, id) => (cat[list] || []).some((x) => x.id === id)
        const banner = String(d.banner || '')
        const custom = banner === 'custom' && sess.images.length ? sess.images[0] : ''
        const clean = {
          nickname: oneLine(d.nickname, LIMITS.maxName), bio: oneLine(d.bio, LIMITS.maxBio),
          banner: custom ? 'custom' : has('banners', banner) ? banner : '', customImage: custom,
          frame: has('frames', String(d.frame || '')) ? String(d.frame) : '',
          badges: [...new Set((Array.isArray(d.badges) ? d.badges : []).map(String).filter((x) => has('badges', x)))].slice(0, LIMITS.maxBadges)
        }
        result = { data: clean }
      } else if (d.reset) {
        result = { reset: true }
      } else {
        const design = sanitizeDesign(d.design, sess.kind)
        design.blocks = design.blocks.filter((x) => x.type !== 'image' || sess.images.includes(x.src))
        if (design.bg.image && !sess.images.includes(design.bg.image)) design.bg.image = ''
        result = { design, caption: str(d.caption, 1000), images: designImages(design) }
      }
      sess.rev += 1
      sess.draft = result.data ? result.data : sess.type === 'welcome' && !result.reset ? { design: result.design, caption: result.caption } : { design: null, caption: sess.data?.caption || '' }
      sess.result = { rev: sess.rev, savedAt: Date.now(), ...result }
      await store.set('s:' + sess.sid, sess, ttlLeft(sess))
      return res.status(200).json({ ok: true, rev: sess.rev })
    }
    return res.status(400).json({ ok: false, error: 'aksi tidak dikenal' })
  } catch (e) {
    return fail(res, 'editor', e)
  }
}

export default guarded('editor', handler)
