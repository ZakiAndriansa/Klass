import "server-only";

import { assignmentModel } from "@/server/models/assignment";
import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { isPushEnabled, type PushMessage } from "@/server/push";

import { deliver } from "./deliver";

/**
 * Mengirim pengingat tenggat tugas lewat web push (F10). Pemilik: Zaki.
 *
 * Dipanggil `worker/index.ts` setiap menit. Posisinya setara controller: tidak menulis
 * query sendiri, hanya memanggil model dan pengirim push.
 *
 * Alurnya untuk tiap pengingat yang sudah waktunya:
 * 1. Bila tenggat tugas sudah lewat (misalnya worker sempat mati lama), klaim lalu lewati.
 * 2. Ambil langganan milik anggota kelas yang progres tugasnya belum `done`.
 * 3. Klaim (`markReminderSent`). Bila gagal, pengingat sudah diambil worker lain.
 * 4. Kirim, paling banyak 20 perangkat sekaligus. Langganan yang dilaporkan mati dihapus.
 *
 * Daftar penerima diambil sebelum klaim, supaya galat database di langkah 2 tidak
 * membuat pengingat terlanjur terklaim tanpa terkirim; putaran berikutnya mencoba lagi.
 *
 * Karena klaim terjadi sebelum kirim, pengingat tidak pernah terkirim dua kali. Akibatnya,
 * bila server mati tepat di tengah pengiriman, satu pengingat itu bisa tidak sampai.
 */

export type ReminderRunSummary = {
  /** `false` bila kunci VAPID belum diisi; pengingat dibiarkan sampai kunci diisi. */
  enabled: boolean;
  /** Pengingat yang berhasil diklaim pada putaran ini. */
  reminders: number;
  /** Pengingat yang dilewati karena tenggat tugasnya sudah lewat. */
  skipped: number;
  sent: number;
  expired: number;
  failed: number;
};

type DueReminder = Awaited<ReturnType<typeof assignmentModel.listDueReminders>>[number];

const UKURAN_BATCH = 50;
// Pengaman supaya satu putaran tidak berjalan tanpa akhir; sisanya diambil putaran berikutnya.
const BATCH_MAKS = 20;
const PANJANG_JUDUL_MAKS = 80;

// Tanggal dan jam diformat terpisah, karena gabungannya memberi koma ganda ("11 Des, 21.00").
const formatTanggal = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "short",
});
const formatJam = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
});

function potong(teks: string, maks: number) {
  return teks.length > maks ? `${teks.slice(0, maks - 1)}…` : teks;
}

/** Isi notifikasi untuk satu pengingat. Diekspor untuk diuji. */
export function buildReminderMessage(baris: DueReminder): PushMessage {
  const { dueAt } = baris.assignment;
  const tenggat = `${formatTanggal.format(dueAt)} ${formatJam.format(dueAt)}`;
  return {
    title: potong(`Pengingat tugas: ${baris.assignment.title}`, PANJANG_JUDUL_MAKS),
    body: `${baris.subclassName} · tenggat ${tenggat} WIB`,
    url: `/classes/${baris.classId}/progress`,
    // Pengingat H-3 dan H-1 untuk tugas yang sama saling menggantikan di HP.
    tag: `tugas-${baris.assignment.id}`,
  };
}

async function sendOne(baris: DueReminder, sekarang: Date, ringkasan: ReminderRunSummary) {
  const sisaMs = baris.assignment.dueAt.getTime() - sekarang.getTime();
  if (sisaMs <= 0) {
    if (await assignmentModel.markReminderSent(baris.reminder.id, sekarang)) {
      ringkasan.reminders += 1;
      ringkasan.skipped += 1;
    }
    return;
  }

  const penerima = await pushSubscriptionModel.listForReminder(baris.classId, baris.assignment.id);
  if (!(await assignmentModel.markReminderSent(baris.reminder.id, sekarang))) return;
  ringkasan.reminders += 1;

  const pesan = buildReminderMessage(baris);
  // Notifikasi tidak berguna setelah tenggat lewat, jadi TTL tidak melebihi sisa waktu.
  const ttlDetik = sisaMs / 1000;

  const jumlah = await deliver(penerima, pesan, ttlDetik);
  ringkasan.sent += jumlah.sent;
  ringkasan.expired += jumlah.expired;
  ringkasan.failed += jumlah.failed;
}

/**
 * Satu putaran pengiriman. Aman dipanggil berulang dan dari lebih dari satu worker.
 * `sekarang` bisa diisi saat pengujian.
 */
export async function sendDueReminders(sekarang: Date = new Date()): Promise<ReminderRunSummary> {
  const ringkasan: ReminderRunSummary = {
    enabled: isPushEnabled(),
    reminders: 0,
    skipped: 0,
    sent: 0,
    expired: 0,
    failed: 0,
  };
  if (!ringkasan.enabled) return ringkasan;

  for (let putaran = 0; putaran < BATCH_MAKS; putaran += 1) {
    const daftar = await assignmentModel.listDueReminders(sekarang, UKURAN_BATCH);
    if (daftar.length === 0) break;

    for (const baris of daftar) {
      await sendOne(baris, sekarang, ringkasan);
    }
  }

  return ringkasan;
}
