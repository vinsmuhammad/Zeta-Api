// Web store (/store). Sumber untuk public/setting/store.js (npm run bundle).
import { $, h, esc, request, loginCard, logout } from './account.js'

const CATS = [
  { id: 'seller', name: 'Seller', note: 'Produk dari para seller' },
  { id: 'bot', name: 'Produk Bot', note: 'Sewa dan premium' },
  { id: 'coin', name: 'Coin', note: 'Segera hadir', soon: true },
  { id: 'saldo', name: 'Saldo', note: 'Segera hadir', soon: true }
]
const app = $('#app')
let data, query = '', sort = 'new'
const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID')
const api = (a, body) => request('/api/toko?a=' + a, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body && JSON.stringify(body) }, { retries: body ? 0 : 2, timeout: 30000 })
const current = () => { const x = location.hash.slice(1); return x === 'mine' && data.me?.seller ? x : x === 'login' && !data.me ? x : CATS.some((c) => c.id === x) ? x : 'seller' }
const wa = (num, msg) => `https://wa.me/${num}?text=${encodeURIComponent(msg)}`
function toast(msg) { const t = h(`<div class="toast" role="status">${esc(msg)}</div>`); document.body.append(t); setTimeout(() => t.remove(), 3000) }

const expired = (p) => !!p.until && p.until <= Date.now()
const available = (p) => p.qty !== 0 && !expired(p)
const closed = (p) => (expired(p) ? 'Waktu habis' : 'Stok habis')
function left(until) {
  const m = Math.ceil((until - Date.now()) / 60000)
  if (m <= 0) return 'Waktu habis'
  const d = Math.floor(m / 1440), j = Math.floor((m % 1440) / 60)
  return 'Berakhir dalam ' + (d ? `${d} hari ${j} jam` : j ? `${j} jam ${m % 60} menit` : `${m} menit`)
}
const badges = (p) => {
  const out = (p.qty === null ? '' : `<span>${p.qty ? `Sisa stok ${p.qty}` : 'Stok habis'}</span>`) + (p.until ? `<span data-until="${p.until}">${left(p.until)}</span>` : '')
  return out && `<div class="limits">${out}</div>`
}
const localTime = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')
const limitFields = (p) => `<label>Stok terbatas (kosongkan jika tidak dibatasi)<input name="qty" type="number" min="0" max="100000" value="${p?.qty ?? ''}"></label>
  <label>Waktu terbatas, berakhir pada (kosongkan jika tidak dibatasi)<input name="until" type="datetime-local" value="${localTime(p?.until > Date.now() ? p.until : 0)}"></label>`
const limitValues = (f) => ({ qty: f.qty.value, until: f.until.value ? new Date(f.until.value).getTime() : 0 })

function card(p, mine) {
  const el = h(`<article class="item ${available(p) ? '' : 'out'}">
    <div class="pic">${p.img ? `<img alt="" loading="lazy" src="/api/toko?a=img&id=${p.id}&v=${p.img}">` : `<span>${esc([...p.name][0].toUpperCase())}</span>`}</div>
    <div class="body"><h3>${esc(p.name)}</h3><p class="by">${mine ? (available(p) ? 'Tersedia' : closed(p)) : esc(p.seller)}</p>
    ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ''}${badges(p)}<div class="tag">${rupiah(p.price)}</div>
    <div class="acts"></div></div></article>`)
  const acts = $('.acts', el)
  if (mine) {
    const edit = h('<button class="btn">Edit</button>'), del = h('<button class="btn danger">Hapus</button>')
    edit.onclick = () => productForm(p)
    del.onclick = () => dialog(`<h2>Hapus produk?</h2><p>“${esc(p.name)}” akan dihapus permanen.</p>`, 'Hapus', () => api('del', { id: p.id }), 'Produk dihapus')
    acts.append(edit, del)
    if (p.qty) {
      const sold = h('<button class="btn">Terjual 1</button>')
      sold.onclick = async () => { sold.disabled = true; const r = await api('sold', { id: p.id }); toast(r.ok ? 'Stok dikurangi 1' : r.error); await load() }
      acts.prepend(sold)
    }
  } else acts.append(available(p) ? h(`<a class="btn pri" target="_blank" rel="noopener noreferrer" href="${wa(p.wa, `Halo, saya mau beli "${p.name}" (${rupiah(p.price)}) dari ${data.botName} Store.`)}">Beli lewat WhatsApp</a>`) : h(`<span class="btn off">${closed(p)}</span>`))
  return el
}

