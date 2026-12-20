# Email API + Website Pengaturan Profile & Welcome

Satu project untuk bot WhatsApp: **kirim email** (`/api/email`), **daftar / login akun, ganti password & email** (`/api/verify`) dan **website pengaturan** profile / welcome.
Semua pakai **satu APIKEY** dan **tanpa environment variable** — isi `config.js`.

## ⚽ Football — kini lapangan penuh ala Stickman Soccer
- Halaman `/football` (juga `/football/apa-saja`). Sepak bola **5 lawan 5** (4 pemain + kiper) di lapangan penuh, kamera **miring dari atas** yang mengikuti bola, stickman berkepala hitam, gawang berjaring 3D, tribun berpenonton, papan iklan, bendera sudut. **Dimainkan di browser** (tanpa room/bot/login, tidak memakai kuota database).
- **Sinematik pembuka** (lewati dengan tombol *Lewati* / ketuk layar / Spasi): stadion dari atas → turun ke tengah → barisan pemain dengan bendera tim melayang → kick off.
- Mode: Pertandingan Cepat, Turnamen (semifinal + final, seri → adu penalti), Adu Penalti, 2 Pemain (satu layar).
- Aturan: gol, tiang/mistar, lemparan ke dalam, sepak pojok, tendangan gawang, babak 1 & 2, kiper menangkap/menepis/menyelam, tekel meluncur, sundulan, stamina lari. Scoreboard + jam `MM:SS` + nama pemain & bar stamina di kiri atas + banner "N. GOL DI PERTANDINGAN INI".
- **Kontrol sentuh:** joystik analog kiri; kanan: **TEMBAK** (tahan = lebih keras; tanpa bola = tekel), **OPER** (tanpa bola = ganti pemain), **LARI** (tahan). **Keyboard:** `WASD`/panah gerak, `F`/Spasi tembak, `G` oper, `Shift` lari, `P` jeda; pemain 2: panah + `Enter` tembak, `/` oper, `Shift` kanan lari.
- **Lama main:** pilih 1 / 2 / 3 / 5 / 10 menit (waktu nyata; jam di layar tetap 00:00–90:00). **Anti-zoom:** ketuk dua kali, cubit, dan gestur zoom Safari/Chrome diblokir di halaman ini.
- **Tambahan terbaru:** tombol **SERANG** (tekel/rebut bola), **GANTI** (pindah ke pemain terdekat bola/pembawa lawan) dan tombol **AUTO/MANUAL** (ganti pemain otomatis). Keyboard: `E` serang, `Q`/`Tab` ganti, `T` auto/manual (pemain 2: `.` serang, `,` ganti, `M` auto). Lingkaran pemain lebih besar = jangkauan rebut bola nyata: bola yang menyentuh kaki bisa direbut tanpa sliding. Operan kini dihitung dengan gesekan bola + lead pemain sehingga lebih akurat. Sliding sembarangan (dari belakang / tanpa kena bola) = **pelanggaran → tendangan bebas**, kartu kuning (2 kuning = merah, pemain dikeluarkan), pelanggaran di kotak penalti = **penalti**.
- **Selalu landscape** di semua perangkat (HP berdiri otomatis diputar lewat CSS, tombol layar penuh mengunci orientasi di Android).
- File: `public/football.html`, `public/football-assets/` (`game.js` mesin + AI + penalti, `art.js` renderer, `sfx.js`, `fx.js`, `app.js` UI/kontrol, `style.css`). Semua suara & gambar dibuat lewat kode (aman dengan CSP `script-src 'self'`). Mesin murni logika sehingga bisa diuji di Node (`require('./public/football-assets/game.js')`).

