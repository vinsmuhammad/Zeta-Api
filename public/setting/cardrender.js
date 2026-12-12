// cardrender.js — renderer kartu yang dipakai BERSAMA oleh website (canvas browser) dan bot (@napi-rs/canvas).
// Hanya memakai API Canvas2D standar, jadi tampilan preview di web = hasil di WhatsApp.
// File ini ada dua salinan identik: email-api/public/setting/cardrender.js dan Bot/lib/cardrender.js (ubah satu, salin ke yang lain).

export const FONTS = [
  { id: 'archivo', label: 'Archivo Black', file: 'ArchivoBlack-Regular.ttf' },
  { id: 'poppins', label: 'Poppins Medium', file: 'Poppins-Medium.ttf' },
  { id: 'poppinsb', label: 'Poppins Bold', file: 'Poppins-Bold.ttf' },
  { id: 'anton', label: 'Anton (ramping)', file: 'Anton-Regular.ttf' },
  { id: 'fira', label: 'Fira Sans ExtraBold', file: 'FiraSans-ExtraBold.ttf' },
  { id: 'crimson', label: 'Crimson Bold (serif)', file: 'CrimsonText-Bold.ttf' },
  { id: 'comic', label: 'Comic Relief Bold', file: 'ComicRelief-Bold.ttf' },
  { id: 'mono', label: 'Anonymous Pro Bold (mono)', file: 'AnonymousPro-Bold.ttf' }
]
export const fontFamily = (id) => 'wf-' + (FONTS.some((f) => f.id === id) ? id : 'poppins')

export const LIMITS = { W: 1280, H: 640, maxBlocks: 40, maxImages: 6, maxImageBytes: 700 * 1024, maxName: 24, maxBio: 120, maxBadges: 6 }
export const PLACEHOLDERS = ['{name}', '{number}', '{group}', '{count}', '{date}']

const PI = Math.PI
const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const num = (v, d, a, b) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : d }
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d)
const str = (v, max, d = '') => (typeof v === 'string' ? [...v].slice(0, max).join('') : d)
const oneOf = (v, list, d) => (list.includes(v) ? v : d)

// font kartu tidak punya emoji / huruf non-latin → dibuang supaya tidak jadi kotak. Huruf "unik" dinormalkan dulu
export const cleanText = (t) => String(t ?? '').normalize('NFKC').replace(/[^ -ɏ‐-‧\s]/g, '').replace(/\s+/g, ' ').trim()

// ---------------------------------------------------------------- desain welcome / goodbye
export function defaultDesign(kind = 'welcome') {
  const goodbye = kind === 'goodbye'
  return {
    v: 1,
    bg: { type: 'gradient', c1: '#17181b', c2: '#030404', angle: 180, image: '', dim: 0 },
    blocks: [
      { id: 'sh1', type: 'rect', x: -60, y: 120, w: 760, h: 150, rot: -52, opacity: 0.35, fill: '#2a2b2e', fill2: '', shape: 'rect', skew: 0 },
      { id: 'sh2', type: 'rect', x: 820, y: 250, w: 640, h: 120, rot: 52, opacity: 0.25, fill: '#2a2b2e', fill2: '', shape: 'rect', skew: 0 },
      { id: 'av', type: 'avatar', x: 80, y: 160, w: 310, h: 310, rot: -5, shape: 'square', radius: 0, stroke: '#d4d4d9', strokeW: 5, shadow: true },
      { id: 'gp', type: 'group', x: 1060, y: 220, w: 170, h: 170, shape: 'circle', stroke: '#d4d4d9', strokeW: 4 },
      { id: 'ti', type: 'text', x: 430, y: 190, w: 600, h: 120, text: goodbye ? 'GOODBYE' : 'WELCOME', font: 'archivo', size: 104, color: '#ffffff', align: 'center', italic: true, shadow: true },
      { id: 'to', type: 'text', x: 430, y: 310, w: 600, h: 46, text: 'TO {group}', font: 'poppins', size: 30, color: '#ffffff', align: 'center', spacing: 8, upper: true },
      { id: 'ln', type: 'rect', x: 520, y: 372, w: 130, h: 7, fill: '#ffffff', fill2: '', shape: 'rect' },
      { id: 'tg', type: 'text', x: 430, y: 395, w: 600, h: 34, text: goodbye ? 'SEE YOU AGAIN!' : 'ENJOY YOUR STAY!', font: 'poppins', size: 22, color: '#7b7c82', align: 'center', spacing: 12, upper: true },
      { id: 'bar', type: 'rect', x: 380, y: 560, w: 900, h: 80, fill: '#0a0a0b', fill2: '', opacity: 0.92, shape: 'rect', stroke: '#d4d4d9', strokeW: 1 },
      { id: 'mb', type: 'text', x: 400, y: 575, w: 560, h: 50, text: 'MEMBER KE {count}', font: 'poppins', size: 28, color: '#e9e9ec', align: 'left', spacing: 10, upper: true }
    ].map(withDefaults)
  }
}

