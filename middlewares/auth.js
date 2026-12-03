const UserModel = require('../models/userModel');
const config = require('../config/config');
const { COOKIE_NAME, parseCookies, verifyToken, clearSessionCookie } = require('../utils/sessionToken');

function safeNextUrl(nextUrl, fallback = '/') {
  if (typeof nextUrl !== 'string') return fallback;
  const trimmed = nextUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}

async function attachUser(req, res, next) {
  req.user = null;
  res.locals.user = null;

  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_NAME];
    if (!token) return next();

    const payload = verifyToken(token);
    if (!payload) {
      clearSessionCookie(res);
      return next();
    }

    const user = await UserModel.findById(payload.uid);
    if (!user || !user.aktif) {
      clearSessionCookie(res);
      return next();
    }

    req.user = user;
    res.locals.user = user;
    return next();
  } catch (err) {
    console.error('Gagal memeriksa sesi pengguna:', err.message);
    return next();
  }
}

function requireAuthPage(roles = null, loginPath = '/login') {
  return (req, res, next) => {
    if (!req.user) {
      const target = safeNextUrl(req.originalUrl, '/');
      return res.redirect(`${loginPath}?next=${encodeURIComponent(target)}`);
    }
    if (Array.isArray(roles) && !roles.includes(req.user.role)) {
      return res.status(403).render('403', {
        title: 'Akses ditolak',
        halaman: '',
        app: config.app,
        dibutuhkan: roles,
      });
    }
    return next();
  };
}

function requireAuthApi(roles = null) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        pesan: ['Silakan login terlebih dahulu.'],
      });
    }
    if (Array.isArray(roles) && !roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'error',
        pesan: [`Akses ditolak. Fitur ini khusus untuk: ${roles.join(', ')}.`],
      });
    }
    return next();
  };
}

module.exports = {
  attachUser,
  requireAuthPage,
  requireAuthApi,
  safeNextUrl,
};