## 🎱 Biliard (8-ball) — baru
- Halaman `/biliard/<id>`, game `biliard` di `lib/rooms.js`. Bot membuat ruang seperti game lain: `POST /api/game { action:'open', game:'biliard', number, name, mode:'public'|'teman'|'bot', level:'mudah'|'sedang'|'susah', invite }` → `{ path }`.
- 2 pemain atau lawan bot. Server yang menghitung fisika & aturan (`lib/games/billiard-physics.js`, `lib/games/biliard.js`); browser hanya mengirim arah, daya, dan spin lalu memutar ulang animasinya.
- Aturan: meja terbuka sampai ada bola masuk sah, foul (bola putih masuk / tidak kena bola / kena bola lawan atau 8 lebih dulu / tidak ada yang kena bantalan) = lawan boleh menaruh bola putih di mana saja, bola 8 masuk terlalu cepat atau saat foul = kalah. Batas waktu 90 detik per giliran.
- **Lubang realistis (v2):** mulut lubang dibatasi dua bibir bantalan (`TIPS`), sudut ±4,4" dan samping ±4,7". Bola hanya jatuh kalau pusatnya masuk ke lubang; yang tidak pas membentur bibir lalu terpental, dan makin kencang bola makin sempit bagian tengah yang bisa menjatuhkannya (bola kencang yang meleset memantul dari dinding belakang lubang dan keluar lagi). Bola pelan yang berhenti di mulut lubang jatuh sendiri. Bola putih tidak bisa ditaruh di mulut lubang. Angka-angkanya ada di bagian atas `lib/games/billiard-physics.js` (`TC`, `TS`, `TIP_R`, `E_TIP`, `E_BACK`, `VSLOW`, `VFAST`, `FAST_SHRINK`).
- Setelah mengubah `billiard-physics.js` jalankan `npm run sync:biliard` (menyalin ke `public/biliard-assets/physics.js` untuk browser).
- Halaman biliard mematikan seleksi teks / menu tekan-lama / kilatan ketuk (`public/biliard-assets/style.css` + `app.js`), kolom ketik tetap bisa dipakai.

## 🆕 v3.2 — Dashboard & login browser (cookie)
- **Dashboard** di halaman utama (`https://alamat-websitemu/`). Alamat inilah yang dipakai menu bot: baris `Website: <link>` dan kartu link menu (tidak lagi `wa.me` ke owner). Login di dashboard **tidak wajib**. Teks & tombol tambahan diatur di `config.js` → `dashboard`.
- **Login browser (cookie)** untuk `.setprofil`, `.setwelcome banner`, `.setbye banner`:
  - Browser **belum login** → diminta login dulu (email + password akun bot).
  - Browser **sudah login** → link dari bot langsung membuka editor, tanpa login lagi.
  - Akun yang login **berbeda** dengan pemilik link → **ditolak** (ada tombol *Keluar & ganti akun*). Dicek di setiap permintaan, bukan hanya saat membuka halaman.
  - **Keluar** tersedia di dashboard dan di header editor. Keluar hanya mengakhiri login di browser itu; akun WhatsApp tetap terikat ke nomornya (aturan `.login` / "tidak ada logout" di bot tidak berubah).
