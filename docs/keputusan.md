# Catatan Keputusan

Keputusan teknis yang sudah diambil beserta alasannya. Menambah pustaka baru atau mengubah keputusan di bawah harus dicatat di sini dan disetujui lead terkait (Zaki untuk backend, Aqil untuk frontend).

## 14 November 2026: stack dan struktur awal

| Keputusan                                                  | Alasan                                                                                                       | Diputuskan oleh                |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Next.js App Router, satu proyek untuk frontend dan backend | Ditetapkan PRD bagian 10; tim kecil cukup satu kode                                                          | PRD                            |
| TypeScript                                                 | Ditetapkan PRD; salah ketik nama field ketahuan sebelum dijalankan                                           | Zaki                           |
| Tailwind CSS 4 dan shadcn/ui                               | Ditetapkan PRD; tema kelas (F6) diterapkan lewat variabel CSS                                                | PRD                            |
| MySQL 8.4 dalam kontainer Docker                           | Ditetapkan PRD; semua anggota memakai versi yang sama                                                        | PRD                            |
| Drizzle sebagai ORM                                        | Dekat dengan SQL, cocok untuk menulis ulang skema lama ke MySQL                                              | Zaki                           |
| Better Auth untuk login Google                             | Pengganti Supabase Auth; magic link ditunda                                                                  | Zaki                           |
| npm sebagai package manager                                | Sudah ikut terpasang bersama Node.js, paling sedikit hambatan                                                | Zaki                           |
| Lapisan backend: URL, controller, model                    | Mengikuti pembagian tugas: Ahmad dan Bintang memegang URL dan controller, Fadlan memegang database dan model | Zaki                           |
| Batas lapisan ditegakkan ESLint                            | Kesalahan impor ketahuan otomatis, tidak bergantung pada review                                              | Zaki                           |
| MySQL lokal di port 3307                                   | Menghindari bentrok dengan MySQL Laragon atau XAMPP di 3306                                                  | Zaki                           |
| Cache Components tetap aktif                               | Bawaan Next.js 16.4 untuk proyek baru; bagian halaman yang mengambil data dibungkus `<Suspense>`             | Bawaan Next.js, belum ditinjau |

## 14 November 2026: standar pesan commit

Pesan commit selalu diawali `Add:`, `Update:`, `Delete:`, atau `Fix:`. Diputuskan Zaki supaya mudah diikuti anggota yang baru belajar Git. Format Conventional Commits (`feat`, `chore`, dan sejenisnya) tidak dipakai lagi.

## 14 November 2026: MySQL lokal boleh dari Laragon

MySQL untuk pengembangan boleh dari Docker atau dari Laragon, asalkan versinya 8. Yang membedakan hanya `DATABASE_URL` di `.env` masing-masing anggota. XAMPP tidak dipakai karena isinya MariaDB. Server produksi tetap memakai MySQL dalam kontainer sesuai PRD.

## 18 November 2026: design system Klass dan Docker penuh

| Keputusan                                                                                          | Alasan                                                                  | Diputuskan oleh                     |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| Tampilan memakai design system Klass (CSS berlingkup `.ds`, token `--ds-*`), bukan komponen shadcn | Gaya kertas dan map manila dari rancangan Figma                         | Aqil, masuk lewat PR #1             |
| Font dimuat lokal dari `src/app/fonts`                                                             | Tidak bergantung jaringan                                               | Aqil, masuk lewat PR #1             |
| `docker compose up` menjalankan aplikasi dan MySQL sekaligus                                       | Anggota bisa menjalankan proyek tanpa memasang Node.js                  | Commit 903c4f0, belum ditinjau Zaki |
| Setelah `git pull` memakai `npm ci`, bukan `npm install`                                           | Versi npm yang berbeda menulis ulang `package-lock.json` secara berbeda | Usulan, menunggu Zaki               |

Belum diputuskan: bagaimana tema kelas (F6) dihubungkan dengan token `--ds-*`.

## 18 November 2026: tabel pengguna

| Keputusan                                                                                         | Alasan                                                               | Diputuskan oleh |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------- |
| Tabel pengguna memakai bentuk dari Better Auth (`users`, `sessions`, `accounts`, `verifications`) | Bentuknya ditentukan pustaka; tabel lain cukup merujuk ke `users.id` | Zaki            |
| Nama tabel auth dijamakkan (`usePlural`)                                                          | Seragam dengan tabel lain                                            | Zaki            |
| Tidak ada tabel `profiles`; `is_superadmin` menjadi kolom tambahan di `users`                     | Nama dan avatar sudah ada di `users`, menghindari data ganda         | Zaki            |
| Skema auth dan migrasi pertama dibuat Zaki sebelum tabel lain                                     | Supaya Fadlan bisa memasang kunci asing ke pengguna                  | Zaki            |

## 18 November 2026: URL memakai bahasa Inggris

Alamat halaman dan API memakai bahasa Inggris huruf kecil, mengikuti nama use case yang dikenal
pengguna (`/dashboard`, `/classes`, `/login`, `/classes/request`), bukan terjemahan harfiah dari
bahasa Indonesia.

