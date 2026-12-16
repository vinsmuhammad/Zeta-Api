const out = document.getElementById('out')
const log = (s) => { out.textContent += s + '\n' }
const KEEP = ['server', 'x-vercel-id', 'x-vercel-error', 'content-type', 'content-length', 'retry-after']
async function t(label, url, init) {
  log('> ' + label)
  try {
    const r = await fetch(url, { cache: 'no-store', ...init })
    const body = await r.text()
    const hs = KEEP.filter((k) => r.headers.has(k)).map((k) => k + ': ' + r.headers.get(k)).join(' | ')
    log('  HTTP ' + r.status + (hs ? '  [' + hs + ']' : ''))
    log('  ' + (body.replace(/\s+/g, ' ').slice(0, 700) || '(body kosong)'))
  } catch (e) { log('  GAGAL jaringan: ' + (e && e.message || e)) }
  log('')
}
document.getElementById('go').onclick = async () => {
  out.textContent = ''
  log('Browser: ' + navigator.userAgent.slice(0, 110))
  log('Host: ' + location.host + ' | cookie terbaca JS: ' + document.cookie.length + ' byte')
  log('')
  const J = { 'Content-Type': 'application/json', 'X-Zeta-Client': '1' }
  await t('1. GET + cookie', '/api/account?a=diag', { headers: J })
  await t('2. POST + cookie (sama dengan tombol Keluar)', '/api/account?a=diag', { method: 'POST', headers: J, body: '{}' })
  await t('3. POST TANPA cookie', '/api/account?a=diag', { method: 'POST', headers: J, body: '{}', credentials: 'omit' })
  await t('4. POST + cookie, tanpa body', '/api/account?a=diag', { method: 'POST', headers: J })
  await t('6. GET + cookie + 5 header tambahan (tes jumlah header)', '/api/account?a=diag', { headers: { ...J, 'X-T1': '1', 'X-T2': '1', 'X-T3': '1', 'X-T4': '1', 'X-T5': '1' } })
  await t('5. POST cek status login', '/api/account?a=me', { method: 'POST', headers: J, body: '{}' })
}