- Cookie (pola GitHub): token acak 256-bit, datanya di server (yang tersimpan hanya **hash**-nya). HTTPS → `__Host-zeta_session`, HTTP → `zeta_session`; `HttpOnly`, `SameSite=Lax`, `Secure` otomatis di HTTPS. Berlaku `webSessionDays` hari (bawaan 14) dan **diperpanjang otomatis selama dipakai** (sliding, dicek tiap ±6 jam).
- **Banyak perangkat boleh login bersamaan** (maks 20 per akun). Login baru TIDAK mengeluarkan perangkat lain. Kalau akun sedang login di perangkat lain dan browser ini belum tepercaya, diminta kode email sekali; setelah itu browser ini jadi perangkat tepercaya (cookie `zeta_device`, 180 hari) dan tidak diminta kode lagi. `deviceVerify: false` di `config.js` mematikan kode email. Ganti password = semua perangkat keluar.
- HTTP 431 = cookie situs lain menumpuk di host yang sama (mis. hosting `IP:port`). Server membersihkan cookie asing kalau header Cookie > `cookieTrimBytes` (bawaan 3500 byte) dan batas header Node dinaikkan lewat `maxHeaderKB` (bawaan 64). Penyebab sebenarnya hanya hilang kalau pakai domain sendiri.
- Sesi login **otomatis gugur** kalau password diganti, email diganti, atau akun pindah nomor (`.login`).
- **Registri akun:** website tidak punya database akun, jadi bot mengirim ringkasan akun (nomor, email, *hash* password) ke `POST /api/account` (apikey) saat bot menyala, saat daftar / ganti password / ganti email / pindah nomor, dan sebelum membuat link editor. Password asli tidak pernah dikirim ke bot. Pastikan **bot dan website di-update bersamaan**, lalu restart bot (sinkron penuh terjadi ±5 detik setelah bot menyala).
- **Verifikasi kode email untuk perangkat kedua:** kalau akun itu **sudah login di perangkat lain**, login dengan password benar belum cukup. Website mengirim **kode 6 digit** ke email akun (berlaku 10 menit, sekali pakai, maks 5 kali salah, jeda kirim ulang 60 detik, maks 5 email/jam per akun). Kode benar → perangkat lama **otomatis logout** dan perangkat baru masuk. Satu akun = satu perangkat aktif. Login ulang di browser yang sama tidak butuh kode. Aksi baru: `/api/account?a=verify` dan `?a=resend`.
  - Pengirim email: `smtp` di `config.js` (disarankan). Kalau kosong, website memakai akun SMTP yang dikirim bot saat sinkron (disimpan terenkripsi). Kalau dua-duanya kosong, login dari perangkat kedua ditolak dengan pesan jelas (tidak pernah dilewati diam-diam).
- Login password-saja di halaman editor lama dihapus; hash password tidak lagi disimpan di sesi editor.
- Endpoint baru `/api/account`: bot → `sync` / `remove`; browser → `me` / `login` / `logout`.
- Update: timpa file, `npm run bundle` hanya kalau mengubah `src/setting/` (hasil build sudah disertakan), lalu redeploy. Isi `webSessionDays` & `dashboard` di `config.js` kalau mau mengubah bawaan (tidak wajib; nilai bawaan tetap jalan).

## 🛠 v3.1 — perbaikan "link kedaluwarsa / tidak valid padahal baru"
Zip ini **tidak memuat `config.js`** (isi `apiKeys`, `secret`, `store`, `smtp` milikmu tetap aman). Cukup timpa file, lalu restart / redeploy.
- **Penyimpanan file (VPS/panel):** tulis atomik + baca ulang. Dulu file yang sedang ditulis bisa terbaca setengah jadi → dianggap "link tidak ada".
- **Upstash:** timeout + ulang otomatis; penghitung pembatas laju atomik (dulu bisa tersangkut tanpa masa berlaku → IP / nomor / email ditolak terus).
- **Vercel tanpa Upstash:** sekarang ditolak dengan pesan jelas (`NO_STORE`), karena link pasti sering "tidak valid" (tiap instance punya penyimpanan sendiri).
- **Link lama baru dimatikan setelah link baru jadi** dan email terkirim. Kalau email gagal, link lama tetap hidup dan jeda 60 dtk dilepas. Jeda antar permintaan kini atomik (dua permintaan serentak tidak lagi saling mematikan).
- **Token dibersihkan** (titik / kurung / spasi / karakter tak terlihat yang ikut tersalin tidak lagi membuat link "tidak valid").
- **Pesan jelas:** "diganti link yang lebih baru" / "sudah selesai dipakai" / "kedaluwarsa" / "tidak ditemukan". Gangguan sementara (429, 5xx, jaringan) tidak lagi tampil sebagai "Link tidak berlaku" dan dicoba ulang otomatis + tombol *Coba lagi*.
- Batas laju per IP dilonggarkan (IP seluler dipakai banyak orang). `vercel.json`: `maxDuration` 30 dtk supaya pengiriman email tidak terpotong.
- Hapus folder `data/` lama di server (sesi uji + hash password, tidak perlu).

