# Mutabaah TPQ Bani Saleh

Frontend aplikasi manajemen dan mutabaah pembelajaran TPQ Bani Saleh Cicadas.

## Struktur repository

- `index.html` — antarmuka aplikasi dan pemanggilan API.
- `manifest.json` — metadata instalasi PWA.
- `sw.js` — cache app shell dan fallback dokumen saat offline.
- `BACKEND_REQUIRED.md` — pekerjaan backend yang masih memerlukan akses ke Google Apps Script dan struktur spreadsheet.

## Perubahan UX pada branch perbaikan

- Presensi baru dimulai dari status **Belum Diisi**, bukan otomatis Hadir.
- Presensi hanya mengirim roster yang sedang terlihat berdasarkan filter kelas.
- Penyimpanan presensi dicegah bila masih ada status yang belum dipilih atau presensi gagal dimuat.
- Input setoran memvalidasi halaman Iqra dan rentang ayat Al-Quran.
- Setoran/poin individual mengelompokkan entri identik agar dapat mengurangi jumlah request API.
- Input rapor memvalidasi rentang tanggal dan tidak memuat ulang server setiap kali tanggal diubah.
- Tanggal dan kalender memakai tanggal lokal perangkat, bukan tanggal UTC.
- Daftar santri tidak lagi menampilkan PIN; penghapusan permanen dinonaktifkan pada antarmuka.
- Semua kelas ditampilkan pada ringkasan dashboard, bukan hanya kelas Iqra/Al-Quran.
- Login santri mendapat navigasi pribadi untuk Beranda dan Rapor; menu guru/admin serta daftar santri disembunyikan pada antarmuka santri.
- Sesi santri tidak meminta roster umum; frontend hanya membentuk profil ringkas dari data akun untuk alur rapor pribadi.
- Manifest ditautkan dan service worker didaftarkan dari halaman utama.
- Cache app shell menggunakan versi baru dan navigasi HTML memakai strategi network-first dengan fallback cache.

## Menjalankan / menerbitkan

Repository ini adalah frontend statis. GitHub Pages dapat menyajikan `index.html`; endpoint backend tetap berasal dari URL Google Apps Script yang dikonfigurasi pada konstanta `API_URL` di dalam file tersebut.

Service worker menyimpan app shell agar halaman dapat dibuka kembali saat offline, tetapi **penyimpanan data tetap memerlukan koneksi internet**. CSS Tailwind dan font eksternal masih dimuat melalui CDN/Google Fonts, sehingga pengalaman offline penuh belum tersedia.

## Smoke test sebelum merge / deploy

1. Login sebagai guru dan pastikan halaman login tidak menunggu request data tanpa sesi.
2. Login sebagai santri dan pastikan hanya Beranda/Rapor pribadi yang ditampilkan; akses API tetap wajib dibatasi di backend.
3. Buka presensi untuk tanggal tanpa catatan: semua santri harus berstatus Belum Diisi.
4. Pilih satu kelas, isi status, simpan; pastikan hanya kelas terpilih yang berubah.
5. Ubah tanggal ketika halaman presensi terbuka; tombol status harus nonaktif selama data sedang dimuat.
6. Coba setoran Iqra tanpa halaman dan Al-Quran dengan rentang ayat terbalik; aplikasi harus menolak penyimpanan.
7. Simpan setoran/poin individual dan periksa jumlah catatan di backend, termasuk retry setelah kegagalan.
8. Ubah rentang tanggal rapor; hasil baru dimuat hanya setelah menekan Tampilkan.
9. Periksa PIN tidak tampak pada daftar santri dan penghapusan permanen tidak tersedia.
10. Instal PWA dari HTTPS dan uji buka ulang setelah halaman pernah berhasil dimuat.
11. Uji ulang semua alur pada salinan spreadsheet sebelum menerbitkan backend.

Lihat `BACKEND_REQUIRED.md` untuk persyaratan yang belum dapat dipenuhi dari repository frontend saja.