function botCard(b) {
  const el = h(`<article class="plan"><h3>${esc(b.name)}</h3><p>${esc(b.desc)}</p>${badges(b)}<div class="tag">${b.price ? rupiah(b.price) : 'Tanya harga'}</div><div class="acts"></div></article>`)
  const acts = $('.acts', el)
  acts.append(!available(b) ? h(`<span class="btn off">${closed(b)}</span>`) : b.wa ? h(`<a class="btn pri" target="_blank" rel="noopener noreferrer" href="${wa(b.wa, `Halo, saya mau ${b.id === 'sewa' ? 'sewa bot' : 'beli premium'}.`)}">Pesan lewat WhatsApp</a>`) : h('<span class="btn off">Hubungi owner lewat bot</span>'))
  if (data.me?.owner) {
    const e = h('<button class="btn">Atur</button>')
    e.onclick = () => dialog(`<h2>${esc(b.name)}</h2><label>Harga (Rp, isi 0 untuk “Tanya harga”)<input name="price" type="number" min="0" value="${b.price}" required></label><label>Keterangan<textarea name="desc" maxlength="300">${esc(b.desc)}</textarea></label>${limitFields(b)}`, 'Simpan', (f) => api('bot', { id: b.id, price: f.price.value, desc: f.desc.value, ...limitValues(f) }), 'Pengaturan disimpan')
    acts.append(e)
  }
  return el
}

// dialog dengan form; action mengembalikan balasan API
function dialog(inner, label, action, done) {
  const d = h(`<dialog><form>${inner}<p class="err" role="alert"></p><div class="acts"><button type="button" class="btn" data-x>Batal</button><button class="btn pri">${label}</button></div></form></dialog>`)
  const f = $('form', d)
  $('[data-x]', d).onclick = () => d.close()
  d.onclose = () => d.remove()
  f.onsubmit = async (e) => {
    e.preventDefault()
    const btn = $('.pri', f); btn.disabled = true
    try {
      const r = await action(f.elements)
      if (!r.ok) throw new Error(r.error || 'Gagal. Coba lagi.')
      d.close(); toast(done); await load()
    } catch (x) { $('.err', f).textContent = x.message; btn.disabled = false }
  }
  document.body.append(d); d.showModal()
  return d
}