Alasan: alamat lebih mudah ditebak dan diketik, cocok dengan istilah yang sudah lazim di produk
lain sehingga pengguna baru tidak perlu menghafal terjemahan, dan memudahkan penamaan berkas serta
tautan antar-halaman.

Yang **tidak** berubah:

- Teks di dalam halaman tetap bahasa Indonesia (skill `klass-komponen`).
- `message` pada respons galat tetap bahasa Indonesia; hanya `code` yang berbahasa Inggris.
- Nama komponen, variabel, dan komentar tetap seperti sebelumnya.

Rujukannya skill `klass-halaman` (peta route) dan `klass-api` (penamaan URL). Mengubah alamat
berarti mengubah kedua skill itu juga.

## 19 November 2026: halaman Klass memakai kelas CSS sendiri, bukan utilitas Tailwind

Halaman yang memakai design system Klass (`.ds`: landing, galeri komponen, login, dasbor, dan
seluruh halaman kelas) hanya memakai nama kelas dari `src/app/styles/klass/`. Utilitas Tailwind
seperti `flex`, `gap-6`, atau `mt-8` tidak dipakai lagi di markup halaman dan layout.

Alasan: tampilan Klass sudah ditulis sebagai CSS biasa dengan token `--ds-*`. Mencampurnya dengan
utilitas Tailwind membuat dua sumber kebenaran untuk hal yang sama, dan perubahan kelas utilitas
(atau plugin yang merapikan urutan kelas) bisa diam-diam mengubah tampilan tanpa ada yang menyentuh
stylesheet Klass. Satu nama kelas yang jelas juga lebih mudah dicari saat memperbaiki tampilan.

Yang **tidak** berubah:

- Tailwind dan shadcn/ui tetap terpasang dan tetap dipakai di `src/components/ui` (area shadcn).
  Komponen contoh `src/components/shared/kartu-status.tsx` masih merakit `Card`/`Badge`/`Skeleton` dari
  sana, tetapi `className` miliknya sendiri sudah memakai kelas Klass (`kartu-status__*`).
- Token warna, jarak, dan tipografi tetap `--ds-*`; tidak ada warna mentah baru.
- Kelas baru ditulis di berkas yang sesuai: `shell.css` untuk cangkang halaman, `kelas.css` untuk
  halaman kelas, `meja.css` untuk dasbor (dulu `dashboard.css`, dihapus 21 November 2026).

## 20 November 2026: setiap koneksi MySQL dipaksa memakai UTC

`src/server/db/index.ts` menjalankan `SET time_zone = '+00:00'` pada setiap koneksi baru.

Alasan: opsi `timezone: "Z"` hanya mengatur cara aplikasi mengirim dan membaca waktu. MySQL tetap
memakai zona waktu komputernya, sehingga di Laragon (WIB) kolom yang diisi MySQL sendiri
(`created_at`, `updated_at`) terbaca tujuh jam lebih maju, sedangkan di Docker (UTC) tidak. Dengan
sesi dipaksa UTC, hasilnya sama di semua laptop dan di server.

Akibat untuk data lokal yang sudah ada di Laragon: waktu yang dulu ditulis aplikasi (misalnya masa
berlaku sesi) terbaca tujuh jam lebih awal. Untuk data contoh ini tidak perlu diperbaiki.

## 20 November 2026: nama field API memakai bahasa Inggris

Sebelumnya tidak seragam: akun contoh memakai `nama` dan `idPengguna`, endpoint subkelas memakai
`name` dan `classId`. Diputuskan Zaki: yang dibaca program berbahasa Inggris (URL, nama field JSON,
nilai pilihan, `code`), yang dibaca orang berbahasa Indonesia (`message`, teks tampilan). Nama field
mengikuti nama kolom database dalam `camelCase`, supaya tidak ada dua nama untuk hal yang sama.
Nama berkas di `src/app/api`, `src/server/controllers`, dan `src/types/api` mengikuti nama sumber
daya di URL. Nama fungsi dan variabel di kode tidak berubah. Rinciannya di `docs/api.md`.

Yang ikut diubah: `HealthDto` dan `DevAccountDto`, serta body `POST /api/v1/dev/session`
(`idAkun` menjadi `accountId`).

## 20 November 2026: lapisan izin dan penjagaan halaman

