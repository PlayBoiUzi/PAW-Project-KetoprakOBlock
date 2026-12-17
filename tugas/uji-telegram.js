// Alat bantu pengujian Telegram Bot (Tugas Praktikum 14).
// Pemakaian (jalankan dari root project):
//   node tugas/uji-telegram.js chatid  -> Cek bot & ambil Chat ID dari pesan terakhir yang masuk ke bot
//   node tugas/uji-telegram.js tes     -> Kirim pesan uji notifikasi ke TELEGRAM_CHAT_ID di .env
require('dotenv').config();
const config = require('../config/config');
const TelegramService = require('../services/telegramService');

async function cekChatId() {
  if (!TelegramService.hasToken()) {
    console.error('TELEGRAM_BOT_TOKEN masih kosong di .env. Isi dulu token dari @BotFather.');
    process.exit(1);
  }
  const me = await TelegramService.callTelegramApi('getMe');
  console.log(`Bot terhubung: @${me.username} (${me.first_name})`);

  const updates = await TelegramService.callTelegramApi('getUpdates', { limit: 10, timeout: 1 });
  if (!updates.length) {
    console.log('\nBelum ada pesan masuk. Buka Telegram, cari @' + me.username + ', lalu klik START atau kirim /start, kemudian jalankan ulang perintah ini.');
    return;
  }

  console.log('\nDaftar pengirim terakhir:');
  const unik = new Map();
  for (const u of updates) {
    const chat = u.message && u.message.chat;
    if (chat) unik.set(chat.id, `${chat.first_name || ''} ${chat.last_name || ''} (@${chat.username || '-'})`.trim());
  }
  for (const [id, nama] of unik.entries()) {
    console.log(`  TELEGRAM_CHAT_ID=${id}   -> ${nama}`);
  }
  console.log('\nSalin baris TELEGRAM_CHAT_ID di atas ke file .env kamu.');
}

async function kirimTes() {
  if (!TelegramService.isConfigured()) {
    console.error('Pastikan TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID sudah diisi di .env.');
    process.exit(1);
  }
  const contohPesanan = {
    kode: 'KOB-999',
    nama: 'Tes Pelanggan',
    meja: '4',
    tipe: 'makan_di_tempat',
    items: [
      { nama: 'Ketoprak Spesial', qty: 2, pedas: 3, tanpaBawang: true, subtotal: 36000 },
      { nama: 'Es Teh Manis', qty: 1, pedas: 0, tanpaBawang: false, subtotal: 5000 },
    ],
    total: 41000,
  };
  const hasil = await TelegramService.notifyPesananBaru(contohPesanan);
  if (hasil.sent) {
    console.log('Notifikasi uji berhasil dikirim ke Telegram Admin (' + config.telegram.chatId + ').');
  } else {
    console.error('Gagal mengirim notifikasi:', hasil.error || hasil.reason);
    process.exit(1);
  }
}

const mode = process.argv[2] || 'chatid';
(mode === 'tes' ? kirimTes() : cekChatId()).catch((err) => {
  console.error('Error:', TelegramService.samarkanToken(err.message));
  process.exit(1);
});
