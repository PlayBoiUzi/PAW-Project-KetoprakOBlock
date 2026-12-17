const PesananModel = require('../models/pesananModel');
const ProdukModel = require('../models/produkModel');
const TelegramService = require('./telegramService');
const { bersihkan } = require('../utils/sanitize');

const POLA_TIPE = /^[a-z_]{1,20}$/;

function normalisasiIdPesanan(idAtauKode) {
  const raw = String(idAtauKode || '').trim();
  const matchKode = raw.match(/^kob-0*(\d+)$/i);
  if (matchKode) return matchKode[1];
  return raw;
}

// Service bersama (DRY) untuk proses bisnis pesanan, dipakai oleh Web API maupun Telegram Bot.
const PesananService = {
  STATUS: PesananModel.STATUS,
  normalisasiIdPesanan,

  async daftarSemua() {
    return PesananModel.getAll();
  },

  async antreanAktif() {
    const semua = await PesananModel.getAll();
    return semua.filter((p) => p.status !== 'selesai');
  },

  async ringkasanHariIni() {
    return PesananModel.ringkasanHariIni();
  },

  async buatPesanan(payload, { tungguNotif = false } = {}) {
    const body = payload && typeof payload === 'object' ? payload : {};
    const nama = bersihkan(body.nama);
    const meja = bersihkan(body.meja);
    const { tipe, items } = body;
    const errors = [];

    if (!nama) errors.push('Nama pelanggan wajib diisi.');
    else if (nama.length > 100) errors.push('Nama pelanggan maksimal 100 karakter.');
    if (meja.length > 20) errors.push('Nomor meja maksimal 20 karakter.');
    if (tipe !== undefined && tipe !== '' && (typeof tipe !== 'string' || !POLA_TIPE.test(tipe))) {
      errors.push('Tipe pesanan tidak valid.');
    }
    if (!Array.isArray(items) || items.length === 0) errors.push('Pilih minimal satu menu.');
    else if (items.length > 20) errors.push('Maksimal 20 jenis menu per pesanan.');

    const baris = [];
    if (Array.isArray(items) && items.length > 0 && items.length <= 20) {
      for (const item of items) {
        if (!item || typeof item !== 'object') {
          errors.push('Format item pesanan tidak valid.');
          continue;
        }
        const produk = await ProdukModel.getById(item.produkId);
        const qty = Number(item.qty);
        if (!produk) {
          errors.push(`Menu dengan id ${bersihkan(String(item.produkId))} tidak ditemukan.`);
          continue;
        }
        if (!produk.tersedia) {
          errors.push(`${produk.nama} belum tersedia.`);
          continue;
        }
        if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
          errors.push(`Jumlah ${produk.nama} harus 1 sampai 20.`);
          continue;
        }
        const pedas = produk.kategori === 'Makanan' ? Number(item.pedas || 0) : 0;
        if (!Number.isInteger(pedas) || pedas < 0 || pedas > 5) {
          errors.push(`Level pedas ${produk.nama} harus 0 sampai 5.`);
          continue;
        }
        baris.push({
          produkId: produk.id,
          nama: produk.nama,
          harga: produk.harga,
          qty,
          pedas,
          tanpaBawang: produk.kategori === 'Makanan' && Boolean(item.tanpaBawang),
          subtotal: produk.harga * qty,
        });
      }
    }

    if (errors.length > 0) {
      return { errors, pesanan: null };
    }

    // 1. Simpan pesanan ke PostgreSQL terlebih dahulu
    const pesanan = await PesananModel.create({
      nama,
      meja,
      tipe: tipe || 'makan_di_tempat',
      items: baris,
    });

    // 2. Kirim notifikasi Telegram HANYA setelah proses bisnis berhasil disimpan.
    // Kegagalan pengiriman notifikasi ditangani di dalam notifyPesananBaru agar aplikasi tidak gagal.
    const janjiNotif = TelegramService.notifyPesananBaru(pesanan);
    if (tungguNotif) {
      await janjiNotif;
    }

    return { errors: [], pesanan };
  },

  async ubahStatusPesanan(idAtauKode, status, { kirimNotif = true, sumber = 'Web', tungguNotif = false } = {}) {
    if (!PesananModel.STATUS.includes(status)) {
      return {
        errors: ['Status harus salah satu dari: ' + PesananModel.STATUS.join(', ')],
        pesanan: null,
      };
    }

    const id = normalisasiIdPesanan(idAtauKode);
    const pesanan = await PesananModel.updateStatus(id, status);
    if (!pesanan) {
      return { notFound: true, errors: ['Pesanan tidak ditemukan.'], pesanan: null };
    }

    if (kirimNotif) {
      const janjiNotif = TelegramService.notifyStatusPesanan(pesanan, sumber);
      if (tungguNotif) await janjiNotif;
    }

    return { errors: [], pesanan };
  },
};

module.exports = PesananService;
