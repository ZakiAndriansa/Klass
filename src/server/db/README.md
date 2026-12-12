# src/server/db

**Pemilik:** Fadlan · **Reviewer wajib:** Zaki

| Berkas            | Isi                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`        | Koneksi ke MySQL, mengekspor `db`                                                                                          |
| `schema/`         | Definisi tabel, satu berkas per kelompok tabel                                                                             |
| `schema/index.ts` | Mengekspor ulang semua tabel                                                                                               |
| `schema/auth.ts`  | Tabel pengguna dari Better Auth (`users`, `sessions`, `accounts`, `verifications`). Milik Zaki, tidak diubah dengan tangan |

`db` hanya boleh diimpor dari `src/server/models`.

## Waktu

Semua waktu disimpan dan dibaca sebagai UTC. `index.ts` memaksa setiap koneksi memakai zona waktu UTC (`SET time_zone = '+00:00'`), jadi hasilnya sama di Laragon (zona WIB) maupun Docker (zona UTC). Pengubahan ke WIB dilakukan saat menampilkan, bukan di database.

## Indeks

1. Setiap daftar berhalaman punya indeks gabungan: kolom saringan dulu, lalu kolom urutan. Contoh: daftar materi disaring `subclass_id` dan diurutkan `created_at`, jadi indeksnya `(subclass_id, created_at)`.
2. Pemecah seri urutan memakai `id` dengan arah yang sama, misalnya `desc(createdAt), desc(id)`. Arah campuran membuat MySQL mengurutkan ulang seluruh hasil (_filesort_).
3. Indeks satu kolom yang sudah menjadi awalan indeks gabungan dihapus, karena memperlambat setiap INSERT dan UPDATE.
4. Periksa query baru dengan `EXPLAIN`; kolom `key` harus berisi nama indeks dan `Extra` tidak boleh memuat `Using filesort`.
5. `push_subscriptions.endpoint` memakai collation `utf8mb4_bin` supaya peka huruf besar, sehingga query cukup `eq(endpoint, ...)` tanpa `CAST`.

Daftar lengkap indeks dan alasannya ada di `drizzle/0005_indeks_daftar.sql` dan `docs/keputusan.md` (7 Desember 2026).

## Mengubah tabel

1. Ubah atau tambah berkas di `schema/`.
2. `npm run db:generate -- --name=nama_singkat` membuat berkas SQL di folder `drizzle/`, misalnya `--name=tabel_kelas`. Baca hasilnya.
3. `npm run db:migrate` menerapkannya ke database lokal.
4. Berkas migrasi yang sudah masuk `main` tidak diubah lagi; buat migrasi baru.

Database lokal boleh dari Docker (`npm run db:up`, port 3307) atau dari Laragon (port 3306); caranya ada di `README.md` utama. Isinya bisa dilihat dengan `npm run db:studio`.

## Data contoh pengembangan (`BE-F12`)

Setelah `npm run db:migrate`, isi `ALLOW_DEV_SEED=true` di `.env` lokal lalu jalankan `npm run db:seed` untuk mengisi akun contoh (`/dev/login`), satu kelas contoh, dua subkelas, penugasan PJ, materi, jadwal, tugas, dan progres secara idempoten.

Pengaman seed (`assertSafeForDevSeed`):

1. Wajib ada `ALLOW_DEV_SEED=true` di `.env` lokal (bawaannya nonaktif).
2. `NODE_ENV` harus `development` atau `test` (selalu ditolak saat `NODE_ENV=production` meskipun `ALLOW_DEV_SEED=true`).
3. Host `DATABASE_URL` harus host lokal (`localhost`, `127.0.0.1`, `::1`, atau `db`).
4. **Jangan pernah mengisi `ALLOW_DEV_SEED` di konfigurasi server** (`beta.klass.my.id` maupun `klass.my.id`).

Skill: `klass-db`.
