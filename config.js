// Pengaturan email-api. TIDAK perlu environment variable: isi langsung di file ini (repo sebaiknya PRIVATE).
// Nilai env (kalau ada) hanya dipakai sebagai cadangan.
const env = (k, d = '') => (typeof process !== 'undefined' && process.env[k]) || d

export default {
  // APIKEY: sama persis dengan `nodemailer_key` di setting.js bot. Boleh lebih dari satu.
  apiKeys: [env('API_KEY', 'GANTI-DENGAN-APIKEY-PANJANG-DAN-ACAK')],

  // Alamat website (tanpa / di akhir), mis. https://nama-project.vercel.app. Kosong = diambil otomatis dari request.
  baseUrl: env('BASE_URL', ''),

  // Rahasia untuk mengenkripsi link. Kosong = diturunkan dari apikey pertama (cukup aman, tidak perlu diisi).
  secret: env('LINK_SECRET', ''),

  // Penyimpanan sesi editor.
  //  - Di Vercel WAJIB isi (karena fungsi serverless tidak punya disk tetap): buat database gratis di https://upstash.com (Redis),
  //    lalu salin "REST URL" dan "REST TOKEN" ke sini.
  //  - Di VPS / panel / komputer sendiri (node server.js): boleh dikosongkan, sesi disimpan di folder data/.
  store: { url: env('UPSTASH_REDIS_REST_URL', ''), token: env('UPSTASH_REDIS_REST_TOKEN', '') },

  requireVerified: true, // editor profil / welcome hanya untuk akun yang sudah verifikasi email & punya password (.verify)
  verifyMinutes: 30,  // link verifikasi akun (email) berlaku sekian menit
  sessionMinutes: 30, // link editor berlaku sekian menit sejak dibuat bot
  maxLoginTries: 5    // salah password berturut-turut sebelum link dikunci 10 menit
}
