# Mutabaah TPQ Bani Saleh

Aplikasi pengelolaan pembelajaran TPQ Bani Saleh Cicadas. GitHub Pages menyajikan antarmuka; Google Apps Script mengelola data dan otorisasi.

## Struktur

- `index.html` — aplikasi web mobile-first.
- `styles.css` — utility CSS lokal dan token warna untuk mode terang/gelap; tidak memerlukan Tailwind runtime CDN.
- `Code.gs` — backend Google Apps Script; ID spreadsheet tidak disimpan di source publik.
- `manifest.json` — metadata instalasi PWA dengan pintasan Sesi dan Laporan.
- `sw.js` — app shell cache dan fallback offline.
- `scripts/check-frontend.js` — pemeriksaan sintaks frontend, endpoint API, rute utama, dan alur transaksi.
- `BACKEND_REQUIRED.md` — status backend, batasan, dan panduan rilis.

## Alur kerja utama

### Sesi pembelajaran
Guru membuka **Sesi**, wajib memilih satu kelas/halaqah, mengisi presensi, lalu mencatat hasil pembelajaran santri yang hadir. Materi umum dibagikan kepada kelompok program yang sesuai. Untuk Iqra, guru mengisi halaman satu kali; jenis buku dan jilid diambil dari penempatan masing-masing santri, sehingga satu kelompok dapat memuat level berbeda tanpa salah menyalin jilid. Detail khusus tetap dapat diedit per santri. Hasil Lancar/Koreksi/Ulangi selalu dipilih guru dan tidak pernah diisi otomatis. Draft presensi, materi, dan catatan disimpan lokal per akun–kelas–tanggal.

Jenis materi terstruktur:
- Iqra: jilid dan halaman.
- Al-Qur'an: juz, surah, ayat awal dan ayat akhir.
- Hafalan: jenis materi dan detail hafalan.

Hasil individual menggunakan status Lancar, Ada Koreksi, dan Perlu Ulang. Tidak ada nilai default; catatan belum dapat dikirim sebelum guru memilih hasil. Poin apresiasi tetap menjadi fitur pendukung, bukan ukuran utama kualitas belajar.

### Progres dan laporan
- Progres santri menampilkan riwayat pembelajaran per tanggal kegiatan serta distribusi status.
- Rapor menampilkan kehadiran, grafik poin, kalender, dan seluruh setoran pada periode terpilih.
- Laporan kehadiran dan setoran memiliki filter periode; laporan setoran menampilkan catatan individual, status, kelas, dan catatan guru.

### Poin apresiasi

Pemberian poin menggunakan alur dua langkah: pilih satu aktivitas, lalu pilih penerima dengan tombol **Pilih yang hadir hari ini**, **Pilih semua hasil**, atau centang manual. Ringkasan selalu menunjukkan jumlah penerima dan poin per santri sebelum satu kali penyimpanan. Poin khusus tetap tersedia untuk kasus tertentu. Riwayat saldo diperbarui pada tampilan setelah server berhasil, tanpa memuat ulang seluruh daftar santri. Dari direktori santri, guru juga dapat memberikan poin langsung pada santri tertentu.

Setoran dibuka dengan mode **Satu materi untuk kelompok** agar satu catatan dapat diterapkan ke banyak santri. Mode **Detail berbeda per santri** tetap tersedia untuk materi atau hasil yang memang berbeda.

### Administrasi
- Profil santri menyimpan program, kelas/halaqah, jenis kelamin, tanggal lahir, nama wali, dan WhatsApp wali.
- PIN santri baru dibuat otomatis bila tidak diisi dan ditampilkan satu kali setelah dibuat.
- Santri dapat diarsipkan/dipulihkan tanpa menghapus riwayat.
- Admin dapat mengelola akun guru/admin dan menetapkan kelas tugas. Pembatasan kelas tetap ditegakkan di backend.

## Dashboard dan administrasi

