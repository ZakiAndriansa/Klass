# Panduan frontend: warna subkelas dan jadwal per tanggal

Untuk Aqil (dan asisten AI yang membantu Aqil). Backend sudah selesai dan diuji; dokumen ini menjelaskan apa yang berubah dan cara memakainya di tampilan. Kontrak lengkap tiap endpoint ada di `docs/api.md` bagian Subkelas (F7) dan Jadwal (F9). Alasan desainnya ada di `docs/keputusan.md` (8 Desember 2026).

Setelah `git pull`, jalankan `npm ci` lalu `npm run db:migrate` (migrasi `0007_warna_subkelas_jadwal_tanggal`).

## Ringkasan

1. Subkelas punya `color` (hex `#RRGGBB`). Semua subkelas lama sudah diberi warna.
2. Jadwal punya `date`. `date: null` berarti jadwal mingguan; `date: "2027-01-08"` berarti jadwal yang hanya ada pada tanggal itu.
3. Satu pertemuan jadwal mingguan bisa dipindah, diubah jamnya, atau ditiadakan tanpa mengubah minggu lain, lewat **pengecualian** (exception).
4. Endpoint kalender mengembalikan pertemuan per tanggal yang sudah memperhitungkan semua hal di atas. Frontend tinggal menampilkan.

Semua tipe ada di `src/types/api/schedule.ts` dan `src/types/api/subclass.ts`, dan boleh diimpor dari komponen.

## 1. Warna subkelas

`SubclassDto` sekarang punya `color: string`, selalu terisi, huruf besar (`"#3B82F6"`). Jadwal di kalender membawa `subclassColor` dengan nilai yang sama.

Membuat atau mengubah subkelas (khusus admin kelas):

```ts
await api<SubclassDto>(`/classes/${classId}/subclasses`, {
  method: "POST",
  body: JSON.stringify({ name, description, color: "#22C55E", pjUserIds }),
});

await api<SubclassDto>(`/subclasses/${subclassId}`, {
  method: "PATCH",
  body: JSON.stringify({ color: "#8B5CF6" }),
});
```

Aturan:

1. `color` boleh tidak dikirim saat membuat; server memilih bergiliran dari `SUBCLASS_COLOR_PALETTE` (8 warna, diekspor dari `src/types/api/subclass.ts`).
2. Format wajib `#` diikuti 6 digit hex. Huruf kecil diterima dan disimpan sebagai huruf besar. `#FFF`, `"biru"`, atau `null` ditolak dengan `VALIDATION_ERROR` dan pesan "Warna subkelas harus kode hex 6 digit, contoh #3B82F6."
3. Saran UI: tampilkan `SUBCLASS_COLOR_PALETTE` sebagai pilihan cepat, ditambah `<input type="color">` untuk warna lain. Nilai dari `input type="color"` sudah berformat `#rrggbb`.

Menampilkan warna tanpa melanggar aturan design system ("nilai visual tidak ditulis langsung di CSS komponen"): warnanya adalah data, jadi pasang lewat variabel CSS di elemen, lalu CSS komponen memakai variabel itu.

```tsx
<article className="kartu-jadwal" style={{ "--warna-subkelas": item.subclassColor } as React.CSSProperties}>
```

```css
.kartu-jadwal {
  border-inline-start: var(--ds-garis-tebal) solid var(--warna-subkelas, var(--ds-warna-netral));
}
```

Nama token `--ds-*` di contoh hanya ilustrasi; pakai token yang benar dari `src/app/styles/klass/tokens.css`. Untuk teks di atas warna subkelas, pastikan kontrasnya cukup (warna bebas bisa terang atau gelap), misalnya dengan hanya memakai warna untuk garis, titik, atau latar tipis, bukan untuk latar teks penuh.

Yang perlu diganti di kode sekarang: `warnaDariId()` di `src/components/features/kelas/bantuan.ts` dan field `warna: WarnaKelas` di `src/components/features/kelas/tipe.ts` (dipakai di `src/app/(app)/classes/[classId]/muat-kelas.ts`) masih menebak warna dari ID dengan 4 pilihan. Ganti dengan `color` dari backend.

## 2. Dua jenis jadwal

`ScheduleDto` sekarang:

```ts
type ScheduleDto = {
  id: string;
  subclassId: string;
  weekday: number; // 1 Senin ... 7 Minggu. Untuk jadwal satu tanggal, hari pada `date`.
  date: string | null; // null = mingguan, "YYYY-MM-DD" = satu tanggal saja
  startTime: string; // "HH:MM"
  endTime: string;
  status: "offline" | "online" | "hybrid";
  note: string | null;
  createdAt: string;
  updatedAt: string;
};
```

Membuat jadwal (admin kelas atau PJ subkelas itu):

```ts
// Mingguan: setiap Senin 08.00 sampai 09.40
await api<ScheduleDto>(`/subclasses/${subclassId}/schedules`, {
  method: "POST",
  body: JSON.stringify({
    weekday: 1,
    startTime: "08:00",
    endTime: "09:40",
    status: "hybrid",
    note: "Ruang C.302",
  }),
});

// Satu tanggal: hanya Jumat 8 Januari 2027. weekday tidak perlu dikirim.
await api<ScheduleDto>(`/subclasses/${subclassId}/schedules`, {
  method: "POST",
  body: JSON.stringify({
    date: "2027-01-08",
    startTime: "13:00",
    endTime: "15:00",
    note: "Kuis 1",
  }),
});
```

Aturan:

1. Kirim salah satu: `weekday` atau `date`. Bila keduanya dikirim, harinya harus cocok.
2. Saran form: pilihan "Berulang tiap minggu" atau "Sekali saja". Mode mingguan menampilkan pilihan hari; mode sekali menampilkan `<input type="date">` (nilainya sudah `YYYY-MM-DD`).
3. `PATCH .../schedules/{id}` mengubah jadwal untuk SEMUA minggu. Jenis jadwal tidak bisa diubah: jadwal mingguan menolak `date`, dan jadwal satu tanggal dipindah lewat `date`, bukan `weekday`. Untuk mengganti jenis, hapus lalu buat baru.
4. Mengganti `weekday` jadwal mingguan menghapus semua pengecualiannya. Sebaiknya tampilkan peringatan di dialog konfirmasi bila jadwal itu punya pengecualian.

`GET /classes/{classId}/schedules` dan `GET /subclasses/{subclassId}/schedules` tetap ada dan mengembalikan kedua jenis jadwal (pakai `date` untuk membedakan). Untuk tampilan per tanggal, pakai kalender di bagian 4.

## 3. Memindah atau meniadakan satu pertemuan

Kasusnya: jadwal mingguan Senin, tetapi minggu ini saja pindah ke Selasa. Jadwal mingguannya tidak disentuh; yang disimpan adalah pengecualian untuk tanggal Senin itu.

URL memakai `originalDate`, yaitu tanggal pertemuan aslinya (harus jatuh pada `weekday` jadwal):

```ts
const url = `/subclasses/${subclassId}/schedules/${scheduleId}/exceptions/${originalDate}`;

// Pindah Senin 4 Jan 2027 ke Selasa 5 Jan 2027, jam dan status baru
await api<ScheduleExceptionDto>(url, {
  method: "PUT",
  body: JSON.stringify({
    date: "2027-01-05",
    startTime: "13:00",
    endTime: "14:40",
    status: "online",
    note: "Dosen dinas",
  }),
});

// Tiadakan pertemuan itu
await api<ScheduleExceptionDto>(url, { method: "PUT", body: JSON.stringify({ cancelled: true }) });

// Kembalikan pertemuan itu ke jadwal mingguan
await api<null>(url, { method: "DELETE" });
```

Aturan:

1. `PUT` membuat atau mengganti; satu pertemuan hanya punya satu pengecualian. Memindah lagi pertemuan yang sudah dipindah cukup `PUT` ke `originalDate` yang sama.
2. Bila tidak dibatalkan, `date`, `startTime`, dan `endTime` wajib. `date` boleh sama dengan `originalDate` bila hanya jam atau status yang berubah.
3. `status` dan `note` yang tidak dikirim disalin dari jadwal mingguannya. `"note": null` berarti pertemuan ini tanpa catatan.
4. Pengecualian hanya untuk jadwal mingguan. Jadwal satu tanggal diubah langsung lewat `PATCH`.
5. Galat yang perlu ditangani (`ApiError.code === "VALIDATION_ERROR"`, tampilkan `message`): tanggal bukan hari jadwal, jam terbalik, field wajib kosong. Anggota biasa mendapat `FORBIDDEN`.