function withDefaults(b) {
  return { rot: 0, opacity: 1, ...b }
}

// validasi & rapikan desain (dipakai server saat simpan dan bot saat menerapkan). Tidak pernah melempar error.
export function sanitizeDesign(d, kind = 'welcome') {
  d = d && typeof d === 'object' ? d : {}
  const bg0 = d.bg && typeof d.bg === 'object' ? d.bg : {}
  const bg = {
    type: oneOf(bg0.type, ['solid', 'gradient', 'image'], 'gradient'),
    c1: hex(bg0.c1, '#17181b'), c2: hex(bg0.c2, '#030404'), angle: num(bg0.angle, 180, 0, 360),
    image: /^img\d{1,3}$/.test(bg0.image) ? bg0.image : '', dim: num(bg0.dim, 0, 0, 0.9)
  }
  const used = new Set()
  const blocks = []
  for (const [i, b] of (Array.isArray(d.blocks) ? d.blocks : []).slice(0, LIMITS.maxBlocks).entries()) {
    if (!b || typeof b !== 'object') continue
    const type = oneOf(b.type, ['rect', 'text', 'image', 'avatar', 'group'], null)
    if (!type) continue
    let id = /^[a-z0-9_-]{1,16}$/i.test(b.id) ? b.id : 'b' + i
    while (used.has(id)) id += 'x'
    id = id.slice(0, 20); used.add(id)
    const o = {
      id, type,
      x: num(b.x, 0, -2560, 3840), y: num(b.y, 0, -1280, 1920),
      w: num(b.w, 100, 4, 3000), h: num(b.h, 100, 4, 3000),
      rot: num(b.rot, 0, -360, 360), opacity: num(b.opacity, 1, 0, 1)
    }
    if (type === 'rect') Object.assign(o, {
      fill: hex(b.fill, '#2a2b2e'), fill2: b.fill2 ? hex(b.fill2, '') : '', angle: num(b.angle, 90, 0, 360),
      shape: oneOf(b.shape, ['rect', 'rounded', 'circle'], 'rect'), radius: num(b.radius, 0, 0, 1000), skew: num(b.skew, 0, -60, 60),
      stroke: hex(b.stroke, '#ffffff'), strokeW: num(b.strokeW, 0, 0, 40), shadow: !!b.shadow
    })
    if (type === 'text') Object.assign(o, {
      text: str(b.text, 200), font: FONTS.some((f) => f.id === b.font) ? b.font : 'poppins', size: num(b.size, 32, 8, 400),
      color: hex(b.color, '#ffffff'), align: oneOf(b.align, ['left', 'center', 'right'], 'center'), italic: !!b.italic,
      spacing: num(b.spacing, 0, 0, 80), upper: !!b.upper, wrap: !!b.wrap, lineH: num(b.lineH, 1.2, 0.8, 2.5),
      shadow: !!b.shadow, stroke: hex(b.stroke, '#000000'), strokeW: num(b.strokeW, 0, 0, 20)
    })
    if (type === 'image') {
      if (!/^img\d{1,3}$/.test(b.src)) continue
      Object.assign(o, { src: b.src, shape: oneOf(b.shape, ['rect', 'rounded', 'circle'], 'rect'), radius: num(b.radius, 0, 0, 1000), fit: oneOf(b.fit, ['cover', 'contain'], 'cover'), stroke: hex(b.stroke, '#ffffff'), strokeW: num(b.strokeW, 0, 0, 40), shadow: !!b.shadow })
    }
    if (type === 'avatar' || type === 'group') Object.assign(o, {
      shape: oneOf(b.shape, ['circle', 'square', 'rounded'], 'circle'), radius: num(b.radius, 40, 0, 1000),
      stroke: hex(b.stroke, '#d4d4d9'), strokeW: num(b.strokeW, 0, 0, 40), shadow: !!b.shadow
    })
    blocks.push(o)
  }
  return { v: 1, bg, blocks }
}

