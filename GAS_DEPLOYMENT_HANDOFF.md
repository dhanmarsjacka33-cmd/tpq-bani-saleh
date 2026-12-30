# Panduan Serah Terima dan Rilis Google Apps Script

Dokumen ini adalah checklist untuk menerapkan backend TPQ Bani Saleh setelah pengelola siap mengubah project Google Apps Script (GAS). Tidak ada deployment GAS yang dilakukan dari GitHub.

## Source rilis yang harus dipakai

- Repository: `dhanmarsjacka33-cmd/tpq-bani-saleh`
- Branch: `main`
- Source backend: [Code.gs](https://github.com/dhanmarsjacka33-cmd/tpq-bani-saleh/blob/main/Code.gs)
- Commit frontend/backend yang sudah masuk `main`: `9c2dad8358b5d4544077c6c7ddd7df32c79e4eee`
- Blob source `Code.gs` pada commit tersebut: `96f2ae561ba134bbc6b87687a0a147e9148f30ba`

Selalu ambil `Code.gs` dari `main` ketika mulai menerapkan rilis. Jangan menyalin file dari branch lama atau dari riwayat chat jika source di `main` sudah berubah.

## Perubahan backend yang harus ikut diterapkan

Perubahan ini ada di `Code.gs` pada `main`; perubahan frontend saja tidak mengaktifkannya pada Web App GAS.

1. **Penempatan Iqra per santri.** Endpoint `saveSetoranMassal` dan `saveSetoranBatch` memeriksa program, jenis buku, jilid, dan detail halaman terhadap profil santri. Pada alur Sesi, detail Iqra dibentuk sesuai jilid masing-masing santri, bukan satu jilid untuk seluruh kelompok.
2. **Idempotensi transaksi.** Operasi Poin, Setoran, tambah santri, dan tambah akun menulis status `pending` sebelum mutasi, lalu mengubahnya ke `completed` setelah berhasil. Request ID yang sama dengan payload berbeda ditolak. Jalur recovery juga harus mencocokkan fingerprint sebelum mengembalikan hasil lama.
3. **Rekonsiliasi transaksi pending.** Record `pending` tidak dihapus oleh housekeeping TTL. Ini disengaja: hasil transaksi yang belum pasti harus diperiksa terlebih dahulu agar tidak ada penulisan ganda.
4. **Riwayat tanggal absensi lama.** Pembacaan dashboard menggunakan kolom Tanggal dan fallback ke Waktu ketika kolom Tanggal kosong/tidak valid. Pembacaan detail dibatasi pada blok baris yang cocok.
5. **Dashboard Admin dan efisiensi Spreadsheet.** Ringkasan lembaga hanya diberikan kepada Admin; pembaruan profil/akun menggabungkan perubahan satu baris dalam satu operasi `setValues` dan mempertahankan formula/kolom yang tidak diedit.

## A. Persiapan aman — wajib sebelum menyentuh project produksi

- [ ] Buat salinan spreadsheet TPQ Bani Saleh. Pastikan salinan dapat dibuka dan sheet utama/log masih lengkap.
- [ ] Catat nama project GAS dan deployment Web App produksi yang saat ini dipakai aplikasi.
- [ ] Simpan versi/source backend GAS yang sedang aktif sebagai titik rollback.
- [ ] Tentukan apakah project GAS terikat langsung ke spreadsheet atau merupakan project standalone.
- [ ] Untuk pengujian, gunakan project/deployment GAS staging terpisah yang diarahkan ke **ID spreadsheet salinan**, bukan spreadsheet produksi.
- [ ] Jangan menjalankan `setupDatabase` pada spreadsheet produksi sebagai bagian dari langkah rilis ini. Periksa skema di salinan terlebih dahulu.
- [ ] Jangan menaruh ID spreadsheet, token, PIN, atau password pada repository.

### Script Properties

Backend membaca properti `SPREADSHEET_ID`. Pada project standalone, isi dengan ID spreadsheet **salinan** saat pengujian. Pada project yang terikat ke spreadsheet, backend juga memiliki fallback untuk mendeteksi spreadsheet aktif; tetap verifikasi bahwa ID yang terbaca benar sebelum transaksi uji.

Jangan menyalin ID spreadsheet produksi ke project staging. Jangan mengirimkan ID tersebut ke chat atau memasukkannya ke source repository.

## B. Penerapan staging

1. Buka project GAS staging yang terhubung ke spreadsheet salinan.
2. Salin seluruh isi `Code.gs` dari branch `main`, lalu simpan. Jangan menempelkan hanya fungsi yang berubah; semua helper harus berasal dari source yang sama.
3. Periksa Script Properties. Pastikan `SPREADSHEET_ID` menunjuk ke spreadsheet salinan.
4. Deploy sebagai Web App staging dengan akses yang sama-sama sesuai kebutuhan pengujian. Salin URL `/exec` staging.
5. Untuk menguji frontend terhadap staging, gunakan salinan/branch frontend sementara yang `API_URL`-nya diarahkan ke URL staging. Jangan mengganti `API_URL` produksi hanya untuk pengujian.
6. Masuk menggunakan akun uji Admin dan Guru. Pastikan tidak menggunakan data atau kredensial yang tidak diperlukan.

## C. Matriks uji penerimaan backend

Catat hasil uji, waktu respons, dan pesan error yang muncul. Jangan menganggap tes source/CI menggantikan uji ini.

| Area | Skenario uji di spreadsheet salinan | Hasil yang wajib terlihat |
|---|---|---|
| Login dan peran | Login Admin, Guru, dan Santri; coba akses kelas di luar penugasan Guru | Admin melihat ringkasan lembaga; Guru hanya melihat kelas tugas; Santri hanya melihat datanya sendiri |
| Skema santri | Tambah/edit santri; buka kolom Program, Jenis_Iqra, Jilid_Iqra, Halaman_Iqra | Kolom yang diperlukan tersedia; kolom/riwayat lama tetap ada; ID santri tidak berubah |
| Iqra campuran | Dalam satu kelas, uji santri Iqra Hitam Jilid 1 dan 4 serta Iqra Hijau Jilid 2; masukkan satu halaman melalui Sesi | Detail tersimpan sesuai masing-masing profil: `Jilid 1, Hal N`, `Jilid 4, Hal N`, dan `Jilid 2, Hal N` |
| Penempatan tidak lengkap | Uji santri Program Iqra dengan jenis buku atau jilid kosong/tidak valid | Aplikasi/backend menolak setoran Iqra; tidak membuat baris log yang keliru |
| Bacaan non-Iqra | Uji program Tahsin/Tahfidz dengan Al-Qur'an dan input juz/surah/ayat | Tidak diklasifikasikan sebagai Iqra; detail Al-Qur'an tersimpan normal |
| Hafalan | Uji Hafalan Surah dan Hafalan Doa untuk santri non-Iqra | Materi/detail tersimpan dan hasil penilaian wajib dipilih |
| Presensi | Simpan Hadir, Sakit, Izin, Alfa; koreksi status pada tanggal yang sama | Satu catatan berlaku per tanggal-santri; koreksi tidak menggandakan presensi |
| Tanggal lama | Pada salinan, uji satu baris lama dengan kolom Tanggal kosong/tidak valid tetapi Waktu valid | Dashboard tetap membaca tanggal dari Waktu |
| Poin | Beri poin untuk satu santri dan beberapa santri; lakukan retry identik | Saldo dan log bertambah tepat satu kali per transaksi |
| Setoran massal/batch | Simpan beberapa santri; periksa kelas, buku, jilid, tanggal, dan rating | Semua entri tervalidasi sebelum ditulis; tidak ada santri lintas kelas |
| Idempotensi | Kirim ulang request identik; coba request ID yang sama dengan isi berbeda | Request identik tidak menggandakan log; isi berbeda ditolak |
| Pending | Simulasikan kegagalan hanya pada lingkungan uji dan periksa pesan pending | Tidak ada retry mutasi otomatis; record pending tetap untuk rekonsiliasi |
| Arsip | Arsipkan lalu pulihkan santri | Riwayat tetap ada; santri keluar/masuk roster aktif sesuai status |
| Laporan | Uji rentang tanggal kehadiran, setoran, progres, dan rapor | Angka dan daftar hanya mencakup periode yang dipilih |

**Jangan menguji dengan sengaja membuat status pending pada produksi.** Tes pending hanya dilakukan di salinan dan oleh pengelola GAS yang dapat memeriksa hasil mutasi.

### Pemeriksaan Script Properties untuk transaksi pending

Key transaksi memakai pola `txn_<action>_<requestId>`. Status `completed` boleh kedaluwarsa sesuai TTL. Status `pending` harus dipertahankan sampai hasil transaksi direkonsiliasi. Jangan menghapus semua properti berawalan `txn_` dan jangan menghapus satu record pending hanya agar tombol simpan dapat dipakai lagi.

## D. Rilis produksi setelah staging lulus

- [ ] Cocokkan source staging dengan `Code.gs` terbaru di `main`.
- [ ] Pastikan salinan spreadsheet staging tidak tertukar dengan spreadsheet produksi.
- [ ] Buat backup terbaru spreadsheet produksi dan catat versi GAS aktif.
- [ ] Tempel seluruh source `Code.gs` dari `main` ke project GAS produksi.
- [ ] Verifikasi `SPREADSHEET_ID` menunjuk ke spreadsheet produksi yang benar.
- [ ] Pilih **Deploy → Manage deployments → Edit** pada deployment Web App produksi yang sudah dipakai aplikasi.
- [ ] Pilih **New version** dan deploy pada deployment yang sama supaya URL `/exec` tetap.
- [ ] Pastikan URL deployment tidak berubah. Frontend di GitHub Pages menggunakan `API_URL` yang sudah tertanam di `index.html`.
- [ ] Lakukan smoke test singkat: login Admin/Guru, buka roster, simpan satu presensi uji yang disepakati, satu setoran uji, satu poin uji, dan buka laporan. Hindari data santri nyata yang tidak diperlukan.
- [ ] Periksa hasil di spreadsheet sebelum mengumumkan aplikasi siap dipakai.

## E. Rollback

Jika smoke test produksi gagal:

1. Hentikan transaksi uji dan informasikan kepada pengguna agar tidak melakukan input baru sementara.
2. Pada **Deploy → Manage deployments**, edit deployment yang sama dan pilih versi GAS sebelumnya yang sudah dicatat.
3. Pastikan URL `/exec` tetap sama dan lakukan tes login/read-only.
4. Jangan menghapus record `pending` atau menghapus baris data untuk mencoba memperbaiki kegagalan. Rekonsiliasi data secara terpisah dengan backup dan audit yang jelas.
5. Catat error dan perubahan yang perlu diperbaiki di branch baru; jangan mengedit source produksi tanpa membawa koreksi kembali ke repository.

## Batas pengujian yang sudah dilakukan di repository

Workflow GitHub Actions menjalankan `node scripts/check-frontend.js`. Tes ini memeriksa sintaks frontend/backend, kontrak endpoint, sejumlah helper backend dengan fixture, logika idempotensi, pembacaan tanggal, PWA, tema, dan beberapa interaksi UI yang disimulasikan.

Tes tersebut **bukan** eksekusi di runtime Google Apps Script, bukan akses ke SpreadsheetApp produksi, dan bukan bukti bahwa deployment `/exec` sudah diperbarui. Backend dinyatakan siap rilis hanya setelah matriks di atas lulus pada salinan spreadsheet.
