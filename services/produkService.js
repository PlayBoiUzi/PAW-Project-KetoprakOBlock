const ProdukModel = require('../models/produkModel');

// Service bersama (DRY) untuk data produk & stok, dipakai oleh Web Controller maupun Telegram Bot.
const ProdukService = {
  async daftarSemua() {
    return ProdukModel.getAll();
  },

  async daftarTersedia() {
    const semua = await ProdukModel.getAll();
    return semua.filter((p) => p.tersedia);
  },

  async cariProduk(kata) {
    return ProdukModel.cari(kata);
  },

  async detailProduk(id) {
    return ProdukModel.getById(id);
  },

  async ringkasanStok() {
    const semua = await ProdukModel.getAll();
    const tersedia = semua.filter((p) => p.tersedia);
    const belumTersedia = semua.filter((p) => !p.tersedia);
    return {
      total: semua.length,
      tersedia,
      belumTersedia,
    };
  },
};

module.exports = ProdukService;
