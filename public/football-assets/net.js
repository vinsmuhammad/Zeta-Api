// Koneksi langsung antar-HP (WebRTC) + pengemasan keadaan pertandingan.
// Kalau ada jaringan yang tidak bisa tersambung, tambahkan server TURN ke ICE.
;(() => {
  'use strict'
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
  let pc = null, rel = null, fast = null
  function open(h) {
    if (pc) pc.close()
    const c = pc = new RTCPeerConnection({ iceServers: ICE })
    rel = c.createDataChannel('r', { negotiated: true, id: 0 })
    fast = c.createDataChannel('s', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 })
    rel.onopen = () => c === pc && h.open()
    rel.onmessage = fast.onmessage = (e) => c === pc && h.msg(JSON.parse(e.data))
    rel.onclose = () => c === pc && h.lost()
    c.onconnectionstatechange = () => { if (c === pc && c.connectionState === 'failed') h.lost() }
    return c
  }
  const gathered = (c) => new Promise((ok) => {
    if (c.iceGatheringState === 'complete') return ok()
    c.addEventListener('icegatheringstatechange', () => c.iceGatheringState === 'complete' && ok())
    setTimeout(ok, 3000)
  })
  const local = async (c, d) => { await c.setLocalDescription(d); await gathered(c); return JSON.stringify(c.localDescription) }
  const pid = (p) => p.team * 100 + (p.gk ? 99 : p.k)
  const SKIP = { ai: 1, tg: 1, rec: 1, rq: 1, rp: 1, gone: 1, lv: 1, sfxCd: 1, teams: 1 }
  function pack(g, v) {
    const ids = new Map(g.P.concat(g.gone).map((p) => [p, pid(p)]))
    const list = v === g ? g.P : null
    return JSON.stringify(list ? { P: list, g: { ...g, P: undefined } } : v, function (k, x) {
      if (SKIP[k]) return undefined
      if (typeof x === 'number') return Math.round(x * 100) / 100
      return this !== list && ids.has(x) ? { $: ids.get(x) } : x
    })
  }
  const fill = (map, x) => {
    if (!x || typeof x !== 'object') return x
    if (x.$ !== undefined) return map[x.$] || (map[x.$] = {})
    for (const k in x) x[k] = fill(map, x[k])
    return x
  }
  window.FbNet = {
    async offer(h) { const c = open(h); return local(c, await c.createOffer()) },
    async answer(sdp, h) { const c = open(h); await c.setRemoteDescription(JSON.parse(sdp)); return local(c, await c.createAnswer()) },
    async accept(sdp) { if (pc && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(JSON.parse(sdp)) },
    send(o, quick) { const d = quick ? fast : rel; if (d && d.readyState === 'open' && d.bufferedAmount < 200000) d.send(JSON.stringify(o)) },
    pack,
    state(m, str) { const o = JSON.parse(str); for (const p of o.P) { const id = pid(p); Object.assign(m.map[id] || (m.map[id] = {}), fill(m.map, p)) } Object.assign(m, fill(m.map, o.g)); m.P = o.P.map((p) => m.map[pid(p)]) },
    value(m, str) { return fill(m.map, JSON.parse(str)) }
  }
})()