## ⚠️ Setelah menimpa file dari zip upgrade (v3)
1. **Hapus** file lama ini (sudah digabung ke bundel, jangan dipublikasikan): `public/setting/common.js`, `public/setting/cardrender.js`, dan folder `data/` (isinya data uji + hash password, jangan ikut ke repo / hosting).
2. `config.js` ikut tertimpa → isi lagi `apiKeys`, `secret` (acak ≥ 32 karakter), `store` (Upstash) dan `BotName`.
3. Kosongkan `nodemailer_email` / `nodemailer_password` di `setting.js` bot kalau `smtp` sudah kamu isi di `config.js` (disarankan: password SMTP tidak lagi lewat jaringan).
4. Password minimal sekarang **8 karakter** (password lama 6–7 karakter tetap bisa dipakai login sampai diganti lewat `.changepassword`).

## Pengaturan penting di `config.js`
- `BotName` — nama bot. Dipakai sebagai nama pengirim email, judul & isi email, serta judul / header halaman website. Mengalahkan nama yang dikirim bot.
- `smtp` — (opsional) akun pengirim email di sisi server.
- `resetMinutes` — masa berlaku link ganti password (bawaan 15 menit).
- `security` — `rateLimit`, `browserOnlyPages`, `blockTools`, `antiInspect` (semua aktif).

## Ganti password — `.changepassword`
1. Di chat pribadi bot: `.changepassword` (alias `.gantipassword`, `.resetpassword`, `.lupapassword`). Hanya untuk akun yang sudah terdaftar (`.daftar` atau `.login`).
2. Bot meminta website mengirim link ke **email terdaftar akun** (tidak bisa diarahkan ke email lain). Link berlaku `resetMinutes`, sekali pakai.
3. Buka link di email → halaman *Ganti password* → isi password baru 2x. Password **tidak pernah diketik di WhatsApp** dan tidak pernah dikirim bot; website hanya menyimpan hash (scrypt) sampai bot mengambilnya, lalu dihapus.
4. Bot menyimpan hash baru, menutup sesi editor yang masih terbuka, dan memberi kabar di WhatsApp.
- Password baru ditolak kalau sama dengan yang lama, terlalu umum, atau memuat nomor sendiri. Pembatas: 1 permintaan / 60 detik / nomor, 5 / jam / email, 12 / hari / nomor.
## Ganti email — `.changeemail`
1. Di chat pribadi bot: `.changeemail emailbaru@kamu.com` (alias `.gantiemail`, `.ubahemail`). Hanya untuk akun yang sudah terdaftar dan punya password.
2. Link konfirmasi dikirim ke **email baru** (bukan email lama), berlaku `emailMinutes` (bawaan 15 menit) dan hanya sekali pakai.
3. Di website, user wajib memasukkan **password akun saat ini**. Salah 5x (`maxLoginTries`) → link terkunci 10 menit.
4. Setelah benar, bot menyimpan email baru. Password **tidak berubah**. Bot membatalkan kalau email / password akun berubah sebelum konfirmasi, atau email baru keburu dipakai akun lain.
- `.daftar` untuk nomor yang sudah terdaftar ditolak (diarahkan ke `.changeemail`), supaya email tidak bisa diganti tanpa password.

- `.setpassword` dihentikan (password di chat bisa bocor); perintahnya kini mengarahkan ke `.changepassword`.

## Keamanan — apa yang dilakukan & batasnya
**Perlindungan sungguhan (di server):** password di-hash scrypt · semua data sesi / gambar dienkripsi AES-256-GCM sebelum disimpan (folder `data/` & Redis tidak terbaca tanpa `secret`) · pembatas laju per IP (login, verifikasi, API) + kunci login · pesan error umum (tidak membocorkan detail server) · header keamanan (CSP ketat, X-Frame-Options, HSTS, COOP/CORP, no-referrer, dst.) · hanya file `.html .js .css .ttf .png .gif .jpg .webp` di `public/` yang dilayani (tidak ada `.map`, `.env`, `data`, `lib`, `config.js`) · peringatan di log kalau apikey / secret masih bawaan.

