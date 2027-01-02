const $ = (id) => document.getElementById(id)
const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const dec = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const token = new URLSearchParams(location.hash.slice(1)).get('t')
const next = new URLSearchParams(location.search).get('next') || ''
const back = /^\/[a-z-]+(\.html)?([?#].*)?$/i.test(next) ? next : '/store.html'
let o
const api = async (body) => {
  const r = await fetch('/api/passkey', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }, body: JSON.stringify({ token, ...body }) })
  const j = await r.json()
  if (!j.ok) throw new Error(j.error)
  return j
}
const run = (fn) => async () => {
  $('msg').textContent = 'Memproses…'
  try { await fn() } catch (e) { $('msg').textContent = e.name === 'NotAllowedError' ? 'Passkey dibatalkan. Coba lagi atau pakai kode cadangan.' : e.message }
}
const show = (...ids) => { $('sub').textContent = ids.includes('code') ? 'Masukkan salah satu kode cadanganmu.' : ids.includes('pw') ? 'Buat password untuk login dengan nomor ini.' : ids.includes('alt') ? 'Konfirmasi dengan Face ID, sidik jari, atau PIN.' : ''; for (const id of ['num', 'pw', 'go', 'alt', 'code', 'rec']) { $(id).hidden = !ids.includes(id); const l = document.querySelector(`label[for=${id}]`); if (l) l.hidden = $(id).hidden } }
async function load() {
  o = await api({ action: 'options' })
  $('num').value = '+' + o.number
  $('msg').textContent = ''
  const pw = o.needPassword ? ['pw'] : []
  if (o.step === 'verify') { $('title').textContent = 'Verifikasi passkey'; $('go').textContent = 'Verifikasi'; show('num', 'go', 'alt') }
  else if (o.step === 'password') { $('title').textContent = 'Password baru'; $('go').textContent = 'Simpan'; show('num', 'pw', 'go') }
  else { $('title').textContent = o.needPassword ? 'Buat akun' : 'Buat passkey'; $('go').textContent = 'Lanjut & buat passkey'; show('num', ...pw, 'go') }
}
function done(j) {
  if (!j.codes) return location.assign(back)
  show('go')
  $('title').textContent = 'Simpan kode cadangan'
  $('msg').textContent = j.codes.join('\n') + '\n\nHanya tampil sekali.'
  $('go').textContent = 'Sudah disimpan'
  $('go').onclick = () => location.assign(back)
}
async function submit() {
  if (o.step === 'password') return done(await api({ action: 'password', password: $('pw').value }))
  if (o.needPassword && o.step === 'create' && $('pw').value.length < 8) throw new Error('Password minimal 8 karakter.')
  if (!window.PublicKeyCredential) throw new Error('Browser ini belum mendukung passkey. Buka di Safari atau Chrome.')
  const challenge = dec(o.challenge)
  if (o.step === 'verify') {
    const c = await navigator.credentials.get({ publicKey: { challenge, rpId: o.rpId, userVerification: 'required' } })
    const r = c.response
    const j = await api({ action: 'assert', id: c.id, clientData: enc(r.clientDataJSON), authData: enc(r.authenticatorData), signature: enc(r.signature) })
    return j.done ? done(j) : load()
  }
  const c = await navigator.credentials.create({ publicKey: { challenge, rp: { id: o.rpId, name: 'Zeta API' }, user: { id: new TextEncoder().encode(o.number), name: '+' + o.number, displayName: '+' + o.number }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' } } })
  const r = c.response
  done(await api({ action: 'create', password: $('pw').value, id: c.id, clientData: enc(r.clientDataJSON), authData: enc(r.getAuthenticatorData()), publicKey: enc(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() }))
}
$('go').onclick = run(submit)
$('pw').onkeydown = (e) => { if (e.key === 'Enter') $('go').click() }
$('alt').onclick = () => show('num', 'code', 'rec')
$('rec').onclick = run(async () => { await api({ action: 'recover', code: $('code').value }); await load() })
run(load)()
