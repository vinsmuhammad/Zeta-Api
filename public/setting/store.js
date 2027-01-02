var d=(e,a=document)=>a.querySelector(e),c=e=>{let a=document.createElement("template");return a.innerHTML=e.trim(),a.content.firstElementChild},u=e=>String(e??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),U=e=>new Promise(a=>setTimeout(a,e)),_={431:"Data cookie browser untuk situs ini terlalu besar sehingga ditolak server. Hapus cookie situs ini (Chrome: ikon di kiri address bar \u2192 Setelan situs \u2192 Hapus data), lalu muat ulang halaman.",403:"Akses ditolak server (mungkin diblokir firewall / proteksi hosting).",404:"Alamat API tidak ditemukan di server.",413:"Data terlalu besar.",429:"Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.",500:"Server sedang bermasalah.",502:"Server sedang sibuk.",503:"Server sedang tidak tersedia.",504:"Server terlalu lama merespons (timeout)."},F=e=>`${_[e]||"Server membalas dengan data yang tidak terbaca."} (HTTP ${e}) Coba lagi sebentar lagi.`,z=e=>!!e&&!e.ok&&(e.code==="NETWORK"||e.code==="TIMEOUT"||e.code==="BAD_RESPONSE"||e.http>=500);function J(){let e=document.cookie.split(";").map(l=>l.split("=")[0].trim()).filter(Boolean),a=location.pathname.split("/").filter(Boolean),o=["/",...a.map((l,i)=>"/"+a.slice(0,i+1).join("/"))],n=location.hostname,t=["",n,"."+n];for(let l of e)for(let i of o)for(let s of t)document.cookie=`${l}=; Max-Age=0; Path=${i}${s?"; Domain="+s:""}`;return e.length}async function T(e,a={},o={}){let n=await D(e,a,o);return n.http===431&&J()>0?D(e,a,o):n}async function D(e,a={},{timeout:o=2e4,retries:n=0}={}){for(let t=0;;t++){let l=new AbortController,i=setTimeout(()=>l.abort(),o),s;try{let r=await fetch(e,{...a,signal:l.signal,cache:"no-store",credentials:"same-origin"}),b=await r.text(),p=null;try{p=b?JSON.parse(b):null}catch{}s=p&&typeof p=="object"&&!Array.isArray(p)?{http:r.status,...p}:{http:r.status,ok:!1,code:"BAD_RESPONSE",error:F(r.status)}}catch(r){s=r?.name==="AbortError"?{http:0,ok:!1,code:"TIMEOUT",error:"Server terlalu lama merespons. Periksa koneksi lalu coba lagi."}:{http:0,ok:!1,code:"NETWORK",error:"Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi."}}finally{clearTimeout(i)}if(s.ok||t>=n||!z(s))return s;await U(500*(t+1))}}function $(e,a){let o=!!a||e==="logout";return T("/api/account?a="+e,{method:o?"POST":"GET",headers:{"Content-Type":"application/json","X-Zeta-Client":"1"},body:a?JSON.stringify(a):e==="logout"?"{}":void 0},{retries:o?0:2,timeout:e==="login"||e==="resend"?3e4:2e4})}var j=()=>$("logout");function K({brand:e="",title:a="Masuk",lead:o="",who:n="",whoLabel:t="Akun",onDone:l,hint:i="",cls:s=""}){let r=c(`<form class="card ${s}" autocomplete="on"><div class="brand">${u(e)}</div><h1>${u(a)}</h1>${o?`<p>${o}</p>`:""}
    ${n?`<div class="who"><span>${u(t)}</span><b>${u(n)}</b></div>`:""}
    <label class="f" for="lg-em">Nomor telepon</label>
    <input type="tel" id="lg-em" name="email" autocomplete="username" placeholder="+62 812-3456-7890" required>
    <label class="f" for="lg-pw">Password akun</label>
    <input type="password" id="lg-pw" name="password" autocomplete="current-password" placeholder="Password akun bot (bukan password email)" required>
    <div class="err" id="lg-err" role="alert"></div>
    <button class="btn pri" style="width:100%;margin-top:10px">Masuk</button>
    <p class="hint">${i||"Belum punya akun? Ketik <b>.daftar</b> di bot. Lupa password? Ketik <b>.changepassword</b>."}</p></form>`);return r.onsubmit=async b=>{b.preventDefault();let p=d("#lg-err",r),g=d("button",r);if(g.disabled)return;let G=g.textContent;g.disabled=!0,g.textContent="Memproses\u2026",p.textContent="";let h;try{h=await $("login",{email:d("#lg-em",r).value,password:d("#lg-pw",r).value})}catch{h={ok:!1,error:"Terjadi kesalahan di browser. Muat ulang halaman lalu coba lagi."}}if(g.textContent=G,!h.ok){p.textContent=h.error||"Gagal masuk",g.disabled=!1;return}if(d("#lg-pw",r).value="",h.needCode)return V(r,h,l);g.disabled=!1,l(h.account)},r}function V(e,a,o){let{ticket:n}=a;e.innerHTML=`<div class="brand"></div><h1>Verifikasi email</h1>
    <p>Akun ini sedang login di <b>perangkat lain</b>. Kami mengirim kode 6 digit ke <b>${u(a.email)}</b> (cek juga folder Spam). Kalau kode benar, browser ini ikut login dan perangkat lain tetap login.</p>
    <label class="f" for="lg-cd">Kode verifikasi</label>
    <input type="text" id="lg-cd" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" style="letter-spacing:.35em;text-align:center;font-size:20px" autofocus>
    <div class="err" id="lg-err" role="alert"></div>
    <button class="btn pri" style="width:100%;margin-top:10px">Verifikasi &amp; masuk</button>
    <div class="row" style="justify-content:space-between;margin-top:10px"><button type="button" class="btn sm" id="lg-rs">Kirim ulang kode</button><button type="button" class="btn sm" id="lg-bk">Kembali</button></div>
    <p class="hint">Kode berlaku \xB1 ${a.minutes||10} menit. Bukan kamu yang login? Abaikan, lalu ketik <b>.changepassword</b> di bot.</p>`;let t=d("#lg-err",e),l=d("#lg-rs",e),i=60,s=()=>{i>0?(l.disabled=!0,l.textContent=`Kirim ulang (${i}s)`,i--,setTimeout(s,1e3)):(l.disabled=!1,l.textContent="Kirim ulang kode")};s(),d("#lg-cd",e).oninput=r=>{r.target.value=r.target.value.replace(/\D/g,"").slice(0,6)},d("#lg-bk",e).onclick=()=>location.reload(),l.onclick=async()=>{t.textContent="",l.disabled=!0;let r=await $("resend",{ticket:n});if(!r.ok){if(t.textContent=r.error||"Gagal mengirim ulang",r.code==="expired")return;l.disabled=!1;return}t.textContent="",i=60,s()},e.onsubmit=async r=>{r.preventDefault();let b=d("button",e);b.disabled=!0,t.textContent="";let p=await $("verify",{ticket:n,code:d("#lg-cd",e).value});if(!p.ok){t.textContent=p.error||"Kode salah",b.disabled=!1,p.code==="expired"&&(b.disabled=!0,setTimeout(()=>location.reload(),2500));return}o(p.account)}}
