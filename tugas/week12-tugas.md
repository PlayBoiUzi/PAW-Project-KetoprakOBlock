# Tugas Praktikum 12: Implementasi dan Pengujian Keamanan Aplikasi

| | |
|---|---|
| Nama / NIM | M Dzaky Rafi Al Aziz - 20240140185 |
| Project | Ketoprak O-block (Express.js, EJS, PostgreSQL, Gemini) |
| Tanggal pengujian | 2026-12-03 |

> **Catatan:** Seluruh analisis, respons API, dan ke-12 screenshot di folder `tugas/img/` merupakan hasil pengujian langsung pada aplikasi Ketoprak O-block dengan PostgreSQL lokal aktif.
> Halaman lab rentan hanya aktif jika `ENABLE_SECURITY_LAB=true` di `.env` dan hanya bisa diakses dari `127.0.0.1`. Kembalikan ke `false` setelah selesai pengujian.

## Ringkasan temuan

| No | Pengujian | Sebelum perbaikan | Sesudah perbaikan |
|---|---|---|---|
| 1 | Validasi input server-side | Rentan (error 500 saat harga melebihi batas INTEGER PostgreSQL, tipe data tidak diperiksa, JSON rusak memicu stack error) | Aman (HTTP 400 dengan daftar pesan kesalahan terstruktur, data tidak valid tidak masuk ke DB) |
| 2 | Sanitasi input | Rentan (spasi berlebih dan tag HTML seperti `<b>` tersimpan apa adanya) | Aman (spasi dirapikan/di-trim dan tag HTML dihapus oleh `bersihkan()`) |
| 3 | HTML escaping | Aman pada view utama (`<%= %>`), kecuali lab uji `<%- %>` | Aman (`<%= %>` aktif di seluruh view aplikasi; `innerHTML` di `views/pesan.ejs` sudah diganti DOM API aman) |
| 4 | SQL injection | Rentan jika query disambung string manual | Aman (semua query model memakai parameterized query `$1`, `$2`, ... serta validasi ID integer) |
| 5 | XSS (reflected dan stored) | Berpotensi rentan jika output tidak di-escape atau memakai `innerHTML` | Aman (sanitasi input + auto-escape EJS + `textContent`/DOM API + guardrail chat + header keamanan & CSP Report-Only) |

---

## 1. Validasi Input Server-Side

Endpoint uji:
- `POST /api/produk` (memerlukan cookie login `pemilik` lewat `POST /api/auth/admin/login`)
- `POST /api/pesanan` (publik, dikirim langsung lewat Postman/Thunder Client melewati validasi frontend)

| Skenario | Payload | Diharapkan (sesudah perbaikan) | Hasil sebelum perbaikan | Hasil sesudah perbaikan | Tersimpan ke DB? |
|---|---|---|---|---|---|
| Angka sangat besar | `{"nama":"Tes","kategori":"Makanan","harga":99999999999999}` | 400, pesan harga tidak valid | 500 (overflow INTEGER PostgreSQL) | `400`: `{"status":"error","pesan":["Harga harus bilangan bulat antara 0 dan 10000000."]}` | Tidak |
| Satu field kosong | `{"nama":"","kategori":"Makanan","harga":1000}` | 400, pesan nama wajib diisi | Lolos / tersimpan nama kosong | `400`: `{"status":"error","pesan":["Nama produk wajib diisi."]}` | Tidak |
| Tipe data salah | `{"nama":"Tes","kategori":"Makanan","harga":"abc","tersedia":"banyak"}` | 400, pesan tipe tidak valid | 500 (invalid input syntax for integer) | `400`: `{"status":"error","pesan":["Harga harus bilangan bulat antara 0 dan 10000000.","Nilai tersedia harus true atau false."]}` | Tidak |
| Body kosong | `{}` | 400, daftar pesan kesalahan | 500 (NOT NULL constraint violation) | `400`: `{"status":"error","pesan":["Nama produk wajib diisi.","Kategori harus salah satu dari: Makanan, Tambahan, Minuman, Pre-order","Harga harus bilangan bulat antara 0 dan 10000000."]}` | Tidak |
| JSON rusak | `{rusak` | 400, format JSON tidak valid | 500 / HTML error default Express | `400`: `{"status":"error","pesan":["Format JSON tidak valid."]}` | Tidak |

