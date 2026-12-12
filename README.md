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

- **Profil** (`.setprofile` atau `.profile setting`): nama, bio, banner (pilih / upload, GIF boleh), bingkai, badge. Pilihannya diambil dari `media/profile/` bot.
- **Welcome / Bye** (`.editwelcome`, `.editbye`, khusus admin grup): tambah blok (teks, balok, gambar, foto member, foto grup), ganti font, atur latar, geser / ubah ukuran / putar, urutan layer, bentuk foto lingkaran / kotak, undo/redo, caption.
- Link berlaku 30 menit (`config.sessionMinutes`), 5x salah password = dikunci 10 menit.

### Menambah aset profil
Taruh file di `media/profile/{banners,frames,badges}` **bot**, dan salin juga ke `public/media/profile/...` di sini supaya preview muncul (tanpa salinan tetap bisa dipilih, preview-nya hanya kotak nama).

### Catatan teknis
- `public/setting/cardrender.js` = renderer yang sama dengan `Bot/lib/cardrender.js` (preview web = hasil di WhatsApp). Kalau diubah, salin ke keduanya.
- Font ada di `public/fonts` (sama dengan `Bot/media/fonts`).
