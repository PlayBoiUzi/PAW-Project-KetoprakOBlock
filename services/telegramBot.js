const config = require('../config/config');
const TelegramService = require('./telegramService');
const ProdukService = require('./produkService');
const PesananService = require('./pesananService');
const { formatRupiah } = require('../utils/format');

const POLL_TIMEOUT_SEC = 25;
const RETRY_DELAY_MS = 4000;

let sedangPolling = false;
let stopController = null;
let offsetTerakhir = 0;

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

function isAdminChat(chatId) {
  const adminId = config.telegram.chatId;
  return Boolean(adminId) && String(chatId) === String(adminId);
}

function parsePerintah(teks) {
  const bersih = String(teks || '').trim();
  if (!bersih.startsWith('/')) return null;
  const bagian = bersih.split(/\s+/);
  // Hapus @BotUsername bila command dikirim dalam format /stok@NamaBot
  const cmd = bagian[0].split('@')[0].toLowerCase();
  const arg = bagian.slice(1).join(' ').trim();
  return { cmd, arg };
}

async function prosesPerintah(chatId, teks, namaPengirim = 'Pengguna') {
  const parsed = parsePerintah(teks);
  if (!parsed) {
    return 'Kirim perintah diawali garis miring, misalnya /start atau /stok.';
  }

  const { cmd, arg } = parsed;
  const admin = isAdminChat(chatId);

  if (cmd === '/start' || cmd === '/help') {
    const baris = [
      `Halo, ${namaPengirim}! Selamat datang di Bot ${config.app.name}.`,
      `Chat ID Anda: ${chatId} (${admin ? 'Terdaftar sebagai Admin' : 'Bukan Admin'})`,
      '',
      'Perintah umum:',
      '/start - Informasi bot & daftar perintah',
      '/id - Lihat Telegram Chat ID Anda',
      '/menu - Lihat daftar menu yang sedang tersedia',
      '',
      'Perintah khusus Admin:',
      '/stok - Cek ketersediaan seluruh produk di database',
      '/antrean - Lihat antrean pesanan dapur yang belum selesai',
      '/omzet - Lihat laporan omzet & penjualan hari ini',
      '/proses <kode/id> - Tandai pesanan sedang diproses (contoh: /proses KOB-001)',
      '/siap <kode/id> - Tandai pesanan siap diambil (contoh: /siap KOB-001)',
      '/selesai <kode/id> - Tandai pesanan selesai (contoh: /selesai KOB-001)',
    ];
    if (!config.telegram.chatId) {
      baris.push('', `Tips: Salin Chat ID (${chatId}) ke TELEGRAM_CHAT_ID di file .env lalu restart server agar akun ini menjadi Admin.`);
    }
    return baris.join('\n');
  }

  if (cmd === '/id' || cmd === '/myid') {
    return `Telegram Chat ID Anda: ${chatId}\nStatus Akses: ${admin ? 'Admin Diizinkan' : 'Pengguna Biasa'}`;
  }

  if (cmd === '/menu') {
    const tersedia = await ProdukService.daftarTersedia();
    if (tersedia.length === 0) return 'Saat ini belum ada menu yang tersedia.';
    const daftar = tersedia
      .map((p, idx) => `${idx + 1}. ${p.nama} (${p.kategori}) - ${formatRupiah(p.harga)}`)
      .join('\n');
    return [`MENU TERSEDIA - ${config.app.name.toUpperCase()}`, '', daftar].join('\n');
  }

  // Command administratif di bawah ini dibatasi khusus untuk TELEGRAM_CHAT_ID (Admin)
  const cmdAdmin = ['/stok', '/antrean', '/omzet', '/proses', '/siap', '/selesai'];
  if (cmdAdmin.includes(cmd) && !admin) {
    return 'Akses ditolak. Perintah administratif ini hanya dapat dijalankan oleh Admin yang terdaftar.';
  }

  if (cmd === '/stok') {
    const stok = await ProdukService.ringkasanStok();
    const teksTersedia = stok.tersedia.length
      ? stok.tersedia.map((p) => `[TERSEDIA] #${p.id} ${p.nama} - ${formatRupiah(p.harga)}`).join('\n')
      : '(tidak ada)';
    const teksKosong = stok.belumTersedia.length
      ? stok.belumTersedia.map((p) => `[KOSONG/PRE-ORDER] #${p.id} ${p.nama} - ${formatRupiah(p.harga)}`).join('\n')
      : '(tidak ada)';

    return [
      `INFORMASI STOK PRODUK (${stok.tersedia.length}/${stok.total} tersedia)`,
      '',
      'Tersedia:',
      teksTersedia,
      '',
      'Belum Tersedia:',
      teksKosong,
    ].join('\n');
  }

  if (cmd === '/antrean') {
    const aktif = await PesananService.antreanAktif();
    if (aktif.length === 0) return 'Antrean dapur kosong. Semua pesanan sudah selesai.';
    const daftar = aktif
      .slice(-10)
      .map((p) => {
        const ringkasItem = p.items.map((i) => `${i.qty}x ${i.nama}`).join(', ');
        return `- ${p.kode} | ${p.nama} | [${p.status.toUpperCase()}] | ${ringkasItem} (${formatRupiah(p.total)})`;
      })
      .join('\n');
    return [`ANTREAN DAPUR AKTIF (${aktif.length} pesanan)`, '', daftar].join('\n');
  }

  if (cmd === '/omzet') {
    const r = await PesananService.ringkasanHariIni();
    return [
      'RINGKASAN PENJUALAN HARI INI',
      '',
      `Omzet Hari Ini: ${formatRupiah(r.omzet)}`,
      `Total Pesanan: ${r.total_pesanan}`,
      `Total Porsi Terjual: ${r.total_porsi}`,
      `Status Pesanan: Baru (${r.per_status.baru}), Diproses (${r.per_status.diproses}), Siap (${r.per_status.siap}), Selesai (${r.per_status.selesai})`,
    ].join('\n');
  }

  const petaAksiStatus = {
    '/proses': 'diproses',
    '/siap': 'siap',
    '/selesai': 'selesai',
  };
  if (petaAksiStatus[cmd]) {
    if (!arg) {
      return `Format: ${cmd} <kode_atau_id_pesanan>\nContoh: ${cmd} KOB-001`;
    }
    const hasil = await PesananService.ubahStatusPesanan(arg, petaAksiStatus[cmd], {
      kirimNotif: false,
      sumber: 'Telegram Bot',
    });
    if (hasil.errors.length) {
      return `Gagal mengubah status: ${hasil.errors.join(' ')}`;
    }
    const p = hasil.pesanan;
    return `Status pesanan ${p.kode} (${p.nama}) berhasil diubah menjadi: ${TelegramService.LABEL_STATUS[p.status]}.`;
  }

  return `Perintah "${cmd}" tidak dikenali. Ketik /start untuk melihat daftar perintah yang tersedia.`;
}

