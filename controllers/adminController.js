const UserModel = require('../models/userModel');
const ProdukModel = require('../models/produkModel');
const PesananModel = require('../models/pesananModel');
const config = require('../config/config');
const { formatRupiah } = require('../utils/format');
const { bersihkan } = require('../utils/sanitize');
const { hashPassword } = require('../utils/password');

const POLA_USERNAME = /^[a-zA-Z0-9_]{3,30}$/;

function ambilBoolean(nilai, fallback = true) {
  if (nilai === undefined) return fallback;
  if (typeof nilai === 'boolean') return nilai;
  if (nilai === 'true') return true;
  if (nilai === 'false') return false;
  return null;
}

const AdminController = {
  async dashboard(req, res) {
    const [ringkasan, totalProduk, totalPesanan, users] = await Promise.all([
      PesananModel.ringkasanHariIni(),
      ProdukModel.count(),
      PesananModel.count(),
      UserModel.getAll(),
    ]);

    const totalPelayan = users.filter((u) => u.role === 'pelayan').length;
    const totalPemilik = users.filter((u) => u.role === 'pemilik').length;

    res.render('admin/dashboard', {
      title: 'Dashboard Admin',
      halaman: 'admin',
      app: config.app,
      ringkasan,
      totalProduk,
      totalPesanan,
      totalPelayan,
      totalPemilik,
      formatRupiah,
    });
  },

  async produkPage(req, res) {
    const cari = bersihkan(String(req.query.cari || '')).slice(0, 100);
    res.render('produk', {
      title: 'Kelola Produk',
      halaman: 'produk',
      app: config.app,
      produk: cari ? await ProdukModel.cari(cari) : await ProdukModel.getAll(),
      cari,
      formatRupiah,
    });
  },

  async usersPage(req, res) {
    res.render('admin/users', {
      title: 'Kelola Akun Staff',
      halaman: 'admin-users',
      app: config.app,
      users: await UserModel.getAll(),
    });
  },

  async listUsers(req, res) {
    res.json(await UserModel.getAll());
  },

  async createUser(req, res) {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const nama = bersihkan(body.nama);
    const username = bersihkan(body.username);
    const password = typeof body.password === 'string' ? body.password : '';
    const role = bersihkan(body.role || 'pelayan');
    const aktif = ambilBoolean(body.aktif, true);
    const errors = [];

    if (!nama) errors.push('Nama wajib diisi.');
    else if (nama.length < 2 || nama.length > 100) errors.push('Nama harus 2 sampai 100 karakter.');

    if (!username) errors.push('Username wajib diisi.');
    else if (!POLA_USERNAME.test(username)) {
      errors.push('Username harus 3-30 karakter (huruf, angka, atau underscore).');
    }

    if (password.length < 6 || password.length > 100) {
      errors.push('Password harus 6 sampai 100 karakter.');
    }

    if (!UserModel.ROLES.includes(role)) {
      errors.push('Role harus salah satu dari: ' + UserModel.ROLES.join(', '));
    }

    if (aktif === null) errors.push('Status aktif harus true atau false.');

    if (errors.length === 0) {
      const existing = await UserModel.findByUsername(username);
      if (existing) errors.push('Username sudah digunakan.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ status: 'error', pesan: errors });
    }

    const user = await UserModel.create({
      nama,
      username,
      passwordHash: hashPassword(password),
      role,
      aktif,
    });
    return res.status(201).json({ status: 'ok', data: user });
  },

  async updateUser(req, res) {
    const target = await UserModel.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ status: 'error', pesan: ['Akun tidak ditemukan.'] });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const errors = [];

    const nama = body.nama !== undefined ? bersihkan(body.nama) : target.nama;
    const role = body.role !== undefined ? bersihkan(body.role) : target.role;
    const aktif = body.aktif !== undefined ? ambilBoolean(body.aktif) : target.aktif;
    const password = typeof body.password === 'string' ? body.password : '';

    if (!nama) errors.push('Nama wajib diisi.');
    else if (nama.length < 2 || nama.length > 100) errors.push('Nama harus 2 sampai 100 karakter.');

    if (!UserModel.ROLES.includes(role)) {
      errors.push('Role harus salah satu dari: ' + UserModel.ROLES.join(', '));
    }

    if (aktif === null) errors.push('Status aktif harus true atau false.');

    if (password && (password.length < 6 || password.length > 100)) {
      errors.push('Password baru harus 6 sampai 100 karakter.');
    }

    // Mencegah pemilik menonaktifkan atau menurunkan role dirinya sendiri
    if (target.id === req.user.id && (role !== 'pemilik' || aktif === false)) {
      errors.push('Anda tidak dapat menonaktifkan atau mengubah role akun Anda sendiri.');
    }

    // Pastikan selalu ada minimal 1 pemilik aktif
    if (target.role === 'pemilik' && target.aktif && (role !== 'pemilik' || aktif === false)) {
      const jumlahPemilik = await UserModel.countActivePemilik();
      if (jumlahPemilik <= 1) {
        errors.push('Harus ada minimal satu akun pemilik yang aktif.');
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ status: 'error', pesan: errors });
    }

    const updated = await UserModel.update(target.id, {
      nama,
      role,
      aktif,
      passwordHash: password ? hashPassword(password) : undefined,
    });
    return res.json({ status: 'ok', data: updated });
  },

  async deleteUser(req, res) {
    const target = await UserModel.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ status: 'error', pesan: ['Akun tidak ditemukan.'] });
    }
    if (target.id === req.user.id) {
      return res.status(400).json({ status: 'error', pesan: ['Tidak dapat menghapus akun Anda sendiri.'] });
    }
    if (target.role === 'pemilik' && target.aktif) {
      const jumlahPemilik = await UserModel.countActivePemilik();
      if (jumlahPemilik <= 1) {
        return res.status(400).json({ status: 'error', pesan: ['Tidak dapat menghapus pemilik aktif terakhir.'] });
      }
    }

    await UserModel.remove(target.id);
    return res.json({ status: 'ok', pesan: 'Akun berhasil dihapus.' });
  },
};

module.exports = AdminController;