**Penghambat (di browser):** endpoint halaman (`/api/editor`, `/api/verify?a=info|submit`) menolak curl / postman / skrip HTTP biasa (User-Agent, `Sec-Fetch-Site`, `Origin`, penanda `X-Zeta-Client`) · `guard.js` memblokir klik kanan, F12, Ctrl+U/S/P, Ctrl+Shift+I/J/C, dan mengosongkan halaman + menghapus token saat DevTools terdeteksi (desktop) · JS website dibundel + diperkecil + nama variabel diacak, sumber aslinya ada di `src/` (tidak dipublikasikan).

**Batas jujur:** apa pun yang dikirim ke browser bisa dilihat orang yang paham (view-source, proxy, DevTools lewat cara lain). Penghambat di atas hanya menyulitkan pemakai awam & alat otomatis sederhana; jangan menaruh rahasia apa pun di JS / HTML. Keamanan sebenarnya bertumpu pada password ter-hash, sesi terenkripsi, validasi di server, dan **repo yang PRIVATE** dengan `secret` + apikey acak panjang.

## Mengubah tampilan website (JS)
Edit di `src/setting/`, lalu `npm install && npm run bundle` → hasil ke `public/setting/`. (Hasil build sudah disertakan, deploy biasa tidak butuh build.)

## Deploy
1. Upload ke repo GitHub **private** (apikey ada di `config.js`), lalu import di vercel.com (Framework: *Other*).
2. Edit `config.js`:
   - `BotName` → nama bot-mu.
   - `apiKeys` → apikey acak panjang (sama dengan `nodemailer_key` di `setting.js` bot). `secret` → acak panjang, jangan diganti-ganti.
   - `store` → di Vercel **wajib**: buat database Redis gratis di https://upstash.com, salin *REST URL* & *REST TOKEN*. (Fungsi serverless tidak punya disk tetap, jadi sesi editor disimpan di sini.)
3. Di bot `setting.js`: `nodemailer_api` = alamat website (`https://nama.vercel.app`), `nodemailer_key` = apikey.

Tanpa Vercel (VPS/panel): `npm install && node server.js` (port dari `PORT`). `store` boleh kosong, sesi disimpan di `data/`.

## 1. Kirim email — `POST /api/email`
```json
{ "apikey": "...", "email": "pengirim@gmail.com", "password": "app-password", "name": "Nama Bot",
  "to": "tujuan@mail.com", "subject": "Kode verifikasi", "text": "Kode: 123456", "html": "<b>123456</b>" }
```
`email`+`password` = akun SMTP pengirim (Gmail: pakai *App Password*), `name` = nama pengirim. Host otomatis dari domain (gmail, outlook, yahoo, zoho, icloud, selain itu `smtp.<domain>`); bisa ditimpa dengan `host`, `port`, `secure`. Opsional `replyTo`.
Respons: `{ "ok": true, "id": "..." }`.

## 2. Website pengaturan
Alur: bot `POST /api/session` (apikey) → website membalas link `/setting-profile/<token>` → bot kirim link ke **chat pribadi** user → user buka (login dulu kalau browser belum login; akun harus sama dengan pemilik link) → edit → **Simpan** → bot mengecek hasilnya tiap ±8 detik dan menerapkannya.

- **Profil** (`.setprofil`): nama, bio, banner (pilih / upload, GIF boleh), bingkai, badge. Pilihannya diambil dari `media/profile/` bot. Preview banner / bingkai / badge animasi **bergerak** sama seperti hasil `.profile` di WhatsApp (GIF).
  Melihat profil: `.profile` (profilmu) · `.profile @tag` / reply / nomor (profil orang lain).
- **Welcome / Bye** (`.setwelcome banner`, `.setbye banner`, khusus admin grup): tampil pertama kali = kartu bawaan bot, **semua bagiannya (bidang miring, garis, siku foto, bintang, bar "Member ke", cincin foto grup, teks, ikon) sudah jadi blok** yang bisa diedit / digeser / dihapus. Tambah blok (teks, balok, persegi, lingkaran, segitiga, bintang, garis, ikon, gambar, foto member, foto grup), tombol ⬤ Lingkaran / ■ Persegi / ⇔ 1:1, kunci rasio, ganti font, atur latar, geser / ubah ukuran / putar, daftar layer (sembunyikan / kunci), undo/redo, caption.
  Warna & teks template ikut `cardColors` / `cardText` di `setting.js` bot.
