const UserModel = require('../models/userModel');
const config = require('../config/config');
const { hashPassword, verifyPassword } = require('../utils/password');
const { setSessionCookie, clearSessionCookie } = require('../utils/sessionToken');
const { bersihkan } = require('../utils/sanitize');
const { safeNextUrl } = require('../middlewares/auth');

const POLA_USERNAME = /^[a-zA-Z0-9_]{3,30}$/;

function formatPublicUser(user) {
  return {
    id: user.id,
    nama: user.nama,
    username: user.username,
    role: user.role,
    aktif: user.aktif,
  };
}

function defaultHomeByRole(role) {
  return role === 'pemilik' ? '/admin' : '/pesanan';
}

async function authenticate({ username, password, requiredRole = null }) {
  const cleanUser = bersihkan(String(username || ''));
  const rawPass = typeof password === 'string' ? password : '';

  if (!cleanUser || !rawPass) {
    return { status: 400, errors: ['Username dan password wajib diisi.'] };
  }

  const user = await UserModel.findByUsername(cleanUser);
  if (!user || !verifyPassword(rawPass, user.password_hash)) {
    return { status: 401, errors: ['Username atau password salah.'] };
  }

  if (!user.aktif) {
    return { status: 403, errors: ['Akun Anda sedang dinonaktifkan. Hubungi pemilik warung.'] };
  }

  if (requiredRole && user.role !== requiredRole) {
    return {
      status: 403,
      errors: ['Akun pelayan tidak dapat masuk ke area admin. Silakan login melalui halaman login pelayan.'],
    };
  }

  return { user };
}

async function validateRegistration(body) {
  const src = body && typeof body === 'object' ? body : {};
  const nama = bersihkan(src.nama);
  const username = bersihkan(src.username);
  const password = typeof src.password === 'string' ? src.password : '';
  const konfirmasiPassword = typeof src.konfirmasiPassword === 'string' ? src.konfirmasiPassword : '';
  const errors = [];

  if (!nama) errors.push('Nama lengkap wajib diisi.');
  else if (nama.length < 2 || nama.length > 100) errors.push('Nama lengkap harus 2 sampai 100 karakter.');

  if (!username) errors.push('Username wajib diisi.');
  else if (!POLA_USERNAME.test(username)) {
    errors.push('Username harus 3-30 karakter (huruf, angka, atau underscore).');
  }

  if (password.length < 6 || password.length > 100) {
    errors.push('Password harus 6 sampai 100 karakter.');
  }

  if (password !== konfirmasiPassword) {
    errors.push('Konfirmasi password tidak cocok.');
  }

  if (errors.length === 0) {
    const existing = await UserModel.findByUsername(username);
    if (existing) errors.push('Username sudah digunakan, pilih username lain.');
  }

  return { errors, data: { nama, username, password } };
}

const AuthController = {
  loginPage(req, res) {
    if (req.user) return res.redirect(defaultHomeByRole(req.user.role));
    res.render('auth/login', {
      title: 'Login Pelayan',
      halaman: 'login',
      app: config.app,
      next: safeNextUrl(req.query.next, ''),
      errors: [],
      username: '',
    });
  },

  registerPage(req, res) {
    if (req.user) return res.redirect(defaultHomeByRole(req.user.role));
    res.render('auth/register', {
      title: 'Daftar Akun Pelayan',
      halaman: 'register',
      app: config.app,
      errors: [],
      form: { nama: '', username: '' },
    });
  },

  adminLoginPage(req, res) {
    if (req.user && req.user.role === 'pemilik') return res.redirect('/admin');
    res.render('admin/login', {
      title: 'Login Admin / Pemilik',
      halaman: 'admin-login',
      app: config.app,
      next: safeNextUrl(req.query.next, ''),
      errors: [],
      username: '',
    });
  },

  async loginSubmit(req, res) {
    const username = bersihkan(String((req.body && req.body.username) || ''));
    const nextUrl = safeNextUrl(req.body && req.body.next, '');
    const result = await authenticate({
      username,
      password: req.body && req.body.password,
    });

    if (result.errors) {
      return res.status(result.status).render('auth/login', {
        title: 'Login Pelayan',
        halaman: 'login',
        app: config.app,
        next: nextUrl,
        errors: result.errors,
        username,
      });
    }

    setSessionCookie(res, result.user.id);
    return res.redirect(nextUrl || defaultHomeByRole(result.user.role));
  },

  async adminLoginSubmit(req, res) {
    const username = bersihkan(String((req.body && req.body.username) || ''));
    const nextUrl = safeNextUrl(req.body && req.body.next, '');
    const result = await authenticate({
      username,
      password: req.body && req.body.password,
      requiredRole: 'pemilik',
    });

    if (result.errors) {
      return res.status(result.status).render('admin/login', {
        title: 'Login Admin / Pemilik',
        halaman: 'admin-login',
        app: config.app,
        next: nextUrl,
        errors: result.errors,
        username,
      });
    }

    setSessionCookie(res, result.user.id);
    return res.redirect(nextUrl || '/admin');
  },

  async registerSubmit(req, res) {
    const { errors, data } = await validateRegistration(req.body);
    if (errors.length > 0) {
      return res.status(400).render('auth/register', {
        title: 'Daftar Akun Pelayan',
        halaman: 'register',
        app: config.app,
        errors,
        form: { nama: data.nama, username: data.username },
      });
    }

    // Pendaftaran publik selalu membuat akun pelayan (bukan pemilik)
    const user = await UserModel.create({
      nama: data.nama,
      username: data.username,
      passwordHash: hashPassword(data.password),
      role: 'pelayan',
      aktif: true,
    });

    setSessionCookie(res, user.id);
    return res.redirect('/pesanan');
  },

  logout(req, res) {
    clearSessionCookie(res);
    return res.redirect('/');
  },

  async apiLogin(req, res) {
    const result = await authenticate({
      username: req.body && req.body.username,
      password: req.body && req.body.password,
    });
    if (result.errors) {
      return res.status(result.status).json({ status: 'error', pesan: result.errors });
    }
    setSessionCookie(res, result.user.id);
    return res.json({
      status: 'ok',
      data: formatPublicUser(result.user),
      redirect: defaultHomeByRole(result.user.role),
    });
  },

  async apiAdminLogin(req, res) {
    const result = await authenticate({
      username: req.body && req.body.username,
      password: req.body && req.body.password,
      requiredRole: 'pemilik',
    });
    if (result.errors) {
      return res.status(result.status).json({ status: 'error', pesan: result.errors });
    }
    setSessionCookie(res, result.user.id);
    return res.json({
      status: 'ok',
      data: formatPublicUser(result.user),
      redirect: '/admin',
    });
  },

  async apiRegister(req, res) {
    const { errors, data } = await validateRegistration(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ status: 'error', pesan: errors });
    }
    const user = await UserModel.create({
      nama: data.nama,
      username: data.username,
      passwordHash: hashPassword(data.password),
      role: 'pelayan',
      aktif: true,
    });
    setSessionCookie(res, user.id);
    return res.status(201).json({
      status: 'ok',
      data: formatPublicUser(user),
      redirect: '/pesanan',
    });
  },

  apiLogout(req, res) {
    clearSessionCookie(res);
    return res.json({ status: 'ok', pesan: 'Berhasil logout.' });
  },

  apiMe(req, res) {
    if (!req.user) {
      return res.status(401).json({ status: 'error', pesan: ['Belum login.'] });
    }
    return res.json({ status: 'ok', data: formatPublicUser(req.user) });
  },
};

module.exports = AuthController;
