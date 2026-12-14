// Build JS website: src/setting/*.js (sumber, TIDAK dipublikasikan) → public/setting/*.js (digabung + diperkecil, nama variabel diacak).
// Jalankan setelah mengubah file di src/setting/:   npm install && npm run build
// Hasil build sudah disertakan di public/setting/, jadi deploy biasa tidak perlu build.
import { build } from 'esbuild'
import fs from 'node:fs'

const common = { bundle: true, minify: true, legalComments: 'none', target: 'es2020', charset: 'ascii', logLevel: 'info' }
await build({ ...common, format: 'esm', entryPoints: ['src/setting/profile.js', 'src/setting/welcome.js', 'src/setting/verify.js'], outdir: 'public/setting' })
await build({ ...common, bundle: false, format: 'iife', entryPoints: ['src/setting/guard.js'], outdir: 'public/setting' })
// sumber lama yang tidak boleh lagi dipublikasikan (sudah digabung ke bundel di atas)
for (const f of ['public/setting/common.js', 'public/setting/cardrender.js']) fs.rmSync(f, { force: true })
console.log('build selesai')
