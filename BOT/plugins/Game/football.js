import { canUseWeb } from '../../lib/core/database.js'
import { ACCOUNT_NEEDED, syncAccounts } from '../../lib/web/account.js'
import { webConfigured, NOT_CONFIGURED, gameCall, playerName } from '../../lib/web/web.js'

const LEVELS = ['mudah', 'sedang', 'susah']
const MODES = { bot: 'bot', batal: 'batal', keluar: 'batal', menyerah: 'batal' }

export default {
  name: 'football',
  command: ['football', 'bola', 'sepakbola', 'soccer'],
  usage: 'bot [mudah/sedang/susah] | batal',
  help: 'Main sepak bola lewat website',
  async run({ args, user, reply, prefix }) {
    const mode = MODES[(args[0] || '').toLowerCase()]
    const p = prefix + 'football'
    if (!mode) {
      return reply(['⚽ *Football*', '', `• *${p} bot sedang* — lawan komputer (mudah / sedang / susah)`, `• *${p} batal* — batalkan / menyerah`, '', 'Link ruang bersifat pribadi: hanya kamu yang bisa main. Siapa pun yang membuka link itu (termasuk yang belum login) hanya bisa menonton.', 'Pilih tim dulu sebelum kick-off. HP wajib dimiringkan (landscape).', 'Ada chat di pojok kanan tengah, tombol menyerah ada di menu Jeda.', 'Jeda terlalu lama atau terputus dianggap kalah.', 'Pemain wajib punya akun (.daftar / .login).'].join('\n'))
    }
    if (!webConfigured()) return reply(NOT_CONFIGURED)
    if (mode === 'batal') {
      try { return reply((await gameCall('game', { game: 'football', action: 'leave', number: user.nomor })).left ? '✅ Permainanmu diakhiri (dihitung kalah).' : 'Kamu tidak sedang bermain.') } catch (e) { return reply('❌ Gagal menghubungi website: ' + e.message) }
    }
    if (!canUseWeb(user)) return reply(ACCOUNT_NEEDED(user, prefix))
    const level = (args[1] || 'sedang').toLowerCase()
    if (!LEVELS.includes(level)) return reply(`Level: ${LEVELS.join(', ')}`)
    try {
      await syncAccounts([user])
      const room = await gameCall('game', { game: 'football', action: 'open', number: user.nomor, name: playerName(user), mode: 'bot', level })
      if (room.existing) return reply(`Kamu masih punya permainan:\n${room.url}\n\nAkhiri dulu dengan *${p} batal*.`)
      return reply(['⚽ *Ruang football dibuat*', `Lawan: Komputer (${level})`, '', room.url, '', 'Buka link ini dan login pakai email + password akunmu, pilih tim, lalu miringkan HP (landscape).', 'Orang lain yang membuka link ini hanya bisa menonton.'].join('\n'))
    } catch (e) {
      console.error('[football]', e)
      return reply('❌ Gagal menghubungi website: ' + e.message)
    }
  }
}
