const config = require('../config/config');
const { formatRupiah } = require('../utils/format');

const API_ROOT = 'https://api.telegram.org';
const LABEL_STATUS = {
  baru: 'Baru',
  diproses: 'Sedang Diproses',
  siap: 'Siap Diambil',
  selesai: 'Selesai',
};

// Sembunyikan token bot dari pesan error/log agar kredensial tidak pernah bocor
function samarkanToken(teks) {
  const token = config.telegram.botToken;
  if (!token || typeof teks !== 'string') return String(teks || '');
  return teks.split(token).join('[REDACTED_BOT_TOKEN]');
}

async function callTelegramApi(method, payload = {}, timeoutMs = 8000, customSignal = null) {
  const token = config.telegram.botToken;
  if (!token) {
    const err = new Error('TELEGRAM_BOT_TOKEN belum dikonfigurasi di .env');
    err.code = 'TELEGRAM_NOT_CONFIGURED';
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (customSignal) {
    if (customSignal.aborted) controller.abort();
    else customSignal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(`${API_ROOT}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) {
      const desc = (data && data.description) || `HTTP ${res.status}`;
      const err = new Error(samarkanToken(desc));
      err.status = res.status;
      throw err;
    }
    return data.result;
  } catch (err) {
    err.message = samarkanToken(err.message);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function formatNotifikasiPesananBaru(pesanan) {
  const tipeLabel = pesanan.tipe === 'bawa_pulang' ? 'Bawa pulang' : 'Makan di tempat';
  const infoMeja = pesanan.meja ? ` (Meja ${pesanan.meja})` : '';
  const daftarItem = pesanan.items
    .map((i) => {
      const catatan = [];
      if (i.pedas > 0) catatan.push(`pedas ${i.pedas}`);
      if (i.tanpaBawang) catatan.push('tanpa bawang');
      const ket = catatan.length ? ` (${catatan.join(', ')})` : '';
      return `- ${i.nama} x${i.qty}${ket} = ${formatRupiah(i.subtotal)}`;
    })
    .join('\n');

  return [
    'PESANAN BARU - KETOPRAK O-BLOCK',
    '',
    `Nomor Pesanan: ${pesanan.kode}`,
    `Nama Pelanggan: ${pesanan.nama}`,
    `Tipe: ${tipeLabel}${infoMeja}`,
    '',
    'Produk:',
    daftarItem,
    '',
    `Total: ${formatRupiah(pesanan.total)}`,
    'Status: Berhasil dibuat (Baru)',
  ].join('\n');
}

function formatNotifikasiStatus(pesanan, sumber = 'Web') {
  return [
    'UPDATE STATUS PESANAN',
    '',
    `Nomor Pesanan: ${pesanan.kode}`,
    `Pelanggan: ${pesanan.nama}`,
    `Status Baru: ${LABEL_STATUS[pesanan.status] || pesanan.status}`,
    `Total: ${formatRupiah(pesanan.total)}`,
    `Diubah melalui: ${sumber}`,
  ].join('\n');
}

const TelegramService = {
  LABEL_STATUS,
  callTelegramApi,
  samarkanToken,
  formatNotifikasiPesananBaru,
  formatNotifikasiStatus,

  hasToken() {
    return Boolean(config.telegram.botToken);
  },

  isConfigured() {
    return Boolean(config.telegram.botToken && config.telegram.chatId);
  },

  async sendMessage(chatId, text) {
    return callTelegramApi('sendMessage', {
      chat_id: String(chatId),
      text: String(text),
    });
  },

  // Pengiriman notifikasi ke admin bersifat aman (tidak pernah melempar error ke alur bisnis utama)
  async sendAdminNotification(text) {
    if (!this.isConfigured()) {
      return { sent: false, skipped: true, reason: 'TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diatur' };
    }
    try {
      await this.sendMessage(config.telegram.chatId, text);
      return { sent: true };
    } catch (err) {
      console.error('Gagal mengirim notifikasi Telegram:', samarkanToken(err.message));
      return { sent: false, error: samarkanToken(err.message) };
    }
  },

  async notifyPesananBaru(pesanan) {
    return this.sendAdminNotification(formatNotifikasiPesananBaru(pesanan));
  },

  async notifyStatusPesanan(pesanan, sumber = 'Web') {
    return this.sendAdminNotification(formatNotifikasiStatus(pesanan, sumber));
  },
};

module.exports = TelegramService;
