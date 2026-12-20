import "server-only";

import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { scheduleModel } from "@/server/models/schedule";
import { isPushEnabled, type PushMessage } from "@/server/push";

import { deliver } from "./deliver";

/** Notifikasi dikirim sekian menit sebelum pertemuan mulai, sama untuk semua kelas. */
export const MENIT_SEBELUM_MULAI = 30;

const PANJANG_CATATAN_MAKS = 120;
const LABEL_STATUS = { offline: "Offline", online: "Online", hybrid: "Hybrid" } as const;

type UpcomingMeeting = Awaited<ReturnType<typeof scheduleModel.listUpcoming>>[number];

export type ScheduleReminderSummary = {
  /** `false` bila kunci VAPID belum diisi. */
  enabled: boolean;
  /** Pertemuan yang berhasil diklaim pada putaran ini. */
  meetings: number;
  sent: number;
  expired: number;
  failed: number;
};

const jam = (waktu: string) => waktu.slice(0, 5).replace(":", ".");

/** Isi notifikasi untuk satu pertemuan. Diekspor untuk diuji. */
export function buildScheduleMessage(pertemuan: UpcomingMeeting): PushMessage {
  const { note } = pertemuan;
  const catatan =
    note && note.length > PANJANG_CATATAN_MAKS
      ? `${note.slice(0, PANJANG_CATATAN_MAKS - 1)}…`
      : note;
  return {
    title: `${pertemuan.subclassName} mulai pukul ${jam(pertemuan.startTime)}`,
    body: [
      `${jam(pertemuan.startTime)} sampai ${jam(pertemuan.endTime)} WIB`,
      LABEL_STATUS[pertemuan.status],
      catatan,
    ]
      .filter(Boolean)
      .join(" · "),
    url: `/classes/${pertemuan.classId}/schedule`,
    tag: `jadwal-${pertemuan.scheduleId}`,
  };
}

/**
 * Satu putaran pengingat jadwal. Aman dipanggil berulang dan dari lebih dari satu worker.
 * Penerima dibaca sebelum klaim, supaya galat database dicoba lagi pada putaran berikutnya.
 */
export async function sendScheduleReminders(
  sekarang: Date = new Date(),
): Promise<ScheduleReminderSummary> {
  const ringkasan = { enabled: isPushEnabled(), meetings: 0, sent: 0, expired: 0, failed: 0 };
  if (!ringkasan.enabled) return ringkasan;

  const batas = new Date(sekarang.getTime() + MENIT_SEBELUM_MULAI * 60_000);
  for (const pertemuan of await scheduleModel.listUpcoming(sekarang, batas)) {
    const penerima = await pushSubscriptionModel.listForSchedule(pertemuan.classId);
    if (!(await scheduleModel.claimReminder(pertemuan.scheduleId, pertemuan.startsAt))) continue;
    ringkasan.meetings += 1;

    // Notifikasi tidak berguna setelah kelas mulai, jadi TTL sebatas sisa waktunya.
    const ttlDetik = (pertemuan.startsAt.getTime() - sekarang.getTime()) / 1000;
    const jumlah = await deliver(penerima, buildScheduleMessage(pertemuan), ttlDetik);
    ringkasan.sent += jumlah.sent;
    ringkasan.expired += jumlah.expired;
    ringkasan.failed += jumlah.failed;
  }
  return ringkasan;
}
