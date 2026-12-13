# Email API + Website Pengaturan Profile & Welcome

Satu project untuk bot WhatsApp: **kirim email** (`/api/email`) dan **website pengaturan** profile / welcome (`/setting-profile/...`, `/setting-welcome/...`).
Semua pakai **satu APIKEY** dan **tanpa environment variable** — isi `config.js`.

## Deploy
1. Upload ke repo GitHub **private** (apikey ada di `config.js`), lalu import di vercel.com (Framework: *Other*).
2. Edit `config.js`:
   - `apiKeys` → apikey acak panjang (sama dengan `nodemailer_key` di `setting.js` bot).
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
Alur: bot `POST /api/session` (apikey) → website membalas link `/setting-profile/number=<terenkripsi>` → bot kirim link ke **chat pribadi** user → user buka, masukkan password akun (atau `nopassword` kalau belum punya) → edit → **Simpan** → bot mengecek hasilnya tiap ±8 detik dan menerapkannya.

- **Profil** (`.setprofil`): nama, bio, banner (pilih / upload, GIF boleh), bingkai, badge. Pilihannya diambil dari `media/profile/` bot. Preview banner / bingkai / badge animasi **bergerak** sama seperti hasil `.profile` di WhatsApp (GIF).
  Melihat profil: `.profile` (profilmu) · `.profile @tag` / reply / nomor (profil orang lain).
- **Welcome / Bye** (`.setwelcome banner`, `.setbye banner`, khusus admin grup): tampil pertama kali = kartu bawaan bot, **semua bagiannya (bidang miring, garis, siku foto, bintang, bar "Member ke", cincin foto grup, teks, ikon) sudah jadi blok** yang bisa diedit / digeser / dihapus. Tambah blok (teks, balok, persegi, lingkaran, segitiga, bintang, garis, ikon, gambar, foto member, foto grup), tombol ⬤ Lingkaran / ■ Persegi / ⇔ 1:1, kunci rasio, ganti font, atur latar, geser / ubah ukuran / putar, daftar layer (sembunyikan / kunci), undo/redo, caption.
  Warna & teks template ikut `cardColors` / `cardText` di `setting.js` bot.
- Link berlaku 30 menit (`config.sessionMinutes`), 5x salah password = dikunci 10 menit.

### Menambah aset profil
Taruh file di `media/profile/{banners,frames,badges}` **bot**, dan salin juga ke `public/media/profile/...` di sini (nama file sama) supaya preview — termasuk animasinya — muncul. Tanpa salinan tetap bisa dipilih, preview-nya hanya kotak nama.

### Catatan teknis
- `public/setting/cardrender.js` = renderer yang sama dengan `Bot/lib/cardrender.js` (preview web = hasil di WhatsApp). Kalau diubah, salin ke keduanya.
- Font ada di `public/fonts` (sama dengan `Bot/media/fonts`).

## 3. Verifikasi akun — `/api/verify`
Dipakai perintah bot `.verify <email>`. Bot mengirim `create` (dengan SMTP dari `setting.js` bot), API mengirim email HTML berisi link sekali pakai ke `/verify/<token>`. Di halaman itu user mengisi Akun, Password, Ulangi password. Hash password (scrypt `s1$`) disimpan sementara, lalu bot mengambilnya lewat `result` dan `close`.
- `config.js`: `verifyMinutes` (masa berlaku link, default 30), `requireVerified` (default true: editor web hanya untuk akun terverifikasi yang punya password).
- Bot: isi `nodemailer_email`, `nodemailer_password` (Gmail App Password), `nodemailer_name` di `setting.js`.
- Login `nopassword` sudah dihapus; password dibuat lewat `.verify`.