- Link berlaku 30 menit (`config.sessionMinutes`). Login browser: salah password berulang dibatasi per IP & per email (10 percobaan / 15 menit per email).

### Menambah aset profil
Taruh file di `media/profile/{banners,frames,badges}` **bot**, dan salin juga ke `public/media/profile/...` di sini (nama file sama) supaya preview — termasuk animasinya — muncul. Tanpa salinan tetap bisa dipilih, preview-nya hanya kotak nama.

### Catatan teknis
- `src/setting/cardrender.js` = renderer yang sama dengan `Bot/lib/cardrender.js` (preview web = hasil di WhatsApp). Kalau diubah, salin ke keduanya, lalu `npm run bundle`.
- Font ada di `public/fonts` (sama dengan `Bot/media/fonts`).

## 3. Akun — `/api/verify`
Dipakai perintah bot `.daftar <email>` (purpose `register`; nama lama `verify` masih diterima), `.login` (purpose `login`), `.changepassword` (purpose `reset`) dan `.changeemail <email baru>` (purpose `email`; `pass` = hash password akun wajib, hasil `result` = `{ number, email baru, pass:'' }`). Link di email / dari bot selalu membuka `/verify/<token>`; halamannya menyesuaikan diri dengan purpose.
- **Aturan akun:** satu akun = satu nomor, **tidak ada logout**. `.daftar` dan `.login` ditolak bot untuk nomor yang sudah terdaftar. Email yang sudah dipakai akun lain tidak bisa didaftarkan lagi (diarahkan ke `.login`).
- **`.daftar`:** bot mengirim `create` (dengan SMTP dari `setting.js` bot), API mengirim email HTML berisi link sekali pakai. Di halaman itu user mengisi Akun, Password, Ulangi password. Hash password (scrypt `s1$`) disimpan sementara, lalu bot mengambilnya lewat `result` dan `close`.
- **`.login`:** `create` dengan purpose `login` **tidak mengirim email**, hanya membuat link (`url` di respons) yang dikirim bot ke chat pribadi. User mengisi **email + password** di halaman itu:
  1. Website menyimpan percobaan itu sementara (terenkripsi, maks 60 detik) → `result` bot berstatus `checking` berisi email yang diketik.
  2. Bot mencari akun dengan email itu dan menjawab lewat `verdict`: `found:true` + **hash password akun** (website memeriksa password-nya sendiri, password asli tidak pernah dikirim ke bot), atau `found:false` (email belum terdaftar → user disuruh `.daftar`).
  3. Password dihapus dari catatan begitu dijawab. Halaman memeriksa status tiap 2 dtk dan menampilkan hasilnya (salah password / belum terdaftar / diterima).
  4. Diterima → `result` berstatus `done` → bot memeriksa ulang semua syarat lalu **memindahkan akun ke nomor ini; nomor lama otomatis keluar** (jadi nomor kosong biasa).
  - Pembatas: 5 kali gagal per link → terkunci 10 menit (`maxLoginTries`), maks 10 percobaan / 15 menit per email, 1 link / 60 detik / nomor, 12 / hari / nomor.
- `config.js`: `verifyMinutes` (link `.daftar`, default 30), `loginMinutes` (link `.login`, default 15), `resetMinutes` (ganti password, default 15), `emailMinutes` (ganti email, default 15), `requireVerified` (default true: editor web hanya untuk akun terdaftar yang punya password).
- Akun SMTP: isi `smtp` di `config.js` (disarankan), atau `nodemailer_email` / `nodemailer_password` (Gmail App Password) di `setting.js` bot. Nama pengirim = `BotName`. (`.login` tidak mengirim email, jadi tidak butuh SMTP.)
