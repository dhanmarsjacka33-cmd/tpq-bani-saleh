# Mutabaah TPQ Bani Saleh

Aplikasi pengelolaan pembelajaran TPQ Bani Saleh Cicadas. GitHub Pages menyajikan antarmuka; Google Apps Script mengelola data dan otorisasi.

## Struktur

- `index.html` — aplikasi web mobile-first.
- `Code.gs` — backend Google Apps Script; ID spreadsheet tidak disimpan di source publik.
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

## Prinsip tampilan dan pengalaman guru

Antarmuka menggunakan pola aplikasi kelas yang mudah dipindai: identitas kelas selalu terlihat, navigasi inti konsisten, ringkasan visual singkat, dan satu tindakan utama yang jelas. Inspirasi alur dan pendekatan kelas diambil dari ClassDojo, tetapi warna, komponen, dan konten disesuaikan untuk kebutuhan Mutabaah TPQ Bani Saleh. Fitur komunikasi keluarga/portofolio ClassDojo tidak ditiru sebagai fitur semu.

## Kecepatan dan keamanan

- Roster dipaginasi dan hasil filter di-cache pada browser.
- Font eksternal dihilangkan; antarmuka memakai font sistem.\n- Tailwind Play CDN dimuat secara defer agar tidak memblokir parsing halaman.\n- Roster diurutkan sekali saat data berubah; pencarian berikutnya hanya menyaring hasil terurut yang tersimpan.\n- Cache PWA dinaikkan ke v5 untuk shell tampilan terbaru.
- Beranda memakai satu panggilan `getHomeData`.
- Poin dan setoran batch menggunakan request ID untuk melindungi pengiriman ulang dengan payload sama.
- Presensi memakai upsert berdasarkan tanggal kegiatan dan ID santri; koreksi Hadir menyesuaikan poin otomatis.
- PIN/password tidak dipaparkan ke frontend roster.

## Pemeriksaan

Jalankan:

```bash
node scripts/check-frontend.js
```

Source backend `Code.gs` tersedia di repository tanpa ID spreadsheet. Uji runtime Apps Script dan spreadsheet produksi tetap harus dilakukan di project GAS yang digunakan aplikasi.

## Penerapan

1. Buat salinan spreadsheet terlebih dahulu.
2. Buka project Apps Script yang menjadi target `API_URL` di aplikasi.
3. Salin source `Code.gs` dari repository ke project Apps Script tersebut.
4. Buka **Project Settings → Script Properties** dan tambahkan properti `SPREADSHEET_ID`. Isi dengan ID spreadsheet TPQ Bani Saleh, yaitu bagian di antara `/d/` dan `/edit` pada URL Google Spreadsheet. Untuk project yang terikat langsung ke spreadsheet, backend juga mencoba mendeteksi spreadsheet aktif dan menyimpannya otomatis.
5. Jangan menyimpan ID spreadsheet di source code atau repository publik.
6. Uji di salinan spreadsheet terlebih dahulu, lalu deploy versi baru melalui **Deploy → Manage deployments → Edit** pada deployment Web App yang sama agar URL `/exec` tidak berubah.
7. Jalankan pemeriksaan PR, review, dan merge ke `main`; GitHub Pages menerbitkan frontend.
8. Refresh PWA pada perangkat dan uji login, sesi, progres, laporan, arsip, serta akun guru.

PWA hanya menyimpan kerangka aplikasi. Login, data, dan penyimpanan tetap memerlukan internet. Jangan menganggap aplikasi produksi sudah berubah sebelum backend dideploy dan frontend di-merge.
