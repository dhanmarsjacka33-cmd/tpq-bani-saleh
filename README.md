# Mutabaah TPQ Bani Saleh

Aplikasi pengelolaan pembelajaran TPQ Bani Saleh Cicadas. GitHub Pages menyajikan antarmuka; Google Apps Script mengelola data dan otorisasi.

## Struktur

- `index.html` — aplikasi web mobile-first.
- `manifest.json` — metadata instalasi PWA.
- `sw.js` — app shell cache dan fallback offline.
- `scripts/check-frontend.js` — pemeriksaan sintaks frontend, endpoint API, rute utama, dan alur transaksi.
- `BACKEND_REQUIRED.md` — status backend, batasan, dan panduan rilis.

## Alur kerja utama

### Sesi pembelajaran
Guru membuka **Sesi**, memilih kelompok melalui filter kelas, mengisi presensi, lalu melanjutkan ke catatan pembelajaran untuk santri yang hadir. Materi dapat diterapkan serentak, kemudian detail setiap santri dapat disesuaikan.

Jenis materi terstruktur:
- Iqra: jilid dan halaman.
- Al-Qur'an: juz, surah, ayat awal dan ayat akhir.
- Hafalan: jenis materi dan detail hafalan.

Hasil individual menggunakan status Lancar, Ada Koreksi, dan Perlu Ulang. Poin apresiasi tetap menjadi fitur pendukung, bukan ukuran utama kualitas belajar.

### Progres dan laporan
- Progres santri menampilkan riwayat pembelajaran per tanggal kegiatan serta distribusi status.
- Rapor menampilkan kehadiran, grafik poin, kalender, dan seluruh setoran pada periode terpilih.
- Laporan kehadiran dan setoran memiliki filter periode; laporan setoran menampilkan catatan individual, status, kelas, dan catatan guru.

### Administrasi
- Profil santri menyimpan program, kelas/halaqah, jenis kelamin, tanggal lahir, nama wali, dan WhatsApp wali.
- PIN santri baru dibuat otomatis bila tidak diisi dan ditampilkan satu kali setelah dibuat.
- Santri dapat diarsipkan/dipulihkan tanpa menghapus riwayat.
- Admin dapat mengelola akun guru/admin dan menetapkan kelas tugas. Pembatasan kelas tetap ditegakkan di backend.

## Kecepatan dan keamanan

- Roster dipaginasi dan hasil filter di-cache pada browser.
- Font eksternal dihilangkan; antarmuka memakai font sistem.
- Beranda memakai satu panggilan `getHomeData`.
- Poin dan setoran batch menggunakan request ID untuk melindungi pengiriman ulang dengan payload sama.
- Presensi memakai upsert berdasarkan tanggal kegiatan dan ID santri; koreksi Hadir menyesuaikan poin otomatis.
- PIN/password tidak dipaparkan ke frontend roster.

## Pemeriksaan

Jalankan:

```bash
node scripts/check-frontend.js
```

Pemeriksaan backend rilis dilakukan dengan harness simulasi terpisah (file privat, tidak disimpan di repository karena backend mengandung konfigurasi spreadsheet). Pengujian simulasi mencakup login dan throttling, pembatasan akses peran/kelas, presensi, koreksi poin, transaksi idempotent, laporan periode, serta arsip dan pemulihan.

## Penerapan

1. Buat salinan spreadsheet.
2. Perbarui Apps Script dengan file rilis `Code.gs` yang disediakan terpisah.
3. Uji di salinan spreadsheet dan deploy versi baru pada deployment Web App yang sama.
4. Jalankan pemeriksaan PR dan review perubahan.
5. Merge ke `main`; GitHub Pages menerbitkan frontend.
6. Refresh PWA pada perangkat dan uji login, sesi, progres, laporan, arsip, serta akun guru.

PWA hanya menyimpan kerangka aplikasi. Login, data, dan penyimpanan tetap memerlukan internet. Jangan menganggap aplikasi produksi sudah berubah sebelum backend dideploy dan frontend di-merge.
