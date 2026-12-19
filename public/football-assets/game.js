// FOOTBALL — mesin permainan (fisika, AI, aturan). Murni logika: tidak menyentuh DOM, jadi bisa diuji di Node.
// Dunia 3D: x = panjang lapangan (0..1280), h = tinggi, z = lebar lapangan (kedalaman, -170..170). Tumbukan & aturan tetap dihitung pada bidang x–h,
// z dipakai untuk posisi 3D (pemain menyesuaikan jalur dengan bola). Tim 0 membela gawang kiri & menyerang ke kanan; tim 1 sebaliknya.
;(function (root) {
  'use strict'
  const W = 1280, H = 640, GY = 560, GL = 64, BR = 14, BAR = GY - 160, DT = 1 / 120
  const GB = 1500, GP = 2100, TAU = Math.PI * 2
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a)
  const span = (v, a, b) => clamp(v, Math.min(a, b), Math.max(a, b)) // batas boleh terbalik (tim kanan)
  const pick = (a) => a[(Math.random() * a.length) | 0]

  const TEAMS = [
    { id: 'elang', name: 'Elang', c1: '#e5484d', c2: '#f2f2f5', c3: '#f2f2f5' },
    { id: 'banteng', name: 'Banteng', c1: '#3b82f6', c2: '#0e1f46', c3: '#f2f2f5' },
    { id: 'harimau', name: 'Harimau', c1: '#f59e0b', c2: '#1f1400', c3: '#1f1400' },
    { id: 'naga', name: 'Naga', c1: '#22c55e', c2: '#06260f', c3: '#f2f2f5' },
    { id: 'petir', name: 'Petir', c1: '#facc15', c2: '#1d2433', c3: '#1d2433' },
    { id: 'badai', name: 'Badai', c1: '#a855f7', c2: '#f2f2f5', c3: '#f2f2f5' }
  ]
  const SKIN = ['#f1c9a0', '#d9a273', '#a9724a', '#7a4b2d', '#f6d7b8']
  const HAIR = ['#17120d', '#3a2615', '#6b3f1d', '#d8b45a', '#222']
  const LV = {
    mudah: { spd: .8, think: .16, gk: .55, acc: .35, jump: .3, aggr: .55, shootD: 360 },
    sedang: { spd: .92, think: .1, gk: .8, acc: .62, jump: .55, aggr: .8, shootD: 450 },
    susah: { spd: 1.03, think: .05, gk: .96, acc: .88, jump: .85, aggr: 1, shootD: 540 }
  }
  const SPEED = 330, JUMP = 720, CHARGE = .55, ZMAX = 170, ZGOAL = 96

  // ======================================================= PERTANDINGAN =======================================================
  function mkPlayer(team, k, gk) {
    return { team, k, gk, x: 0, z: 0, lz: 0, h: 0, vx: 0, vh: 0, face: team ? -1 : 1, phase: 0, kt: -1, kch: 0, kHit: false, chg: 0, cd: 0, dir: 0, cel: 0, dive: 0,
      skin: pick(SKIN), hair: pick(HAIR), ai: { t: 0, tx: 0, plan: null, jump: false }, j: null, sp: SPEED }
  }
  function create(o) {
    const g = {
      kind: 'match', teams: o.teams, human: o.human || [false, false], lv: LV[o.level] || LV.sedang, T: o.secs || 90, theme: o.theme || 'siang',
      on: o.on || (() => {}), t: 0, acc: 0, ts: 1, phase: 'ready', pt: 0, clock: 0, half: 0, score: [0, 0], last: null, lastKick: 0, stall: 0,
      ball: { x: 640, y: GY - BR, z: 0, vz: 0, vx: 0, vy: 0, ang: 0, sp: 0 }, P: [], field: [[], []], gk: [], act: [null, null], swCd: [0, 0], chaser: [null, null],
      ctrl: [{ dir: 0, jb: 0, kick: false, was: false }, { dir: 0, jb: 0, kick: false, was: false }], rolesT: 0, rip: [0, 0], excite: 0, cdn: 0, sfxCd: {}
    }
    for (let t = 0; t < 2; t++) {
      const a = mkPlayer(t, 0, false), b = mkPlayer(t, 1, false), k = mkPlayer(t, 2, true)
      g.field[t] = [a, b]; g.gk[t] = k; g.P.push(a, b, k); g.act[t] = a; g.chaser[t] = a
    }
    kickoff(g, o.first === 1 ? 1 : 0, true)
    return g
  }
  const emit = (g, n, d) => { try { g.on(n, d) } catch (e) {} }
  function kickoff(g, team, quiet) {
    g.phase = 'ready'; g.pt = 0; g.stall = 0
    Object.assign(g.ball, { x: 640, y: GY - BR, z: 0, vz: 0, vx: 0, vy: 0 })
    for (let t = 0; t < 2; t++) {
      const s = t ? -1 : 1, kick = t === team
      const [a, b] = g.field[t], k = g.gk[t]
      a.x = 640 - s * (kick ? 42 : 150); b.x = 640 - s * (kick ? 300 : 360); k.x = t ? W - GL - 62 : GL + 62
      a.lz = a.z = -42; b.lz = b.z = 58; k.lz = k.z = 0
      for (const p of [a, b, k]) { p.h = p.vx = p.vh = 0; p.kt = -1; p.chg = 0; p.cd = 0; p.cel = 0; p.dive = 0; p.face = s; p.dir = 0; p.ai.t = 0; p.ai.jump = false }
      g.act[t] = a; g.chaser[t] = a
    }
    for (const p of g.P) pose(p)
    if (!quiet) emit(g, 'ready', { team })
  }

  // ------- pose: sendi badan untuk gambar sekaligus tumbukan (kaki yang terlihat = kaki yang menendang) -------
  function pose(p) {
    const f = p.face, hipY = GY - p.h - 44, air = p.h > 6, a = [.06, -.06], k = [.08, .08]
    if (air) { a[0] = .55; a[1] = -.35; k[0] = .95; k[1] = .6 } else if (Math.abs(p.vx) > 25) {
      for (let i = 0; i < 2; i++) { const s = p.phase + i * Math.PI; a[i] = .95 * Math.sin(s); k[i] = .15 + .95 * Math.max(0, Math.cos(s)) }
    }
    if (p.chg > 0 && p.kt < 0) { const c = Math.min(1, p.chg / CHARGE); a[0] = lerp(a[0], -.95, c); k[0] = lerp(k[0], .6, c) }
    if (p.kt >= 0) {
      const t = p.kt, u = clamp(t / .09, 0, 1), e = 1 - (1 - u) * (1 - u)
      let ang = lerp(-.95, 1.15, e), kn = lerp(.7, .08, e)
      if (t > .13) { const v = clamp((t - .13) / .15, 0, 1); ang = lerp(1.15, a[0], v); kn = lerp(.08, k[0], v) }
      a[0] = ang; k[0] = kn
    }
    const lean = clamp(p.vx / SPEED, -1, 1) * .2 + (p.dive ? p.dive * .5 : 0)
    const hx = p.x, shx = hx + lean * 14, shy = GY - p.h - 74
    const j = p.j || (p.j = {})
    j.hip = [hx, hipY]; j.sh = [shx, shy]; j.head = [shx + lean * 6 + f * 1.5, shy - 19]; j.knee = []; j.foot = []; j.hand = []; j.elbow = []
    for (let i = 0; i < 2; i++) {
      const kx = hx + f * 22 * Math.sin(a[i]), ky = hipY + 22 * Math.cos(a[i])
      j.knee.push([kx, ky]); j.foot.push([kx + f * 22 * Math.sin(a[i] - k[i]), ky + 22 * Math.cos(a[i] - k[i])])
    }
    // lengan: berayun berlawanan kaki; terangkat saat merayakan / kiper melompat
    const up = p.cel > 0 || (p.gk && (p.h > 8 || p.dive))
    for (let i = 0; i < 2; i++) {
      let ang = -a[i] * .8 + (i ? -.2 : .2), bend = .35
      if (up) { ang = i ? 2.5 + Math.sin(p.phase * 2 + i) * .15 : 2.9 + Math.sin(p.phase * 2) * .15; bend = .15 }
      else if (p.kt >= 0 && i === 1) { ang = .9; bend = .3 }
      const ex = shx + f * 14 * Math.sin(ang), ey = shy + 3 - 14 * Math.cos(ang) * -1
      const ey2 = shy + 3 + 14 * Math.cos(ang)
      j.elbow.push([ex, ey2]); j.hand.push([ex + f * 14 * Math.sin(ang - bend), ey2 + 14 * Math.cos(ang - bend)])
    }
    return j
  }

  // ------- tendangan -------
  function startKick(g, p, ch) {
    if (p.kt >= 0 || p.cd > 0) return false
    p.kt = 0; p.kch = clamp(ch, .12, 1); p.kHit = false; p.chg = 0; p.cd = .34
    emit(g, 'swing', { p, ch: p.kch }); return true
  }
  function strike(g, p, foot) {
    const b = g.ball, ch = p.kch, air = p.h > 8
    let ang = lerp(.1, .62, ch)
    if (b.y < GY - 70) ang -= .32
    if (air) ang -= .12
    const sp = lerp(500, 960, ch)
    b.vx = p.face * Math.cos(ang) * sp + p.vx * .3; b.vy = -Math.sin(ang) * sp - (p.vh > 0 && air ? 0 : 0)
    b.vz = -b.z * 1.3 + rnd(-1, 1) * (30 + 130 * ch)
    g.last = p; g.lastKick = g.t; p.kHit = true
    emit(g, 'kick', { p, ch, x: foot[0], y: foot[1], sp })
  }

  // ------- tumbukan bola dengan lingkaran -------
  function bump(g, p, cx, cy, r, vx, vy, e, kind) {
    const b = g.ball, dx = b.x - cx, dy = b.y - cy, m = BR + r, d2 = dx * dx + dy * dy
    if (d2 >= m * m) return false
    const d = Math.sqrt(d2) || .001, nx = dx / d, ny = dy / d
    b.x = cx + nx * m; b.y = cy + ny * m
    const vn = (b.vx - vx) * nx + (b.vy - vy) * ny
    if (vn < 0) {
      const jj = -(1 + e) * vn; b.vx += nx * jj; b.vy += ny * jj
      if (kind === 'h' && p.h > 8) { b.vx += (p.team ? -1 : 1) * 190; b.vy -= 70 } // sundulan selalu mengarah ke gawang lawan
      g.last = p; b.vz += rnd(-1, 1) * Math.min(60, -vn * .12)
      if (-vn > 90 && g.t - (g.sfxCd[kind] || 0) > .09) { g.sfxCd[kind] = g.t; emit(g, kind === 'h' ? 'head' : kind === 'g' ? 'save' : 'touch', { p, v: -vn, x: cx + nx * r, y: cy + ny * r }) }
    }
    return true
  }
  function ballVsRect(g, x0, x1, y1) {
    const b = g.ball, cx = clamp(b.x, x0, x1), cy = Math.min(b.y, y1), dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy
    if (d2 >= BR * BR) return
    let nx, ny, pen
    if (d2 > 0) { const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = BR - d } else { nx = 0; ny = 1; pen = y1 - b.y + BR }
    b.x += nx * pen; b.y += ny * pen
    const vn = b.vx * nx + b.vy * ny
    if (vn < 0) {
      b.vx -= 1.55 * vn * nx; b.vy -= 1.55 * vn * ny
      if (-vn > 140) emit(g, 'post', { v: -vn, x: b.x - nx * BR, y: b.y - ny * BR })
    }
  }

  // ------- AI -------
  function roles(g) {
    for (let t = 0; t < 2; t++) {
      const [a, b] = g.field[t], b0 = g.ball, da = Math.abs(a.x - b0.x), db = Math.abs(b.x - b0.x), cur = g.chaser[t]
      const best = da < db ? a : b, other = best === a ? b : a
      if (best !== cur && Math.abs(Math.abs(cur.x - b0.x) - Math.abs(best.x - b0.x)) > 45) g.chaser[t] = best
      void other
      if (g.human[t] && g.swCd[t] <= 0) {
        const c = g.act[t], o = c === a ? b : a
        if (c.chg <= 0 && c.kt < 0 && Math.abs(o.x - b0.x) < Math.abs(c.x - b0.x) - 70) { g.act[t] = o; g.swCd[t] = .45; emit(g, 'switch', { t }) }
      }
    }
  }
  function think(g, p) {
    const L = g.lv, b = g.ball, t = p.team, att = t ? -1 : 1, ownX = t ? W - GL : GL, oppX = t ? GL : W - GL, a = p.ai
    a.t = L.think * rnd(.6, 1.4); a.plan = null
    const bx = b.x + b.vx * .1
    if (p.gk) {
      const bd = (b.x - ownX) * att
      let tx = ownX + att * (58 + clamp(bd, 0, 900) * .09)
      const ahead = (b.x - p.x) * att
      if (bd < 270 && Math.abs(b.vx) < 280 && b.y > GY - 70) tx = ahead > 14 ? b.x - att * 14 : p.x // bola pelan di depan kiper: keluar menyapu; bola di belakang kiper: jangan mendorongnya ke gawang
      const toward = b.vx * att < -140
      if (toward) {
        const tt = (p.x - b.x) / b.vx
        if (tt > 0 && tt < 1.3) {
          const py = b.y + b.vy * tt + .5 * GB * tt * tt
          tx = span(p.x, ownX + att * 20, ownX + att * 270)
          if (py < GY - 46 && py > BAR - 30 && tt < .5 && Math.random() < L.gk) a.jump = true
          if (py > GY - 46 && Math.abs(b.vy) < 500) tx = span(ownX + att * 46, ownX + att * 30, ownX + att * 270)
        }
      }
      a.tx = span(tx, ownX + att * 20, ownX + att * 270); a.t = L.think * .45; a.plan = { gk: true }; return
    }
    if (g.human[t] && g.act[t] === p) return
    if (g.chaser[t] === p) {
      const wrong = (p.x - bx) * att > -16
      a.tx = wrong ? bx - att * 76 : bx - att * 30
      const near = Math.abs(p.x - b.x) < 80
      if (wrong && Math.abs(p.x - b.x) < 120 && b.y > GY - 40 && p.h <= 0 && Math.random() < .55 + .4 * L.aggr) a.jump = true // melompati bola, jangan mendorongnya ke gawang sendiri
      if (b.y < GY - 72 && Math.abs(bx - p.x) < 80 && Math.random() < L.jump) a.jump = true
      const d = Math.abs(oppX - p.x)
      let near2 = false
      for (const q of g.field[1 - t]) if (Math.abs(q.x - p.x) < 100) near2 = true
      if (d < L.shootD && Math.random() < .35 + .4 * L.aggr) a.plan = { ch: clamp(d / 760, .5, 1) * rnd(.8, 1) }
      else if (near2 && Math.random() < .5) a.plan = { ch: rnd(.4, .6) }
    } else {
      const own = (b.x - ownX) * att
      a.tx = own > 640 ? oppX - att * rnd(260, 360) : ownX + att * (200 + own * .32)
      if (Math.abs(p.x - b.x) < 120 && Math.random() < .3) a.tx = b.x - att * 40
    }
    a.tx = clamp(a.tx, GL + 20, W - GL - 20)
  }
  function act(g, p, dt) {
    const a = p.ai, b = g.ball, L = g.lv
    const dx = a.tx - p.x; p.dir = Math.abs(dx) < (p.gk ? 6 : 12) ? 0 : Math.sign(dx)
    p.sp = SPEED * (p.gk ? 1.04 : L.spd)
    if (a.jump && p.h <= 0) { p.vh = JUMP * (p.gk ? 1.04 : 1); a.jump = false; emit(g, 'jump', { p }) } else if (p.h > 0) a.jump = false
    if (p.gk && p.h > 0) { p.dive = Math.sign(b.x - p.x) || p.face }
    if (p.kt >= 0 || p.cd > 0) return
    const att = p.team ? -1 : 1, rx = (b.x - p.x) * p.face, ry = b.y - (GY - p.h - 20)
    if (p.face === att && rx > 4 && rx < 62 && Math.abs(ry) < 44) {
      if (p.gk) { if (Math.random() < .75) startKick(g, p, rnd(.7, .95)) }
      else if (a.plan && g.chaser[p.team] === p) {
        let ch = a.plan.ch
        if (Math.random() > L.acc) ch *= rnd(.4, 1.15)
        startKick(g, p, ch)
      }
    }
  }

  // ------- satu langkah tetap (1/120 dtk) -------
  function step(g, dt) {
    const b = g.ball
    g.t += dt
    for (let t = 0; t < 2; t++) { g.rip[t] = Math.max(0, g.rip[t] - dt * 1.6); g.swCd[t] = Math.max(0, g.swCd[t] - dt) }
    g.excite = Math.max(0, g.excite - dt * .25)
    const playing = g.phase === 'play'
    if (g.phase === 'ready') { g.pt += dt; if (g.pt >= 1.35) { g.phase = 'play'; g.pt = 0; emit(g, 'whistle', { kind: 'start' }) } }
    if (g.phase === 'goal') {
      g.pt += dt; g.ts = g.pt < .9 ? lerp(.32, 1, g.pt / .9) : 1
      if (g.pt > 2.9) { if (g.clock >= g.T) finish(g); else if (g.clock >= g.T / 2 && !g.half) halfTime(g); else kickoff(g, 1 - g.last_scorer) }
    } else g.ts = 1
    if (g.phase === 'half') { g.pt += dt; if (g.pt > 2.6) { g.half = 1; kickoff(g, 1) } }
    if (playing) {
      g.clock += dt
      if (g.clock >= g.T) finish(g)
      else if (g.clock >= g.T / 2 && !g.half) halfTime(g)
      g.rolesT -= dt; if (g.rolesT <= 0) { g.rolesT = .22; roles(g) }
    }
    // ----- pemain -----
    for (const p of g.P) {
      p.cd = Math.max(0, p.cd - dt); p.cel = Math.max(0, p.cel - dt)
      if (p.kt >= 0) { p.kt += dt; if (p.kt > .3) p.kt = -1 }
      let dir = 0, jumpReq = false, spd = p.sp || SPEED
      const hum = g.human[p.team] && g.act[p.team] === p
      if (playing) {
        if (hum) {
          const c = g.ctrl[p.team]; dir = c.dir; spd = SPEED; p.sp = SPEED
          if (c.jb > 0) { jumpReq = true; c.jb -= dt }
          if (c.kick && p.kt < 0) p.chg = Math.min(CHARGE, p.chg + dt)
          if (!c.kick && c.was && p.chg > 0) startKick(g, p, p.chg / CHARGE) || (p.chg = 0)
          c.was = c.kick
        } else {
          p.ai.t -= dt; if (p.ai.t <= 0) think(g, p)
          act(g, p, dt); dir = p.dir
          if (p.ai.jump && p.h <= 0) { jumpReq = true; p.ai.jump = false }
        }
        if (!hum) { p.chg = 0 }
      } else { p.chg = 0 }
      if (!playing && g.phase !== 'ready') dir = 0
      if (jumpReq && p.h <= 0) { p.vh = JUMP; if (hum) g.ctrl[p.team].jb = 0; emit(g, 'jump', { p }) }
      if (p.chg > 0 && hum) { /* tetap berdiri saat mengisi tenaga: sedikit melambat */ spd *= .82 }
      const grounded = p.h <= 0
      const tv = dir * spd, k = grounded ? 16 : 5
      p.vx += (tv - p.vx) * Math.min(1, k * dt)
      if (p.gk && p.h > 0 && p.dive) p.vx += p.dive * 260 * dt
      p.x += p.vx * dt
      p.vh -= GP * dt; p.h += p.vh * dt
      if (p.h <= 0) { if (p.vh < -380 && !p.landed) emit(g, 'land', { p, v: -p.vh }); p.h = 0; p.vh = 0; p.dive = 0; p.landed = true } else p.landed = false
      const lo = p.gk ? (p.team ? W - GL - 280 : GL + 16) : GL + 16, hi = p.gk ? (p.team ? W - GL - 16 : GL + 280) : W - GL - 16
      p.x = clamp(p.x, lo, hi)
      if (p.kt >= 0) { /* arah badan dikunci selama menendang */ } else if (dir) p.face = dir
      else if (playing && Math.abs(b.x - p.x) < 300) p.face = Math.sign(b.x - p.x) || p.face
      if (grounded && Math.abs(p.vx) > 25) p.phase += Math.abs(p.vx) * dt * .036
      else if (!grounded) p.phase += dt * 4
      if (p.cel > 0 && grounded && Math.random() < .02) p.vh = 380
      // jalur (z): dekat bola -> sejajar bola, jauh -> kembali ke jalur masing-masing
      {
        const dxb = Math.abs(p.x - b.x), bz = b.z
        let tz
        if (p.gk) tz = clamp(bz * .55, -64, 64)
        else if (hum) tz = dxb < 300 ? bz : p.lz + (bz - p.lz) * .35
        else if (g.chaser[p.team] === p || dxb < 120) tz = bz
        else tz = p.lz + (bz - p.lz) * clamp(1 - dxb / 560, 0, .8) * .65
        p.z += clamp(tz - p.z, -230 * dt, 230 * dt)
        if (g.phase === 'goal' || g.phase === 'end') p.z += (p.lz * 1.5 - p.z) * Math.min(1, 1.2 * dt)
      }
      pose(p)
    }
    // pemain saling dorong
    for (let i = 0; i < g.P.length; i++) for (let j = i + 1; j < g.P.length; j++) {
      const p = g.P[i], q = g.P[j], dx = q.x - p.x
      if (Math.abs(dx) < 26 && Math.abs(p.h - q.h) < 80 && Math.abs(p.z - q.z) < 60) { const push = (26 - Math.abs(dx)) * .5 * (dx >= 0 ? 1 : -1); p.x -= push; q.x += push; const m = (p.vx + q.vx) / 2; p.vx = lerp(p.vx, m, .2); q.vx = lerp(q.vx, m, .2) }
    }
    // tendangan (kaki yang sedang menyapu)
    for (const p of g.P) {
      if (p.kt >= .035 && p.kt <= .16 && !p.kHit) {
        const ft = p.j.foot[0], d = Math.hypot(b.x - ft[0], b.y - ft[1])
        if (d < BR + 9 + 9) strike(g, p, ft)
      }
    }
    // ----- bola -----
    b.vy += GB * dt; b.x += b.vx * dt; b.y += b.vy * dt
    const air = 1 - .12 * dt; b.vx *= air; b.vy *= air
    b.z += b.vz * dt; b.vz += -b.z * .5 * dt; b.vz *= 1 - (b.y >= GY - BR - 1 ? 2.2 : .5) * dt
    { const lim = (b.x < GL + 230 || b.x > W - GL - 230) ? ZGOAL : ZMAX; if (b.z > lim) { b.z = lim; b.vz = -Math.abs(b.vz) * .3 } else if (b.z < -lim) { b.z = -lim; b.vz = Math.abs(b.vz) * .3 } }
    if (b.y > GY - BR) {
      b.y = GY - BR
      if (b.vy > 110) { emit(g, 'bounce', { v: b.vy, x: b.x }); b.vy = -b.vy * .62; b.vx *= .97 } else b.vy = 0
    }
    if (b.y >= GY - BR - .01 && Math.abs(b.vy) < 1) { const fr = 250 * dt; b.vx = Math.abs(b.vx) <= fr ? 0 : b.vx - Math.sign(b.vx) * fr }
    if (b.y < -900) { b.y = -900; b.vy = Math.abs(b.vy) * .4 }
    if (b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx) * .15 }
    if (b.x > W - BR) { b.x = W - BR; b.vx = -Math.abs(b.vx) * .15 }
    if (b.x < GL || b.x > W - GL) { b.vx *= 1 - 5 * dt; b.vy *= 1 - 1.5 * dt }
    ballVsRect(g, 0, GL, BAR + 6); ballVsRect(g, W - GL, W, BAR + 6)
    for (const p of g.P) {
      const j = p.j
      bump(g, p, j.head[0], j.head[1], 14, p.vx, -p.vh, .55, 'h')
      bump(g, p, (j.sh[0] + j.hip[0]) / 2, (j.sh[1] + j.hip[1]) / 2, 12, p.vx, -p.vh, .5, 'b')
      bump(g, p, j.hip[0], j.hip[1] + 4, 11, p.vx, -p.vh, .5, 'b')
      for (let i = 0; i < 2; i++) {
        bump(g, p, j.knee[i][0], j.knee[i][1], 6.5, p.vx, -p.vh, .45, 'b')
        if (!(i === 0 && p.kt >= 0 && p.kt < .17 && !p.kHit)) bump(g, p, j.foot[i][0], j.foot[i][1], 8.5, p.vx, -p.vh, .4, 'f')
        if (p.gk && (p.h > 8 || p.dive)) bump(g, p, j.hand[i][0], j.hand[i][1], 12, p.vx, -p.vh, .3, 'g')
      }
    }
    b.ang += b.vx * dt / BR; b.sp = Math.hypot(b.vx, b.vy)
    const sp = b.sp; if (sp > 1300) { b.vx *= 1300 / sp; b.vy *= 1300 / sp }
    // ----- gol -----
    if (playing) {
      if ((b.x < GL - 4 && b.y > BAR + 8) || (b.x > W - GL + 4 && b.y > BAR + 8)) goal(g, b.x < GL ? 1 : 0)
      b.sp < 14 && b.y >= GY - BR - 1 ? (g.stall += dt) : (g.stall = 0)
      if (g.stall > 7) kickoff(g, Math.random() < .5 ? 0 : 1)
    }
    if (b.x < GL - 6 || b.x > W - GL + 6) { const s = b.x < GL ? 0 : 1; if (Math.hypot(b.vx, b.vy) > 120) g.rip[s] = 1 }
  }
  function goal(g, scorer) {
    g.score[scorer]++; g.phase = 'goal'; g.pt = 0; g.last_scorer = scorer; g.excite = 1; g.rip[scorer ? 0 : 1] = 1
    for (const p of g.P) { p.cel = p.team === scorer ? 2.6 : 0; p.dir = 0 }
    emit(g, 'goal', { team: scorer, by: g.last && g.last.team === scorer ? g.last : null, own: !!(g.last && g.last.team !== scorer) })
  }
  function halfTime(g) { g.phase = 'half'; g.pt = 0; emit(g, 'whistle', { kind: 'half' }); emit(g, 'half', {}) }
  function finish(g) { if (g.phase === 'end') return; g.phase = 'end'; g.pt = 0; g.clock = g.T; emit(g, 'whistle', { kind: 'end' }); emit(g, 'end', { score: g.score.slice() }) }

  function update(g, dt) {
    if (g.phase === 'end') { g.pt += dt; dt *= .5 }
    g.acc += Math.min(dt, .05) * g.ts
    let n = 0
    while (g.acc >= DT && n++ < 12) { step(g, DT); g.acc -= DT }
  }
  const minute = (g) => Math.min(90, Math.floor((g.clock / g.T) * 90))

  // ======================================================= ADU PENALTI =======================================================
  const GX0 = 340, GX1 = 940, GBAR = 170, GGND = 430
  const ZONES = [[440, 392], [640, 392], [840, 392], [440, 270], [640, 250], [840, 270]]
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
      if (s.human[sh]) { if (s.hold) s.pow = Math.min(1, s.pow + dt / .9) }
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

  const api = { ZMAX, ZGOAL, W, H, GY, GL, BR, BAR, GX0, GX1, GBAR, GGND, ZONES, TEAMS, LV, CHARGE, create, update, minute, pose, createPen, penUpdate, penShoot, penDive, shooter, kickoff }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.FBGame = api
})(typeof window !== 'undefined' ? window : globalThis)
