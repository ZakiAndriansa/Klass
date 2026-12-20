/**
 * Worker pengingat tugas dan jadwal (F10). Pemilik: Zaki.
 *
 * Program terpisah dari aplikasi web. Setiap menit memanggil `sendDueReminders()` (tugas)
 * dan `sendScheduleReminders()` (30 menit sebelum kelas) untuk mengirim web push.
 *
 * Jalankan: `npm run worker` (di laptop berdampingan dengan `npm run dev`).
 * Berhenti: Ctrl+C. Putaran yang sedang berjalan diselesaikan dulu.
 */
import { loadEnvConfig } from "@next/env";

const JEDA_MS = 60_000;

// `.env` dimuat sebelum kode server diimpor, karena `@/env` membacanya saat dimuat.
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

let berhenti = false;
let pengatur: ReturnType<typeof setTimeout> | undefined;
let sedangJalan: Promise<void> | undefined;
let sudahDiperingatkan = false;

function waktu() {
  return new Date().toISOString();
}

async function main() {
  const { sendDueReminders } = await import("@/server/jobs/send-reminders");
  const { sendScheduleReminders } = await import("@/server/jobs/send-schedule-reminders");

  async function putaran() {
    try {
      const hasil = await sendDueReminders();
      if (!hasil.enabled) {
        // Cukup sekali; worker tetap memeriksa tiap menit dan mulai mengirim begitu kunci diisi
        // (setelah worker dinyalakan ulang, karena .env hanya dibaca saat mulai).
        if (!sudahDiperingatkan) {
          console.warn(`[${waktu()}] Kunci VAPID belum diisi di .env; pengingat belum dikirim.`);
          sudahDiperingatkan = true;
        }
      } else if (hasil.reminders > 0) {
        console.log(
          `[${waktu()}] ${hasil.reminders} pengingat: ${hasil.sent} terkirim, ` +
            `${hasil.failed} gagal, ${hasil.expired} langganan mati dihapus, ` +
            `${hasil.skipped} dilewati karena tenggat lewat.`,
        );
      }
    } catch (galat) {
      // Misalnya database sedang mati. Worker tetap hidup dan mencoba lagi menit berikutnya.
      console.error(`[${waktu()}] Putaran pengingat gagal:`, galat);
    }

    // Dipisah dari pengingat tugas, supaya kegagalan salah satunya tidak menahan yang lain.
    try {
      const hasil = await sendScheduleReminders();
      if (hasil.meetings > 0) {
        console.log(
          `[${waktu()}] ${hasil.meetings} pengingat jadwal: ${hasil.sent} terkirim, ` +
            `${hasil.failed} gagal, ${hasil.expired} langganan mati dihapus.`,
        );
      }
    } catch (galat) {
      console.error(`[${waktu()}] Putaran pengingat jadwal gagal:`, galat);
    }

    if (!berhenti) pengatur = setTimeout(jalankan, JEDA_MS);
  }

  function jalankan() {
    sedangJalan = putaran().finally(() => {
      sedangJalan = undefined;
    });
  }

  console.log(`[${waktu()}] Worker pengingat berjalan, memeriksa setiap ${JEDA_MS / 1000} detik.`);
  jalankan();
}

async function hentikan() {
  if (berhenti) return;
  berhenti = true;
  if (pengatur) clearTimeout(pengatur);
  await sedangJalan;
  console.log(`[${waktu()}] Worker pengingat berhenti.`);
  // Pool MySQL menahan proses tetap hidup, jadi keluar secara eksplisit.
  process.exit(0);
}

process.on("SIGINT", () => void hentikan());
process.on("SIGTERM", () => void hentikan());

main().catch((galat) => {
  console.error("Worker pengingat gagal dimulai:", galat);
  process.exit(1);
});