| Keputusan                                                                           | Alasan                                                                                                                                       |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Pemeriksaan peran hanya ditulis di `src/server/permissions`, dipanggil controller   | Satu tempat untuk diuji per peran; controller tidak menulis `if (role === ...)`                                                              |
| Peran tidak diperiksa di proxy (dulu middleware)                                    | Peran berlaku per kelas dan harus dibaca dari database; proxy hanya mengalihkan pengunjung tanpa cookie sesi                                 |
| Penjagaan halaman ditaruh di halaman, bukan di `layout.tsx`                         | Dicoba di layout: Next.js merender layout dan halaman terpisah, sehingga isi halaman tetap terkirim ke yang tidak berhak                     |
| Orang luar di kelas privat mendapat 404, di kelas terdaftar 403                     | Keberadaan kelas privat tidak boleh bisa ditebak                                                                                             |
| Kelas yang diarsipkan hanya bisa dibaca; mengubahnya dijawab 409                    | PRD menyebut datanya disimpan, tetapi tidak menyebut boleh diubah. Bila tim memutuskan lain, ubah `ensureEditable` di `permissions/class.ts` |
| `forbidden()` milik Next.js tidak dipakai; 403 di halaman dialihkan ke `/forbidden` | `forbidden()` masih eksperimental di Next.js 16.4                                                                                            |
| Sesi dibaca frontend lewat `/api/v1/session`, bukan `/api/v1/dev/session`           | Alamat `dev` menjawab 404 di produksi, sehingga tombol Keluar tidak berfungsi di sana                                                        |

## 20 November 2026: 400 untuk kiriman yang salah

Body yang bukan JSON dulu dijawab 500. Sekarang `route.ts` membaca body dengan `readJson(req)` dan
jawabannya 400. Empat pesan di model yang sebenarnya salah masukan dipindah dari 409 ke 400 (materi
tanpa file dan tautan, kelas privat tanpa kode undangan, pengingat tidak sebelum tenggat, poster
berulang dalam satu perubahan urutan), dan hari jadwal di luar 1 sampai 7 sekarang dijawab 400,
bukan 500. Patokannya: 400 bila kiriman yang sama tidak akan pernah berhasil, 409 bila kirimannya
benar tetapi keadaan datanya tidak memungkinkan.

## 21 November 2026: nama di backend memakai bahasa Inggris

Sebelumnya hanya URL dan nama field JSON yang berbahasa Inggris, sedangkan nama fungsi, model,
tipe, dan berkas backend berbahasa Indonesia. Akibatnya muncul nama campuran seperti
`ambilProfile` dan `buatSubkelas`, dan kunci berbahasa Indonesia di hasil model berisiko ikut
terkirim ke frontend. Sekarang semuanya bahasa Inggris.

Yang berubah: nama fungsi, objek model dan metodenya, tipe, konstanta, dan berkas di
`src/server`, `src/types/api`, dan `src/app/api`, beserta kunci data di hasil model dan fungsi
izin. Yang **tidak** berubah: URL, tabel dan kolom database (tidak ada migrasi), isi respons API
selain satu field di bawah, komentar, `message` galat, nama tes, dan seluruh kode frontend.

Satu field API ikut berganti: body `POST /api/v1/classes/{classId}/subclasses` memakai
`pjUserIds`, bukan lagi `pjAwal`.

Padanan yang paling sering dipakai:

| Lama                                            | Baru                                                 |
| ----------------------------------------------- | ---------------------------------------------------- |
| `bacaJson(req)`                                 | `readJson(req)`                                      |
| `ambilSesi()`, `keluar()`                       | `getSession()`, `signOut()`                          |
| `sesiSaya()`, `keluarSesi()`                    | `getMySession()`, `endSession()`                     |
| `wajibLogin()`, `wajibSuperadmin()`             | `requirePageLogin()`                                 |
| `untukHalaman(fn)`                              | `forPage(fn)`                                        |
| `bacaAksesKelas()`, `aksesKelasSaya()`          | `readClassAccess()`, `getMyClassAccess()`            |
| `{ user, kelas, role }` dari fungsi izin        | `{ user, classData, role }`                          |
| opsi `{ bolehArsip: true }`                     | `{ allowArchived: true }`                            |
| `kelasModel`, `anggotaKelasModel`               | `classModel`, `classMemberModel`                     |
| `subkelasModel`, `materiModel`                  | `subclassModel`, `materialModel`                     |
| `jadwalModel`, `tugasModel`                     | `scheduleModel`, `assignmentModel`                   |
| `cariPerId`, `buat`, `ubah`, `hapus`            | `findById`, `create`, `update`, `remove`             |
| `daftar`, `daftarPerKelas`, `daftarPerSubkelas` | `list`, `listByClass`, `listBySubclass`              |
| hasil daftar `{ baris, total }`                 | `{ rows, total }`                                    |
| `ambilHalaman()`, tipe `Halaman`                | `paginate()`, tipe `Pagination`                      |
| `SesiDto`, `AksesKelasDto`, `SubkelasDto`       | `SessionDto`, `ClassAccessDto`, `SubclassDto`        |
| `ApiSukses`, `ApiGagal`, `MetaDaftar`           | `ApiSuccess`, `ApiFailure`, `ListMeta`               |
| `models/kelas.ts`, `models/anggota-kelas.ts`    | `models/class.ts`, `models/class-member.ts`          |
| `models/materi.ts`, `jadwal.ts`, `tugas.ts`     | `models/material.ts`, `schedule.ts`, `assignment.ts` |
| `auth/sesi.ts`, `konfigurasi.ts`, `akun-dev.ts` | `auth/session.ts`, `config.ts`, `dev-accounts.ts`    |
| `permissions/kelas.ts`, `halaman.ts`            | `permissions/class.ts`, `page.ts`                    |
| `types/api/umum.ts`                             | `types/api/common.ts`                                |