// semua id gambar upload yang dipakai desain
export const designImages = (d) => [...new Set([d.bg?.image, ...(d.blocks || []).map((b) => b.src)].filter(Boolean))]

export function fillTemplate(t, data) {
  const map = { name: data.name, number: data.number, group: data.group, count: data.count, date: data.date }
  return String(t ?? '').replace(/\{(name|number|group|count|date)\}/gi, (_, k) => String(map[k.toLowerCase()] ?? ''))
}

// ---------------------------------------------------------------- helper gambar
function cover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height)
  const dw = img.width * s, dh = img.height * s
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}
function contain(ctx, img, x, y, w, h) {
  const s = Math.min(w / img.width, h / img.height)
  const dw = img.width * s, dh = img.height * s
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}
function roundPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2)
  ctx.beginPath(); ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
// bentuk berpusat di (0,0)
function shapePath(ctx, shape, w, h, radius) {
  if (shape === 'circle') { ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, PI * 2) }
  else if (shape === 'rounded') roundPath(ctx, -w / 2, -h / 2, w, h, radius)
  else { ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h) }
}
const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath() }
const circle = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2) }

function personIcon(ctx, cx, cy, r, color) {
  ctx.fillStyle = color
  ctx.beginPath(); ctx.arc(cx, cy - r * 0.42, r * 0.36, 0, PI * 2); ctx.fill()
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.78, r * 0.72, r * 0.62, 0, PI, 0); ctx.fill()
}
function groupIcon(ctx, cx, cy, r, color) {
  personIcon(ctx, cx - r * 0.62, cy + r * 0.12, r * 0.62, color)
  personIcon(ctx, cx + r * 0.62, cy + r * 0.12, r * 0.62, color)
  personIcon(ctx, cx, cy + r * 0.05, r * 0.78, color)
}

// gradasi bergaya CSS: 0 = ke atas, 90 = ke kanan, 180 = ke bawah
function linear(ctx, x, y, w, h, angle, c1, c2) {
  const a = angle * PI / 180, dx = Math.sin(a), dy = -Math.cos(a)
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2
  const g = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half)
  g.addColorStop(0, c1); g.addColorStop(1, c2)
  return g
}

