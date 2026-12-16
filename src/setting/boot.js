// boot.js — skrip klasik kecil yang dimuat SEBELUM modul utama. Tujuannya satu: halaman tidak pernah kosong / putih tanpa penjelasan.
// Kenapa perlu: setelah browser kembali dari background (atau jaringan baru nyambung), permintaan CSS / JS bisa gagal sesaat. Modul utama tidak
// pernah jalan, #app tetap kosong, dan pemakai hanya melihat layar putih. HTML kini berisi layar "Memuat…" (marker [data-boot]) yang diganti
// oleh aplikasi begitu siap. Kalau marker itu masih ada, berarti aplikasi belum / tidak berjalan → pulihkan otomatis atau beri tombol Muat ulang.
;(() => {
  'use strict'
  const box = () => document.querySelector('[data-boot]')
  const KEY = 'zeta_rl'
  const tries = () => { try { return Number(sessionStorage.getItem(KEY) || 0) } catch { return 9 } }
  const say = (msg, button) => {
    const b = box(); if (!b) return false
    const p = b.querySelector('p'), sp = b.querySelector('.spin'), btn = b.querySelector('button')
    if (p) p.textContent = msg
    if (sp) sp.hidden = !!button
    if (btn) { btn.hidden = !button; btn.onclick = () => location.reload() }
    return true
  }
  // muat ulang otomatis maksimal 2x per sesi (cegah loop kalau server memang mati)
  const autoReload = () => {
    const n = tries(); if (n >= 2) return false
    try { sessionStorage.setItem(KEY, String(n + 1)) } catch { return false }
    say('Koneksi terganggu, memuat ulang…')
    setTimeout(() => location.reload(), 1200 * (n + 1)); return true
  }

  // CSS / JS gagal dimuat (error resource tidak bubbling → pakai capture)
  addEventListener('error', (e) => {
    const t = e.target
    if (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) { if (!autoReload()) say('Sebagian halaman gagal dimuat. Periksa koneksi internetmu.', true) }
    else if (box()) say('Terjadi kesalahan saat memuat halaman' + (e.message ? ` (${String(e.message).slice(0, 80)})` : '') + '.', true)
  }, true)
  // <link> CSS di <head> bisa gagal SEBELUM skrip ini terpasang (eventnya terlewat). Setelah semua aset selesai dimuat, stylesheet yang gagal
  // terdeteksi dari cssRules yang tidak terbaca (file satu asal, jadi stylesheet normal selalu terbaca).
  addEventListener('load', () => {
    try { for (const s of document.styleSheets) if (s.href) { try { void s.cssRules } catch { if (!autoReload()) say('Tampilan halaman gagal dimuat. Periksa koneksi internetmu.', true); break } } } catch {}
  })
  addEventListener('unhandledrejection', () => { if (box()) say('Terjadi kesalahan saat memuat halaman.', true) })

  // balik dari background tapi masih di layar "Memuat…" → permintaan lama sudah mati, mulai ulang
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && box() && performance.now() > 4000) location.reload() })

  // jam pengaman: aplikasi belum menggantikan layar "Memuat…"
  setTimeout(() => { say('Masih memuat… koneksi sepertinya lambat.') }, 8000)
  setTimeout(() => { say('Halaman belum bisa dimuat. Periksa koneksi internetmu lalu muat ulang.', true) }, 25000)
  // aplikasi berhasil tampil → reset penghitung muat-ulang-otomatis
  const ok = setInterval(() => { if (!box()) { clearInterval(ok); try { sessionStorage.removeItem(KEY) } catch {} } }, 500)
  setTimeout(() => clearInterval(ok), 60000)
})()
