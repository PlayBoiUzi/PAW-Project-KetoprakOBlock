const express = require('express');
const path = require('path');

const config = require('./config/config');
const pool = require('./config/db');
const logger = require('./middlewares/logger');
const securityHeaders = require('./middlewares/securityHeaders');
const { attachUser } = require('./middlewares/auth');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const pageRoutes = require('./routes/pageRoutes');
const apiRoutes = require('./routes/apiRoutes');
const chatRoutes = require('./routes/chatRoutes');
const PageController = require('./controllers/pageController');
const UserModel = require('./models/userModel');
const TelegramBot = require('./services/telegramBot');

const app = express();
app.disable('x-powered-by');

// View engine: EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware logger dipasang paling awal supaya semua request tercatat.
app.use(logger);
app.use(securityHeaders);

// Parser body JSON dan form (dengan batas ukuran)
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: true, limit: '50kb' }));
app.use(attachUser);

// Routes
app.use('/', authRoutes);
app.use('/admin', adminRoutes);
app.use('/', pageRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api', apiRoutes);

// 404 untuk path yang tidak dikenal
app.use((req, res) => {
  if (req.originalUrl.startsWith('/api')) {
    return res.status(404).json({ status: 'error', pesan: 'Endpoint tidak ditemukan' });
  }
  PageController.notFound(req, res);
});

// Error handler: menangkap error database, async controller, dan body request rusak
app.use((err, req, res, next) => {
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);

  let pesan = 'Terjadi kesalahan pada server.';
  if (err.type === 'entity.parse.failed') pesan = 'Format JSON tidak valid.';
  else if (status === 413) pesan = 'Ukuran request terlalu besar.';
  else if (status !== 500) pesan = 'Permintaan tidak valid.';

  if (req.originalUrl.startsWith('/api')) {
    return res.status(status).json({ status: 'error', pesan: [pesan], success: false, error: pesan });
  }
  res.status(status).send(pesan);
});

const labAktif = process.env.ENABLE_SECURITY_LAB === 'true';

async function saatMulai() {
  console.log(`${config.app.name} berjalan di http://localhost:${config.port}`);
  if (labAktif) {
    console.warn('PERINGATAN: ENABLE_SECURITY_LAB=true, halaman uji rentan aktif (hanya bisa diakses dari localhost).');
  }
  try {
    await pool.query('SELECT 1');
    console.log('Database PostgreSQL terhubung.');
    await UserModel.ensureTableAndSeed();
    await TelegramBot.startPolling();
  } catch (err) {
    console.error('Database GAGAL terhubung:', err.message);
  }
}

process.once('SIGINT', () => {
  TelegramBot.stopPolling();
  process.exit(0);
});
process.once('SIGTERM', () => {
  TelegramBot.stopPolling();
  process.exit(0);
});

if (labAktif) {
  app.listen(config.port, '127.0.0.1', saatMulai); // lab rentan hanya untuk laptop sendiri
} else {
  app.listen(config.port, saatMulai);
}
