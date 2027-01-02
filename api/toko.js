// /api/toko — web store. Halaman: /store
//  BOT (POST, apikey): { action:'moveSeller', from, to }   akun pindah nomor → produk ikut pindah
//  BROWSER (?a=, header X-Zeta-Client): list | save | del | bot (khusus owner) | img (tanpa header, dipakai <img>)
import config from '../config.js'
import * as store from '../lib/store.js'
import { validApiKey, newId } from '../lib/crypto.js'
import { currentAccount, getAccount, digits, maskNumber, removeAccount, endAllSessions } from '../lib/webauth.js'
import { applyHeaders, browserOnly, limited, fail, guarded } from '../lib/security.js'

const TTL = 3650 * 86400
const DB = 'toko:products'      // [{ id, owner, name, price, desc, stock, wa, img, at }]
const BOT = 'toko:bot'          // { sewa:{price,desc}, premium:{price,desc} }
const ORD = 'toko:orders'
// profil kiriman bot: { pid, name, saldo, coin, frame, img }
const PROF = (n) => 'toko:prof:' + n
// 1 coin = berapa rupiah menurut seller; 0 = seller tidak menerima coin
const coinRate = (p) => (p?.takeCoin ? p.coinRate || 1 : 0)
// metode bayar diatur per produk; produk lama (belum punya methods) ikut pengaturan penjualan lama
const WAYS = ['coin', 'saldo', 'qris', 'manual']
const waysOf = (p, s) => (p.methods || ['saldo', 'qris', 'manual', ...(s?.takeCoin ? ['coin'] : [])]).filter((w) => w !== 'qris' || s?.qris)
const rateOf = (p, s) => (p.methods ? (p.methods.includes('coin') ? p.coinRate || 1 : 0) : coinRate(s))
// pesanan dompet (saldo dan/atau coin) dipotong & ditahan bot; 'saldo' dan 'coin' = pesanan lama
const WALLET = ['dompet', 'saldo', 'coin']
const isWallet = (o) => WALLET.includes(o.method)
const parts = (o) => ({ saldo: o.method === 'saldo' ? o.total : o.saldo || 0, coin: o.coin || 0 })
// pengaturan penjualan disimpan terpisah dari profil supaya tidak tertimpa sinkron bot
const SALES = (n) => 'toko:sales:' + n
const face = (p) => ({ ava: p?.img ? p.pid + '&v=' + p.img : '', frame: p?.frame || '' })
const CATS = ['akun', 'voucher', 'item', 'joki', 'software', 'lainnya']
const OPEN = ['potong', 'bayar', 'cek', 'proses', 'dikirim', 'komplain']
// pesanan QRIS / transfer selesai sendiri 24 jam setelah dikirim; pesanan dompet lewat 'release' dari bot
const due = (o) => o.status === 'dikirim' && !isWallet(o) && o.sentAt < Date.now() - 86400000
const PAY_TTL = 86400000 // pesanan saldo / coin yang belum terpotong selama ini dibatalkan
const NOTIFY_TTL = 8 * 86400000
// kedaluwarsa: belum terpotong, atau saldo/coin sudah ditahan tapi sisa QRIS tidak dibayar
const stale = (o) => (o.status === 'potong' && o.at < Date.now() - PAY_TTL) || (o.status === 'bayar' && o.money === 'held' && (o.changedAt || o.at) < Date.now() - PAY_TTL)
const expire = (o) => Object.assign(o, { data: o.money === 'held' ? 'Sisa pembayaran tidak diselesaikan dalam 24 jam. Saldo / coin dikembalikan.' : 'Pembayaran tidak diproses dalam 24 jam. Tidak ada dana yang dipotong.', status: 'batal' })
const MAX_PER_SELLER = 30, MAX_TOTAL = 400, MAX_IMG = 180 * 1024
const BOT_ITEMS = [
  { id: 'sewa', name: 'Sewa Bot', desc: 'Pakai bot di grupmu selama masa sewa.' },
  { id: 'premium', name: 'Premium', desc: 'Buka fitur khusus premium untuk nomormu.' }
]

