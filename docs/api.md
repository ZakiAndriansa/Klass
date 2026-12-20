# Kontrak API Klass

Dokumen ini adalah kesepakatan antara backend dan frontend. Setiap URL baru dicatat di sini oleh pembuatnya (Ahmad atau Bintang) sebelum atau bersamaan dengan kodenya, dan disetujui Zaki.

Alamat dasar: `/api/v1`

## Penamaan URL

1. Bahasa Inggris, kata benda jamak, huruf kecil, tanda hubung bila dua kata: `/api/v1/classes`, `/api/v1/classes/{classId}/members`.
2. Sumber daya bersarang paling dalam dua tingkat: `/classes/{classId}/subclasses`, lalu `/subclasses/{subclassId}/materials`.
3. Aksi yang bukan CRUD memakai sub-sumber-daya dengan POST: `POST /classes/{classId}/join`, `POST /class-requests/{id}/approve`.
4. Daftar selalu berhalaman: `?page=1&limit=20`, batas atas `limit` 100.
5. Bila sebuah aksi butuh ID kedua yang tidak muat di URL dua tingkat, ID itu dikirim di body, bukan di query: `POST /admin-invites/{inviteId}/accept` dengan `{ "classId": "..." }`. Query hanya dipakai untuk membaca daftar.
6. `PATCH` bersifat parsial: semua field opsional, field yang dikirim tetap divalidasi, dan body kosong `{}` dijawab 400. Ada dua pengecualian: `PATCH /profile`, yang masih mewajibkan `name`, dan `PATCH /classes/{classId}/theme`, yang selalu mengganti seluruh tema.

## Penamaan field

Aturannya satu: **yang dibaca program berbahasa Inggris, yang dibaca orang berbahasa Indonesia.**

| Bagian                                | Bahasa    | Contoh                                         |
| ------------------------------------- | --------- | ---------------------------------------------- |
| URL                                   | Inggris   | `/classes/{classId}/subclasses`                |
| Nama field di body dan di `data`      | Inggris   | `name`, `classId`, `createdAt`, `isSuperadmin` |
| Nilai pilihan (enum)                  | Inggris   | `"admin"`, `"member"`, `"connected"`           |
| `error.code`                          | Inggris   | `FORBIDDEN`                                    |
| `error.message` dan teks untuk tampil | Indonesia | `"Kamu tidak punya izin untuk aksi ini."`      |

Rinciannya:

1. Nama field memakai `camelCase`. Bila field itu berasal dari kolom database, namanya mengikuti kolomnya: kolom `class_id` menjadi `classId`, `created_at` menjadi `createdAt`. Jangan diterjemahkan menjadi `idKelas` atau `nama`.
2. Tanggal dikirim sebagai teks ISO 8601 UTC, misalnya `"2026-11-20T03:00:00.000Z"`.
3. Nama berkas di `src/app/api`, `src/server/controllers`, dan `src/types/api` mengikuti nama sumber daya di URL: `subclass.ts`, `session.ts`, `class-access.ts`.
4. Di backend, nama fungsi, model, tipe, dan berkas juga bahasa Inggris: `createSubclass`, `classModel.findById`, `SessionDto`, `class-member.ts`. Yang tetap bahasa Indonesia hanya yang dibaca orang: komentar, `message`, dan nama tes. Daftar padanan nama lama dan baru ada di `docs/keputusan.md` (21 November 2026).

## Bentuk respons

Berhasil:

```json
{ "data": { "id": "..." } }
```

Berhasil, berupa daftar berhalaman:

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 57 } }
```

Gagal:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Kamu tidak punya izin untuk aksi ini.",
    "details": null
  }
}
```

Frontend bercabang berdasarkan `error.code` dan menampilkan `error.message` ke pengguna.

## Kode galat

| Status | `code`              | Kapan                                                                                     |
| ------ | ------------------- | ----------------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`  | Data yang dikirim salah, termasuk body yang bukan JSON; `details` berisi galat per field  |
| 401    | `UNAUTHORIZED`      | Belum login, atau sesinya sudah habis                                                     |
| 403    | `FORBIDDEN`         | Sudah login tetapi perannya tidak cukup                                                   |
| 404    | `NOT_FOUND`         | Data tidak ada, atau ada tetapi tidak boleh diketahui                                     |
| 409    | `CONFLICT`          | Datanya benar, tetapi bertabrakan dengan keadaan sekarang, misalnya sudah menjadi anggota |
| 413    | `PAYLOAD_TOO_LARGE` | Body terlalu besar: JSON lebih dari 100 KB, atau unggahan foto lebih dari sekitar 5 MB    |
| 500    | `INTERNAL_ERROR`    | Galat tak terduga di server                                                               |

Beda 400 dan 409: 400 berarti kirimannya sendiri yang salah (jam selesai sebelum jam mulai), jadi mengirim ulang data yang sama tidak akan pernah berhasil. 409 berarti kirimannya benar tetapi keadaannya tidak memungkinkan (kelas sudah penuh).

Pada sebagian besar endpoint, body dan query diperiksa sebelum login dan peran. Jadi kiriman yang salah dari pengguna yang belum login bisa dijawab 400, bukan 401. Frontend jangan mengandalkan 401 untuk mendeteksi sesi habis pada kiriman yang belum tentu valid; pakai `GET /session`.

Kelas yang sudah diarsipkan bersifat baca saja. Aturan ini juga berlaku bila kelas diarsipkan tepat saat sebuah perubahan sedang disimpan: perubahan itu dijawab `CONFLICT` dan tidak tersimpan.

## Login dan peran

Peran di Klass berlaku **per kelas**. Orang yang sama bisa admin di satu kelas dan anggota biasa di kelas lain. Karena itu ada dua pertanyaan terpisah:

| Pertanyaan                 | Endpoint                               |
| -------------------------- | -------------------------------------- |
| Siapa yang sedang login?   | `GET /api/v1/session`                  |
| Apa perannya di kelas ini? | `GET /api/v1/classes/{classId}/access` |

Yang terjadi bila pengguna membuka sesuatu yang bukan haknya:

| Keadaan                                          | API                | Halaman                          |
| ------------------------------------------------ | ------------------ | -------------------------------- |
| Belum login                                      | 401 `UNAUTHORIZED` | dipindahkan ke `/login?next=...` |
| Kelas tidak ada, atau masih berupa pengajuan     | 404 `NOT_FOUND`    | halaman 404                      |
| Bukan anggota, kelasnya tidak terdaftar (privat) | 404 `NOT_FOUND`    | halaman 404                      |
| Bukan anggota, kelasnya terdaftar                | 403 `FORBIDDEN`    | halaman `/forbidden`             |
| Anggota, tetapi perannya kurang                  | 403 `FORBIDDEN`    | halaman `/forbidden`             |
| Mengubah isi kelas yang sudah diarsipkan         | 409 `CONFLICT`     | pesan galat di tempat            |

Untuk kelas privat jawabannya 404, bukan 403, supaya orang luar tidak bisa menebak kelas itu ada.

Yang perlu diingat frontend:

1. **401 sudah ditangani `api()`.** Saat API menjawab 401, `api()` di `src/lib/api-client.ts` langsung memindahkan pengguna ke `/login?next=<halaman sekarang>`. Komponen tidak perlu menulis penanganan 401 sendiri.
2. **Menyembunyikan tombol bukan pengamanan.** `GET .../access` dipakai untuk memutuskan tombol mana yang tampil. Server tetap memeriksa izin di setiap endpoint, jadi tombol yang lupa disembunyikan akan dijawab 403.
3. **Di Server Component**, panggil controller lewat `forPage()` dari `@/server/permissions`. Fungsi itu mengubah penolakan menjadi perpindahan halaman seperti tabel di atas.

## Daftar endpoint

### Kesehatan

`GET /api/v1/health`

Memeriksa apakah aplikasi dan database berjalan. Tidak butuh login.

Respons 200:

```json
{ "data": { "app": "running", "database": "connected" } }
```

`database` bernilai `"connected"` atau `"disconnected"`. Tipe: `HealthDto` di `src/types/api/health.ts`.

### Sesi

Tipe: `SessionDto` di `src/types/api/session.ts`.

`GET /api/v1/session`

Siapa yang sedang login. Berlaku untuk akun contoh maupun login Google.

| Hal                | Isi                                                              |
| ------------------ | ---------------------------------------------------------------- |
| Siapa yang boleh   | Siapa saja                                                       |
| Respons berhasil   | 200, `data` berbentuk `SessionDto`, atau `null` bila belum login |
| Galat yang mungkin | tidak ada; belum login bukan galat di sini                       |

```json
{
  "data": {
    "id": "dev-pj",
    "name": "PJ Contoh",
    "email": "pj@klass.test",
    "image": null,
    "isSuperadmin": false
  }
}
```

`DELETE /api/v1/session`

Keluar. Respons 200 dengan `{ "data": null }`, juga bila memang belum login. Di halaman, pakai komponen `TombolKeluar`.

### Peran di sebuah kelas

Tipe: `ClassAccessDto` di `src/types/api/class-access.ts`.

`GET /api/v1/classes/{classId}/access`

Peran pengguna yang sedang login di kelas ini.

| Hal                | Isi                                                                          |
| ------------------ | ---------------------------------------------------------------------------- |
| Siapa yang boleh   | Siapa saja yang sudah login                                                  |
| Respons berhasil   | 200, `data` berbentuk `ClassAccessDto`                                       |
| Galat yang mungkin | `UNAUTHORIZED`, `NOT_FOUND` (kelas tidak ada, atau privat dan bukan anggota) |

```json
{
  "data": {
    "classId": "8f1c...",
    "role": "member",
    "pjSubclassIds": ["3a7e..."],
    "readOnly": false
  }
}
```

| Field           | Arti                                                                     |
| --------------- | ------------------------------------------------------------------------ |
| `role`          | `"admin"`, `"member"`, atau `null` bila belum menjadi anggota            |
| `pjSubclassIds` | ID subkelas di kelas ini yang PJ-nya pengguna ini; kosong bila bukan PJ  |
| `readOnly`      | `true` bila kelas sudah diarsipkan: masih bisa dibaca, tidak bisa diubah |

Cara memakainya untuk tampilan:

| Yang ditampilkan                                    | Syarat                                                         |
| --------------------------------------------------- | -------------------------------------------------------------- |
| Tombol atur kelas (tema, subkelas, PJ, kick, ban)   | `role === "admin"`                                             |
| Tombol kelola satu subkelas (materi, jadwal, tugas) | `role === "admin"`, atau ID subkelasnya ada di `pjSubclassIds` |
| Tombol gabung                                       | `role === null`                                                |
| Semua tombol ubah disembunyikan                     | `readOnly === true`                                            |

Superadmin yang bukan anggota mendapat `role: null`; status superadmin-nya dibaca dari `isSuperadmin` di `GET /session`.

### Login Google

Alamat di bawah `/api/auth/` dijalankan Better Auth sendiri. Bentuk jawabannya **bukan** `{ data }` atau `{ error }`, dan frontend tidak memanggilnya langsung.

| Keperluan  | Yang dipakai                                          |
| ---------- | ----------------------------------------------------- |
| Masuk      | `masukDenganGoogle()` dari `src/lib/auth-client.ts`   |
| Siapa saya | `GET /api/v1/session`                                 |
| Keluar     | `DELETE /api/v1/session` atau komponen `TombolKeluar` |

Login Google baru aktif setelah kredensialnya diisi di `.env` (caranya di `src/server/auth/README.md`). Sebelum itu tombol Google menampilkan pesan, dan masuknya lewat akun contoh.

### Akun contoh (hanya saat pengembangan)

Untuk masuk sebagai peran tertentu tanpa login Google. Halamannya ada di `/dev/login`. Di produksi semua alamat di bawah menjawab 404.

Tipe: `DevAccountDto` di `src/types/api/dev-auth.ts`.

`GET /api/v1/dev/accounts`

Daftar akun contoh, satu per peran. Tidak butuh login.

```json
{
  "data": [
    {
      "id": "dev-superadmin",
      "name": "Superadmin Contoh",
      "email": "superadmin@klass.test",
      "role": "superadmin",
      "roleLabel": "Superadmin",
      "description": "Mengurus website: menyetujui pengajuan kelas dan mengelola poster.",
      "redirectTo": "/dashboard"
    }
  ]
}
```

`role` bernilai `superadmin`, `class_admin`, `subclass_pj`, `member`, atau `user`. `id` yang tersedia: `dev-superadmin`, `dev-admin-kelas`, `dev-pj`, `dev-anggota`, `dev-pengguna`.

`POST /api/v1/dev/session`

Masuk sebagai salah satu akun contoh. Server memasang cookie sesi, jadi permintaan berikutnya dari peramban yang sama sudah dianggap login.

| Hal                | Isi                                                           |
| ------------------ | ------------------------------------------------------------- |
| Siapa yang boleh   | Siapa saja, hanya saat pengembangan                           |
| Body               | `{ "accountId": "dev-pj" }`                                   |
| Respons berhasil   | 200, `data` berbentuk `SessionDto`                            |
| Galat yang mungkin | `VALIDATION_ERROR` (body salah), `NOT_FOUND` (akun tidak ada) |

Membaca sesi dan keluar memakai `/api/v1/session` di atas, sama seperti di produksi.

Contoh pemakaian dari Client Component:

```ts
import { api } from "@/lib/api-client";
import type { SessionDto } from "@/types/api/session";

