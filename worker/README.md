# worker

**Pemilik:** Zaki · **Reviewer wajib:** Zaki · **Status:** pengingat tugas aktif

Program terjadwal yang mengirim pengingat tenggat tugas lewat notifikasi web push (F10). Berjalan terpisah dari aplikasi web, tetapi memakai kode dan database yang sama.

| Berkas     | Isi                                                                |
| ---------- | ------------------------------------------------------------------ |
| `index.ts` | Memuat `.env`, lalu memanggil `sendDueReminders()` setiap 60 detik |

Logikanya tidak ditulis di sini, tetapi di `src/server/jobs/send-reminders.ts` (setara controller) dan `src/server/push/` (pengirim web push). Worker hanya boleh mengimpor dari `@/server/jobs`; ESLint menolak impor model atau database.

## Menjalankan

```bash
npm run dev      # terminal 1, aplikasi web
npm run worker   # terminal 2, pengingat
```

Dengan Docker: `docker compose up` menyalakan layanan `worker` bersama `app` dan `db`.

Syaratnya `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` terisi di `.env` (buat dengan `npx web-push generate-vapid-keys`). Tanpa kunci itu worker tetap jalan, mencatat peringatan, dan pengingat ditahan sampai kunci diisi.

Hentikan dengan Ctrl+C; putaran yang sedang berjalan diselesaikan dulu.

## Yang terjadi setiap menit

1. Ambil pengingat yang `remind_at`-nya sudah lewat dan `sent_at` masih kosong, khusus kelas aktif (`assignmentModel.listDueReminders`).
2. Bila tenggat tugasnya sudah lewat, tandai terkirim lalu lewati.
3. Ambil langganan push anggota kelas yang progres tugasnya belum `done` (`pushSubscriptionModel.listForReminder`).
4. Klaim pengingat dengan mengisi `sent_at` (`markReminderSent`). Bila gagal, worker lain sudah mengambilnya.
5. Kirim notifikasi, paling banyak 20 perangkat sekaligus. Langganan yang dijawab 404 atau 410 dihapus.

Alasan tiap langkah ada di `docs/keputusan.md` (10 Desember 2026). Bentuk isi notifikasi dan cara frontend menampilkannya ada di `docs/panduan-frontend-notifikasi.md`.
