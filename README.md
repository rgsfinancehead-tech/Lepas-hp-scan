# Lepas Hp Id - Scanner Pengecekan Unit

Scan IMEI memakai **kamera HP**, langsung tersambung ke spreadsheet lewat Apps Script. Situsnya dihosting di **GitHub Pages**, bukan di Google, sehingga izin kamera bekerja normal.

```
HP (kamera) -> situs GitHub Pages -> Apps Script (API) -> Spreadsheet
```

## Isi repository (yang diunggah ke GitHub)
`index.html`, `app.js`, `core.js`, `config.js`, `README.md`.
`Code.gs` **tidak** diunggah ke GitHub; file itu dipasang di Apps Script.

## A. Pasang API di Apps Script
1. Buka spreadsheet **Keuangan_Produksi_ 2026** di laptop. Klik **Ekstensi → Apps Script**.
2. Klik **+** di samping "File" → **Skrip**. Beri nama `Api` lalu tempel seluruh isi `Code.gs`.
3. Di baris `const API_KODE_AKSES = 'GANTI-KODE-RAHASIA';` ganti dengan kode rahasia Anda (minimal 8 karakter, campur huruf dan angka). Kode ini diketik petugas saat masuk.
4. Klik **Simpan**.
5. Klik **Terapkan → Deployment baru**. Klik ikon roda gigi di samping "Pilih jenis" → **Aplikasi web**.
6. Isi: Deskripsi `API Lepas Hp Id`, **Jalankan sebagai: Saya**, **Yang memiliki akses: Siapa saja**. Klik **Terapkan**.
7. Klik **Beri akses**, pilih akun Google Anda, lalu **Lanjutan → Buka ... (tidak aman) → Izinkan**. Ini normal untuk skrip buatan sendiri.
8. Salin **URL aplikasi web** (berakhiran `/exec`).
9. Uji: tempel URL itu di browser. Harus muncul `{"ok":true,"pesan":"API Lepas Hp Id aktif"}`.

Setiap kali `Code.gs` diubah: **Terapkan → Kelola deployment → ikon pensil → Versi: Versi baru → Terapkan**. Tanpa ini, kode lama tetap berjalan.

Skrip `Konfirmasi.gs` lama dan `Api` tidak bentrok, jadi boleh tetap ada.

## B. Pasang situs di GitHub Pages
1. Masuk ke github.com (buat akun gratis bila belum punya).
2. Klik **+ → New repository**. Nama: `lepas-hp-scan`. Pilih **Public**. Klik **Create repository**.
3. Klik **uploading an existing file**, seret lima file: `index.html`, `app.js`, `core.js`, `config.js`, `README.md`. Klik **Commit changes**.
4. Buka `config.js` di GitHub, klik ikon pensil, isi `APPS_SCRIPT_URL: 'URL-/exec-Anda'`, lalu **Commit changes**.
   (Boleh dikosongkan; petugas lalu menempel URL itu sekali di HP masing-masing.)
5. **Settings → Pages**. Di "Build and deployment": Source **Deploy from a branch**, Branch **main**, folder **/ (root)**, klik **Save**.
6. Tunggu 1-3 menit, muat ulang halaman Pages. Alamat situs muncul: `https://<username>.github.io/lepas-hp-scan/`.

## C. Pakai di HP
1. Buka alamat situs di **Chrome (Android)** atau **Safari (iPhone)**, bukan dari dalam WhatsApp.
2. Isi nama dan kode akses, ketuk **Masuk**. Untuk berikutnya HP mengingat login.
3. Pilih tanggal dan cabang. Ketuk **Mulai Scan**, izinkan kamera.
4. Arahkan ke barcode IMEI (di dus atau layar `*#06#`), jarak 10-15 cm. Scan **IMEI 1**.
5. **Cocok**: otomatis Datang, bunyi dan getar. **Beda / kembar / tidak ada**: muncul jendela pilih unit, lalu pilih unit dan Datang atau Return.
6. Ketuk **Konfirmasi**. Status di PEMBELIAN berubah, TGL DATANG terisi, IMEI diganti 15 angka, dan IMEI lama tercatat di tab **LOG PENGECEKAN**. Semua scan juga tampil di tab **SCAN HP**.

## Izin kamera ditolak
- Android: ikon gembok di alamat → Izin → Kamera → Izinkan.
- iPhone: "aA" di alamat → Pengaturan Situs Web → Kamera → Izinkan.
- Jangan buka lewat browser di dalam aplikasi lain.

## Keamanan
- Repository publik membuat kode terlihat orang lain, tetapi **kode akses tidak ada di repository**. Hanya yang tahu kode akses yang bisa membaca atau mengubah data.
- Kode akses ada di `Code.gs` (hanya terlihat oleh yang bisa mengedit spreadsheet). Ganti kode bila ada petugas keluar.
- Bila ingin mengganti kode, ubah di `Code.gs` lalu buat versi deployment baru.

## Cadangan bila kamera tidak membaca
Ketik 15 angka IMEI di kolom di bawah kamera, lalu **Cek**.
