const pool = require('../config/db');
const { hashPassword } = require('../utils/password');

const ROLES = ['pelayan', 'pemilik'];
const PUBLIC_COLS = 'id, nama, username, role, aktif, dibuat';

const idValid = (id) => /^\d+$/.test(String(id)) && Number(id) > 0 && Number(id) <= 2147483647;

const UserModel = {
  ROLES,

  async ensureTableAndSeed() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        nama VARCHAR(100) NOT NULL,
        username VARCHAR(50) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('pelayan', 'pemilik')),
        aktif BOOLEAN NOT NULL DEFAULT TRUE,
        dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM users');
    if (rows[0].n === 0) {
      const ownerPass = process.env.DEFAULT_OWNER_PASSWORD || 'pemilik123';
      const staffPass = process.env.DEFAULT_STAFF_PASSWORD || 'pelayan123';
      await pool.query(
        `INSERT INTO users (nama, username, password_hash, role, aktif)
         VALUES ($1, $2, $3, 'pemilik', TRUE),
                ($4, $5, $6, 'pelayan', TRUE)
         ON CONFLICT (username) DO NOTHING`,
        [
          'Pemilik Ketoprak O-block',
          'pemilik',
          hashPassword(ownerPass),
          'Pelayan Utama',
          'pelayan',
          hashPassword(staffPass),
        ]
      );
      console.log('Tabel users dibuat dan akun awal (pemilik & pelayan) berhasil disiapkan.');
    }
  },

  async findByUsername(username) {
    if (typeof username !== 'string' || !username.trim()) return null;
    const { rows } = await pool.query(
      'SELECT * FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1',
      [username.trim()]
    );
    return rows[0] || null;
  },

  async findById(id) {
    if (!idValid(id)) return null;
    const { rows } = await pool.query(
      `SELECT ${PUBLIC_COLS} FROM users WHERE id = $1 LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  async getAll() {
    const { rows } = await pool.query(`SELECT ${PUBLIC_COLS} FROM users ORDER BY id ASC`);
    return rows;
  },

  async count() {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM users');
    return rows[0].n;
  },

  async countActivePemilik() {
    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS n FROM users WHERE role = 'pemilik' AND aktif = TRUE"
    );
    return rows[0].n;
  },

  async create({ nama, username, passwordHash, role = 'pelayan', aktif = true }) {
    const { rows } = await pool.query(
      `INSERT INTO users (nama, username, password_hash, role, aktif)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${PUBLIC_COLS}`,
      [nama, username, passwordHash, role, aktif]
    );
    return rows[0];
  },

  async update(id, { nama, role, aktif, passwordHash }) {
    if (!idValid(id)) return null;
    const fields = [];
    const values = [];
    let idx = 1;

    if (nama !== undefined) {
      fields.push(`nama = $${idx++}`);
      values.push(nama);
    }
    if (role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(role);
    }
    if (aktif !== undefined) {
      fields.push(`aktif = $${idx++}`);
      values.push(aktif);
    }
    if (passwordHash !== undefined) {
      fields.push(`password_hash = $${idx++}`);
      values.push(passwordHash);
    }
    if (fields.length === 0) return this.findById(id);

    values.push(id);
    const { rows } = await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${idx} RETURNING ${PUBLIC_COLS}`,
      values
    );
    return rows[0] || null;
  },

  async remove(id) {
    if (!idValid(id)) return false;
    const { rowCount } = await pool.query('DELETE FROM users WHERE id = $1', [id]);
    return rowCount > 0;
  },
};

module.exports = UserModel;