`GET .../schedules/{scheduleId}/exceptions` mengembalikan daftar pengecualian satu jadwal (berhalaman) bila perlu ditampilkan di detail jadwal.

Saran UI: saat pengelola menekan "Ubah" pada satu pertemuan di kalender yang berasal dari jadwal mingguan (`repeat === "weekly"`), tanyakan seperti Google Calendar:

1. "Pertemuan ini saja" memanggil `PUT .../exceptions/{originalDate}`. Isi awal form diambil dari pertemuan itu.
2. "Semua minggu" memanggil `PATCH .../schedules/{scheduleId}`.

Tombol "Tiadakan pertemuan ini" memanggil `PUT` dengan `{ cancelled: true }`. Pada pertemuan yang `isException === true`, tampilkan "Kembalikan ke jadwal biasa" yang memanggil `DELETE`.

## 4. Kalender per tanggal

```ts
const { data } = await api<ScheduleOccurrenceDto[]>(
  `/classes/${classId}/schedules/calendar?from=2027-01-04&to=2027-01-10`,
);
// Tambahkan &subclassId=... untuk satu subkelas saja.
```

```ts
type ScheduleOccurrenceDto = {
  scheduleId: string;
  subclassId: string;
  subclassName: string;
  subclassColor: string;
  repeat: "weekly" | "once";
  date: string; // tanggal pertemuan berlangsung
  originalDate: string; // tanggal asli; berbeda dengan date bila dipindah
  weekday: number; // hari pada `date`
  startTime: string;
  endTime: string;
  status: "offline" | "online" | "hybrid";
  note: string | null;
  isException: boolean; // berbeda dari jadwal mingguannya
  cancelled: boolean; // ditiadakan; tetap dikirim supaya bisa ditandai
};
```

Aturan:

1. `from` dan `to` ikut dihitung, rentangnya paling panjang 62 hari. Untuk tampilan mingguan kirim Senin sampai Minggu; untuk bulanan kirim tanggal 1 sampai akhir bulan.
2. Hasil sudah urut tanggal lalu jam mulai. Kelompokkan per `date` untuk tampilan per hari.
3. Pertemuan `cancelled: true` muncul di tanggal aslinya. Tampilkan dicoret atau dengan label "Tidak ada kelas"; jangan disembunyikan diam-diam.
4. Pertemuan yang dipindah muncul di tanggal barunya. Bila `date !== originalDate`, tampilkan keterangan seperti "Dipindah dari Senin, 4 Jan".
5. Tanggal dihitung sebagai tanggal kalender biasa tanpa zona waktu. Jangan mengubah `date` menjadi `new Date(date)` lalu memformat dengan zona lokal, karena bisa bergeser sehari. Bila perlu objek `Date`, pakai `new Date(date + "T00:00:00")` (waktu lokal) atau langsung olah teksnya. `weekdayOf(date)` dan `addDays(date, n)` dari `src/types/api/schedule.ts` aman dipakai di klien.
6. Di Server Component (misalnya `muat-kelas.ts`), panggil controller `getScheduleCalendar(classId, { from, to })` dari `@/server/controllers/schedule` lewat `forPage()`, bukan `api()`.

## Daftar periksa frontend

1. `npm run db:migrate` sudah dijalankan.
2. Warna subkelas: `warnaDariId` diganti `color`/`subclassColor`; form subkelas punya pemilih warna.
3. Form jadwal: pilihan mingguan atau sekali saja; mengirim `weekday` atau `date`, plus `status` dan `note`.
4. Halaman jadwal memakai endpoint kalender per minggu, dengan navigasi minggu sebelumnya dan berikutnya.
5. Aksi per pertemuan untuk pengelola: "pertemuan ini saja" atau "semua minggu", tiadakan, dan kembalikan.
6. Pertemuan yang ditiadakan dan dipindah diberi tanda yang jelas.
7. Tampilan memuat, kosong, dan galat tetap ada; pesan galat diambil dari `ApiError.message`.

Contoh semua permintaan siap dicoba ada di koleksi Postman `docs/postman/Klass.postman_collection.json`, folder "07 Materi, jadwal, tugas (PJ)" dan "08 Anggota".
