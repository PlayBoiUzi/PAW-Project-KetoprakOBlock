const pool = require('../config/db');
const ProdukModel = require('../models/produkModel');
const config = require('../config/config');

// FILE INI SENGAJA RENTAN (untuk praktikum keamanan).
// Hanya dimuat jika ENABLE_SECURITY_LAB=true (lihat routes/pageRoutes.js).
const LabController = {
  // GET /keamanan/sql-injection?q=...
  async sqlInjection(req, res) {
    const q = String(req.query.q || '').slice(0, 200); // sengaja tidak disanitasi
    let aman = [];
    let rentan = [];
    let sqlRentan = '';
    let errorRentan = null;

    if (q) {
      // AMAN: parameterized query
      aman = await ProdukModel.cari(q);

      // RENTAN: string SQL disambung manual, input menjadi bagian dari perintah SQL
      sqlRentan = `SELECT * FROM produk WHERE nama ILIKE '%${q}%'`;
      try {
        rentan = (await pool.query(sqlRentan)).rows;
      } catch (err) {
        errorRentan = err.message;
      }
    }

    res.render('keamananSql', {
      title: 'Lab SQL Injection',
      halaman: 'keamanan',
      app: config.app,
      q,
      aman,
      rentan,
      sqlRentan,
      errorRentan,
    });
  },
};

module.exports = LabController;