Kunci hasil fungsi izin bernama `classData`, bukan `class`, karena `class` kata khusus di
JavaScript dan tidak bisa ditulis sebagai `const { class } = ...`.

Bagi yang punya branch dari sebelum perubahan ini: setelah `git pull origin main`, jalankan
`npm run typecheck`. Setiap nama lama yang masih dipakai akan muncul sebagai galat, dan
penggantinya ada di tabel di atas.

## 21 November 2026: `/dashboard` jadi Meja, `/admin` dihapus

`/admin` dihapus dan disatukan ke `/dashboard`. Satu rute, dua tampilan, dipilih dari
`users.is_superadmin`:

| Peran      | Tampilan | Isi                                              |
| ---------- | -------- | ------------------------------------------------ |
| pengguna   | Meja     | agenda lintas kelas, tenggat, tab map, kabar     |
| superadmin | Loket    | antrean pengajuan, undangan admin, kondisi situs |

Alasan: `/admin` pada dasarnya adalah pratinjau `/dashboard` untuk peran lain, dan memisahkannya
membuat superadmin kehilangan agenda pribadinya. Peran website dan peran kelas berlaku di scope
berbeda, jadi tidak seharusnya menghalangi akses ke Meja.

Yang ikut berubah:

- Redirect superadmin ke `/admin` dihapus; `redirectTo` akun contoh superadmin menjadi
  `/dashboard`.
- Sidebar `SisiDasbor` dan `KerangkaDasbor` dihapus. Navigasi memakai satu navbar dengan tiga tab
  (Meja/Loket, Kelas, Profil), sehingga tidak ada dua sumber navigasi untuk tujuan yang sama.
- `dashboard.css` (1027 baris, 22 kelas mati) diganti `meja.css`. Token `--ds-dash-*` yang hanya
  dipakai dasbor lama dihapus; `--ds-shadow-dash-sheet` menjadi `--ds-shadow-kertas-panel` dan
  tetap dipakai `kelas.css`.
- `requirePageSuperadmin()` dihapus karena tidak ada lagi halaman yang perlu menolak peran.
  Tampilan dipilih, bukan ditolak.
- Kartu statistik dihapus. Metrik yang dipantau peran ini adalah umur pengajuan tertua, ditulis
  sebagai kalimat di kepala antrean dan berubah merah setelah 48 jam.
- Penolakan pengajuan sekarang wajib beralasan; sebelumnya alasan sudah ditampilkan ke pengaju
  tetapi UI tidak pernah memintanya.

## 4 Desember 2026: kontrak URL kelas (F3, F4, F5)

Diputuskan Zaki. Bentuk URL-nya dicatat di `docs/api.md`.

| Keputusan                                                                                                            | Alasan                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tidak ada URL untuk menaikkan atau menurunkan admin; `classMemberModel.updateRole` belum dibuka ke luar              | PRD hanya mengenal dua jalan menjadi admin: pengaju yang disetujui, atau ditunjuk superadmin lewat undangan email (F3)                             |
| Pengaturan kelas diubah lewat `PATCH /classes/{classId}`; tampilan tetap di `PATCH /classes/{classId}/theme`         | Tema punya pemeriksaan sendiri (kontras warna) dan termasuk fitur lain (F6), jadi kontraknya tidak ikut berubah                                    |
| Batas anggota boleh diisi lebih kecil dari jumlah anggota sekarang                                                   | Anggota lama tidak dikeluarkan, hanya yang baru bergabung ditolak; model sudah berperilaku begitu                                                  |
| `PATCH` kelas parsial: semua field opsional, `name` bila dikirim tetap 3 sampai 50 karakter, body kosong ditolak     | Dipakai untuk mengubah satu hal saja, misalnya batas anggota; polanya sama dengan `updateSubclassSchema`                                           |
| Aturan `name` kelas memakai satu definisi untuk `POST` dan `PATCH`                                                   | Nama yang lolos saat dibuat tidak boleh ditolak saat diubah                                                                                        |
| Kick lewat `DELETE .../members/{userId}`; blokir lewat `POST .../bans`; buka blokir lewat `DELETE .../bans/{userId}` | Blokir punya alasan (`reason`) yang tidak cocok dititipkan di query, dan buka blokir tetap butuh alamat `bans`. Di model tetap satu fungsi         |
| Penerima undangan admin memakai `GET /admin-invites` dan `POST /admin-invites/{inviteId}/accept`, `classId` di body  | URL tiga tingkat dilarang; query hanya untuk membaca daftar; `classId` sudah ada di hasil daftar undangan sehingga frontend tinggal mengirim balik |
| Email dan ID penerima undangan dibaca dari sesi, tidak pernah dari body                                              | Kalau dari body, orang bisa menerima undangan milik orang lain                                                                                     |

