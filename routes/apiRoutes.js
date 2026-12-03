const express = require('express');
const ApiController = require('../controllers/apiController');
const ProdukController = require('../controllers/produkController');
const PesananController = require('../controllers/pesananController');
const AuthController = require('../controllers/authController');
const AdminController = require('../controllers/adminController');
const { requireAuthApi } = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/rateLimiter');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

const authApiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  prefix: 'auth-api',
  message: 'Terlalu banyak percobaan autentikasi. Coba lagi beberapa menit.',
});

const orderApiLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 40,
  prefix: 'order-api',
  message: 'Terlalu banyak permintaan pesanan dalam waktu singkat.',
});

router.get('/status', wrap(ApiController.status));
router.get('/layanan', ApiController.layanan);

// Auth API
router.post('/auth/login', authApiLimiter, wrap(AuthController.apiLogin));
router.post('/auth/admin/login', authApiLimiter, wrap(AuthController.apiAdminLogin));
router.post('/auth/register', authApiLimiter, wrap(AuthController.apiRegister));
router.post('/auth/logout', AuthController.apiLogout);
router.get('/auth/me', AuthController.apiMe);

// Produk API: baca publik untuk menu, ubah khusus pemilik
router.get('/produk', wrap(ProdukController.list));
router.get('/produk/:id', wrap(ProdukController.detail));
router.post('/produk', requireAuthApi(['pemilik']), wrap(ProdukController.create));
router.put('/produk/:id', requireAuthApi(['pemilik']), wrap(ProdukController.update));
router.delete('/produk/:id', requireAuthApi(['pemilik']), wrap(ProdukController.remove));

// Pesanan API: buat pesanan publik (pembeli), lihat & ubah status khusus pelayan/pemilik
router.get('/pesanan', requireAuthApi(['pelayan', 'pemilik']), wrap(PesananController.list));
router.post('/pesanan', orderApiLimiter, wrap(PesananController.create));
router.patch('/pesanan/:id/status', requireAuthApi(['pelayan', 'pemilik']), wrap(PesananController.updateStatus));

// Admin Users API: khusus pemilik
router.get('/admin/users', requireAuthApi(['pemilik']), wrap(AdminController.listUsers));
router.post('/admin/users', requireAuthApi(['pemilik']), wrap(AdminController.createUser));
router.patch('/admin/users/:id', requireAuthApi(['pemilik']), wrap(AdminController.updateUser));
router.delete('/admin/users/:id', requireAuthApi(['pemilik']), wrap(AdminController.deleteUser));

module.exports = router;