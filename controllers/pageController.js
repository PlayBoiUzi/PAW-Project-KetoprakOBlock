const ProdukService = require('../services/produkService');
const LayananModel = require('../models/layananModel');
const PesananService = require('../services/pesananService');
const config = require('../config/config');
const { formatRupiah } = require('../utils/format');
const { bersihkan } = require('../utils/sanitize');

const PageController = {
  async home(req, res) {
    res.render('index', {
      title: 'Beranda',
      halaman: 'beranda',
      app: config.app,
      produk: await ProdukService.daftarSemua(),
      layanan: LayananModel.getAll(),
      formatRupiah,
    });
  },

  async pesan(req, res) {
    res.render('pesan', {
      title: 'Buat Pesanan',
      halaman: 'pesan',
      app: config.app,
      produk: await ProdukService.daftarTersedia(),
      formatRupiah,
    });
  },

  async antrean(req, res) {
    res.render('pesanan', {
      title: 'Antrean Dapur',
      halaman: 'pesanan',
      app: config.app,
      pesanan: (await PesananService.daftarSemua()).reverse(),
      ringkasan: await PesananService.ringkasanHariIni(),
      formatRupiah,
    });
  },

  async produk(req, res) {
    const cari = bersihkan(String(req.query.cari || '')).slice(0, 100);
    res.render('produk', {
      title: 'Kelola Produk',
      halaman: 'produk',
      app: config.app,
      produk: cari ? await ProdukService.cariProduk(cari) : await ProdukService.daftarSemua(),
      cari,
      formatRupiah,
    });
  },

  chat(req, res) {
    res.render('chat', {
      title: 'Tanya Asisten',
      halaman: 'chat',
      app: config.app,
    });
  },

  // Halaman uji HTML escaping, hanya dipakai kalau ENABLE_SECURITY_LAB=true (lihat routes/pageRoutes.js)
  keamananLab(req, res) {
    res.render('keamanan', {
      title: 'Lab Keamanan',
      halaman: 'keamanan',
      app: config.app,
      input: String(req.query.input || '').slice(0, 300), // sengaja TIDAK disanitasi
    });
  },

  notFound(req, res) {
    res.status(404).render('404', { title: 'Halaman tidak ditemukan', halaman: '', app: config.app });
  },
};

module.exports = PageController;
