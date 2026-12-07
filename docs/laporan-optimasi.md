# Laporan Pemeriksaan dan Optimasi Backend

Tanggal: 7 Desember 2026. Branch: `feat/zaki-alur-kelas`.

Hasil akhir:

1. Prettier, typecheck, dan lint bersih.
2. 606 uji lolos.
3. Skema dan migrasi cocok.
4. Semua perubahan juga dicoba langsung di MySQL, memakai database sementara yang sudah dihapus lagi.

## A. Perbaikan dari pemeriksaan ulang

| No  | Perubahan                                                                           | Alasan                                                                                                                                |
| --- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Endpoint baru `GET /listed-classes?q=`                                              | F4 di PRD meminta kelas terdaftar bisa dicari dan dimasuki tanpa kode. Fungsi modelnya sudah ada, tetapi belum punya URL              |
| 2   | `GET /class-requests/me` hanya menampilkan `inviteCode` selama pengajuan `pending`  | Pengaju yang sudah keluar masih bisa membaca kode terbaru lalu masuk lagi, padahal ia tidak bisa diblokir karena bukan anggota        |
| 3   | `/api/auth/update-user` dan `/api/auth/change-email` ditutup (404)                  | Alamat bawaan Better Auth ini melewati validasi profil. Email juga tidak boleh berganti karena undangan admin dicocokkan dengan email |
| 4   | Status kelas diperiksa ulang di dalam transaksi setiap perubahan isi kelas          | Kelas bisa diarsipkan di antara pemeriksaan izin dan penyimpanan, sehingga perubahan tetap masuk ke kelas yang sudah diarsipkan       |
| 5   | Hapus subkelas menghapus foto materinya 20 baris per transaksi                      | Menghapus semua foto sekaligus sambil mengunci kelas menahan aksi lain di kelas itu                                                   |
| 6   | Undangan admin ke kelas yang diarsipkan tidak ditampilkan                           | Undangan itu tidak bisa diterima                                                                                                      |
| 7   | Pecahan detik pada tenggat dan pengingat dibuang                                    | MySQL membulatkan pecahan detik, sehingga pengingat bisa tersimpan tepat di tenggat                                                   |
| 8   | Pesan galat Zod yang masih bahasa Inggris diterjemahkan; uji baru untuk `handle.ts` | Pesan tampil ke pengguna. `handle.ts` adalah inti bentuk galat API, tetapi belum diuji                                                |

## B. Optimasi

| No  | Perubahan                                                                               | Alasan                                                                                                                         | Hasil                                                                         |
| --- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 1   | Pemeriksaan izin memakai satu query (`src/server/models/access.ts`)                     | Setiap request ke kelas, materi, jadwal, dan tugas membaca kelas, keanggotaan, subkelas, dan PJ satu per satu                  | Dari 2 sampai 4 query menjadi 1 query per request                             |
| 2   | Migrasi `0005_indeks_daftar`: indeks gabungan mengikuti saringan dan urutan tiap daftar | Daftar kelas, antrean, anggota, materi, jadwal, tugas, dan pengingat membaca seluruh tabel atau mengurutkan ulang (_filesort_) | `EXPLAIN` menunjukkan semua daftar memakai indeks, tanpa _filesort_           |
| 3   | Indeks satu kolom yang sudah tercakup indeks gabungan dihapus                           | Indeks ganda memperlambat setiap INSERT dan UPDATE tanpa manfaat                                                               | 7 indeks lama diganti                                                         |
| 4   | Urutan "terbaru dulu" memakai `id` menurun sebagai pemecah seri                         | Arah urutan campuran (`created_at` turun, `id` naik) tidak bisa memakai indeks                                                 | Antrean superadmin, riwayat pengajuan, dan daftar materi tanpa _filesort_     |
| 5   | Kolom `push_subscriptions.endpoint` diubah ke `utf8mb4_bin`                             | Endpoint push peka huruf besar; dua endpoint berbeda bisa dianggap sama oleh kunci unik                                        | Pembanding `CAST AS BINARY` dihapus, dan indeks unik tetap terpakai           |
| 6   | Urutan poster diubah dengan satu `UPDATE ... CASE`, maksimal 100 poster                 | Sebelumnya satu UPDATE per poster tanpa batas jumlah                                                                           | Dari N query menjadi 1 query                                                  |
| 7   | `listDueReminders(batas, limit)` tanpa halaman                                          | Pengingat yang ditandai terkirim keluar dari hasil, sehingga halaman 2 dan seterusnya melompati baris                          | Worker cukup memanggil ulang sampai hasilnya kosong; query hitung juga hilang |

## C. Yang perlu dilakukan tim

1. Setelah `git pull`, setiap anggota menjalankan `npm run db:migrate` untuk memasang migrasi 0005.
2. Frontend memakai `GET /listed-classes` untuk halaman cari kelas. `inviteCode` di riwayat pengajuan sekarang `null` setelah kelas aktif.
3. Server produksi dijalankan dengan `npm run build` lalu `npm start`. Mode pengembangan menyalakan login akun contoh.

## D. Sengaja tidak diubah

1. _Cookie cache_ sesi Better Auth: bisa menghemat satu query per request, tetapi sesi yang sudah dicabut tetap berlaku sampai cache habis.
2. Urutan validasi sebelum login: hanya memengaruhi kode galat (400 atau 401), bukan keamanan, dan sudah dicatat di `docs/api.md`.