Belum diputuskan: PRD menulis undangan admin "aktif saat orang itu login pertama". Sekarang belum ada
kode yang menerima undangan saat login, jadi halaman setelah login yang memanggil dua URL di atas,
entah otomatis atau lewat tombol. Pilihannya di tangan Aqil; kontraknya sama untuk keduanya.

## 4 sampai 5 Desember 2026: lanjutan kontrak kelas, poster, dan jadwal

Diputuskan Zaki. Rinciannya di `docs/api.md`.

| Keputusan                                                                                                                          | Alasan                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /class-requests` bawaannya hanya yang `pending`; status lain lewat `?status=`                                                 | URL itu antrean kerja superadmin, jadi yang perlu ditangani tampil lebih dulu                                                                                             |
| Pengaju melihat pengajuannya sendiri lewat `GET /class-requests/me`, bawaannya semua status                                        | Antrean superadmin dan riwayat pengaju punya bawaan yang berbeda; satu URL tidak bisa punya dua bawaan, dan controller tidak perlu bercabang menurut peran                |
| Menolak pengajuan wajib `reason` (1 sampai 500 karakter); `rejectionReason` ada di semua response kelas, `null` bila tidak ditolak | Pengaju perlu tahu kenapa ditolak supaya bisa mengajukan ulang dengan benar                                                                                               |
| Response undangan admin memuat `className`                                                                                         | Penerima undangan perlu tahu kelasnya tanpa memanggil URL lain                                                                                                            |
| `PATCH /classes/{classId}` boleh mengubah `name`, `memberLimit`, `isListed`, dan `inviteCode`                                      | Wajar untuk admin, dan model sudah menjaga aturannya (kelas privat wajib punya kode). Catatan 4 Desember yang hanya menyebut `name` dan `memberLimit` digantikan oleh ini |
| Poster dibaca lewat satu URL `GET /posters`; superadmin menambah `?status=all` untuk melihat yang nonaktif                         | Pengunjung dan superadmin membaca data yang sama, hanya saringannya berbeda                                                                                               |
| Urutan poster diubah lewat `POST /posters/reorder` dengan body `{ "items": [{ "id", "sortOrder" }] }`, khusus superadmin           | Mengubah urutan adalah aksi, bukan CRUD (aturan URL nomor 3); semua urutan berubah dalam satu langkah, atau tidak sama sekali                                             |
| Jam jadwal selalu `HH:MM` 24 jam, saat dikirim maupun di response; `weekday` angka 1 (Senin) sampai 7 (Minggu)                     | Yang dikirim dan yang diterima frontend bentuknya sama                                                                                                                    |

## 6 Desember 2026: kode undangan, gabung, blokir, berkas, dan notifikasi

Diputuskan Zaki.

| Keputusan                                                                                                                                                                                                                  | Alasan                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PATCH /classes/{classId}/theme` selalu mengganti seluruh tema; isian yang tidak dikirim ikut terhapus. Ini pengecualian aturan `PATCH` parsial                                                                            | Membuat tema benar-benar parsial berarti pemeriksaan kontras harus menggabungkan warna lama dan baru, yang mudah salah. Formulir tema memang selalu menampilkan kelima isian, jadi frontend cukup mengirim semuanya |
| `inviteCode` tetap ada di response kelas untuk semua anggota. Frontend boleh menyembunyikannya dari anggota yang bukan admin                                                                                               | Untuk sekarang cukup di tampilan; kode bukan rahasia besar karena admin bisa menggantinya kapan saja                                                                                                                |
| Gabung kelas privat cukup dengan kode lewat `POST /classes/join`, tanpa `classId`. `POST /classes/{classId}/join` tetap untuk tombol gabung di kelas terdaftar                                                             | Tanpa ini, orang hanya bisa masuk kelas privat bila sudah tahu `classId`, padahal yang dibagikan admin adalah kodenya                                                                                               |
| Admin kelas bisa melihat daftar blokir lewat `GET /classes/{classId}/bans`                                                                                                                                                 | Tanpa daftar, admin tidak bisa membuka blokir orang yang sudah lupa siapa                                                                                                                                           |
| Aksi admin pada subkelas (ubah, hapus, tunjuk dan cabut PJ) memakai `requireSubclassAdmin(subclassId)`                                                                                                                     | Satu pemeriksaan di folder izin menggantikan tiga langkah yang ditulis berulang, dan orang luar kelas privat selalu mendapat pesan "Subkelas tidak ditemukan"                                                       |
| Materi berupa foto diunggah langsung dan isinya disimpan di tabel `materials` (kolom `file_data` dan `file_type`), maksimal 5 MB, hanya JPG, PNG, WEBP, dan GIF. Video dan berkas lain disimpan sebagai tautan (`linkUrl`) | Belum ada layanan penyimpanan berkas, dan tabel materi sudah punya kolom nama dan ukuran berkas. Membatasi ke foto menjaga ukuran database tetap kecil                                                              |
| Foto materi dibuka lewat `GET .../materials/{materialId}/photo`, khusus anggota kelas dan superadmin                                                                                                                       | Foto materi adalah isi kelas, jadi aturannya sama dengan membaca materi                                                                                                                                             |
| `POST /push-subscriptions` menjawab 201 untuk langganan baru dan 200 bila endpoint sudah terdaftar                                                                                                                         | Sesuai arti status: 201 hanya bila benar-benar ada yang dibuat                                                                                                                                                      |
| Endpoint push hanya diterima dari layanan push browser (Chrome, Firefox, Safari, Edge)                                                                                                                                     | Server nanti mengirim permintaan ke alamat itu; tanpa batas, orang bisa menyuruh server memanggil alamat sembarang                                                                                                  |
| Waktu pengingat tugas yang sudah lewat ditolak                                                                                                                                                                             | Pengingat seperti itu tidak akan pernah terkirim                                                                                                                                                                    |

