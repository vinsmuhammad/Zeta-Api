// FOOTBALL — lawan komputer, atau 2 pemain online (public acak / ajak teman). Selain pemain hanya menonton.
const IDLE_MS = 150_000, PAUSE_MS = 75_000, PICK_MS = 600_000
const LEVELS = { mudah: 1, sedang: 1, susah: 1 }
const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d)

// ONLINE (public / teman): HP pemilik menjalankan pertandingan, HP lawan mengirim kontrol lewat WebRTC.
// Server hanya meneruskan jabat tangan (offer/answer) dan memantau siapa yang hilang.
const GONE_MS = 45_000, SETUP_MS = 90_000
const pvp = (r) => r.mode !== 'bot'
const draw = (r, g, text) => g.end(r, { winner: null, name: '', text })
function lose(r, why, g, i = 0) {
  if (r.status === 'over') return
  if (r.players.length < 2) return draw(r, g, 'ruang dibatalkan')
  g.end(r, { winner: 1 - i, name: r.players[1 - i].name, text: `${r.players[i].name} kalah — ${why}` })
}
function sync(r, i, sh, g) {
  const now = Date.now()
  r.seen[i] = now
  if (typeof sh.sdp === 'string' && sh.sdp.length < 12000) { // lawan = offer, pemilik = answer
    if (i === 1) { r.offer = sh.sdp; r.answer = '' } else r.answer = sh.sdp
    g.bump(r)
  }
  if (sh.lost) { // koneksi putus: seri hanya kalau KEDUA pihak masih ada dan melaporkannya
    r.lost[i] = now
    if (now - r.lost[1 - i] < 30_000) return draw(r, g, 'koneksi kedua pemain terputus, tidak ada pemenang')
  }
  g.bump(r) // simpan kabar terakhir
}

export default {
  max: 2,
  levels: LEVELS,
  setup: (r) => Object.assign(r, { s: [0, 0], c: 0, t: -1, o: -1, pz: 0, st: false, seen: [0, 0], lost: [0, 0], offer: '', answer: '' }),
  begin(r) { r.at = Date.now(); r.seen = [r.at, r.at] },
  autoStart: (r) => r.mode === 'bot' || r.players.length === 2,
  leave: (r, i, why, g) => { if (i === 0 || pvp(r)) lose(r, why, g, i) },
  action(r, i, a, g) {
    if (i < 0 || r.status !== 'playing' || a.type !== 'sync') return
    const sh = a.shot && typeof a.shot === 'object' ? a.shot : {}
    if (pvp(r)) { sync(r, i, sh, g); if (r.status === 'over' || i !== 0) return }
    else if (i !== 0) return
    if (sh.sdp || sh.ping || sh.lost) return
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
  due: (r, now) => {
    if (r.status !== 'playing') return false
    if (pvp(r)) return r.st ? now - Math.min(...r.seen) > GONE_MS : now - Math.min(...r.seen) > SETUP_MS
    return (r.pz && now - r.pz > PAUSE_MS) || now - r.at > (r.st ? IDLE_MS : PICK_MS)
  },
  advance(r, g) {
    if (!pvp(r)) return lose(r, r.pz && Date.now() - r.pz > PAUSE_MS ? 'jeda terlalu lama' : 'tidak ada kabar (terputus)', g)
    if (!r.st) return draw(r, g, 'pertandingan tidak jadi dimulai')
    lose(r, 'tidak ada kabar (terputus)', g, r.seen[0] <= r.seen[1] ? 0 : 1)
  },
  view: (r, i) => ({ s: r.s, c: r.c, t: r.t, o: r.o, p: !!r.pz, st: !!r.st, level: r.level, owner: r.players[0].name, rival: r.players[1]?.name || '', rtc: i === 0 ? r.offer : i === 1 ? r.answer : '' }),
  you: (i) => (i < 0 ? null : i),
  wait: (r) => (r.status === 'playing' ? 2500 : 2000)
}