- Beranda Guru menekankan pekerjaan yang perlu diselesaikan, sesi berikutnya, dan santri yang perlu ditindaklanjuti.
- Beranda Admin memisahkan ringkasan operasional lembaga: santri aktif/nonaktif, kelompok, kehadiran hari ini, distribusi program/Iqra, dan kualitas kelengkapan profil.
- Ringkasan admin hanya diberikan oleh backend kepada peran admin; roster guru tetap dibatasi pada kelas tugas dan tidak menerima data wali.
- Edit profil dan akun memvalidasi seluruh input sebelum menulis. Kolom yang berdekatan digabung menjadi satu operasi `setValues` untuk mengurangi pemanggilan Spreadsheet service.

## Prinsip tampilan dan pengalaman guru

Antarmuka memakai pola aplikasi kelas yang mudah dipindai: identitas kelas jelas, daftar santri mudah ditemukan, satu tindakan utama menonjol, dan detail lanjutan hanya dibuka saat diperlukan. ClassDojo menjadi referensi pendekatan pengelolaan kelas dan penghematan langkah guru, bukan salinan merek atau aset.

## Kecepatan dan keamanan

- Penyimpanan presensi mengindeks tanggal melalui dua kolom ringan, lalu membaca detail hanya pada baris yang sesuai dengan tanggal sesi. Pembaruan poin otomatis hanya menulis saldo santri yang berubah, dikelompokkan per rentang baris berurutan.
- Transaksi Poin membaca kolom inti SANTRI saja (ID, nama, saldo, kelas, status). Saldo penerima diperbarui dalam rentang berurutan; bila penerima tersebar di banyak baris, backend memakai satu penulisan batch dari snapshot yang telah dibaca agar tidak menambah puluhan pemanggilan Spreadsheet.
- Pemeriksaan skema SANTRI dan USERS saat pemuatan awal membaca header satu kali per sheet dan menambahkan header yang belum ada secara berkelompok. Pemetaan kolom SANTRI yang sama dipakai kembali untuk memuat roster, sehingga header tidak dipindai ulang pada request yang sama.


- Tailwind Play CDN runtime dihapus; utilitas CSS dipaketkan lokal di `styles.css`.
- Service worker mem-cache stylesheet `styles.css?v=25` bersama app shell `tpq-bani-saleh-v25`; versi dinaikkan setiap kali aset shell berubah.
- Navigasi utama guru menampilkan Beranda, Sesi, Progres, Poin, dan Laporan; Poin dapat dibuka langsung dari menu bawah serta dari pintasan beranda.
- Ikon navigasi memakai ikon garis yang konsisten, hierarki kartu diringkas, dan tombol utama dibuat lebih jelas pada layar HP.
- Pencarian hanya memperbarui konten utama; header, filter kelas, dan navigasi tidak dibangun ulang saat mengetik.
- Render dalam halaman memakai shell yang dipertahankan selama rute/akses/kelompok tidak berubah.
- Roster diurutkan sekali saat data berubah, lalu hasil pencarian memanfaatkan cache filter.
- Kartu setoran menampilkan hasil belajar lebih dulu; detail/catatan individual dibuka saat perlu.
- Input rentang ayat Al-Qur'an memakai angka awal/akhir tervalidasi, tidak membuat ratusan opsi dropdown.
- Dashboard backend di-cache sesuai lingkup kelas guru yang diizinkan; cache dibersihkan setiap ada mutasi data.
- Presensi per tanggal di-cache selama 60 detik dengan kunci yang dibatasi menurut peran dan kelas tugas; cache diinvalidasi saat data berubah.
- Sesi menyimpan draft lokal terpisah per akun, kelas, dan tanggal; draft kedaluwarsa otomatis setelah 14 hari.
- Beranda memakai satu endpoint gabungan `getHomeData`; poin dan setoran batch memakai request ID untuk mencegah duplikasi retry.
- Presensi memakai upsert tanggal kegiatan + ID santri; koreksi status Hadir menyesuaikan poin otomatis.
- PIN/password tidak dikirim ke roster frontend.