## 7 Desember 2026: hasil scan alur, performa, dan keamanan

Diputuskan Zaki.

| Keputusan                                                                                                                                                                                                                              | Alasan                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kode undangan dibuat server, berbentuk `XXXX-XXXX` dari 31 huruf dan angka. Admin tidak bisa mengetik kode sendiri, hanya meminta kode baru lewat `regenerateInviteCode: true`. Kode dicocokkan tanpa membedakan huruf besar dan kecil | Kode pendek pilihan admin bisa ditebak, dan jawaban 409 "kode sudah dipakai" membocorkan kode kelas lain. Menggantikan baris 5 Desember tentang `inviteCode` di `PATCH /classes/{classId}` |
| Admin hanya bisa mengeluarkan dan memblokir anggota biasa. Sasaran admin, termasuk diri sendiri, dijawab 403                                                                                                                           | Admin bisa didapat dari pengajuan atau undangan superadmin, jadi sesama admin tidak boleh saling mengambil alih kelas. Admin yang bermasalah diurus superadmin                             |
| Admin kelas mengarsipkan kelas lewat `POST /classes/{classId}/archive`, dan arsip tidak bisa dibatalkan                                                                                                                                | PRD tidak menyebut siapa yang mengarsipkan; admin paling tahu kapan kelasnya selesai. Tanpa pembatalan, alurnya tetap sederhana                                                            |
| Hanya superadmin yang menghapus kelas (`DELETE /classes/{classId}`) dan mereset tema (`DELETE /classes/{classId}/theme`)                                                                                                               | Sesuai PRD bagian 3 dan 7                                                                                                                                                                  |
| Anggota bisa keluar sendiri lewat `POST /classes/{classId}/leave`; admin terakhir ditolak 409                                                                                                                                          | Tanpa ini, satu-satunya jalan keluar adalah minta dikeluarkan admin                                                                                                                        |
| Pengaju bisa membatalkan pengajuan yang masih `pending` lewat `DELETE /class-requests/{requestId}`                                                                                                                                     | Pengajuan yang salah ketik tidak perlu menunggu ditolak superadmin                                                                                                                         |
| Pengajuan yang ditolak melepas kode undangannya                                                                                                                                                                                        | Supaya pengaju bisa mengajukan ulang tanpa bentrok kode                                                                                                                                    |
| Body JSON maksimal 100 KB dan unggahan foto sekitar 5 MB; lebih dari itu dijawab 413 `PAYLOAD_TOO_LARGE` sebelum dibaca habis. Izin unggah foto diperiksa sebelum body dibaca                                                          | Tanpa batas, orang tanpa login bisa menghabiskan memori server dengan body raksasa                                                                                                         |
| Kelas terdaftar dicari lewat `GET /listed-classes?q=` (F4), khusus pengguna yang login. Isinya hanya `id`, `name`, dan `style`                                                                                                         | Fungsi modelnya sudah ada tetapi belum punya URL, sehingga kelas terdaftar hanya bisa dimasuki bila `classId`-nya sudah diketahui                                                          |
| `GET /class-requests/me` hanya menampilkan `inviteCode` selama pengajuan `pending`                                                                                                                                                     | Pengaju yang sudah keluar dari kelasnya tetap bisa membaca kode terbaru lewat riwayat pengajuan, padahal ia tidak bisa diblokir karena bukan anggota lagi                                  |
| Alamat Better Auth `/api/auth/update-user` dan `/api/auth/change-email` ditutup                                                                                                                                                        | Profil hanya diubah lewat `PATCH /profile` yang memvalidasi nama dan foto; email tidak boleh berganti karena undangan admin dicocokkan dengan email                                        |
| Status kelas diperiksa ulang di dalam transaksi setiap perubahan isi kelas. Materi, jadwal, dan tugas memakai kunci `FOR SHARE`; arsip dan hapus subkelas memakai `FOR UPDATE`                                                         | Kelas bisa diarsipkan di antara pemeriksaan izin dan penyimpanan; tanpa ini perubahannya tetap masuk ke kelas yang sudah diarsipkan                                                        |
| Hapus subkelas menghapus foto materinya 20 baris per transaksi lebih dulu                                                                                                                                                              | Sama seperti hapus kelas: penghapusan data foto yang besar tidak boleh menahan aksi lain di kelas itu                                                                                      |
| Pecahan detik pada `dueAt` dan `reminderTimes` dibuang sebelum divalidasi                                                                                                                                                              | Kolom `TIMESTAMP` membulatkan pecahan detik, sehingga pengingat bisa tersimpan sama dengan tenggat                                                                                         |
| Server produksi wajib dijalankan dengan `npm run build` lalu `npm start`, bukan `npm run dev` atau `docker compose up`                                                                                                                 | Mode pengembangan menyalakan login akun contoh, sehingga siapa pun bisa masuk sebagai superadmin                                                                                           |

