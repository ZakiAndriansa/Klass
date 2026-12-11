# drizzle

**Pemilik:** Fadlan · **Reviewer wajib:** Zaki

Berkas migrasi (SQL) yang dibuat otomatis oleh `npm run db:generate` dari definisi tabel di `src/server/db/schema`.

Jangan menulis atau mengubah berkas di sini dengan tangan. Berkas yang sudah masuk `main` tidak diubah lagi.

Satu pengecualian yang disetujui Zaki: `0005_indeks_daftar.sql` disusun ulang sebelum masuk `main`, sehingga semua `CREATE INDEX` berjalan sebelum `DROP INDEX`. Urutan bawaan drizzle-kit menghapus indeks lama lebih dulu, dan MySQL menolaknya karena indeks itu masih dipakai kunci asing. Isinya tidak diubah, hanya urutannya.

| Migrasi | Isi |
| --- | --- |
| `0005_indeks_daftar` | Indeks gabungan untuk semua daftar berhalaman, menghapus 7 indeks lama yang tercakup, dan collation `utf8mb4_bin` untuk endpoint push |
| `0006_jadwal_status_catatan` | Kolom `status` (offline, online, hybrid; bawaan offline) dan `note` (TEXT, maksimal 250 karakter) di tabel `schedules` |
| `0007_warna_subkelas_jadwal_tanggal` | Kolom `color` (hex `#RRGGBB`, subkelas lama diberi warna bergiliran) di `subclasses`, kolom `date` (jadwal satu tanggal) di `schedules`, dan tabel baru `schedule_exceptions` (pengecualian satu pertemuan) |
| `0008_progres_tugas` | Tabel `assignment_progress` untuk menyimpan status pengerjaan tugas tiap anggota (`todo`, `doing`, `done`) |
| `0009_avatar_pengguna` | Tabel `user_avatars` untuk menyimpan berkas foto profil unggahan manual pengguna |
| `0010_detail_profil` | Tabel `user_profiles` untuk menyimpan NIM dan bio pengguna |
| `0011_pengaman_constraint` | Sepuluh constraint `CHECK` untuk rentang `member_limit`, konsistensi jam & tanggal `schedules`, panjang teks, serta ukuran & sumber berkas |
| `0012_indeks_tanggal_jadwal` | Indeks gabungan `schedules(subclass_id, date)` untuk mempercepat query kalender per rentang tanggal |

Setelah `git pull` yang membawa migrasi baru, jalankan `npm run db:migrate`.