Pengujian tambahan pada endpoint publik `POST /api/pesanan` dengan payload `{"nama":"Tes","items":[{"produkId":1,"qty":99999999999999}]}` menghasilkan `400`: `{"status":"error","pesan":["Jumlah Ketoprak Biasa harus 1 sampai 20."]}`.

Screenshot hasil pengujian:

![validasi angka besar](img/01-validasi-angka-besar.png)
![validasi field kosong](img/01-validasi-field-kosong.png)
![validasi tipe salah](img/01-validasi-tipe-salah.png)
![validasi body kosong](img/01-validasi-body-kosong.png)

Pengamatan:

- **Apakah backend menolak data tidak valid?** Ya, seluruh payload tidak valid ditolak dengan status HTTP `400 Bad Request`.
- **Apakah pesan kesalahan sesuai?** Ya, respons JSON memuat array `pesan` yang menjelaskan field yang salah secara spesifik.
- **Apakah data tidak valid tersimpan ke database?** Tidak, eksekusi berhenti sebelum query `INSERT` dijalankan.
- **Apakah validasi tetap berjalan saat validasi frontend dilewati?** Ya, pengujian via HTTP client langsung (Postman / Thunder Client) membuktikan validasi berjalan di server (`controllers/produkController.js`, `controllers/pesananController.js`, dan error handler di `app.js`).

Mekanisme perbaikan: fungsi `validasi()` di `controllers/produkController.js` dan `create()` di `controllers/pesananController.js` (batas panjang string, batas harga `0..10000000`, pemeriksaan tipe integer/boolean, whitelist kategori), `idValid()` di model (batas `1..2147483647`), serta error handler `entity.parse.failed` & batas ukuran body `50kb` di `app.js`.

---

## 2. Sanitasi Input

| Input | Sebelum diproses | Sesudah diproses (tersimpan di DB) |
|---|---|---|
| Spasi di depan dan belakang | `"  Rizki Ramadan  "` | `"Rizki Ramadan"` |
| Markup HTML | `"<b>tes</b>"` | `"tes"` |

Screenshot hasil pengujian:

![sanitasi spasi](img/02-sanitasi-spasi.png)
![sanitasi html](img/02-sanitasi-html.png)

Pengamatan:

- **Apakah spasi tidak perlu di awal dan akhir dihilangkan?** Ya, spasi di awal/akhir dihapus (`.trim()`) dan spasi ganda di tengah dirapikan menjadi satu spasi (`replace(/\s+/g, ' ')`).
- **Bagaimana markup HTML ditangani?** Tag HTML lengkap (`<[^>]*>`) serta sisa karakter `<` dan `>` serta karakter kontrol (`\u0000-\u001F\u007F`) dihapus sebelum validasi panjang dan penyimpanan ke PostgreSQL. Jika input hanya berisi tag kosong seperti `<b></b>`, hasilnya menjadi string kosong dan otomatis ditolak oleh validasi wajib isi.
- **Apakah hasilnya sesuai kebutuhan aplikasi?** Ya, nama pelanggan, produk, dan username menjadi bersih tanpa merusak teks normal.
- **Apakah makna input yang valid tetap terjaga?** Ya, huruf, angka, dan tanda baca normal pada nama/deskripsi tetap utuh.

Mekanisme: fungsi `bersihkan()` di `utils/sanitize.js` dipadukan dengan auto-escape saat output (defense in depth).

---

## 3. HTML Escaping

Payload:

```html
<b>apa gitu</b>
<img src=x onerror=alert(1)>
```

Halaman uji: `/keamanan?input=...` (khusus lab lokal, aktif hanya jika `ENABLE_SECURITY_LAB=true`).

| Jenis output EJS | Sintaks | Hasil di browser |
|---|---|---|
| Auto-escape | `<%= input %>` | Tampil sebagai teks literal `<b>apa gitu</b>` dan `<img src=x onerror=alert(1)>` (di-escape menjadi `&lt;b&gt;...&lt;/b&gt;`, script tidak jalan) |
| Raw HTML | `<%- input %>` | Tag `<b>` membuat teks menjadi **apa gitu** (tebal), dan tag `<img>` diproses browser sehingga `onerror=alert(1)` dieksekusi |

