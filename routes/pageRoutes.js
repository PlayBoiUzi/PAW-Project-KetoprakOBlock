const express = require('express');
const PageController = require('../controllers/pageController');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', wrap(PageController.home));
router.get('/pesan', wrap(PageController.pesan));
router.get('/pesanan', wrap(PageController.antrean));
router.get('/produk', wrap(PageController.produk));
router.get('/chat', PageController.chat);

// Halaman uji keamanan: hanya aktif kalau ENABLE_SECURITY_LAB=true di .env (khusus lokal)
if (process.env.ENABLE_SECURITY_LAB === 'true') {
  const LabController = require('../controllers/labController'); // hanya dimuat saat flag aktif
  router.get('/keamanan', PageController.keamananLab);
  router.get('/keamanan/sql-injection', wrap(LabController.sqlInjection));
}

module.exports = router;
