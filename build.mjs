// Build JS website: src/setting/*.js (sumber, TIDAK dipublikasikan) → public/setting/*.js (digabung + diperkecil, nama variabel diacak).
// Jalankan setelah mengubah file di src/setting/:   npm install && npm run bundle
// Hasil build sudah disertakan di public/setting/, jadi deploy biasa tidak perlu build.
import { build } from 'esbuild'

const common = { bundle: true, minify: true, legalComments: 'none', target: 'es2020', charset: 'ascii', logLevel: 'info' }
await build({ ...common, format: 'esm', entryPoints: ['src/setting/profile.js', 'src/setting/welcome.js', 'src/setting/verify.js', 'src/setting/dashboard.js', 'src/setting/store.js'], outdir: 'public/setting' })
await build({ ...common, bundle: false, format: 'iife', entryPoints: ['src/setting/guard.js', 'src/setting/boot.js'], outdir: 'public/setting' })
console.log('build selesai')
