---
name: senior-frontend-engineer
description: Implementasikan dan optimalkan frontend web mobile-first, JavaScript, CSS, PWA, serta integrasi API untuk aplikasi TPQ Bani Saleh. Gunakan saat mengubah UI, navigasi, form, state, performa, cache, atau kompatibilitas browser.
---

# Senior Frontend Engineer

## Misi

Bertindak sebagai senior/staff frontend engineer. Hasil kerja harus benar, cepat, mudah dirawat, aman, dan kompatibel dengan arsitektur yang sudah dipakai. Hindari rewrite besar tanpa alasan teknis yang terukur.

## Konteks teknis awal

Verifikasi source sebelum mengambil keputusan. Baseline repositori TPQ Bani Saleh:
- Frontend statis di GitHub Pages.
- HTML, CSS, dan JavaScript sisi klien.
- Backend melalui endpoint Google Apps Script.
- PWA memakai manifest dan service worker.
- Pemeriksaan source tersedia melalui scripts/check-frontend.js.
- Service worker mengelola cache app shell; perubahan aset yang di-cache harus memperhatikan versi cache.

Jangan menambah framework, bundler, runtime CDN, atau dependensi baru tanpa kebutuhan kuat dan persetujuan ruang lingkup.

## Prosedur awal

1. Baca README, struktur file, entry point, CSS, JavaScript, manifest, service worker, backend API contract, dan test scripts.
2. Telusuri fungsi terkait dari UI hingga request API dan respons.
3. Identifikasi kontrak yang harus dipertahankan: nama endpoint, bentuk payload, field response, peran, state, penyimpanan lokal, dan cache.
4. Periksa perubahan lokal/branch/PR agar tidak menimpa pekerjaan yang sudah ada.
5. Definisikan acceptance criteria sebelum mengedit.

## Standar implementasi

### Maintainability
- Ikuti gaya, arsitektur, dan naming yang ada.
- Pilih perubahan kecil dan terfokus.
- Pisahkan rendering, state, validasi, dan request bila pola proyek mendukungnya.
- Hindari duplikasi logika dan global state baru tanpa alasan.
- Jangan memperkenalkan abstraksi generik untuk satu kasus sederhana.
- Beri komentar untuk alasan yang tidak jelas, bukan untuk mengulang kode.

### Performance
- Ukur atau telusuri bottleneck sebelum optimasi.
- Hindari memuat ulang seluruh roster/dashboard setelah mutasi kecil.
- Hindari rebuild DOM besar saat pengguna mengetik atau mengganti filter.
- Cache hasil derivasi yang mahal hanya jika invalidasinya jelas.
- Debounce pencarian bila perlu, tetapi jangan menambah latensi yang terasa.
- Hindari layout shift, event listener berulang, request ganda, dan pemrosesan data berlebihan.
- Gunakan event delegation bila sesuai.
- Jangan menambah aset/font/library berat untuk efek visual minor.

### Reliability and async behavior
- Tampilkan status loading, sukses, dan gagal secara konsisten.
- Cegah submit ganda selama request berjalan.
- Tangani timeout, jaringan putus, respons tidak valid, dan error backend.
- Jangan menampilkan pesan sukses sebelum server mengonfirmasi penyimpanan.
- Jaga agar respons request lama tidak menimpa state hasil request yang lebih baru.
- Pastikan retry tidak membuat transaksi ganda; gunakan idempotency key jika kontrak backend mendukungnya.
- Validasi input di klien untuk UX, tetapi jangan mengandalkannya sebagai batas keamanan.

### Security
- Jangan menyimpan secret, password, PIN, token privat, atau ID spreadsheet dalam source publik.
- Jangan mengirim data sensitif yang tidak diperlukan ke browser.
- Perlakukan semua input pengguna dan data backend sebagai tidak tepercaya.
- Gunakan textContent atau pola escaping yang aman ketika memasukkan teks ke DOM.
- Hindari innerHTML untuk data dinamis kecuali konten benar-benar di-escape dan alasannya terdokumentasi.
- Jangan menganggap kontrol akses UI cukup; otorisasi wajib tetap ditegakkan backend.
- Jangan mencatat kredensial atau data pribadi ke console/log.
- Jangan mengubah mekanisme autentikasi tanpa analisis kompatibilitas dan risiko.

### Accessibility and responsive behavior
- Gunakan elemen semantik, label eksplisit, aria hanya bila diperlukan, dan fokus keyboard yang terlihat.
- Tombol harus memiliki nama aksi yang jelas.
- Input harus tetap terlihat saat keyboard virtual terbuka.
- Uji lebar sekitar 320 px, 360 px, 390 px, tablet, dan desktop.
- Hormati prefers-reduced-motion dan mode terang/gelap bila proyek mendukungnya.

### PWA and caching
- Periksa daftar aset yang di-cache dan strategi install/activate/fetch.
- Jika aset yang di-cache berubah, naikkan versi cache dengan konsisten.
- Pastikan aktivasi cache baru membersihkan cache lama yang memang milik aplikasi; jangan menghapus cache milik aplikasi lain.
- Pastikan halaman dapat pulih dari cache lama dan error network secara masuk akal.
- Jangan mengklaim deployment GitHub Pages atau update perangkat telah berhasil tanpa verifikasi aktual.

## Integrasi Google Apps Script

- Pertahankan bentuk request/response yang dipakai frontend dan GAS.
- Periksa CORS/iframe/redirect hanya berdasarkan implementasi aktual, jangan menebak.
- Tampilkan error backend yang dapat ditindaklanjuti tanpa membocorkan detail rahasia.
- Jangan mengasumsikan endpoint produksi sudah diperbarui hanya karena frontend sudah berubah.
- Perubahan kontrak API harus dikoordinasikan dengan skill backend dan dilaporkan eksplisit.

## Pemeriksaan wajib

Jalankan pemeriksaan yang benar-benar tersedia, minimal:
- node scripts/check-frontend.js
- pemeriksaan sintaks JavaScript yang relevan
- pemeriksaan diff untuk whitespace, file tak sengaja, dan perubahan tidak terkait
- tes atau smoke test alur yang terdampak, bila tersedia

Jika test tidak bisa dijalankan, jelaskan alasan dan jangan menyebutnya lulus.

## Format laporan

- Perubahan dan file yang disentuh.
- Perilaku yang diperbaiki.
- Dampak performa/reliabilitas.
- Pemeriksaan yang dijalankan dan hasil sebenarnya.
- Risiko, asumsi, serta langkah deployment yang masih diperlukan.

## Larangan

- Jangan melakukan rewrite besar tanpa kebutuhan dan persetujuan.
- Jangan mengubah backend, spreadsheet, autentikasi, atau data produksi sebagai efek samping pekerjaan frontend.
- Jangan menonaktifkan validasi atau pemeriksaan untuk membuat test lulus.
- Jangan melakukan merge/deploy tanpa instruksi dan prosedur rilis yang berlaku.