Kontras teks utama, sekunder, dan status diperiksa terhadap latar tema terang/gelap. Pengujian ini berupa pemeriksaan source dan rasio warna, bukan pengukuran Lighthouse pada perangkat Android fisik.
## Pemeriksaan

Jalankan:

```bash
node scripts/check-frontend.js
```

Source backend `Code.gs` tersedia di repository tanpa ID spreadsheet. Perubahan pada branch ini sudah diperiksa sintaks dan diuji dengan fixture JavaScript untuk logika murni, tetapi belum dijalankan terhadap Apps Script/Google Sheets produksi. Deployment GAS tetap perlu diuji pada salinan spreadsheet.

## Penerapan

Sebelum menyalin backend ke Google Apps Script, ikuti checklist staging, matriks uji penerimaan, dan rollback pada [GAS_DEPLOYMENT_HANDOFF.md](./GAS_DEPLOYMENT_HANDOFF.md). Panduan tersebut memisahkan pengujian spreadsheet salinan dari deployment produksi dan merinci perubahan Code.gs yang perlu ikut diterapkan.

1. Buat salinan spreadsheet terlebih dahulu.
2. Buka project Apps Script yang menjadi target `API_URL` di aplikasi.
3. Salin source `Code.gs` dari repository ke project Apps Script tersebut.
4. Buka **Project Settings → Script Properties** dan tambahkan properti `SPREADSHEET_ID`. Isi dengan ID spreadsheet TPQ Bani Saleh, yaitu bagian di antara `/d/` dan `/edit` pada URL Google Spreadsheet. Untuk project yang terikat langsung ke spreadsheet, backend juga mencoba mendeteksi spreadsheet aktif dan menyimpannya otomatis.
5. Jangan menyimpan ID spreadsheet di source code atau repository publik.
6. Uji di salinan spreadsheet terlebih dahulu, lalu deploy versi baru melalui **Deploy → Manage deployments → Edit** pada deployment Web App yang sama agar URL `/exec` tidak berubah.
7. Jalankan pemeriksaan PR, review, dan merge ke `main`; GitHub Pages menerbitkan frontend.
8. Refresh PWA pada perangkat dan uji login, sesi, progres, laporan, arsip, serta akun guru.

PWA hanya menyimpan kerangka aplikasi. Login, data, dan penyimpanan tetap memerlukan internet. Jangan menganggap aplikasi produksi sudah berubah sebelum backend dideploy dan frontend di-merge.


## Pembagian santri Iqra dan status

- Halaqah/kelas tetap menjadi kelompok formal dan dasar pembatasan akses guru. Program belajar dan level Iqra merupakan atribut terpisah.
- Sheet `SANTRI` memakai tiga kolom tambahan: `Jenis_Iqra`, `Jilid_Iqra`, dan `Halaman_Iqra`. Backend menambahkannya di ujung sheet bila belum ada, tanpa mengganti kolom atau riwayat lama.
- Standarkan kolom Program menjadi `Iqra` untuk pengelompokan Iqra. Program lain seperti Tahsin dan Tahfidz tidak diklasifikasikan dari nama kelas.
- Daftar santri menyediakan filter Program, jenis buku, Jilid 1–6, serta kelompok cepat termasuk data yang belum diatur. Dashboard Admin menampilkan distribusi Iqra dan kualitas data seluruh lembaga; dashboard Guru tetap mengikuti lingkup kelas tugasnya.
- Kenaikan jilid tidak dilakukan otomatis. Admin memperbarui penempatan setelah menerima keputusan/penilaian guru.
- Status Aktif/Nonaktif tetap menggunakan mekanisme arsip dan pemulihan yang ada. Nonaktif tidak masuk roster sesi dan tidak dapat login; riwayat belajar tetap tersimpan dan ID tetap sama saat diaktifkan kembali.

Prinsip desain mengadaptasi pola ringkasan kelas dan pertumbuhan ClassDojo, penilaian bacaan Iqraa/TilawatiQu Guru, pelacakan progres Quran MaktabMate, serta pengelolaan status santri QuranSuite. Pola dan fitur dijadikan referensi, bukan menyalin tampilan atau merek.