const root = d('#app')
const CAT = { akun: 'Akun', voucher: 'Voucher & redeem', item: 'Item & top up', joki: 'Joki & jasa', software: 'Software & link', lainnya: 'Lainnya' }
const ST = { potong: 'Memproses pembayaran', bayar: 'Menunggu pembayaran', cek: 'Menunggu konfirmasi', proses: 'Diproses', dikirim: 'Terkirim', komplain: 'Dikomplain', selesai: 'Selesai', batal: 'Dibatalkan' }
const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`
const ICON = { notif: svg('M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4'), home: svg('M4 11l8-7 8 7v9h-5v-6H9v6H4z'), mine: svg('M12 5v14M5 12h14'), orders: svg('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'), login: svg('M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6') }
let data, tab = 'all'
const f = { q: '', cat: '', min: '', max: '', instant: false, stock: false, time: false, sort: 'new' }
let openFilter = false
const rp = (n) => 'Rp ' + Number(n).toLocaleString('id-ID')
const coins = (n) => Number(n).toLocaleString('id-ID') + ' coin'
const NOCOIN = 'Coin tidak bisa ditarik atau ditukar menjadi uang, e-wallet, maupun saldo.'
// rincian pembayaran satu pesanan (termasuk format lama)
const EXT = { qris: 'QRIS', manual: 'Transfer manual' }
const extName = (o) => EXT[o.ext] || 'QRIS / transfer'
const paid = (o) => [o.coin ? coins(o.coin) : '', o.method === 'saldo' ? `Saldo ${rp(o.total)}` : o.saldo ? `Saldo ${rp(o.saldo)}` : '', o.method ? (o.rest ? `${extName(o)} ${rp(o.rest)}` : '') : `${extName(o)} ${rp(o.total)}`].filter(Boolean).join(' + ')
const toggle = (name, title, note) => `<label class="way"><span><b>${title}</b><small>${note}</small></span><input type="checkbox" role="switch" name="${name}"></label>`
const api = (a, body) => T('/api/toko?a=' + a, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: body && JSON.stringify(body) }, { retries: body ? 0 : 2, timeout: 3e4 })
const wa = (n, t) => `https://wa.me/${n}?text=${encodeURIComponent(t)}`
const usable = (p) => p.qty !== 0 && !(p.until && p.until <= Date.now())
const day = (t) => new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const local = (t) => (t > Date.now() ? new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '')
const avatar = (name, x) => `<span class="ava">${x?.ava ? `<img alt="" src="/api/toko?a=ava&id=${x.ava}">` : u([...(name || 'U')][0].toUpperCase())}${x?.frame ? `<img class="frame" alt="" src="/media/profile/frames/${encodeURIComponent(x.frame)}">` : ''}</span>`
const who = (p) => `<span class="seller">${avatar(p.seller, p.face)}<span>${u(p.seller)}</span></span>`
const num = (v, pre = '') => (v == null ? 'belum tersinkron' : pre + Number(v).toLocaleString('id-ID'))
const pic = (p) => `<div class="pic">${p.img ? `<img alt="" loading="lazy" src="/api/toko?a=img&id=${p.id}&v=${p.img}">` : u([...p.name][0].toUpperCase())}</div>`
const btn = (label, fn, cls = '') => { const b = c(`<button type="button" class="btn ${cls}">${label}</button>`); b.onclick = fn; return b }
function toast(t) { const e = c(`<div class="toast" role="status">${u(t)}</div>`); document.body.append(e); setTimeout(() => e.remove(), 3000) }