async function tanganiUpdate(update) {
  if (!update || !update.message || !update.message.text) return;
  const chatId = update.message.chat && update.message.chat.id;
  if (!chatId) return;

  const pengirim =
    (update.message.from && (update.message.from.first_name || update.message.from.username)) || 'Pengguna';

  try {
    const balasan = await prosesPerintah(chatId, update.message.text, pengirim);
    if (balasan) {
      await TelegramService.sendMessage(chatId, balasan);
    }
  } catch (err) {
    console.error('Gagal memproses pesan Telegram:', TelegramService.samarkanToken(err.message));
  }
}

async function loopPolling() {
  while (sedangPolling) {
    stopController = new AbortController();
    try {
      const updates = await TelegramService.callTelegramApi(
        'getUpdates',
        {
          offset: offsetTerakhir,
          timeout: POLL_TIMEOUT_SEC,
          allowed_updates: ['message'],
        },
        (POLL_TIMEOUT_SEC + 10) * 1000,
        stopController.signal
      );

      if (Array.isArray(updates)) {
        for (const u of updates) {
          offsetTerakhir = u.update_id + 1;
          await tanganiUpdate(u);
        }
      }
    } catch (err) {
      if (!sedangPolling) break;
      if (err.status === 401) {
        console.error('Telegram Bot dihentikan: TELEGRAM_BOT_TOKEN tidak valid (401 Unauthorized).');
        sedangPolling = false;
        break;
      }
      if (err.status === 409) {
        console.warn('Telegram Long Polling (409 Conflict): pastikan hanya 1 instance server yang menjalankan bot ini.');
        await tidur(RETRY_DELAY_MS * 2);
        continue;
      }
      console.error('Error Long Polling Telegram:', TelegramService.samarkanToken(err.message));
      await tidur(RETRY_DELAY_MS);
    }
  }
}

const TelegramBot = {
  prosesPerintah,
  tanganiUpdate,
  isAdminChat,

  isRunning() {
    return sedangPolling;
  },

  async startPolling() {
    if (sedangPolling) {
      console.warn('Telegram Long Polling sudah berjalan pada proses ini, melewati duplikasi start.');
      return false;
    }
    if (!config.telegram.pollingEnabled) {
      console.log('Telegram Long Polling dinonaktifkan lewat TELEGRAM_POLLING=false.');
      return false;
    }
    if (!TelegramService.hasToken()) {
      console.log('Telegram Bot belum aktif (TELEGRAM_BOT_TOKEN belum diisi di .env).');
      return false;
    }

    try {
      const infoBot = await TelegramService.callTelegramApi('getMe', {}, 8000);
      sedangPolling = true;
      console.log(`Telegram Bot terhubung sebagai @${infoBot.username} (Long Polling aktif).`);
      if (!config.telegram.chatId) {
        console.warn('TELEGRAM_CHAT_ID belum diisi di .env. Kirim /start ke bot di Telegram untuk melihat Chat ID Anda.');
      }
      loopPolling();
      return true;
    } catch (err) {
      console.error('Telegram Bot gagal dimulai:', TelegramService.samarkanToken(err.message));
      return false;
    }
  },

  stopPolling() {
    if (!sedangPolling) return;
    sedangPolling = false;
    if (stopController) stopController.abort();
  },
};

module.exports = TelegramBot;