// ---------------------------------------------------------------- teks
function lineWidth(ctx, s, spacing) {
  if (!spacing) return ctx.measureText(s).width
  return [...s].reduce((w, c) => w + ctx.measureText(c).width + spacing, -spacing)
}
function wrapLines(ctx, text, maxW, spacing) {
  const lines = []
  for (const para of text.split('\n')) {
    let cur = ''
    for (const word of para.split(' ')) {
      const next = cur ? cur + ' ' + word : word
      if (!cur || lineWidth(ctx, next, spacing) <= maxW) cur = next
      else { lines.push(cur); cur = word }
    }
    lines.push(cur)
  }
  return lines
}
function drawText(ctx, b, data) {
  let text = cleanText(fillTemplate(b.text, data))
  if (b.upper) text = text.toUpperCase()
  if (!text) return
  const fam = fontFamily(b.font)
  let size = b.size, lines = [text]
  for (let i = 0; i < 16; i++) {
    ctx.font = `${size}px "${fam}", sans-serif`
    lines = b.wrap ? wrapLines(ctx, text, b.w, b.spacing) : [text]
    const widest = Math.max(...lines.map((l) => lineWidth(ctx, l, b.spacing)))
    const height = lines.length * size * b.lineH
    if (size <= 8 || (widest <= b.w && (!b.wrap || height <= b.h * 1.1))) break
    size = Math.max(8, Math.floor(size * 0.92))
  }
  ctx.font = `${size}px "${fam}", sans-serif`
  ctx.fillStyle = b.color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  if (b.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = size * 0.2; ctx.shadowOffsetY = size * 0.05 }
  const lh = size * b.lineH
  const top = -(lines.length * lh) / 2
  lines.forEach((line, i) => {
    const w = lineWidth(ctx, line, b.spacing)
    const x = b.align === 'left' ? -b.w / 2 : b.align === 'right' ? b.w / 2 - w : -w / 2
    const y = top + i * lh + lh / 2 + size * 0.35
    ctx.save(); ctx.translate(x, y)
    if (b.italic) ctx.transform(1, 0, -0.2, 1, 0, 0)
    const put = (fn) => { if (!b.spacing) fn(line, 0, 0); else { let px = 0; for (const c of line) { fn(c, px, 0); px += ctx.measureText(c).width + b.spacing } } }
    if (b.strokeW > 0) { ctx.lineWidth = b.strokeW; ctx.strokeStyle = b.stroke; ctx.lineJoin = 'round'; put((t, px, py) => ctx.strokeText(t, px, py)) }
    put((t, px, py) => ctx.fillText(t, px, py))
    ctx.restore()
  })
}

// ---------------------------------------------------------------- render desain
/**
 * env  : { createCanvas(w,h), image(id) -> Promise<img|null> }   (image = gambar upload desain)
 * data : { name, number, group, count, date, avatar: img|null, groupPic: img|null }
 */
export async function renderDesign(env, design, data, { scale = 1 } = {}) {
  const { W, H } = LIMITS
  const canvas = env.createCanvas(Math.round(W * scale), Math.round(H * scale))
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  const bg = design.bg
  if (bg.type === 'image' && bg.image) {
    ctx.fillStyle = bg.c1; ctx.fillRect(0, 0, W, H)
    const im = await env.image(bg.image)
    if (im) cover(ctx, im, 0, 0, W, H)
    if (bg.dim) { ctx.fillStyle = `rgba(0,0,0,${bg.dim})`; ctx.fillRect(0, 0, W, H) }
  } else {
    ctx.fillStyle = bg.type === 'solid' ? bg.c1 : linear(ctx, 0, 0, W, H, bg.angle, bg.c1, bg.c2)
    ctx.fillRect(0, 0, W, H)
  }
  for (const b of design.blocks) {
    ctx.save()
    ctx.globalAlpha = b.opacity
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.rotate(b.rot * PI / 180)
    try { await drawBlock(ctx, b, env, data) } catch (e) { /* satu blok gagal tidak boleh menggagalkan kartu */ }
    ctx.restore()
  }
  return canvas
}

async function drawBlock(ctx, b, env, data) {
  if (b.type === 'text') return drawText(ctx, b, data)
  if (b.type === 'rect') {
    if (b.skew) ctx.transform(1, 0, Math.tan(b.skew * PI / 180), 1, 0, 0)
    shapePath(ctx, b.shape, b.w, b.h, b.radius)
    ctx.fillStyle = b.fill2 ? linear(ctx, -b.w / 2, -b.h / 2, b.w, b.h, b.angle, b.fill, b.fill2) : b.fill
    if (b.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6 }
    ctx.fill(); ctx.shadowColor = 'transparent'
    if (b.strokeW) { ctx.lineWidth = b.strokeW; ctx.strokeStyle = b.stroke; ctx.stroke() }
    return
  }
  // image / avatar / group
  const img = b.type === 'image' ? await env.image(b.src) : b.type === 'avatar' ? data.avatar : data.groupPic
  shapePath(ctx, b.shape, b.w, b.h, b.radius)
  ctx.fillStyle = '#303135'
  if (b.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6 }
  ctx.fill(); ctx.shadowColor = 'transparent'
  ctx.save()
  shapePath(ctx, b.shape, b.w, b.h, b.radius); ctx.clip()
  if (img) (b.fit === 'contain' ? contain : cover)(ctx, img, -b.w / 2, -b.h / 2, b.w, b.h)
  else if (b.type === 'group') groupIcon(ctx, 0, -4, Math.min(b.w, b.h) * 0.3, '#7d7e84')
  else if (b.type === 'avatar') personIcon(ctx, 0, -b.h * 0.04, Math.min(b.w, b.h) * 0.31, '#7d7e84')
  ctx.restore()
  if (b.strokeW) { shapePath(ctx, b.shape, b.w, b.h, b.radius); ctx.lineWidth = b.strokeW; ctx.strokeStyle = b.stroke; ctx.stroke() }
}

