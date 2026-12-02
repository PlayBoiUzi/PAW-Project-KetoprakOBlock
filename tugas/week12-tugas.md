# Tugas Praktikum 12: Implementasi dan Pengujian Keamanan Aplikasi

| | |
|---|---|
| Nama / NIM | M Dzaky Rafi Al Aziz - 20240140185 |
| Project | Ketoprak O-block (Express.js, EJS, PostgreSQL, Gemini) |
| Tanggal pengujian | [ISI] |

> Petunjuk pengisian: ganti semua teks `[ISI ...]` dengan hasil pengamatan kamu sendiri.
> Simpan screenshot di folder `tugas/img/` lalu sesuaikan nama file pada baris gambar.
> Kolom "Diharapkan" adalah rancangan sistem. Kolom "Hasil" harus sesuai yang benar-benar terjadi saat diuji.
> Halaman lab rentan hanya aktif jika `ENABLE_SECURITY_LAB=true` di `.env` dan hanya bisa diakses dari localhost.

## Ringkasan temuan

| No | Pengujian | Sebelum perbaikan | Sesudah perbaikan |
|---|---|---|---|
| 1 | Validasi input server-side | [ISI: aman / rentan] | [ISI] |
| 2 | Sanitasi input | [ISI] | [ISI] |
| 3 | HTML escaping | [ISI] | [ISI] |
| 4 | SQL injection | [ISI] | [ISI] |
| 5 | XSS (reflected dan stored) | [ISI] | [ISI] |

---

## 1. Validasi Input Server-Side

Endpoint: `POST /api/produk` dan `POST /api/pesanan`, dikirim langsung lewat Postman/Thunder Client (melewati validasi frontend).

| Skenario | Payload | Diharapkan (sesudah perbaikan) | Hasil sebelum perbaikan | Hasil sesudah perbaikan | Tersimpan ke DB? |
|---|---|---|---|---|---|
| Angka sangat besar | `{"nama":"Tes","kategori":"Makanan","harga":99999999999999}` | 400, pesan harga tidak valid | [ISI] | [ISI] | [ISI] |
| Satu field kosong | `{"nama":"","kategori":"Makanan","harga":1000}` | 400, pesan nama wajib diisi | [ISI] | [ISI] | [ISI] |
| Tipe data salah | `{"nama":"Tes","kategori":"Makanan","harga":"abc","tersedia":"banyak"}` | 400, pesan tipe tidak valid | [ISI] | [ISI] | [ISI] |
| Body kosong | `{}` | 400, daftar pesan kesalahan | [ISI] | [ISI] | [ISI] |
| JSON rusak | `{rusak` | 400, format JSON tidak valid | [ISI] | [ISI] | [ISI] |

Screenshot:

![validasi angka besar](img/01-validasi-angka-besar.png)
![validasi field kosong](img/01-validasi-field-kosong.png)
![validasi tipe salah](img/01-validasi-tipe-salah.png)
![validasi body kosong](img/01-validasi-body-kosong.png)

Pengamatan:

- Apakah backend menolak data tidak valid? [ISI]
- Apakah pesan kesalahan sesuai? [ISI]
- Apakah data tidak valid tersimpan ke database? (cek `SELECT * FROM produk ORDER BY id;`) [ISI]
- Apakah validasi tetap berjalan saat validasi frontend dilewati? [ISI]

Temuan sebelum perbaikan: [ISI, contoh: harga sangat besar membuat error 500 karena melebihi batas INTEGER PostgreSQL]

Perbaikan: fungsi `validasi()` di `controllers/produkController.js` dan `create()` di `controllers/pesananController.js` (batas panjang, batas harga, pemeriksaan tipe, whitelist kategori), `idValid()` di model (batas ID), serta error handler dan batas ukuran body di `app.js`.

---

## 2. Sanitasi Input

| Input | Sebelum diproses | Sesudah diproses (tersimpan di DB) |
|---|---|---|
| Spasi di depan dan belakang | `"  Rizki Ramadan  "` | [ISI] |
| Markup HTML | `<b>tes</b>` | [ISI] |

Screenshot:

![sanitasi spasi](img/02-sanitasi-spasi.png)
![sanitasi html](img/02-sanitasi-html.png)

Pengamatan:

- Apakah spasi tidak perlu di awal dan akhir dihilangkan? [ISI]
- Bagaimana markup HTML ditangani? [ISI]
- Apakah hasilnya sesuai kebutuhan aplikasi? [ISI]
- Apakah makna input yang valid tetap terjaga? [ISI]

Mekanisme: fungsi `bersihkan()` di `utils/sanitize.js` (buang karakter kontrol, buang tag HTML dan simbol `<` `>`, rapikan spasi, trim). Sanitasi saat input dipadukan dengan auto-escape saat output (defense in depth).

---

## 3. HTML Escaping

Payload:

```
<b>apa gitu</b>
<img src=x onerror=alert(1)>
```

Halaman uji: `/keamanan?input=...` (khusus lab, aktif hanya jika `ENABLE_SECURITY_LAB=true`).

| Jenis output EJS | Sintaks | Hasil di browser |
|---|---|---|
| Auto-escape | `<%= input %>` | [ISI] |
| Raw HTML | `<%- input %>` | [ISI] |

Screenshot:

![perbandingan escape](img/03-escape-vs-raw.png)

Pengamatan:

- Apakah tag `<b>` tampil sebagai teks atau membuat tulisan tebal? [ISI]
- Apakah elemen gambar diproses browser? [ISI]
- Apa perbedaan `<%= %>` dan `<%- %>`? [ISI]
- Kenapa output input pengguna sebaiknya memakai auto-escape secara default? [ISI]

Audit view (perintah dan hasilnya):

```
Select-String -Path views\*.ejs,views\partials\*.ejs -Pattern "<%-"
Select-String -Path views\*.ejs -Pattern "innerHTML"
[ISI hasil perintah]
```

---

## 4. SQL Injection

Payload: `' OR '1'='1`

Halaman uji: `/keamanan/sql-injection?q=...` (menampilkan hasil AMAN dan RENTAN berdampingan). Fitur pencarian asli: `/produk?cari=...` dan `GET /api/produk?cari=...`.

| Langkah | Kolom AMAN | Kolom RENTAN |
|---|---|---|
| Cari `' OR '1'='1` | [ISI: jumlah produk] | [ISI: jumlah produk] |
| Cari `ketoprak` (pembanding) | [ISI] | [ISI] |

Query pada kolom RENTAN (salin dari halaman): `[ISI]`

Screenshot:

![sql injection aman vs rentan](img/04-sql-injection-lab.png)
![pencarian asli /produk](img/04-pencarian-produk.png)

Perbandingan implementasi:

- AMAN (dipakai di aplikasi): `pool.query('SELECT * FROM produk WHERE nama ILIKE $1 OR deskripsi ILIKE $1', ['%' + kata + '%'])`. Input dikirim sebagai parameter, bukan bagian dari teks SQL.
- RENTAN (hanya di halaman lab): `pool.query("SELECT * FROM produk WHERE nama ILIKE '%" + q + "%'")`. Tanda kutip di payload menutup string lebih awal, sehingga kondisi `'1'='1'` selalu benar.

Pengamatan:

- Apakah SQL injection mempengaruhi hasil pencarian? [ISI]
- Apakah backend memakai parameterized query? [ISI]
- Apakah input diperlakukan sebagai data, bukan bagian dari perintah SQL? [ISI]

---

## 5. XSS (Cross-Site Scripting)

Payload: `<script>alert('XSS dari ' + document.cookie)</script>`

Pengujian dilakukan hanya di project lokal.

**Reflected XSS**

| Tempat input | Hasil di halaman | Script dijalankan? |
|---|---|---|
| Chat AI (`/chat`) | [ISI] | [ISI] |
| Nama pelanggan di `/pesan`, tampil di `/pesanan` | [ISI] | [ISI] |
| Kolom cari di `/produk?cari=` | [ISI] | [ISI] |
| Lab raw HTML `/keamanan` (output `<%- %>`) | [ISI] | [ISI] |

**Stored XSS** (payload ditanam langsung ke database lewat pgAdmin, lalu dilihat di aplikasi):

```sql
INSERT INTO produk (nama, kategori, harga, deskripsi, kustomisasi, tersedia)
VALUES ('<script>alert("Stored XSS dari nama produk")</script>', 'Makanan', 1000, '', '{}', TRUE);
```

| Halaman | Hasil | Script dijalankan? |
|---|---|---|
| `/produk` | [ISI] | [ISI] |
| `/pesan` | [ISI] | [ISI] |
| `/` (beranda) | [ISI] | [ISI] |

Data uji dihapus setelah pengujian: `DELETE FROM produk WHERE nama LIKE '<script>%';`

Screenshot:

![xss chat](img/05-xss-chat.png)
![xss pesanan](img/05-xss-pesanan.png)
![stored xss produk](img/05-stored-xss-produk.png)

Pengamatan:

- Apakah script dijalankan browser atau hanya tampil sebagai teks? [ISI]
- Apakah aplikasi melakukan escaping/sanitasi pada pesan yang ditampilkan? [ISI]
- Apakah balasan chat AI juga ditampilkan dengan aman? [ISI]
- Apakah ada perlindungan tambahan seperti CSP? [ISI: header `Content-Security-Policy-Report-Only` dan `X-Content-Type-Options` dari `middlewares/securityHeaders.js`; CSP masih mode laporan karena halaman memakai script inline]

---

## 6. Analisis Hasil Pengujian

| Pertanyaan | Jawaban |
|---|---|
| Input yang berhasil ditolak atau diproses dengan aman | [ISI] |
| Bagian yang sempat rentan | [ISI] |
| Penyebab kerentanan | [ISI] |
| Mekanisme perlindungan yang dipakai | [ISI] |
| Perlindungan yang masih perlu ditambahkan | [ISI, contoh: rate limiting, CSP ketat dengan nonce, autentikasi untuk halaman Kelola produk] |

## 7. Perbaikan dan Pengujian Ulang

| Kerentanan | Sebelum perbaikan | Perbaikan (file) | Sesudah perbaikan |
|---|---|---|---|
| [ISI] | [ISI + screenshot] | [ISI] | [ISI + screenshot] |

## Kesimpulan

[ISI: 3-5 kalimat tentang apa yang dipelajari dan kondisi keamanan project sekarang]

## Catatan keamanan lab

Halaman `/keamanan` dan `/keamanan/sql-injection` serta `controllers/labController.js` hanya dimuat jika `ENABLE_SECURITY_LAB=true`. Saat flag aktif, server hanya menerima koneksi dari `127.0.0.1`. Setelah pengujian selesai, flag dikembalikan ke `false`.