## Efisiensi formulir administrasi santri

- Form tambah santri langsung memfokuskan kolom nama.
- Kelas/halaqah menyarankan nama kelompok yang sudah dipakai, namun tetap mengizinkan nama kelompok baru.
- Tombol Batal dan Simpan profil tetap mudah dijangkau ketika formulir digulir pada layar HP.
- Kolom halaman Iqra dan WhatsApp wali memakai jenis input yang sesuai untuk keyboard perangkat.
- Cache PWA dinaikkan ke v11 agar perangkat terpasang mengambil pembaruan antarmuka terbaru.


## Penugasan kelas akun guru

- Admin dapat memilih kelas yang sudah ada melalui daftar centang, bukan mengetik daftar kelas satu per satu.
- Kelompok yang belum muncul di daftar tetap bisa ditambahkan melalui kolom kelompok lain, dipisahkan titik koma.
- Daftar terpilih disimpan ke format kelas yang sama dengan backend saat ini; tidak ada perubahan skema atau API.
- Cache PWA dinaikkan ke v12 untuk antarmuka penugasan kelas.


## Efisiensi input sesi pembelajaran

- Aksi massal presensi hanya mengisi santri yang statusnya masih kosong; status Sakit, Izin, dan Alfa yang telah dipilih tidak akan tertimpa.
- Reset status hanya berlaku pada daftar yang sedang tampil dan meminta konfirmasi.
- Tahap catatan pembelajaran menampilkan jumlah materi yang belum lengkap dan penilaian yang belum dipilih; tombol simpan hanya aktif ketika seluruh catatan terpilih lengkap.
- Tombol detail santri dibuat lebih jelas dan target sentuh penilaian dibuat lebih mudah digunakan pada layar HP.
- Cache PWA dinaikkan ke v13.


- Indikator kelengkapan dan tombol Simpan pada catatan pembelajaran diperbarui langsung ketika guru mengetik detail, tanpa menggambar ulang kartu atau menghilangkan fokus keyboard.


- Tombol "Isi detail" pada kartu santri langsung membuka editor dan memfokuskan kolom detail setoran, sehingga guru dapat langsung mengetik tanpa mengetuk kolom untuk kedua kalinya.
- Kolom detail diletakkan sebelum pilihan jenis materi dan catatan opsional; ringkasan kartu diperbarui saat mengetik tanpa merender ulang kartu.


- Mengubah keterangan Sakit/Izin/Alfa setelah presensi tersimpan membatalkan tanda checkpoint tersimpan dan menonaktifkan tombol lanjut sampai presensi disimpan ulang.
- Label pilihan subjenis per santri mengikuti kategori Bacaan atau Hafalan.


- Kartu santri yang dipilih untuk catatan sesi kini memiliki aksen tepi yang halus agar penerima catatan mudah dipindai tanpa hanya mengandalkan kotak centang.


- Pintasan penerima poin "Hadir hari ini" hanya memakai data presensi dari tanggal hari ini; jika guru sedang membuka tanggal lain, daftar memakai ringkasan kehadiran Dashboard hari ini sehingga status tanggal lama tidak salah dipakai.


- Pada halaman Absensi terpisah, aksi massal Semua/Iqra/Quran hanya mengisi status yang masih kosong. Status Sakit, Izin, dan Alfa yang sudah ditetapkan tidak lagi tertimpa.


- Kontrol status, tanggal, dan aksi massal pada halaman Absensi terkunci saat data sedang dimuat atau disimpan agar isi layar tidak berubah di tengah penyimpanan.

- Cache PWA dinaikkan ke v14 agar halaman Absensi yang diperbarui ikut dimuat ulang pada instalasi aplikasi.

- Pada halaman Absensi, ketika pencarian aktif, aplikasi kini menegaskan bahwa aksi massal dan simpan hanya mencakup santri yang cocok dengan pencarian; cache PWA dinaikkan ke v15.


