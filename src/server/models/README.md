# src/server/models

**Pemilik:** Fadlan · **Reviewer wajib:** Zaki

Model adalah kumpulan fungsi yang membaca dan mengubah database. **Hanya folder ini yang boleh menulis query.**

Satu berkas per modul, mengekspor satu objek:

```ts
export const materialModel = {
  async buat(data) { ... },
  async findById(id) { ... },
  async listBySubclass(subclassId, { page, limit }) { ... },
};
```

## Aturan

1. Model menerima nilai yang sudah divalidasi dan mengembalikan data. Model tidak tahu soal HTTP, login, atau role.
2. Model tidak memeriksa izin; itu tugas controller.
3. Perubahan yang harus utuh (misalnya join kelas, kick anggota) ditulis sebagai satu fungsi dengan `db.transaction`.
4. Bila Ahmad atau Bintang butuh fungsi baru, sepakati dulu nama, masukan, dan keluarannya.

5. Daftar berhalaman diurutkan dengan kolom yang punya indeks gabungan, dan pemecah serinya `id` searah dengan kolom urutan (lihat `src/server/db/README.md` bagian "Indeks").

## Pembaca izin dan kunci baris

| Berkas          | Isi                                                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access.ts`     | `accessModel.forClass` dan `forSubclass`: kelas, peran, subkelas, dan status PJ dibaca dalam **satu** query untuk lapisan izin                                                           |
| `membership.ts` | Kunci baris kelas di dalam transaksi: `lockClass` (`FOR UPDATE`), `lockEditableClass` (menolak kelas arsip dengan 409), `lockSubclassForContent` dan `lockClassForContent` (`FOR SHARE`) |

Setiap fungsi yang mengubah isi kelas (subkelas, PJ, materi, jadwal, tugas) membuka transaksi dan memanggil salah satu kunci di atas lebih dulu. Dengan begitu kelas yang diarsipkan di tengah request tetap ditolak 409, bukan tetap berubah.

Contoh untuk ditiru: `health.ts`.

Skill: `klass-db`.