await api<SessionDto>("/dev/session", {
  method: "POST",
  body: JSON.stringify({ accountId: "dev-pj" }),
});
const { data: sesi } = await api<SessionDto | null>("/session");
```

### Profil (F1)

`GET /api/v1/profile`

Mengambil profil pengguna yang sedang login.

| Hal                | Isi                                        |
| ------------------ | ------------------------------------------ |
| Siapa yang boleh   | Pengguna yang sudah login                  |
| Body               | Tidak ada                                  |
| Respons berhasil   | 200, `{ "data": ProfileDto }`              |
| Galat yang mungkin | `UNAUTHORIZED`, `NOT_FOUND`                |
| Tipe               | `ProfileDto` di `src/types/api/profile.ts` |

```json
{
  "data": {
    "id": "dev-pj",
    "name": "PJ Contoh",
    "email": "pj@klass.test",
    "image": null,
    "isSuperadmin": false
  }
}
```

`isSuperadmin` berasal dari `users.is_superadmin`. Peran per kelas (admin kelas, PJ, anggota) tidak termasuk profil.

`PATCH /api/v1/profile`

Mengubah nama dan avatar pengguna yang sedang login.

| Hal                | Isi                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login, hanya profilnya sendiri                                      |
| Body               | `name` wajib, string 3–50 karakter. `image` opsional, URL http/https maks 2048 karakter |
| Respons berhasil   | 200, `{ "data": ProfileDto }`                                                           |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `NOT_FOUND`                                         |
| Tipe               | `UpdateProfileInput` (masukan), `ProfileDto` (keluaran)                                 |

`id`, `email`, dan `isSuperadmin` tidak pernah dibaca dari body; pemilik baris diambil dari sesi.

`image: null` menghapus avatar. Bila `image` tidak dikirim, avatar lama dipertahankan. `name` selalu wajib karena `PATCH` belum parsial.

### Kelas (F2)

Tipe: `ClassDto`, `MyClassDto`, `CreateClassInput` di `src/types/api/class.ts`.

`GET /api/v1/classes`

Daftar kelas yang diikuti pengguna yang sedang login, berhalaman. Kelas yang masih berstatus `pending` atau `rejected` belum tampil di sini, karena daftarnya dibaca dari keanggotaan.

| Hal                | Isi                                              |
| ------------------ | ------------------------------------------------ |
| Siapa yang boleh   | Pengguna yang sudah login                        |
| Query              | `?page=1&limit=20`                               |
| Respons berhasil   | 200, `data` berisi `MyClassDto[]` beserta `meta` |
| Galat yang mungkin | `UNAUTHORIZED`, `VALIDATION_ERROR`               |
| Tipe               | `MyClassDto` di `src/types/api/class.ts`         |

```json
{
  "data": [
    {
      "id": "8f1c...",
      "name": "Informatika A 2025",
      "status": "active",
      "isListed": true,
      "inviteCode": "K7QM-4XPT",
      "memberLimit": null,
      "style": null,
      "rejectionReason": null,
      "createdAt": "2026-11-20T03:00:00.000Z",
      "updatedAt": "2026-11-20T03:00:00.000Z",
      "role": "admin"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

`POST /api/v1/classes`

Mengajukan kelas baru. Kelas hasil pengajuan berstatus `pending`, jadi belum tampil di `GET /api/v1/classes` dan belum bisa dibuka lewat `GET /api/v1/classes/{classId}` sampai disetujui superadmin. Pengaju otomatis menjadi admin kelas itu setelah disetujui.

| Hal                | Isi                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------ |
| Siapa yang boleh   | Pengguna yang sudah login                                                                  |
| Body               | `{ "name": "Informatika A 2025", "isListed"?: false, "memberLimit"?: 40 }`                 |
| Respons berhasil   | 201, `data` berbentuk `ClassDto` dengan `status: "pending"` dan `inviteCode` buatan server |
| Galat yang mungkin | `UNAUTHORIZED`, `VALIDATION_ERROR`                                                         |
| Tipe               | `CreateClassInput` (masukan), `ClassDto` (keluaran) di `src/types/api/class.ts`            |

Aturan body:

1. `name` wajib, 3–50 karakter setelah spasi di tepi dibuang.
2. `isListed` opsional, bawaan `true`.
3. `inviteCode` **dibuat server** untuk setiap kelas, berbentuk `XXXX-XXXX` (8 huruf dan angka acak, misalnya `K7QM-4XPT`). Kode dari body diabaikan. Admin bisa meminta kode baru lewat `PATCH /classes/{classId}`.
4. `memberLimit` opsional, bilangan bulat 1 sampai 10.000, boleh `null` yang berarti tanpa batas.
5. `createdBy` tidak pernah dibaca dari body; pemiliknya diambil dari sesi.

`GET /api/v1/classes/{classId}`

Info satu kelas beserta peran pengguna di dalamnya.

| Hal                | Isi                                      |
| ------------------ | ---------------------------------------- |
| Siapa yang boleh   | Anggota kelas, atau superadmin           |
| Body               | Tidak ada                                |
| Respons berhasil   | 200, `data` berbentuk `MyClassDto`       |
| Galat yang mungkin | `UNAUTHORIZED`, `NOT_FOUND`, `FORBIDDEN` |
| Tipe               | `MyClassDto` di `src/types/api/class.ts` |

Kelas yang belum disetujui atau sudah ditolak selalu dijawab `NOT_FOUND`, sama seperti kelas yang tidak ada. Kelas terdaftar yang dibuka orang luar dijawab `FORBIDDEN`; kelas tidak terdaftar dijawab `NOT_FOUND` supaya keberadaannya tidak bocor.

`inviteCode` ikut dikirim ke semua anggota, bukan hanya admin (keputusan 6 Desember). Frontend sebaiknya hanya menampilkannya kepada admin.

### Antrian pengajuan kelas (F3)

Tipe: `ClassRequestDto`, `ClassRequestQuery`, `MyClassRequestQuery` di `src/types/api/class.ts`.

`GET /api/v1/class-requests`

Antrian pengajuan kelas, berhalaman. Hanya superadmin.

| Hal                | Isi                                                                    |
| ------------------ | ---------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                             |
| Query              | `?page=1&limit=20&status=pending`; `status` opsional, bawaan `pending` |
| Respons berhasil   | 200, `data` berisi `ClassRequestDto[]` beserta `meta`                  |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`                        |
| Tipe               | `ClassRequestDto`, `ClassRequestQuery` di `src/types/api/class.ts`     |

```json
{
  "data": [
    {
      "id": "8f1c...",
      "name": "Informatika A 2025",
      "status": "pending",
      "isListed": false,
      "inviteCode": "K7QM-4XPT",
      "memberLimit": 40,
      "style": null,
      "rejectionReason": null,
      "createdAt": "2026-11-20T03:00:00.000Z",
      "updatedAt": "2026-11-20T03:00:00.000Z",
      "requesterName": "Ahmad"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

Tanpa `status`, antrian hanya berisi pengajuan yang belum diputuskan (`pending`), karena itulah yang menunggu tindakan superadmin. Status lain diminta eksplisit lewat `?status=`, misalnya `rejected` untuk menelusuri yang sudah ditolak. `requesterName` bernilai `null` bila akun pengajunya sudah tidak ada.

`GET /api/v1/class-requests/me`

Pengajuan kelas milik pengguna yang sedang login, berhalaman. Inilah yang dipakai pengaju — termasuk admin kelas — untuk memantau status pengajuannya sendiri, sedangkan `GET /api/v1/class-requests` khusus superadmin.

| Hal                | Isi                                                                  |
| ------------------ | -------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login                                            |
| Query              | `?page=1&limit=20&status=pending` — `status` opsional                |
| Respons berhasil   | 200, `data` berisi `ClassRequestDto[]` beserta `meta`                |
| Galat yang mungkin | `UNAUTHORIZED`, `VALIDATION_ERROR`                                   |
| Tipe               | `ClassRequestDto`, `MyClassRequestQuery` di `src/types/api/class.ts` |

1. Tanpa `status`, semua pengajuan milik sendiri dikembalikan, termasuk yang sudah ditolak. Ini beda dari antrian superadmin yang bawaannya hanya `pending`: pengaju justru perlu melihat yang ditolak supaya bisa membaca `rejectionReason`.
2. Pemilik disaring dari sesi (`createdBy`), tidak pernah dari query. Menyisipkan `createdBy` orang lain tidak berpengaruh.
3. Bentuk barisnya sama dengan antrian superadmin, jadi satu tipe `ClassRequestDto` dipakai keduanya.
4. `inviteCode` hanya terisi selama pengajuan masih `pending`; untuk status lain nilainya `null`. Kode kelas yang sudah aktif dibaca lewat `GET /classes`, yang hanya berisi kelas yang masih diikuti. Dengan begitu pengaju yang sudah keluar dari kelasnya tidak terus melihat kode terbaru.

`POST /api/v1/class-requests/{requestId}/approve`

Menyetujui pengajuan. Status kelas berubah menjadi `active` dan pengaju menjadi admin kelas itu.

| Hal                | Isi                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                                                                              |
| Body               | Tidak ada                                                                                                               |
| Respons berhasil   | 200, `data` berbentuk `ClassDto` dengan `status: "active"`                                                              |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (pengajuan sudah diputuskan, atau akun pengajunya sudah tidak ada) |
| Tipe               | `ClassDto` di `src/types/api/class.ts`                                                                                  |

`DELETE /api/v1/class-requests/{requestId}`

Membatalkan pengajuan sendiri yang masih `pending`. Barisnya dihapus, jadi pengajuan itu tidak muncul lagi di `GET /class-requests/me`.

| Hal                | Isi                                     |
| ------------------ | --------------------------------------- |
| Siapa yang boleh   | Pengaju kelas itu                       |
| Body               | Tidak ada                               |
| Respons berhasil   | 200 dengan `{ "data": null }`           |
| Galat yang mungkin | `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT` |
| Tipe               | Tidak ada                               |

Pengajuan milik orang lain dijawab `NOT_FOUND`, sama seperti yang tidak ada. Pengajuan yang sudah disetujui atau ditolak dijawab `CONFLICT`.

`POST /api/v1/class-requests/{requestId}/reject`

Menolak pengajuan. Status kelas berubah menjadi `rejected` dan alasannya disimpan di `rejectionReason`, supaya pengaju tahu apa yang harus diperbaiki sebelum mengajukan ulang. Kode undangannya ikut dilepas (`inviteCode` menjadi `null`); pengajuan ulang mendapat kode acak baru.

| Hal                | Isi                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                                                            |
| Body               | `{ "reason": "Nama kelas sudah dipakai" }` — wajib, 1 sampai 500 karakter                             |
| Respons berhasil   | 200, `data` berbentuk `ClassDto`                                                                      |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (pengajuan sudah diputuskan) |
| Tipe               | `ClassDto`, `RejectClassRequestInput` di `src/types/api/class.ts`                                     |

```json
{ "reason": "Nama kelas sudah dipakai" }
```

`reason` di-trim lebih dulu, jadi alasan yang hanya berisi spasi ditolak `VALIDATION_ERROR`, bukan tersimpan sebagai teks kosong. Alasan yang tersimpan dikirim balik sebagai `rejectionReason` pada `ClassDto`, dan tetap `null` untuk kelas yang tidak pernah ditolak.

`requestId` adalah ID kelas yang sedang diajukan, sesuai aturan penamaan URL di atas. Keputusan hanya bisa diambil sekali; pengajuan yang sudah `active`, `rejected`, atau `archived` dijawab `CONFLICT`.

### Undangan admin (F3)

Tipe: `AdminInviteDto`, `CreateAdminInviteInput`, `AcceptAdminInviteInput` di `src/types/api/admin-invite.ts`.

Alurnya dua sisi. Superadmin mengundang lewat email (PRD F3), lalu orang yang emailnya cocok menerima undangan itu setelah ia login. Undangan hanya aktif saat penerimanya masuk, bukan saat diundang.

`POST /api/v1/classes/{classId}/admin-invites`

Mengundang seseorang menjadi admin kelas lewat email.

| Hal                | Isi                                                                           |
| ------------------ | ----------------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                                    |
| Body               | `{ "email": "orang@example.com" }` — wajib, maksimal 255 karakter             |
| Respons berhasil   | 201, `data` berbentuk `AdminInviteDto` dengan `status: "pending"`             |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`      |
| Tipe               | `AdminInviteDto`, `CreateAdminInviteInput` di `src/types/api/admin-invite.ts` |

```json
{
  "data": {
    "id": "2b9e...",
    "classId": "8f1c...",
    "className": "Informatika A 2025",
    "email": "orang@example.com",
    "status": "pending",
    "invitedBy": "user-1",
    "createdAt": "2026-11-20T03:00:00.000Z"
  }
}
```

`CONFLICT` terjadi bila email itu masih punya undangan `pending` di kelas yang sama. Undangan yang sudah `accepted` atau `revoked` boleh diundang lagi; barisnya dipakai ulang, bukan dibuat baru. `invitedBy` diambil dari sesi, tidak pernah dari body.

Kelasnya harus sudah `active`. Kelas yang tidak ada, masih `pending`, `rejected`, atau `archived` dijawab `NOT_FOUND`.

`GET /api/v1/classes/{classId}/admin-invites`

Daftar undangan admin di satu kelas, berhalaman, termasuk yang sudah diterima dan dicabut.

| Hal                | Isi                                                          |
| ------------------ | ------------------------------------------------------------ |
| Siapa yang boleh   | Superadmin                                                   |
| Query              | `?page=1&limit=20`                                           |
| Respons berhasil   | 200, `data` berisi `AdminInviteDto[]` beserta `meta`         |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR` |
| Tipe               | `AdminInviteDto` di `src/types/api/admin-invite.ts`          |

`DELETE /api/v1/classes/{classId}/admin-invites/{inviteId}`

Mencabut undangan yang masih `pending`. Undangan yang sudah diterima atau sudah dicabut dijawab `CONFLICT`. Seperti dua alamat di atas, kelasnya harus sudah `active`; selain itu dijawab `NOT_FOUND`.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                           |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` |
| Tipe               | Tidak ada                                            |

`GET /api/v1/admin-invites`

Undangan admin yang ditujukan kepada pengguna yang sedang login, berhalaman. Hanya yang masih `pending` dan kelasnya masih `active` yang dikembalikan; undangan ke kelas yang sudah diarsipkan tidak bisa diterima, jadi tidak ditampilkan.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login                            |
| Query              | `?page=1&limit=20`                                   |
| Respons berhasil   | 200, `data` berisi `AdminInviteDto[]` beserta `meta` |
| Galat yang mungkin | `UNAUTHORIZED`, `VALIDATION_ERROR`                   |
| Tipe               | `AdminInviteDto` di `src/types/api/admin-invite.ts`  |

Pencocokan memakai email dari sesi, jadi pengguna hanya melihat undangan yang memang ditujukan kepadanya. Alamat ini sengaja tidak berada di bawah `/classes/...` supaya penerima tidak perlu tahu `classId` lebih dulu; ia membacanya dari `classId` di tiap baris.

`POST /api/v1/admin-invites/{inviteId}/accept`

Menerima undangan. Penerima langsung menjadi admin kelas itu, dan undangan berubah menjadi `accepted`.

| Hal                | Isi                                                                           |
| ------------------ | ----------------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login dengan email yang sama dengan undangannya           |
| Body               | `{ "classId": "8f1c..." }` — wajib                                            |
| Respons berhasil   | 200, `data` berbentuk `AdminInviteDto` dengan `status: "accepted"`            |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`                   |
| Tipe               | `AdminInviteDto`, `AcceptAdminInviteInput` di `src/types/api/admin-invite.ts` |

```json
{ "classId": "8f1c..." }
```

`classId` ada di body, bukan di URL, karena URL penerimaan sengaja tidak bersarang lebih dari dua tingkat (lihat bagian "Penamaan URL"). Model mencocokkan `inviteId`, `classId`, dan email sesi sekaligus, jadi `classId` kelas lain dijawab `NOT_FOUND`, bukan diterima diam-diam. Email diambil dari sesi; body yang menyelipkan `email` orang lain tidak berpengaruh.

`CONFLICT` terjadi bila kelasnya sudah diarsipkan, pengguna diblokir dari kelas itu, atau kelas sudah penuh. Kelas yang masih `pending` atau `rejected` juga dijawab `NOT_FOUND`.

### Keanggotaan kelas (F4)

Tipe: `ClassMemberDto`, `MembershipDto`, `JoinClassInput`, `JoinClassByCodeInput` di `src/types/api/class-member.ts`; `UpdateClassInput`, `ClassDto`, `ListedClassDto`, `ListedClassQuery` di `src/types/api/class.ts`.

`GET /api/v1/listed-classes`

Daftar kelas terdaftar untuk halaman "cari kelas", berhalaman. Isinya hanya kelas yang `active` dan `isListed: true`, diurutkan menurut nama. Kelas dari daftar ini dimasuki lewat `POST /classes/{classId}/join` tanpa kode.

| Hal                | Isi                                                                  |
| ------------------ | -------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login                                            |
| Query              | `?page=1&limit=20&q=informatika`; `q` opsional, maksimal 50 karakter |
| Respons berhasil   | 200, `data` berisi `ListedClassDto[]` beserta `meta`                 |
| Galat yang mungkin | `UNAUTHORIZED`, `VALIDATION_ERROR`                                   |
| Tipe               | `ListedClassDto`, `ListedClassQuery` di `src/types/api/class.ts`     |

```json
{
  "data": [{ "id": "8f1c...", "name": "Informatika A 2025", "style": null }],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

1. `q` mencari bagian nama kelas, huruf besar dan kecil tidak dibedakan. `q` kosong berarti semua kelas terdaftar.
2. Isinya sengaja ringkas: kode undangan dan batas anggota tidak ikut, karena pembacanya belum tentu anggota. Kelas yang sudah diikuti tetap muncul; frontend bisa mencocokkannya dengan `GET /classes`.

`POST /api/v1/classes/{classId}/join`

Menggabungkan diri ke kelas. Bergabung tidak butuh persetujuan admin dan tidak dibatasi jumlah anggota, kecuali kelas memasang `memberLimit`.

| Hal                | Isi                                                                    |
| ------------------ | ---------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login yang belum menjadi anggota                   |
| Body               | `{ "inviteCode"?: "K7QM-4XPT" }` — wajib berisi kode bila kelas privat |
| Respons berhasil   | 201, `data` berbentuk `MembershipDto`                                  |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`            |
| Tipe               | `MembershipDto`, `JoinClassInput` di `src/types/api/class-member.ts`   |

```json
{
  "classId": "8f1c...",
  "userId": "user-1",
  "role": "member",
  "createdAt": "2026-11-20T03:00:00.000Z"
}
```

1. Body wajib ada, minimal `{}`. Body kosong atau bukan JSON dijawab `VALIDATION_ERROR`.
2. Kelas yang belum `active` atau sudah ditolak selalu dijawab `NOT_FOUND`, sama seperti kelas yang tidak ada.
3. Kelas privat (`isListed: false`) wajib `inviteCode` yang cocok. Huruf besar dan kecil tidak dibedakan. Kode yang tidak dikirim atau salah dijawab `NOT_FOUND`, bukan `FORBIDDEN`, supaya keberadaan kelas tidak bocor. Kelas terdaftar pun harus mengirim kode yang benar bila ia mengirim `inviteCode` sama sekali.
4. `CONFLICT` terjadi bila pengguna sudah menjadi anggota, diblokir dari kelas ini, atau kelas sudah penuh karena `memberLimit` tercapai.
5. `userId` dan `role` tidak pernah dibaca dari body. Keduanya dari sesi dan ditetapkan server.

`POST /api/v1/classes/join`

Gabung ke kelas **hanya dengan kode undangan**, tanpa `classId`. Ini cara utama masuk kelas privat: admin cukup membagikan kodenya. URL di atas tetap dipakai untuk tombol gabung di kelas yang terdaftar.

| Hal                | Isi                                                                        |
| ------------------ | -------------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login yang belum menjadi anggota                       |
| Body               | `{ "inviteCode": "K7QM-4XPT" }`, wajib, 4 sampai 32 karakter               |
| Respons berhasil   | 201, `data` berbentuk `MembershipDto` (sama seperti di atas)               |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`                |
| Tipe               | `MembershipDto`, `JoinClassByCodeInput` di `src/types/api/class-member.ts` |

1. `classId` di response dipakai frontend untuk membuka halaman kelas setelah bergabung.
2. Kode yang salah, atau milik kelas yang belum aktif, dijawab `NOT_FOUND` dengan pesan "Kode undangan tidak ditemukan." Huruf besar dan kecil tidak dibedakan, jadi `k7qm-4xpt` sama dengan `K7QM-4XPT`.
3. `CONFLICT` sama seperti di atas: sudah menjadi anggota, diblokir, atau kelas penuh.

`POST /api/v1/classes/{classId}/leave`

Keluar dari kelas sendiri. Berlaku untuk anggota dan admin, juga di kelas yang sudah diarsipkan. Jabatan PJ di subkelas kelas itu ikut dicabut.

| Hal                | Isi                                     |
| ------------------ | --------------------------------------- |
| Siapa yang boleh   | Anggota kelas itu                       |
| Body               | Tidak ada                               |
| Respons berhasil   | 200 dengan `{ "data": null }`           |
| Galat yang mungkin | `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT` |
| Tipe               | Tidak ada                               |

`NOT_FOUND` bila pengguna bukan anggota kelas itu. `CONFLICT` bila ia admin terakhir. Kelas wajib punya minimal satu admin, juga setelah diarsipkan, jadi superadmin harus mengundang admin lain lebih dulu.

`GET /api/v1/classes/{classId}/members`

Daftar anggota kelas, berhalaman.

| Hal                | Isi                                                          |
| ------------------ | ------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas, atau superadmin                               |
| Query              | `?page=1&limit=20`                                           |
| Respons berhasil   | 200, `data` berisi `ClassMemberDto[]` beserta `meta`         |
| Galat yang mungkin | `UNAUTHORIZED`, `NOT_FOUND`, `FORBIDDEN`, `VALIDATION_ERROR` |
| Tipe               | `ClassMemberDto` di `src/types/api/class-member.ts`          |

```json
{
  "data": [
    {
      "classId": "8f1c...",
      "userId": "user-1",
      "role": "member",
      "createdAt": "2026-11-20T03:00:00.000Z",
      "name": "Ahmad",
      "image": null
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

Urutannya menurut `createdAt` lalu `userId`, jadi halaman stabil. `image: null` berarti pengguna tidak punya avatar. Kelas privat yang dibuka orang luar dijawab `NOT_FOUND`; kelas terdaftar dijawab `FORBIDDEN`.

`PATCH /api/v1/classes/{classId}`

Mengubah nama, `isListed`, dan `memberLimit` kelas, atau meminta kode undangan baru. Tema tidak lewat sini, tetapi lewat `/classes/{classId}/theme`.

| Hal                | Isi                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                                                                           |
| Body               | `{ "name"?: "Informatika B", "isListed"?: false, "memberLimit"?: 40, "regenerateInviteCode"?: true }` |
| Respons berhasil   | 200, `data` berbentuk `ClassDto`                                                                      |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT` (kelas sudah diarsipkan)     |
| Tipe               | `UpdateClassInput` (masukan), `ClassDto` (keluaran) di `src/types/api/class.ts`                       |

```json
{ "name": "Informatika B", "memberLimit": 40 }
```

1. Semua field opsional. Field yang tidak dikirim tidak diubah. Body kosong `{}` ditolak `VALIDATION_ERROR` (400), jadi model tidak pernah dipanggil tanpa satu field pun.
2. Bila dikirim, `name` 3–50 karakter.
3. `inviteCode` tidak bisa diketik sendiri. Kirim `regenerateInviteCode: true` untuk mengganti kode, misalnya bila kode lama sudah tersebar; kode lama langsung tidak berlaku. Nilai selain `true` dijawab `VALIDATION_ERROR`. Kelas lama yang belum punya kode otomatis mendapat kode saat dijadikan `isListed: false`.
4. `memberLimit: null` berarti tanpa batas. Nilai yang lebih kecil dari jumlah anggota sekarang tidak ditolak saat disimpan, tetapi `join` berikutnya dijawab `CONFLICT` sampai jumlahnya turun.
5. `createdBy` dan `status` tidak pernah dibaca dari body.

### Keluarkan dan blokir anggota (F5)

Tipe: `ClassBanDto`, `ClassBanListItemDto`, `BanClassMemberInput` di `src/types/api/class-member.ts`.

Tiga aksi berbeda, bukan satu. **Kick** hanya mengeluarkan orang dari kelas; ia boleh bergabung lagi. **Blokir** mengeluarkan sekaligus mencatat larangan, sehingga `join` berikutnya dijawab `CONFLICT` sampai blokirnya dibuka. Yang bisa diblokir hanya orang yang masih menjadi anggota kelas itu.

`DELETE /api/v1/classes/{classId}/members/{userId}`

Mengeluarkan anggota dari kelas tanpa memblokirnya.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                          |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` |
| Tipe               | Tidak ada                                            |

`FORBIDDEN` bila sasarannya admin, termasuk diri sendiri: admin hanya bisa mengeluarkan anggota biasa. Untuk keluar sendiri, pakai `POST /classes/{classId}/leave`. `NOT_FOUND` bila orang itu bukan anggota kelas ini.

`GET /api/v1/classes/{classId}/bans`

Daftar orang yang diblokir dari kelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100). Dipakai untuk halaman kelola anggota, supaya admin bisa membuka blokir.

| Hal                | Isi                                                                               |
| ------------------ | --------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas (termasuk kelas yang diarsipkan)                                      |
| Body               | Tidak ada                                                                         |
| Respons berhasil   | 200 dengan `{ "data": ClassBanListItemDto[], "meta": ListMeta }`                  |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                      |
| Tipe               | `ClassBanListItemDto` (`src/types/api/class-member.ts`), `ListMeta` (`common.ts`) |

Contoh satu isi `data`:

```json
{
  "classId": "8f1c...",
  "userId": "user-2",
  "reason": "Spam di materi",
  "createdAt": "2026-11-20T03:00:00.000Z",
  "name": "Budi"
}
```

`POST /api/v1/classes/{classId}/bans`

Mengeluarkan anggota sekaligus memblokirnya.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Admin kelas                                                              |
| Body               | `{ "userId": "user-1", "reason"?: "Spam di materi" }` — wajib `userId`   |
| Respons berhasil   | 201, `data` berbentuk `ClassBanDto`                                      |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` |
| Tipe               | `ClassBanDto`, `BanClassMemberInput` di `src/types/api/class-member.ts`  |

```json
{
  "classId": "8f1c...",
  "userId": "user-2",
  "reason": "Spam di materi",
  "createdAt": "2026-11-20T03:00:00.000Z"
}
```

1. `reason` opsional, maksimal 500 karakter. String kosong atau hanya spasi disimpan sebagai `null`, bukan string kosong.
2. `FORBIDDEN` bila sasarannya admin, termasuk diri sendiri. `NOT_FOUND` bila orang itu bukan anggota kelas ini.
3. Yang bisa diblokir hanya anggota. Orang yang sudah diblokir otomatis bukan anggota lagi, jadi memblokirnya sekali lagi dijawab `NOT_FOUND`.

`DELETE /api/v1/classes/{classId}/bans/{userId}`

Membuka blokir sehingga orang itu bisa bergabung lagi. Tidak mengembalikan keanggotaannya; ia harus `join` sendiri.

| Hal                | Isi                                                                           |
| ------------------ | ----------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                                                   |
| Body               | Tidak ada                                                                     |
| Respons berhasil   | 200 dengan `{ "data": null }`                                                 |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (kelas sudah diarsipkan) |
| Tipe               | Tidak ada                                                                     |

Tidak ada URL untuk menaikkan anggota menjadi admin atau menurunkannya. Admin baru hanya lewat undangan (F3).

### Kustomisasi tampilan kelas (F6)

Tipe: `ClassDto`, `ClassStyle` di `src/types/api/class.ts`.

`PATCH /api/v1/classes/{classId}/theme`

Mengatur warna, logo, background, dan banner kelas. Body berisi objek style itu sendiri, **bukan** dibungkus `{ "style": {...} }`.

| Hal                | Isi                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                                                                                    |
| Body               | `{ "color": "#1f3b73", "textColor": "#ffffff", "logoUrl"?: null, "backgroundUrl"?: null, "bannerUrl"?: null }` |
| Respons berhasil   | 200, `data` berbentuk `ClassDto`                                                                               |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT` (kelas sudah diarsipkan)              |
| Tipe               | `ClassStyle` (masukan), `ClassDto` (keluaran) di `src/types/api/class.ts`                                      |

```json
{ "color": "#1f3b73", "textColor": "#ffffff", "logoUrl": null }
```

1. `color` dan `textColor` wajib kode heksadesimal 6 digit, misalnya `#f5c542`.
2. `logoUrl`, `backgroundUrl`, dan `bannerUrl` opsional: tautan http atau https, maksimal 2048 karakter, boleh `null` untuk menghapus.
3. **Tema selalu dikirim lengkap.** Body menggantikan seluruh tema yang tersimpan, jadi isian yang tidak dikirim ikut terhapus. Contohnya, bila hanya `color` dan `textColor` yang dikirim, logo, background, dan banner lama hilang. Kirim kembali kelima isian setiap kali menyimpan formulir tema.
4. Kontras `textColor` terhadap `color` minimal 4,5:1 menurut WCAG 2.1; di bawah itu dijawab `VALIDATION_ERROR` pada field `textColor`.
5. `logoUrl`, `bannerUrl`, dan `backgroundUrl` juga menerima path gambar unggahan kelas ini sendiri, misalnya `/api/v1/classes/{classId}/theme/logo?v=…`, persis seperti yang ada di `ClassDto.style`. Path internal milik kelas lain ditolak `VALIDATION_ERROR`. Bila isian diganti menjadi `null` atau URL eksternal, gambar unggahan lama dihapus dari database.
6. Path gambar unggahan selalu **relatif** (diawali `/api/v1/`), bukan URL lengkap, supaya tetap benar di localhost, tunnel, beta, dan produksi. Berlaku juga untuk `PosterDto.imageUrl` dan foto profil.

**Mengunggah gambar bersama tema.** Body yang sama boleh dikirim sebagai `multipart/form-data` (batas body 15 MB + 64 KB):

| Field                                   | Isi                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `color`, `textColor`                    | Teks, sama seperti versi JSON                                                         |
| `logo`, `banner`, `background`          | Berkas gambar baru (JPG, PNG, WEBP, atau GIF; maksimal 5 MB per gambar), opsional     |
| `logoUrl`, `bannerUrl`, `backgroundUrl` | Teks alamat yang dipertahankan, dipakai bila berkas jenis itu tidak dikirim, opsional |

1. Per gambar, berkas mengalahkan teks. Bila keduanya tidak dikirim (atau teksnya kosong), gambar itu dihapus. Aturan "tema selalu dikirim lengkap" tetap berlaku.
2. Gambar dan tema disimpan dalam **satu transaksi**. Bila satu gambar ditolak, tidak ada yang berubah, dan menutup formulir tanpa menyimpan tidak mengganti gambar lama.
3. Galat berkas dilaporkan pada field jenisnya (`details.logo`, `details.banner`, `details.background`); galat alamat pada `details.logoUrl` dan seterusnya.
4. Izin admin diperiksa sebelum body dibaca. Body lebih besar dari batas dijawab 413 `PAYLOAD_TOO_LARGE`.

`GET /api/v1/classes/{classId}/theme/{kind}`

Menampilkan gambar tema kelas. Respons berupa biner gambar, bukan JSON.

| Hal                | Isi                                                         |
| ------------------ | ----------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas atau superadmin                               |
| Body               | Tidak ada                                                   |
| Respons berhasil   | 200, `Content-Type` sesuai gambar, `Cache-Control: private` |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                    |

`DELETE /api/v1/classes/{classId}/theme`

Mengembalikan tema kelas ke bawaan (`style: null`), untuk tema yang disalahgunakan. Berlaku juga untuk kelas yang diarsipkan.

| Hal                | Isi                                      |
| ------------------ | ---------------------------------------- |
| Siapa yang boleh   | Superadmin                               |
| Body               | Tidak ada                                |
| Respons berhasil   | 200, `data` berbentuk `ClassDto`         |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND` |
| Tipe               | `ClassDto` di `src/types/api/class.ts`   |

Catatan keputusan: tema memakai URL sendiri `/classes/{classId}/theme`, bukan `PATCH /classes/{classId}`. `PATCH /classes/{classId}` tetap ada, tetapi hanya untuk nama, `isListed`, `memberLimit`, dan kode undangan baru; ia tidak pernah menyentuh style.

### Arsip dan hapus kelas

`POST /api/v1/classes/{classId}/archive`

Mengarsipkan kelas, misalnya setelah semester selesai. Isi kelas tetap bisa dibaca anggota, tetapi semua perubahan dijawab `CONFLICT`. Arsip tidak bisa dibatalkan.

| Hal                | Isi                                                                           |
| ------------------ | ----------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                                                   |
| Body               | Tidak ada                                                                     |
| Respons berhasil   | 200, `data` berbentuk `ClassDto` dengan `status: "archived"`                  |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (kelas sudah diarsipkan) |
| Tipe               | `ClassDto` di `src/types/api/class.ts`                                        |

`DELETE /api/v1/classes/{classId}`

Menghapus kelas beserta seluruh isinya (anggota, subkelas, materi, jadwal, tugas) secara permanen. Tidak bisa dibatalkan.

| Hal                | Isi                                      |
| ------------------ | ---------------------------------------- |
| Siapa yang boleh   | Superadmin                               |
| Body               | Tidak ada                                |
| Respons berhasil   | 200 dengan `{ "data": null }`            |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND` |
| Tipe               | Tidak ada                                |

Admin kelas tidak bisa menghapus kelas; ia hanya bisa mengarsipkannya.

### Subkelas (F7)

`POST /api/v1/classes/{classId}/subclasses`

Membuat subkelas baru di dalam kelas. `name` wajib, 1 sampai 150 karakter setelah spasi di tepi dibuang. `description` bersifat opsional (maksimal 125 karakter); jika kosong atau hanya spasi akan disimpan sebagai `null`. `pjUserIds` boleh tidak dikirim; isinya paling banyak 2 ID pengguna, dan semuanya harus sudah menjadi anggota kelas itu.

`color` adalah warna penanda subkelas berupa kode hex 6 digit (`#3B82F6`; huruf kecil diterima dan disimpan sebagai huruf besar). Boleh tidak dikirim: server memilih bergiliran dari palet `SUBCLASS_COLOR_PALETTE` di `src/types/api/subclass.ts` menurut jumlah subkelas di kelas itu. Subkelas lama mendapat warna dari palet yang sama saat migrasi `0007` dijalankan.

| Hal                | Isi                                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                                                                                                               |
| Body               | `{ "name": "Nama Subkelas", "description"?: "Deskripsi opsional (maks 125 karakter)", "color"?: "#3B82F6", "pjUserIds"?: ["user-id-1"] }` |
| Respons berhasil   | 201 dengan `data: SubclassDto`                                                                                                            |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                                                  |
| Tipe               | `SubclassDto`, `CreateSubclassInput` di `src/types/api/subclass.ts`                                                                       |

Contoh `data` (`SubclassDto`), sama untuk semua endpoint subkelas:

```json
{
  "id": "3f9a...",
  "classId": "8f1c...",
  "name": "Basis Data",
  "description": "Kuliah Selasa pagi",
  "color": "#3B82F6",
  "createdAt": "2026-11-20T03:00:00.000Z",
  "updatedAt": "2026-11-20T03:00:00.000Z"
}
```

`PATCH /api/v1/subclasses/{subclassId}`

Mengubah isi suatu subkelas di dalam kelas. Kirim minimal satu field; body kosong `{}` dijawab `VALIDATION_ERROR`. Aturan `name`, `description`, dan `color` sama dengan saat membuat; `description: null` atau `""` mengosongkan deskripsi. `color` tidak bisa dikosongkan.

| Hal                | Isi                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                                                                                   |
| Body               | `{ "name"?: "Nama Subkelas", "description"?: "Deskripsi opsional (maks 125 karakter)", "color"?: "#22C55E" }` |
| Respons berhasil   | 200 dengan `data: SubclassDto`                                                                                |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                      |
| Tipe               | `SubclassDto`, `UpdateSubclassInput` di `src/types/api/subclass.ts`                                           |

`DELETE /api/v1/subclasses/{subclassId}`

Menghapus subkelas dari dalam kelas, beserta materi, jadwal, tugas, dan PJ-nya. Foto materi dihapus sedikit demi sedikit lebih dulu, jadi subkelas dengan banyak foto butuh waktu lebih lama, tetapi aksi lain di kelas itu tidak ikut tertahan.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                          |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | Tidak ada                                            |

`POST /api/v1/subclasses/{subclassId}/pj`

Menunjuk seorang anggota kelas menjadi penanggung jawab (PJ) subkelas. Satu subkelas maksimal memiliki 2 PJ. Pengguna yang ditunjuk harus sudah terdaftar sebagai anggota kelas tersebut dan belum menjadi PJ di subkelas ini.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Admin kelas                                                              |
| Body               | `{ "userId": "ID Pengguna" }`                                            |
| Respons berhasil   | 201 dengan `data: SubclassPjDto`                                         |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | `SubclassPjDto`, `AssignPjInput` di `src/types/api/subclass.ts`          |

Catatan galat: `CONFLICT` terjadi bila jumlah PJ subkelas sudah mencapai batas maksimal (2 orang), pengguna yang ditunjuk bukan anggota kelas, pengguna sudah menjadi PJ di subkelas ini, atau kelas sudah diarsipkan.

`DELETE /api/v1/subclasses/{subclassId}/pj/{userId}`

Mencabut role PJ dari user di subkelas tertentu.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Admin kelas                                          |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | Tidak ada                                            |

`GET /api/v1/classes/{classId}/subclasses`

Mengambil daftar subkelas di dalam satu kelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100).

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": SubclassDto[], "meta": ListMeta }`                 |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`             |
| Tipe               | `SubclassDto` (`src/types/api/subclass.ts`), `ListMeta` (`common.ts`)    |

`GET /api/v1/subclasses/{subclassId}/pj`

Mengambil daftar penanggung jawab (PJ) pada suatu subkelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100).

| Hal                | Isi                                                                         |
| ------------------ | --------------------------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan)    |
| Body               | Tidak ada                                                                   |
| Respons berhasil   | 200 dengan `{ "data": SubclassPjItemDto[], "meta": ListMeta }`              |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                |
| Tipe               | `SubclassPjItemDto` (`src/types/api/subclass.ts`), `ListMeta` (`common.ts`) |

Contoh satu isi `data` (`SubclassPjItemDto`):

```json
{
  "subclassId": "3f9a...",
  "userId": "user-1",
  "name": "Budi",
  "image": null,
  "createdAt": "2026-11-20T03:00:00.000Z"
}
```

### Materi (F8)

Materi ada dua jenis:

1. **Foto**, diunggah langsung dan disimpan di tabel `materials`. Maksimal 5 MB, hanya JPG, PNG, WEBP, atau GIF.
2. **Tautan**, untuk video dan semua berkas lain (PDF, slide, folder Drive, YouTube, dan sebagainya).

`POST /api/v1/subclasses/{subclassId}/materials`

Menambahkan materi baru. URL-nya sama untuk kedua jenis; yang membedakan adalah bentuk body.

| Hal                | Isi                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                                                        |
| Body tautan (JSON) | `{ "title": "Rekaman kuliah 1", "linkUrl": "https://..." }`, keduanya wajib                                  |
| Body foto          | `multipart/form-data`: field `title` (teks) dan field `file` (satu foto)                                     |
| Respons berhasil   | 201 dengan `data: MaterialDto`                                                                               |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                     |
| Tipe               | `MaterialDto`, `CreateMaterialInput`, `MAX_PHOTO_SIZE`, `ALLOWED_PHOTO_TYPES` di `src/types/api/material.ts` |

Contoh `data` untuk materi foto:

```json
{
  "id": "5d2e...",
  "subclassId": "3f9a...",
  "uploadedBy": "user-1",
  "title": "Catatan papan tulis",
  "fileUrl": "http://localhost:3000/api/v1/subclasses/3f9a.../materials/5d2e.../photo",
  "fileType": "image/png",
  "linkUrl": null,
  "fileName": "papan.png",
  "fileSize": 204800,
  "createdAt": "2026-12-06T03:00:00.000Z",
  "updatedAt": "2026-12-06T03:00:00.000Z"
}
```

1. Materi tautan: `fileUrl`, `fileType`, `fileName`, dan `fileSize` bernilai `null`.
2. `title` maksimal 150 karakter. `linkUrl` wajib http atau https, maksimal 2048 karakter.
3. Foto lebih dari 5 MB, kosong, atau berjenis lain (termasuk video, PDF, dan SVG) dijawab `VALIDATION_ERROR` pada field `file`. Body unggahan yang jauh melebihi batas langsung dijawab `PAYLOAD_TOO_LARGE` tanpa dibaca sampai habis.
4. Izin diperiksa sebelum body dibaca, jadi yang bukan admin atau PJ langsung mendapat `FORBIDDEN` walau fotonya belum terkirim penuh.
5. Contoh unggah foto dari frontend: `const isi = new FormData(); isi.append("title", judul); isi.append("file", foto); fetch(url, { method: "POST", body: isi })`. Jangan mengisi header `Content-Type` sendiri; browser yang mengisinya.

`GET /api/v1/subclasses/{subclassId}/materials/{materialId}/photo`

Menampilkan foto materi. Response-nya gambar itu sendiri, bukan JSON, jadi `fileUrl` bisa langsung dipakai di `<img src>`.

| Hal                | Isi                                                                        |
| ------------------ | -------------------------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin                                    |
| Body               | Tidak ada                                                                  |
| Respons berhasil   | 200, isi foto dengan `Content-Type` sesuai jenisnya                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND` (dalam bentuk JSON seperti biasa) |
| Tipe               | Tidak ada                                                                  |

`NOT_FOUND` juga dijawab bila materinya berupa tautan, bukan foto.

`DELETE /api/v1/subclasses/{subclassId}/materials/{materialId}`

Menghapus materi dari dalam subkelas tertentu.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | Tidak ada                                            |

`GET /api/v1/subclasses/{subclassId}/materials`

Mengambil daftar materi di dalam satu subkelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100).

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": MaterialDto[], "meta": ListMeta }`                 |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`             |
| Tipe               | `MaterialDto` (`src/types/api/material.ts`), `ListMeta` (`common.ts`)    |

`GET /api/v1/subclasses/{subclassId}/materials/{materialId}`

Mengambil detail satu materi di dalam suatu subkelas.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `data: MaterialDto`                                           |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                                 |
| Tipe               | `MaterialDto` (`src/types/api/material.ts`)                              |

`GET /api/v1/classes/{classId}/materials`

Mengambil daftar materi dari semua subkelas di dalam satu kelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100).

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": MaterialDto[], "meta": ListMeta }`                 |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`             |
| Tipe               | `MaterialDto` (`src/types/api/material.ts`), `ListMeta` (`common.ts`)    |

### Jadwal (F9)

`startTime` dan `endTime` selalu memakai format `HH:MM` (24 jam, dua digit, misalnya `"08:00"`), baik pada kiriman body maupun pada respons `ScheduleDto`. Format satu digit seperti `"8:00"` atau dengan detik seperti `"08:00:00"` ditolak dengan `VALIDATION_ERROR`.

Ada dua jenis jadwal, dibedakan oleh field `date`:

| Jenis        | `date`         | Arti                                                                                            |
| ------------ | -------------- | ----------------------------------------------------------------------------------------------- |
| Mingguan     | `null`         | Berulang setiap minggu pada `weekday` (1 Senin sampai 7 Minggu)                                 |
| Satu tanggal | `"YYYY-MM-DD"` | Hanya ada pada tanggal itu, misalnya kuis atau kelas pengganti. `weekday` diisi dari tanggalnya |

Satu pertemuan dari jadwal mingguan bisa dipindah, diubah jamnya, atau ditiadakan tanpa mengubah minggu lain lewat **pengecualian** (`.../exceptions/{originalDate}`, di bawah). Untuk menampilkan jadwal per tanggal, pakai `GET /api/v1/classes/{classId}/schedules/calendar`; pengecualian sudah diterapkan di sana. Panduan untuk frontend ada di `docs/panduan-frontend-jadwal.md`.

Dua field keterangan berlaku di semua endpoint jadwal:

| Field    | Nilai                                    | Keterangan                                                                                                                  |
| -------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `status` | `"offline"`, `"online"`, atau `"hybrid"` | Selalu terisi. Bila tidak dikirim saat membuat jadwal, nilainya `"offline"`. Jadwal lama sebelum fitur ini juga `"offline"` |
| `note`   | teks maksimal 250 karakter, atau `null`  | Keterangan bebas, misalnya nomor ruangan atau tautan rapat. Teks kosong atau hanya spasi disimpan sebagai `null`            |

`POST /api/v1/subclasses/{subclassId}/schedules`

Menambahkan jadwal baru di dalam subkelas tertentu. Untuk jadwal mingguan kirim `weekday` (`1` Senin sampai `7` Minggu). Untuk jadwal satu tanggal kirim `date` (`YYYY-MM-DD`); `weekday` boleh tidak dikirim, dan bila dikirim harus sama dengan hari pada tanggal itu. Salah satu dari `weekday` atau `date` wajib. `startTime` dan `endTime` berformat `HH:MM`, dan `endTime` harus setelah `startTime` pada hari yang sama.

| Hal                | Isi                                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                                                                                                                                                   |
| Body               | `{ "weekday": 1, "startTime": "08:00", "endTime": "09:40", "status"?: "hybrid", "note"?: "Ruang C.302" }`, atau `{ "date": "2027-01-08", "startTime": "13:00", "endTime": "15:00" }` untuk satu tanggal |
| Respons berhasil   | 201 dengan `data: ScheduleDto`                                                                                                                                                                          |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                                                                                                                |
| Tipe               | `ScheduleDto`, `CreateScheduleInput` di `src/types/api/schedule.ts`                                                                                                                                     |

```json
{
  "data": {
    "id": "8f1c...",
    "subclassId": "3a7e...",
    "weekday": 1,
    "date": null,
    "startTime": "08:00",
    "endTime": "09:40",
    "status": "hybrid",
    "note": "Ruang C.302; yang daring lewat tautan Meet di grup kelas",
    "createdAt": "2026-11-20T03:00:00.000Z",
    "updatedAt": "2026-11-20T03:00:00.000Z"
  }
}
```

`PATCH /api/v1/subclasses/{subclassId}/schedules/{scheduleId}`

Mengubah jadwal untuk **semua** pertemuannya. Minimal satu field harus dikirim. Field yang tidak dikirim tidak berubah; kirim `"note": null` untuk menghapus catatan.

Jenis jadwal tidak bisa berganti. Jadwal mingguan menolak `date` (pakai pengecualian untuk memindah satu pertemuan, atau buat jadwal satu tanggal baru). Jadwal satu tanggal dipindah lewat `date`, bukan `weekday`. Mengganti `weekday` jadwal mingguan **menghapus semua pengecualiannya**, karena tanggal pertemuan lamanya tidak berlaku lagi.

| Hal                | Isi                                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                                                                      |
| Body               | `{ "weekday"?: 2, "date"?: "2027-01-09", "startTime"?: "10:00", "endTime"?: "11:40", "status"?: "online", "note"?: null }` |
| Respons berhasil   | 200 dengan `data: ScheduleDto`                                                                                             |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                                   |
| Tipe               | `ScheduleDto`, `UpdateScheduleInput` di `src/types/api/schedule.ts`                                                        |

`DELETE /api/v1/subclasses/{subclassId}/schedules/{scheduleId}`

Menghapus jadwal dari dalam subkelas tertentu, beserta semua pengecualiannya.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | Tidak ada                                            |

`GET /api/v1/subclasses/{subclassId}/schedules`

Mengambil daftar jadwal di dalam satu subkelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100), berurutan menurut hari dan jam mulai.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": ScheduleDto[], "meta": ListMeta }`                 |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`             |
| Tipe               | `ScheduleDto` (`src/types/api/schedule.ts`), `ListMeta` (`common.ts`)    |

`GET /api/v1/subclasses/{subclassId}/schedules/{scheduleId}`

Mengambil detail satu jadwal di dalam suatu subkelas.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `data: ScheduleDto`                                           |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                                 |
| Tipe               | `ScheduleDto` (`src/types/api/schedule.ts`)                              |

`GET /api/v1/classes/{classId}/schedules`

Mengambil daftar jadwal dari semua subkelas di dalam satu kelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100), berurutan menurut hari dan jam mulai.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": ScheduleDto[], "meta": ListMeta }`                 |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`             |
| Tipe               | `ScheduleDto` (`src/types/api/schedule.ts`), `ListMeta` (`common.ts`)    |

`PUT /api/v1/subclasses/{subclassId}/schedules/{scheduleId}/exceptions/{originalDate}`

Memindah, mengubah, atau meniadakan **satu** pertemuan jadwal mingguan, yaitu pertemuan pada `originalDate` (`YYYY-MM-DD`). Pertemuan minggu lain tidak berubah. Bila pertemuan itu sudah punya pengecualian, isinya diganti (satu pertemuan hanya punya satu pengecualian).

1. Meniadakan: kirim `{ "cancelled": true }`. Field lain diabaikan.
2. Memindah atau mengubah: `date` (tanggal pengganti), `startTime`, dan `endTime` wajib. `date` boleh sama dengan `originalDate` bila hanya jam atau status yang berubah. `status` dan `note` yang tidak dikirim diambil dari jadwal mingguannya saat itu; `"note": null` berarti pertemuan ini tanpa catatan.

Ditolak dengan `VALIDATION_ERROR` bila `originalDate` bukan tanggal yang benar, harinya bukan `weekday` jadwal (misalnya jadwal Rabu tetapi tanggalnya Senin), atau jadwalnya jenis satu tanggal.

| Hal                | Isi                                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                                                                                              |
| Body               | `{ "cancelled": true }` atau `{ "date": "2027-01-07", "startTime": "13:00", "endTime": "14:40", "status"?: "online", "note"?: "Pindah ke Kamis" }` |
| Respons berhasil   | 200 dengan `data: ScheduleExceptionDto`                                                                                                            |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                                                           |
| Tipe               | `ScheduleExceptionDto`, `UpsertScheduleExceptionInput` di `src/types/api/schedule.ts`                                                              |

```json
{
  "data": {
    "id": "d758...",
    "scheduleId": "c59e...",
    "originalDate": "2027-01-06",
    "cancelled": false,
    "date": "2027-01-07",
    "startTime": "13:00",
    "endTime": "14:40",
    "status": "online",
    "note": "Pindah ke Kamis karena dosen dinas",
    "createdAt": "2026-12-08T01:52:24.000Z",
    "updatedAt": "2026-12-08T01:52:24.000Z"
  }
}
```

Untuk pengecualian yang meniadakan pertemuan, `date`, `startTime`, `endTime`, `status`, dan `note` bernilai `null`.

`DELETE /api/v1/subclasses/{subclassId}/schedules/{scheduleId}/exceptions/{originalDate}`

Menghapus pengecualian, sehingga pertemuan pada `originalDate` kembali mengikuti jadwal mingguannya.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                    |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": null }`                                            |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | Tidak ada                                                                |

`GET /api/v1/subclasses/{subclassId}/schedules/{scheduleId}/exceptions`

Mengambil daftar pengecualian satu jadwal mingguan (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100), urut `originalDate`.

| Hal                | Isi                                                                      |
| ------------------ | ------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan) |
| Body               | Tidak ada                                                                |
| Respons berhasil   | 200 dengan `{ "data": ScheduleExceptionDto[], "meta": ListMeta }`        |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`             |
| Tipe               | `ScheduleExceptionDto` (`src/types/api/schedule.ts`)                     |

`GET /api/v1/classes/{classId}/schedules/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD&subclassId=`

Mengambil pertemuan nyata per tanggal antara `from` dan `to` (keduanya ikut, paling panjang 62 hari). Jadwal mingguan sudah dijabarkan ke setiap tanggalnya, jadwal satu tanggal ikut bila tanggalnya di dalam rentang, dan pengecualian sudah diterapkan:

1. Pertemuan yang dipindah muncul di tanggal barunya (`date`), dengan `originalDate` berisi tanggal aslinya dan `isException: true`.
2. Pertemuan yang ditiadakan tetap muncul di tanggal aslinya dengan `cancelled: true`, supaya bisa ditandai "Tidak ada kelas".
3. Pertemuan dari luar rentang yang dipindah ke dalam rentang ikut muncul; yang dipindah ke luar rentang tidak muncul.

Urutan: tanggal, lalu jam mulai, lalu nama subkelas. Tidak berhalaman, karena rentangnya sudah dibatasi. `subclassId` opsional untuk membatasi ke satu subkelas; subkelas dari kelas lain dijawab `NOT_FOUND`.

| Hal                | Isi                                                                             |
| ------------------ | ------------------------------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan)        |
| Body               | Tidak ada                                                                       |
| Respons berhasil   | 200 dengan `data: ScheduleOccurrenceDto[]`                                      |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                    |
| Tipe               | `ScheduleOccurrenceDto`, `ScheduleCalendarQuery` di `src/types/api/schedule.ts` |

```json
{
  "data": [
    {
      "scheduleId": "c59e...",
      "subclassId": "352f...",
      "subclassName": "Basis Data",
      "subclassColor": "#22C55E",
      "repeat": "weekly",
      "date": "2027-01-07",
      "originalDate": "2027-01-06",
      "weekday": 4,
      "startTime": "13:00",
      "endTime": "14:40",
      "status": "online",
      "note": "Pindah ke Kamis karena dosen dinas",
      "isException": true,
      "cancelled": false
    },
    {
      "scheduleId": "1d3e...",
      "subclassId": "352f...",
      "subclassName": "Basis Data",
      "subclassColor": "#22C55E",
      "repeat": "once",
      "date": "2027-01-08",
      "originalDate": "2027-01-08",
      "weekday": 5,
      "startTime": "13:00",
      "endTime": "15:00",
      "status": "offline",
      "note": "Kuis 1 di Lab Basis Data",
      "isException": false,
      "cancelled": false
    }
  ]
}
```

### Tugas dan pengingat (F10)

`POST /api/v1/subclasses/{subclassId}/assignments`

Membuat tugas baru beserta jadwal pengingat opsional di dalam subkelas tertentu. `title` dan `dueAt` (ISO 8601 UTC) wajib diisi. Setiap waktu di `reminderTimes` harus di masa depan dan sebelum `dueAt`. Batas maksimal judul adalah 150 karakter, deskripsi 250 karakter, dan `reminderTimes` maksimal 2 jadwal. Semua tanggal harus di antara tahun 1970 dan 2037, karena kolomnya bertipe `TIMESTAMP`. Pecahan detik dibuang sebelum divalidasi dan disimpan, jadi `10:00:00.600Z` menjadi `10:00:00.000Z`. `createdBy` diambil dari sesi, tidak pernah dari body.

| Hal                | Isi                                                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                                                                                                          |
| Body               | `{ "title": "Makalah Normalisasi", "description"?: "Minimal 5 halaman", "dueAt": "2026-11-25T12:00:00.000Z", "reminderTimes"?: ["2026-11-24T12:00:00.000Z"] }` |
| Respons berhasil   | 201 dengan `data: AssignmentDetailDto`                                                                                                                         |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                                                                       |
| Tipe               | `AssignmentDetailDto`, `AssignmentReminderDto`, `CreateAssignmentInput` di `src/types/api/assignment.ts`                                                       |

`PATCH /api/v1/subclasses/{subclassId}/assignments/{assignmentId}`

Mengubah judul, deskripsi, tenggat, atau jadwal pengingat tugas di dalam subkelas tertentu dengan batas maksimal sama seperti POST. Minimal satu field harus dikirim. Mengubah `dueAt` saat tugas masih punya pengingat yang belum terkirim wajib menyertakan `reminderTimes` baru (kirim `[]` untuk menghapus pengingat yang belum terkirim); tanpa itu dijawab `CONFLICT`. Pengingat yang sudah terkirim (`sentAt` tidak `null`) tetap dipertahankan sebagai riwayat; batas 2 jadwal hanya berlaku untuk pengingat yang belum terkirim.

| Hal                | Isi                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                                                                                                       |
| Body               | `{ "title"?: "Makalah Final", "description"?: null, "dueAt"?: "2026-11-28T12:00:00.000Z", "reminderTimes"?: ["2026-11-27T12:00:00.000Z"] }` |
| Respons berhasil   | 200 dengan `data: AssignmentDetailDto`                                                                                                      |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND`                                                                    |
| Tipe               | `AssignmentDetailDto`, `AssignmentReminderDto`, `UpdateAssignmentInput` di `src/types/api/assignment.ts`                                    |

`DELETE /api/v1/subclasses/{subclassId}/assignments/{assignmentId}`

Menghapus tugas beserta seluruh pengingatnya dari dalam subkelas tertentu.

| Hal                | Isi                                                  |
| ------------------ | ---------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas tersebut                |
| Body               | Tidak ada                                            |
| Respons berhasil   | 200 dengan `{ "data": null }`                        |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `NOT_FOUND` |
| Tipe               | Tidak ada                                            |

`GET /api/v1/subclasses/{subclassId}/assignments`

Mengambil daftar tugas di dalam satu subkelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100), berurutan menurut tenggat paling dekat lalu `id`.

| Hal                | Isi                                                                       |
| ------------------ | ------------------------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan)  |
| Body               | Tidak ada                                                                 |
| Respons berhasil   | 200 dengan `{ "data": AssignmentDto[], "meta": ListMeta }`                |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`              |
| Tipe               | `AssignmentDto` (`src/types/api/assignment.ts`), `ListMeta` (`common.ts`) |

`GET /api/v1/subclasses/{subclassId}/assignments/{assignmentId}`

Mengambil detail satu tugas beserta daftar pengingatnya (`reminders`) di dalam suatu subkelas.

| Hal                | Isi                                                                            |
| ------------------ | ------------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan)       |
| Body               | Tidak ada                                                                      |
| Respons berhasil   | 200 dengan `data: AssignmentDetailDto`                                         |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                                       |
| Tipe               | `AssignmentDetailDto`, `AssignmentReminderDto` (`src/types/api/assignment.ts`) |

`GET /api/v1/classes/{classId}/assignments`

Mengambil daftar tugas dari semua subkelas di dalam satu kelas (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100), berurutan menurut tenggat paling dekat lalu `id`.

| Hal                | Isi                                                                       |
| ------------------ | ------------------------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan)  |
| Body               | Tidak ada                                                                 |
| Respons berhasil   | 200 dengan `{ "data": AssignmentDto[], "meta": ListMeta }`                |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`              |
| Tipe               | `AssignmentDto` (`src/types/api/assignment.ts`), `ListMeta` (`common.ts`) |

`PUT /api/v1/subclasses/{subclassId}/assignments/{assignmentId}/progress`

Menyimpan atau memperbarui status pengerjaan tugas milik pengguna yang sedang login (`todo`, `doing`, `done`). `userId` selalu diambil dari sesi sehingga anggota tidak bisa mengubah progres anggota lain. Tugas yang belum memiliki baris progres dianggap berstatus `todo`.

| Hal                | Isi                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Anggota kelas aktif tersebut (bukan superadmin non-anggota, bukan kelas diarsipkan)       |
| Body               | `{ "status": "todo" \| "doing" \| "done" }`                                               |
| Respons berhasil   | 200 dengan `data: AssignmentProgressDto`                                                  |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT` (arsip), `NOT_FOUND`          |
| Tipe               | `AssignmentProgressDto`, `UpdateAssignmentProgressInput` di `src/types/api/assignment.ts` |

`GET /api/v1/classes/{classId}/progress/me`

Mengambil daftar catatan progres tugas milik pengguna yang sedang login di satu kelas. Tugas yang belum tercatat di daftar ini dianggap berstatus `todo`. Superadmin yang bukan anggota kelas mendapat `items: []`.

| Hal                | Isi                                                                            |
| ------------------ | ------------------------------------------------------------------------------ |
| Siapa yang boleh   | Anggota kelas tersebut, atau superadmin (termasuk kelas yang diarsipkan)       |
| Body               | Tidak ada                                                                      |
| Respons berhasil   | 200 dengan `data: MyClassProgressDto` (`{ "items": AssignmentProgressDto[] }`) |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                                       |
| Tipe               | `MyClassProgressDto`, `AssignmentProgressDto` (`src/types/api/assignment.ts`)  |

`GET /api/v1/classes/{classId}/progress`

Mengambil rekap progres tugas seluruh anggota aktif di satu kelas (query opsional `?subclassId=...`). Admin kelas dapat melihat seluruh subkelas; PJ subkelas hanya dapat melihat subkelas yang ia pegang (`managedSubclassIds`). Meminta `subclassId` di luar cakupan PJ ditolak `FORBIDDEN`.

| Hal                | Isi                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Admin kelas atau PJ subkelas di kelas tersebut (termasuk kelas yang diarsipkan)              |
| Body               | Tidak ada                                                                                    |
| Respons berhasil   | 200 dengan `data: ClassProgressDto` (`managedSubclassIds`, `assignments`, `members`)         |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                                 |
| Tipe               | `ClassProgressDto`, `ClassProgressAssignmentDto`, `ClassProgressMemberDto` (`assignment.ts`) |

### Langganan notifikasi (F10)

Cara memakai semua endpoint ini di frontend (service worker, tombol aktifkan) ada di `docs/panduan-frontend-notifikasi.md`. Pengingatnya dikirim worker (`npm run worker`): pengingat tugas ke anggota yang belum menandai tugasnya selesai, dan pengingat jadwal ke semua anggota kelas 30 menit sebelum pertemuan mulai. Pertemuan yang ditiadakan tidak diingatkan, dan yang dipindah mengikuti waktu barunya.

`GET /api/v1/push-subscriptions/public-key`

Kunci publik VAPID untuk `pushManager.subscribe({ applicationServerKey })`. Kunci ini memang publik, jadi tidak perlu login. `publicKey: null` berarti server belum mengisi kunci VAPID; frontend menyembunyikan tombol aktifkan notifikasi.

| Hal                | Isi                                                                             |
| ------------------ | ------------------------------------------------------------------------------- |
| Siapa yang boleh   | Siapa saja                                                                      |
| Body               | Tidak ada                                                                       |
| Respons berhasil   | 200 dengan `{ "data": { "publicKey": "BNc..." } }` atau `{ "publicKey": null }` |
| Galat yang mungkin | Tidak ada                                                                       |
| Tipe               | `PushPublicKeyDto` di `src/types/api/push-subscription.ts`                      |

`POST /api/v1/push-subscriptions`

Mendaftarkan atau memperbarui langganan notifikasi web push untuk perangkat pengguna yang sedang login. `userId` diambil dari sesi, tidak pernah dari body. Kunci enkripsi (`p256dh`, `auth`) disimpan di server untuk worker dan tidak dikembalikan pada respons.

`endpoint` wajib https dan harus berasal dari layanan push browser: `fcm.googleapis.com` (Chrome), `updates.push.services.mozilla.com` (Firefox), `web.push.apple.com` atau `*.push.apple.com` (Safari), atau `*.notify.windows.com` (Edge). Panjang `endpoint` maksimal 512 karakter. Endpoint yang dibuat `pushManager.subscribe()` di browser selalu memenuhi syarat ini.

| Hal                | Isi                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login                                                                         |
| Body               | `{ "endpoint": "https://fcm.googleapis.com/fcm/send/abc123", "p256dh": "...", "auth": "..." }`    |
| Respons berhasil   | 201 dengan `data: PushSubscriptionDto` untuk langganan baru, 200 bila endpoint sudah terdaftar    |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `CONFLICT` (endpoint sudah terdaftar atas nama pengguna lain) |
| Tipe               | `PushSubscriptionDto`, `SubscribePushInput` di `src/types/api/push-subscription.ts`               |

`DELETE /api/v1/push-subscriptions`

Menghentikan langganan notifikasi web push untuk perangkat milik pengguna yang sedang login berdasarkan `endpoint` yang dikirim di body.

| Hal                | Isi                                                            |
| ------------------ | -------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login                                      |
| Body               | `{ "endpoint": "https://fcm.googleapis.com/fcm/send/abc123" }` |
| Respons berhasil   | 200 dengan `{ "data": null }`                                  |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `NOT_FOUND`                |
| Tipe               | `UnsubscribePushInput` di `src/types/api/push-subscription.ts` |

`GET /api/v1/push-subscriptions`

Mengambil daftar perangkat langganan notifikasi web push milik pengguna yang sedang login (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100).

| Hal                | Isi                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Pengguna yang sudah login                                                              |
| Body               | Tidak ada                                                                              |
| Respons berhasil   | 200 dengan `{ "data": PushSubscriptionDto[], "meta": ListMeta }`                       |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`                                                     |
| Tipe               | `PushSubscriptionDto` (`src/types/api/push-subscription.ts`), `ListMeta` (`common.ts`) |

### Poster (F11)

Tipe: `PosterDto`, `CreatePosterInput`, `UpdatePosterInput`, `ReorderPostersInput`, `PosterQuery` di `src/types/api/poster.ts`.

`GET /api/v1/posters`

Daftar poster di halaman utama (berhalaman, query opsional `?page=1&limit=20`, maks `limit` 100).

| Hal                | Isi                                                                              |
| ------------------ | -------------------------------------------------------------------------------- |
| Siapa yang boleh   | Siapa saja untuk poster aktif; daftar lengkap (`?status=all`) hanya superadmin   |
| Body               | Tidak ada                                                                        |
| Respons berhasil   | 200 dengan `{ "data": PosterDto[], "meta": ListMeta }`                           |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`                                  |
| Tipe               | `PosterDto`, `PosterQuery` (`src/types/api/poster.ts`), `ListMeta` (`common.ts`) |

```json
{
  "data": [
    {
      "id": "8f1c...",
      "title": "Selamat Datang",
      "imageUrl": "https://example.test/poster",
      "isActive": true,
      "sortOrder": 2,
      "createdAt": "2026-11-20T03:00:00.000Z",
      "updatedAt": "2026-11-20T03:00:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

1. Tanpa `status`, yang dikembalikan hanya poster aktif (`isActive: true`). Halaman utama memakainya tanpa login, jadi jalur ini sengaja tidak memeriksa sesi.
2. `?status=all` menyertakan poster tidak aktif dan hanya boleh diminta superadmin: belum login dijawab `UNAUTHORIZED`, bukan superadmin dijawab `FORBIDDEN`.
3. Urutannya `sortOrder` menaik lalu `id`, jadi halaman stabil.

`POST /api/v1/posters`

Menambah poster baru.

| Hal                | Isi                                                                                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                                                                                                                                                |
| Body               | JSON `{ "title": "Selamat Datang", "imageUrl": "https://example.test/poster", "isActive"?: true, "sortOrder"?: 0 }`, atau multipart dengan field `title`, `file`, `isActive`, `sortOrder` |
| Respons berhasil   | 201, `data` berbentuk `PosterDto`                                                                                                                                                         |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `PAYLOAD_TOO_LARGE`                                                                                                                      |
| Tipe               | `CreatePosterInput` / `CreatePosterUploadInput` (masukan), `PosterDto` (keluaran) di `src/types/api/poster.ts`                                                                            |

Aturan body:

1. `title` wajib, 1–150 karakter setelah spasi di tepi dibuang.
2. `imageUrl` wajib, tautan http atau https, maksimal 2048 karakter.
3. `isActive` dan `sortOrder` opsional; `sortOrder` bilangan bulat 0 sampai 1.000.000. Bila tidak dikirim, nilai awal database yang dipakai (`isActive: true`, `sortOrder: 0`), bukan tebakan controller.
4. Body boleh juga dikirim sebagai `multipart/form-data` dengan field `title`, `isActive` (`"true"`/`"false"`), `sortOrder`, dan `file`. Cara ini menyimpan gambar langsung tanpa URL eksternal; `PosterDto.imageUrl` akan berisi path relatif `/api/v1/posters/{posterId}/image?v=…`.

`POST /api/v1/posters/{posterId}/image`

Mengganti gambar poster yang sudah ada.

| Hal                | Isi                                                                               |
| ------------------ | --------------------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                                        |
| Body               | `multipart/form-data` dengan satu field `file`                                    |
| Respons berhasil   | 200, `data` berbentuk `PosterDto` dengan `imageUrl` baru                          |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE` |
| Tipe               | `PosterDto` di `src/types/api/poster.ts`                                          |

Hanya JPG, PNG, WEBP, atau GIF; maksimal 5 MB. URL baru memakai `?v=` agar peramban tidak memakai gambar lama dari cache.

`GET /api/v1/posters/{posterId}/image`

Menampilkan biner gambar poster. Poster aktif memang dibaca publik, jadi endpoint ini tidak meminta login.

| Hal                | Isi                                                        |
| ------------------ | ---------------------------------------------------------- |
| Siapa yang boleh   | Siapa saja                                                 |
| Body               | Tidak ada                                                  |
| Respons berhasil   | 200, `Content-Type` sesuai gambar, `Cache-Control: public` |
| Galat yang mungkin | `NOT_FOUND` bila poster belum punya gambar unggahan        |

`PATCH /api/v1/posters/{posterId}`

Mengubah judul, gambar, atau keadaan aktif poster.

| Hal                | Isi                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Siapa yang boleh   | Superadmin                                                                                       |
| Body               | `{ "title"?: "Selamat Datang", "imageUrl"?: "https://example.test/poster", "isActive"?: false }` |
| Respons berhasil   | 200, `data` berbentuk `PosterDto`                                                                |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                                     |
| Tipe               | `UpdatePosterInput` (masukan), `PosterDto` (keluaran) di `src/types/api/poster.ts`               |

1. Semua field opsional. Field yang tidak dikirim tidak diubah. Body kosong `{}` ditolak `VALIDATION_ERROR` (400), jadi model tidak pernah dipanggil tanpa satu field pun.
2. Bila dikirim, `title` 1–150 karakter dan `imageUrl` tautan http atau https maksimal 2048 karakter.
3. `sortOrder` tidak ada di sini. Urutan hanya diubah lewat `POST /api/v1/posters/reorder`.

`DELETE /api/v1/posters/{posterId}`

Menghapus poster.

| Hal                | Isi                                      |
| ------------------ | ---------------------------------------- |
| Siapa yang boleh   | Superadmin                               |
| Body               | Tidak ada                                |
| Respons berhasil   | 200 dengan `{ "data": null }`            |
| Galat yang mungkin | `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND` |
| Tipe               | Tidak ada                                |

`POST /api/v1/posters/reorder`

Mengubah urutan tampilan semua poster sekaligus.

| Hal                | Isi                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Siapa yang boleh   | Superadmin                                                                                |
| Body               | `{ "items": [{ "id": "8f1c...", "sortOrder": 0 }, { "id": "9a2d...", "sortOrder": 1 }] }` |
| Respons berhasil   | 200 dengan `{ "data": null }`                                                             |
| Galat yang mungkin | `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`                              |
| Tipe               | `ReorderPostersInput` di `src/types/api/poster.ts`                                        |

1. `items` wajib berisi 1 sampai 100 baris, tiap baris `id` dan `sortOrder` bilangan bulat 0 sampai 1.000.000.
2. `VALIDATION_ERROR` bila satu poster muncul lebih dari sekali dalam satu kiriman; tidak ada baris yang ditulis karena pemeriksaan ini dilakukan sebelum transaksi dibuka.
3. `NOT_FOUND` bila ada `id` yang tidak ada. Seluruh perubahan ditulis dalam satu transaksi, jadi tidak ada posisi yang berubah sebagian.

Catatan keputusan: pengurutan memakai URL sendiri `POST /api/v1/posters/reorder`, bukan `PATCH /api/v1/posters`, karena ia aksi dan bukan CRUD (lihat bagian "Penamaan URL"). Alasannya sama dengan tema kelas yang punya `/classes/{classId}/theme` sendiri.

### Templat untuk endpoint baru

Salin bagian ini lalu isi. Endpoint baru ditulis **di atas** bagian ini.

`METODE /api/v1/alamat`

Penjelasan satu kalimat.

| Hal                | Isi                         |
| ------------------ | --------------------------- |
| Siapa yang boleh   |                             |
| Body               |                             |
| Respons berhasil   | status dan bentuk `data`    |
| Galat yang mungkin | daftar `code`               |
| Tipe               | nama DTO di `src/types/api` |