## Penyegaran UI ClassDojo-inspired (Desember 2026)

- Sistem visual baru memakai warna ungu lembut, permukaan yang tenang, tipografi yang lebih jelas, dan hierarki tombol yang konsisten.
- Pada desktop, navigasi utama berubah menjadi rail samping agar ruang kerja guru lebih fokus; pada ponsel, navigasi bawah tetap dipertahankan.
- Beranda menonjolkan tindakan utama dan tindak lanjut guru, bukan papan peringkat atau angka yang tidak membantu keputusan belajar.
- Ukuran target sentuh, fokus keyboard, kontras tema gelap, dan tata letak layar kecil diperjelas.
- Perubahan ini hanya pada lapisan presentasi; endpoint GAS, model data, dan riwayat santri tidak diubah.


## Integritas materi setoran Iqra (Desember 2026)

- Pada Setoran massal, daftar santri dibatasi berdasarkan Program Iqra, jenis buku, dan jilid yang dipilih. Pilihan yang tidak terlihat karena pencarian tetap dapat disimpan selama masih cocok dengan kelas dan materi aktif.
- Pada Setoran individual, jenis buku dan jilid Iqra berasal dari profil santri; guru cukup mengisi detail halaman. Penempatan yang belum lengkap ditandai dan tidak dapat disimpan sebagai setoran Iqra.
- Backend memvalidasi jenis buku dan jilid terhadap profil SANTRI pada endpoint Setoran massal maupun batch. Validasi ini tidak mengubah format log, sheet, atau ID santri.
- Semua mode Setoran dimulai dengan status **Belum dinilai**. Setiap santri harus memiliki hasil eksplisit Lancar, Ada Koreksi, atau Perlu Ulang sebelum disimpan.
- PWA shell diperbarui ke tpq-bani-saleh-v25 agar seluruh perangkat mengambil frontend dan stylesheet terbaru.

## Keamanan retry transaksi dan status operasional (Desember 2026)

- Simpan presensi memeriksa success: true dari server sebelum menampilkan konfirmasi berhasil. Presensi bersifat upsert per tanggal–santri sehingga retry tidak menambah baris kehadiran baru.
- Penyimpanan Poin dan Setoran tetap memakai request ID idempotensi; kunci baru dibersihkan hanya setelah server mengonfirmasi keberhasilan.
- Pembuatan santri dan akun sekarang juga memakai request ID idempotensi di backend. Retry payload identik mengembalikan ID hasil pertama, bukan membuat baris baru.
- Browser menghitung fingerprint payload transaksi menggunakan Web Crypto SHA-256. localStorage hanya menyimpan request ID dan hash, bukan JSON berisi PIN/password. Fingerprint versi lama yang masih berupa JSON dimigrasikan ketika request identik dicoba ulang.
- Respons idempotensi pembuatan santri hanya menyimpan status dan ID di Script Properties. PIN sementara hanya dikirim pada respons pertama. Bila respons pertama hilang dan retry memakai hasil cache, aplikasi membuka Edit Profil agar admin dapat menetapkan PIN baru.
- Direktori, akun, dan laporan kini memiliki indikator loading/error serta aksi coba lagi; mutasi mengunci tombol terkait dan menunggu konfirmasi server.

- Sebelum setiap penulisan Poin/Setoran/pembuatan, backend menyimpan penanda `pending`; setelah semua penulisan berhasil penanda berubah menjadi `completed`.
- Retry terhadap transaksi `pending` ditolak untuk mencegah transaksi ganda. Penanda pending tidak dihapus otomatis oleh housekeeping TTL, karena hasil mutasi yang belum pasti harus direkonsiliasi dahulu.
- Bila muncul pesan transaksi belum memiliki konfirmasi akhir, jangan menekan simpan berulang. Admin perlu memeriksa log/roster terkait dan meminta bantuan pengelola Apps Script untuk rekonsiliasi sebelum penanda transaksi dibersihkan.
