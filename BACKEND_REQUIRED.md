# Status Backend — Rilis Alur Sesi Pembelajaran

Frontend GitHub Pages memakai `fetch(API_URL)` untuk berkomunikasi dengan Google Apps Script. Source backend tersedia di `Code.gs` pada repository. ID spreadsheet sengaja tidak disimpan di repository publik; backend membacanya dari Script Properties dan mencoba fallback ke spreadsheet aktif untuk project yang terikat langsung ke spreadsheet.

## Endpoint yang dipakai frontend

- Login: `loginAdmin`, `loginSantri`, `logoutUser`
- Beranda: `getHomeData`, `getInitialData`, `getDashboardData`
- Presensi: `getAttendanceByDate`, `saveAttendance`, `getRekapKehadiran`, `getCalendarData`
- Poin: `savePointsMulti`, `saveCustomPoints`, `savePointsBatch`, `getLogPoin`
- Setoran: `saveSetoranMassal`, `saveSetoranBatch`, `getSetoranHistory`, `getRekapSetoran`
- Progres dan rapor: `getStudentProgress`, `getRaporSantri`, `generateRaporText`
- Profil/arsip: `addSantri`, `updateSantri`, `archiveSantri`, `restoreSantri`, `getSantriArchive`
- Akun staf: `getUsers`, `addUser`, `updateUser`, `deleteUser`
- Aturan poin: `addAturan`, `deleteAturan`

## Perubahan UX pada branch rilis

1. Navigasi mobile disederhanakan menjadi Beranda, Sesi, Progres, Laporan, dan Lainnya.
2. Guru menjalankan presensi dan pencatatan pembelajaran dalam satu alur Sesi. Daftar santri hadir otomatis menjadi daftar kerja setoran.
3. Materi bersama dapat diterapkan sekaligus, lalu detail dan status setiap santri dapat disunting sendiri.
4. Input materi Iqra memakai jilid/halaman; Al-Qur'an memakai juz/surah/rentang ayat; hafalan memakai detail materi.
5. Progres individual dan laporan setoran menampilkan riwayat berdasarkan tanggal kegiatan.
6. Rapor menampilkan setoran di dalam periode rapor, bukan hanya daftar catatan terbaru di luar periode.
7. Dashboard berfokus pada status kehadiran dan tindak lanjut pembelajaran, bukan peringkat poin.
8. Profil santri mencakup program dan informasi wali; akun guru dibatasi ke kelas tugas melalui backend.
9. Arsip santri mempertahankan riwayat; penghapusan permanen dinonaktifkan.
10. Poin dan setoran batch memakai request ID agar retry dengan payload yang sama tidak menambah entri kedua.
11. Service worker memakai cache `tpq-bani-saleh-v7`.

## Keamanan dan batasan

- `getInitialData` tidak mengirim PIN. Data nama/nomor wali tidak diberikan ke roster guru.
- Akun guru hanya dapat membaca dan menulis santri pada kelas tugas yang ditetapkan di USERS.
- Password/PIN lama dimigrasikan ke hash bersalt pada login pertama; login dibatasi setelah enam percobaan gagal dalam jendela 10 menit.
- Rapor dan progres santri dibatasi pada identitas santri yang sedang login.
- Pengarsipan tidak menghapus catatan kehadiran, poin, atau setoran.
- Transaksi idempotent disimpan sementara sesuai TTL pada backend; ini mengurangi duplikasi akibat retry. Itu bukan pengganti audit transaksi permanen.

**Belum termasuk:** akun wali santri dengan login tersendiri/OTP, pesan WhatsApp otomatis, jadwal, kuis, materi pembelajaran berbentuk LMS, penilaian tajwid/makhraj rubrik lengkap, serta audit perubahan before/after. Fitur-fitur ini memerlukan rancangan dan kebijakan akses tambahan, jadi tidak diaktifkan sebagai tombol semu.

## Tes yang sudah tersedia

Frontend: `node scripts/check-frontend.js` dan workflow GitHub Actions pada PR.

Backend rilis: diuji dengan Node VM harness pada data spreadsheet simulasi. Tes mencakup sintaks, migrasi hash credential dan throttling, peran dan kelas, PIN otomatis, upsert presensi dan koreksi poin, dashboard/rekap dengan tanggal kegiatan, user role, seluruh endpoint idempotent, batch setoran, laporan periode, serta arsip/pemulihan.

Pengujian ini bukan runtime Google Apps Script produksi dan bukan tes terhadap spreadsheet live. Deploy tetap harus diuji pada salinan spreadsheet terlebih dahulu.

## Urutan rilis wajib

1. Buat salinan spreadsheet saat ini.
2. Buka Apps Script project yang menjadi target `API_URL`.
3. Ganti isi `Code.gs` dengan source dari repository.
4. Buka **Project Settings → Script Properties** dan tambahkan properti bernama `SPREADSHEET_ID`; nilainya adalah ID spreadsheet TPQ Bani Saleh (bagian di antara `/d/` dan `/edit` pada URL Google Spreadsheet). Simpan perubahan. Jika project GAS terikat langsung ke spreadsheet, fallback aktif dapat mengisi properti ini otomatis; project standalone tetap harus diatur manual.
5. Jangan menaruh ID spreadsheet di source code atau repository publik.
6. Jangan menjalankan `setupDatabase` pada spreadsheet produksi tanpa memeriksa skema. Backend menambahkan kolom yang diperlukan, tetapi harus diuji di salinan.
7. Uji login admin dan guru, kelas yang boleh diakses, penambahan santri dengan PIN otomatis, sesi presensi, koreksi Hadir, setoran batch, progres, laporan, arsip/pemulihan, dan pengelolaan akun.
8. Pada Apps Script, pilih **Deploy → Manage deployments → Edit** dan deploy versi baru di deployment Web App yang sama agar URL `/exec` tidak berubah. Jika URL baru dibuat, sesuaikan `API_URL` di frontend.
9. Pastikan GitHub Actions di PR lulus, lakukan review akhir, kemudian merge ke `main`.
10. Buka ulang PWA di Android dan uji alur nyata.

**Penting:** branch ini belum live sebelum backend di-deploy dan PR di-merge.


## Penempatan Iqra terstruktur

Backend memperluas sheet `SANTRI` dengan kolom `Jenis_Iqra`, `Jilid_Iqra`, dan `Halaman_Iqra`. `ensureAppSchema()` menambah kolom di akhir sheet bila belum ada; kolom identitas dan seluruh sheet log lama dipertahankan. Program belajar tetap berada di kolom `Program`, sedangkan `Kelas` tetap menjadi kelompok formal dan lingkup akses guru.

Nilai Program harus berisi Iqra agar penempatan Iqra dapat diisi. Jenis buku yang diterima: Iqra Hitam atau Iqra Hijau; jilid: 1 sampai 6; halaman: angka positif. Pengelompokan tidak lagi menebak program dari teks kelas/halaqah. Perubahan jilid harus disimpan secara eksplisit oleh admin; tidak ada kenaikan otomatis dari satu log setoran.

Setelah mengganti backend dan deploy versi baru, panggilan data awal menambahkan kolom bila belum tersedia. Buat salinan spreadsheet terlebih dahulu, lalu periksa struktur kolom dan lakukan uji di salinan: tambah/edit profil, simpan jenis buku dan level, filter tiap jilid, cek akses guru, arsip dan pemulihan. Tidak ada migrasi massal otomatis atas santri lama karena nama kelas dan Program lama tidak dapat dijadikan bukti pasti tentang level Iqra setiap santri.
