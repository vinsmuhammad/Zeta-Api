// Pengaturan email-api. TIDAK perlu environment variable: isi langsung di file ini (repo WAJIB PRIVATE).
// Nilai env (kalau ada) hanya dipakai sebagai cadangan.
const env = (k, d = '') => (typeof process !== 'undefined' && process.env[k]) || d

export default {
  // NAMA BOT — tampil di email (pengirim, judul, isi), judul & header halaman website. Ganti sesuai nama botmu.
  BotName: env('BOT_NAME', 'Zeta Bot'),

  // APIKEY: sama persis dengan `nodemailer_key` di setting.js bot. Boleh lebih dari satu. Pakai acak panjang (>= 32 karakter).
  apiKeys: [env('API_KEY', 'abowyksiYagsboeksihwbisluiekwistvwjoeos')],

  // Alamat website (tanpa / di akhir), mis. https://nama-project.vercel.app. Kosong = diambil otomatis dari request.
  baseUrl: env('BASE_URL', ''),

  // Rahasia untuk mengenkripsi link, token login & data sesi di penyimpanan. WAJIB diisi acak panjang (>= 32 karakter),
  // dan jangan diganti-ganti (kalau diganti, semua sesi yang sedang berjalan hangus). Kosong = diturunkan dari apikey pertama.
  secret: env('LINK_SECRET', ''),

  // (Opsional, DISARANKAN) Akun pengirim email di sisi server. Kalau diisi, bot tidak perlu lagi mengirim email & password SMTP
  // di setiap permintaan (password SMTP tidak lagi lewat jaringan). Kosongkan `nodemailer_email` / `nodemailer_password` di setting.js bot.
  // Gmail: pakai App Password. host/port/secure boleh dikosongkan (otomatis dari domain email).
  smtp: {
    email: env('SMTP_EMAIL', 'zetabot08@gmail.com'), password: env('SMTP_PASSWORD', 'kbtz eenm vxvq ygdj'),
    fromEmail: env('SMTP_FROM', ''), host: env('SMTP_HOST', ''), port: Number(env('SMTP_PORT', '0')) || 0
  },

  // Penyimpanan sesi editor.
  //  - Di Vercel WAJIB isi (karena fungsi serverless tidak punya disk tetap): buat database gratis di https://upstash.com (Redis),
  //    lalu salin "REST URL" dan "REST TOKEN" ke sini.
  //  - Di VPS / panel / komputer sendiri (node server.js): boleh dikosongkan, sesi disimpan di folder data/ (terenkripsi).
  store: { url: env('UPSTASH_REDIS_REST_URL', 'https://talented-rattler-185331.upstash.io'), token: env('UPSTASH_REDIS_REST_TOKEN', 'gQAAAAAAAtPzAAIgcDJlY2ZhMGY0OGFhMGE0NmFhYTkzM2I2MmY5OTk1ODA3MA') }, // isi lewat ENV (Vercel → Settings → Environment Variables), jangan ditulis di file ini

  // Di belakang nginx / Cloudflare / proxy sendiri (bukan Vercel)? Isi true (nginx) atau 'cloudflare' supaya IP pengunjung asli dipakai untuk pembatas laju.
  // Biarkan false kalau server dibuka langsung ke internet (header proxy bisa dipalsukan).
  trustProxy: env('TRUST_PROXY', '') === 'cloudflare' ? 'cloudflare' : env('TRUST_PROXY', '') === '1',

  requireVerified: true, // editor profil / welcome hanya untuk akun yang sudah terdaftar (email) & punya password (.daftar / .login)
  verifyMinutes: 30,  // link pendaftaran akun (.daftar, dikirim lewat email) berlaku sekian menit
  loginMinutes: 15,   // link halaman login (.login) berlaku sekian menit
  resetMinutes: 15,   // link ganti password (.changepassword) berlaku sekian menit
  sessionMinutes: 30, // link editor berlaku sekian menit sejak dibuat bot
  maxLoginTries: 5,   // salah password berturut-turut sebelum link dikunci 10 menit

  // Keamanan website (semua aktif secara bawaan)
  security: {
    rateLimit: true,        // batasi permintaan per IP (login, verifikasi, API)
    browserOnlyPages: true, // endpoint halaman hanya menerima permintaan dari browser di website ini (menolak curl / postman / skrip biasa)
    blockTools: true,       // tolak User-Agent alat scan / scraper / HTTP client yang umum (curl, wget, sqlmap, httrack, dst.)
    antiInspect: true       // halaman memuat guard.js (blok klik kanan / F12 / lihat sumber, kosongkan halaman saat DevTools terdeteksi)
  }
}
