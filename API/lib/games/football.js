// FOOTBALL — satu pemain (pemilik ruang) melawan komputer. Pertandingannya berjalan di HP pemilik; server menyimpan
// ruang, kepemilikan, chat, skor, dan hasil. Siapa pun yang membuka link tetapi bukan pemilik hanya MENONTON
// (papan skor langsung + chat). Skor dilaporkan klien pemilik lewat aksi 'sync', jadi ini bukan anti-curang penuh.
//
// Kalah otomatis: pemilik menyerah, jeda lebih dari PAUSE_MS, atau tidak ada kabar (HP mati / halaman ditutup) lebih dari IDLE_MS.
const IDLE_MS = 150_000, PAUSE_MS = 75_000, PICK_MS = 600_000
const LEVELS = { mudah: 1, sedang: 1, susah: 1 }
const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d)

function lose(r, why, g) {
  if (r.status === 'over') return
  const nm = r.players[0].name
  g.end(r, { winner: 1, name: r.players[1]?.name || 'Bot', text: `${nm} kalah — ${why}` })
}

export default {
  max: 2,
  botOnly: true, // hanya mode lawan komputer; tidak ada lawan manusia
  levels: LEVELS,
  setup: (r) => Object.assign(r, { s: [0, 0], c: 0, t: -1, o: -1, pz: 0, st: false }),
  begin(r) { r.at = Date.now() },
  autoStart: (r) => r.mode === 'bot',
  leave: (r, i, why, g) => { if (i === 0) lose(r, why === 'menyerah' ? 'menyerah' : why, g) },
  action(r, i, a, g) {
    if (i !== 0 || r.status !== 'playing' || a.type !== 'sync') return
    const sh = a.shot && typeof a.shot === 'object' ? a.shot : {}
    const s = Array.isArray(sh.s) ? [int(sh.s[0], 0, 40, 0), int(sh.s[1], 0, 40, 0)] : r.s
    if (sh.end) {
      r.s = s; r.st = true; r.pz = 0
      const w = s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : null
      return g.end(r, { winner: w, name: w === null ? '' : r.players[w].name, text: w === null ? `seri ${s[0]} – ${s[1]}` : `${r.players[w].name} menang ${s[0]} – ${s[1]}` })
    }
    r.s = s; r.st = true
    r.c = int(sh.c, 0, 5400, r.c); r.t = int(sh.t, 0, 5, r.t); r.o = int(sh.o, 0, 5, r.o)
    r.pz = sh.p ? r.pz || Date.now() : 0
    g.touch(r) // r.at = kabar terakhir dari pemilik
  },
  due: (r, now) => r.status === 'playing' && ((r.pz && now - r.pz > PAUSE_MS) || now - r.at > (r.st ? IDLE_MS : PICK_MS)),
  advance(r, g) { lose(r, r.pz && Date.now() - r.pz > PAUSE_MS ? 'jeda terlalu lama' : 'tidak ada kabar (terputus)', g) },
  view: (r) => ({ s: r.s, c: r.c, t: r.t, o: r.o, p: !!r.pz, st: !!r.st, level: r.level, owner: r.players[0].name }),
  you: (i) => (i < 0 ? null : i),
  wait: (r) => (r.status === 'playing' ? 2500 : 2000)
}