function modal(html, ok, send, done) {
  const m = c(`<dialog><form>${html}<p class="err" role="alert"></p><div class="acts"><button type="button" class="btn" data-x>Tutup</button>${ok ? `<button class="btn pri">${ok}</button>` : ''}</div></form></dialog>`)
  const form = d('form', m)
  d('[data-x]', m).onclick = () => m.close()
  m.onclose = () => m.remove()
  form.onsubmit = async (e) => {
    e.preventDefault()
    const b = d('.pri', form); b.disabled = true
    try {
      const r = await send(form.elements)
      if (!r.ok) throw new Error(r.error || 'Gagal. Coba lagi.')
      m.close(); toast(done); await load()
    } catch (x) { d('.err', form).textContent = x.message; b.disabled = false }
  }
  document.body.append(m); m.showModal(); return m
}

// coin baru aktif setelah peringatannya disetujui
function guardCoin(box, after) {
  box.onchange = () => {
    if (!box.checked) return after()
    box.checked = false; after()
    const w = c(`<dialog><h2>Peringatan coin</h2><p class="warn">${NOCOIN} Saldo berbeda dengan coin.</p><div class="acts"><button type="button" class="btn" data-no>Batal</button><button type="button" class="btn pri" data-yes>Saya mengerti</button></div></dialog>`)
    d('[data-no]', w).onclick = () => w.close()
    d('[data-yes]', w).onclick = () => { box.checked = true; w.close(); after() }
    w.onclose = () => w.remove()
    document.body.append(w); w.showModal()
  }
}

