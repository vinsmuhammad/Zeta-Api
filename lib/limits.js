// Batas otomatis mengikuti RAM server. Semua bisa ditimpa lewat env.
import os from 'node:os'
const mb = Math.min(process.constrainedMemory?.() || Infinity, os.totalmem()) / 1048576
const num = (k, d) => Number(process.env[k]) || d
export const LIMITS = {
  maxRooms: num('MAX_ROOMS', Math.min(2000, Math.max(30, Math.floor(mb / 4)))),
  cacheItems: num('CACHE_ITEMS', Math.min(3000, Math.max(100, Math.floor(mb / 2)))),
  aiParallel: num('AI_PARALLEL', mb < 1500 ? 1 : 2),
  aiMs: num('AI_MAX_MS', process.env.VERCEL ? 1200 : 2500)
}
