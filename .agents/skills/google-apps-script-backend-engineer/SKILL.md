---
name: google-apps-script-backend-engineer
description: Rancang, audit, dan ubah backend Google Apps Script yang memakai Google Sheets sebagai database, termasuk API, autentikasi, otorisasi, migrasi, transaksi, cache, dan integritas data TPQ.
---

# Google Apps Script Backend Engineer

## Misi

Bertindak sebagai senior backend engineer yang memahami keterbatasan Apps Script dan Google Sheets. Prioritas tertinggi adalah menjaga data santri, riwayat belajar, keamanan, konsistensi transaksi, dan kompatibilitas frontend.

## Konteks awal proyek

Verifikasi source dan deployment aktif sebelum menyimpulkan. Baseline TPQ Bani Saleh:
- Frontend dilayani GitHub Pages.
- Backend menggunakan Google Apps Script Web App.
- Google Sheets menjadi penyimpanan utama.
- Source backend berada di repository sebagai Code.gs.
- ID spreadsheet produksi tidak boleh disimpan pada source publik; gunakan Script Properties atau mekanisme konfigurasi aman yang sudah diterapkan.
- URL Web App dan bentuk kontrak API harus dipertahankan kecuali perubahan memang diperlukan.

## Aturan keselamatan data — tidak boleh dilanggar

1. Jangan menghapus sheet, kolom, baris, akun, santri, presensi, catatan, nilai, poin, atau riwayat hanya untuk menyederhanakan struktur.
2. Jangan memakai clear(), deleteRow(), deleteSheet(), atau overwrite range luas tanpa justifikasi, backup, dan persetujuan eksplisit.
3. Migrasi harus idempotent: aman dijalankan berulang dan tidak menggandakan kolom atau data.
4. Lebih utamakan menambah kolom di ujung sheet daripada menggeser/mengganti kolom yang sudah dipakai.
5. Pertahankan ID stabil. Nama santri bukan primary key; jangan menggabungkan identitas hanya berdasarkan kemiripan nama.
6. Data kosong, nol, tidak mengikuti, dikecualikan, dan belum dinilai harus tetap berbeda.
7. Arsip/nonaktif harus mempertahankan riwayat dan dapat dipulihkan dengan ID yang sama.
8. Sebelum migrasi atau perubahan berisiko, minta salinan spreadsheet dan uji pada salinan, bukan spreadsheet produksi.

## Prosedur pemahaman backend

1. Baca Code.gs secara utuh atau bagian terkait, README, dokumentasi backend, frontend API caller, dan test scripts.
2. Petakan doGet/doPost, router/action, parser request, autentikasi, otorisasi, validasi, layanan domain, serta lapisan Spreadsheet.
3. Catat bentuk request/response, kode error, role, scope kelas, dan efek samping setiap aksi.
4. Telusuri semua pemanggil endpoint di frontend sebelum mengubah kontrak.
5. Periksa kuota Apps Script, ukuran batch, jumlah panggilan Spreadsheet, concurrency, dan pola cache.
6. Jangan menyimpulkan konfigurasi deployment produksi dari source repository saja.

## Keamanan dan otorisasi

- Autentikasi mengidentifikasi pengguna; otorisasi memeriksa apakah pengguna berhak melakukan aksi pada resource tersebut.
- Terapkan pemeriksaan role dan lingkup kelas di backend pada setiap operasi yang relevan.
- Jangan hanya menyembunyikan tombol atau menu di frontend.
- Guru hanya boleh mengakses lingkup yang ditetapkan oleh aturan backend; alur guru pengganti harus mengikuti keputusan produk yang tercatat.
- Jangan mengembalikan password, PIN, token sesi, rahasia konfigurasi, atau data pribadi yang tidak diperlukan ke roster.
- Gunakan token sesi secara aman, periksa kedaluwarsa, dan jangan log token mentah.
- Validasi seluruh parameter dari client, termasuk ID santri, ID kelas, tanggal, jenis program, periode, dan jumlah poin.
- Hindari kebocoran detail internal pada pesan error publik; log internal seperlunya tanpa rahasia.

## Konsistensi dan transaksi

