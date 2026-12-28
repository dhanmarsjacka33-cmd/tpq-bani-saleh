# Mutabaah TPQ Bani Saleh

Frontend aplikasi manajemen dan mutabaah pembelajaran TPQ Bani Saleh Cicadas. GitHub Pages menyajikan antarmuka statis; data tetap diproses melalui Google Apps Script pada URL `API_URL`.

## Struktur repository

- `index.html` — antarmuka aplikasi dan pemanggilan API.
- `manifest.json` — metadata instalasi PWA.
- `sw.js` — cache app shell dan fallback dokumen saat offline.
- `BACKEND_REQUIRED.md` — status patch backend dan langkah penerapan.

## UX dan performa pada branch perbaikan

- Presensi dimulai dari status **Belum Diisi**, bukan otomatis Hadir.
- Roster presensi dibagi menjadi 30 santri per halaman; form poin/setoran individual 15 per halaman.
- Daftar santri tidak menampilkan PIN, dan penghapusan permanen tidak tersedia pada antarmuka.
- Input presensi dan setoran mempertahankan status/materi saat render ulang.
- Poin individual dan setoran individual dikirim melalui satu request batch, termasuk saat setiap santri memiliki materi yang berbeda.
- Beranda guru menggunakan satu request `getHomeData` untuk memuat roster, aturan poin, dan ringkasan dashboard.
- Shell aplikasi tampil lebih cepat setelah login; request data tetap berjalan di latar.
- Request API memiliki batas waktu 20 detik dengan pesan koneksi yang lebih jelas.
- Daftar hasil filter dicache di frontend agar interaksi berikutnya tidak perlu menyortir ulang seluruh roster.
- Google Fonts eksternal dihapus dan diganti font sistem perangkat agar halaman tidak menunggu unduhan font tambahan.
- Presensi melakukan upsert berdasarkan tanggal dan ID santri; penyimpanan Hadir berulang tidak menambah poin otomatis lagi.
- Koreksi status dari Hadir ke status lain membalik poin kehadiran otomatis dan dicatat.
- Sesi santri hanya dapat membuka rapornya sendiri melalui backend.
- Filter tanggal memakai tanggal lokal perangkat, bukan tanggal UTC.
- Service worker memperbarui cache versi shell dan menggunakan network-first untuk navigasi HTML.

## Backend

Patch `Code.gs` diberikan sebagai file terpisah agar konfigurasi spreadsheet tidak dimasukkan ke repository publik. Backend harus diperbarui dan dideploy terlebih dahulu sebelum frontend branch ini diterbitkan. Ikuti langkah di `BACKEND_REQUIRED.md`.

## Catatan penggunaan dan pengujian

Service worker menyimpan app shell agar halaman dapat dibuka kembali saat offline, tetapi **login, pemuatan data, dan penyimpanan tetap memerlukan koneksi internet**. CSS Tailwind masih dimuat melalui CDN; font memakai font sistem perangkat.

Sebelum deploy produksi, uji menggunakan salinan spreadsheet. Minimal uji login guru/santri, roster, presensi harian, koreksi presensi, poin batch, setoran batch per santri, data santri, dan rapor. Setelah backend siap, merge PR #2 untuk menerbitkan frontend GitHub Pages.