Screenshot hasil pengujian (dengan `ENABLE_SECURITY_LAB=true`):

![perbandingan escape](img/03-escape-vs-raw.png)

Pengamatan:

- **Apakah tag `<b>` tampil sebagai teks atau membuat tulisan tebal?** Pada `<%= input %>` tampil sebagai teks biasa; pada `<%- input %>` membuat tulisan menjadi tebal.
- **Apakah elemen gambar diproses browser?** Pada `<%= input %>` tidak diproses (hanya teks); pada `<%- input %>` browser merender elemen `<img>` dan memicu event `onerror`.
- **Apa perbedaan `<%= %>` dan `<%- %>`?** `<%= %>` melakukan HTML entity encoding (`<` menjadi `&lt;`, `>` menjadi `&gt;`, dsb.), sedangkan `<%- %>` merender string langsung sebagai HTML mentah.
- **Kenapa output input pengguna sebaiknya memakai auto-escape secara default?** Untuk mencegah browser menafsirkan data input pengguna sebagai markup HTML atau kode JavaScript aktif (XSS).

Audit view (perintah PowerShell dan hasilnya):

```powershell
Select-String -Path views\*.ejs,views\partials\*.ejs,views\auth\*.ejs,views\admin\*.ejs -Pattern "<%-"
Select-String -Path views\*.ejs,views\partials\*.ejs,views\auth\*.ejs,views\admin\*.ejs -Pattern "innerHTML"
```

Hasil audit pada codebase saat ini:
- Pencarian `<%-` hanya menemukan `include(...)` untuk partial (`head`, `nav`, `footer`) serta 1 baris sengaja rentan pada lab pengujian: `views\keamanan.ejs:21` (`<%- input %>`).
- Pencarian `innerHTML` menghasilkan **0 temuan** setelah `views/pesan.ejs` diperbaiki dari `hasil.innerHTML = pesan` menjadi manipulasi DOM aman (`createElement` dan `textContent`).

---

## 4. SQL Injection

Payload: `' OR '1'='1`

Halaman uji:
- Lab perbandingan: `/keamanan/sql-injection?q=...` (menampilkan kolom AMAN dan RENTAN berdampingan saat `ENABLE_SECURITY_LAB=true`).
- Fitur pencarian aplikasi: `GET /api/produk?cari=...` (publik) dan `/admin/produk?cari=...` (khusus pemilik).

| Langkah | Kolom AMAN | Kolom RENTAN |
|---|---|---|
| Cari `' OR '1'='1` | `0` produk (diperlakukan sebagai teks pencarian biasa) | Seluruh produk di tabel tampil (kondisi `'1'='1'` selalu bernilai `TRUE`) |
| Cari `ketoprak` (pembanding) | Menampilkan produk yang mengandung kata `ketoprak` | Menampilkan produk yang mengandung kata `ketoprak` |

Query pada kolom RENTAN (lihat `controllers/labController.js:21`):
`SELECT * FROM produk WHERE nama ILIKE '%' OR '1'='1%'`

Screenshot hasil pengujian (dengan `ENABLE_SECURITY_LAB=true`):

![sql injection aman vs rentan](img/04-sql-injection-lab.png)
![pencarian asli /api/produk](img/04-pencarian-produk.png)

Perbandingan implementasi:

- **AMAN (dipakai di aplikasi, `models/produkModel.js`)**: wildcard `%`, `_`, `\` di-escape terlebih dahulu, lalu query dijalankan dengan parameter `$1`:
  `pool.query('SELECT * FROM produk WHERE nama ILIKE $1 OR deskripsi ILIKE $1 ORDER BY id', ['%' + aman + '%'])`
- **RENTAN (hanya di halaman lab `controllers/labController.js`)**:
  `pool.query("SELECT * FROM produk WHERE nama ILIKE '%" + q + "%'")` — tanda kutip tunggal menutup string SQL lebih awal sehingga `' OR '1'='1` mengubah logika `WHERE`.

Pengamatan:

- **Apakah SQL injection mempengaruhi hasil pencarian?** Pada fitur pencarian asli (`/api/produk?cari=` dan `/admin/produk?cari=`), tidak; payload mengembalikan 0 hasil karena tidak ada produk bernama `' OR '1'='1`.
- **Apakah backend memakai parameterized query?** Ya, seluruh query pada `ProdukModel`, `PesananModel`, dan `UserModel` menggunakan parameterized query (`$1`, `$2`, ...).
- **Apakah input diperlakukan sebagai data, bukan bagian dari perintah SQL?** Ya, driver `pg` mengirim parameter terpisah dari struktur perintah SQL sehingga karakter kutip tidak dapat memecah sintaks query.

---

## 5. XSS (Cross-Site Scripting)

Payload: `<script>alert('XSS dari ' + document.cookie)</script>`

Pengujian dilakukan hanya di project lokal.

**Reflected XSS**

| Tempat input | Hasil di halaman | Script dijalankan? |
|---|---|---|
| Chat AI (`/chat`) | Pesan user dirender via `isi.textContent = teks` sebagai teks biasa; guardrail backend menolak kata `script` (`ditolak: true`) dan membalas pesan penolakan sopan | Tidak |
| Nama pelanggan di `/pesan`, tampil di `/pesanan` | Tag `<script>` dan `</script>` dihapus oleh `bersihkan()` saat disimpan, tersisa teks `alert('XSS dari ' + document.cookie)` dan di-escape oleh `<%= p.nama %>` | Tidak |
| Kolom cari di `/admin/produk?cari=` (atau `/produk?cari=`) | `bersihkan()` menghapus tag `<script>`, lalu nilai `cari` di-escape oleh `<%= cari %>` | Tidak |
| Lab raw HTML `/keamanan?input=...` (`<%- %>`) | Script disisipkan sebagai HTML mentah pada blok uji ke-2 (sengaja rentan untuk demonstrasi lab lokal) | Ya (khusus blok raw lab) |

**Stored XSS** (payload ditanam langsung ke database lewat pgAdmin, lalu dilihat di aplikasi):

```sql
INSERT INTO produk (nama, kategori, harga, deskripsi, kustomisasi, tersedia)
VALUES ('<script>alert("Stored XSS dari nama produk")</script>', 'Makanan', 1000, '', '{}', TRUE);
```

| Halaman | Hasil | Script dijalankan? |
|---|---|---|
| `/admin/produk` (`/produk`) | Nama tampil sebagai teks literal `<script>alert("Stored XSS dari nama produk")</script>` karena auto-escape `<%= p.nama %>` | Tidak |
| `/pesan` | Tampil sebagai teks biasa pada daftar menu (`<%= p.nama %>`) | Tidak |
| `/` (beranda) | Tampil sebagai teks biasa pada kartu menu (`<%= p.nama %>`) | Tidak |

Data uji dihapus setelah pengujian: `DELETE FROM produk WHERE nama LIKE '<script>%';`

Screenshot hasil pengujian:

![xss chat](img/05-xss-chat.png)
![xss pesanan](img/05-xss-pesanan.png)
![stored xss produk](img/05-stored-xss-produk.png)

Pengamatan:

- **Apakah script dijalankan browser atau hanya tampil sebagai teks?** Pada seluruh halaman aplikasi produksi, script tidak pernah dijalankan dan hanya tampil sebagai teks biasa (atau tag-nya sudah terhapus sebelum disimpan).
- **Apakah aplikasi melakukan escaping/sanitasi pada pesan yang ditampilkan?** Ya, input disanitasi dengan `bersihkan()` dan output selalu di-escape memakai `<%= %>` di EJS serta `textContent` / DOM API di JavaScript client.
- **Apakah balasan chat AI juga ditampilkan dengan aman?** Ya, `views/chat.ejs` menampilkan pesan pengguna maupun balasan Gemini menggunakan `isi.textContent = teks`, dan `views/pesan.ejs` juga sudah bebas dari `innerHTML`.
- **Apakah ada perlindungan tambahan seperti CSP?** Ya, `middlewares/securityHeaders.js` menambahkan `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, dan `Content-Security-Policy-Report-Only`.