// ---------------------------------------------------------------- kartu profil (.profile)
export const PROFILE = { W: 1280, H: 720, BANNER_H: 240, AV: { cx: 180, cy: 250, r: 112 }, BADGE_SLOTS: 6, BADGE_X: 52, BADGE_Y: 492 }
export const frameRect = () => { const { cx, cy, r } = PROFILE.AV, s = r * 2.56; return { x: cx - s / 2, y: cy - s / 2, w: s, h: s } }
export const badgeRect = (i) => ({ x: PROFILE.BADGE_X + 32 + i * 48 - 19, y: PROFILE.BADGE_Y + 28 - 19, w: 38, h: 38 })
export const maskNumber = (n) => (String(n).length > 7 ? `+${String(n).slice(0, 4)}••••${String(n).slice(-3)}` : '')

const F_TITLE = 'wf-archivo', F_MED = 'wf-poppins'

function fit(ctx, t, maxW) {
  if (ctx.measureText(t).width <= maxW) return t
  const c = [...t]
  while (c.length > 1 && ctx.measureText(c.join('') + '…').width > maxW) c.pop()
  return c.join('').trimEnd() + '…'
}
function ptext(ctx, s, x, y, { size = 24, font = F_MED, color = '#fff', maxW = 600, align = 'left', skew = 0, spacing = 0 } = {}) {
  ctx.save()
  ctx.font = `${size}px "${font}", sans-serif`
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  const chars = [...String(s)]
  if (spacing) {
    const total = chars.reduce((w, c) => w + ctx.measureText(c).width + spacing, -spacing)
    ctx.translate(align === 'right' ? x - total : x, y); ctx.transform(1, 0, skew, 1, 0, 0)
    let px = 0
    for (const c of chars) { ctx.fillText(c, px, 0); px += ctx.measureText(c).width + spacing }
  } else {
    const t = fit(ctx, String(s), maxW)
    ctx.translate(align === 'right' ? x - ctx.measureText(t).width : x, y); ctx.transform(1, 0, skew, 1, 0, 0)
    ctx.fillText(t, 0, 0)
  }
  ctx.restore()
}
const plabel = (ctx, s, x, y) => ptext(ctx, s, x, y, { size: 17, color: '#8d8e94', spacing: 3, skew: -0.2 })

function pwrap(ctx, s, maxW, maxLines) {
  const lines = ['']
  for (let word of s.split(' ')) {
    const cur = lines[lines.length - 1]
    const next = cur ? `${cur} ${word}` : word
    if (ctx.measureText(next).width <= maxW) { lines[lines.length - 1] = next; continue }
    if (cur) lines.push('')
    while (ctx.measureText(word).width > maxW) {
      let n = word.length
      while (n > 1 && ctx.measureText(word.slice(0, n)).width > maxW) n--
      lines[lines.length - 1] = word.slice(0, n); lines.push(''); word = word.slice(n)
    }
    lines[lines.length - 1] = word
  }
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fit(ctx, lines[maxLines - 1] + ' ………', maxW) }
  return lines
}
function panel(ctx, x, y, w, h) {
  ctx.save()
  roundPath(ctx, x, y, w, h, 14)
  ctx.fillStyle = 'rgba(10,10,11,0.82)'; ctx.fill()
  ctx.strokeStyle = 'rgba(212,212,217,0.22)'; ctx.lineWidth = 2; ctx.stroke()
  ctx.restore()
}
function pbackground(ctx) {
  const { W, H } = PROFILE
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#17181b'); g.addColorStop(1, '#030404')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#2a2b2e'
  ctx.globalAlpha = 0.35; poly(ctx, [[0, 520], [365, 0], [665, 0], [160, H], [0, H]]); ctx.fill()
  ctx.globalAlpha = 0.2; poly(ctx, [[760, 0], [1030, 0], [670, H], [400, H]]); ctx.fill()
  ctx.globalAlpha = 0.3; poly(ctx, [[W, 190], [W, H], [940, H]]); ctx.fill()
  ctx.globalAlpha = 0.6; ctx.fillStyle = '#8b8c90'
  for (let i = 0; i < 6; i++) { const x = 1075 + i * 34; poly(ctx, [[x + 24, 692], [x + 46, 692], [x + 24, H], [x + 2, H]]); ctx.fill() }
  ctx.globalAlpha = 1
}

