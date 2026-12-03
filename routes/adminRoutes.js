const express = require('express');
const AdminController = require('../controllers/adminController');
const { requireAuthPage } = require('../middlewares/auth');
const wrap = require('../utils/asyncHandler');

const router = express.Router();

router.use(requireAuthPage(['pemilik'], '/admin/login'));

router.get('/', wrap(AdminController.dashboard));
router.get('/produk', wrap(AdminController.produkPage));
router.get('/users', wrap(AdminController.usersPage));

module.exports = router;
