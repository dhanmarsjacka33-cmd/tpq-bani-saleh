# Status backend, keamanan data, dan panduan rilis

Frontend GitHub Pages memanggil Google Apps Script dari konstanta `API_URL` pada `index.html`. File backend rilis disiapkan terpisah agar ID spreadsheet dan konfigurasi deployment tidak masuk ke repository publik.

## Fitur backend yang disiapkan

### Hak akses dan akun
- Peran admin, guru, dan santri.
- Admin memiliki akses penuh; guru hanya dapat membaca/mengubah santri pada kelas tugasnya; santri hanya dapat melihat progres dan rapornya sendiri.
- Roster umum membutuhkan sesi staff dan tidak mengirim PIN ke browser.
- Detail pribadi (tanggal lahir, nama/nomor wali) hanya dikembalikan pada roster admin; informasi tersebut tidak termasuk pada roster guru.
- Akun guru/admin dikelola oleh admin melalui Settings.
- Password/PIN lama dalam bentuk teks akan diubah menjadi salted SHA-256 dengan pepper Script Properties saat login berhasil.
- Percobaan login dibatasi sementara setelah enam kegagalan dalam sepuluh menit.
- Perubahan/hapus akun mencabut sesi lama milik akun tersebut.
- Tidak dibuat akun admin atau PIN default baru oleh `setupDatabase()`.

### Presensi dan integritas poin
- `saveAttendance` melakukan upsert berdasarkan tanggal kegiatan dan ID santri.
- Penyimpanan Hadir yang sama tidak menambah poin Hadir otomatis berulang kali.
- Koreksi Hadir ke Sakit/Izin/Alfa membalik poin kehadiran otomatis dan perubahan dicatat pada log poin.
- Dashboard memisahkan Hadir, Sakit, Izin, Alfa, dan Belum Dicatat.
- Rekap/kalender/rapor menggunakan kolom tanggal kegiatan `Tanggal`, bukan timestamp `Waktu`.
- Rekap tidak mengarang jumlah “belum dicatat” dari semua hari kalender; jumlah sesi wajib perlu ditentukan oleh jadwal belajar sebelum dapat dihitung secara benar.

### Pembelajaran, progres, dan laporan
- `saveSetoranMassal` dan `saveSetoranBatch` menyimpan tanggal kegiatan.
- `saveSetoranBatch` menerima materi berbeda untuk santri yang berbeda dalam satu request.
- Sesi di frontend mewajibkan satu kelas/kelompok per sesi agar materi bersama tidak tercampur antar-kelompok.
- `savePointsBatch` mengirim poin per santri dalam satu request.
- `getRekapSetoran` mengembalikan semua catatan dalam rentang tanggal, bukan hanya catatan terakhir.
- `getStudentProgress` mengembalikan timeline, materi dan ringkasan status dalam periode.
- Rapor hanya memuat catatan setoran pada periode rapor.
- Lima endpoint mutasi poin/setoran mendukung ID transaksi yang disimpan hingga 30 hari untuk mengurangi duplikasi saat retry. Mekanisme ini mengurangi duplikasi normal, tetapi belum merupakan transaksi atomik lintas Spreadsheet dan Script Properties untuk seluruh jenis kegagalan.

### Data santri
- `addSantri` menerima program, jenis kelamin, tanggal lahir, nama wali, dan WhatsApp wali (semuanya opsional kecuali nama/kelas).
- PIN acak dibuat bila tidak diberikan; PIN ditampilkan sekali pada respons admin dan tidak dibaca kembali dari database.
- `updateSantri` mengabaikan PIN kosong sehingga PIN lama tidak terhapus.
- `archiveSantri`, `restoreSantri`, dan `getSantriArchive` menyediakan arsip/nonaktif. Riwayat presensi, poin dan setoran tidak dihapus.
- Endpoint penghapusan permanen tidak dipublikasikan melalui `API_FUNCTIONS`.

## Urutan penerapan aman