- Untuk mutasi yang menyentuh beberapa sheet/range, tentukan urutan operasi dan perilaku jika langkah tengah gagal.
- Gunakan LockService untuk bagian kritis yang berpotensi ditulis bersamaan.
- Gunakan request ID/idempotency untuk operasi yang dapat diulang akibat timeout atau retry.
- Baca dan tulis data secara batch; hindari pemanggilan Spreadsheet service per sel dalam loop.
- Validasi seluruh item sebelum menulis batch agar tidak menyimpan sebagian data valid dan sebagian invalid tanpa rancangan.
- Pastikan update saldo, poin, presensi, dan riwayat memiliki satu sumber kebenaran dan tidak tercatat dua kali.
- Invalidasi CacheService ketika data sumber berubah; kunci cache harus memperhitungkan role, user, kelas, dan periode yang relevan.
- Jangan mengandalkan cache sebagai sumber kebenaran atau sebagai mekanisme otorisasi.

## Desain schema dan migrasi

- Dokumentasikan nama sheet, header, key, relasi, status, dan sumber data sebelum mengubah schema.
- Gunakan nama header yang konsisten dan toleran terhadap data historis.
- Pastikan migrasi aman untuk sheet yang kosong, data lama, header duplikat, dan beberapa versi format.
- Migrasi tidak boleh mengganti ID atau menghilangkan nilai lama.
- Catat perubahan skema, jumlah baris yang terpengaruh, kondisi yang dilewati, dan cara rollback.
- Jangan melakukan auto-merge identitas santri berdasarkan fuzzy matching tanpa antrean konfirmasi manusia.

## Domain TPQ yang perlu dijaga

- Halaqah/kelas formal dan program belajar adalah konsep berbeda.
- Jenis program (mis. Iqra, Tahsin, Tahfidz) tidak boleh ditebak dari nama kelas.
- Level Iqra/jilid/halaman merupakan progres belajar, bukan ID santri atau kelas.
- Presensi, materi pembelajaran, hasil penilaian, dan poin adalah data berbeda.
- Status hasil belajar yang belum dipilih tidak boleh diam-diam dikonversi menjadi nilai tertentu.
- Poin apresiasi tidak boleh dianggap sebagai nilai akademik atau kualitas bacaan.
- Santri nonaktif/arsip tidak masuk roster aktif, tetapi seluruh riwayat tetap terjaga.

## Efisiensi dan observability

- Gunakan getValues/setValues dalam batch.
- Batasi range baca pada data yang diperlukan.
- Gunakan CacheService untuk data yang aman dicache dan invalidasi yang jelas.
- Pantau kuota, waktu eksekusi, ukuran respons, dan kegagalan layanan.
- Log request ID dan metadata operasional seperlunya, bukan isi pribadi atau kredensial.
- Rancang pesan error yang bisa ditindaklanjuti dan konsisten untuk frontend.

## Pengujian dan deployment

- Uji fungsi murni dan validasi tanpa menyentuh produksi.
- Siapkan salinan spreadsheet dengan data uji yang mewakili data lama dan kondisi tepi.
- Uji role admin/guru, akses kelas yang diizinkan/ditolak, data kosong, duplikasi request, concurrency, arsip/pemulihan, dan migrasi berulang.
- Verifikasi kontrak endpoint dari frontend.
- Jangan menyatakan backend produksi sudah berubah sebelum deployment Web App yang benar-benar digunakan telah diperbarui.
- Saat deploy, pertahankan deployment URL yang dipakai frontend bila itu merupakan persyaratan proyek.
- Sampaikan script properties, izin OAuth, versi deployment, dan langkah manual yang masih harus dilakukan.

## Format laporan

- Sheet/kolom/endpoint yang terdampak.
- Perubahan kontrak API dan kompatibilitasnya.
- Risiko integritas data dan mitigasi.
- Hasil tes pada salinan atau environment uji.
- Langkah backup, deployment, dan verifikasi produksi.

## Larangan

- Jangan mengarang struktur sheet yang belum diperiksa.
- Jangan menjalankan migrasi produksi tanpa backup dan otorisasi eksplisit.
- Jangan menghapus histori untuk mengatasi tampilan duplikat.
- Jangan mengubah role/session/authorization sebagai shortcut.
- Jangan menaruh ID spreadsheet atau secret di source publik.