const text = (v, n) => [...String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim()].slice(0, n).join('')
const money = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 1e9 ? n : null }
const phone = (v) => { let d = digits(v); if (d.startsWith('0')) d = '62' + d.slice(1); return /^[1-9]\d{7,14}$/.test(d) ? d : '' }
const bad = (res, error, status = 400) => res.status(status).json({ ok: false, error })
// qty null = stok tidak dibatasi; until 0 = tanpa batas waktu
const lines = (v) => String(v ?? '').split('\n').map((x) => text(x, 300)).filter(Boolean).slice(0, 100)
const stockOf = (p) => (p.instant ? p.items?.length || 0 : p.qty === undefined ? (p.stock === false ? 0 : null) : p.qty)
function limits(b) {
  const qty = b.qty === '' || b.qty == null ? null : Math.floor(Number(b.qty))
  const until = Math.floor(Number(b.until) || 0)
  if (qty !== null && !(qty >= 0 && qty <= 100000)) return { error: 'Jumlah stok harus 0 sampai 100000.' }
  if (until && !(until > Date.now() && until < Date.now() + 366 * 86400000)) return { error: 'Batas waktu harus di masa depan, maksimal 1 tahun.' }
  return { qty, until }
}
const load = async () => (await store.get(DB)) || []

// semua perubahan daftar produk lewat sini supaya dua penyimpanan bersamaan tidak saling menimpa
async function mutate(fn) {
  for (let i = 0; i < 20; i++) {
    const token = await store.lock('toko', 10)
    if (!token) { await new Promise((r) => setTimeout(r, 150)); continue }
    try {
      const list = await load()
      const orders = (await store.get(ORD)) || []
      const before = new Map(orders.map((o) => [o.id, o.status]))
      for (const o of orders) if (stale(o)) expire(o)
      for (const o of orders) if (due(o)) Object.assign(o, { status: 'selesai', autoDone: true })
      const out = await fn(list, orders)
      if (out?.error) return out
      for (const o of orders) if (before.get(o.id) !== o.status) { o.changedAt = Date.now(); if (o.status === 'selesai') o.tellDone = true }
      // satu kali tulis: stok tidak boleh berubah tanpa pesanannya (atau sebaliknya)
      if (!(await store.setManyIfLocked('toko', token, [[DB, out.list], [ORD, orders]], TTL))) continue
      return out
    } finally { await store.unlock('toko', token) }
  }
  return { error: 'Toko sedang sibuk, coba lagi sebentar.', status: 503 }
}

async function who(req, res) {
  const s = await currentAccount(req, res)
  if (!s) return null
  const acc = await getAccount(s.number)
  const owner = (await store.get('toko:owner')) || ''
  const isOwner = !!owner && s.number === owner
  return { number: s.number, name: acc?.name || '', seller: !!acc?.seller || isOwner, owner: isOwner }
}

