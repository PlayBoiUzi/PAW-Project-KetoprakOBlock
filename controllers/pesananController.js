const PesananService = require('../services/pesananService');

const PesananController = {
  // GET /api/pesanan
  async list(req, res) {
    res.json(await PesananService.daftarSemua());
  },

  // POST /api/pesanan
  async create(req, res) {
    const { errors, pesanan } = await PesananService.buatPesanan(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ status: 'error', pesan: errors });
    }
    res.status(201).json({ status: 'ok', data: pesanan });
  },

  // PATCH /api/pesanan/:id/status
  async updateStatus(req, res) {
    const status = req.body && req.body.status;
    const sumber = req.user ? `Web (${req.user.nama} - ${req.user.role})` : 'Web';
    const hasil = await PesananService.ubahStatusPesanan(req.params.id, status, { sumber });

    if (hasil.notFound) {
      return res.status(404).json({ status: 'error', pesan: hasil.errors });
    }
    if (hasil.errors.length > 0) {
      return res.status(400).json({ status: 'error', pesan: hasil.errors });
    }
    res.json({ status: 'ok', data: hasil.pesanan });
  },
};

module.exports = PesananController;
