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
2. Guru menjalankan presensi dan pencatatan pembelajaran dalam satu alur Sesi. Satu sesi wajib memilih satu kelas/halaqah; pilihan Semua kelas tidak tersedia di halaman Sesi.
3. Daftar santri hadir menjadi daftar kerja pembelajaran. Materi umum dibatasi oleh program; untuk Iqra, halaman dimasukkan sekali lalu jenis buku dan jilid diambil per santri dari profil. Penempatan yang belum lengkap tidak ditebak dan perlu diperbaiki pada profil.
4. Materi dan hasil penilaian dipisahkan. Status Lancar, Ada Koreksi, atau Perlu Ulang wajib dipilih guru; backend menolak nilai kosong dan santri dari kelas lain.
5. Draft lokal dipisahkan berdasarkan akun, kelas, dan tanggal; draft dipulihkan saat kembali ke sesi dan kedaluwarsa setelah 14 hari.
6. Input materi Iqra memakai jilid/halaman; Al-Qur'an memakai juz/surah/rentang ayat; hafalan memakai detail materi.
7. Progres individual dan laporan setoran menampilkan riwayat berdasarkan tanggal kegiatan.
8. Rapor menampilkan setoran di dalam periode rapor, bukan hanya daftar catatan terbaru di luar periode.
9. Dashboard berfokus pada pekerjaan guru yang tertunda dan tindak lanjut pembelajaran, bukan kumpulan statistik atau peringkat poin.
10. Presensi per tanggal memakai cache singkat per lingkup akses. Dashboard, laporan, dan riwayat membaca hanya kolom yang diperlukan dari sheet log.
11. Profil santri mencakup program dan informasi wali; akun guru dibatasi ke kelas tugas melalui backend.
12. Arsip santri mempertahankan riwayat; penghapusan permanen dinonaktifkan.
13. Poin dan setoran batch memakai request ID agar retry dengan payload yang sama tidak menambah entri kedua.
14. Service worker meng-cache app shell dengan versi cache dan URL stylesheet yang diselaraskan dengan `index.html`; pastikan keduanya diperbarui bersama saat aset frontend berubah.

15. Dashboard Admin menerima ringkasan distribusi santri, status aktif/nonaktif, kelompok, program, penempatan Iqra, dan kualitas kelengkapan data. Ringkasan ini hanya diberikan kepada peran admin; guru tetap menerima roster sesuai kelas tugas.
16. Edit profil santri dan akun memvalidasi field lengkap sebelum menulis; update berdekatan pada satu baris digabung ke `setValues` agar panggilan Spreadsheet service berkurang.

## Poin apresiasi dan optimasi interaksi

- Alur poin utama menggunakan satu aktivitas per transaksi agar guru tidak perlu mengisi formulir pada setiap kartu santri.
- Pintasan penerima: santri hadir hari ini, semua santri dalam filter aktif, atau pilih manual.
- Pengiriman memakai endpoint poin batch yang sudah tersedia dan request ID idempotent.
- Penulisan poin dan setoran memakai invalidasi cache roster/dashboard tanpa menghapus cache presensi. Pengambilan aturan poin saat menulis membaca tabel ATURAN_POIN atau memakai cache aturan, bukan memuat ulang seluruh roster dan riwayat setoran.
- Setelah penyimpanan presensi berhasil, frontend mempertahankan status yang sudah dikirim sehingga tidak meminta data presensi sekali lagi. Pembacaan backend juga dibatasi ke kolom spreadsheet yang diperlukan.
- Ringkasan poin khusus diperbarui saat diketik tanpa membangun ulang kartu/input, sehingga posisi kursor tidak berpindah.
- Setelah server mengonfirmasi, saldo poin pada daftar diperbarui lokal; tidak perlu memuat ulang seluruh roster.
- Riwayat poin dibaca per potongan terbaru dari bawah sheet dan berhenti setelah jumlah catatan yang diminta ditemukan.

## Keamanan dan batasan

- `getInitialData` tidak mengirim PIN. Data nama/nomor wali tidak diberikan ke roster guru.
- Akun guru hanya dapat membaca dan menulis santri pada kelas tugas yang ditetapkan di USERS.
- Password/PIN lama dimigrasikan ke hash bersalt pada login pertama; login dibatasi setelah enam percobaan gagal dalam jendela 10 menit.
- Rapor dan progres santri dibatasi pada identitas santri yang sedang login.
- Pengarsipan tidak menghapus catatan kehadiran, poin, atau setoran.
- Transaksi idempotent disimpan sementara sesuai TTL pada backend; ini mengurangi duplikasi akibat retry. Itu bukan pengganti audit transaksi permanen.

**Belum termasuk:** akun wali santri dengan login tersendiri/OTP, pesan WhatsApp otomatis, jadwal, kuis, materi pembelajaran berbentuk LMS, penilaian tajwid/makhraj rubrik lengkap, serta audit perubahan before/after. Fitur-fitur ini memerlukan rancangan dan kebijakan akses tambahan, jadi tidak diaktifkan sebagai tombol semu.

## Tes yang sudah tersedia

Frontend: `node scripts/check-frontend.js` dan workflow GitHub Actions pada PR. Pemeriksaan baru juga mencakup pembatasan kelas sesi, pemulihan draft, pengelompokan materi Iqra/program, status penilaian wajib, serta kontrak validasi backend.

Perubahan backend sesi pada branch ini telah diperiksa sintaks dan kontrak source. Belum ada akses runtime ke project Google Apps Script atau spreadsheet produksi dari proses GitHub ini; karena itu validasi transaksi dan cache baru tetap harus dilakukan pada salinan spreadsheet sebelum deployment Web App.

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

