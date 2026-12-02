const ProdukModel = require('../models/produkModel');
const { bersihkan } = require('../utils/sanitize');

const KATEGORI = ['Makanan', 'Tambahan', 'Minuman', 'Pre-order'];
const BATAS = {
  nama: 100,
  deskripsi: 500,
  kustomisasiItem: 50,
  kustomisasiJumlah: 10,
  harga: 10000000,
  cari: 100,
};

function ambilAngka(nilai) {
  if (typeof nilai === 'number') return nilai;
  if (typeof nilai === 'string' && /^\d+$/.test(nilai.trim())) return Number(nilai.trim());
  return NaN;
}

function ambilBoolean(nilai) {
  if (nilai === undefined) return true;
  if (typeof nilai === 'boolean') return nilai;
  if (nilai === 'true') return true;
  if (nilai === 'false') return false;
  return null; // tidak valid
}

// Validasi + sanitasi body, kembalikan { errors, data }
function validasi(body) {
  const sumber = body && typeof body === 'object' ? body : {};
  const errors = [];

  const nama = bersihkan(sumber.nama);
  const kategori = bersihkan(sumber.kategori);
  const deskripsi = bersihkan(sumber.deskripsi);
  const harga = ambilAngka(sumber.harga);
  const tersedia = ambilBoolean(sumber.tersedia);

  let kustomisasi = sumber.kustomisasi === undefined ? [] : sumber.kustomisasi;
  if (typeof kustomisasi === 'string') kustomisasi = kustomisasi.split(',');
  if (!Array.isArray(kustomisasi)) {
    errors.push('Kustomisasi harus berupa daftar teks.');
    kustomisasi = [];
  }
  kustomisasi = kustomisasi.map(bersihkan).filter(Boolean);

  if (!nama) errors.push('Nama produk wajib diisi.');
  else if (nama.length > BATAS.nama) errors.push(`Nama produk maksimal ${BATAS.nama} karakter.`);

  if (!KATEGORI.includes(kategori)) errors.push('Kategori harus salah satu dari: ' + KATEGORI.join(', '));

  if (!Number.isInteger(harga) || harga < 0 || harga > BATAS.harga) {
    errors.push(`Harga harus bilangan bulat antara 0 dan ${BATAS.harga}.`);
  }

  if (deskripsi.length > BATAS.deskripsi) errors.push(`Deskripsi maksimal ${BATAS.deskripsi} karakter.`);
  if (tersedia === null) errors.push('Nilai tersedia harus true atau false.');
  if (kustomisasi.length > BATAS.kustomisasiJumlah) {
    errors.push(`Kustomisasi maksimal ${BATAS.kustomisasiJumlah} item.`);
  }
  if (kustomisasi.some((k) => k.length > BATAS.kustomisasiItem)) {
    errors.push(`Tiap kustomisasi maksimal ${BATAS.kustomisasiItem} karakter.`);
  }

  return { errors, data: { nama, kategori, harga, deskripsi, kustomisasi, tersedia } };
}

const ProdukController = {
  // GET /api/produk  (opsional ?cari=kata)
  async list(req, res) {
    if (req.query.cari !== undefined) {
      const kata = bersihkan(String(req.query.cari));
      if (kata.length > BATAS.cari) {
        return res.status(400).json({ status: 'error', pesan: [`Kata kunci maksimal ${BATAS.cari} karakter.`] });
      }
      return res.json(await ProdukModel.cari(kata));
    }
    res.json(await ProdukModel.getAll());
  },

  // GET /api/produk/:id
  async detail(req, res) {
    const produk = await ProdukModel.getById(req.params.id);
    if (!produk) return res.status(404).json({ status: 'error', pesan: ['Produk tidak ditemukan.'] });
    res.json(produk);
  },

  // POST /api/produk
  async create(req, res) {
    const { errors, data } = validasi(req.body);
    if (errors.length) return res.status(400).json({ status: 'error', pesan: errors });
    const baru = await ProdukModel.create(data);
    res.status(201).json({ status: 'ok', data: baru });
  },

  // PUT /api/produk/:id
  async update(req, res) {
    const { errors, data } = validasi(req.body);
    if (errors.length) return res.status(400).json({ status: 'error', pesan: errors });
    const produk = await ProdukModel.update(req.params.id, data);
    if (!produk) return res.status(404).json({ status: 'error', pesan: ['Produk tidak ditemukan.'] });
    res.json({ status: 'ok', data: produk });
  },

  // DELETE /api/produk/:id
  async remove(req, res) {
    const ok = await ProdukModel.remove(req.params.id);
    if (!ok) return res.status(404).json({ status: 'error', pesan: ['Produk tidak ditemukan.'] });
    res.json({ status: 'ok', pesan: 'Produk berhasil dihapus.' });
  },
};

module.exports = ProdukController;
