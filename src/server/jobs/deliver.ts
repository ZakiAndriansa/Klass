import "server-only";

import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { sendPush, type PushMessage, type PushResult, type PushTarget } from "@/server/push";

type Recipient = PushTarget & { id: string };

// Kelas besar bisa punya ratusan perangkat; jangan membuka ratusan koneksi sekaligus.
const KIRIM_BERSAMAAN = 20;

/** Mengirim ke satu perangkat. Tidak pernah melempar galat, supaya perangkat lain tetap dikirimi. */
async function sendToRecipient(
  langganan: Recipient,
  pesan: PushMessage,
  ttlDetik: number,
): Promise<PushResult> {
  const status = await sendPush(langganan, pesan, ttlDetik);
  if (status !== "expired") return status;

  try {
    await pushSubscriptionModel.removeExpired(langganan.id);
  } catch (galat) {
    // Tidak fatal: langganan ini dicoba dihapus lagi saat pengingat berikutnya.
    console.error("Gagal menghapus langganan push yang mati:", galat);
  }
  return "expired";
}

/** Mengirim satu pesan ke semua penerima dan menghitung hasilnya per status. */
export async function deliver(penerima: Recipient[], pesan: PushMessage, ttlDetik: number) {
  const jumlah: Record<PushResult, number> = { sent: 0, expired: 0, failed: 0 };
  for (let awal = 0; awal < penerima.length; awal += KIRIM_BERSAMAAN) {
    const kelompok = penerima.slice(awal, awal + KIRIM_BERSAMAAN);
    const hasil = await Promise.all(
      kelompok.map((langganan) => sendToRecipient(langganan, pesan, ttlDetik)),
    );
    for (const status of hasil) jumlah[status] += 1;
  }
  return jumlah;
}
