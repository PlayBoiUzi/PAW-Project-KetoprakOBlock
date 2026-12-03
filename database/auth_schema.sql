-- Tabel akun internal (pelayan & pemilik)
-- Tabel ini juga dibuat otomatis saat server dijalankan lewat UserModel.ensureTableAndSeed().
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('pelayan', 'pemilik')),
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
