const real = window.fetch
window.fetch = async (...args) => {
  const res = await real(...args)
  if (String(args[0]).includes('/api/account')) {
    const j = await res.clone().json().catch(() => null)
    if (j?.passkey) location.assign('/passkey.html?next=' + encodeURIComponent(location.pathname + location.search) + '#t=' + j.passkey)
  }
  return res
}