// gambar diperkecil di browser supaya hemat penyimpanan
async function shrink(file) {
  const bmp = await createImageBitmap(file)
  for (let dim = 900; dim >= 300; dim -= 200) {
    const k = Math.min(1, dim / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    let url = c.toDataURL('image/webp', 0.8)
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', 0.8)
    if (url.length < 230000) return url
  }
  throw new Error('Gambar terlalu besar.')
}

function productForm(p) {
  let remove = false
  const d = dialog(`<h2>${p ? 'Edit produk' : 'Tambah produk'}</h2>
    <label>Nama produk<input name="name" minlength="3" maxlength="60" required value="${esc(p?.name || '')}"></label>
    <label>Harga (Rp)<input name="price" type="number" min="1" max="1000000000" required value="${p?.price || ''}"></label>
    <label>Deskripsi<textarea name="desc" maxlength="300">${esc(p?.desc || '')}</textarea></label>
    <label>WhatsApp untuk pembeli (tampil di tombol beli)<input name="wa" inputmode="tel" required value="${esc(p?.wa || data.me.wa)}"></label>
    <label>Foto produk (opsional)<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label>
    ${p?.img ? '<button type="button" class="btn" data-rm>Hapus foto</button>' : ''}
    ${limitFields(p)}`,
  p ? 'Simpan' : 'Tambah', async (f) => api('save', { id: p?.id, name: f.name.value, price: f.price.value, desc: f.desc.value, wa: f.wa.value, ...limitValues(f), image: f.photo.files[0] ? await shrink(f.photo.files[0]) : remove ? '' : undefined }), p ? 'Perubahan disimpan' : 'Produk ditambahkan')
  const rm = $('[data-rm]', d)
  if (rm) rm.onclick = () => { remove = true; rm.textContent = 'Foto akan dihapus'; rm.disabled = true }
}

function sellerGrid(box) {
  const q = query.toLowerCase()
  const list = data.products.filter((p) => !expired(p) && `${p.name} ${p.seller} ${p.desc}`.toLowerCase().includes(q))
    .sort((a, b) => available(b) - available(a) || (sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : b.at - a.at))
  box.replaceChildren(...list.map((p) => card(p)))
  if (!list.length) box.append(h(`<p class="empty">${data.products.length ? 'Tidak ada produk yang cocok. Coba kata lain.' : 'Belum ada produk dari seller.'}</p>`))
}

function render() {
  const view = current(), me = data.me
  document.title = `${data.botName} Store`
  const counts = { seller: data.products.filter((p) => !expired(p)).length, bot: data.bot.length }
  const page = h(`<div class="shell">
    <header><a class="logo" href="#seller">${esc(data.botName)} Store</a><div class="user"></div></header>
    <section class="hero"><h1>Mau cari apa hari ini?</h1></section>
    <nav aria-label="Kategori">${CATS.map((c, i) => `<a href="#${c.id}" class="${view === c.id ? 'on' : ''} ${c.soon ? 'soon' : ''}" ${view === c.id ? 'aria-current="page"' : ''}><i>${i + 1}</i><b>${c.name}</b><small>${c.soon ? c.note : `${counts[c.id]} produk`}</small></a>`).join('')}</nav>
    <main></main></div>`)
  const user = $('.user', page), main = $('main', page)
  if (me) {
    if (me.seller) user.append(h('<a class="btn pri" href="#mine">Produk saya</a>'))
    const out = h('<button class="btn">Keluar</button>')
    out.onclick = async () => { const r = await logout(); if (!r.ok) return toast(r.error || 'Gagal keluar'); location.hash = 'seller'; load() }
    user.append(out)
  } else user.append(h('<a class="btn" href="#login">Masuk</a>'))

  if (view === 'login') {
    main.append(loginCard({ title: 'Masuk', lead: 'Seller perlu masuk untuk mengelola produk.', cls: 'login', onDone: async () => { history.replaceState(null, '', '#seller'); await load() } }))
  } else if (view === 'mine') {
    const mine = data.products.filter((p) => p.mine)
    const add = h('<button class="btn pri">Tambah produk</button>')
    add.onclick = () => productForm()
    const bar = h(`<div class="bar"><h2>Produk saya (${mine.length}/30)</h2></div>`); bar.append(add)
    const grid = h('<div class="grid"></div>')
    grid.append(...mine.map((p) => card(p, true)))
    if (!mine.length) grid.append(h('<p class="empty">Etalasemu masih kosong. Tekan “Tambah produk” untuk mulai berjualan.</p>'))
    main.append(bar, grid)
  } else if (view === 'seller') {
    const bar = h(`<div class="bar"><input type="search" placeholder="Cari produk atau seller" aria-label="Cari produk" value="${esc(query)}"><select aria-label="Urutkan"><option value="new">Terbaru</option><option value="low">Termurah</option><option value="high">Termahal</option></select></div>`)
    const grid = h('<div class="grid"></div>')
    $('input', bar).oninput = (e) => { query = e.target.value; sellerGrid(grid) }
    const sel = $('select', bar); sel.value = sort; sel.onchange = () => { sort = sel.value; sellerGrid(grid) }
    sellerGrid(grid); main.append(bar, grid)
  } else if (view === 'bot') {
    const box = h('<div class="plans"></div>'); box.append(...data.bot.map(botCard)); main.append(box)
  } else main.append(h(`<div class="coming"><h2>${view === 'coin' ? 'Coin' : 'Saldo'} segera hadir</h2><p>Kategori ini sedang disiapkan. Sementara itu, lihat produk dari seller atau produk bot.</p><a class="btn pri" href="#seller">Lihat produk seller</a></div>`))
  app.replaceChildren(page)
}

async function load() {
  const r = await api('list')
  if (r.ok) { data = r; return render() }
  app.replaceChildren(h(`<div class="coming"><h2>Toko belum bisa dibuka</h2><p>${esc(r.error)}</p><button class="btn pri">Coba lagi</button></div>`))
  $('button', app).onclick = load
}
// hitung mundur diperbarui tiap 15 detik; begitu ada yang habis, tampilan disusun ulang
setInterval(() => {
  let ended = false
  for (const el of app.querySelectorAll('[data-until]')) {
    const text = left(Number(el.dataset.until))
    if (text === 'Waktu habis' && el.textContent !== text) ended = true
    el.textContent = text
  }
  if (ended) render()
}, 15000)
addEventListener('hashchange', () => data && render())
load()