---

## 6. Analisis Hasil Pengujian

| Pertanyaan | Jawaban |
|---|---|
| Input yang berhasil ditolak atau diproses dengan aman | Angka harga/qty sangat besar (`400`), field kosong (`400`), tipe data salah (`400`), body `{}` (`400`), JSON rusak (`400`), spasi berlebih & markup HTML (dibersihkan `bersihkan()`), payload SQLi `' OR '1'='1` (0 hasil pada pencarian asli), dan payload XSS `<script>` (tampil sebagai teks/ditolak guardrail). |
| Bagian yang sempat rentan | (1) Sebelum perbaikan Week 12: endpoint produk/pesanan belum memvalidasi batas integer dan tipe data, serta belum ada sanitasi input; (2) Pada `views/pesan.ejs` masih sempat memakai `hasil.innerHTML` untuk merender kotak status pesanan; (3) Halaman `/produk` dan `/pesanan` sebelumnya belum dibatasi autentikasi role. |
| Penyebab kerentanan | Mengandalkan validasi HTML frontend saja, penggunaan `innerHTML` di client script, serta belum adanya middleware autentikasi/otorisasi sebelum fitur login & admin ditambahkan. |
| Mekanisme perlindungan yang dipakai | Validasi server-side ketat, sanitasi `bersihkan()`, parameterized query PostgreSQL (`$1`, `$2`), auto-escape EJS (`<%= %>`), DOM API (`textContent`/`createElement`), guardrail AI, security headers (`middlewares/securityHeaders.js`), serta autentikasi cookie `HttpOnly` bertanda tangan HMAC dan proteksi role (`pelayan`/`pemilik`). |
| Perlindungan yang masih perlu ditambahkan | Rate limiting pada endpoint login & chat AI untuk mencegah brute-force/spam, serta mengaktifkan `Content-Security-Policy` penuh (memindahkan script inline ke file JS eksternal atau memakai nonce). |

## 7. Perbaikan dan Pengujian Ulang

| Kerentanan | Sebelum perbaikan | Perbaikan (file) | Sesudah perbaikan |
|---|---|---|---|
| Overflow integer & input invalid API | Error 500 PostgreSQL / data rusak tersimpan | `controllers/produkController.js`, `controllers/pesananController.js`, `app.js` | HTTP `400` dengan pesan validasi jelas, DB tetap bersih |
| Tag HTML & spasi kotor masuk ke DB | Teks `<b>tes</b>` dan spasi berlebih tersimpan mentah | `utils/sanitize.js` + pemanggilan `bersihkan()` di controller | Tag HTML dibuang (`tes`), spasi di-trim sebelum disimpan |
| Penggunaan `innerHTML` pada `views/pesan.ejs` | Potensi DOM-XSS jika pesan error berasal dari input mentah | `views/pesan.ejs` (`tampilErrorList` & `tampilSukses` memakai `createElement`/`textContent`) | Audit `Select-String -Pattern "innerHTML"` menghasilkan 0 temuan |

## Kesimpulan

Melalui pengujian keamanan pada Ketoprak O-block, terlihat bahwa validasi frontend saja tidak cukup karena dapat dilewati langsung melalui HTTP client seperti Postman atau Thunder Client. Dengan menerapkan validasi tipe dan batas nilai di backend, sanitasi input (`bersihkan()`), parameterized query PostgreSQL untuk mencegah SQL injection, serta auto-escape EJS dan DOM API (`textContent`) untuk mencegah XSS, aplikasi mampu menolak atau menetralkan payload berbahaya secara konsisten. Halaman lab rentan hanya dipakai untuk pembelajaran di localhost dan harus dimatikan (`ENABLE_SECURITY_LAB=false`) setelah pengujian selesai.

## Catatan keamanan lab

Halaman `/keamanan` dan `/keamanan/sql-injection` serta `controllers/labController.js` hanya dimuat jika `ENABLE_SECURITY_LAB=true`. Saat flag aktif, server hanya menerima koneksi dari `127.0.0.1`. Setelah pengujian selesai, kembalikan flag di `.env` ke `false`.