1. **Jangan langsung mengubah spreadsheet produksi.** Buat salinan seluruh spreadsheet terlebih dahulu.
2. Buka project Apps Script yang dipakai deployment di `API_URL`.
3. Simpan salinan source Apps Script lama sebagai backup.
4. Ganti isi file backend dengan file `CodeGS_TPQ_Bani_Saleh_Rilis.gs` yang menyertai rilis ini. Jangan mengubah konstanta Spreadsheet ID; pastikan tetap mengarah ke spreadsheet yang dimaksud.
5. Periksa sheet `USERS`. Pastikan ada minimal satu akun admin yang dikenal dan dapat dipakai. `setupDatabase()` tidak membuat akun admin default. Bila sheet belum memiliki admin, tambahkan satu baris admin secara manual pada salinan spreadsheet dengan kolom Username, Password sementara, Nama, Role=`admin`, dan Kelas kosong. Login pertama akan memigrasikan password lama ke format salted hash; ganti password sementara setelah login.
6. Pastikan guru memiliki nilai `Role=guru` dan kolom `Kelas` terisi dengan nama kelas persis sesuai kolom Kelas santri. Jika data USERS lama hanya memiliki tiga kolom, `ensureAppSchema()` menambahkan Role dan Kelas di ujung kanan.
7. Di Apps Script, jalankan `setupDatabase()` hanya pada salinan terlebih dahulu. Fungsi ini menambah sheet/kolom yang kurang dan aturan poin bawaan jika aturan kosong; tidak menghapus kolom lama.
8. Uji login admin/guru/santri, presensi, koreksi presensi, setoran bersama, setoran berbeda per santri, laporan tanggal, progres, arsip/pemulihan, dan pembatasan kelas pada salinan.
9. Setelah hasil uji disetujui, buka **Deploy → Manage deployments**, edit deployment Web App yang dipakai, lalu pilih versi baru. Edit deployment lama agar URL `/exec` tetap sama. Jika membuat deployment baru, konstanta `API_URL` pada frontend harus diganti.
10. Merge PR frontend setelah backend versi ini sudah dideploy dan uji kembali berhasil.
11. Pada Android, tutup aplikasi/PWA lalu buka kembali. Cache service worker dirilis sebagai `tpq-bani-saleh-v4`. Jika masih menampilkan versi lama, lakukan refresh halaman atau hapus cache situs.

## Skenario uji penerimaan

- Admin login; guru hanya melihat dan mengubah kelas tugas; santri hanya melihat progres/rapornya sendiri.
- Roster tidak mengandung PIN; detail kontak wali tidak muncul pada roster guru.
- Hadir yang disimpan ulang tidak menggandakan poin; Hadir yang dikoreksi menjadi Sakit mengembalikan poin otomatis.
- Rekap tanggal kegiatan mengikuti tanggal yang dipilih walaupun timestamp pencatatan terjadi pada tanggal berbeda.
- Setoran materi bersama dan setoran dengan detail berbeda per santri tercatat pada tanggal sesi yang sama.
- Mengirim ulang ID transaksi dan payload yang sama tidak menambah catatan/poin lagi; menggunakan ID sama untuk payload berbeda ditolak.
- Arsip santri menghilangkan santri dari roster aktif namun riwayat lama masih ada; pemulihan mengembalikan roster.
- Mengubah akun guru mencabut sesi lama; guru tidak dapat membaca kelas di luar penugasan.
- Rapor menampilkan riwayat pembelajaran yang hanya berada dalam periode rapor.

## Batasan dan pekerjaan yang belum termasuk
- Hash saat ini memakai SHA-256 bersalt dan pepper Script Properties, bukan Argon2id/PBKDF2; pertimbangkan layanan autentikasi/KDF yang lebih kuat sebelum penyebaran lebih luas.
- Belum ada soft schedule/expected-session table, sehingga jumlah hari wajib hadir dan persentase kehadiran tidak dapat dihitung berdasarkan jadwal resmi.
- Belum ada akun wali, pengiriman WhatsApp otomatis, jadwal, kuis, materi, reward, audio, atau rubrik evaluasi tajwid/makhraj/kelancaran yang rinci.
- Tailwind masih memakai CDN dan penulisan offline belum tersedia.
- Backend diuji memakai simulasi mock, bukan runtime Google Apps Script dan spreadsheet produksi. Harus diuji ulang pada salinan spreadsheet sebelum rilis live.
- Jika ada akun admin lama yang memakai password lemah/default, admin perlu menggantinya sebelum menggunakan rilis ini.

**Status:** perubahan frontend berada pada branch kerja dan belum di-merge. File backend harus dideploy terpisah ke Apps Script. Jangan menganggap aplikasi live sudah berubah sampai kedua sisi telah diterapkan.