**Penting:** perubahan frontend GitHub Pages dan backend Google Apps Script dirilis terpisah. Agar optimasi penyimpanan Poin, Setoran, dan Absensi di backend berlaku, salin `Code.gs` dari branch rilis yang sama ke project Apps Script target, lalu deploy versi Web App baru pada deployment yang sama. Merge frontend saja tidak memperbarui deployment `/exec`.


## Penempatan Iqra terstruktur

Backend memperluas sheet `SANTRI` dengan kolom `Jenis_Iqra`, `Jilid_Iqra`, dan `Halaman_Iqra`. `ensureAppSchema()` menambah kolom di akhir sheet bila belum ada; kolom identitas dan seluruh sheet log lama dipertahankan. Program belajar tetap berada di kolom `Program`, sedangkan `Kelas` tetap menjadi kelompok formal dan lingkup akses guru.

Nilai Program harus berisi Iqra agar penempatan Iqra dapat diisi. Jenis buku yang diterima: Iqra Hitam atau Iqra Hijau; jilid: 1 sampai 6; halaman: angka positif. Pengelompokan tidak lagi menebak program dari teks kelas/halaqah. Perubahan jilid harus disimpan secara eksplisit oleh admin; tidak ada kenaikan otomatis dari satu log setoran.

Setelah mengganti backend dan deploy versi baru, panggilan data awal menambahkan kolom bila belum tersedia. Buat salinan spreadsheet terlebih dahulu, lalu periksa struktur kolom dan lakukan uji di salinan: tambah/edit profil, simpan jenis buku dan level, filter tiap jilid, cek akses guru, arsip dan pemulihan. Tidak ada migrasi massal otomatis atas santri lama karena nama kelas dan Program lama tidak dapat dijadikan bukti pasti tentang level Iqra setiap santri.


## Validasi server untuk materi Iqra pada Setoran

Endpoint saveSetoranMassal dan saveSetoranBatch membaca penempatan Iqra santri dari sheet SANTRI dan memverifikasi:
- Program santri adalah Iqra.
- Jenis buku pada materi sesuai dengan Jenis_Iqra.
- Jilid pada detail setoran sesuai dengan Jilid_Iqra.
- Detail harus menyertakan halaman dengan format Jilid N, Hal M.

Validasi hanya berjalan untuk materi Iqra Hitam/Iqra Hijau; log historis tidak diubah. Materi yang tidak cocok ditolak sebelum LOG_SETORAN ditulis.

Form Setoran individual mengikuti jenis buku/jilid dari profil. Jika penempatan belum lengkap, guru harus melengkapi profil terlebih dahulu atau memilih jenis materi lain yang memang sesuai untuk santri tersebut.

Update profil, akun, arsip, dan pemulihan memakai satu operasi setValues per baris untuk rentang kolom yang mencakup field yang diubah. Nilai sela disalin dari snapshot baris yang sama agar field yang tidak diedit tetap terjaga.

## Idempotensi pembuatan santri dan akun

addSantri dan addUser menerima request ID tambahan. Jika ID dan fingerprint payload identik pernah berhasil diproses dalam 30 hari, server mengembalikan hasil yang tersimpan dan tidak menjalankan appendRow kedua.

Fingerprint backend dibuat dengan SHA-256. Untuk pembuatan santri, hasil yang disimpan pada Script Properties hanya berisi success dan ID; PIN sementara tidak disimpan dalam hasil idempotensi. PIN hanya dikembalikan pada respons pertama. Pada retry cache-hit yang tidak memiliki PIN, frontend membuka Edit Profil untuk admin menetapkan PIN baru.

Frontend menyimpan request ID dan fingerprint SHA-256 saja pada localStorage. Payload berisi PIN/password tidak ditulis mentah ke key idempotensi. Request ID lama dengan fingerprint JSON yang masih tersimpan dimigrasikan ketika payload yang sama dikirim ulang.

## Rekonsiliasi transaksi pending

Sebelum mutasi Sheets, endpoint idempotent menulis record `state: pending` berisi fingerprint dan timestamp. Setelah operasi berhasil, `completeIdempotentAction` menggantinya menjadi `state: completed` dengan hasil. Retry atas record pending melempar pesan bahwa hasil belum pasti; tidak ada mutasi ulang.

Housekeeping TTL menghapus record selesai yang kedaluwarsa, tetapi tidak pernah menghapus record `pending`. Ini mencegah transaksi yang mungkin sudah menulis data dijalankan ulang karena penandanya habis masa simpan.

### Runbook bila pesan pending muncul

1. Jangan mengulang transaksi atau membuat request ID baru untuk pekerjaan yang sama.
2. Catat jenis transaksi, akun pelaksana, tanggal, kelas, dan santri yang terlibat dari pesan/aktivitas.
3. Periksa data akhir di SANTRI/USERS, LOG_POIN, atau LOG_SETORAN yang relevan. Cocokkan seluruh item, bukan hanya sebagian.
4. Bila semua perubahan ada, tandai/rekonsiliasi transaksi sebagai completed dengan hasil yang sesuai. Bila tidak ada perubahan, pastikan tidak ada penulisan parsial sebelum menghapus record pending agar user dapat mencoba kembali.
5. Bila ditemukan hasil parsial atau tidak pasti, jangan menghapus record pending. Lakukan koreksi manual yang terdokumentasi terlebih dahulu.

Record disimpan pada Script Properties dengan key `txn_<action>_<requestId>`. Hanya pengelola Apps Script yang berwenang boleh melakukan rekonsiliasi. Jangan menghapus record pending secara massal.
