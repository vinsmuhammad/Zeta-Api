// FOOTBALL — mesin permainan (fisika, AI, aturan). Murni logika: tidak menyentuh DOM, jadi bisa diuji di Node.
// Lapangan penuh 11 lawan 11 (10 pemain + kiper, formasi 4-3-3) dilihat dari atas dengan kamera miring, seperti Stickman Soccer.
// Aturan Piala Dunia: tim yang tersisa 6 pemain (karena kartu merah) dinyatakan kalah dan pertandingan dihentikan.
// Offside (garis offside, tendangan bebas tidak langsung, penanda di layar), restart (lemparan/pojok/gawang/bebas/penalti) dengan formasi tanpa tumpang-tindih & semua pemain menatap pemegang bola, operan AI bergaya Piala Dunia.
// Dunia: x = panjang lapangan (-PX..PX), z = lebar lapangan (-PZ..PZ), y = tinggi dari tanah. Tim 0 membela gawang kiri (x = -PX) dan menyerang ke kanan.
// Bidang gawang/adu penalti memakai koordinat layar sendiri (bagian bawah berkas ini) dan tidak berubah.
;(function (root) {
  'use strict'
  const PX = 1000, PZ = 600, GW = 100, GHT = 66, GD = 54, BR = 7, BOXX = 330, BOXZ = 380, SIXX = 125, SIXZ = 175, SPOT = 230, CIRC = 170
  const GRAV = 1000, DT = 1 / 120, TAU = Math.PI * 2, V0 = 150, SPR = 1.34, CHARGE = .2, PCH = .19, TAPP = .05, PR = 11, REACH = 30
  const W = 1280, H = 640
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a)
  const pick = (a) => a[(Math.random() * a.length) | 0], hyp = Math.hypot
  // SIDE: 0 = babak pertama (tim 0 membela gawang kiri) · 1 = babak kedua (tim bertukar sisi lapangan seperti di FIFA)
  let SIDE = 0
  const att = (t) => ((t ^ SIDE) ? -1 : 1), ownX = (t) => ((t ^ SIDE) ? PX : -PX)
  const defOfRight = () => (ownX(1) > 0 ? 1 : 0) // tim yang membela gawang kanan (x = +PX)

  const TEAMS = [
    { id: 'elang', name: 'Elang', code: 'ELA', c1: '#e5484d', c2: '#f2f2f5', c3: '#f2f2f5' },
    { id: 'banteng', name: 'Banteng', code: 'BAN', c1: '#3b82f6', c2: '#0e1f46', c3: '#f2f2f5' },
    { id: 'harimau', name: 'Harimau', code: 'HAR', c1: '#f59e0b', c2: '#1f1400', c3: '#1f1400' },
    { id: 'naga', name: 'Naga', code: 'NAG', c1: '#22c55e', c2: '#06260f', c3: '#f2f2f5' },
    { id: 'petir', name: 'Petir', code: 'PET', c1: '#facc15', c2: '#1d2433', c3: '#1d2433' },
    { id: 'badai', name: 'Badai', code: 'BAD', c1: '#a855f7', c2: '#f2f2f5', c3: '#f2f2f5' }
  ]
  // spd: kecepatan lari · think: jeda berpikir · gk: kemampuan kiper · acc: ketepatan tembakan · shoot: nafsu menembak · tk: peluang merebut bola · shootD: jarak tembak
  const LV = {
    mudah: { spd: .84, think: .2, gk: .5, acc: .42, shoot: .5, tk: .09, shootD: 330, pass: .45, risk: .8 },
    sedang: { spd: .94, think: .13, gk: .72, acc: .66, shoot: .72, tk: .15, shootD: 430, pass: .6, risk: .62 },
    susah: { spd: 1.03, think: .08, gk: .9, acc: .86, shoot: .92, tk: .23, shootD: 540, pass: .75, risk: .48 }
  }
  // ===== FORMASI · PERAN · TAKTIK =====
  // slot = [peran, nomor punggung, u, v] — u: 0 = gawang sendiri .. 1 = gawang lawan (bentuk seperti papan formasi), v: -1 kiri .. +1 kanan. 10 pemain + kiper.
  // 4-3-3 mengikuti gambar referensi: bek sayap (5 & 4) sedikit lebih tinggi dari bek tengah (3 & 2), segitiga gelandang 7-6 dengan 10 di depan, sayap 11 & 8, striker 9 paling depan.
  const FORMS = {
    '4-3-3': [['LB', 5, .38, -.78], ['CB', 3, .27, -.27], ['CB', 2, .27, .27], ['RB', 4, .38, .78], ['CM', 7, .52, -.36], ['AM', 10, .65, 0], ['CM', 6, .52, .36], ['LW', 11, .73, -.7], ['RW', 8, .73, .7], ['ST', 9, .85, 0]],
    '4-4-2': [['LB', 3, .36, -.78], ['CB', 5, .26, -.27], ['CB', 4, .26, .27], ['RB', 2, .36, .78], ['LM', 11, .54, -.72], ['CM', 8, .5, -.25], ['CM', 6, .5, .25], ['RM', 7, .54, .72], ['ST', 10, .8, -.2], ['ST', 9, .82, .2]],
    '4-2-3-1': [['LB', 3, .36, -.78], ['CB', 5, .26, -.27], ['CB', 4, .26, .27], ['RB', 2, .36, .78], ['DM', 6, .44, -.22], ['DM', 8, .44, .22], ['LW', 11, .66, -.7], ['AM', 10, .68, 0], ['RW', 7, .66, .7], ['ST', 9, .86, 0]],
    '3-5-2': [['CB', 5, .26, -.45], ['CB', 4, .23, 0], ['CB', 3, .26, .45], ['LWB', 11, .5, -.86], ['CM', 8, .52, -.34], ['DM', 6, .42, 0], ['CM', 10, .56, .34], ['RWB', 7, .5, .86], ['ST', 9, .8, -.2], ['ST', 2, .82, .2]]
  }
  const FORM_KEYS = Object.keys(FORMS)
  const LINE_OF = { CB: 'D', LB: 'D', RB: 'D', LWB: 'D', RWB: 'D', DM: 'M', CM: 'M', AM: 'M', LM: 'M', RM: 'M', LW: 'F', RW: 'F', ST: 'F' }
  const WIDE = { LB: 1, RB: 1, LWB: 1, RWB: 1, LM: 1, RM: 1, LW: 1, RW: 1 }
  // line: tinggi garis belakang · press: jumlah pemain yang menekan bola · pd: jarak maksimal menekan · width: lebar tim · comp: kerapatan antar lini
  // over: overlap bek sayap (0/1 sisi bola/2 keduanya) · up: seberapa ikut naik-turun mengikuti bola · dir: kecenderungan operan langsung ke depan · cnt: serang balik
  const TACS = {
    seimbang: { name: 'Seimbang', line: .25, press: 2, pd: 520, width: 1, comp: 1, over: 1, up: 1, dir: .5, cnt: 0 },
    menyerang: { name: 'Menyerang', line: .31, press: 2, pd: 600, width: 1.1, comp: 1.08, over: 2, up: 1.2, dir: .4, cnt: 0 },
    bertahan: { name: 'Bertahan', line: .15, press: 1, pd: 380, width: .92, comp: .86, over: 0, up: .75, dir: .6, cnt: 0 },
    balik: { name: 'Serang Balik', line: .17, press: 1, pd: 420, width: 1.05, comp: .95, over: 0, up: .9, dir: .9, cnt: 1 },
    tekan: { name: 'Tekan Tinggi', line: .35, press: 3, pd: 720, width: 1, comp: .9, over: 1, up: 1.15, dir: .5, cnt: 0 }
  }
  const TAC_KEYS = Object.keys(TACS)
  const NF = 10, GKK = 10, MIN_PLAYERS = 7 // kurang dari 7 pemain (tersisa 6) = kalah
  const stIdx = (form) => FORMS[form].findIndex((q) => q[0] === 'ST')

  // ======================================================= PERTANDINGAN =======================================================
  function mkPlayer(team, k, gk, form) {
    const sl = gk ? ['GK', 1, .05, 0] : FORMS[form][k]
    return { team, k, gk, role: sl[0], ln: gk ? 'G' : LINE_OF[sl[0]], wide: !!WIDE[sl[0]], num: sl[1], x: 0, z: 0, vx: 0, vz: 0, dx: att(team), dz: 0, fc: att(team), st: 1, spr: false, ph: Math.random() * 6, act: 'run', t: 0, cd: 0, noPick: 0,
      chg: 0, pchg: 0, wall: false, kt: -1, kick: null, cel: 0, home: { u: sl[2], v: sl[3] }, line: 0, ai: { t: Math.random() * .1, tx: 0, tz: 0, spr: false, hold: 0 }, dive: null, wasDown: false, mk: k }
  }
  const ctl = () => ({ mx: 0, mz: 0, sprint: false, shoot: false, pass: false, attack: false, swap: false, ws: false, wp: false, wa: false, wsw: false })
  function create(o) {
    SIDE = 0
    const hum = o.human || [false, false]
    const form = [0, 1].map((t) => (o.forms && FORMS[o.forms[t]] ? o.forms[t] : hum[t] ? '4-3-3' : pick(['4-3-3', '4-3-3', '4-4-2', '4-2-3-1', '3-5-2'])))
    const tac = [0, 1].map((t) => (o.tacs && TACS[o.tacs[t]] ? o.tacs[t] : hum[t] ? 'seimbang' : pick(['seimbang', 'seimbang', 'menyerang', 'bertahan', 'balik', 'tekan'])))
    const g = {
      form, tac, press: [[], []], sup: [[], []], wonAt: [-99, -99], lostAt: [-99, -99], lastHold: -1,
      kind: 'match', teams: o.teams, human: o.human || [false, false], lv: LV[o.level] || LV.sedang, T: o.secs || 90, on: o.on || (() => {}), t: 0, acc: 0, ts: 1,
      phase: o.intro === false ? 'ready' : 'intro', pt: 0, clock: 0, half: 0, score: [0, 0], scorers: [[], []], last: null, lastTeam: 0, owner: null, recv: null, sp: null,
      ball: { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, roll: 0, rd: 0, sp: 0 }, P: [], field: [[], []], gk: [], act: [null, null], chaser: [null, null],
      ctrl: [ctl(), ctl()], autoSw: [true, true], offQ: [], cards: [[0, 0], [0, 0]], cardFx: null, rolesT: 0, switchT: 0, tkT: 0, excite: 0, sfxCd: {}, first: o.first === 1 ? 1 : 0, ev: [], rip: [0, 0], lastScorer: 0, stallT: 0, side: 0,
      ref: mkRef(), rpOn: !!o.replay, rec: [], recA: 0, rq: null, rp: null, gone: []
    }
    for (let t = 0; t < 2; t++) {
      const f = Array.from({ length: NF }, (_, k) => mkPlayer(t, k, false, form[t])), k = mkPlayer(t, GKK, true)
      g.field[t] = f; g.gk[t] = k; g.P.push(...f, k); g.act[t] = f[stIdx(form[t])]; g.chaser[t] = g.act[t]
    }
    if (g.phase === 'intro') lineup(g)
    else kickoff(g, g.first, true)
    return g
  }
  const emit = (g, n, d) => { try { g.on(n, d) } catch (e) {} }

  // barisan perkenalan di tengah lapangan (tim 0 di kiri, tim 1 di kanan)
  function lineup(g) {
    for (let t = 0; t < 2; t++) {
      const s = att(t); const order = [g.gk[t], ...g.field[t]]
      order.forEach((p, i) => { p.x = -s * (62 + i * 27); p.z = i % 2 ? 15 : -15; p.vx = p.vz = 0; p.act = 'line'; p.dx = 0; p.dz = -1; p.fc = s })
    }
    const b = g.ball; Object.assign(b, { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0 }); g.owner = null
  }
  function kickoff(g, team, quiet) {
    SIDE = g.side
    g.phase = 'ready'; g.pt = 0; g.stallT = 0; g.sp = null; g.recv = null; g.off = null; g.ko = { team, partners: [] }
    Object.assign(g.ball, { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0 })
    for (let t = 0; t < 2; t++) {
      const s = att(t), kick = t === team, f = g.field[t], k = g.gk[t]
      let n2 = 0
      for (const q of f) { // bentuk formasi di separuh lapangan sendiri
        const sl = FORMS[g.form[t]][q.k]; let x = ownX(t) + s * clamp(sl[2] * .62, .06, .46) * 2 * PX, z = sl[3] * PZ * .78
        if (!kick && q.ln !== 'D' && hyp(x, z) < 205) x = -s * Math.max(Math.sqrt(Math.max(0, 205 * 205 - z * z)), 30) // di luar lingkaran tengah
        q.x = x; q.z = z
      }
      const sts = f.filter((q) => q.role === 'ST')
      if (kick && sts[0]) {
        // kickoff sungguhan (seperti foto referensi): bola diam di titik tengah, pengambil & satu rekan berdiri berdampingan tepat di sisi bola
        // (di separuh lapangan sendiri), satu rekan lagi sedikit di belakang; pemain lain tetap di posisi formasi di separuh lapangan sendiri
        const tk = sts[0]
        tk.x = -s * 11; tk.z = -7
        const ps = f.filter((q) => q !== tk && q.ln !== 'D').sort((a, b) => b.home.u - a.home.u).slice(0, 2)
        if (ps[0]) { ps[0].x = -s * 10; ps[0].z = 21 }
        if (ps[1]) { ps[1].x = -s * 78; ps[1].z = -92 }
        g.ko.partners = ps; g.ko.taker = tk
      }
      k.x = ownX(t) + s * 38; k.z = 0
      for (const p of g.P) if (p.team === t) { p.vx = p.vz = 0; p.act = 'run'; p.t = 0; p.kt = -1; p.kick = null; p.chg = 0; p.cd = 0; p.noPick = 0; p.cel = 0; p.dive = null; p.dx = s; p.dz = 0; p.fc = s; p.ai.t = 0; p.spr = false }
      g.act[t] = f.find((q) => q.role === 'ST') || f[f.length - 1]; g.chaser[t] = g.act[t]
    }
    g.owner = g.field[team].find((q) => q.role === 'ST') || g.field[team][g.field[team].length - 1]
    g.ball.x = 0; g.ball.z = 0
    kickoffRef(g)
    if (!quiet) emit(g, 'ready', { team })
  }

  // ======================================================= WASIT =======================================================
  // wasit hanya hiasan (tidak ikut bermain, tidak masuk g.P): berdiri di dekat lingkaran tengah saat kickoff, lalu mengikuti bola di sisi lapangan
  const mkRef = () => ({ ref: true, team: -1, k: 0, gk: false, role: 'REF', num: 0, x: 40, z: -(CIRC + 50), vx: 0, vz: 0, dx: 0, dz: 1, fc: 1, st: 1, act: 'run', t: 0, ph: 0, kt: -1, kick: null, cel: 0, chg: 0, pchg: 0, dive: null })
  function kickoffRef(g) { const r = g.ref; if (!r) return; r.x = 40; r.z = -(CIRC + 50); r.vx = r.vz = 0; r.dx = 0; r.dz = 1; r.fc = 1 }
  function updRef(g, dt) {
    const r = g.ref; if (!r) return
    const b = g.ball; let tx, tz
    if (g.phase === 'ready' || g.phase === 'intro' || g.phase === 'half' || g.phase === 'end') { tx = 40; tz = -(CIRC + 50) }
    else if (g.phase === 'set' && g.sp) {
      const sp = g.sp, n = hyp(sp.x, sp.z) || 1
      tx = sp.x - (sp.x / n) * 95; tz = sp.z - (sp.z / n) * 95 + (sp.z >= 0 ? -30 : 30)
    } else { tx = b.x * .88; tz = b.z >= 0 ? b.z - 175 : b.z + 175 }
    tx = clamp(tx, -PX + 90, PX - 90); tz = clamp(tz, -PZ + 60, PZ - 60)
    const dx = tx - r.x, dz = tz - r.z, d = hyp(dx, dz), sp = Math.min(165, d * 2.4), k = Math.min(1, 6 * dt)
    r.vx += ((d > 4 ? dx / d : 0) * sp - r.vx) * k; r.vz += ((d > 4 ? dz / d : 0) * sp - r.vz) * k
    r.x += r.vx * dt; r.z += r.vz * dt; r.ph += hyp(r.vx, r.vz) * dt * .085
    const lx = b.x - r.x, lz = b.z - r.z, ln = hyp(lx, lz) || 1, k2 = Math.min(1, 5 * dt)
    r.dx += (lx / ln - r.dx) * k2; r.dz += (lz / ln - r.dz) * k2; const nn = hyp(r.dx, r.dz) || 1; r.dx /= nn; r.dz /= nn
    if (Math.abs(lx) > 14) r.fc = Math.sign(lx)
  }

  // ======================================================= REPLAY (seperti FIFA) =======================================================
  // Mesin merekam keadaan tiap 1/30 detik. Setiap GOL dan setiap PELANGGARAN (selain offside) permainan berhenti dan diputar ulang:
  // potongan 1 = kamera siaran mengikuti bola, potongan 2 = gerak lambat dari sudut lain. Setiap pemain manusia bisa menekan LEWATI;
  // replay berhenti lebih awal hanya bila semua pemain manusia sudah memilih lewati (lawan komputer otomatis setuju).
  const REC_DT = 1 / 30, REC_KEEP = 12
  function snapP(p, id) {
    const k = p.kick
    return { id, team: p.team, k: p.k, gk: !!p.gk, ref: !!p.ref, role: p.role, num: p.num, x: p.x, z: p.z, vx: p.vx, vz: p.vz, dx: p.dx, dz: p.dz, fc: p.fc, act: p.act, t: p.t, ph: p.ph, kt: p.kt, kk: k ? k.kind : null, kdx: k && k.dx || 0, kdz: k && k.dz || 0, cel: p.cel, dd: p.dive ? p.dive.dir : 0, dh: p.dive && p.dive.h ? 1 : 0 }
  }
  function snap(g) {
    const ps = [], b = g.ball
    for (const p of g.P) ps.push(snapP(p, p.team * 100 + (p.gk ? 99 : p.k)))
    for (const p of g.gone) if (g.t - p.goneT < 1.4) ps.push(snapP(p, p.team * 100 + p.k)) // pemain yang baru kena kartu merah tetap terlihat di rekaman
    if (g.ref) ps.push(snapP(g.ref, 999))
    return { t: g.t, ph: g.phase, ps, b: [b.x, b.y, b.z, b.roll, b.rd, b.sp], rip: [g.rip[0], g.rip[1]], ex: g.excite }
  }
  function record(g, dt) {
    if (!g.rpOn || g.phase === 'intro' || g.phase === 'replay' || g.phase === 'end' || g.phase === 'half') return
    g.recA += dt
    if (g.recA < REC_DT) return
    g.recA -= REC_DT; if (g.recA > REC_DT) g.recA = 0
    g.rec.push(snap(g))
    while (g.rec.length && g.t - g.rec[0].t > REC_KEEP) g.rec.shift()
  }
  // ambil potongan rekaman: dari 'pre' detik sebelum kejadian sampai 'post' detik sesudahnya; mulai dari awal fase permainan terakhir (tidak melewati restart)
  function buildClip(g, tev, pre, post) {
    const fr = g.rec; if (fr.length < 6) return null
    let iEv = -1; for (let i = 0; i < fr.length; i++) if (fr[i].t < tev - 1e-6) iEv = i // bingkai terakhir SEBELUM kejadian
    if (iEv < 0) return null
    let i0 = iEv; while (i0 > 0 && fr[i0 - 1].ph === 'play' && fr[iEv].t - fr[i0 - 1].t <= pre) i0--
    let i1 = iEv; while (i1 + 1 < fr.length && fr[i1 + 1].t <= tev + post) i1++
    const out = fr.slice(i0, i1 + 1), evT = fr[iEv].t
    if (out.length < 5) return null
    return { fr: out, t0: out[0].t, D: out[out.length - 1].t - out[0].t, ev: evT - out[0].t }
  }
  function queueReplay(g, kind, info) {
    if (!g.rpOn || g.rp) return
    g.rq = Object.assign({ kind, t0: g.t }, info)
  }
  function startReplay(g) {
    const q = g.rq; g.rq = null
    if (!q || !g.rpOn || g.phase === 'end') return false
    const goal = q.kind === 'goal'
    const clip = buildClip(g, q.t0, goal ? 5.4 : 3.8, goal ? 1.5 : .62)
    if (!clip) return false
    const D = clip.D, tail = Math.min(D, goal ? 2.5 : 1.7)
    const segs = [{ a: 0, b: D, sp: goal ? 1.1 : 1, cam: 'tv' }, { a: Math.max(0, D - tail), b: D, sp: .36, cam: goal ? 'goal' : 'foul' }]
    // setelah peluit pelanggaran mesin langsung memindahkan bola & pemain ke posisi tendangan bebas (lompatan posisi).
    // Supaya replay mulus: bingkai sesudah kejadian memakai posisi bingkai kejadian yang diperpanjang dengan kecepatannya, bola dikunci di tempat.
    if (!goal) {
      const evf = clip.fr.filter((f) => f.t - clip.t0 <= clip.ev + 1e-6).pop()
      if (evf) {
        const em = {}; for (const e of evf.ps) em[e.id] = e
        for (const f of clip.fr) {
          if (f.t - clip.t0 <= clip.ev + 1e-6) continue
          const dt = f.t - evf.t, tau = (1 - Math.exp(-3 * dt)) / 3, dec = Math.exp(-3 * dt)
          for (const a of f.ps) { const e = em[a.id]; if (!e) continue; a.x = e.x + e.vx * tau; a.z = e.z + e.vz * tau; a.vx = e.vx * dec; a.vz = e.vz * dec }
          f.b = evf.b.slice(); f.b[5] = 0
        }
      }
    }
    g.rp = { kind: q.kind, info: q, fr: clip.fr, t0: clip.t0, D, ev: clip.ev, segs, si: 0, tp: 0, el: 0, sel: 0, i: 0, skip: [!g.human[0], !g.human[1]], ending: 0, prev: g.phase, px: {}, view: null }
    g.phase = 'replay'; g.ts = 1; g.owner = null
    for (const p of g.P) { p.chg = 0; p.pchg = 0 }
    rpView(g.rp, g)
    emit(g, 'replay', { kind: q.kind, info: q })
    return true
  }
  // semua pemain manusia sudah memilih lewati? (komputer otomatis setuju)
  const rpAllSkip = (R) => R.skip[0] && R.skip[1]
  function replaySkip(g, team) {
    const R = g.rp; if (!R || g.phase !== 'replay' || !g.human[team] || R.skip[team]) return false
    R.skip[team] = true; emit(g, 'replay-skip', { team, all: rpAllSkip(R) })
    if (rpAllSkip(R) && !R.ending) { R.ending = 1; R.endT = 0 }
    return true
  }
  function endReplay(g) {
    const R = g.rp; g.rp = null; g.rq = null
    if (!R) return
    g.recA = 0
    if (R.kind === 'goal') { g.phase = 'goal'; g.pt = 3.2 } else { g.phase = R.prev === 'replay' ? 'set' : R.prev }
    emit(g, 'replay-end', { kind: R.kind })
  }
  const lerpA = (a, b, u) => a + (b - a) * u
  function rpView(R, g) {
    const fr = R.fr, S = R.segs[R.si], tp = clamp(R.tp, 0, R.D)
    if (R.i >= fr.length - 1 || fr[R.i].t - R.t0 > tp) R.i = 0
    while (R.i < fr.length - 2 && fr[R.i + 1].t - R.t0 <= tp) R.i++
    const A = fr[R.i], B = fr[Math.min(R.i + 1, fr.length - 1)], span = (B.t - A.t) || 1, u = clamp((R.t0 + tp - A.t) / span, 0, 1)
    if (!B.m) { B.m = {}; for (const q of B.ps) B.m[q.id] = q }
    const P = []; let ref = null
    for (const a of A.ps) {
      const b = B.m[a.id] || a
      let o = R.px[a.id]; if (!o) o = R.px[a.id] = { team: a.team, k: a.k, gk: a.gk, ref: a.ref, role: a.role, num: a.num, kick: null, dive: null, chg: 0, pchg: 0, wasDown: false }
      o.x = lerpA(a.x, b.x, u); o.z = lerpA(a.z, b.z, u); o.vx = lerpA(a.vx, b.vx, u); o.vz = lerpA(a.vz, b.vz, u)
      o.dx = a.dx; o.dz = a.dz; o.fc = a.fc; o.act = a.act; o.cel = a.cel
      o.t = a.act === b.act ? lerpA(a.t, b.t, u) : a.t; o.ph = lerpA(a.ph, b.ph, u)
      o.kt = a.kt >= 0 && b.kt >= 0 ? lerpA(a.kt, b.kt, u) : a.kt
      o.kick = a.kk ? { kind: a.kk, dx: a.kdx, dz: a.kdz } : null
      o.dive = a.act === 'dive' ? { dir: a.dd, h: !!a.dh } : null
      if (a.ref) ref = o; else P.push(o)
    }
    const bb = [0, 1, 2, 3, 4, 5].map((i) => lerpA(A.b[i], B.b[i], u))
    R.view = { P, ref, ball: { x: bb[0], y: bb[1], z: bb[2], roll: bb[3], rd: bb[4], sp: bb[5], vx: 0, vz: 0, vy: 0 }, teams: g.teams, rip: [lerpA(A.rip[0], B.rip[0], u), lerpA(A.rip[1], B.rip[1], u)], excite: lerpA(A.ex, B.ex, u), t: R.t0 + tp, pt: 0, phase: 'replay', human: [false, false], act: [null, null], side: g.side, score: g.score, two: g.two, sp: null, off: null, offFx: null, cardFx: null, owner: null, goalBy: null, lastScorer: g.lastScorer }
    R.seg = S; R.u = u
  }
  function replayStep(g, dt) {
    const R = g.rp; if (!R) { g.phase = 'set'; return }
    R.el += dt; R.sel += dt
    const S = R.segs[R.si], HOLD = .4 // jeda singkat di awal tiap potongan (selama transisi)
    if (R.sel > HOLD) R.tp += dt * S.sp
    if (R.ending) { R.endT += dt; if (R.endT > .32) return endReplay(g) }
    else if (R.tp >= S.b) {
      if (R.si + 1 < R.segs.length) { R.si++; R.sel = 0; R.tp = R.segs[R.si].a }
      else if (R.sel > (S.b - S.a) / S.sp + HOLD + .55) { R.ending = 1; R.endT = 0 }
    }
    rpView(R, g)
    for (const c of g.ctrl) { c.ws = c.shoot; c.wp = c.pass; c.wa = c.attack; c.wsw = c.swap }
  }
  function setTactic(g, t, key) { if (TACS[key]) { g.tac[t] = key; emit(g, 'tactic', { t, key }) } }
  const clockText = (g) => { const s = Math.min(5400, Math.floor((g.clock / g.T) * 5400)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') }
  const minute = (g) => Math.min(90, Math.floor((g.clock / g.T) * 90))
  const skip = (g) => { if (g.phase === 'intro') g.pt = Math.max(g.pt, 5.2) }

  // ------- bantu -------
  const dist2 = (a, b) => hyp(a.x - b.x, a.z - b.z)
  const hasBall = (g, t) => !!(g.owner && g.owner.team === t)
  function release(g, vx, vz, vy) {
    const b = g.ball, o = g.owner
    if (!o) return
    g.owner = null; b.vx = vx; b.vz = vz; b.vy = vy || 0
    if (o.gk) { o.act = o.act === 'hold' ? 'run' : o.act }
  }
  function give(g, p) {
    const b = g.ball; b.lob = false; const pr = g.last; p.prev = pr && pr.team === p.team && pr !== p ? pr : null; p.recvT = g.t // p.prev = pengoper (supaya tidak langsung dioper balik)
    g.owner = p; g.last = p; g.lastTeam = p.team; g.recv = null; b.vx = b.vz = b.vy = 0; b.y = p.gk ? 22 : BR
    if (g.human[p.team] && !p.gk && g.act[p.team] !== p && g.phase !== 'set') g.act[p.team] = p
    if (p.gk) { p.act = 'hold'; p.t = 0; p.ai.hold = rnd(.5, 1.1) }
  }
  function nearestOpp(g, p, maxD, front) {
    let best = null, bd = maxD || 1e9
    for (const q of g.P) {
      if (q.team === p.team || q.act === 'line') continue
      const d = dist2(p, q); if (d >= bd) continue
      if (front && ((q.x - p.x) * p.dx + (q.z - p.z) * p.dz) < 0) continue
      bd = d; best = q
    }
    return best ? [best, bd] : [null, bd]
  }
  const lead = (p, t) => ({ x: p.x + p.vx * t, z: p.z + p.vz * t })

  // ------- tendangan -------
  function startKick(g, p, kind, o) {
    if (p.kt >= 0 || p.cd > 0 || p.act === 'down' || p.act === 'slide') return false
    p.kt = 0; p.kick = Object.assign({ kind, done: false }, o); p.cd = .3; p.chg = 0
    emit(g, 'swing', { p, ch: o.ch || .3 }); return true
  }
  // operan pertama kickoff ke salah satu rekan yang berdiri di sisi pengambil (arah tombol memilih rekan)
  function kickoffPass(g, p, ax, az) {
    const ps = ((g.ko && g.ko.partners) || []).filter((q) => q.act !== 'down'), b = g.ball
    let q = null
    if (hyp(ax, az) > .2) { let bs = -2; for (const c of ps) { const vx = c.x - p.x, vz = c.z - p.z, cs = (vx * ax + vz * az) / ((hyp(vx, vz) || 1) * hyp(ax, az)); if (cs > bs) { bs = cs; q = c } } }
    else q = ps[Math.random() < .78 ? 0 : 1] || ps[0] // AI: hampir selalu mengoper ke rekan di sebelahnya
    if (!q) q = g.field[p.team].find((c) => c !== p && c.act !== 'down')
    if (!q) return false
    const dx = q.x - b.x, dz = q.z - b.z, d = hyp(dx, dz) || 1
    return startKick(g, p, 'pass', { dx, dz, sp: clamp(rollSpeed(d + 10), 90, 520), vy: 0, target: q, ch: .3 })
  }
  function strike(g, p) {
    const k = p.kick, b = g.ball
    p.kick.done = true
    const near = g.owner === p || (!g.owner && dist2(p, b) < 34 && b.y < 34)
    if (!near) return
    const ko = g.phase === 'ready'
    if (ko) { g.phase = 'play'; g.pt = 0; emit(g, 'whistle', { kind: 'start' }) } // operan pertama = peluit & jam mulai
    let dx = k.dx, dz = k.dz; const n = hyp(dx, dz) || 1; dx /= n; dz /= n
    let sp, vy = 0
    if (k.kind === 'shoot') {
      const ch = clamp(k.ch, .1, 1)
      sp = lerp(430, 1000, ch); vy = lerp(20, 300, ch * ch)
      if (b.y > 20) vy *= .6
      const noise = g.human[p.team] && !p.gk ? 0 : (1 - (p.gk ? .8 : g.lv.acc)) * (.08 + .17 * ch)
      const a = Math.atan2(dz, dx) + rnd(-noise, noise); dx = Math.cos(a); dz = Math.sin(a)
    } else if (k.kind === 'pass') { sp = k.sp; vy = k.vy || 0 }
    else if (k.kind === 'lob') { // bola lambung: kecepatan & tinggi dihitung agar mendarat di sasaran
      sp = k.sp; vy = k.vy
    }
    g.owner = null
    if (!ko) { b.x = p.x + dx * 12; b.z = p.z + dz * 12 } // kickoff: bola tetap di titik tengah
    b.y = Math.max(BR, b.y)
    const inh = k.kind === 'pass' || k.kind === 'lob' || (g.human[p.team] && !p.gk) ? 0 : .2; b.lob = k.kind === 'lob'; b.vx = dx * sp + p.vx * inh; b.vz = dz * sp + p.vz * inh; b.vy = vy
    p.noPick = .28; g.last = p; g.lastTeam = p.team
    if ((k.kind === 'pass' || k.kind === 'lob') && !p.gk && g.phase === 'play') markOffside(g, p, k.target); else if (k.kind === 'shoot' && !p.gk && g.phase === 'play') markOffside(g, p, null); else if (p.gk) g.off = null
    g.recv = k.target ? { p: k.target, t: g.t } : null
    if (k.target && g.human[p.team] && !k.target.gk) { g.act[p.team] = k.target }
    if (p.gk) p.act = 'run'
    emit(g, 'kick', { p, ch: k.ch || sp / 1000, x: b.x, y: b.y, z: b.z, sp, kind: k.kind })
  }
  // arah bola lob sampai (tx,tz) dalam waktu fl — versi tembakan (sengaja sedikit melebihi sasaran)
  function lobShot(p, b, tx, ty0, fl) {
    const dx = tx - b.x, dz = ty0 - b.z, d = hyp(dx, dz) || 1
    return { dx: dx / d, dz: dz / d, sp: d / fl * 1.08, vy: GRAV * fl / 2 }
  }
  // bola lambung untuk OPER: mendarat TEPAT di (tx,tz) setelah fl detik. Memperhitungkan tinggi awal bola dan hambatan udara.
  function lobTo(p, b, tx, tz, fl) {
    const dx = tx - b.x, dz = tz - b.z, d = hyp(dx, dz) || 1
    const f = (1 - Math.exp(-.1 * fl)) / .1, y0 = b.y == null ? BR : b.y
    return { dx: dx / d, dz: dz / d, sp: d / f, vy: (BR - y0 + .5 * GRAV * fl * fl) / fl }
  }
  // jarak gelinding bola di tanah dari kecepatan awal v (gesekan: v' = -.8v - 34) dan kebalikannya
  const FA = 42.5
  const rollDist = (v) => v / .8 - FA * Math.log((v + FA) / FA) / .8
  function rollSpeed(d) { let lo = 0, hi = 1250; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (rollDist(m) < d) lo = m; else hi = m } return (lo + hi) / 2 }
  // jarak maksimum dari (x,z) searah (dx,dz) sampai garis lapangan (diberi jarak aman)
  function toLine(x, z, dx, dz) {
    const n = hyp(dx, dz) || 1, ux = dx / n, uz = dz / n; let m = 1e9
    if (ux > .001) m = Math.min(m, (PX - 45 - x) / ux); else if (ux < -.001) m = Math.min(m, (-PX + 45 - x) / ux)
    if (uz > .001) m = Math.min(m, (PZ - 40 - z) / uz); else if (uz < -.001) m = Math.min(m, (-PZ + 40 - z) / uz)
    return Math.max(60, m)
  }
  // memilih rekan untuk operan. (dx,dz) = arah bidikan; cone = batas kosinus
  function passTarget(g, p, dx, dz, cone, maxD) {
    let best = null, bs = -1e9
    const s = att(p.team)
    for (const q of g.P) {
      if (q.team !== p.team || q === p || q.act === 'down' || q.act === 'line') continue
      const vx = q.x - p.x, vz = q.z - p.z, d = hyp(vx, vz); if (d < 70 || d > (maxD || 760)) continue
      const cs = (vx * dx + vz * dz) / d; if (cs < cone) continue
      const [, od] = nearestOpp(g, q, 160)
      let sc = cs * 120 - d * .09 + Math.min(od, 160) * .35 + (q.x - p.x) * s * .03 - (q.gk ? 70 : 0)
      if (!p.gk && q.x * s > Math.max(offLine(g, p.team), p.x * s) + 4) sc -= 260 // posisi offside
      // jalur operan tidak boleh dilewati lawan
      for (const o of g.P) { if (o.team === p.team) continue; const t = ((o.x - p.x) * vx + (o.z - p.z) * vz) / (d * d); if (t > .08 && t < .95 && hyp(p.x + vx * t - o.x, p.z + vz * t - o.z) < 26) sc -= 70 }
      if (sc > bs) { bs = sc; best = q }
    }
    return best
  }
  // kecepatan awal bola menggelinding agar menempuh jarak d dalam waktu T (gesekan: v' = -.8v - 34)
  function passSpeed(d, T) { const A = 42.5, e = Math.exp(-.8 * T); return clamp((d + A * T) * .8 / (1 - e) - A, 240, 900) }
  // pw: 0 = ketuk (oper otomatis & akurat) · 0.2–1 = tahan tombol: kecepatan oper diatur (pelan ... keras, >0.86 = bola lambung)
  function doPass(g, p, dx, dz, cone, pw) {
    pw = pw || 0
    const q = passTarget(g, p, dx, dz, cone), man = pw > .2, fac = man ? lerp(.62, 1.5, pw) : 1, lob = man && pw > .86
    if (q) {
      let L = { x: q.x, z: q.z }, T = .6
      for (let i = 0; i < 3; i++) { const d = hyp(L.x - p.x, L.z - p.z) || 1; T = clamp(d / (480 * fac), .24, 1.6); L = lead(q, T * .8); L.x = clamp(L.x, -PX + 30, PX - 30); L.z = clamp(L.z, -PZ + 30, PZ - 30) }
      const d = hyp(L.x - p.x, L.z - p.z) || 1
      let ax = L.x - p.x, az = L.z - p.z
      if (man && pw > .8) { const a = Math.atan2(az, ax) + rnd(-1, 1) * (pw - .8) * .3; ax = Math.cos(a); az = Math.sin(a) } // terlalu keras = kurang akurat
      if (lob) { const o = lobTo(p, g.ball, L.x, L.z, clamp(d / 430, .55, 1.3)); return startKick(g, p, 'lob', { dx: o.dx, dz: o.dz, sp: o.sp, vy: o.vy, target: q, ch: .6 }) }
      return startKick(g, p, 'pass', { dx: ax, dz: az, sp: passSpeed(d, T), vy: 0, target: q, ch: .4, pw })
    }
    // tidak ada rekan di arah bidikan: bola tidak boleh meluncur keluar lapangan
    const room = toLine(p.x, p.z, dx, dz), n0 = hyp(dx, dz) || 1
    if (lob) {
      const dd = Math.min(lerp(320, 700, clamp((pw - .86) / .14, 0, 1)), room), o = lobTo(p, g.ball, p.x + dx / n0 * dd, p.z + dz / n0 * dd, clamp(dd / 430, .55, 1.3))
      return startKick(g, p, 'lob', { dx: o.dx, dz: o.dz, sp: o.sp, vy: o.vy, ch: .6 })
    }
    let sp0 = man ? lerp(260, 840, pw) : 430
    if (rollDist(sp0) > room) sp0 = Math.max(200, rollSpeed(room))
    return startKick(g, p, 'pass', { dx, dz, sp: sp0, vy: 0, ch: .35, pw })
  }
  // ------- aturan offside -------
  function offLine(g, t) { // garis offside = pemain lawan kedua dari belakang (kiper termasuk), tidak melewati garis tengah
    const s = att(t); let a = -1e9, b = -1e9
    for (const q of g.P) { if (q.team === t || q.act === 'line') continue; const v = q.x * s; if (v > a) { b = a; a = v } else if (v > b) b = v }
    return Math.max(b, 0)
  }
  // Hukum offside (seperti FIFA): pemain berada di posisi offside bila di separuh lapangan lawan, lebih dekat ke gawang lawan daripada bola
  // DAN daripada pemain lawan kedua dari belakang, pada saat rekan menendang / mengoper. Ia baru dihukum bila menyentuh bola itu (ikut bermain).
  // Tidak ada offside pada lemparan ke dalam, tendangan gawang, sepak pojok. Bola yang sengaja disentuh lawan (tepisan, blok, tekel, sundulan) menghapus status offside.
  function markOffside(g, p, target) {
    const t = p.team, s = att(t), line = Math.max(offLine(g, t), p.x * s), set = []
    for (const q of g.field[t]) if (q !== p && q.act !== 'down' && q.act !== 'line' && q.x * s > line + 4) set.push(q)
    g.off = set.length ? { team: t, set, t: g.t, passer: p, lx: line * s, s } : null
  }
  function offsideCheck(g, p) { // dipanggil saat sebuah pemain menyentuh bola; true = offside diberikan
    const o = g.off; if (!o) return false
    if (g.t - o.t > 4.5 || p.team !== o.team || o.set.indexOf(p) < 0) { g.off = null; return false } // disentuh lawan / rekan yang onside = status offside hilang
    g.off = null
    g.offFx = { x: p.x, z: p.z, lx: o.lx, team: p.team, num: p.num, t: 0 }
    emit(g, 'offside', { p })
    setpiece(g, 'free', 1 - p.team, clamp(p.x, -PX + 60, PX - 60), clamp(p.z, -PZ + 40, PZ - 40), false, true)
    return true
  }
  const inBox = (g, p) => Math.abs(p.x - ownX(p.team)) < BOXX && Math.abs(p.z) < BOXZ && (p.x - ownX(p.team)) * att(p.team) > -4

  // ------- gerakan khusus -------
  function slide(g, p) {
    if (p.act !== 'run' || p.cd > 0 || p.gk || p.kt >= 0) return false
    p.act = 'slide'; p.t = .55; p.cd = .9; p.chg = 0; p.tkMiss = false; p.hit = false
    const n = hyp(p.dx, p.dz) || 1, sp = 330
    p.vx = p.dx / n * sp; p.vz = p.dz / n * sp
    emit(g, 'slide', { p }); return true
  }
  // sev: 1 = pelanggaran biasa, 2 = kartu kuning, 3 = kartu merah langsung
  function foul(g, p, q, sev) {
    let card = sev === 3 ? 2 : sev === 2 ? 1 : 0
    if (card === 1) { p.yc = (p.yc || 0) + 1; if (p.yc >= 2) card = 2 }
    stun(g, q, .9)
    if (card) g.cards[p.team][card - 1]++
    const t = p.team, fx = clamp(q.x, -PX + 60, PX - 60), fz = clamp(q.z, -PZ + 40, PZ - 40)
    const pen = Math.abs(q.x - ownX(t)) < BOXX && Math.abs(q.z) < BOXZ && (q.x - ownX(t)) * att(t) > 0
    g.cardFx = card ? { x: p.x, z: p.z, card, t: 0 } : null
    queueReplay(g, 'foul', { team: p.team, num: p.num, card, pen, vteam: q.team, vnum: q.num, min: minute(g) })
    emit(g, 'foul', { p, q, card, pen })
    if (card === 2) g.offQ.push(p)
    if (pen) setpiece(g, 'free', q.team, ownX(t) + att(t) * SPOT, 0, true)
    else setpiece(g, 'free', q.team, fx, fz)
  }
  function sendOff(g, p) {
    const t = p.team, i = g.field[t].indexOf(p); if (i < 0 || g.phase === 'end') return
    g.field[t].splice(i, 1); const j = g.P.indexOf(p); if (j >= 0) g.P.splice(j, 1)
    p.goneT = g.t; g.gone.push(p); if (g.gone.length > 6) g.gone.shift()
    if (g.owner === p) g.owner = null
    if (g.sp && g.sp.taker === p) g.sp.taker = g.field[t][0]
    if (g.act[t] === p) g.act[t] = g.field[t].find((q) => q.act !== 'down') || g.field[t][0]
    if (g.chaser[t] === p) g.chaser[t] = g.field[t][0]
    if (g.recv && g.recv.p === p) g.recv = null
    // aturan Piala Dunia: tersisa kurang dari 7 pemain (6 atau kurang, termasuk kiper) = tim itu kalah, pertandingan dihentikan
    const left = g.field[t].length + 1
    emit(g, 'sendoff', { p, team: t, left })
    if (left < MIN_PLAYERS) forfeit(g, t)
  }
  // tim t dinyatakan kalah: bila lawan sudah unggul skor dipertahankan, selain itu lawan diberi kemenangan 3-0
  function forfeit(g, t) {
    if (g.phase === 'end') return
    const w = 1 - t
    if (g.score[w] <= g.score[t]) { g.score[w] = 3; g.score[t] = 0 }
    g.forfeit = t; g.owner = null; g.sp = null
    emit(g, 'forfeit', { team: t, score: g.score.slice() })
    finish(g)
  }
  function stun(g, p, tm) { p.act = 'down'; p.t = tm; p.chg = 0; p.pchg = 0; p.kt = -1; p.kick = null; if (g.owner === p) release(g, p.vx * .4, p.vz * .4, 0); emit(g, 'fall', { p }) }

  // ------- aturan: bola keluar, sepak pojok, gawang, lemparan -------
  function setpiece(g, kind, team, x, z, pen, off) {
    const b = g.ball
    g.phase = 'set'; g.pt = 0; g.owner = null; g.recv = null
    Object.assign(b, { x, y: BR, z, vx: 0, vy: 0, vz: 0 })
    let taker
    if (kind === 'goalkick') taker = g.gk[team]
    else { taker = null; let bd = 1e9; for (const p of g.field[team]) { const d = hyp(p.x - x, p.z - z); if (p.act !== 'down' && d < bd) { bd = d; taker = p } } }
    const s = att(team), inX = kind === 'throw' ? 0 : kind === 'free' ? s : -Math.sign(x) || s, inZ = kind === 'throw' ? -Math.sign(z) : 0
    // penendang berdiri di belakang bola menghadap ke dalam lapangan
    if (kind === 'throw') { taker.x = x; taker.z = z + Math.sign(z) * 14 } else if (kind === 'corner') { taker.x = x + Math.sign(x) * 12; taker.z = z + Math.sign(z) * 12 } else { taker.x = x - inX * 12; taker.z = z }
    taker.vx = taker.vz = 0; taker.dx = kind === 'throw' ? 0 : inX; taker.dz = kind === 'throw' ? inZ : 0; if (kind !== 'throw') taker.fc = inX
    taker.act = 'run'; taker.kt = -1; taker.kick = null; taker.chg = 0
    // lawan mundur
    for (const q of g.P) { if (q.team === team || q.gk) continue; const d = hyp(q.x - x, q.z - z); if (d < 130) { const a = Math.atan2(q.z - z, q.x - x); q.x = x + Math.cos(a) * 130; q.z = z + Math.sin(a) * 130 } }
    for (const q of g.P) q.wall = false
    if (kind === 'free' && !pen && !off) { // tembok pertahanan
      const gxw = -ownX(team), dg = hyp(gxw - x, z)
      if (dg < 640) {
        const ang = Math.atan2(-z, gxw - x), cand = g.field[1 - team].filter((q) => q.act !== 'down').sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z)).slice(0, dg < 480 ? 3 : 2)
        cand.forEach((q, i) => { const off = (i - (cand.length - 1) / 2) * 27; q.x = x + Math.cos(ang) * 142 - Math.sin(ang) * off; q.z = z + Math.sin(ang) * 142 + Math.cos(ang) * off; q.vx = q.vz = 0; q.wall = true; q.dx = -Math.cos(ang); q.dz = -Math.sin(ang) })
      }
    }
    g.off = null
    g.sp = { kind, team, taker, x, z, pen: !!pen, off: !!off, t: 0, auto: kind === 'corner' ? rnd(1.3, 1.9) : rnd(1.7, 2.4), defTz: (Math.random() < .5 ? -1 : 1) * rnd(25, GW - 28), aim: null, ready: false, rt: 0 }
    layoutRestart(g, g.sp) // semua pemain mendapat posisi masing-masing (tanpa tumpang-tindih) & menatap pemegang bola
    if (g.human[team] && !taker.gk) g.act[team] = taker
    emit(g, 'out', { kind, team })
  }
  function outOfPlay(g) {
    const b = g.ball, lt = g.lastTeam
    if (Math.abs(b.z) > PZ + 6) { const team = 1 - lt; return setpiece(g, 'throw', team, clamp(b.x, -PX + 70, PX - 70), Math.sign(b.z) * (PZ - 1)) }
    if (Math.abs(b.x) > PX + 6) {
      const dR = defOfRight(), def = b.x > 0 ? dR : 1 - dR
      if (lt === def) { const team = 1 - def; return setpiece(g, 'corner', team, Math.sign(b.x) * (PX - 8), Math.sign(b.z || 1) * (PZ - 8)) }
      return setpiece(g, 'goalkick', def, Math.sign(b.x) * (PX - 140), 0)
    }
  }
  // memilih rekan untuk restart (lemparan, tendangan bebas, tendangan gawang): arah stik manusia bila ada, kalau tidak ke dalam lapangan; dekat lebih disukai
  function pickRestart(g, p, c, dx0, dz0, maxD) {
    const aimed = c && c.mx * c.mx + c.mz * c.mz > .1, dx = aimed ? c.mx : dx0, dz = aimed ? c.mz : dz0
    return passTarget(g, p, dx, dz, aimed ? .25 : -.35, maxD) || passTarget(g, p, dx, dz, -1.01, maxD + 250)
  }
  // operan rendah menyusur tanah ke (tx,tz); true bila dipakai
  function groundPass(g, sp, tx, tz) {
    const b = g.ball, d = hyp(tx - sp.x, tz - sp.z) || 1, T = clamp(d / 430, .3, 1.15), v = passSpeed(d, T)
    Object.assign(b, { x: sp.x, y: BR, z: sp.z, vx: (tx - sp.x) / d * v, vz: (tz - sp.z) / d * v, vy: 0 }); b.lob = false
  }
  // ===== bidikan manusia: restart (lemparan, pojok, tendangan gawang/bebas, penalti) & kiper memegang bola =====
  const aimStick = (c) => (c && c.mx * c.mx + c.mz * c.mz > .12 ? [c.mx, c.mz] : null)
  // rekan sasaran umpan menurut arah stik: SELALU rekan setim (tidak pernah lawan / tempat kosong). prev = pilihan sebelumnya (agar tidak berkedip)
  function aimTarget(g, from, team, st, prev, o) {
    o = o || {}
    const s = att(team), lo = o.min || 70, hi = o.max || 1100
    let best = null, bs = -1e9
    for (let pass = 0; pass < 2 && !best; pass++) {
      for (const q of g.field[team]) {
        if (q === from || q.act === 'down' || q.act === 'line') continue
        const vx = q.x - from.x, vz = q.z - from.z, d = hyp(vx, vz)
        if (pass === 0 && (d < lo || d > hi)) continue
        let sc
        if (st) sc = (vx * st[0] + vz * st[1]) / ((d || 1) * hyp(st[0], st[1])) * 260 - d * .06
        else sc = -d * .12 + (q.x - from.x) * s * .05
        // lebih suka rekan yang tidak dijaga lawan & jalur operannya tidak dilewati lawan (tetap hanya rekan setim)
        const [, od] = nearestOpp(g, q, 160); sc += Math.min(od, 160) * .6 - (od < 60 ? 60 : 0)
        for (const o2 of g.P) { if (o2.team === team) continue; const tt = ((o2.x - from.x) * vx + (o2.z - from.z) * vz) / (d * d || 1); if (tt > .08 && tt < .95 && hyp(from.x + vx * tt - o2.x, from.z + vz * tt - o2.z) < 30) sc -= 90 }
        if (o.box !== undefined) sc -= hyp(q.x - o.box, q.z) * .15
        if (q === prev) sc += st ? 18 : 120
        if (sc > bs) { bs = sc; best = q }
      }
    }
    return best
  }
  function faceTo(p, tx, tz, dt) {
    const dx = tx - p.x, dz = tz - p.z, n = hyp(dx, dz); if (n < 1) return
    const k = Math.min(1, 14 * dt); p.dx += (dx / n - p.dx) * k; p.dz += (dz / n - p.dz) * k
    const m = hyp(p.dx, p.dz) || 1; p.dx /= m; p.dz /= m; if (Math.abs(dx) > 14) p.fc = Math.sign(dx)
  }
  // dipanggil tiap langkah selama restart milik tim manusia: menentukan sasaran (rekan atau titik di gawang) dari arah stik
  function updSetAim(g, dt) {
    const sp = g.sp, t = sp.team
    if (!g.human[t]) { sp.aim = null; return }
    const c = g.ctrl[t], st = aimStick(c), p = sp.taker, gx = -ownX(t), dg = hyp(gx - sp.x, sp.z)
    const canShoot = !!(sp.pen || (sp.kind === 'free' && dg < 540))
    const A = sp.aim || (sp.aim = { q: null })
    const o = sp.kind === 'corner' ? { box: Math.sign(sp.x) * (PX - 210), min: 120 } : p.gk ? { min: 110, max: 1500 } : { max: sp.kind === 'throw' ? 600 : 1100 }
    A.q = aimTarget(g, p, t, st, A.q, o)
    A.canShoot = canShoot; A.gx = gx
    if (canShoot) A.tz = st ? clamp(st[1] * 1.6, -1, 1) * (GW - 22) : sp.defTz
    // tendangan bebas dekat gawang (bukan penalti): stik ke arah gawang = bidik tembakan; stik ke arah lain (> 60° dari gawang) atau tahan OPER = panah pindah ke rekan terdekat di arah itu
    const gdx = gx - sp.x, gdz = -sp.z, away = !!(canShoot && !sp.pen && st && A.q && (st[0] * gdx + st[1] * gdz) / ((hyp(st[0], st[1]) || 1) * (hyp(gdx, gdz) || 1)) < .5)
    A.mode = canShoot && (sp.pen || !(c.pass || away)) ? 'shoot' : 'pass'
    const tx = A.mode === 'shoot' ? gx : A.q ? A.q.x : sp.x + att(t) * 100, tz = A.mode === 'shoot' ? A.tz : A.q ? A.q.z : sp.z
    faceTo(p, tx, tz, dt)
  }
  // kiper manusia memegang bola: pilih rekan dengan stik
  function gkAim(g, p) {
    const c = g.ctrl[p.team]
    p.aimQ = aimTarget(g, p, p.team, aimStick(c), p.aimQ, { min: 90, max: 1500 })
    if (p.aimQ) faceTo(p, p.aimQ.x, p.aimQ.z, DT)
  }
  // semua pemain (selain pengambil & tembok) sudah berdiri di posisi restart? Selama belum, restart tidak boleh dioper / ditendang.
  function linedUp(g, sp) {
    for (const p of g.P) {
      if (p === sp.taker || p.wall || p.act === 'line') continue
      if (p.act === 'down' || p.act === 'slide' || p.act === 'dive') return false // masih jatuh / bangun
      if (hyp(p.ai.tx - p.x, p.ai.tz - p.z) > (p.gk ? 46 : 34) || hyp(p.vx, p.vz) > 60) return false
    }
    return true
  }
  function takeSetpiece(g) {
    const sp = g.sp, p = sp.taker, b = g.ball, team = sp.team, s = att(team)
    const c = g.human[team] ? g.ctrl[team] : null, far = !!(c && c.shoot), A = c && sp.aim ? sp.aim : null // manusia: OPER = pendek, TEMBAK = jauh; A = bidikan stik
    if (sp.kind === 'throw') {
      const inZ = -Math.sign(sp.z), q = A && A.q ? A.q : pickRestart(g, p, c, s * .35, inZ, far ? 760 : 430)
      const t = q ? lead(q, .45) : { x: p.x + s * 170, z: sp.z + inZ * 230 }
      const tx = clamp(t.x, -PX + 40, PX - 40), tz = clamp(t.z, -PZ + 45, PZ - 45)
      const from = { x: sp.x, y: 26, z: sp.z - Math.sign(sp.z) * 2 }
      const o = lobTo(p, from, tx, tz, clamp(hyp(tx - from.x, tz - from.z) / 330, .42, 1))
      g.owner = null; Object.assign(b, { x: from.x, z: from.z, y: 26, vx: o.dx * o.sp, vz: o.dz * o.sp, vy: o.vy }); b.lob = true
      g.recv = q ? { p: q, t: g.t } : null; if (q && g.human[team] && !q.gk) g.act[team] = q
    } else if (sp.kind === 'free') {
      const gx = -ownX(team), dg = hyp(gx - sp.x, sp.z)
      const wantPass = !!(A && !sp.pen && dg < 540 && A.mode === 'pass' && A.q) // panah sedang diarahkan ke rekan: OPER = umpan pendek, TEMBAK = umpan jauh
      if (sp.pen || (dg < 540 && !wantPass)) {
        const acc = g.human[team] ? 1 : g.lv.acc, tz = A && A.tz !== undefined ? A.tz : (Math.random() < .5 ? -1 : 1) * rnd(25, GW - 28) + rnd(-1, 1) * (1 - acc) * 80
        const o = lobShot(p, b, gx, tz, clamp(dg / (sp.pen ? 600 : 520), .36, .95))
        Object.assign(b, { x: sp.x, y: 10, z: sp.z, vx: o.dx * o.sp, vz: o.dz * o.sp, vy: o.vy }); b.lob = false
      } else { // tendangan bebas jauh dari gawang: oper ke rekan terdekat yang bebas, rendah dan tepat sasaran
        const q = A && A.q ? A.q : pickRestart(g, p, c, s * .7, sp.z > 0 ? -.3 : .3, far ? 780 : 440)
        const t = q ? lead(q, .4) : { x: sp.x + s * 200, z: sp.z * .5 }, tx = clamp(t.x, -PX + 40, PX - 40), tz = clamp(t.z, -PZ + 45, PZ - 45)
        const d = hyp(tx - sp.x, tz - sp.z)
        if (d < 520 && !far) groundPass(g, sp, tx, tz)
        else { const o = lobTo(p, { x: sp.x, y: 10, z: sp.z }, tx, tz, clamp(d / 470, .5, 1.1)); Object.assign(b, { x: sp.x, y: 10, z: sp.z, vx: o.dx * o.sp, vz: o.dz * o.sp, vy: o.vy }); b.lob = true }
        g.recv = q ? { p: q, t: g.t } : null; if (q && g.human[team] && !q.gk) g.act[team] = q
      }
    } else if (sp.kind === 'corner') {
      let tz = rnd(-170, 170), tx = Math.sign(sp.x) * (PX - rnd(190, 300))
      if (A && A.q) { const L2 = lead(A.q, .5); tx = clamp(L2.x, -PX + 40, PX - 40); tz = clamp(L2.z, -PZ + 45, PZ - 45); g.recv = { p: A.q, t: g.t }; if (!A.q.gk) g.act[team] = A.q }
      const from = { x: sp.x - Math.sign(sp.x) * 6, y: 8, z: sp.z - Math.sign(sp.z) * 6 }
      const o = lobTo(p, from, tx, tz, rnd(.85, 1.1))
      Object.assign(b, { x: from.x, y: 8, z: from.z, vx: o.dx * o.sp, vz: o.dz * o.sp, vy: o.vy }); b.lob = true
    } else {
      const tz = rnd(-320, 320), tx = Math.sign(sp.x) * -rnd(250, 520), from = { x: sp.x - Math.sign(sp.x) * 10, y: 10, z: sp.z }, o = lobTo(p, from, tx, tz, rnd(1, 1.3))
      Object.assign(b, { x: from.x, y: 10, vx: o.dx * o.sp, vz: o.dz * o.sp, vy: o.vy, z: from.z }); b.lob = true
    }
    g.last = p; g.lastTeam = team; p.noPick = .5; p.kt = .04; p.kick = { kind: 'lob', done: true }; p.cd = .3; g.off = null
    for (const q of g.P) q.wall = false
    g.phase = 'play'; g.pt = 0; g.sp = null
    emit(g, 'kick', { p, ch: .6, x: b.x, y: b.y, z: b.z, sp: 500, kind: 'lob' })
  }

  // ======================================================= AI =======================================================
  // ===== posisi sesuai peran: bentuk formasi + taktik (bukan sekadar mengumpul ke bola) =====
  const attU = (g, t, x) => clamp((x * att(t) + PX) / (2 * PX), 0, 1) // 0 = gawang sendiri .. 1 = gawang lawan
  const tacOf = (g, t) => TACS[g.tac[t]] || TACS.seimbang
  function phaseOf(g, t) { // 'att' = tim menguasai / akan menerima bola, 'def' = lawan menguasai
    if (g.phase === 'set' && g.sp) return g.sp.team === t ? 'att' : 'def'
    if (g.owner) return g.owner.team === t ? 'att' : 'def'
    if (g.recv) return g.recv.p.team === t ? 'att' : 'def'
    return g.lastTeam === t ? 'att' : 'def'
  }
  const counterOn = (g, t) => tacOf(g, t).cnt && g.t - g.wonAt[t] < 4.5 // beberapa detik sesudah merebut bola: pemain depan langsung lari
  function rawShape(g, p) {
    const t = p.team, s = att(t), T = tacOf(g, t), b = g.ball, ph = phaseOf(g, t), A = ph === 'att', o = g.owner
    const bu = attU(g, t, b.x + b.vx * .25), cnt = counterOn(g, t)
    const comp = T.comp * (A ? 1.1 : .94)
    const back = clamp(T.line + (bu - .45) * .5 * T.up + (A ? .07 : -.01), .09, .55) // garis belakang tim, naik-turun mengikuti bola
    const midU = back + .17 * comp
    let u = back + (p.home.u - .27) * .68 * comp
    // ---- lateral ----
    const side = Math.sign(p.home.v) || 0, ballSide = Math.abs(b.z) > 60 ? Math.sign(b.z) : 0, near = side && side === ballSide, far = side && ballSide && side !== ballSide
    let z = p.home.v * T.width * (A ? 1 : p.wide ? .92 : .85) * PZ * .8
    z += b.z * (p.ln === 'D' ? (p.wide ? (far ? .42 : .24) : .34) : p.ln === 'M' ? .36 : p.wide ? (far ? .3 : .12) : .12)
    // ---- peran ----
    if (A) {
      if (p.ln === 'D' && p.wide) { // bek sayap: overlap di sisi bola, sisi jauh menutup
        if (near && bu > .36 && T.over >= 1) { u = Math.max(u, .6 + (T.over === 2 ? .05 : 0)); z = side * (PZ - 95) }
        else if (far && T.over >= 2) u = Math.max(u, back + .16)
      } else if (p.role === 'CB') u = Math.min(u, .5)
      else if (p.role === 'AM') { u = Math.max(u, bu + .05); z = clamp(b.z * .4 - (ballSide ? ballSide * 60 : 0), -230, 230) } // celah antar lini
      else if (p.ln === 'F' && p.wide) { if (far && bu > .62) z = side * PZ * .38; else z = side * (PZ - 100) } // sayap melebar, sisi jauh masuk ke tiang jauh
      else if (p.role === 'ST') { u = Math.max(u, .7); z = p.home.v * 230 + clamp(b.z * .15, -90, 90) }
    } else {
      if (p.ln === 'F' && p.wide && !cnt) u = Math.min(u, midU + .05) // sayap turun membantu bertahan
      else if (p.role === 'ST') u = cnt ? Math.max(u, back + .34) : T.press >= 3 ? back + .3 : Math.min(u, back + .27)
      else if (p.ln === 'F' && cnt) u = Math.max(u, back + .32)
      if (p.ln === 'M') u = Math.min(u, midU + .12)
    }
    let x = ownX(t) + s * clamp(u, .06, .94) * 2 * PX, lim = null
    if (A && p.ln !== 'D') { lim = Math.max(offLine(g, t), (o ? o.x : b.x) * s) - 14 + (p.ai.rk || 0); x = s * Math.min(s * x, lim) } // jaga di belakang garis offside (kadang nekat melewatinya: p.ai.rk)
    return { x, z: clamp(z, -PZ + 55, PZ - 55), lim }
  }
  // posisi formasi yang dipakai AI: dihitung tiap .2 dtk untuk satu tim sekaligus, lalu dipisahkan supaya TIDAK ADA dua pemain di satu tempat
  const shapeTarget = (g, p) => (p.tg && g.t - p.tg.t < .6 ? p.tg : rawShape(g, p))
  const homePos = shapeTarget
  const MINS = 76

  // ===== formasi restart ala Piala Dunia: tiap jenis restart punya pola posisi sendiri, semua pemain mendapat tempat berbeda =====
  function layoutRestart(g, sp) {
    const tk = sp.team, kind = sp.kind, bx = sp.x, bz = sp.z, s = att(tk), ax = -ownX(tk), gx = ownX(tk)
    const lists = [[], []]
    for (let t = 0; t < 2; t++) for (const q of g.field[t]) { if (q === sp.taker || q.wall) continue; const h = rawShape(g, q); lists[t].push({ p: q, x: h.x, z: h.z, fix: false }) }
    const mine = lists[tk], theirs = lists[1 - tk]
    const put = (e, x, z, fix) => { if (!e) return; e.x = x; e.z = z; e.fix = !!fix }
    const byU = (arr, desc) => arr.slice().sort((a, b) => (desc ? b.p.home.u - a.p.home.u : a.p.home.u - b.p.home.u))
    const byV = (arr) => arr.slice().sort((a, b) => a.p.home.v - b.p.home.v)
    const sprZ = (n, i, gap) => (i - (n - 1) / 2) * gap
    const T2 = tacOf(g, 1 - tk), c = Math.sign(bz) || 1
    const optionRestart = () => { // lemparan / tendangan bebas jauh / offside: 4 rekan membuka diri (pendek, depan, diagonal, jauh); lawan menjaga mereka dari sisi gawangnya
      const near = mine.slice().sort((a, b) => hyp(a.x - bx, a.z - bz) - hyp(b.x - bx, b.z - bz)).slice(0, 4), slots = []
      near.forEach((e, k) => { const o = offerPos(g, e.p, sp, k); put(e, o.x, o.z); slots.push(o) })
      const used = new Set(), dgx = ownX(1 - tk)
      for (const o of slots.slice(0, 3)) {
        let best = null, bd = 1e9
        for (const e of theirs) { if (used.has(e)) continue; const d = hyp(e.x - o.x, e.z - o.z); if (d < bd) { bd = d; best = e } }
        if (best) { used.add(best); const dx = dgx - o.x, dz = -o.z, n = hyp(dx, dz) || 1; put(best, o.x + dx / n * 54, o.z + dz / n * 54) }
      }
    }
    if (kind === 'throw') optionRestart()
    else if (kind === 'goalkick') {
      // tim penendang: bek tengah melebar di dalam kotak, bek sayap melebar & tinggi, gelandang bertahan turun menjemput
      const cbs = byV(mine.filter((e) => e.p.role === 'CB')), n = cbs.length
      cbs.forEach((e, i) => put(e, gx + s * (n === 3 && i === 1 ? 118 : 165), n === 1 ? (bz >= 0 ? -1 : 1) * 190 : sprZ(n, i, n === 3 ? 300 : 430)))
      for (const e of mine.filter((q) => q.p.ln === 'D' && q.p.wide)) put(e, gx + s * 560, Math.sign(e.p.home.v || 1) * (PZ - 230))
      const dms = byV(mine.filter((e) => e.p.role === 'DM')); dms.forEach((e, i) => put(e, gx + s * 470, sprZ(dms.length, i, 300)))
      // lawan menekan di luar kotak: penyerang di tepi kotak, gelandang di belakangnya, bek di sekitar garis tengah
      const F = byV(theirs.filter((e) => e.p.ln === 'F')); F.forEach((e, i) => put(e, gx + s * (BOXX + 72), sprZ(F.length, i, F.length === 1 ? 0 : 330)))
      for (const e of theirs.filter((q) => q.p.ln === 'M')) put(e, gx + s * (BOXX + 330 + (T2.line - .25) * 600), e.p.home.v * PZ * .6)
      for (const e of theirs.filter((q) => q.p.ln === 'D')) put(e, gx + s * clamp(PX - 140 + (T2.line - .25) * 1400, 640, PX + 80), e.p.home.v * PZ * .62)
    } else if (kind === 'corner') {
      const xg = Math.sign(bx || 1) * PX, dir = -Math.sign(bx || 1)
      // penyerang: 7 orang (titik penalti, tiang dekat/jauh, tengah gawang, tepi kotak untuk bola kedua), 2 orang sisa menjaga lini belakang
      const A = byU(mine, true), slots = [[215, -c * 40], [110, c * 70], [110, -c * 95], [100, -c * 10], [295, -c * 150], [305, c * 120], [185, c * 160]]
      A.forEach((e, i) => { if (i < 7) put(e, xg + dir * slots[i][0], slots[i][1]); else put(e, xg + dir * (PX + 70), (i % 2 ? 1 : -1) * 210) })
      // bertahan: 2 di tiang, 7 menjaga zona (6 yard, titik penalti, tepi kotak), 1 menunggu serangan balik di tengah
      const D = byU(theirs, false), post = [D[2], D[3]].filter(Boolean)
      post.forEach((e, i) => put(e, xg + dir * 30, (i ? -1 : 1) * c * (GW - 2), true))
      const rest = D.filter((e) => !post.includes(e)), counter = rest.length > 7 ? rest.pop() : null, zone = [[75, c * 45], [85, -c * 50], [200, 0], [190, c * 115], [190, -c * 115], [310, c * 70], [310, -c * 70]]
      rest.forEach((e, i) => put(e, xg + dir * zone[i % 7][0], zone[i % 7][1]))
      if (counter) put(counter, xg + dir * (PX + 90), 0)
    } else if (kind === 'free' && sp.pen) {
      // penalti: semua pemain (kedua tim berselang-seling) berdiri di luar kotak penalti & busur D, di baris dengan jarak sama
      const all = []; const a1 = mine.slice(), a2 = theirs.slice(); while (a1.length || a2.length) { if (a1.length) all.push(a1.shift()); if (a2.length) all.push(a2.shift()) }
      const zs = [0, -130, 130, -260, 260, -390, 390]
      all.forEach((e, i) => put(e, ax - s * (SPOT + CIRC + 45 + Math.floor(i / 7) * 72), zs[i % 7] + (Math.floor(i / 7) % 2 ? 65 : 0), true))
    } else if (kind === 'free') {
      const dg = hyp(ax - bx, bz)
      if (sp.off || dg >= 640) optionRestart() // jauh dari gawang / offside: dimainkan pendek
      else { // tendangan bebas dekat gawang: 3 penyerang di kotak, 1 pengecoh dekat bola, bek menjaga di kotak
        const A = byU(mine, true), bs = [[200, -70], [230, 125], [150, -215]]
        A.slice(0, 3).forEach((e, i) => put(e, ax - s * bs[i][0], bs[i][1]))
        if (A[3]) put(A[3], bx - s * 35, bz + (bz >= 0 ? -1 : 1) * 88)
        const D = byU(theirs, false), ds = [[140, -110], [190, 60], [120, 170], [230, -220], [260, 230]]
        D.slice(0, 5).forEach((e, i) => put(e, ax - s * ds[i][0], ds[i][1]))
      }
    }
    // pemain tetap (pengambil & tembok) ikut dihitung sebagai penghalang supaya tidak ada yang berdiri di atasnya
    const all = mine.concat(theirs)
    const obst = [{ p: sp.taker, x: sp.taker.x, z: sp.taker.z, fix: true }]
    for (const q of g.P) if (q.wall) obst.push({ p: q, x: q.x, z: q.z, fix: true })
    const keepOff = () => { for (const e of all) { const d = hyp(e.x - bx, e.z - bz), min = kind === 'throw' || sp.pen ? 135 : e.p.team === tk ? 46 : 135; if (d < min && !e.fix) { const a = d > 1 ? Math.atan2(e.z - bz, e.x - bx) : (e.p.team === tk ? Math.PI : 0); e.x = bx + Math.cos(a) * min; e.z = bz + Math.sin(a) * min } } }
    if (!sp.pen) { keepOff(); deconflict(all.concat(obst)); keepOff(); deconflict(all.concat(obst), 4) }
    for (const e of all) {
      const q = e.p, tx = clamp(e.x, -PX + 12, PX - 12), tz = clamp(e.z, -PZ + 12, PZ - 12)
      q.ai.frz = { sp, x: tx, z: tz }; q.ai.tx = tx; q.ai.tz = tz; q.ai.spr = hyp(tx - q.x, tz - q.z) > 220; q.ai.arr = false; q.ai.t = rnd(0, .08)
    }
  }
  function deconflict(list, passes) { // geser pasangan yang terlalu dekat (utamakan ke samping); entri fix tidak bergerak
    for (let it = 0; it < (passes || 10); it++) {
      let moved = false
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]; let dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz)
        if (d >= MINS || (a.fix && b.fix)) continue
        moved = true
        if (d < .5) { dx = 0; dz = ((a.p.home && b.p.home && a.p.home.v - b.p.home.v) || (i % 2 ? 1 : -1)); d = Math.abs(dz) || 1 }
        const k = (MINS - d) / d, mx = dx * k * .6, mz = dz * k, wa = a.fix ? 0 : b.fix ? 1 : .5, wb = a.fix ? 1 : b.fix ? 0 : .5
        a.x -= mx * wa; a.z -= mz * wa; b.x += mx * wb; b.z += mz * wb
      }
      if (!moved) break
    }
    for (const e of list) { e.x = clamp(e.x, -PX + 60, PX - 60); e.z = clamp(e.z, -PZ + 55, PZ - 55) }
  }
  // jaga jarak antar rekan supaya tidak bergerombol
  function spread(g, p, tx, tz) {
    let ax = 0, az = 0
    for (const q of g.field[p.team]) {
      if (q === p || q.act === 'down') continue
      const dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz)
      if (d < 85 && d > .1) { const k = (85 - d) / 85; ax += dx / d * k * 42; az += dz / d * k * 42 }
    }
    return [tx + ax, tz + az]
  }
  function updRoles(g) {
    const b = g.ball
    const ot = g.owner ? g.owner.team : -1 // catat pergantian penguasaan bola (untuk serang balik & gegenpress)
    if (ot >= 0 && ot !== g.lastHold) { if (g.lastHold >= 0) { g.wonAt[ot] = g.t; g.lostAt[g.lastHold] = g.t } g.lastHold = ot }
    for (let t = 0; t < 2; t++) {
      // risiko offside: penyerang AI kadang nekat berdiri melewati garis (makin mudah levelnya, makin sering)
      for (const p of g.field[t]) { if (g.t >= (p.ai.rkT || 0)) { p.ai.rkT = g.t + rnd(2.5, 5.5); p.ai.rk = p.ln === 'F' && !g.human[t] && Math.random() < g.lv.risk ? rnd(35, 120) : 0 } }
      { // target bentuk tim tanpa tumpang-tindih
        const lst = g.field[t].map((p) => { const h = rawShape(g, p); return { p, x: h.x, z: h.z, lim: h.lim, fix: false } })
        deconflict(lst)
        const s2 = att(t)
        for (const e of lst) { if (e.lim !== null && e.lim !== undefined) e.x = s2 * Math.min(s2 * e.x, e.lim); e.p.tg = { x: e.x, z: e.z, t: g.t } }
      }
      const f = g.field[t].filter((p) => p.act !== 'down'), cur = g.chaser[t], o = g.owner, T = tacOf(g, t)
      const tgt = o && o.team !== t ? { x: o.x + o.vx * .3, z: o.z + o.vz * .3 } : { x: b.x + b.vx * .3, z: b.z + b.vz * .3 }
      const deepBall = attU(g, t, tgt.x) > .38
      let best = null, bd = 1e9
      for (const p of f) { const d = hyp(p.x - tgt.x, p.z - tgt.z) - (p === cur ? 40 : 0) + (p.role === 'CB' && deepBall ? 220 : 0); if (d < bd) { bd = d; best = p } }
      g.chaser[t] = best || cur
      // pemain yang menekan: pengejar bola + penutup + penutup jalur operan (jumlahnya sesuai taktik), sisanya menjaga bentuk
      const pr = []
      if (!(o && o.team === t) && best) {
        pr.push(best)
        const nP = T.press + (T.press >= 3 && g.t - g.lostAt[t] < 3.5 ? 1 : 0)
        const cand = f.filter((p) => p !== best && p.role !== 'CB').sort((p, q) => dist2(p, tgt) - dist2(q, tgt))
        for (const q of cand) { if (pr.length >= nP) break; if (dist2(q, tgt) < T.pd) pr.push(q) }
      }
      g.press[t] = pr
      // dua pemain terdekat dari pembawa bola (selain bek tengah) menjadi opsi operan
      const prevSup = g.sup[t] || []
      let nextSup = []
      if (o && o.team === t && !o.gk) {
        // pilihan dukungan 'lengket': pemain yang sudah jadi opsi tetap dipertahankan supaya tidak saling tukar tempat / berputar
        const cand = f.filter((p) => p !== o && p.role !== 'CB').sort((p, q) => (dist2(p, o) - (prevSup.includes(p) ? 110 : 0)) - (dist2(q, o) - (prevSup.includes(q) ? 110 : 0))).slice(0, 3)
        nextSup = [null, null, null]
        for (const q of cand) { const pi = prevSup.indexOf(q); if (pi >= 0 && pi < 3 && !nextSup[pi]) nextSup[pi] = q }
        for (const q of cand) if (!nextSup.includes(q)) { const ni = nextSup.indexOf(null); if (ni >= 0) nextSup[ni] = q }
        for (const q of cand) if (!prevSup.includes(q)) q.supZs = q.z >= o.z ? 1 : -1 // sisi dikunci saat ditunjuk
      }
      for (const q of prevSup) if (q && !nextSup.includes(q)) q.supZs = 0
      g.sup[t] = nextSup
      // ganti pemain yang dikendalikan manusia (otomatis ke pemain terdekat saat bertahan)
      if (g.human[t] && g.autoSw[t] !== false && g.phase === 'play' && g.switchT <= 0) {
        const ac = g.act[t]
        if (hasBall(g, t) && !g.owner.gk) { if (g.owner !== ac) { g.act[t] = g.owner; emit(g, 'switch', { t }) } }
        else if (!hasBall(g, t) && !(g.recv && g.recv.p.team === t)) {
          let nb = null, nd = 1e9
          for (const p of g.field[t]) { if (p.act === 'down') continue; const d = hyp(p.x - tgt.x, p.z - tgt.z) - (p === ac ? 55 : 0); if (d < nd) { nd = d; nb = p } }
          if (nb && nb !== ac) { g.act[t] = nb; emit(g, 'switch', { t }) }
        }
      }
    }
  }
  function aiSteer(g, p, tx, tz, spr) { p.ai.tx = clamp(tx, -PX + 12, PX - 12); p.ai.tz = clamp(tz, -PZ + 12, PZ - 12); p.ai.spr = !!spr }
  // restart yang dioper (bukan tembakan/sepak pojok): rekan membuka diri dekat bola supaya ada sasaran operan pendek
  function offerRestart(g, sp) {
    if (sp.kind === 'throw' || sp.kind === 'goalkick') return true
    return sp.kind === 'free' && !sp.pen && hyp(-ownX(sp.team) - sp.x, sp.z) >= 540
  }
  function restartRank(g, p, sp) { // peringkat kedekatan pemain ini (di antara rekan, tanpa pengambil) ke titik restart
    const d = dist2(p, sp); let r = 0
    for (const q of g.field[p.team]) if (q !== p && q !== sp.taker && q.act !== 'down' && dist2(q, sp) < d) r++
    return r
  }
  function offerPos(g, p, sp, k) {
    const s = att(sp.team); let x, z
    if (sp.kind === 'throw') { const iz = -Math.sign(sp.z || 1), A = [[-110, 150], [150, 190], [40, 320], [300, 260]][k]; x = sp.x + s * A[0]; z = sp.z + iz * A[1] }
    else if (sp.kind === 'goalkick') { const ix = -Math.sign(sp.x || 1), A = [[190, -230], [190, 230], [330, 0], [470, 120]][k]; x = sp.x + ix * A[0]; z = A[1] }
    else { const A = [[-80, -140], [130, 150], [240, -70], [360, 100]][k]; x = sp.x + s * A[0]; z = sp.z + A[1] }
    return { x: clamp(x, -PX + 80, PX - 80), z: clamp(z, -PZ + 70, PZ - 70) }
  }
  // saat restart, posisi tujuan tiap pemain DIKUNCI begitu dipilih (kalau terus dihitung ulang, targetnya bergeser-geser dan pemain tidak pernah sampai)
  function think(g, p) {
    const sp = g.phase === 'set' && g.sp && !p.gk ? g.sp : null, a = p.ai
    if (sp && a.frz && a.frz.sp === sp) { a.t = g.lv.think * rnd(.7, 1.3); aiSteer(g, p, a.frz.x, a.frz.z, dist2(p, a.frz) > 220); return }
    thinkAI(g, p)
    if (sp) a.frz = { sp, x: a.tx, z: a.tz }
  }
  function thinkAI(g, p) {
    const L = g.lv, b = g.ball, t = p.team, s = att(t), a = p.ai, o = g.owner
    a.t = L.think * rnd(.7, 1.3)
    if (p.gk) return thinkGK(g, p)
    if (g.phase === 'set' && g.sp) {
      const sp = g.sp
      if (p.wall) { aiSteer(g, p, p.x, p.z, false); return }
      if (sp.kind === 'corner' && sp.taker !== p) { // semua masuk kotak penalti
        const dir = -Math.sign(sp.x), atk = t === sp.team, SL = [[85, -70], [120, 70], [175, -20], [215, 35], [260, -120], [150, 130], [300, 10], [330, -60], [95, 15], [210, 105]], q = SL[p.k] || SL[0]
        aiSteer(g, p, Math.sign(sp.x) * PX + dir * (atk ? q[0] : q[0] * .55 + 20), atk ? q[1] : q[1] * .6, false); return
      }
    }
    if (g.phase === 'set' && g.sp && g.sp.team === t && g.sp.taker !== p && offerRestart(g, g.sp)) { const rk = restartRank(g, p, g.sp); if (rk < 4) { const o2 = offerPos(g, p, g.sp, rk); aiSteer(g, p, o2.x, o2.z, dist2(p, o2) > 220); return } }
    if (g.phase === 'set' || g.phase === 'ready') { const h = shapeTarget(g, p), [sx, sz] = spread(g, p, h.x, h.z); aiSteer(g, p, sx, sz, dist2(p, h) > 260); return }
    if (g.recv && g.recv.p === p) { const L2 = b.y > 24 && !g.owner ? landing(b) : lead(b, .25); aiSteer(g, p, L2.x, L2.z, dist2(p, b) > 140); return }
    if (o === p) return thinkCarrier(g, p)
    const chaser = g.chaser[t] === p, mineHas = o && o.team === t, T = tacOf(g, t)
    const humanNear = g.human[t] && g.act[t] && g.act[t] !== p && g.act[t].act !== 'down' && dist2(g.act[t], b) < dist2(p, b) * .75
    const h = shapeTarget(g, p), far = (tx, tz) => dist2(p, { x: tx, z: tz }) > 190
    if (!o) { // bola lepas
      if (chaser && !humanNear) { const L2 = lead(b, clamp(dist2(p, b) / 400, 0, .5)); aiSteer(g, p, L2.x, L2.z, dist2(p, b) > 70); return }
      const [sx, sz] = spread(g, p, h.x, h.z); aiSteer(g, p, sx, sz, far(sx, sz)); return
    }
    if (mineHas) { // menguasai bola
      let tx = h.x, tz = h.z, spr = false
      const si = g.sup[t].indexOf(p)
      if (si >= 0) { // opsi operan: satu pendek di samping/belakang, satu diagonal ke depan
        const zs = p.supZs || (p.z >= o.z ? 1 : -1), A = si === 0 ? [-60, zs * 200] : si === 1 ? [190, -zs * 170] : [340, zs * 40] // pendek di samping / diagonal ke depan / lari lurus ke depan
        tx = o.x + s * A[0]; tz = clamp(o.z + A[1], -PZ + 70, PZ - 70)
        const [q, qd] = nearestOpp(g, { x: tx, z: tz, team: t }, 90); if (q && qd < 90) tz += (tz > q.z ? 1 : -1) * 90
        tx = clamp(tx, -PX + 120, PX - 120)
        if (p.ln !== 'D') tx = s * Math.min(s * tx, Math.max(offLine(g, t), o.x * s) - 14 + (p.ai.rk || 0))
      } else if (counterOn(g, t) && p.ln === 'F') spr = true // serang balik: pemain depan lari ke ruang di belakang bek
      else { [tx, tz] = spread(g, p, tx, tz) }
      aiSteer(g, p, tx, tz, spr || (p.ln !== 'D' && far(tx, tz) && p.ln === 'F')); return
    }
    // lawan menguasai bola
    const pi = g.press[t].indexOf(p)
    if (pi === 0 && !humanNear) { // pengejar bola
      const L2 = lead(o, clamp(dist2(p, o) / 330, 0, .45)), d = dist2(p, o)
      const gx = ownX(t), k = d > 150 ? 1 : .6
      aiSteer(g, p, L2.x + (gx - L2.x) * .06 * k, L2.z, d > 90)
      // seperti game bola sungguhan: lebih sering menekel berdiri (merebut bola), tekel meluncur jarang & hanya dari depan
      if (d < 60 && p.cd <= 0 && p.act === 'run' && ((o.x - p.x) * p.dx + (o.z - p.z) * p.dz) > 0) {
        if (d < REACH + 10) { if (Math.random() < L.tk * 1.1 * (a.t / .13)) standTackle(g, p) }
        else if (Math.random() < L.tk * .3 * (a.t / .13)) slide(g, p)
      }
      return
    }
    if (pi === 1) { // penutup: berdiri di sisi gawang dari pembawa bola, menutup arah dribel
      const gx = ownX(t), n = hyp(gx - o.x, -o.z) || 1
      const [sx, sz] = spread(g, p, o.x + (gx - o.x) / n * 100, o.z + (-o.z) / n * 100 + (p.z > o.z ? 1 : -1) * 50); aiSteer(g, p, sx, sz, dist2(p, o) > 200); return
    }
    if (pi === 2) { // menutup jalur operan ke lawan terdekat
      let tq = null, td = 460
      for (const q of g.field[1 - t]) { if (q === o) continue; const d = dist2(q, o); if (d < td && dist2(q, p) < 420) { td = d; tq = q } }
      if (tq) { const gx = ownX(t), n = hyp(gx - tq.x, -tq.z) || 1; aiSteer(g, p, tq.x + (gx - tq.x) / n * 42, tq.z + (-tq.z) / n * 42, dist2(p, tq) > 160); return }
    }
    // menjaga lawan di zonanya (bek ketat, gelandang longgar), kalau tidak ada: menjaga bentuk
    if (p.ln === 'D' || p.ln === 'M') {
      let mq = null, md = p.ln === 'D' ? 150 : 110
      for (const q of g.field[1 - t]) { if (q === o) continue; const d = dist2(q, h); if (d < md && attU(g, t, q.x) < .62) { md = d; mq = q } }
      if (mq) { const gx = ownX(t), dx = gx - mq.x, dz = -mq.z, n = hyp(dx, dz) || 1; aiSteer(g, p, mq.x + dx / n * 44, mq.z + dz / n * 44, false); return }
    }
    { const [sx, sz] = spread(g, p, h.x, h.z); aiSteer(g, p, sx, sz, far(sx, sz)) }
  }
  // nilai tiap rekan sebagai sasaran operan (makin tinggi makin baik)
  function evalPass(g, p, pressed) {
    const t = p.team, s = att(t), T = tacOf(g, t), L = g.lv, offL = Math.max(offLine(g, t), p.x * s), mu = attU(g, t, p.x)
    const ign = Math.random() < L.risk * 1.15 // AI salah menilai offside
    const out = []
    for (const q of g.field[t].concat(g.gk[t])) {
      if (q === p || q.act === 'down' || q.act === 'line') continue
      const vx = q.x - p.x, vz = q.z - p.z, d = hyp(vx, vz)
      if (d < 70 || d > 860) continue
      if (q.gk && !(pressed || mu < .3)) continue
      const prog = (q.x - p.x) * s
      let sc = clamp(prog / 380, -1, 1.6) * (.9 + T.dir * .6) + (attU(g, t, q.x) - mu) * .6
      const [, od] = nearestOpp(g, q, 190)
      sc += Math.min(od, 190) / 190 * 1.1 - (od < 55 ? .9 : 0)
      let lane = 0
      for (const o of g.P) {
        if (o.team === t || o.act === 'line') continue
        const k = ((o.x - p.x) * vx + (o.z - p.z) * vz) / (d * d); if (k < .06 || k > .96) continue
        const dd = hyp(p.x + vx * k - o.x, p.z + vz * k - o.z), lim = 22 + (o.act === 'run' ? 8 : 0)
        if (dd < lim) lane += (lim - dd) / lim + .6
      }
      sc -= lane * 1.7
      sc += d < 340 ? .45 : d < 560 ? .1 : -(.2 + (1 - T.dir) * .5) // operan pendek (tiki-taka) disukai, jauh hanya bila taktik langsung
      if (!q.gk && q.x * s > offL + 4) sc += ign ? 1.4 : -3.2 // posisi offside (kadang AI lengah dan justru mengincar pemain yang offside)
      if (q.gk) sc -= .7
      sc += clamp(q.vx * s / 190, -.3, .6) * .4
      if (p.prev === q && g.t - (p.recvT || 0) < 3) sc -= .6 // jangan langsung oper balik
      out.push({ q, sc, d, lane, prog })
    }
    out.sort((a, b) => b.sc - a.sc)
    return out
  }
  // oper ke rekan q: bola mendarat di depan kakinya (umpan terobosan = lebih jauh ke ruang kosong)
  function passAt(g, p, q, lob, thr) {
    const s = att(p.team), L = g.lv
    let T = .6, X = q.x, Z = q.z
    for (let i = 0; i < 3; i++) { const d = hyp(X - p.x, Z - p.z) || 1; T = clamp(d / 480, .24, 1.6); const l = lead(q, T * (thr ? 1.1 : .8)); X = l.x + (thr ? s * 45 : 0); Z = l.z }
    X = clamp(X, -PX + 30, PX - 30); Z = clamp(Z, -PZ + 30, PZ - 30)
    const d = hyp(X - p.x, Z - p.z) || 1, a0 = Math.atan2(Z - p.z, X - p.x) + rnd(-1, 1) * (1 - L.acc) * .07, dx = Math.cos(a0), dz = Math.sin(a0)
    if (lob) { const o = lobTo(p, g.ball, X, Z, clamp(d / 430, .55, 1.3)); return startKick(g, p, 'lob', { dx: o.dx, dz: o.dz, sp: o.sp, vy: o.vy, target: q, ch: .6 }) }
    return startKick(g, p, 'pass', { dx, dz, sp: passSpeed(d, T), vy: 0, target: q, ch: .4 })
  }
  function thinkCarrier(g, p) {
    const L = g.lv, t = p.team, s = att(t), a = p.ai, gx = -ownX(t) * 1, gk = g.gk[1 - t]
    const d = Math.abs(gx - p.x), gz = gk.z
    const [opp, od] = nearestOpp(g, p, 200, true)
    const under = opp && od < 62
    // tembak
    if (d < L.shootD && p.kt < 0 && p.cd <= 0) {
      let lane = true
      for (const o of g.field[1 - t]) { const tt = (o.x - p.x) / (gx - p.x || 1); if (tt > 0 && tt < 1 && Math.abs(p.z + (0 - p.z) * tt - o.z) < 26 && Math.abs(o.x - p.x) < d * .9) lane = false }
      if ((lane || under) && Math.random() < L.shoot * .32 * (under ? 1.6 : 1)) {
        const side = gz > 12 ? -1 : gz < -12 ? 1 : (Math.random() < .5 ? -1 : 1), tz = side * (GW - 28 - rnd(0, 14)) + (1 - L.acc) * rnd(-70, 70)
        const ch = clamp(d / 640, .55, 1) * rnd(.85, 1)
        startKick(g, p, 'shoot', { dx: gx - p.x, dz: tz - p.z, ch }); a.t = .25; return
      }
    }
    // ===== operan bergaya Piala Dunia: menilai semua rekan (ruang, jalur, kemajuan, offside, tekanan) lalu oper bila lebih baik daripada menggiring =====
    const TT = tacOf(g, t)
    if (p.kt < 0 && p.cd <= 0) {
      const held = g.t - (p.recvT || 0), pressedNow = under || (opp && od < 95)
      const minHold = pressedNow ? .1 : TT.dir > .6 ? .26 : .4
      if (held > minHold && Math.random() < clamp(L.pass * 1.25 * (a.t / .13), .3, .95)) {
        const opts = evalPass(g, p, pressedNow), best = opts[0]
        if (best) {
          const free = !opp ? 1 : clamp(od / 190, 0, 1), near = attU(g, t, p.x) > .74
          const drib = .45 + free * .95 + (near ? .7 : 0) - (under ? 1.3 : 0) - (pressedNow ? .3 : 0)
          if (best.sc > drib + (near ? .5 : .1)) {
            const lob = best.d > 520 && (best.lane > .3 || TT.dir > .7) && best.prog > 250
            const thr = !lob && best.prog > 260 && TT.dir >= .5 && !best.q.gk && Math.random() < .5 // umpan terobosan ke ruang di belakang bek
            if (passAt(g, p, best.q, lob, thr)) { a.t = .3; return }
          }
        }
      }
    }
    // dribel ke gawang, menghindari lawan di depan
    let tz = clamp(p.z * .55, -GW * 1.2, GW * 1.2)
    if (d > 380) tz = clamp(p.z, -PZ + 80, PZ - 80) * .75
    if (opp && od < 150) { const side = p.z - opp.z; tz = p.z + (side >= 0 ? 1 : -1) * 140; if (Math.abs(p.z) > PZ - 120) tz = -Math.sign(p.z) * 200 }
    aiSteer(g, p, gx - s * 30, tz, !opp || od > 130)
  }
  function landing(b) { // titik jatuh bola lambung
    const tl = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * GRAV * (b.y - BR)))) / GRAV
    return { x: b.x + b.vx * tl * .9, z: b.z + b.vz * tl * .9, t: tl }
  }
  function thinkGK(g, p) {
    const t = p.team, s = att(t), b = g.ball, a = p.ai, gx = ownX(t), L = g.lv, o = g.owner
    if (o === p) { a.tx = p.x; a.tz = p.z; return }
    const bs = hyp(b.vx, b.vz), px = b.x + b.vx * .18, pz = b.z + b.vz * .18
    const dd = hyp(px - gx, pz) || 1
    let r = clamp(40 + dd * .11, 40, 120)
    // lawan membawa bola ke arah gawang: maju mempersempit sudut tembak
    if (o && o.team !== t && (o.x - gx) * s < BOXX + 60 && (o.x - gx) * s > 0) r = clamp(dd * (.28 + .12 * L.gk), 62, 190)
    let tx = gx + s * clamp(Math.abs(px - gx) / dd * r, 24, 200), tz = clamp(pz / dd * r, -GW * 1.35, GW * 1.35)
    if (o && o.team !== t && Math.abs(o.z) > GW) tz = clamp(pz / dd * r * 1.05, -GW * 1.5, GW * 1.5)
    const inB = (b.x - gx) * s > -4 && (b.x - gx) * s < BOXX - 15 && Math.abs(b.z) < BOXZ * .72
    if (!o && inB && g.phase === 'play') {
      let closer = false; for (const q of g.P) if (q.team !== t && !q.gk && q.act !== 'down' && dist2(q, b) < dist2(p, b) - 10) closer = true
      if (b.y > 38 || b.vy > 120) { // bola lambung / umpan silang: klaim titik jatuh
        const ld = landing(b), lx = (ld.x - gx) * s
        if (lx > 6 && lx < BOXX - 40 && Math.abs(ld.z) < BOXZ * .62 && !closer) { tx = ld.x; tz = ld.z }
      } else if (bs < 320 && (!closer || dist2(p, b) < 170)) { tx = b.x; tz = b.z } // bola lepas pelan: sapu
    }
    // tidak pernah diam: sedikit bergeser mengikuti bola
    if (hyp(tx - p.x, tz - p.z) < 5) tz += Math.sin(g.t * 2 + p.ph) * 6
    a.tx = tx; a.tz = tz; a.spr = dist2(p, { x: tx, z: tz }) > 55
  }
  // reaksi kiper terhadap tembakan: dipanggil tiap langkah
  function gkWatch(g, p) {
    const b = g.ball, t = p.team, s = att(t), gx = ownX(t), L = g.lv
    if (p.act !== 'run' || g.phase !== 'play') return
    // 1 lawan 1: kiper menjatuhkan diri menutup kaki penyerang
    const o = g.owner
    if (o && o.team !== t && inBox(g, o) && dist2(p, o) < 62 && !p.dive && g.t - (p.ai.rt || -9) > 1.2 && Math.random() < .08 + .1 * L.gk) {
      p.ai.rt = g.t; const dz = clamp(o.z - p.z, -80, 80)
      p.act = 'dive'; p.t = .5; p.dive = { vz: dz / .3, h: 0, vx: -s * 90, dir: Math.sign(dz) || 1 }; emit(g, 'jump', { p }); return
    }
    if (g.owner) return
    const toward = b.vx * s < -90
    if (!toward) return
    const dxp = p.x - b.x, tt = dxp / b.vx
    if (!(tt > 0 && tt < .9)) return
    const pz = b.z + b.vz * tt, py = b.y + b.vy * tt - .5 * GRAV * tt * tt
    if (Math.abs(b.x - gx) > 700 || Math.abs(pz) > GW + 80 || py > GHT + 44) return
    if (p.dive || g.t - (p.ai.rt || -9) < .55) return
    p.ai.rt = g.t
    const err = (1 - L.gk) * rnd(-80, 80), dz = clamp(pz + err - p.z, -260, 260)
    if (Math.abs(dz) < 26 && py < 40) { p.ai.tz = pz; p.ai.tx = p.x; p.ai.t = .05; return } // cukup melangkah, tidak perlu menyelam
    if (Math.random() > .55 + .45 * L.gk) return // kiper salah baca
    p.act = 'dive'; p.t = .6; p.dive = { vz: dz / Math.max(.14, tt * .8), h: py > 34 ? 1 : 0, vx: -s * 40 }
    p.dive.vz = clamp(p.dive.vz, -460, 460)
    p.dive.dir = Math.sign(dz) || 1
    emit(g, 'jump', { p })
  }

  // ======================================================= SATU LANGKAH TETAP =======================================================
  // saat menata formasi (bola keluar, offside, pelanggaran/sleding, kickoff) semua pemain menghadap pemegang bola, bukan arah jalannya
  function watchTarget(g, p) {
    if (p.act === 'line' || p.act === 'slide' || p.act === 'dive' || p.act === 'down' || p.kt >= 0) return null
    const h = g.phase === 'set' && g.sp ? g.sp.taker : g.phase === 'ready' ? g.owner : null
    if (!h || h === p) return null
    if (hyp(p.vx, p.vz) > 70 && hyp(p.ai.tx - p.x, p.ai.tz - p.z) > 300) return null // masih berlari jauh: menghadap arah lari dulu
    return h
  }
  function updPlayer(g, p, dt) {
    const b = g.ball, lining = g.phase === 'set' && !!g.sp && !g.sp.ready && g.sp.taker !== p // restart: semua berbaris ke posisinya (pemain manusia pun jalan otomatis)
    const human = !lining && !p.gk && g.human[p.team] && g.act[p.team] === p, c = g.ctrl[p.team]
    p.cd = Math.max(0, p.cd - dt); p.noPick = Math.max(0, p.noPick - dt); p.cel = Math.max(0, p.cel - dt)
    const live = g.phase === 'play' || g.phase === 'set'
    if (p.kt >= 0) { p.kt += dt; if (p.kick && !p.kick.done && p.kt >= .075) strike(g, p); if (p.kt > .32) { p.kt = -1; p.kick = null } }
    // ----- aksi khusus -----
    if (p.act === 'down') { p.t -= dt; p.vx *= 1 - 5 * dt; p.vz *= 1 - 5 * dt; if (p.t <= 0) p.act = 'run'; return move(g, p, dt) }
    if (p.act === 'slide') {
      p.t -= dt; const f = Math.max(0, p.t / .55); p.vx *= 1 - 2.4 * dt; p.vz *= 1 - 2.4 * dt
      if (p.t > .12 && g.phase === 'play') {
        const o = g.owner, humS = g.human[p.team] && g.act[p.team] === p, ballNear = dist2(p, b) < REACH && b.y < 22
        if (!p.hit) for (const q of g.P) {
          if (q.team === p.team || q.gk || q.act === 'down' || q.act === 'line' || dist2(p, q) >= REACH - 2) continue
          const behind = ((p.x - q.x) * q.dx + (p.z - q.z) * q.dz) < -4
          if (o === q) {
            p.hit = true
            const win = Math.random() < (humS ? .85 : .5 + g.lv.tk * 1.6)
            if (win && !behind) { stun(g, q, .6); g.owner = null; b.vx = p.vx * 1.1 + rnd(-40, 40); b.vz = p.vz * 1.1 + rnd(-40, 40); b.vy = 60; g.last = p; g.lastTeam = p.team; p.noPick = .12; emit(g, 'tackle', { p, o: q, ok: true }) }
            else foul(g, p, q, behind ? (Math.random() < .12 ? 3 : 2) : (Math.random() < .3 ? 2 : 1))
          } else if (!ballNear) { p.hit = true; foul(g, p, q, behind ? (Math.random() < .12 ? 3 : 2) : (Math.random() < .5 ? 2 : 1)) }
          break
        }
        if (!p.hit && !o && dist2(p, b) < REACH && b.y < 18 && p.noPick <= 0) { const n = hyp(p.vx, p.vz) || 1; b.vx = p.vx / n * 420; b.vz = p.vz / n * 420; b.vy = 70; g.last = p; g.lastTeam = p.team; p.noPick = .2; emit(g, 'touch', { p, v: 420, x: b.x, y: b.y, z: b.z }) }
      }
      if (p.t <= 0) { p.act = 'run'; p.cd = Math.max(p.cd, .5) }
      p.ph += dt * 6; return move(g, p, dt)
    }
    if (p.act === 'dive') {
      p.t -= dt; const d = p.dive
      p.vz = d.vz * Math.max(0, p.t / .6 * 1.4 - .1); p.vx = d.vx * (p.t / .6)
      if (p.t <= 0) { p.act = 'down'; p.t = .45; p.dive = null; p.vx = p.vz = 0 }
      return move(g, p, dt)
    }
    if (p.act === 'hold') {
      const hum = g.human[p.team] && g.owner === p // kiper tim manusia: umpan dipilih sendiri dengan stik
      p.ai.hold -= dt; p.t += dt; if (!hum && p.t > 2.2) p.ai.hold = 0; p.vx *= 1 - 8 * dt; p.vz *= 1 - 8 * dt
      if (g.phase !== 'play') { p.ai.hold = Math.max(p.ai.hold, .4); return move(g, p, dt) }
      if (hum) {
        const c2 = g.ctrl[p.team], pS = c2.shoot && !c2.ws, pP = c2.pass && !c2.wp
        gkAim(g, p)
        if (p.kt < 0 && p.cd <= 0 && ((p.t > .3 && (pS || pP)) || p.t > 6.5)) gkDistribute(g, p, { dx: c2.mx, dz: c2.mz, long: !!pS, q: p.aimQ })
      } else if (p.ai.hold <= 0) gkDistribute(g, p)
      return move(g, p, dt)
    }
    // ----- niat gerak -----
    let ix = 0, iz = 0, spr = false
    if (g.phase === 'ready' && human && g.owner === p && p.kt < 0 && c.pass && !c.wp) { const mv = Math.abs(c.mx) + Math.abs(c.mz) > .2; kickoffPass(g, p, mv ? c.mx : 0, mv ? c.mz : 0) }
    if (live && g.phase !== 'ready') {
      const taker = g.phase === 'set' && g.sp && g.sp.taker === p
      const frozen = human && !taker && ((g.phase === 'play' && g.owner && g.owner.gk && g.owner.team === p.team) || (g.phase === 'set' && g.sp && (g.sp.team === p.team || g.sp.kind === 'free')))
      if (frozen) { ix = iz = 0; p.chg = 0; p.pchg = 0 }
      else if (human && !taker) {
        ix = c.mx; iz = c.mz; spr = c.sprint
        if (g.phase === 'play') {
          const hav = g.owner === p, nearLoose = !g.owner && dist2(p, b) < 28 && b.y < 30, moving = Math.abs(ix) + Math.abs(iz) > .2
          const aimx = moving ? ix : p.dx, aimz = moving ? iz : p.dz
          if (c.shoot && !c.ws && (hav || nearLoose)) p.chg = Math.max(p.chg, .001) // TEMBAK hanya menendang; tekel hanya lewat SERANG
          if (c.shoot && p.chg > 0) p.chg = Math.min(CHARGE, p.chg + dt)
          if (!c.shoot && c.ws && p.chg > 0) {
            const ch = p.chg / CHARGE, dir = aimAssist(g, p, aimx, aimz, ch)
            if (!startKick(g, p, 'shoot', { dx: dir[0], dz: dir[1], ch: Math.max(.25, ch) })) p.chg = 0
          }
          if (!c.shoot && p.chg > 0 && !c.ws) p.chg = 0
          if (c.swap && !c.wsw) switchNearest(g, p.team)
          if (c.attack && !c.wa && !hav) { if (!standTackle(g, p)) slide(g, p) } // SERANG: tekel berdiri bila dekat, tekel meluncur bila jauh
          if (c.pass && !c.wp) {
            if (hav || nearLoose) p.pchg = .001
            else if (!hasBall(g, p.team)) switchNearest(g, p.team)
          }
          if (c.pass && p.pchg > 0) p.pchg = Math.min(PCH, p.pchg + dt)
          if (!c.pass && c.wp && p.pchg > 0) { // lepas tombol: oper dengan kecepatan sesuai bar
            const u = p.pchg / PCH; p.pchg = 0
            if (hav || nearLoose) doPass(g, p, aimx, aimz, moving ? .3 : -.2, u < TAPP / PCH ? 0 : u)
          }
          if (!c.pass && p.pchg > 0 && !c.wp) p.pchg = 0
          if (p.pchg > 0 && !(hav || nearLoose)) p.pchg = 0
        }
      } else if (taker && human) {
        ix = 0; iz = 0
      } else if (!human) {
        p.ai.t -= dt; if (p.ai.t <= 0) think(g, p)
        const dx = p.ai.tx - p.x, dz = p.ai.tz - p.z, d = hyp(dx, dz)
        if (!p.gk && p.ai.arr && d < 24) { /* sudah sampai: diam, tidak mondar-mandir */ }
        else if (d > (p.gk ? 5 : 10)) { p.ai.arr = false; ix = dx / d; iz = dz / d; if (d < 40) { ix *= d / 40; iz *= d / 40 } }
        else if (!p.gk) p.ai.arr = true
        spr = p.ai.spr
        if (taker) { ix = iz = 0 }
      }
    } else if (g.phase === 'goal' || g.phase === 'end' || g.phase === 'half') { ix = iz = 0 }
    if (p.act === 'line') { ix = iz = 0 }
    let m = hyp(ix, iz); if (m > 1) { ix /= m; iz /= m; m = 1 }
    if (m < .12) { ix = iz = 0; m = 0 }
    let sp = V0 * (human ? 1.04 : g.lv.spd) * (p.gk ? 1.05 : 1)
    const sprinting = spr && m > .3 && p.st > (p.spr ? .02 : .18)
    p.spr = sprinting
    if (sprinting) { sp *= SPR; if (!lining) p.st = Math.max(0, p.st - .26 * dt) } else p.st = Math.min(1, p.st + .12 * dt)
    if (lining) sp *= 1.5 // berbaris sedikit lebih cepat supaya tidak menunggu lama
    if (g.owner === p) sp *= .94
    if (p.kt >= 0 || p.chg > 0) sp *= .55
    else if (p.pchg > 0) sp *= .8
    const tvx = ix * sp * m, tvz = iz * sp * m, k = Math.min(1, (human ? 11 : 9) * dt)
    p.vx += (tvx - p.vx) * k; p.vz += (tvz - p.vz) * k
    const wt = watchTarget(g, p)
    if (wt) faceTo(p, wt.x, wt.z, dt) // restart / kickoff: semua pemain menatap pemegang bola
    else if (m > .2) { const a = Math.atan2(iz, ix), ca = Math.atan2(p.dz, p.dx); let da = a - ca; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; const na = ca + da * Math.min(1, 16 * dt); p.dx = Math.cos(na); p.dz = Math.sin(na); if (Math.abs(ix) > .25) p.fc = Math.sign(ix) }
    else if (g.phase === 'play' && p.kt < 0 && !human && dist2(p, b) < 220) { const dx = b.x - p.x, dz = b.z - p.z, n = hyp(dx, dz) || 1; p.dx += (dx / n - p.dx) * Math.min(1, 6 * dt); p.dz += (dz / n - p.dz) * Math.min(1, 6 * dt); const nn = hyp(p.dx, p.dz) || 1; p.dx /= nn; p.dz /= nn; if (Math.abs(dx) > 12) p.fc = Math.sign(dx) }
    if (human && g.owner === p && p.chg > 0) { /* menahan sambil mengisi tenaga */ }
    move(g, p, dt)
  }
  function move(g, p, dt) {
    p.x += p.vx * dt; p.z += p.vz * dt
    const sp = hyp(p.vx, p.vz)
    p.ph += sp * dt * .085
    const xl = PX + 60, zl = PZ + 60
    p.x = clamp(p.x, -xl, xl); p.z = clamp(p.z, -zl, zl)
    if (p.gk && p.act !== 'dive') { const gx = ownX(p.team), s = att(p.team); p.x = s > 0 ? clamp(p.x, gx - 4, gx + BOXX) : clamp(p.x, gx - BOXX, gx + 4); p.z = clamp(p.z, -BOXZ, BOXZ) }
  }
  function standTackle(g, p) {
    const o = g.owner; if (!o || o.team === p.team || p.cd > 0 || p.act !== 'run' || p.kt >= 0 || p.gk) return false
    const d = dist2(p, o); if (d > REACH + 16) return false
    const behind = ((p.x - o.x) * o.dx + (p.z - o.z) * o.dz) < -6
    p.cd = .75; p.kt = .04; p.kick = { kind: 'tk', done: true }; emit(g, 'swing', { p, ch: .6 })
    if (o.gk) return true
    if (behind) { if (Math.random() < .6) foul(g, p, o, Math.random() < .25 ? 2 : 1); return true } // menekel dari belakang = pelanggaran
    if (Math.random() < (g.human[p.team] && g.act[p.team] === p ? .62 : .35 + g.lv.tk) * (o.spr ? .8 : 1)) { g.owner = null; o.noPick = .3; trapBall(g, p); emit(g, 'tackle', { p, o, ok: true }) }
    else { p.cd = 1; p.vx *= .3; p.vz *= .3 }
    return true
  }
  function switchNearest(g, t) {
    const o = g.owner, b = o && o.team !== t ? o : g.ball, ac = g.act[t]; let nb = null, nd = 1e9
    for (const p of g.field[t]) { if (p === ac || p.act === 'down') continue; const d = dist2(p, b); if (d < nd) { nd = d; nb = p } }
    if (nb) { g.act[t] = nb; g.switchT = .5; emit(g, 'switch', { t }) }
  }
  function aimAssist(g, p, dx, dz, ch) {
    const t = p.team, gx = -ownX(t), d = Math.abs(gx - p.x)
    const n = hyp(dx, dz) || 1; dx /= n; dz /= n
    if (d > 760 || (gx - p.x) * dx <= 0) return [dx, dz]
    const gk = g.gk[1 - t], side = gk.z > 8 ? -1 : gk.z < -8 ? 1 : (p.z > 0 ? -1 : 1), tz = side * (GW - 30)
    const tx = gx - p.x, tzz = tz - p.z, tn = hyp(tx, tzz) || 1
    const cs = (dx * tx + dz * tzz) / tn
    if (cs < Math.cos(.5)) return [dx, dz]
    const w = .38
    return [dx * (1 - w) + tx / tn * w, dz * (1 - w) + tzz / tn * w]
  }
  // aim (manusia): { dx, dz, long } — arah stik & tendangan jauh. Tanpa aim = pilihan AI.
  function gkDistribute(g, p, aim) {
    const t = p.team, s = att(t), b = g.ball, am = aim && (aim.dx || aim.dz) ? aim : null, fl = !!(aim && aim.long)
    const [opp, od] = nearestOpp(g, p, 420), pressed = opp && od < 240
    let best = null, bs = -1e9
    const forced = aim && aim.q ? aim.q : null
    if (forced) { best = forced; bs = 0 } else for (const q of g.field[t]) { // pilih rekan paling bebas dengan jalur operan aman; yang dekat lebih disukai
      if (q.act === 'down') continue
      const vx = q.x - p.x, vz = q.z - p.z, d = hyp(vx, vz); if (d < 110 || d > (fl ? 1100 : 900) || (fl && d < 450)) continue
      let cs = 0; if (am) { cs = (vx * am.dx + vz * am.dz) / (d * (hyp(am.dx, am.dz) || 1)); if (cs < -.1) continue }
      const [, qd] = nearestOpp(g, q, 240)
      let sc = Math.min(qd, 240) * .9 - d * .1 + Math.min(vx * s, 500) * .03 - (qd < 70 ? 160 : 0) + cs * 160
      for (const o2 of g.P) { if (o2.team === t) continue; const tt = (vx * (o2.x - p.x) + vz * (o2.z - p.z)) / (d * d); if (tt > .05 && tt < .97 && hyp(p.x + vx * tt - o2.x, p.z + vz * tt - o2.z) < 30) sc -= 130 }
      if (sc > bs) { bs = sc; best = q }
    }
    let kind, tgt, q = null
    if (best && bs > -10) {
      q = best; tgt = lead(best, .45)
      const d = hyp(tgt.x - p.x, tgt.z - p.z)
      const prs = forced ? false : pressed; kind = fl ? 'long' : d < 520 && !prs ? 'roll' : d < (forced ? 900 : 760) && !prs ? 'throw' : 'long'
    } else if (am) { const n = hyp(am.dx, am.dz) || 1; kind = fl ? 'long' : 'throw'; const R = fl ? 640 : 380; tgt = { x: p.x + am.dx / n * R, z: p.z + am.dz / n * R } }
    else { kind = 'long'; tgt = { x: ownX(t) + s * rnd(560, 780), z: (p.z >= 0 ? -1 : 1) * rnd(160, 380) } } // sapuan ke sisi lapangan
    tgt.x = clamp(tgt.x, -PX + 40, PX - 40); tgt.z = clamp(tgt.z, -PZ + 45, PZ - 45)
    const d = hyp(tgt.x - p.x, tgt.z - p.z) || 1
    let k
    if (kind === 'roll') { const T = clamp(d / 420, .4, 1.1); k = { kind: 'pass', dx: tgt.x - p.x, dz: tgt.z - p.z, sp: passSpeed(d, T), vy: 0, target: q, ch: .45 } }
    else { const o = lobTo(p, { x: p.x, y: 22, z: p.z }, tgt.x, tgt.z, kind === 'throw' ? clamp(d / 520, .45, .85) : clamp(d / 560, .75, 1.35)); k = { kind: 'lob', dx: o.dx, dz: o.dz, sp: o.sp, vy: o.vy, target: q, ch: kind === 'throw' ? .4 : .7 } }
    k.done = false; p.kt = 0; p.kick = k; p.cd = .3
    if (g.owner === p) p.act = 'run'
  }

  // ------- bola -------
  function trapBall(g, p) {
    const b = g.ball; if (g.owner === p) return
    if (offsideCheck(g, p)) return
    give(g, p); p.noPick = 0
    emit(g, 'touch', { p, v: 220, x: b.x, y: b.y, z: b.z })
  }
  function ballStep(g, dt) {
    const b = g.ball, o = g.owner
    b.px = b.x; b.pz = b.z // posisi sebelum langkah ini: dipakai uji tabrakan sepanjang lintasan (anti tembus)
    if (o) {
      // dribel: bola mengikuti kaki
      if (o.gk) { b.x += (o.x + o.dx * 10 - b.x) * Math.min(1, 20 * dt); b.z += (o.z + o.dz * 10 - b.z) * Math.min(1, 20 * dt); b.y = 26; b.vx = b.vz = 0; b.sp = 0; return }
      const sp = hyp(o.vx, o.vz), k = 15 + Math.min(11, sp * .045) + (o.kt >= 0 ? 6 : 0)
      const wob = Math.sin(o.ph * 1.4) * Math.min(5, sp * .03)
      const tx = o.x + o.dx * (k + wob), tz = o.z + o.dz * (k + wob), e = Math.min(1, 24 * dt)
      b.x += (tx - b.x) * e; b.z += (tz - b.z) * e; b.vx = o.vx; b.vz = o.vz; b.vy = 0; b.y = BR + Math.max(0, Math.sin(o.ph * 1.4 + 1.2)) * Math.min(5, sp * .03)
      b.roll += sp * dt / BR; b.rd = Math.atan2(o.vz, o.vx); b.sp = sp
      return
    }
    b.vy -= GRAV * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt
    if (b.y < BR) {
      b.y = BR
      if (b.vy < -110) { emit(g, 'bounce', { v: -b.vy, x: b.x, y: BR, z: b.z }); const l = b.lob; b.lob = false; b.vy = -b.vy * (l ? .3 : .56); const h = l ? .17 : .94; b.vx *= h; b.vz *= h } else { b.vy = 0; b.lob = false }
    }
    const gnd = b.y <= BR + .6 && Math.abs(b.vy) < 1
    const k = gnd ? Math.exp(-.8 * dt) : Math.exp(-.1 * dt); b.vx *= k; b.vz *= k; b.vy *= gnd ? 1 : Math.exp(-.04 * dt)
    if (gnd) { const v = hyp(b.vx, b.vz); if (v > 0) { const nv = Math.max(0, v - 34 * dt); b.vx *= nv / v; b.vz *= nv / v } }
    b.sp = hyp(b.vx, b.vz, b.vy)
    if (b.sp > 1250) { const f = 1250 / b.sp; b.vx *= f; b.vy *= f; b.vz *= f }
    if (gnd || b.y < 30) { b.roll += hyp(b.vx, b.vz) * dt / BR; if (hyp(b.vx, b.vz) > 5) b.rd = Math.atan2(b.vz, b.vx) }
  }
  function posts(g) {
    const b = g.ball
    for (const sx of [-1, 1]) {
      const gx = sx * PX
      // tiang
      for (const sz of [-1, 1]) {
        const dx = b.x - gx, dz = b.z - sz * GW, d = hyp(dx, dz), m = BR + 3.5
        if (d < m && b.y < GHT + BR) {
          const nx = dx / (d || 1), nz = dz / (d || 1), vn = b.vx * nx + b.vz * nz
          b.x = gx + nx * m; b.z = sz * GW + nz * m
          if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vz -= 1.6 * vn * nz; if (-vn > 120) emit(g, 'post', { v: -vn, x: b.x, y: b.y, z: b.z }) }
        }
      }
      // mistar
      if (Math.abs(b.z) < GW && Math.abs(b.x - gx) < BR + 3.5 && Math.abs(b.y - GHT) < BR + 3) {
        if (b.y >= GHT) { b.y = GHT + BR + 3; if (b.vy < 0) b.vy = -b.vy * .5 } else { b.y = GHT - BR - 3; if (b.vy > 0) b.vy = -b.vy * .5 }
        b.vx *= .7; emit(g, 'post', { v: Math.abs(b.vy) + 200, x: b.x, y: b.y, z: b.z })
      }
    }
  }
  function netBox(g, dt) { // bola di dalam jaring: dibatasi & diperlambat
    const b = g.ball, sx = Math.sign(b.x)
    if (Math.abs(b.x) > PX && Math.abs(b.z) < GW + 8) {
      b.vx *= 1 - 7 * dt; b.vz *= 1 - 3 * dt
      const back = PX + GD - BR
      if (Math.abs(b.x) > back) { b.x = sx * back; b.vx = -b.vx * .12 }
      if (Math.abs(b.z) > GW - BR) { b.z = Math.sign(b.z) * (GW - BR); b.vz = -b.vz * .2 }
      if (b.y > GHT - BR) { b.y = GHT - BR; b.vy = -Math.abs(b.vy) * .2 }
    }
  }

  // ------- interaksi bola & pemain -------
  function interact(g, dt) {
    const b = g.ball, o = g.owner, play = g.phase === 'play' || g.phase === 'goal'
    // GK: tangkapan & tepisan
    if (g.off && g.t - g.off.t > 4.5) g.off = null
    for (const p of g.gk) {
      if (g.owner || p.noPick > 0 || g.phase !== 'play') continue
      const dive = p.act === 'dive'
      const reach = dive ? 34 : 22
      const hx = p.x, hz = p.z + (dive ? p.dive.dir * 18 : 0)
      const d = hyp(b.x - hx, b.z - hz), hy = dive && p.dive.h ? 56 : 34
      if (d < reach && b.y < hy + 20) {
        const sp = b.sp; g.off = null // tepisan / tangkapan kiper = kontrol sengaja: status offside hilang
        const catchMax = 300 + 240 * g.lv.gk
        if (sp < catchMax && Math.random() < .45 + .4 * g.lv.gk && (b.x - ownX(p.team)) * att(p.team) > -8) { trapBall(g, p); emit(g, 'save', { p, v: sp, x: b.x, y: b.y, z: b.z, hold: true }); p.dive = null; p.act = 'hold'; p.t = 0; p.ai.hold = rnd(.5, 1.0) }
        else {
          const s = att(p.team); b.vx = Math.abs(b.vx) * .34 * s + s * 90; b.vz = b.vz * .4 + (b.z >= p.z ? 1 : -1) * rnd(120, 260); b.vy = Math.max(b.vy, 0) * .3 + 120
          if (dive) { p.act = 'down'; p.t = .3; p.dive = null }
          p.noPick = .35; g.last = p; g.lastTeam = p.team; emit(g, 'save', { p, v: sp, x: b.x, y: b.y, z: b.z, hold: false })
        }
        return
      }
    }
    // BLOK: bola kencang / bola setinggi badan yang melintas di depan lawan harus kena badannya.
    // Diuji sepanjang lintasan bola pada langkah ini, jadi bola secepat apa pun tidak bisa menembus pemain.
    if (!o && g.phase === 'play' && b.px != null) {
      const gs0 = hyp(b.vx, b.vz)
      if (gs0 > 260 && b.y < 62 && (gs0 >= 600 || b.y >= 20)) {
        const sx = b.x - b.px, sz = b.z - b.pz, sl = sx * sx + sz * sz, R = PR + BR + 3
        let hit = null, hd = 1e9, hx = 0, hz = 0
        for (const q of g.field[1 - g.lastTeam]) {
          if (q.act === 'down' || q.act === 'line' || q.noPick > 0) continue
          const t = sl > 1e-6 ? clamp(((q.x - b.px) * sx + (q.z - b.pz) * sz) / sl, 0, 1) : 1
          const cx = b.px + sx * t, cz = b.pz + sz * t, d = hyp(q.x - cx, q.z - cz)
          if (d < R && d < hd) { hd = d; hit = q; hx = cx; hz = cz }
        }
        if (hit) {
          let nx = hx - hit.x, nz = hz - hit.z; const nl = hyp(nx, nz)
          if (nl < .5) { nx = -b.vx / gs0; nz = -b.vz / gs0 } else { nx /= nl; nz /= nl }
          const vn = b.vx * nx + b.vz * nz
          if (vn < -1) { // bola menuju badan pemain (bukan menjauh)
            const hum = g.human[hit.team] && g.act[hit.team] === hit
            hit.noPick = .12
            if (b.y < 24 && gs0 < 760 && Math.random() < (hum ? .8 : .45 + g.lv.tk)) {
              b.x = hx; b.z = hz; trapBall(g, hit)
            } else {
              b.vx = (b.vx - 2 * vn * nx) * .3 + nx * 90 + rnd(-60, 60); b.vz = (b.vz - 2 * vn * nz) * .3 + nz * 90 + rnd(-60, 60)
              b.vy = Math.max(b.vy, 0) * .3 + rnd(70, 150); b.lob = false
              b.x = hit.x + nx * (R + 1); b.z = hit.z + nz * (R + 1)
              g.last = hit; g.lastTeam = hit.team; g.recv = null
              emit(g, b.y >= 30 ? 'head' : 'touch', { p: hit, v: gs0, x: b.x, y: b.y, z: b.z })
            }
            return
          }
        }
      }
    }
    // pemain lapangan: kandidat terdekat yang boleh menyentuh bola (yang masih jeda sentuh tidak menghalangi pemain lain mengambilnya)
    let best = null, bd = 1e9
    for (const p of g.P) {
      if (p.gk || p.act === 'down' || p.act === 'line' || p === o || p.noPick > 0) continue
      const d = dist2(p, b)
      if (d < bd) { bd = d; best = p }
    }
    if (!o && best && play && g.phase === 'play') {
      const p = best, gs = hyp(b.vx, b.vz), hum = g.human[p.team] && g.act[p.team] === p
      const mine = (g.recv && g.recv.p === p) || p.team === g.lastTeam // bola dari rekan sendiri: lebih mudah dikontrol
      const lim = mine || hum ? 840 : 600, rch = gs < 320 ? REACH - 1 : REACH - 3 // bola pelan "tersedot" ke kaki
      if (bd < REACH - 5 && b.y < 52 && offsideCheck(g, p)) return
      if (bd < rch && b.y < 20) {
        if ((gs < lim && Math.abs(b.vy) < 300) || ((mine || hum) && Math.random() < .6)) trapBall(g, p)
        else { b.vx *= .5; b.vz *= .5; p.noPick = .1; emit(g, 'touch', { p, v: b.sp, x: b.x, y: b.y, z: b.z }); g.last = p; g.lastTeam = p.team }
      } else if (bd < REACH - 5 && b.y >= 20 && b.y < 52 && ((g.recv && g.recv.p === p && b.sp < 700) || (p.team === g.lastTeam && b.sp < 520))) { // dada: bola jinak dari rekan
        b.lob = false; trapBall(g, p)
      } else if (bd < REACH - 5 && b.y >= 20 && b.y < 52) { // sundulan / dada
        b.lob = false
        const gx = -ownX(p.team), dx = gx - p.x, dz = -p.z * .3 - 0, n = hyp(dx, dz) || 1
        const v = 200 + b.sp * .3
        b.vx = dx / n * v; b.vz = dz / n * v + rnd(-60, 60); b.vy = 150
        p.noPick = .3; g.last = p; g.lastTeam = p.team; emit(g, 'head', { p, v: b.sp, x: b.x, y: b.y, z: b.z })
      }
    }
    // rebut bola dari pembawa
    if (o && !o.gk && g.phase === 'play') {
      g.tkT -= dt
      if (g.tkT <= 0) {
        g.tkT = .12
        for (const q of g.P) {
          if (q.team === o.team || (q.gk && !inBox(g, o)) || q.act === 'down' || q.act === 'slide' || q.act === 'line' || q.cd > .6) continue
          const d = dist2(q, o), db = dist2(q, b)
          if ((q.x - o.x) * o.dx + (q.z - o.z) * o.dz < -4) continue // lawan di belakang pembawa bola: tidak bisa merebut
          if (d < REACH || db < REACH - 4) {
            const hum = g.human[q.team] && g.act[q.team] === q, touch = db < REACH - 8 && b.y < 18 // bola kena kaki
            let pr = (hum ? .5 : q.gk ? .1 + .35 * g.lv.gk : g.lv.tk * 1.5) * (o.spr ? .8 : 1) * (hyp(o.vx, o.vz) < 30 ? 1.4 : 1) * (touch ? 1.8 : 1)
            if (Math.random() < Math.min(pr, .92)) { g.owner = null; o.noPick = .3; trapBall(g, q); emit(g, 'tackle', { p: q, o, ok: true }); break }
          }
        }
      }
    }
    // pemain saling dorong
    for (let i = 0; i < g.P.length; i++) for (let j = i + 1; j < g.P.length; j++) {
      const p = g.P[i], q = g.P[j]; if (p.act === 'line' || q.act === 'line') continue
      const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz), m = PR * 2 - (p.act === 'down' || q.act === 'down' ? 6 : 0)
      if (d < m && d > .001) { const f = (m - d) * .5, nx = dx / d, nz = dz / d; p.x -= nx * f; p.z -= nz * f; q.x += nx * f; q.z += nz * f }
    }
  }

  function step(g, dt) {
    SIDE = g.side
    const b = g.ball
    if (g.phase === 'replay') return replayStep(g, dt)
    g.t += dt; g.pt += dt
    if (g.offFx) { g.offFx.t += dt; if (g.offFx.t > 3.4) g.offFx = null }
    for (let t = 0; t < 2; t++) g.rip[t] = Math.max(0, g.rip[t] - dt * 1.6)
    g.excite = Math.max(0, g.excite - dt * .25); g.switchT = Math.max(0, g.switchT - dt)
    // ----- fase -----
    if (g.phase === 'intro') { if (g.pt >= 5.6) { kickoff(g, g.first, true); emit(g, 'intro-end', {}) } else { for (const p of g.P) { p.ph += dt * .8 } return } }
    // KICKOFF: permainan baru dimulai saat operan pertama ditendang (peluit berbunyi saat itu juga); tanpa operan, tidak mulai
    if (g.phase === 'ready') { const tk = g.owner; if (tk && g.pt >= 1.5 && tk.kt < 0 && !(g.human[tk.team] && g.act[tk.team] === tk)) kickoffPass(g, tk, 0, 0) }
    if (g.phase === 'goal') {
      g.ts = g.pt < .9 ? lerp(.34, 1, g.pt / .9) : 1
      if (g.pt > 3.1 && g.rq && g.rq.kind === 'goal' && startReplay(g)) return
      if (g.pt > 3.1) { if (g.clock >= g.T) finish(g); else if (g.clock >= g.T / 2 && !g.half) halfTime(g); else kickoff(g, 1 - g.lastScorer) }
    } else g.ts = 1
    if (g.phase === 'half' && g.pt > 2.6) { g.half = 1; g.side = 1; SIDE = 1; emit(g, 'swap', {}); kickoff(g, 1 - g.first) }
    if (g.phase === 'play') {
      g.clock += dt
      if (g.clock >= g.T) finish(g)
      else if (g.clock >= g.T / 2 && !g.half) halfTime(g)
    }
    if (g.phase === 'set') {
      const sp = g.sp; sp.t += dt
      const hum = g.human[sp.team], c = g.ctrl[sp.team]
      // tunggu semua pemain berbaris ke posisinya dulu (bola keluar / pelanggaran sleding); batas tunggu 9 detik
      if (!sp.ready) { if (sp.t > .6 && (linedUp(g, sp) || sp.t > 9)) { sp.ready = true; sp.rt = 0; emit(g, 'setready', { kind: sp.kind, team: sp.team }) } }
      else sp.rt += dt
      if (hum && sp.ready) updSetAim(g, dt)
      const press = hum && sp.ready && sp.rt > .4 && ((c.shoot && !c.ws) || (c.pass && !c.wp))
      if (sp.ready && ((hum && (press || sp.rt > (sp.taker.gk ? 8 : 10))) || (!hum && sp.rt >= sp.auto))) {
        if (sp.taker.gk) {
          const aimed = hum && c.mx * c.mx + c.mz * c.mz > .1
          gkDistribute(g, sp.taker, hum ? { dx: aimed ? c.mx : 0, dz: aimed ? c.mz : 0, long: !!(press && c.shoot), q: sp.aim && sp.aim.q } : null); g.phase = 'play'; g.pt = 0; g.sp = null
        } else takeSetpiece(g)
      }
    }
    if (g.phase === 'play' || g.phase === 'set' || g.phase === 'ready') { g.rolesT -= dt; if (g.rolesT <= 0) { g.rolesT = .2; updRoles(g) } }
    // ----- pemain -----
    for (const p of g.P) updPlayer(g, p, dt)
    updRef(g, dt)
    if (g.offQ.length) { for (const p of g.offQ) sendOff(g, p); g.offQ.length = 0 }
    if (g.cardFx) { g.cardFx.t += dt; if (g.cardFx.t > 2.4) g.cardFx = null }
    for (const p of g.gk) if (p.team >= 0) gkWatch(g, p)
    if (g.owner && g.owner.gk && g.owner.act !== 'hold' && g.owner.act !== 'down' && g.phase === 'play') { const k = g.owner; k.act = 'hold'; k.t = 0; k.ai.hold = .4 }
    // ----- bola -----
    if (g.phase === 'ready') { b.x = 0; b.z = 0; b.y = BR; b.vx = b.vz = b.vy = 0 }
    else if (g.phase === 'set') { /* bola diam menunggu tendangan */ b.vx = b.vz = b.vy = 0 }
    else {
      ballStep(g, dt)
      if (!g.owner) posts(g)
      if (g.phase === 'goal') netBox(g, dt)
      interact(g, dt)
    }
    if (g.phase === 'play') {
      // gol
      if (Math.abs(b.x) > PX + 1 && Math.abs(b.z) < GW - 2 && b.y < GHT - 2) goal(g, b.x > 0 ? 1 - defOfRight() : defOfRight())
      else if (Math.abs(b.x) > PX + 6 || Math.abs(b.z) > PZ + 6) { if (!(Math.abs(b.x) > PX && Math.abs(b.z) < GW + 4 && b.y < GHT + 6)) outOfPlay(g); else netBox(g, dt) }
      // bola mati terlalu lama
      if (b.sp < 8 && !g.owner) g.stallT += dt; else g.stallT = 0
      if (g.stallT > 8) { g.stallT = 0; const p = g.chaser[0]; void p; }
    }
    if (g.phase === 'goal' || g.phase === 'half' || g.phase === 'end') netBox(g, dt)
    for (const p of g.P) { if (p.cel > 0 && p.act === 'run' && Math.random() < .004) p.vz += rnd(-40, 40) }
    g.recv && g.t - g.recv.t > 2.2 && (g.recv = null)
    // sentuhan bola ke pemain yang mengendalikan: hentikan penerima bila bola sudah dikuasai
    if (g.owner && g.recv) g.recv = null
    for (const p of g.P) { if (g.owner === p && p.act === 'down') release(g, p.vx, p.vz, 0) }
    // tombol: simpan keadaan sebelumnya
    for (const c of g.ctrl) { c.ws = c.shoot; c.wp = c.pass; c.wa = c.attack; c.wsw = c.swap }
    record(g, dt)
    if (g.rq && g.rq.kind === 'foul') { if (g.t > g.rq.t0 + 1.5 || g.phase === 'end' || g.phase === 'goal' || g.phase === 'half') g.rq = null; else if (g.t >= g.rq.t0 + .62 && g.phase === 'set') startReplay(g) }
  }
  function goal(g, scorer) {
    g.score[scorer]++; g.phase = 'goal'; g.pt = 0; g.lastScorer = scorer; g.excite = 1; g.rip[g.ball.x > 0 ? 1 : 0] = 1
    const lastP = g.last && g.last.team === scorer ? g.last : null
    g.scorers[scorer].push({ num: lastP ? lastP.num : 0, own: !lastP, min: minute(g) })
    g.owner = null; g.goalBy = lastP
    for (const p of g.P) { p.cel = p.team === scorer ? 3 : 0; p.chg = 0; p.kt = -1; p.kick = null; if (p.act === 'dive' || p.act === 'slide') p.act = 'run' }
    queueReplay(g, 'goal', { team: scorer, num: lastP ? lastP.num : 0, own: !lastP, min: minute(g) })
    emit(g, 'goal', { team: scorer, by: lastP, own: !lastP, n: g.score[scorer] + g.score[1 - scorer] })
  }
  function halfTime(g) { g.phase = 'half'; g.pt = 0; g.owner = null; emit(g, 'whistle', { kind: 'half' }); emit(g, 'half', {}) }
  function finish(g) { if (g.phase === 'end') return; g.phase = 'end'; g.pt = 0; g.clock = g.T; g.owner = null; emit(g, 'whistle', { kind: 'end' }); emit(g, 'end', { score: g.score.slice() }) }

  function update(g, dt) {
    SIDE = g.side
    if (g.phase === 'end') dt *= .5
    g.acc += Math.min(dt, .05) * g.ts
    let n = 0
    while (g.acc >= DT && n++ < 12) { step(g, DT); g.acc -= DT }
  }

  // ======================================================= ADU PENALTI =======================================================
  const GX0 = 340, GX1 = 940, GBAR = 170, GGND = 430
  const ZONES = [[440, 392], [640, 392], [840, 392], [440, 270], [640, 250], [840, 270]]
  // ------- panah arah bola (untuk tampilan): daftar panah di lantai lapangan -------
  // k: 'ball' = arah bola yang sedang melesat · 'shoot' = arah tembakan pemain yang dikendalikan · 'pass' = arah / sasaran operan
  function arrows(g) {
    SIDE = g.side
    const out = [], b = g.ball
    // restart milik tim manusia: panah menunjuk rekan yang akan menerima (atau titik tembak di gawang)
    if (g.phase === 'set' && g.sp && g.sp.aim && g.sp.ready && g.human[g.sp.team]) {
      const sp = g.sp, A = sp.aim, t = sp.team
      if (A.mode === 'shoot') { const dx = A.gx - sp.x, dz = A.tz - sp.z; out.push({ k: 'rshoot', x: sp.x, z: sp.z, dx, dz, len: Math.min(hyp(dx, dz), 520), u: .6, team: t, tx: A.gx, tz: A.tz, on: true }) }
      else if (A.q) { const dx = A.q.x - sp.x, dz = A.q.z - sp.z; out.push({ k: 'pass', x: sp.x, z: sp.z, dx, dz, len: hyp(dx, dz), u: .5, team: t, tx: A.q.x, tz: A.q.z, on: true, rest: true }) }
      return out
    }
    if (g.phase === 'set') return out // restart: panah baru muncul setelah semua pemain berbaris
    if (g.phase !== 'play') return out
    if (!g.owner) {
      const v = hyp(b.vx, b.vz)
      if (v > 260) out.push({ k: 'ball', x: b.x, z: b.z, dx: b.vx / v, dz: b.vz / v, len: clamp(80 + v * .3, 100, 400), u: clamp(v / 900, 0, 1), team: g.lastTeam })
    }
    for (let t = 0; t < 2; t++) {
      const gk0 = g.gk[t]
      if (g.human[t] && g.owner === gk0 && gk0.aimQ) { const q = gk0.aimQ, dx = q.x - gk0.x, dz = q.z - gk0.z; out.push({ k: 'pass', x: gk0.x, z: gk0.z, dx, dz, len: hyp(dx, dz), u: .5, team: t, tx: q.x, tz: q.z, on: true, rest: true }); continue }
      const p = g.human[t] ? g.act[t] : null, c = g.ctrl[t]
      if (!p || p.act === 'down' || p.act === 'slide') continue
      const hav = g.owner === p, nearLoose = !g.owner && dist2(p, b) < 28 && b.y < 30
      if (!hav && !nearLoose) continue
      const moving = Math.abs(c.mx) + Math.abs(c.mz) > .2, ax = moving ? c.mx : p.dx, az = moving ? c.mz : p.dz
      // panah hanya muncul saat pemain menahan tombol (mau menembak / mengoper); selain itu tidak ada panah
      if (p.pchg > 0) {
        const u = clamp(p.pchg / PCH, 0, 1), q = passTarget(g, p, ax, az, moving ? .3 : -.2)
        if (q) { const L = lead(q, .35), dx = L.x - p.x, dz = L.z - p.z; out.push({ k: 'pass', x: p.x, z: p.z, dx, dz, len: hyp(dx, dz), u, team: t, tx: q.x, tz: q.z, lob: u > .86, on: true }) }
        else out.push({ k: 'pass', x: p.x, z: p.z, dx: ax, dz: az, len: lerp(120, 420, u), u, team: t, on: true })
      } else if (p.chg > 0) {
        const ch = clamp(p.chg / CHARGE, .25, 1), d = aimAssist(g, p, ax, az, ch)
        out.push({ k: 'shoot', x: p.x, z: p.z, dx: d[0], dz: d[1], len: lerp(150, 480, ch), u: ch, team: t, on: true })
      }
    }
    return out
  }

  function createPen(o) {
    const s = {
      kind: 'pen', teams: o.teams, human: o.human || [true, false], lv: LV[o.level] || LV.sedang, on: o.on || (() => {}), t: 0,
      k: 0, goals: [0, 0], shots: [0, 0], marks: [[], []], phase: 'intro', pt: 0, aim: { x: 640, y: 300 }, pow: 0, hold: false, ball: { x: 640, y: 520, s: 1 },
      keeper: { x: 640, y: 392, tx: 640, ty: 392, dive: false }, shot: null, text: '', winner: null, wait: 1, dived: false, hum: -1
    }
    nextKick(s); return s
  }
  const shooter = (s) => s.k % 2
  function nextKick(s) {
    s.phase = 'intro'; s.pt = 0; s.hold = false; s.pow = 0; s.shot = null; s.dived = false; s.text = ''
    s.keeper.x = s.keeper.tx = 640; s.keeper.y = s.keeper.ty = 392; s.keeper.dive = false; s.ball = { x: 640, y: 520, s: 1 }
    s.wait = rnd(.8, 1.5); s.aim = { x: 640, y: 300 }
  }
  function penShoot(s, tx, ty, pow, byHuman) {
    const sh = shooter(s), gk = 1 - sh
    const spread = 6 + 62 * pow * pow + (byHuman ? 0 : (1 - s.lv.acc) * 60)
    const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * spread
    const x = tx + Math.cos(a) * r, y = ty + Math.sin(a) * r * .8
    s.shot = { x, y, pow, fly: lerp(.85, .5, pow), t: 0, res: '' }
    s.phase = 'fly'; s.pt = 0; emit(s, 'pkick', { pow })
    // keeper CPU: memilih arah saat bola ditendang
    if (!s.human[gk]) {
      const read = byHuman ? clamp(.2 + (s.lv.gk - .55) * .55, .2, .42) : 0
      let z
      if (Math.random() < read) z = ZONES.reduce((m, q) => (Math.hypot(q[0] - x, q[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? q : m))
      else z = pick(ZONES)
      s.keeper.tx = z[0]; s.keeper.ty = z[1]; s.keeper.dive = true; s.dived = true
    }
  }
  function penResolve(s) {
    const sh = s.shot, k = s.keeper
    const inX = sh.x > GX0 + 12 && sh.x < GX1 - 12, inY = sh.y > GBAR + 12 && sh.y < GGND
    const nearPost = (Math.abs(sh.x - GX0) < 14 || Math.abs(sh.x - GX1) < 14) && sh.y > GBAR - 10 && sh.y < GGND
    const nearBar = Math.abs(sh.y - GBAR) < 14 && sh.x > GX0 - 10 && sh.x < GX1 + 10
    let res
    if (nearPost || nearBar) res = 'post'
    else if (!inX) res = 'wide'
    else if (sh.y < GBAR) res = 'over'
    else if (!inY) res = 'wide'
    else {
      const R = 98 - 24 * sh.pow, hit = k.dive && Math.hypot((sh.x - k.tx) * .9, (sh.y - k.ty)) < R
      const stand = !k.dive && Math.hypot(sh.x - 640, sh.y - 392) < 50
      res = hit || stand ? 'save' : 'goal'
    }
    sh.res = res
    s.text = { goal: 'GOL!', save: 'Ditepis kiper!', post: 'Kena tiang!', wide: 'Melebar!', over: 'Melambung!' }[res]
    const t = shooter(s)
    s.shots[t]++; if (res === 'goal') s.goals[t]++
    s.marks[t].push(res === 'goal' ? 'g' : 'x')
    s.phase = 'result'; s.pt = 0; emit(s, 'presult', { res, team: t })
    const [a, b] = s.goals, [sa, sb] = s.shots
    let done = false
    if (sa <= 5 && sb <= 5 && !(sa === 5 && sb === 5)) { if (a > b + (5 - sb) || b > a + (5 - sa)) done = true }
    if (sa === sb && sa >= 5 && a !== b) done = true
    if (sa === 5 && sb === 5 && a !== b) done = true
    if (done) s.winner = a > b ? 0 : 1
  }
  function penDive(s, x, y) { // pemain sebagai kiper memilih arah
    if (s.dived || s.phase === 'result') return
    s.keeper.tx = clamp(x, GX0 + 60, GX1 - 60); s.keeper.ty = clamp(y, GBAR + 70, GGND - 30); s.keeper.dive = true; s.dived = true; emit(s, 'pdive', {})
  }
  function penUpdate(s, dt) {
    s.t += dt; s.pt += dt
    const sh = shooter(s), gk = 1 - sh, k = s.keeper
    if (s.phase === 'intro' && s.pt > 1.15) { s.phase = 'aim'; s.pt = 0; emit(s, 'pwhistle', {}) }
    if (s.phase === 'aim') {
      if (s.human[sh]) { if (s.hold) s.pow = Math.min(1, s.pow + dt / .55) }
      else if (s.pt > s.wait) { // CPU menendang
        const L = s.lv, corner = Math.random() < .35 + .4 * L.acc
        const tx = corner ? pick([GX0 + 50, GX1 - 50]) + rnd(-20, 20) : 640 + rnd(-160, 160), ty = corner ? pick([GBAR + 50, GGND - 55]) : rnd(260, 380)
        penShoot(s, tx, ty, rnd(.55, .95), false)
      }
    }
    if (s.phase === 'fly') {
      const sh2 = s.shot; sh2.t += dt; const u = clamp(sh2.t / sh2.fly, 0, 1)
      s.ball.x = lerp(640, sh2.x, u); s.ball.y = lerp(520, sh2.y, u) - Math.sin(u * Math.PI) * 26; s.ball.s = lerp(1, .55, u)
      if (u >= 1) penResolve(s)
    }
    if (k.dive) { const e = 1 - Math.pow(.0004, dt); k.x += (k.tx - k.x) * e; k.y += (k.ty - k.y) * e }
    if (s.phase === 'result') {
      const sh2 = s.shot
      if (sh2.res === 'post') { s.ball.x += (sh2.x < 640 ? -1 : 1) * 80 * dt; s.ball.y += 60 * dt }
      if (s.pt > 1.9) { if (s.winner !== null) { s.phase = 'over'; s.pt = 0; emit(s, 'pend', { winner: s.winner }) } else { s.k++; nextKick(s) } }
    }
    void gk
  }

  const api = { side: (g) => { SIDE = g.side }, FORMS, FORM_KEYS, TACS, TAC_KEYS, setTactic, REACH, PX, PZ, GW, GHT, GD, BR, BOXX, BOXZ, SIXX, SIXZ, SPOT, CIRC, GX0, GX1, GBAR, GGND, ZONES, TEAMS, LV, CHARGE, PCH, TAPP, V0, create, update, arrows, minute, clockText, skip, createPen, penUpdate, penShoot, penDive, shooter, kickoff, replaySkip }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.FBGame = api
})(typeof window !== 'undefined' ? window : globalThis)
