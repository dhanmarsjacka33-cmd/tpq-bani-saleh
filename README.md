# Mutabaah TPQ Bani Saleh

Aplikasi manajemen pembelajaran TPQ Bani Saleh Cicadas. GitHub Pages menyajikan antarmuka statis; data disimpan melalui Google Apps Script pada URL `API_URL` di `index.html`.

## Struktur

- `index.html` — antarmuka mobile-first dan pemanggilan API.
- `manifest.json` — metadata instalasi PWA dan pintasan Sesi/Laporan.
- `sw.js` — cache app shell, network-first untuk halaman, fallback offline.
- `BACKEND_REQUIRED.md` — daftar fitur backend, batasan, dan langkah rilis.

## Alur utama guru

1. **Beranda** — ringkasan santri dan status presensi hari ini, dengan satu tombol untuk memulai sesi.
2. **Sesi Pembelajaran** — pilih satu kelas/kelompok dan tanggal, isi presensi, lalu lanjut ke daftar santri hadir. Satu sesi tidak dapat mencampur beberapa kelas.
3. **Setoran** — secara default satu materi untuk beberapa santri; pilih mode per santri bila materi/detail berbeda. Materi bersama disalin ke kartu individual yang detailnya belum diisi. Satu sesi menyimpan tanggal kegiatan yang sama.
4. **Progres** — riwayat pembelajaran santri, ringkasan materi dan status penyimakan berdasarkan periode.
5. **Laporan** — rapor santri, presensi, setoran dalam periode, cetak dan bagikan melalui WhatsApp.

Menu tambahan berisi apresiasi/poin, rekap, klasemen, data santri, dan pengaturan. Pengaturan akun dan perubahan data santri dibatasi untuk admin.

## Perbaikan pengalaman dan akurasi

- Navigasi mobile disederhanakan menjadi Beranda, Sesi, Progres, Laporan, dan Lainnya.
- Daftar presensi (30 santri/halaman), poin/setoran per santri (15 santri/halaman), dan santri (30 santri/halaman) dipaginasi.
- Materi bersama menjadi pilihan awal sesi; detail berbeda dapat dicatat per santri.
- Tanggal sesi dipakai sebagai tanggal kegiatan pada catatan setoran, rekap, progres, dan rapor.
- Presensi di-upsert berdasarkan tanggal + ID santri; penyimpanan ulang status Hadir yang sama tidak menambah poin lagi.
- Koreksi Hadir menjadi Sakit/Izin/Alfa membalik poin Hadir otomatis.
- Dashboard membedakan Hadir, Sakit, Izin, Alfa, dan Belum Dicatat. Rekap tidak menebak hari yang belum dicatat hanya dari jumlah hari kalender.
- Riwayat setoran menyajikan seluruh catatan dalam periode, termasuk riwayat santri yang diarsipkan.
- Poin/setoran batch memakai ID transaksi agar retry dengan payload sama tidak menulis ganda.
- Guru dibatasi pada kelas tugasnya; santri hanya dapat membuka progres dan rapornya sendiri.
- PIN tidak dikirim ke daftar santri. Data tanggal lahir/kontak wali dibatasi untuk admin.
- Pengarsipan santri mempertahankan relasi riwayat. Hapus permanen dinonaktifkan.
- Profil santri memuat program, jenis kelamin, tanggal lahir, nama wali, dan WhatsApp wali (opsional).
- Admin dapat mengelola akun guru/admin dan kelas tugas guru.
- Font sistem digunakan; Google Fonts dihapus. Request API memiliki timeout dan pesan koneksi yang lebih jelas.
- Pintasan PWA membuka Sesi Pembelajaran atau Laporan secara langsung; cache shell diperbarui ke versi v4.

## Deployment

Frontend dan backend harus berasal dari rilis yang sama. Ikuti langkah dan batasan di `BACKEND_REQUIRED.md`. Jangan merge/deploy frontend sebelum backend Apps Script yang sesuai berhasil diuji pada salinan spreadsheet.

## Batasan yang diketahui

- CSS Tailwind masih dimuat dari CDN, jadi login dan penggunaan data memerlukan internet.
- PWA menyimpan app shell untuk membuka ulang halaman saat offline; penyimpanan offline belum tersedia.
- Belum ada akun wali santri, jadwal, kuis, manajemen materi, reward, rekaman audio, atau evaluasi rubrik mendalam.
- Password menggunakan salted SHA-256 dengan pepper Script Properties dan throttling percobaan login; ini lebih baik daripada password plain text, tetapi bukan algoritme password-hashing modern yang memory-hard seperti Argon2id. Rencana penguatan autentikasi lanjutan tetap diperlukan.
- Simulasi backend berjalan pada mock Spreadsheet/Cache/Lock/Properties, bukan pada spreadsheet produksi atau runtime Apps Script langsung.

