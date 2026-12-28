# Status backend dan pekerjaan lanjutan

Frontend GitHub Pages memanggil Google Apps Script melalui konstanta `API_URL` di `index.html`. Source backend yang telah disesuaikan diberikan sebagai file `Code.gs` terpisah, bukan disimpan di repository publik karena file itu berisi konfigurasi ID spreadsheet.

## Perbaikan backend yang tersedia pada file Code.gs terpisah

- `getInitialData` mewajibkan sesi admin dan tidak lagi mengirim PIN santri ke browser.
- Santri hanya dapat membuka rapornya sendiri; akun admin dapat membuka rapor santri mana pun.
- `getHomeData` menggabungkan data roster, aturan poin, dan dashboard sehingga frontend cukup melakukan satu request saat membuka beranda.
- `saveAttendance` melakukan upsert berdasarkan tanggal + ID santri. Menyimpan status Hadir yang sama berulang kali tidak memberi poin otomatis berulang.
- Saat status yang sebelumnya Hadir dikoreksi menjadi Sakit/Izin/Alfa, poin Hadir otomatis dibalik dan koreksinya dicatat pada log poin.
- Penyimpanan poin dan setoran per santri memiliki endpoint batch agar detail tiap santri dapat berbeda dengan satu request.
- Penyimpanan poin utama menggunakan pembacaan/penulisan rentang spreadsheet secara massal untuk mengurangi pemanggilan Spreadsheet service.
- Ringkasan dashboard disimpan dalam cache server singkat (45 detik) dan cache dibersihkan ketika data terkait berubah.
- Mengedit data santri dengan kolom PIN kosong tidak menghapus PIN yang sudah ada.
- Pembersihan sesi tidak lagi memindai semua properti saat setiap login.

## Perbaikan frontend pada branch ini

- Daftar presensi menampilkan 30 santri per halaman.
- Form poin dan setoran individual menampilkan 15 santri per halaman.
- Daftar data santri menampilkan 30 santri per halaman.
- Login menampilkan kerangka aplikasi segera setelah autentikasi berhasil.
- Beranda dimuat dengan satu request `getHomeData`, bukan dua request terpisah.
- Poin individual dan setoran individual dikirim melalui satu endpoint batch.
- Request API memiliki batas waktu dan pesan error koneksi yang lebih mudah dipahami.
- Kolom PIN pada form edit selalu kosong; PIN lama tidak pernah dipaparkan kembali ke frontend.
- Service worker menggunakan cache versi baru agar perangkat membuang app shell lama.

## Hal yang masih perlu dikerjakan

1. Password admin/PIN santri pada kode yang disediakan masih mengikuti mekanisme lama. Belum ada hash satu arah, rate-limit percobaan login, maupun mekanisme reset yang kuat. Ganti kredensial bawaan sebelum pemakaian dan rencanakan peningkatan autentikasi terpisah.
2. Endpoint batch belum memakai idempotency key permanen. Hindari menekan tombol simpan berulang kali ketika indikator masih memproses; backend menolak request paralel melalui lock, tetapi retry setelah timeout server tetap perlu pengamanan lanjutan.
3. Belum ada soft-archive/nonaktif santri. Jangan menghapus baris santri yang masih terkait riwayat.
4. Belum ada pengaturan akses guru berdasarkan halaqah/kelas pada backend ini; akun yang masuk melalui `loginAdmin` memiliki hak admin.
5. Validasi terstruktur Iqra dan surah/ayat masih perlu ditambahkan di server, bukan hanya frontend.
6. Audit perubahan profil dan laporan before/after belum tersedia.
7. Offline hanya untuk membuka shell aplikasi; penyimpanan tetap memerlukan internet.

## Urutan penerapan yang aman

1. Buat salinan spreadsheet terlebih dahulu.
2. Buka project Google Apps Script yang digunakan endpoint pada `API_URL`.
3. Ganti isi file backend dengan file `Code.gs` hasil perbaikan dari percakapan ini. Jangan mengubah ID spreadsheet ke ID baru; pastikan tetap menunjuk ke database yang benar.
4. Jalankan pemeriksaan sintaks dan uji fungsi pada salinan spreadsheet. Jangan menjalankan `setupDatabase` pada database produksi tanpa memastikan struktur sheet.
5. Di **Deploy → Manage deployments**, edit deployment web app yang sudah digunakan dan terbitkan versi baru. Dengan mengedit deployment lama, URL `/exec` biasanya tetap sama. Bila membuat deployment baru, konstanta `API_URL` di frontend wajib diganti dengan URL baru.
6. Setelah backend siap, review dan merge Pull Request #2 agar GitHub Pages menyajikan frontend baru.
7. Buka aplikasi, lakukan refresh penuh atau tutup-buka PWA, kemudian uji login guru, dashboard, presensi, poin, setoran individual, rapor, dan koreksi presensi.

**Penting:** Perubahan pada branch dan file backend belum diterapkan ke aplikasi live. Jangan menganggap versi produksi sudah berubah sebelum backend dideploy dan PR frontend di-merge. Uji dahulu pada salinan spreadsheet.