async function listing(req, res) {
  const me = await who(req, res)
  const [all, botData, owner] = await Promise.all([load(), store.get(BOT), store.get('toko:owner')])
  const profs = new Map()
  for (const n of new Set([...all.map((p) => p.owner), ...(me ? [me.number] : [])])) {
    let pr = await store.get(PROF(n))
    if (!pr?.pid) await store.set(PROF(n), (pr = { ...pr, pid: newId(8) }), TTL) // id publik seller, nomor HP tidak ikut tampil
    profs.set(n, pr)
  }
  const sales = new Map()
  for (const n of profs.keys()) sales.set(n, await store.get(SALES(n)))
  for (const o of me ? (await store.get(ORD)) || [] : []) {
    if (o.buyer !== me.number || o.status !== 'bayar') continue
    if (!profs.has(o.seller)) profs.set(o.seller, await store.get(PROF(o.seller)))
    if (!sales.has(o.seller)) sales.set(o.seller, await store.get(SALES(o.seller)))
  }
  const sellers = new Map()
  for (const n of new Set(all.map((p) => p.owner))) sellers.set(n, await getAccount(n))
  const products = all
    .filter((p) => !p.bot && (sellers.get(p.owner)?.seller || p.owner === owner)) // status seller dicabut → produknya disembunyikan
    .filter((p) => !p.until || p.until > Date.now() || me?.number === p.owner) // waktu habis → hanya pemiliknya yang melihat
    .map((p) => ({ id: p.id, name: p.name, price: p.price, desc: p.desc, qty: stockOf(p), until: p.until || 0, wa: p.wa, img: p.img, at: p.at, cat: p.cat || 'lainnya', instant: !!p.instant, sold: p.sold || 0, pay: p.pay || '', rev: p.rev || 0, items: me?.number === p.owner ? (p.items || []).join('\n') : undefined, seller: profs.get(p.owner)?.name || sellers.get(p.owner).name || 'Seller', mine: me?.number === p.owner, coin: rateOf(p, sales.get(p.owner)), ways: waysOf(p, sales.get(p.owner)), sid: profs.get(p.owner).pid, bio: profs.get(p.owner).bio || '', face: face(profs.get(p.owner)) }))
  // produk bot: yang sudah disimpan lewat editor lengkap ada di daftar produk (bot: true); sisanya masih data lama / bawaan
  const saved = all.filter((p) => p.bot)
  const old = [...BOT_ITEMS, ...Object.entries(botData || {}).filter(([, v]) => v.custom).map(([id, v]) => ({ id, ...v }))]
    .filter((b) => !saved.some((p) => p.id === b.id))
    .map((b) => ({ price: 0, desc: '', ...b, ...(botData?.[b.id] || {}), qty: null, until: 0, wa: owner || '' }))
  const ownerSales = owner ? await store.get(SALES(owner)) : null
  const full = saved.filter((p) => !p.until || p.until > Date.now() || me?.owner)
    .map((p) => ({ id: p.id, name: p.name, price: p.price, desc: p.desc, qty: stockOf(p), until: p.until || 0, wa: p.wa, img: p.img, at: p.at, instant: !!p.instant, sold: p.sold || 0, pay: p.pay || '', rev: p.rev || 0, items: me?.owner ? (p.items || []).join('\n') : undefined, mine: me?.number === p.owner, saved: true, coin: rateOf(p, ownerSales), ways: waysOf(p, ownerSales) }))
  const order = (id) => { const i = BOT_ITEMS.findIndex((x) => x.id === id); return i < 0 ? BOT_ITEMS.length : i }
  const bot = [...old, ...full].sort((a, b) => order(a.id) - order(b.id))
    .map((p) => ({ ...p, coin: p.saved ? p.coin : 0, bot: true, custom: !BOT_ITEMS.some((x) => x.id === p.id), seller: config.BotName || 'Bot' }))
  const orders = !me ? [] : ((await store.get(ORD)) || [])
    .filter((o) => o.buyer === me.number || o.seller === me.number)
    .map(({ buyer, seller, notified, ...o }) => ({ ...o, qris: o.status === 'bayar' && o.ext !== 'manual' ? sales.get(seller)?.qris || undefined : undefined, qrisId: o.status === 'bayar' ? profs.get(seller)?.pid : undefined, buying: buyer === me.number, selling: seller === me.number, buyerWa: seller === me.number ? buyer : undefined,
      data: buyer === me.number || seller === me.number ? o.data : undefined })).reverse()
  const botWa = phone(config.botNumber || process.env.BOT_NUMBER) || owner || ''
  return res.status(200).json({ ok: true, orders, botName: config.BotName || 'Bot', botWa, products, bot, me: me ? { name: me.name, number: maskNumber(me.number), seller: me.seller, owner: me.owner, wa: me.number, takeCoin: !!sales.get(me.number)?.takeCoin, qris: !!sales.get(me.number)?.qris, coinRate: sales.get(me.number)?.coinRate || 1, saldo: profs.get(me.number)?.saldo ?? null, coin: profs.get(me.number)?.coin ?? null, ...face(profs.get(me.number)) } : null })
}

function readImage(v) {
  const m = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(v || ''))
  if (!m) return null
  const b = Buffer.from(m[1], 'base64')
  if (!b.length || b.length > MAX_IMG) return null
  const mime = b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x52 && b[8] === 0x57 ? 'image/webp' : null
  return mime ? { mime, b64: b.toString('base64') } : null
}

