const express = require('express');
const AuthController = require('../controllers/authController');
const { createRateLimiter } = require('../middlewares/rateLimiter');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

const authPageLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  prefix: 'auth-page',
  message: 'Terlalu banyak percobaan login atau daftar. Silakan tunggu beberapa menit.',
});

router.get('/login', AuthController.loginPage);
router.post('/login', authPageLimiter, wrap(AuthController.loginSubmit));

router.get('/register', AuthController.registerPage);
router.post('/register', authPageLimiter, wrap(AuthController.registerSubmit));

router.get('/admin/login', AuthController.adminLoginPage);
router.post('/admin/login', authPageLimiter, wrap(AuthController.adminLoginSubmit));

router.post('/logout', AuthController.logout);

module.exports = router;