## 7 Desember 2026: optimasi backend dan database

Diputuskan Zaki. Rinciannya di `docs/laporan-optimasi.md`.

| Keputusan                                                                                                                       | Alasan                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Pemeriksaan izin membaca kelas, peran, subkelas, dan status PJ dalam satu query (`accessModel`)                                 | Sebelumnya dua sampai empat query terpisah untuk setiap request                                       |
| Migrasi 0005: indeks gabungan sesuai saringan dan urutan setiap daftar berhalaman, menggantikan indeks satu kolom yang tercakup | Daftar tidak lagi membaca seluruh tabel atau mengurutkan ulang (filesort); diperiksa dengan `EXPLAIN` |
| Urutan "terbaru dulu" memakai `id` menurun sebagai pemecah seri                                                                 | Arah urutan yang sama membuat indeks bisa dibaca mundur tanpa filesort                                |
| Kolom `push_subscriptions.endpoint` ber-collation `utf8mb4_bin`                                                                 | Endpoint push peka huruf besar; kunci unik tidak boleh menganggap dua endpoint berbeda sebagai sama   |
| Urutan poster diubah dengan satu `UPDATE ... CASE`, maksimal 100 poster per kiriman                                             | Sebelumnya satu UPDATE per poster tanpa batas jumlah                                                  |
| `listDueReminders(batas, limit)` tanpa halaman                                                                                  | Pengingat yang ditandai terkirim keluar dari hasil, sehingga halaman berikutnya melompati baris       |

## 7 Desember 2026: tema kelas (F6) dan UX penerimaan undangan admin

Diputuskan untuk frontend (Aqil). Menutup dua catatan "Belum diputuskan" sebelumnya (18 November dan 4 Desember).

| Keputusan                                                                                                                                                                                                                                                                                                              | Alasan                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tema kelas (`ClassStyle`) dipetakan ke variabel lokal `.kelas-*` (`--kelas-aksen`, `--kelas-aksen-teks`, `--kelas-aksen-lembut`, `--kelas-aksen-garis`, `--kelas-latar-gambar`) pada `.kelas-page` dan `.kelas-kartu`; `logoUrl` & `bannerUrl` dirender di hero/kartu, dan `backgroundUrl` dilapisi wash kertas 90–94% | Menjaga identitas visual kertas Klass tetap konsisten, menjamin keterbacaan teks, dan langsung memanfaatkan pemeriksaan kontras WCAG ≥ 4,5:1 (`contrastRatio`) di dialog "Atur tema" sebelum dikirim ke `PATCH /classes/{classId}/theme` |
| Undangan admin diterima secara eksplisit lewat kartu konfirmasi (`KartuUndanganAdminSaya`) di `/dashboard` dan `/classes`, bukan diam-diam otomatis saat login                                                                                                                                                         | Penerima tahu persis kelas mana yang mengundangnya sebelum mengambil tanggung jawab sebagai admin, dan tetap terlihat baik saat mendarat di `/dashboard` maupun `/classes`                                                               |

## 7 Desember 2026: status dan catatan jadwal

Diputuskan Zaki. Migrasi `0006_jadwal_status_catatan`.

| Keputusan                                                                                          | Alasan                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kolom `schedules.status` berupa enum `offline`, `online`, `hybrid`, wajib terisi, bawaan `offline` | Pilihan tetap membuat frontend bisa menampilkan lencana dan menyaring jadwal dengan konsisten. Nilai bawaan membuat jadwal lama dan form yang belum mengirim `status` tetap berjalan |
| Kolom `schedules.note` bertipe TEXT, boleh kosong, maksimal 250 karakter                           | Tempat keterangan bebas seperti nomor ruangan atau tautan rapat. Batas 250 dijaga Zod dan juga CHECK `schedules_note_length_check` di database                                       |

## 8 Desember 2026: warna subkelas dan jadwal per tanggal

Diputuskan Zaki atas permintaan Aqil. Migrasi `0007_warna_subkelas_jadwal_tanggal`.