async function save(res, me, b) {
  const bot = !!b.bot
  if (bot && !me.owner) return bad(res, 'Khusus owner bot.', 403)
  if (!me.seller) return bad(res, 'Akunmu bukan seller.', 403)
  const legacy = bot ? (await store.get(BOT)) || {} : {}
  const name = text(b.name, 60), desc = text(b.desc, 300), price = money(b.price), wa = phone(b.wa || me.number)
  if (name.length < 3) return bad(res, 'Nama produk minimal 3 huruf.')
  if (price === null || price < 1) return bad(res, 'Harga harus angka lebih dari 0.')
  if (!wa) return bad(res, 'Nomor WhatsApp tidak valid.')
  const lim = limits(b)
  if (lim.error) return bad(res, lim.error)
  let img = null
  if (b.image) { img = readImage(b.image); if (!img) return bad(res, 'Gambar tidak valid atau terlalu besar.') }
  const cat = CATS.includes(b.cat) ? b.cat : 'lainnya', instant = !!b.instant, items = instant ? lines(b.items) : [], pay = text(b.pay, 300)
  const methods = Array.isArray(b.methods) ? WAYS.filter((w) => b.methods.includes(w)) : null
  const rate = Math.floor(Number(b.coinRate))
  if (methods) {
    if (!methods.length) return bad(res, 'Aktifkan minimal satu metode pembayaran.')
    if (methods.includes('coin') && !(rate >= 1 && rate <= 1e6)) return bad(res, 'Nilai 1 coin harus Rp 1 sampai Rp 1.000.000.')
    if (methods.includes('coin') && b.agree !== true) return bad(res, 'Setujui dulu bahwa coin tidak bisa dicairkan.')
    if (methods.includes('qris') && !(await store.get(SALES(me.number)))?.qris) return bad(res, 'Upload dulu gambar QRIS.')
    if (methods.includes('manual') && !pay) return bad(res, 'Isi cara bayar untuk transfer manual.')
  }
  const id = b.id ? text(b.id, 32) : newId(8)
  const ver = img ? Date.now() : null
  const out = await mutate(async (list) => {
    let p = list.find((x) => x.id === id)
    // produk bot bawaan / lama yang belum pernah disimpan lewat editor ini dibuat dengan id yang sama
    const first = bot && !p && (BOT_ITEMS.some((x) => x.id === id) || !!legacy[id]?.custom)
    if (b.id && !first) {
      if (!p || !!p.bot !== bot || (!bot && p.owner !== me.number)) return { error: 'Produk tidak ditemukan.', status: 404 }
    } else {
      if (list.length >= MAX_TOTAL) return { error: 'Toko sudah penuh.', status: 409 }
      if (!bot && list.filter((x) => !x.bot && x.owner === me.number).length >= MAX_PER_SELLER) return { error: `Maksimal ${MAX_PER_SELLER} produk per seller.`, status: 409 }
      list.push((p = { id, owner: me.number, img: 0, at: Date.now() }))
    }
    // stok instan berubah (ada penjualan) sejak form dibuka → jangan kembalikan kode yang sudah terkirim
    if (b.id && !first && (p.rev || 0) !== Number(b.rev || 0)) return { error: 'Stok baru saja berubah. Tutup form lalu buka lagi.', status: 409 }
    Object.assign(p, { name, desc, price, wa, ...lim, cat, instant, items, pay, rev: (p.rev || 0) + 1 })
    if (methods) Object.assign(p, { methods, coinRate: methods.includes('coin') ? rate : 0 })
    if (bot) Object.assign(p, { bot: true, owner: me.number })
    if (instant) p.qty = null
    delete p.stock
    if (ver) { await store.set('toko:img:' + id, img, TTL); p.img = ver }
    else if (b.image === '' && p.img) { await store.del('toko:img:' + id); p.img = 0 }
    return { list }
  })
  return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true })
}

