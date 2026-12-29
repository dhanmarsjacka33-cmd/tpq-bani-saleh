# Agent Skills — TPQ Bani Saleh

Folder ini berisi empat Agent Skills yang dapat dipakai ulang oleh Codex atau agen coding yang mendukung format Agent Skills.

## Skills

| Skill | Gunakan untuk |
|---|---|
| senior-ui-ux-designer | Audit dan perbaikan alur, navigasi, visual, aksesibilitas, serta pengalaman guru/wali santri. |
| senior-frontend-engineer | Implementasi frontend, performa, PWA, integrasi API, dan kompatibilitas perangkat. |
| google-apps-script-backend-engineer | Perubahan backend Google Apps Script, Spreadsheet, autentikasi, dan integritas transaksi. |
| qa-code-reviewer | Perencanaan pengujian, pemeriksaan regresi, review keamanan, dan verifikasi sebelum rilis. |

## Cara menggunakan

1. Pastikan agen coding yang dipakai mendukung Agent Skills.
2. Buka repositori ini pada agen tersebut dengan folder kerja di root repository.
3. Skill berada di folder standar .agents/skills/<nama-skill>/SKILL.md.
4. Minta pekerjaan yang sesuai, misalnya: “Audit halaman sesi menggunakan senior-ui-ux-designer” atau “Review perubahan backend dengan qa-code-reviewer”.
5. Untuk pekerjaan lintas lapisan, gunakan lebih dari satu skill: UI/UX → Frontend/Backend → QA.

Agen yang mendukung pemilihan skill otomatis dapat membaca deskripsi skill dan memilihnya berdasarkan permintaan. Jika tidak, sebut nama skill secara eksplisit.

## Batasan penting

- Skills adalah instruksi kerja, bukan plugin, kredensial, atau akses otomatis ke akun Google/GitHub.
- Instalasi file ke repositori tidak otomatis memasang skill ke menu Skills ChatGPT.
- Selalu periksa instruksi dan perubahan yang diusulkan sebelum menjalankannya.
- Jangan pernah memasukkan ID spreadsheet, token, password, PIN, cookie, atau rahasia lain ke skill maupun repositori.
- Keputusan merge, deployment GAS, dan perubahan data produksi tetap mengikuti izin pengguna dan prosedur rilis proyek.
