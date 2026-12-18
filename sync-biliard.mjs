// Membuat salinan fisika biliard untuk browser dari satu-satunya sumber: lib/games/billiard-physics.js
// Jalankan setiap kali billiard-physics.js diubah:   node sync-biliard.mjs   (atau: npm run sync:biliard)
import fs from 'node:fs'
const src = fs.readFileSync(new URL('./lib/games/billiard-physics.js', import.meta.url), 'utf8')
const names = [...src.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1])
const body = src.replace(/^export /gm, '')
const out = `// DIBUAT OTOMATIS dari lib/games/billiard-physics.js oleh sync-biliard.mjs — jangan diedit di sini.\nwindow.BilliardPhysics = (() => {\n'use strict'\n${body}\nreturn { ${names.join(', ')} }\n})()\n`
fs.mkdirSync(new URL('./public/biliard-assets/', import.meta.url), { recursive: true })
fs.writeFileSync(new URL('./public/biliard-assets/physics.js', import.meta.url), out)
console.log('physics.js dibuat:', names.join(', '))