function detail(p) {
  const can = usable(p)
  const req = Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  const ways = p.ways || [], has = (w) => ways.includes(w)
  const buy = can && data.me && !p.mine && ways.length > 0
  const ext = ['qris', 'manual'].filter(has)
  const extRow = (w, i) => `<label class="way" data-ext><span><b>${EXT[w]}</b><small>${has('coin') || has('saldo') ? 'Bayar penuh atau sisanya' : 'Bayar ke penjual'}</small></span><input type="radio" name="ext" value="${w}" ${i ? '' : 'checked'}></label>`
  const names = { coin: 'Coin', saldo: 'Saldo', ...EXT }
  const m = modal(`${pic(p)}<h2>${u(p.name)}</h2><strong class="price">${rp(p.price)}</strong>
    ${p.bot ? '' : `<a class="visit" href="#seller-${p.sid}">${who(p)}<span>Lihat profil</span></a>`}
    <p class="meta">Terjual ${p.sold}, stok ${p.qty ?? 'tersedia'}</p>
    <p class="meta">Pembayaran: ${ways.map((w) => names[w]).join(', ') || 'belum diatur penjual'}</p>
    <p>${p.instant ? '<span class="tag">Kirim instan</span> Kode atau link otomatis muncul di pesanan begitu pembayaran dikonfirmasi.' : 'Dikirim manual oleh penjual setelah pembayaran dikonfirmasi.'}</p>
    <p class="pre">${u(p.desc)}</p>
    ${buy ? `<label>Jumlah<input name="n" type="number" min="1" max="${Math.min(20, p.qty ?? 20)}" value="1" required></label>
    <h3>Metode pembayaran</h3>
    <div class="ways">${has('coin') ? toggle('useCoin', 'Coin', `${num(data.me.coin)} coin, 1 coin = ${rp(p.coin)}`) : ''}
    ${has('saldo') ? toggle('useSaldo', 'Saldo bot', num(data.me.saldo, 'Rp ')) : ''}
    ${ext.map(extRow).join('')}</div>
    <dl class="sum" data-total></dl><p class="err" data-short></p>` : ''}`,
    buy ? 'Beli sekarang' : '',
    (el) => api('order', { id: p.id, n: el.n.value, useSaldo: !!el.useSaldo?.checked, useCoin: !!el.useCoin?.checked, ext: d('[name=ext]:checked:not(:disabled)', m)?.value || '', req }).then((r) => (r.ok && (location.hash = 'orders'), r)), 'Pesanan dibuat')
  const qty = d('[name=n]', m), useSaldo = d('[name=useSaldo]', m), useCoin = d('[name=useCoin]', m)
  if (qty) {
    const haveSaldo = Number(data.me.saldo) || 0, haveCoin = Number(data.me.coin) || 0
    if (useSaldo) useSaldo.disabled = !haveSaldo
    if (useCoin) useCoin.disabled = !haveCoin
    const sync = () => {
      const total = p.price * (Math.floor(+qty.value) || 1)
      // sama dengan hitungan server: coin dulu, lalu saldo, sisanya QRIS / transfer
      const coin = useCoin?.checked ? Math.min(haveCoin, Math.ceil(total / p.coin)) : 0
      const coinValue = Math.min(total, coin * (p.coin || 0))
      const saldo = useSaldo?.checked ? Math.min(haveSaldo, total - coinValue) : 0
      const rest = total - coinValue - saldo
      m.querySelectorAll('[data-ext]').forEach((row) => { d('input', row).disabled = !rest; row.classList.toggle('off', !rest) })
      const line = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`
      const way = EXT[d('[name=ext]:checked', m)?.value]
      d('[data-total]', m).innerHTML = line('Total harga', rp(total)) + (coin ? line(`Dipotong ${coins(coin)}`, '- ' + rp(coinValue)) : '') + (saldo ? line('Dipotong saldo', '- ' + rp(saldo)) : '') + line(!rest ? 'Sisa bayar' : way ? `Bayar via ${way}` : 'Kekurangan', rp(rest))
      const short = rest > 0 && !ext.length
      d('[data-short]', m).textContent = short ? 'Aktifkan metode di atas sampai total tertutup.' : ''
      d('.pri', m).disabled = short
    }
    qty.oninput = sync
    if (useSaldo) useSaldo.onchange = sync
    if (useCoin) useCoin.onchange = sync
    m.querySelectorAll('[name=ext]').forEach((r) => { r.onchange = sync })
    sync()
  }
  if (!data.me) d('.acts', m).append(c('<a class="btn pri" href="#login">Masuk untuk membeli</a>'))
  if (p.bot && data.me?.owner) d('.acts', m).append(btn('Atur', () => { m.close(); edit(p, true) }))
  // pakai kurung kurawal: onclick yang mengembalikan false membatalkan submit tombol Beli
  d('.acts', m).onclick = (e) => { if (e.target.tagName === 'A') m.close() }
}

function edit(p, bot = !!p?.bot) {
  let drop = false
  const has = (w) => (p?.ways || ['saldo', 'manual']).includes(w)
  const m = modal(`<h2>${p ? 'Edit' : 'Tambah'} produk ${bot ? 'bot' : 'seller'}</h2>
    <label>Nama produk<input name="name" minlength="3" maxlength="60" required value="${u(p?.name || '')}"></label>
    ${bot ? '' : `<label>Kategori<select name="cat">${Object.entries(CAT).map(([k, v]) => `<option value="${k}" ${p?.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`}
    <label>Harga (Rp)<input name="price" type="number" min="1" required value="${p?.price || ''}"></label>
    <label>Deskripsi<textarea name="desc" maxlength="300">${u(p?.desc || '')}</textarea></label>
    <h3>Metode pembayaran yang diterima</h3>
    <div class="ways">${[['coin', 'Coin', 'Tidak bisa dicairkan'], ['saldo', 'Saldo bot', 'Dipotong otomatis'], ['qris', 'QRIS', 'Scan gambar QRIS-mu'], ['manual', 'Transfer manual', 'Rekening, e-wallet, dll']].map(([k, t, n]) => `<label class="way"><span><b>${t}</b><small>${n}</small></span><input type="checkbox" role="switch" name="w_${k}" ${has(k) ? 'checked' : ''}></label>`).join('')}</div>
    <p class="hint">Metode yang aktif bisa digabung pembeli. Aktifkan satu saja untuk membatasi, misalnya coin only.</p>
    <div data-coin><label>Nilai 1 coin (Rp)<input name="coinRate" type="number" min="1" max="1000000" value="${p?.coin || data.me.coinRate}"></label><p class="warn">${NOCOIN}</p></div>
    <label data-qrisfile>Gambar QRIS ${data.me.qris ? '(sudah ada, pilih untuk mengganti)' : ''}<input name="qris" type="file" accept="image/png,image/jpeg,image/webp"></label>
    <label data-pay>Cara bayar (rekening, e-wallet, dll)<textarea name="pay" maxlength="300">${u(p?.pay || '')}</textarea></label>
    <label>WhatsApp penjual<input name="wa" inputmode="tel" required value="${u(p?.wa || data.me.wa)}"></label>
    <label class="check"><input type="checkbox" name="instant" ${p?.instant ? 'checked' : ''}>Produk kirim instan</label>
    <label data-i>Isi produk, satu baris per 1 stok (kode redeem, link, email:password)<textarea name="items" rows="5">${u(p?.items || '')}</textarea></label>
    <label data-m>Stok (kosongkan jika tidak dibatasi)<input name="qty" type="number" min="0" max="100000" value="${p?.instant ? '' : p?.qty ?? ''}"></label>
    <label>Waktu terbatas, berakhir pada (boleh kosong)<input name="until" type="datetime-local" value="${local(p?.until)}"></label>
    <label>Foto (opsional)<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"></label>`,
    p ? 'Simpan' : 'Tambah',
    async (e) => {
      if (e.w_qris.checked && e.qris.files[0]) {
        const r = await api('setting', { qris: await shrink(e.qris.files[0]) })
        if (!r.ok) return r
        data.me.qris = true
      }
      return api('save', { methods: ['coin', 'saldo', 'qris', 'manual'].filter((w) => e['w_' + w].checked), coinRate: e.coinRate.value, agree: e.w_coin.checked, bot, id: p?.id, rev: p?.rev, name: e.name.value, cat: e.cat?.value, price: e.price.value, desc: e.desc.value, pay: e.pay.value, wa: e.wa.value,
      instant: e.instant.checked, items: e.items.value, qty: e.qty.value, until: e.until.value ? new Date(e.until.value).getTime() : 0,
      image: e.photo.files[0] ? await shrink(e.photo.files[0]) : drop ? '' : undefined })
    },
    'Produk disimpan')
  const wCoin = d('[name=w_coin]', m), wQris = d('[name=w_qris]', m), wPay = d('[name=w_manual]', m)
  const show = () => {
    d('[data-coin]', m).hidden = !wCoin.checked; d('[name=coinRate]', m).disabled = !wCoin.checked
    d('[data-qrisfile]', m).hidden = !wQris.checked; d('[name=qris]', m).required = wQris.checked && !data.me.qris
    d('[data-pay]', m).hidden = !wPay.checked; d('[name=pay]', m).required = wPay.checked
  }
  guardCoin(wCoin, show); wQris.onchange = wPay.onchange = show; show()
  const box = d('[name=instant]', m), sync = () => { d('[data-i]', m).hidden = !box.checked; d('[data-m]', m).hidden = box.checked }
  box.onchange = sync; sync()
  if (p?.img) d('.acts', m).prepend(btn('Hapus foto', (e) => { drop = true; e.target.disabled = true }))
}

async function shrink(file) {
  const bmp = await createImageBitmap(file)
  for (let size = 900; size >= 300; size -= 200) {
    const k = Math.min(1, size / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas')
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k)
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height)
    const url = cv.toDataURL('image/jpeg', 0.8)
    if (url.length < 23e4) return url
  }
  throw new Error('Gambar terlalu besar.')
}

function card(p) {
  const left = [p.qty > 0 ? `Sisa ${p.qty}` : '', p.until ? `s.d. ${day(p.until)}` : ''].filter(Boolean).join(', ')
  const e = c(`<button type="button" class="item ${usable(p) ? '' : 'out'}"><span class="media">${p.img ? pic(p) : `<span class="pic ph">${p.bot ? 'Produk bot' : CAT[p.cat] || CAT.lainnya}</span>`}${p.instant ? '<span class="tag">Instan</span>' : ''}</span>
    <span class="info"><span class="name">${u(p.name)}</span><strong class="price">${rp(p.price)}</strong><small>${usable(p) ? 'Terjual ' + p.sold : 'Habis'}${left ? ' | ' + left : ''}</small>${who(p)}</span></button>`)
  e.onclick = (ev) => { if (!p.bot && ev.target.closest('.seller')) location.hash = 'seller-' + p.sid; else detail(p) }
  return e
}

const match = (p) => `${p.name} ${p.seller || ''} ${p.desc}`.toLowerCase().includes(f.q.toLowerCase()) &&
  (!(f.min || f.max) || (p.price > 0 && (!f.min || p.price >= +f.min) && (!f.max || p.price <= +f.max))) &&
  (!f.stock || p.qty !== null) && (!f.time || p.until > 0)
const count = () => [f.min || f.max, f.stock, f.time, f.instant].filter(Boolean).length

function filterBar(shop, update) {
  const tick = (k, t) => `<label class="pill"><input type="checkbox" name="${k}" ${f[k] ? 'checked' : ''}><span>${t}</span></label>`
  const bar = c(`<div class="filters"><input type="search" name="q" placeholder="Cari produk" aria-label="Cari produk" value="${u(f.q)}">
    ${shop ? `<div class="cats" role="radiogroup" aria-label="Kategori">${[['', 'Semua'], ...Object.entries(CAT)].map(([k, v]) => `<label class="pill"><input type="radio" name="cat" value="${k}" ${f.cat === k ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>
    <select name="sort" aria-label="Urutkan"><option value="new">Terbaru</option><option value="old">Terlama</option></select>` : ''}
    <details ${openFilter ? 'open' : ''}><summary></summary><div class="panel">
      <span>Harga (Rp)</span><div class="range"><input type="number" name="min" min="0" inputmode="numeric" placeholder="Minimum" aria-label="Harga minimum" value="${u(f.min)}"><i>sampai</i><input type="number" name="max" min="0" inputmode="numeric" placeholder="Maksimum" aria-label="Harga maksimum" value="${u(f.max)}"></div>
      <div class="pills">${tick('stock', 'Stok terbatas')}${tick('time', 'Waktu terbatas')}${shop ? tick('instant', 'Kirim instan') : ''}</div>
      <button type="button" class="btn sm" data-reset>Hapus filter</button></div></details></div>`)
  const label = () => { d('summary', bar).textContent = count() ? `Filter (${count()})` : 'Filter' }
  if (shop) { d('[name=sort]', bar).value = f.sort }
  d('details', bar).ontoggle = (e) => { openFilter = e.target.open }
  d('[data-reset]', bar).onclick = () => { Object.assign(f, { min: '', max: '', instant: false, stock: false, time: false }); draw() }
  bar.oninput = (e) => { f[e.target.name] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; label(); update() }
  label(); return bar
}

function results(box) {
  const list = data.products.filter((p) => !(p.until && p.until <= Date.now()) && match(p) && (!f.cat || p.cat === f.cat) && (!f.instant || p.instant))
    .sort((a, b) => usable(b) - usable(a) || (f.sort === 'old' ? a.at - b.at : b.at - a.at))
  // produk bot (sewa & premium) tampil paling depan; tidak punya kategori / kirim instan
  const bot = f.cat ? [] : data.bot.filter((p) => match(p) && (!f.instant || p.instant))
  box.replaceChildren(...bot.map(botCard), ...list.map(card))
  if (!list.length && !bot.length) box.append(c('<p class="empty">Tidak ada produk yang cocok. Ubah kata kunci atau filter.</p>'))
}

function home(main) {
  const grid = c('<div class="grid"></div>')
  results(grid); main.append(filterBar(true, () => results(grid)), grid)
}

function salesSetting() {
  const me = data.me
  modal(`<h2>Pengaturan penjualan</h2><p class="meta">Metode pembayaran diatur di masing-masing produk (Edit produk).</p>
    <label>Gambar QRIS ${me.qris ? '(sudah ada, pilih untuk mengganti)' : '(opsional)'}<input name="qris" type="file" accept="image/png,image/jpeg,image/webp"></label>
    ${me.qris ? '<label class="check"><input type="checkbox" name="noQris">Hapus gambar QRIS</label>' : ''}`,
    'Simpan', async (el) => api('setting', { qris: el.qris.files[0] ? await shrink(el.qris.files[0]) : el.noQris?.checked ? '' : undefined }), 'Pengaturan disimpan')
}

function orders(main, selling) {
  const all = data.orders.filter((o) => (selling ? o.selling : o.buying))
  const chips = c('<div class="chips"></div>')
  for (const [k, v] of [['all', 'Semua'], ...Object.entries(ST)]) {
    const n = k === 'all' ? all.length : all.filter((o) => o.status === k).length
    chips.append(btn(`${v} (${n})`, () => { tab = k; draw() }, tab === k ? 'pri sm' : 'sm'))
  }
  main.append(c(`<h2>${selling ? 'Penjualan' : 'Pesanan saya'}</h2>`))
  if (data.me.seller) {
    const todo = data.orders.filter((o) => o.selling && ['bayar', 'cek', 'komplain'].includes(o.status)).length
    const sw = c('<div class="chips"></div>')
    sw.append(btn(`Pembelian saya${news(false).length ? DOT : ''}`, () => { tab = 'all'; location.hash = 'orders' }, selling ? '' : 'pri'),
      btn(`Pesanan masuk (${todo})${news(true).length ? DOT : ''}`, () => { tab = 'all'; location.hash = 'sales' }, selling ? 'pri' : ''))
    main.append(sw)
    if (selling) main.append(btn('Pengaturan penjualan', salesSetting, 'sm'))
  }
  main.append(chips)
  const list = all.filter((o) => tab === 'all' || o.status === tab)
  if (!list.length) main.append(c('<p class="empty">Belum ada pesanan di sini.</p>'))
  for (const o of list) {
    const e = c(`<article class="order"><div class="row"><b>${u(o.name)} × ${o.n}</b><span class="st ${o.status}">${ST[o.status]}</span></div>
      <small>#${o.id}, ${new Date(o.at).toLocaleString('id-ID')}</small><strong class="price">${rp(o.total)}</strong>
      <small>Bayar: ${paid(o)}</small>${selling && o.coin ? `<p class="warn">${NOCOIN}</p>` : ''}
      ${!selling && o.status === 'bayar' ? `<p class="pre">Bayar ${rp(o.method ? o.rest : o.total)} via ${extName(o)}\n${u(o.pay)}</p>${o.qris ? `<img class="qris" alt="QRIS penjual" src="/api/toko?a=qris&id=${o.qrisId}&v=${o.qris}">` : ''}` : ''}${o.data ? `<pre>${u(o.data)}</pre>` : ''}<div class="acts"></div></article>`)
    const acts = d('.acts', e), is = (...s) => s.includes(o.status)
    const act = (label, a, cls) => acts.append(btn(label, () => modal(`<h2>${label}?</h2><p>${u(o.name)}, ${paid(o)}</p>${a === 'cancel' && o.method && o.rest && o.status !== 'potong' ? '<p class="warn">Saldo / coin kembali otomatis. Uang QRIS / transfer yang sudah dibayar harus dikembalikan manual oleh penjual.</p>' : ''}`, label, () => api('act', { id: o.id, act: a }), 'Status diperbarui'), cls))
    if (o.data) acts.append(btn('Salin isi', () => navigator.clipboard.writeText(o.data).then(() => toast('Disalin'))))
    if (selling) {
      if (is('bayar', 'cek')) { act('Konfirmasi pembayaran', 'confirm', 'pri'); act('Tolak pesanan', 'cancel') }
      if (o.method && is('proses', 'komplain')) act('Batalkan & kembalikan', 'cancel')
      if (is('proses', 'komplain')) acts.append(btn('Kirim produk', () => modal('<h2>Kirim produk</h2><label>Kode, link, atau keterangan<textarea name="data" rows="5" maxlength="2000" required></textarea></label>', 'Kirim', (el) => api('act', { id: o.id, act: 'send', data: el.data.value }), 'Produk terkirim'), 'pri'))
    } else {
      if (is('potong')) act('Batalkan', 'cancel')
      if (is('bayar')) { act('Saya sudah bayar', 'paid', 'pri'); act('Batalkan', 'cancel') }
      if (is('dikirim', 'komplain')) act('Pesanan diterima', 'done', 'pri')
      if (is('dikirim')) act('Ajukan komplain', 'complain')
    }
    acts.append(c(`<a class="btn" target="_blank" rel="noopener noreferrer" href="${wa(selling ? o.buyerWa : o.wa, `Halo, soal pesanan #${o.id} (${o.name})`)}">Chat ${selling ? 'pembeli' : 'penjual'}</a>`))
    main.append(e)
  }
}

function mine(main) {
  const list = data.products.filter((p) => p.mine)
  main.append(c(`<h2>Produk saya (${list.length}/30)</h2>`), ...(data.me.owner ? [] : [btn('Tambah produk seller', () => edit(), 'pri')]))
  for (const p of list) {
    const e = c(`<article class="order"><div class="row"><b>${u(p.name)}</b><span>${rp(p.price)}</span></div><small>${p.instant ? 'Kirim instan, ' : ''}stok ${p.qty ?? 'tidak dibatasi'}, terjual ${p.sold}</small><div class="acts"></div></article>`)
    d('.acts', e).append(btn('Edit', () => edit(p)), btn('Hapus', () => modal(`<h2>Hapus produk?</h2><p>${u(p.name)} akan dihapus permanen.</p>`, 'Hapus', () => api('del', { id: p.id }), 'Produk dihapus')))
    main.append(e)
  }
}

function botDetail(p) {
  const m = modal(`<h2>${u(p.name)}</h2><strong class="price">${p.price ? rp(p.price) : 'Tanya harga'}</strong><p class="pre">${u(p.desc)}</p>`)
  const acts = d('.acts', m)
  if (usable(p) && p.wa) acts.append(c(`<a class="btn pri" target="_blank" rel="noopener noreferrer" href="${wa(p.wa, 'Halo, saya mau pesan ' + p.name)}">Pesan lewat WhatsApp</a>`))
  else acts.append(c('<span>Belum tersedia</span>'))
  if (data.me?.owner) acts.append(btn('Atur', () => { m.close(); edit(p, true) }))
}

function botCard(p) {
  if (p.saved) return card(p)
  const e = c(`<button type="button" class="item ${usable(p) ? '' : 'out'}"><span class="media"><span class="pic ph">Produk bot</span></span>
    <span class="info"><span class="name">${u(p.name)}</span><strong class="price">${p.price ? rp(p.price) : 'Tanya harga'}</strong><small>${usable(p) ? 'Resmi dari bot' : 'Habis'}</small><span class="seller">${u(data.botName)}</span></span></button>`)
  e.onclick = () => botDetail(p)
  return e
}

// owner: tambah produk seller & produk bot; seller: produknya sendiri
function manage(main) {
  const me = data.me
  if (me?.owner) {
    const top = c('<div class="acts" style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:12px 0"></div>')
    top.append(btn('Tambah produk seller', () => edit(null, false), 'pri'), btn('Tambah produk bot', () => edit(null, true), 'pri'))
    main.append(top, c('<h2>Produk bot</h2>'))
    for (const p of data.bot) {
      const e = c(`<article class="order"><div class="row"><b>${u(p.name)}</b><span>${p.price ? rp(p.price) : 'Tanya harga'}</span></div><small>${p.saved ? `${p.instant ? 'Kirim instan, ' : ''}stok ${p.qty ?? 'tidak dibatasi'}, terjual ${p.sold}` : u(p.desc)}</small><div class="acts"></div></article>`)
      d('.acts', e).append(btn('Edit', () => edit(p, true)))
      if (p.custom) d('.acts', e).append(btn('Hapus', () => modal(`<h2>Hapus produk?</h2><p>${u(p.name)} akan dihapus permanen.</p>`, 'Hapus', () => api('del', { id: p.id }), 'Produk dihapus')))
      main.append(e)
    }
  }
  if (me?.seller) mine(main)
  else join(main)
  if (me?.owner) main.append(joinButton())
}

function joinButton() {
  const box = c('<div style="text-align:center;margin-top:20px"></div>')
  const text = `Halo, saya mau daftar jadi seller di ${data.botName} Store.`
  if (data.botWa) box.append(c(`<a class="btn pri" target="_blank" rel="noopener noreferrer" href="${wa(data.botWa, text)}">Daftar seller</a>`))
  return box
}

function join(main) {
  main.append(c('<h2>Tambah / edit produk</h2>'), c('<p class="empty">Kamu belum terdaftar sebagai seller.</p>'), joinButton())
  if (!data.me) main.append(c('<p class="hint" style="text-align:center">Sudah seller? <a href="#login">Masuk dulu</a>.</p>'))
}

function sellerPage(main, sid) {
  const list = data.products.filter((p) => p.sid === sid && !(p.until && p.until <= Date.now()))
  if (!list.length) return main.append(c('<p class="empty">Penjual ini belum punya produk yang tersedia. <a href="#home">Kembali ke beranda</a></p>'))
  const s = list[0], since = new Date(Math.min(...list.map((p) => p.at))).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const head = c(`<section class="store-head">${avatar(s.seller, s.face)}<h1>${u(s.seller)}</h1>${s.bio ? `<p>${u(s.bio)}</p>` : ''}
    <dl class="wallet"><div><dt>Produk</dt><dd>${list.length}</dd></div><div><dt>Terjual</dt><dd>${list.reduce((n, p) => n + p.sold, 0)}</dd></div><div><dt>Berjualan sejak</dt><dd>${since}</dd></div></dl>
    <a class="btn pri" target="_blank" rel="noopener noreferrer" href="${wa(s.wa, 'Halo, saya lihat tokomu di ' + data.botName + ' Store.')}">Chat penjual</a></section>`)
  const grid = c('<div class="grid"></div>')
  grid.append(...list.sort((a, b) => usable(b) - usable(a) || b.at - a.at).map(card))
  main.append(head, grid)
}

// titik merah: kabar pesanan yang belum dibuka (diingat per browser)
const SEEN = 'store:seen'
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN)) || []) } catch { return new Set() } }
const notes = (selling) => data.orders.filter((o) => (selling
  ? o.selling && (['cek', 'proses', 'komplain', 'selesai'].includes(o.status) || (o.auto && o.status === 'dikirim'))
  : o.buying && ['dikirim', 'batal'].includes(o.status)))
const news = (selling) => { const s = seen(); return notes(selling).filter((o) => !s.has(o.id + ':' + o.status)) }
const NOTE = {
  cek: () => 'Pembeli bilang sudah bayar. Cek mutasi lalu konfirmasi.',
  proses: () => 'Pembayaran berhasil, menunggu produk kamu kirim.',
  komplain: () => 'Pesanan dikomplain pembeli.',
  selesai: (o) => (o.autoDone ? 'Pesanan otomatis selesai setelah 24 jam.' : 'Pesanan sudah selesai.'),
  dikirim: (o, selling) => (selling ? 'Pembayaran berhasil, produk instan terkirim otomatis.' : 'Produk sudah dikirim. Cek lalu tekan Pesanan diterima.'),
  batal: () => 'Pesanan dibatalkan.'
}
function notifications(main) {
  const list = [false, true].flatMap((selling) => { const fresh = new Set(news(selling)); return notes(selling).map((o) => ({ o, selling, fresh: fresh.has(o) })) })
    .sort((a, b) => (b.o.changedAt || b.o.at) - (a.o.changedAt || a.o.at))
  main.append(c('<h2>Notifikasi</h2>'))
  if (!list.length) main.append(c('<p class="empty">Belum ada notifikasi.</p>'))
  for (const { o, selling, fresh } of list) {
    main.append(c(`<a class="order note" href="#${selling ? 'sales' : 'orders'}"><div class="row"><b>${u(o.name)} × ${o.n}</b>${fresh ? DOT : ''}</div>
      <span>${NOTE[o.status](o, selling)}</span><small>${selling ? 'Penjualan' : 'Pembelian'} #${o.id}, ${day(o.changedAt || o.at)}</small></a>`))
  }
  markSeen(false); markSeen(true)
}
function markSeen(selling) {
  const s = seen()
  for (const o of news(selling)) s.add(o.id + ':' + o.status)
  try { localStorage.setItem(SEEN, JSON.stringify([...s].slice(-600))) } catch {}
}
const DOT = '<i class="dot" aria-label="Ada notifikasi baru"></i>'

function draw() {
  const me = data.me
  let v = location.hash.slice(1) || 'home'
  if (v === 'bot') v = 'home' // link lama
  if ((['orders', 'sales', 'notif'].includes(v) && !me) || (v === 'sales' && !me?.seller)) v = me ? 'home' : 'login'
  document.title = data.botName + ' Store'
  if (v === 'orders' || v === 'sales') markSeen(v === 'sales')
  const alert = !!me && v !== 'notif' && (news(false).length > 0 || news(true).length > 0)
  const links = [['home', 'Beranda'], ['mine', 'Tambah/Edit'], ...(me ? [['notif', 'Notif'], ['orders', 'Pesanan']] : [['login', 'Masuk']])]
  const shell = c(`<div class="shell"><header><a class="logo" href="#home"><img src="/media/logo.png" alt="">${u(data.botName)} Store</a>
    <nav>${links.map(([k, t]) => `<a href="#${k}" class="${k === v || (k === 'orders' && v === 'sales') ? 'on' : ''}">${ICON[k]}<span>${t}</span>${k === 'notif' && alert ? DOT : ''}</a>`).join('')}</nav>
    ${me ? `<details class="profile"><summary aria-label="Menu profil">${avatar(me.name, me)}</summary><div><b>${u(me.name)}</b><small>${u(me.number)}</small>
      <dl class="wallet"><div><dt>Saldo</dt><dd>${num(me.saldo, 'Rp ')}</dd></div><div><dt>Coin</dt><dd>${num(me.coin)}</dd></div></dl>
      <a href="#orders">Pesanan saya</a>${me.seller ? '<a href="#sales">Penjualan</a><a href="#mine">Produk saya</a>' : ''}</div></details>` : ''}</header><main></main></div>`)
  const main = d('main', shell)
  if (me) d('.profile div', shell).append(btn('Keluar', async () => { const r = await j(); if (!r.ok) return toast(r.error); location.hash = 'home'; load() }))
  if (v === 'login') main.append(K({ title: 'Masuk', lead: 'Masuk untuk membeli atau berjualan.', cls: 'login', onDone: async () => { history.replaceState(null, '', '#home'); await load() } }))
  else if (v === 'orders') orders(main, false)
  else if (v === 'sales') orders(main, true)
  else if (v === 'notif') notifications(main)
  else if (v === 'mine') manage(main)
  else if (v.startsWith('seller-')) sellerPage(main, v.slice(7))
  else home(main)
  root.replaceChildren(shell)
}

async function load() {
  const r = await api('list')
  if (r.ok) { data = r; return draw() }
  root.replaceChildren(c(`<div class="empty"><p>${u(r.error)}</p></div>`))
  d('.empty', root).append(btn('Coba lagi', load, 'pri'))
}
// cek pesanan berkala; layar tidak disusun ulang saat dialog terbuka atau sedang mengetik
setInterval(async () => {
  if (!data?.me || document.hidden) return
  const r = await api('list')
  const key = (x) => x.orders.map((o) => o.id + o.status).join()
  if (r.ok && key(r) !== key(data) && !document.querySelector('dialog') && !document.activeElement?.matches('input,textarea,select')) {
    const count = () => news(false).length + news(true).length, before = count()
    data = r
    const added = count() > before
    draw()
    if (added) toast('Ada notifikasi baru')
  }
}, 30000)
addEventListener('hashchange', () => { document.querySelectorAll('dialog').forEach((m) => m.close()); tab = 'all'; scrollTo(0, 0); if (data) load() })
load()

// iPhone mengabaikan user-scalable=no untuk cubit, jadi ditahan di sini
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false })