| Keputusan                                                                                                                | Alasan                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kolom `subclasses.color` berupa kode hex `#RRGGBB` huruf besar, wajib terisi, dijaga CHECK `subclasses_color_check`      | Penanda subkelas di kalender dan kartu. Hex bebas dipilih supaya admin bisa memakai warna apa saja. Bila tidak dikirim, server memilih bergiliran dari `SUBCLASS_COLOR_PALETTE`; subkelas lama diberi warna dari palet yang sama saat migrasi                                                                                      |
| Kolom `schedules.date` boleh kosong: kosong berarti jadwal mingguan, terisi berarti jadwal satu tanggal                  | Cukup satu tabel untuk dua jenis jadwal, dan semua endpoint jadwal lama tetap berlaku. `weekday` jadwal satu tanggal diisi dari tanggalnya supaya urutan daftar tetap benar                                                                                                                                                        |
| Tabel baru `schedule_exceptions` untuk memindah, mengubah, atau meniadakan satu pertemuan jadwal mingguan                | Sebelumnya mengedit jadwal mengubah semua minggu. Pengecualian menyimpan isi pertemuan pengganti secara lengkap (tanggal, jam, status, catatan), jadi perubahan jadwal mingguan setelahnya tidak ikut mengubah pertemuan yang sudah dipindah. Satu pertemuan hanya punya satu pengecualian (UNIQUE `schedule_id`, `original_date`) |
| Jenis jadwal tidak bisa berganti lewat PATCH, dan mengganti `weekday` jadwal mingguan menghapus pengecualiannya          | Tanggal pertemuan asli pada pengecualian lama tidak cocok lagi dengan hari yang baru, jadi lebih aman dihapus daripada dibiarkan menggantung                                                                                                                                                                                       |
| Endpoint kalender `GET /classes/{classId}/schedules/calendar` menjabarkan jadwal per tanggal di server, maksimal 62 hari | Frontend tidak perlu menghitung ulang aturan pengecualian, cukup menampilkan. Batas 62 hari (sekitar dua bulan) menjaga ukuran respons tanpa perlu halaman                                                                                                                                                                         |

## 10 Desember 2026: pengiriman notifikasi pengingat tugas

Diputuskan Zaki bersama Aqil. Tanpa migrasi baru; tabel `push_subscriptions` dan `assignment_reminders` sudah ada.

| Keputusan                                                                                                                                                                               | Alasan                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pengingat hanya dikirim ke anggota kelas yang progres tugasnya belum `done` (belum punya baris progres juga dihitung belum)                                                             | Yang sudah selesai tidak perlu diganggu. Data progres sudah ada sejak tabel `assignment_progress` (PR #47)                                                                                                                                                             |
| Worker berupa proses Node terpisah (`npm run worker`) yang memeriksa setiap menit, bukan cron atau antrean                                                                              | Paling sederhana: tidak butuh Redis atau cron di server, cukup satu layanan tambahan di Docker Compose. Ketelitian satu menit cukup untuk pengingat tenggat                                                                                                            |
| Pengingat diklaim (`sent_at` diisi) sebelum dikirim                                                                                                                                     | Dua worker yang berjalan bersamaan tidak mengirim pengingat yang sama dua kali. Akibatnya, bila server mati tepat di tengah pengiriman, satu pengingat bisa tidak sampai. Untuk pengingat, lebih baik terlewat sekali daripada dobel                                   |
| Pengingat yang tenggat tugasnya sudah lewat diklaim tetapi tidak dikirim, dan TTL push tidak melebihi sisa waktu sampai tenggat (maksimal 1 hari)                                       | Setelah tenggat, pengingat tidak berguna lagi, misalnya setelah worker sempat mati lama                                                                                                                                                                                |
| Langganan yang dijawab 404 atau 410 oleh layanan push langsung dihapus                                                                                                                  | Itu tanda pengguna menghapus data browser atau mencabut izin; mengirim ulang hanya membuang waktu                                                                                                                                                                      |
| Kunci VAPID di `.env` server (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), kunci publik diambil frontend lewat `GET /push-subscriptions/public-key`, bukan `NEXT_PUBLIC_` | Nilai `NEXT_PUBLIC_` dibakukan saat build, sehingga beta dan produksi harus dibuild terpisah bila kuncinya berbeda. Lewat endpoint, satu hasil build bisa dipakai di kedua server. Mengganti kunci mematikan semua langganan lama, jadi kunci dibuat sekali per server |
| Service worker frontend hanya untuk notifikasi, tanpa cache offline                                                                                                                     | Menghindari halaman lama yang tersangkut di HP pengguna                                                                                                                                                                                                                |

## Ditunda

| Hal                                       | Menunggu                                                              |
| ----------------------------------------- | --------------------------------------------------------------------- |
| URL naik turun admin kelas (`updateRole`) | Kebutuhan nyata di luar PRD                                           |
| Data contoh keanggotaan untuk akun contoh | Disusun Fadlan dan Zaki                                               |
| Manifest PWA, `sw.js`, tombol notifikasi  | Dikerjakan Aqil (`docs/panduan-frontend-notifikasi.md`)               |
| Dockerfile produksi, HTTPS                | Mendekati rilis                                                       |
| `.github/CODEOWNERS`                      | Nama pengguna GitHub tiap anggota                                     |
| Layanan penyimpanan berkas sungguhan      | Menggantikan kolom foto di `materials` bila database mulai membengkak |
