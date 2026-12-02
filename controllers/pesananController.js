const PesananModel = require('../models/pesananModel');
const ProdukModel = require('../models/produkModel');
const { bersihkan } = require('../utils/sanitize');

// Format tipe pesanan: huruf kecil dan underscore, maksimal 20 karakter (contoh: makan_di_tempat).
// Kalau mau whitelist ketat, ganti dengan daftar nilai <option> di views/pesan.ejs.
const POLA_TIPE = /^[a-z_]{1,20}$/;

const PesananController = {
  // GET /api/pesanan
  async list(req, res) {
    res.json(await PesananModel.getAll());
  },

  // POST /api/pesanan
  async create(req, res) {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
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
        if (!produk) { errors.push(`Menu dengan id ${bersihkan(String(item.produkId))} tidak ditemukan.`); continue; }
        if (!produk.tersedia) { errors.push(`${produk.nama} belum tersedia.`); continue; }
        if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
          errors.push(`Jumlah ${produk.nama} harus 1 sampai 20.`); continue;
        }
        const pedas = produk.kategori === 'Makanan' ? Number(item.pedas || 0) : 0;
        if (!Number.isInteger(pedas) || pedas < 0 || pedas > 5) {
          errors.push(`Level pedas ${produk.nama} harus 0 sampai 5.`); continue;
        }
        baris.push({
          produkId: produk.id, nama: produk.nama, harga: produk.harga, qty, pedas,
          tanpaBawang: produk.kategori === 'Makanan' && Boolean(item.tanpaBawang),
          subtotal: produk.harga * qty,
        });
      }
    }

    if (errors.length > 0) return res.status(400).json({ status: 'error', pesan: errors });

    const pesanan = await PesananModel.create({
      nama,
      meja,
      tipe: tipe || 'makan_di_tempat',
      items: baris,
    });
    res.status(201).json({ status: 'ok', data: pesanan });
  },

  // PATCH /api/pesanan/:id/status
  async updateStatus(req, res) {
    const status = req.body && req.body.status;
    if (!PesananModel.STATUS.includes(status)) {
      return res.status(400).json({
        status: 'error',
        pesan: ['Status harus salah satu dari: ' + PesananModel.STATUS.join(', ')],
      });
    }
    const pesanan = await PesananModel.updateStatus(req.params.id, status);
    if (!pesanan) return res.status(404).json({ status: 'error', pesan: ['Pesanan tidak ditemukan.'] });
    res.json({ status: 'ok', data: pesanan });
  },
};

module.exports = PesananController;
