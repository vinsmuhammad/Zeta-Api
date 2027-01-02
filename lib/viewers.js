// Daftar penonton per ruang (catur & ular tangga). Penonton dianggap pergi kalau 20 detik tidak meminta data.
import crypto from 'node:crypto'
import * as store from './store.js'
import { maskNumber } from './webauth.js'

const ALIVE = 20_000, REFRESH = 8_000, MAX = 100
const GUEST = /^[a-z0-9]{8,20}$/

export async function watchers(room, { acc, guest, playing }) {
  try {
    const key = 'vw:' + room, now = Date.now()
    const map = (await store.get(key)) || {}
    const id = acc ? 'a' + crypto.createHash('sha256').update(acc.number).digest('hex').slice(0, 16) : GUEST.test(guest) ? 'g' + guest : ''
    let dirty = false
    for (const [k, v] of Object.entries(map)) if (now - v.at > ALIVE) { delete map[k]; dirty = true }
    // tamu yang baru login tidak dihitung dua kali
    if (acc && GUEST.test(guest) && map['g' + guest]) { delete map['g' + guest]; dirty = true }
    if (id && playing) { if (map[id]) { delete map[id]; dirty = true } }
    else if (id && (!map[id] || now - map[id].at > REFRESH) && (map[id] || Object.keys(map).length < MAX)) {
      map[id] = { at: now, n: acc ? String(acc.name || maskNumber(acc.number)).slice(0, 24) : '' }
      dirty = true
    }
    if (dirty) await store.set(key, map, 120)
    const list = Object.values(map)
    return { names: list.filter((v) => v.n).map((v) => v.n).slice(0, 30), guests: list.filter((v) => !v.n).length, total: list.length }
  } catch (e) {
    console.error('[penonton]', e?.message || e)
    return null // daftar penonton gagal tidak boleh mengganggu permainan
  }
}
