// guard.js — penghambat inspect / salin untuk pemakai awam. BUKAN pengaman utama: kode yang sampai ke browser selalu bisa dilihat orang yang paham.
// Yang melindungi data sebenarnya adalah server (password ter-hash, sesi terenkripsi, validasi & pembatas laju di server).
;(() => {
  'use strict'
  const field = (el) => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); return false }

  // klik kanan, seret gambar, seleksi / salin di luar kolom isian
  addEventListener('contextmenu', (e) => (field(e.target) ? undefined : stop(e)), true)
  addEventListener('dragstart', stop, true)
  addEventListener('selectstart', (e) => (field(e.target) ? undefined : stop(e)), true)
  addEventListener('copy', (e) => (field(document.activeElement) ? undefined : stop(e)), true)

  // pintasan DevTools / lihat sumber / simpan / cetak
  addEventListener('keydown', (e) => {
    const k = String(e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey
    if (e.key === 'F12') return stop(e)
    if (mod && e.shiftKey && ['i', 'j', 'c', 'k', 'e'].includes(k)) return stop(e)
    if (e.metaKey && e.altKey && ['i', 'j', 'c', 'u'].includes(k)) return stop(e)
    if (mod && ['u', 's', 'p'].includes(k)) return stop(e)
  }, true)

  // jangan ditampilkan di dalam iframe situs lain
  try { if (top !== self) top.location = self.location } catch { document.documentElement.innerHTML = '' }

  // DevTools terbuka → kosongkan halaman & buang token login di sessionStorage
  let locked = false
  const lock = () => {
    if (locked) return
    locked = true
    try { sessionStorage.clear() } catch {}
    try { localStorage.clear() } catch {}
    document.documentElement.innerHTML = '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akses dibatasi</title><style>html,body{margin:0;height:100%;background:#0b0b0c;color:#ececef;font:500 15px/1.5 system-ui,sans-serif}body{display:grid;place-items:center;text-align:center;padding:24px}b{font-size:20px}</style></head><body><div><b>🔒 Halaman dikunci</b><p>Alat pengembang terdeteksi. Tutup DevTools lalu muat ulang halaman ini.</p></div></body>'
  }
  // `debugger` hanya berhenti saat DevTools terbuka → selisih waktu jadi besar. Pemakai biasa tidak terpengaruh.
  const probe = () => {
    const t = performance.now()
    debugger
    if (performance.now() - t > 120) lock()
  }
  if (!/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) setInterval(probe, 1500) // desktop saja (di HP tidak ada DevTools bawaan)

  // peringatan self-XSS di console
  try {
    console.log('%cBerhenti!', 'color:#e5484d;font-size:42px;font-weight:700')
    console.log('%cJangan menempel / menjalankan kode apa pun di sini. Itu bisa dipakai untuk mencuri akun dan datamu.', 'font-size:15px')
  } catch {}
})()