/**
 * Gambar kartu profil 1280x720 ke ctx.
 * o: { user, avatar, banner, frame, badges:[img|null x6], skip:{banner,frame,badges:[bool]}, top: ctx2 }
 *   skip.* = bagian animasi yang TIDAK digambar (ditempel ffmpeg); banner yang di-skip dibiarkan transparan.
 *   top    = ctx lapisan atas (titik status) dipakai saat bingkai animasi, supaya titik tetap di atas bingkai.
 */
export function drawProfile(ctx, o) {
  const { W, H, BANNER_H, AV, BADGE_SLOTS } = PROFILE
  const user = o.user || {}
  const skip = o.skip || {}
  pbackground(ctx)

  // banner
  if (skip.banner) ctx.clearRect(0, 0, W, BANNER_H)
  else {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, BANNER_H)
    if (o.banner) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, BANNER_H); ctx.clip(); cover(ctx, o.banner, 0, 0, W, BANNER_H); ctx.restore() }
  }
  ctx.fillStyle = '#d4d4d9'; ctx.fillRect(0, BANNER_H, W, 4)

  // foto + bingkai
  const { cx, cy, r } = AV
  ctx.fillStyle = '#101113'; circle(ctx, cx, cy, r + 14); ctx.fill()
  ctx.strokeStyle = '#d4d4d9'; ctx.lineWidth = 4; circle(ctx, cx, cy, r + 5); ctx.stroke()
  const ir = r - 6
  ctx.save(); circle(ctx, cx, cy, ir); ctx.clip()
  ctx.fillStyle = '#303135'; ctx.fillRect(cx - ir, cy - ir, ir * 2, ir * 2)
  if (o.avatar) cover(ctx, o.avatar, cx - ir, cy - ir, ir * 2, ir * 2)
  else { ctx.fillStyle = '#7d7e84'; circle(ctx, cx, cy - 28, 38); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx, cy + 90, 76, 66, 0, PI, 0); ctx.fill() }
  ctx.restore()
  if (o.frame && !skip.frame) { const f = frameRect(); ctx.drawImage(o.frame, f.x, f.y, f.w, f.h) }
  const t = skip.frame && o.top ? o.top : ctx
  const dx = cx + r * 0.72, dy = cy + r * 0.72
  t.fillStyle = '#101113'; circle(t, dx, dy, 27); t.fill()
  t.fillStyle = user.Afk ? '#f0b232' : '#23a55a'; circle(t, dx, dy, 18); t.fill()

  if (user.Afk) {
    const msg = cleanText(user.AfkReason) || 'Sedang AFK'
    ctx.font = `22px "${F_MED}", sans-serif`
    const w = Math.min(300, ctx.measureText(msg).width + 44)
    panel(ctx, 320, 262, w, 52)
    ptext(ctx, msg, 342, 296, { size: 22, maxW: w - 44 })
  }

  const nick = (cleanText(user.nickname) || cleanText(user.nama) || 'Member').toUpperCase()
  ptext(ctx, nick, 52, 436, { size: 52, font: F_TITLE, maxW: 560, skew: -0.2 })
  const sub = [cleanText(user.nama), maskNumber(user.nomor)].filter(Boolean).join('  •  ')
  ptext(ctx, sub, 52, 474, { size: 22, color: '#b9b9bf', maxW: 560 })

  // baris badge
  panel(ctx, PROFILE.BADGE_X, PROFILE.BADGE_Y, BADGE_SLOTS * 48 + 16, 56)
  for (let i = 0; i < BADGE_SLOTS; i++) {
    const b = badgeRect(i), img = o.badges?.[i]
    if (img) { if (!skip.badges?.[i]) ctx.drawImage(img, b.x, b.y, b.w, b.h); continue }
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); circle(ctx, b.x + 19, b.y + 19, 16); ctx.stroke(); ctx.restore()
  }

  // bio
  panel(ctx, 52, 566, 570, 128)
  plabel(ctx, 'BIO', 74, 596)
  const bio = cleanText(user.bio)
  ctx.font = `22px "${F_MED}", sans-serif`
  pwrap(ctx, bio || 'Belum ada bio.', 526, 3).forEach((line, i) => ptext(ctx, line, 74, 628 + i * 27, { size: 22, color: bio ? '#ffffff' : '#7b7c82', maxW: 526 }))

  const X = 660, PW = 568
  panel(ctx, X, 272, PW, 112)
  plabel(ctx, 'SALDO', X + 28, 308)
  ptext(ctx, `Rp ${Number(user.saldo || 0).toLocaleString('id-ID')}`, X + 28, 360, { size: 40, font: F_TITLE, maxW: PW - 56, skew: -0.2 })

  const premium = user.premium && (!user.premiumUntil || user.premiumUntil > Date.now())
  const since = new Date(user.createdAt || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
  const cells = [['STATUS', premium ? 'Premium' : 'Free'], ['VERIFIKASI', user.verify ? 'Verified' : 'Belum'], ['BERGABUNG', since]]
  const cw = (PW - 24) / 3
  cells.forEach(([k, v], i) => {
    const x = X + i * (cw + 12)
    panel(ctx, x, 398, cw, 96)
    plabel(ctx, k, x + 16, 432)
    ptext(ctx, v, x + 16, 470, { size: 24, maxW: cw - 28 })
  })

  const level = user.level || 1, exp = user.exp || 0, need = level * 100
  const ratio = Math.max(0, Math.min(1, exp / need))
  panel(ctx, X, 508, PW, 170)
  ptext(ctx, `LEVEL ${level}`, X + 28, 570, { size: 40, font: F_TITLE, skew: -0.2 })
  ptext(ctx, `${exp.toLocaleString('id-ID')} / ${need.toLocaleString('id-ID')} EXP`, X + PW - 28, 568, { size: 22, color: '#b9b9bf', align: 'right' })
  const bx = X + 28, by = 596, bw = PW - 56, bh = 28
  const bar = (w) => poly(ctx, [[bx + 12, by], [bx + w, by], [bx + w - 12, by + bh], [bx, by + bh]])
  ctx.fillStyle = '#303135'; bar(bw); ctx.fill()
  if (ratio > 0) {
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0)
    g.addColorStop(0, '#8b8c90'); g.addColorStop(1, '#ffffff')
    ctx.fillStyle = g; bar(Math.max(24, bw * ratio)); ctx.fill()
  }
  ptext(ctx, `${Math.floor(ratio * 100)}% menuju level ${level + 1}`, bx, 656, { size: 20, color: '#7b7c82' })

  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4
  const [l, tt, rr, b] = [X - 10, 498, X + PW + 10, 688]
  ctx.beginPath()
  ctx.moveTo(l, tt + 40); ctx.lineTo(l, tt); ctx.lineTo(l + 40, tt)
  ctx.moveTo(rr - 40, b); ctx.lineTo(rr, b); ctx.lineTo(rr, b - 40)
  ctx.stroke()
  const sx = 1196, sy = 308
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(sx, sy - 24)
  ctx.quadraticCurveTo(sx + 2, sy - 2, sx + 24, sy); ctx.quadraticCurveTo(sx + 2, sy + 2, sx, sy + 24)
  ctx.quadraticCurveTo(sx - 2, sy + 2, sx - 24, sy); ctx.quadraticCurveTo(sx - 2, sy - 2, sx, sy - 24); ctx.fill()
}