async function handler(req, res) {
  applyHeaders(res)
  res.setHeader('Cache-Control', 'no-store')
  const a = String(req.query?.a || '')
  const b = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    if (!a) {
      if (req.method !== 'POST') return bad(res, 'Method not allowed', 405)
      if (await limited(req, res, 'tk', 120, 60)) return
      if (!validApiKey(String(b.apikey || ''))) { await limited(req, res, 'tk-bad', 10, 600); return bad(res, 'Apikey salah', 401) }
      const from = digits(b.from), to = digits(b.to)
      if (b.action === 'purge') {
        // keep = semua nomor yang masih ada di database bot; data nomor lain dianggap yatim
        const keep = new Set((Array.isArray(b.keep) ? b.keep : []).map(digits).filter(Boolean))
        if (!keep.size) return bad(res, 'Daftar nomor kosong, pembersihan dibatalkan.')
        const [accts, profs, list] = await Promise.all([store.scan('acct:n:'), store.scan('toko:prof:'), load()])
        const all = new Set([...accts.map((k) => k.slice(7)), ...profs.map((k) => k.slice(10)), ...list.map((p) => p.owner)])
        const gone = [...all].filter((n) => !keep.has(n))
        if (b.apply !== true) return res.status(200).json({ ok: true, found: gone.length, total: all.size })
        if (gone.length > all.size / 2 && b.force !== true) return bad(res, `Terlalu banyak (${gone.length} dari ${all.size}). Cek database bot dulu.`, 409)
        const batch = gone.slice(0, 40), drop = new Set(batch), images = []
        const out = await mutate(async (items, orders) => {
          for (let i = items.length - 1; i >= 0; i--) if (drop.has(items[i].owner)) images.push(items.splice(i, 1)[0].id)
          // pesanan yang dananya masih ditahan tidak boleh hilang
          for (let i = orders.length - 1; i >= 0; i--) if (orders[i].money !== 'held' && (drop.has(orders[i].seller) || (drop.has(orders[i].buyer) && !OPEN.includes(orders[i].status)))) orders.splice(i, 1)
          return { list: items }
        })
        if (out.error) return bad(res, out.error, out.status)
        for (const id of images) await store.del('toko:img:' + id)
        for (const n of batch) {
          const p = await store.get(PROF(n))
          if (p?.pid) { await store.del('toko:ava:' + p.pid); await store.del('toko:qris:' + p.pid) }
          await endAllSessions(n); await removeAccount(n); await store.del(PROF(n)); await store.del(SALES(n))
        }
        return res.status(200).json({ ok: true, removed: batch.length, left: gone.length - batch.length })
      }
      if (b.action === 'profile') {
        const number = digits(b.number)
        if (!number) return bad(res, 'number wajib diisi')
        const p = (await store.get(PROF(number))) || { pid: newId(8) }
        if (b.name !== undefined) p.name = text(b.name, 40)
        if (b.bio !== undefined) p.bio = text(b.bio, 160)
        for (const k of ['saldo', 'coin']) if (b[k] !== undefined) p[k] = Math.max(0, Math.floor(Number(b[k])) || 0)
        if (b.frame !== undefined) p.frame = /^[\w-]+\.(png|gif|webp)$/.test(b.frame) ? b.frame : ''
        if (b.avatar !== undefined) {
          const img = readImage(b.avatar)
          if (b.avatar && !img) return bad(res, 'avatar harus data URL png/jpg/webp maksimal 180 KB')
          if (img) { await store.set('toko:ava:' + p.pid, img, TTL); p.img = Date.now() } else p.img = 0
        }
        await store.set(PROF(number), p, TTL)
        return res.status(200).json({ ok: true })
      }
      // notifikasi pesanan untuk bot: ambil yang belum dikirim, lalu tandai (ack) setelah terkirim
      if (b.action === 'events') {
        if (((await store.get(ORD)) || []).some((o) => stale(o) || due(o))) await mutate(async (list) => ({ list }))
        const fresh = Date.now() - NOTIFY_TTL
        const events = ((await store.get(ORD)) || []).filter((o) => (o.changedAt || o.at) > fresh && o.notified !== o.status).flatMap((o) => {
          // pembeli: barang dikirim (dan pembatalan); penjual: sudah dibayar, perlu dicek, komplain, selesai
          const roles = o.status === 'dikirim' ? (o.auto ? ['buyer', 'seller'] : ['buyer'])
            : o.status === 'batal' ? ['buyer']
            : ['cek', 'komplain', 'proses'].includes(o.status) || (o.status === 'selesai' && o.tellDone) ? ['seller'] : []
          return roles.map((role) => ({ id: o.id, status: o.status, role, to: o[role], auto: !!o.autoDone, name: o.name, n: o.n, total: o.total, method: o.method || 'manual', ...parts(o), rest: o.rest || 0, buyer: o.buyer, seller: o.seller }))
        }).slice(0, 10)
        const all = (await store.get(ORD)) || []
        const wallet = all.flatMap((o) => {
          if (!isWallet(o)) return []
          const kind = o.status === 'potong' ? 'debit'
            : o.money !== 'held' ? ''
            : o.status === 'selesai' || (o.status === 'dikirim' && o.sentAt < Date.now() - 86400000) ? 'release'
            : o.status === 'batal' ? 'refund' : ''
          return kind ? [{ id: o.id, kind, buyer: o.buyer, seller: o.seller, name: o.name, n: o.n, ...parts(o) }] : []
        }).slice(0, 50)
        return res.status(200).json({ ok: true, events, wallet })
      }
      if (b.action === 'money') {
        let result = 'ok'
        const out = await mutate(async (list, orders) => {
          result = 'ok'
          const o = orders.find((x) => x.id === String(b.id) && isWallet(x))
          if (!o) { result = 'refund'; return { list } }
          if (b.kind === 'release') { if (o.money === 'held') Object.assign(o, { money: 'released', autoDone: o.status === 'dikirim', status: 'selesai' }) }
          else if (b.kind === 'refund') { if (o.money === 'held') o.money = 'refunded' }
          else if (o.status !== 'potong') { if (o.money !== 'held' && o.money !== 'released') result = 'refund' }
          else if (b.fail) Object.assign(o, { status: 'batal', data: text(b.fail, 200) })
          else {
            const p = list.find((x) => x.id === o.pid)
            const have = p ? stockOf(p) : 0
            if (!p || (have !== null && have < o.n) || !!p.instant !== o.instant) { Object.assign(o, { status: 'batal', data: 'Stok habis atau produk berubah. Saldo / coin dikembalikan.' }); result = 'refund' }
            else if (o.rest > 0) Object.assign(o, { status: 'bayar', money: 'held' })
            else {
              if (o.instant) { Object.assign(o, { data: p.items.splice(0, o.n).join('\n'), status: 'dikirim', auto: true, sentAt: Date.now() }); p.rev = (p.rev || 0) + 1 }
              else { if (have !== null) p.qty = have - o.n; o.status = 'proses' }
              p.sold = (p.sold || 0) + o.n
              o.money = 'held'
            }
          }
          return { list }
        })
        return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true, result })
      }
      if (b.action === 'ack') {
        const done = new Map((Array.isArray(b.done) ? b.done : []).slice(0, 20).map((x) => [String(x.id), String(x.status)]))
        const out = await mutate(async (list, orders) => {
          for (const o of orders) if (done.has(o.id)) o.notified = done.get(o.id)
          return { list }
        })
        return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true })
      }
      if (b.action !== 'moveSeller' || !from || !to) return bad(res, 'action tidak dikenal')
      const prof = await store.get(PROF(from))
      if (prof) { await store.set(PROF(to), prof, TTL); await store.del(PROF(from)) }
      const sale = await store.get(SALES(from))
      if (sale) { await store.set(SALES(to), sale, TTL); await store.del(SALES(from)) }
      const out = await mutate(async (list, orders) => {
        for (const o of orders) { if (o.buyer === from) o.buyer = to; if (o.seller === from) { o.seller = to; if (o.wa === from) o.wa = to } }
        for (const p of list) if (p.owner === from) { p.owner = to; if (p.wa === from) p.wa = to }
        return { list }
      })
      return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true })
    }
    if (a === 'ava' || a === 'img' || a === 'qris') {
      if (await limited(req, res, 'tkimg', 900, 60)) return
      const img = await store.get(`toko:${a}:` + String(req.query.id || '').replace(/[^a-z0-9]/g, '').slice(0, 32))
      if (!img) return bad(res, 'Gambar tidak ada', 404)
      res.setHeader('Content-Type', img.mime)
      res.setHeader('Cache-Control', 'public, max-age=86400') // URL memuat versi (&v=)
      return res.end(Buffer.from(img.b64, 'base64'))
    }
    if (browserOnly(req, res)) return
    if (await limited(req, res, 'tkb', 300, 60)) return
    if (a === 'list') return await listing(req, res)
    if (req.method !== 'POST') return bad(res, 'Method not allowed', 405)
    const me = await who(req, res)
    if (!me) return bad(res, 'Sesi berakhir, silakan masuk lagi.', 401)
    if (a === 'save') return await save(res, me, b)
    if (a === 'setting') {
      if (!me.seller) return bad(res, 'Akunmu bukan seller.', 403)
      const take = b.takeCoin === true, rate = Math.floor(Number(b.coinRate))
      if (take && !(rate >= 1 && rate <= 1e6)) return bad(res, 'Nilai 1 coin harus Rp 1 sampai Rp 1.000.000.')
      if (take && b.agree !== true) return bad(res, 'Centang dulu persetujuan bahwa coin tidak bisa ditarik.')
      const s = (await store.get(SALES(me.number))) || {}
      if (b.takeCoin !== undefined) s.takeCoin = take
      if (take) s.coinRate = rate
      if (b.qris !== undefined) {
        const pr = await store.get(PROF(me.number))
        if (!pr?.pid) return bad(res, 'Profil belum siap, muat ulang halaman.')
        if (b.qris) {
          const img = readImage(b.qris)
          if (!img) return bad(res, 'Gambar QRIS tidak valid atau terlalu besar.')
          await store.set('toko:qris:' + pr.pid, img, TTL); s.qris = Date.now()
        } else { await store.del('toko:qris:' + pr.pid); delete s.qris }
      }
      await store.set(SALES(me.number), s, TTL)
      return res.status(200).json({ ok: true })
    }
    if (a === 'order') {
      const n = Math.floor(Number(b.n || 1))
      if (!(n >= 1 && n <= 20)) return bad(res, 'Jumlah harus 1 sampai 20.')
      const useSaldo = b.useSaldo === true, useCoin = b.useCoin === true
      const have = useSaldo || useCoin ? (await store.get(PROF(me.number))) || {} : {}
      const out = await mutate(async (list, orders) => {
        const req = text(b.req, 40)
        if (req && orders.some((o) => o.buyer === me.number && o.req === req)) return { list } // permintaan yang sama terkirim dua kali
        const p = list.find((x) => x.id === text(b.id, 32))
        if (!p || (p.until && p.until <= Date.now()) || (!p.bot && !(await getAccount(p.owner))?.seller && p.owner !== (await store.get('toko:owner')))) return { error: 'Produk tidak tersedia.', status: 404 }
        if (p.owner === me.number) return { error: 'Tidak bisa membeli produk sendiri.' }
        if (stockOf(p) !== null && stockOf(p) < n) return { error: 'Stok tidak cukup.', status: 409 }
        if (orders.filter((o) => o.buyer === me.number && OPEN.includes(o.status)).length >= 10) return { error: 'Selesaikan dulu pesananmu yang masih berjalan.', status: 409 }
        const total = p.price * n
        const sale = await store.get(SALES(p.owner))
        const ways = waysOf(p, sale), rate = rateOf(p, sale)
        if (useCoin && (!ways.includes('coin') || !rate)) return { error: 'Produk ini tidak menerima coin.', status: 409 }
        if (useSaldo && !ways.includes('saldo')) return { error: 'Produk ini tidak menerima saldo.', status: 409 }
        // urutan potong: coin dulu (tidak bisa dicairkan), lalu saldo, sisanya QRIS / transfer
        const coin = useCoin ? Math.min(have.coin || 0, Math.ceil(total / rate)) : 0
        const afterCoin = total - Math.min(total, coin * rate)
        const saldo = useSaldo ? Math.min(have.saldo || 0, afterCoin) : 0
        const rest = afterCoin - saldo
        const method = coin || saldo ? 'dompet' : ''
        let ext = ''
        if (rest > 0) {
          const open = ways.filter((w) => w === 'qris' || w === 'manual')
          if (!open.length) return { error: 'Saldo / coin kamu belum cukup, dan produk ini tidak menerima QRIS / transfer.', status: 409 }
          ext = String(b.ext || '') || (open.length === 1 ? open[0] : '')
          if (!open.includes(ext)) return { error: 'Pilih QRIS atau transfer manual untuk membayar sisanya.', status: 409 }
        }
        orders.push({ ...(req ? { req } : {}), ...(method ? { method, rest } : {}), ...(coin ? { coin } : {}), ...(saldo ? { saldo } : {}), id: newId(8), pid: p.id, name: p.name, n, total, ext, instant: !!p.instant, pay: ext === 'manual' ? p.pay || '' : '', wa: p.wa, buyer: me.number, seller: p.owner, status: method ? 'potong' : 'bayar', data: '', at: Date.now() })
        if (orders.length > 600) { const i = orders.findIndex((o) => !OPEN.includes(o.status) && o.money !== 'held'); if (i < 0) return { error: 'Antrean pesanan penuh.', status: 409 }; orders.splice(i, 1) }
        return { list }
      })
      return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true })
    }
    if (a === 'act') {
      const out = await mutate(async (list, orders) => {
        const o = orders.find((x) => x.id === text(b.id, 32)), act = String(b.act)
        const buy = o?.buyer === me.number, sell = o?.seller === me.number
        const is = (...s) => s.includes(o.status)
        if (!buy && !sell) return { error: 'Pesanan tidak ditemukan.', status: 404 }
        if (act === 'paid' && buy && is('bayar')) o.status = 'cek'
        else if (act === 'cancel' && ((buy && is('bayar', 'potong')) || (sell && is('bayar', 'cek')) || (sell && isWallet(o) && is('proses', 'komplain')))) o.status = 'batal'
        else if (act === 'done' && buy && is('dikirim', 'komplain')) o.status = 'selesai'
        else if (act === 'complain' && buy && is('dikirim')) o.status = 'komplain'
        else if (act === 'send' && sell && is('proses', 'komplain')) {
          const data = String(b.data || '').split('\n').map((x) => text(x, 300)).join('\n').trim().slice(0, 2000)
          if (!data) return { error: 'Isi dulu kode, link, atau keterangan pengiriman.' }
          Object.assign(o, { data, status: 'dikirim', sentAt: Date.now() })
        } else if (act === 'confirm' && sell && is('bayar', 'cek')) {
          const p = list.find((x) => x.id === o.pid)
          const have = p ? stockOf(p) : 0
          if (!p || (have !== null && have < o.n) || !!p.instant !== o.instant) return { error: 'Stok tidak cukup atau produk berubah. Tambah stok atau batalkan pesanan.', status: 409 }
          if (o.instant) { o.data = p.items.splice(0, o.n).join('\n'); o.status = 'dikirim'; o.sentAt = Date.now(); p.rev = (p.rev || 0) + 1 }
          else { if (have !== null) p.qty = have - o.n; o.status = 'proses' }
          p.sold = (p.sold || 0) + o.n
        } else return { error: 'Status pesanan sudah berubah. Muat ulang.', status: 409 }
        return { list }
      })
      return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true })
    }
    if (a === 'del') {
      const id = text(b.id, 32)
      const legacy = me.owner ? (await store.get(BOT)) || {} : {}
      const out = await mutate(async (list, orders) => {
        if (orders.some((o) => o.pid === id && OPEN.includes(o.status) && (o.seller === me.number || me.owner))) return { error: 'Masih ada pesanan berjalan untuk produk ini.', status: 409 }
        const i = list.findIndex((x) => x.id === id && (x.bot ? me.owner : x.owner === me.number))
        if ((i < 0 && !legacy[id]?.custom) || !me.seller) return { error: 'Produk tidak ditemukan.', status: 404 }
        if (i >= 0) list.splice(i, 1)
        return { list }
      })
      if (out.error) return bad(res, out.error, out.status)
      if (legacy[id]) { delete legacy[id]; await store.set(BOT, legacy, TTL) }
      await store.del('toko:img:' + id)
      return res.status(200).json({ ok: true })
    }
    if (a === 'sold') {
      const id = text(b.id, 32)
      const out = await mutate(async (list) => {
        const p = list.find((x) => x.id === id && x.owner === me.number)
        if (!p || !me.seller) return { error: 'Produk tidak ditemukan.', status: 404 }
        const qty = stockOf(p)
        if (p.instant || !qty) return { error: 'Stok sudah habis atau tidak dibatasi.', status: 409 }
        p.qty = qty - 1
        return { list }
      })
      return out.error ? bad(res, out.error, out.status) : res.status(200).json({ ok: true })
    }
    return bad(res, 'aksi tidak dikenal')
  } catch (e) {
    return fail(res, 'toko', e)
  }
}
export default guarded('toko', handler)
