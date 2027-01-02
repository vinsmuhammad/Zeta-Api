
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

export const LIMITS = { W: 1280, H: 640, maxBlocks: 60, maxImages: 6, maxImageBytes: 700 * 1024, maxName: 24, maxBio: 120, maxBadges: 6 }
export const PLACEHOLDERS = ['{name}', '{number}', '{group}', '{count}', '{date}']

const PI = Math.PI

// Logo Z dari gambar menu (koordinat 0..1)
export const Z_POINTS = [[0, 0.139], [0.139, 0], [1, 0], [1, 0.202], [0.342, 0.801], [1, 0.801], [1, 0.861], [0.861, 1], [0, 1], [0, 0.801], [0.658, 0.202], [0, 0.202]]
export function zMark(ctx, x, y, size, { fill = '#ffffff', stroke = '', alpha = 1 } = {}) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath()
  Z_POINTS.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * size, y + py * size) : ctx.moveTo(x + px * size, y + py * size)))
  ctx.closePath()
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke() } else { ctx.fillStyle = fill; ctx.fill() }
  ctx.restore()
}
export function zBackground(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W, 0)
  g.addColorStop(0, '#0a0b0d'); g.addColorStop(1, '#1f2024')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const size = H * 0.95
  zMark(ctx, W - size * 0.95, H * 0.04, size, { stroke: '#d4d4d9', alpha: 0.12 })
  zMark(ctx, W - size * 1.12, -H * 0.08, size * 1.18, { stroke: '#d4d4d9', alpha: 0.06 })
}
const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const rgba = (h, a) => { const n = parseInt(String(h).slice(1), 16) || 0; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})` }
const num = (v, d, a, b) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : d }
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d)
const str = (v, max, d = '') => (typeof v === 'string' ? [...v].slice(0, max).join('') : d)
const oneOf = (v, list, d) => (list.includes(v) ? v : d)

export const cleanText = (t) => String(t ?? '').normalize('NFKC').replace(/[^ -ɏ‐-‧\s]/g, '').replace(/\s+/g, ' ').trim()

export const SHAPE_LIST = [
  ['rect', 'Kotak'], ['rounded', 'Tumpul'], ['circle', 'Bulat'], ['triangle', 'Segitiga'], ['rtriangle', 'Siku-siku'],
  ['diamond', 'Belah ketupat'], ['parallelogram', 'Jajar genjang'], ['trapezoid', 'Trapesium'], ['hexagon', 'Segi enam'],
  ['star', 'Kilau'], ['star5', 'Bintang'], ['tab', 'Panel miring'], ['corners', 'Siku sudut']
]
const SHAPE_PTS = {
  triangle: [[0.5, 0], [1, 1], [0, 1]], rtriangle: [[1, 0], [1, 1], [0, 1]], diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
  parallelogram: [[0.25, 0], [1, 0], [0.75, 1], [0, 1]], trapezoid: [[0.2, 0], [0.8, 0], [1, 1], [0, 1]],
  hexagon: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]],
  tab: [[0, 0], [0.3948, 0], [0.4466, 0.613], [1, 0.613], [1, 1], [0, 1]]
}
export function shapePoints(shape, b) {
  if (shape === 'poly') return b?.pts || null
  if (shape === 'star5') return Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.4 : 1, a = -PI / 2 + i * PI / 5; return [0.5 + Math.cos(a) * r / 2, 0.5 + Math.sin(a) * r / 2] })
  return SHAPE_PTS[shape] || null
}
const RECT_SHAPES = [...SHAPE_LIST.map((x) => x[0]), 'poly']
const PHOTO_SHAPES = ['circle', 'square', 'rounded', 'rect', 'diamond', 'hexagon', 'star5', 'triangle']
export const ICONS = [['group', 'Grup'], ['person', 'Orang'], ['heart', 'Hati'], ['star', 'Bintang']]

export const CARD_COLORS = {
  bgTop: '#0a0b0d', bgBottom: '#1f2024', shape: '#3a3c42', stripe: '#8b8c90', panel: '#0a0a0b', frame: '#d4d4d9', bracket: '#ffffff',
  photoBg: '#303135', placeholder: '#7d7e84', line: '#ffffff', title: '#ffffff', text: '#ffffff', subtext: '#b9b9bf', muted: '#7b7c82', member: '#e9e9ec'
}
const TITLE_CHAR_W = 187
export const CARD_TEXT = {
  welcome: { hello: 'SELAMAT DATANG', accent: '#22c55e', title: 'WELCOME', to: 'TO', tagline: 'ENJOY YOUR STAY!', member: 'MEMBER KE' },
  goodbye: { hello: 'SELAMAT TINGGAL', accent: '#ef4444', title: 'GOODBYE', to: 'TO', tagline: 'SEE YOU AGAIN!', member: 'MEMBER KE' }
}
export function defaultDesign(kind = 'welcome', opts = {}) {
  const k = kind === 'goodbye' ? 'goodbye' : 'welcome'
  // warna kartu welcome/bye tetap; cardColors di setting.js hanya untuk kartu lain
  const C = CARD_COLORS
  const T = { ...CARD_TEXT[k], ...(opts.text?.[k] && typeof opts.text[k] === 'object' ? opts.text[k] : {}) }
  const col = (n) => hex(C[n], CARD_COLORS[n])
  const z = (name, x, y, size, extra) => ({ type: 'rect', name, x, y, w: size, h: size, shape: 'poly', pts: Z_POINTS, ...extra })
  const echo = (name, x, y, size, opacity) => z(name, x, y, size, { fill: col('shape'), alpha: 0, stroke: col('frame'), strokeW: 1.5, opacity, locked: true })
  const line = (name, x, y, w, h, extra) => ({ type: 'rect', name, x, y, w, h, shape: 'rect', fill: col('line'), ...extra })
  const text = (name, x, y, w, size, value, extra) => ({ type: 'text', name, x, y, w, h: size * 1.3, text: value, font: 'poppins', size, color: col('text'), align: 'left', ...extra })
  // foto di kiri, teks di kanan (kebalikan dari gambar menu)
  const blocks = [
    echo('Garis Z luar', 700, 30, 600, 0.09),
    echo('Garis Z tengah', 750, 80, 500, 0.15),
    { type: 'rect', name: 'Cincin foto', x: 86, y: 130, w: 356, h: 356, shape: 'circle', fill: col('panel'), stroke: T.accent, strokeW: 8 },
    { type: 'avatar', name: 'Foto member', x: 104, y: 148, w: 320, h: 320, shape: 'circle', stroke: col('line'), strokeW: 5, shadow: true, lockRatio: true, userFrame: true },
    { type: 'group', name: 'Foto grup', x: 520, y: 428, w: 72, h: 72, shape: 'circle', stroke: col('frame'), strokeW: 2, lockRatio: true },
    z('Logo Z', 998, 56, 44, { fill: col('line') }),
    text('Brand', 816, 62, 400, 24, 'ZETA API', { color: col('subtext'), spacing: 8, align: 'right' }),
    text('Sapaan', 520, 132, 700, 30, T.hello, { color: T.accent, spacing: 6 }),
    text('Judul', 516, 172, 700, T.title.length > 9 ? 76 : 100, T.title, { font: 'poppinsb', color: col('title'), spacing: 4 }),
    text('Nama member', 520, 314, 680, 44, '{name}', { color: col('subtext') }),
    line('Garis aksen', 520, 396, 80, 7, { fill: T.accent }),
    text('Nama grup', 612, 428, 604, 32, `${T.to} {group}`, { font: 'poppinsb', color: col('text'), upper: true, spacing: 3 }),
    text('Tagline', 612, 472, 604, 22, T.tagline, { color: col('muted'), spacing: 5, upper: true }),
    line('Garis bawah', 64, 546, 1152, 2, { opacity: 0.18 }),
    { type: 'rect', name: 'Badge member', x: 64, y: 562, w: 286, h: 54, shape: 'rounded', radius: 27, fill: T.accent },
    { type: 'icon', name: 'Ikon member', icon: 'group', x: 88, y: 572, w: 32, h: 32, color: '#ffffff' },
    text('Member ke', 132, 574, 206, 22, `${T.member} {count}`, { font: 'poppinsb', color: '#ffffff', spacing: 3, upper: true })
  ]
  return {
    v: 2,
    bg: { type: 'gradient', c1: col('bgTop'), c2: col('bgBottom'), angle: 90, image: '', dim: 0 },
    blocks: blocks.map((b, i) => ({ rot: 0, opacity: 1, id: 'd' + (i + 1), ...b }))
  }
}

export const FRAME_SCALE = (2.56 * 112) / 212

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
    const type = oneOf(b.type, ['rect', 'text', 'image', 'avatar', 'group', 'icon'], null)
    if (!type) continue
    let id = /^[a-z0-9_-]{1,16}$/i.test(b.id) ? b.id : 'b' + i
    while (used.has(id)) id += 'x'
    id = id.slice(0, 20); used.add(id)
    const o = {
      id, type,
      x: num(b.x, 0, -2560, 3840), y: num(b.y, 0, -1280, 1920),
      w: num(b.w, 100, 1, 3000), h: num(b.h, 100, 1, 3000),
      rot: num(b.rot, 0, -360, 360), opacity: num(b.opacity, 1, 0, 1)
    }
    const nm = str(b.name, 24).replace(/[\u0000-\u001f]/g, '').trim()
    if (nm) o.name = nm
    if (b.locked) o.locked = true
    if (typeof b.grp === 'string' && /^[a-z0-9_-]{1,16}$/i.test(b.grp)) o.grp = b.grp
    if (b.hidden) o.hidden = true
    if (typeof b.lockRatio === 'boolean') o.lockRatio = b.lockRatio
    if (type === 'rect') {
      Object.assign(o, {
        fill: hex(b.fill, '#2a2b2e'), fill2: b.fill2 ? hex(b.fill2, '') : '', angle: num(b.angle, 90, 0, 360),
        shape: oneOf(b.shape, RECT_SHAPES, 'rect'), radius: num(b.radius, 0, 0, 1000), skew: num(b.skew, 0, -60, 60),
        stroke: hex(b.stroke, '#ffffff'), strokeW: num(b.strokeW, 0, 0, 40), shadow: !!b.shadow,
        alpha: num(b.alpha, 1, 0, 1), alpha2: num(b.alpha2, 1, 0, 1), stop: num(b.stop, 1, 0.01, 1)
      })
      if (o.shape === 'poly') {
        const pts = (Array.isArray(b.pts) ? b.pts : []).slice(0, 16).map((p) => (Array.isArray(p) ? [num(p[0], 0, -1, 2), num(p[1], 0, -1, 2)] : null)).filter(Boolean)
        if (pts.length >= 2) { o.pts = pts; if (b.open) o.open = true } else o.shape = 'rect'
      }
    }
    if (type === 'icon') Object.assign(o, { icon: oneOf(b.icon, ICONS.map((x) => x[0]), 'group'), color: hex(b.color, '#ffffff'), shadow: !!b.shadow })
    if (type === 'text') Object.assign(o, {
      text: str(b.text, 200), font: FONTS.some((f) => f.id === b.font) ? b.font : 'poppins', size: num(b.size, 32, 8, 400),
      color: hex(b.color, '#ffffff'), align: oneOf(b.align, ['left', 'center', 'right'], 'center'), italic: !!b.italic,
      spacing: num(b.spacing, 0, 0, 80), upper: !!b.upper, wrap: !!b.wrap, lineH: num(b.lineH, 1.2, 0.8, 2.5),
      shadow: !!b.shadow, stroke: hex(b.stroke, '#000000'), strokeW: num(b.strokeW, 0, 0, 20)
    })
    if (type === 'image') {
      if (!/^img\d{1,3}$/.test(b.src)) continue
      Object.assign(o, { src: b.src, shape: oneOf(b.shape, PHOTO_SHAPES, 'rect'), radius: num(b.radius, 0, 0, 1000), fit: oneOf(b.fit, ['cover', 'contain'], 'cover'), stroke: hex(b.stroke, '#ffffff'), strokeW: num(b.strokeW, 0, 0, 40), shadow: !!b.shadow })
    }
    if (type === 'avatar' || type === 'group') Object.assign(o, {
      shape: oneOf(b.shape, PHOTO_SHAPES, 'circle'), radius: num(b.radius, 40, 0, 1000),
      stroke: hex(b.stroke, '#d4d4d9'), strokeW: num(b.strokeW, 0, 0, 40), shadow: !!b.shadow
    })
    if (type === 'avatar' && o.shape === 'circle' && b.userFrame) o.userFrame = true
    blocks.push(o)
  }
  return { v: 2, bg, blocks }
}

export const designImages = (d) => [...new Set([d.bg?.image, ...(d.blocks || []).map((b) => b.src)].filter(Boolean))]

export function fillTemplate(t, data) {
  const map = { name: data.name, number: data.number, group: data.group, count: data.count, date: data.date }
  return String(t ?? '').replace(/\{(name|number|group|count|date)\}/gi, (_, k) => String(map[k.toLowerCase()] ?? ''))
}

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
function shapePath(ctx, shape, w, h, radius, b) {
  if (shape === 'circle') { ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, PI * 2) }
  else if (shape === 'rounded') roundPath(ctx, -w / 2, -h / 2, w, h, radius)
  else if (SHAPE_PTS[shape] || (shape === 'poly' && b?.pts)) {
    const pts = shape === 'poly' ? b.pts : SHAPE_PTS[shape]
    ctx.beginPath()
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(-w / 2 + px * w, -h / 2 + py * h) : ctx.moveTo(-w / 2 + px * w, -h / 2 + py * h)))
    if (!(shape === 'poly' && b.open)) ctx.closePath()
  } else if (shape === 'star') {
    const x = w / 2, y = h / 2, c = 0.08
    ctx.beginPath(); ctx.moveTo(0, -y); ctx.quadraticCurveTo(x * c, -y * c, x, 0); ctx.quadraticCurveTo(x * c, y * c, 0, y)
    ctx.quadraticCurveTo(-x * c, y * c, -x, 0); ctx.quadraticCurveTo(-x * c, -y * c, 0, -y); ctx.closePath()
  } else if (shape === 'star5') {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.4 : 1, a = -PI / 2 + i * PI / 5; const px = Math.cos(a) * r * w / 2, py = Math.sin(a) * r * h / 2; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py) }
    ctx.closePath()
  } else if (shape === 'corners') {
    const L = Math.min(radius || 40, w / 2, h / 2), x = w / 2, y = h / 2
    ctx.beginPath()
    ctx.moveTo(-x, -y + L); ctx.lineTo(-x, -y); ctx.lineTo(-x + L, -y)
    ctx.moveTo(x - L, -y); ctx.lineTo(x, -y); ctx.lineTo(x, -y + L)
    ctx.moveTo(x, y - L); ctx.lineTo(x, y); ctx.lineTo(x - L, y)
    ctx.moveTo(-x + L, y); ctx.lineTo(-x, y); ctx.lineTo(-x, y - L)
  } else { ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h) }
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

function heartIcon(ctx, r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, r * 0.9)
  ctx.bezierCurveTo(-r * 1.3, r * 0.1, -r * 0.9, -r * 0.9, 0, -r * 0.35); ctx.bezierCurveTo(r * 0.9, -r * 0.9, r * 1.3, r * 0.1, 0, r * 0.9); ctx.fill()
}
function starIcon(ctx, r, color) {
  ctx.fillStyle = color; ctx.beginPath()
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r, a = -PI / 2 + i * PI / 5; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) }
  ctx.closePath(); ctx.fill()
}

function linear(ctx, x, y, w, h, angle, c1, c2, stop = 1) {
  const a = angle * PI / 180, dx = Math.sin(a), dy = -Math.cos(a)
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2
  const g = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half)
  g.addColorStop(0, c1); g.addColorStop(Math.min(1, Math.max(0.001, stop)), c2)
  return g
}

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


export async function renderDesign(env, design, data, { scale = 1, layers = null } = {}) {
  const { W, H } = LIMITS
  const fresh = () => {
    const c = env.createCanvas(Math.round(W * scale), Math.round(H * scale)), x = c.getContext('2d')
    x.scale(scale, scale)
    return [c, x]
  }
  let [canvas, ctx] = fresh()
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
    if (b.hidden) continue
    ctx.save()
    ctx.globalAlpha = b.opacity
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.rotate(b.rot * PI / 180)
    try { await drawBlock(ctx, b, env, data) } catch (e) {   }
    const framed = b.type === 'avatar' && b.shape === 'circle' && b.userFrame
    const fw = b.w * FRAME_SCALE, fh = b.h * FRAME_SCALE
    if (framed && !layers && data.userFrame) ctx.drawImage(data.userFrame, -fw / 2, -fh / 2, fw, fh)
    ctx.restore()
    if (framed && layers) {
      layers.push({ canvas, slot: { cx: (b.x + b.w / 2) * scale, cy: (b.y + b.h / 2) * scale, w: fw * scale, h: fh * scale, rot: b.rot, opacity: b.opacity } })
      ;[canvas, ctx] = fresh()
    }
  }
  return canvas
}

async function drawBlock(ctx, b, env, data) {
  if (b.type === 'text') return drawText(ctx, b, data)
  if (b.type === 'icon') {
    const r = Math.min(b.w, b.h)
    if (b.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3 }
    if (b.icon === 'person') personIcon(ctx, 0, -r * 0.02, r * 0.5, b.color)
    else if (b.icon === 'heart') heartIcon(ctx, r * 0.5, b.color)
    else if (b.icon === 'star') starIcon(ctx, r * 0.5, b.color)
    else groupIcon(ctx, 0, 0, r * 0.45, b.color)
    return
  }
  if (b.type === 'rect') {
    if (b.skew) ctx.transform(1, 0, Math.tan(b.skew * PI / 180), 1, 0, 0)
    shapePath(ctx, b.shape, b.w, b.h, b.radius, b)
    const a1 = b.alpha ?? 1, a2 = b.alpha2 ?? 1
    const c1 = a1 < 1 ? rgba(b.fill, a1) : b.fill
    const open = b.shape === 'poly' && b.open
    if (!open && b.shape !== 'corners') {
      ctx.fillStyle = b.fill2 ? linear(ctx, -b.w / 2, -b.h / 2, b.w, b.h, b.angle, c1, rgba(b.fill2, a2), b.stop ?? 1) : c1
      if (b.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6 }
      ctx.fill(); ctx.shadowColor = 'transparent'
    }
    if (b.strokeW) { ctx.lineWidth = b.strokeW; ctx.strokeStyle = b.stroke; ctx.lineJoin = b.shape === 'corners' ? 'miter' : 'round'; ctx.lineCap = 'butt'; ctx.stroke() }
    return
  }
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

export const PROFILE = { W: 1280, H: 720, BANNER_H: 240, AV: { cx: 180, cy: 250, r: 112 }, BADGE_SLOTS: 6, BADGE_X: 924, BADGE_Y: 270 }
export const frameRect = () => { const { cx, cy, r } = PROFILE.AV, s = r * 2.56; return { x: cx - s / 2, y: cy - s / 2, w: s, h: s } }
export const badgeRect = (i) => ({ x: PROFILE.BADGE_X + 32 + i * 48 - 19, y: PROFILE.BADGE_Y + 28 - 19, w: 38, h: 38 })
export const maskNumber = (n) => (String(n).length > 7 ? `+${String(n).slice(0, 4)}••••${String(n).slice(-3)}` : '')

const F_TITLE = 'wf-poppinsb', F_MED = 'wf-poppins'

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
const plabel = (ctx, s, x, y) => ptext(ctx, s, x, y, { size: 16, color: '#8d8e94', spacing: 4 })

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
  roundPath(ctx, x, y, w, h, 10)
  ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.11)'; ctx.lineWidth = 1.5; ctx.stroke()
  ctx.restore()
}

// 1.000 ke atas disingkat (K / Jt / M / T), dipotong ke bawah
export function shortNumber(value) {
  const n = Number(value || 0)
  for (const [min, unit] of [[1e12, 'T'], [1e9, 'M'], [1e6, 'Jt'], [1e3, 'K']]) {
    if (n >= min) return `${(Math.floor(n / (min / 10)) / 10).toLocaleString('id-ID')} ${unit}`
  }
  return n.toLocaleString('id-ID')
}

export function drawProfile(ctx, o) {
  const { W, H, BANNER_H, AV, BADGE_SLOTS } = PROFILE
  const user = o.user || {}
  const skip = o.skip || {}
  zBackground(ctx, W, H)

  if (skip.banner) ctx.clearRect(0, 0, W, BANNER_H)
  else if (o.banner) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, BANNER_H); ctx.clip(); cover(ctx, o.banner, 0, 0, W, BANNER_H); ctx.restore() }
  else {
    // banner bawaan bertema menu
    ctx.fillStyle = '#141519'; ctx.fillRect(0, 0, W, BANNER_H)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, BANNER_H); ctx.clip()
    zMark(ctx, 900, -90, 400, { stroke: '#d4d4d9', alpha: 0.16 }); zMark(ctx, 850, -130, 480, { stroke: '#d4d4d9', alpha: 0.08 })
    zMark(ctx, 1040, 52, 136)
    ctx.restore()
    zMark(ctx, 52, 44, 40)
    ptext(ctx, 'ZETA API', 110, 72, { size: 22, color: '#c9cacf', spacing: 8 })
    ptext(ctx, 'PROFIL MEMBER', 348, 170, { size: 34, font: F_TITLE, spacing: 6 })
  }
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, BANNER_H, W, 2)

  const { cx, cy, r } = AV
  ctx.fillStyle = '#0d0e10'; circle(ctx, cx, cy, r + 12); ctx.fill()
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; circle(ctx, cx, cy, r + 3); ctx.stroke()
  const ir = r - 6
  ctx.save(); circle(ctx, cx, cy, ir); ctx.clip()
  ctx.fillStyle = '#303135'; ctx.fillRect(cx - ir, cy - ir, ir * 2, ir * 2)
  if (o.avatar) cover(ctx, o.avatar, cx - ir, cy - ir, ir * 2, ir * 2)
  else { ctx.fillStyle = '#7d7e84'; circle(ctx, cx, cy - 28, 38); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx, cy + 90, 76, 66, 0, PI, 0); ctx.fill() }
  ctx.restore()
  if (o.frame && !skip.frame) { const f = frameRect(); ctx.drawImage(o.frame, f.x, f.y, f.w, f.h) }
  const t = skip.frame && o.top ? o.top : ctx
  t.fillStyle = '#0d0e10'; circle(t, cx + r * 0.72, cy + r * 0.72, 25); t.fill()
  t.fillStyle = user.Afk ? '#f0b232' : '#23a55a'; circle(t, cx + r * 0.72, cy + r * 0.72, 17); t.fill()

  const nick = cleanText(user.nickname) || cleanText(user.nama) || 'Member'
  ptext(ctx, nick, 348, 308, { size: 48, font: F_TITLE, maxW: 540 })
  const sub = [cleanText(user.nama), maskNumber(user.nomor)].filter(Boolean).join('  •  ')
  ptext(ctx, sub, 350, 346, { size: 21, color: '#9a9ba1', maxW: 540 })
  if (user.Afk) ptext(ctx, `AFK: ${cleanText(user.AfkReason) || 'Sedang AFK'}`, 350, 376, { size: 18, color: '#f0b232', maxW: 540 })

  panel(ctx, PROFILE.BADGE_X, PROFILE.BADGE_Y, BADGE_SLOTS * 48 + 16, 56)
  for (let i = 0; i < BADGE_SLOTS; i++) {
    const b = badgeRect(i), img = o.badges?.[i]
    if (img) { if (!skip.badges?.[i]) ctx.drawImage(img, b.x, b.y, b.w, b.h); continue }
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); circle(ctx, b.x + 19, b.y + 19, 15); ctx.stroke(); ctx.restore()
  }

  const premium = user.premium && (!user.premiumUntil || user.premiumUntil > Date.now())
  const cells = [['SALDO', `Rp ${shortNumber(user.saldo)}`], ['COIN', shortNumber(user.koin)], ['STATUS', premium ? 'Premium' : 'Free'], ['VERIFIKASI', user.verify ? 'Verified' : 'Belum']]
  cells.forEach(([k, v], i) => {
    const x = 52 + i * 297
    panel(ctx, x, 400, 285, 112)
    plabel(ctx, k, x + 24, 436)
    ptext(ctx, v, x + 24, 486, { size: 36, font: F_TITLE, maxW: 240 })
  })

  panel(ctx, 52, 528, 582, 134)
  plabel(ctx, 'BIO', 76, 562)
  const bio = cleanText(user.bio)
  ctx.font = `20px "${F_MED}", sans-serif`
  pwrap(ctx, bio || 'Belum ada bio.', 534, 3).forEach((line, i) => ptext(ctx, line, 76, 594 + i * 26, { size: 20, color: bio ? '#ffffff' : '#7b7c82', maxW: 534 }))

  const level = user.level || 1, exp = user.exp || 0, need = level * 100
  const ratio = Math.max(0, Math.min(1, exp / need))
  panel(ctx, 646, 528, 582, 134)
  ptext(ctx, `Level ${level}`, 670, 578, { size: 36, font: F_TITLE })
  ptext(ctx, `${shortNumber(exp)} / ${shortNumber(need)} EXP`, 1204, 576, { size: 20, color: '#c9cacf', align: 'right' })
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; roundPath(ctx, 670, 598, 534, 14, 7); ctx.fill()
  if (ratio > 0) { ctx.fillStyle = '#ffffff'; roundPath(ctx, 670, 598, Math.max(14, 534 * ratio), 14, 7); ctx.fill() }
  ptext(ctx, `${Math.floor(ratio * 100)}% menuju level ${level + 1}`, 670, 644, { size: 17, color: '#7b7c82' })

  const since = new Date(user.createdAt || Date.now()).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })
  zMark(ctx, 52, 684, 18, { alpha: 0.8 })
  ptext(ctx, `Bergabung ${since}`, 82, 699, { size: 17, color: '#7b7c82' })
}
