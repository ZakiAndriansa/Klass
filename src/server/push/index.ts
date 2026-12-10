import "server-only";
import { sendNotification, WebPushError } from "web-push";

import { env } from "@/env";

/**
 * Pengirim notifikasi web push (F10). Pemilik: Zaki.
 *
 * Dipakai worker pengingat lewat `src/server/jobs`. Controller hanya memakai
 * `getVapidPublicKey()` untuk diberikan ke frontend.
 */

/** Satu langganan push (satu browser di satu perangkat), sesuai baris `push_subscriptions`. */
export type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

/**
 * Isi notifikasi. Bentuk ini yang dibaca `public/sw.js` di frontend:
 * `title` dan `body` ditampilkan, `url` dibuka saat notifikasi diklik, dan
 * notifikasi dengan `tag` yang sama saling menggantikan.
 */
export type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

/**
 * Hasil satu pengiriman:
 * - `sent`: diterima layanan push (Google, Apple, Mozilla, Microsoft).
 * - `expired`: langganan sudah mati (404 atau 410), barisnya sebaiknya dihapus.
 * - `failed`: galat lain (jaringan, kunci salah). Dicatat di log saja.
 */
export type PushResult = "sent" | "expired" | "failed";

// Satu notifikasi tidak boleh membuat worker menunggu lama.
const BATAS_WAKTU_MS = 10_000;
// Layanan push menyimpan pesan selama perangkat mati, paling lama 1 hari.
const TTL_MAKS_DETIK = 24 * 60 * 60;

function namaLayanan(endpoint: string) {
  try {
    return new URL(endpoint).host;
  } catch {
    return "endpoint tidak valid";
  }
}

/** `true` bila kunci VAPID sudah diisi di `.env`. */
export function isPushEnabled(): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

/** Kunci publik VAPID untuk `pushManager.subscribe()` di frontend, atau `null` bila belum diatur. */
export function getVapidPublicKey(): string | null {
  return isPushEnabled() ? (env.VAPID_PUBLIC_KEY ?? null) : null;
}

/**
 * Mengirim satu notifikasi. Tidak pernah melempar galat, supaya satu perangkat yang
 * bermasalah tidak menggagalkan pengiriman ke perangkat lain.
 *
 * `ttlDetik` dibatasi 1 menit sampai 1 hari.
 */
export async function sendPush(
  target: PushTarget,
  pesan: PushMessage,
  ttlDetik: number = TTL_MAKS_DETIK,
): Promise<PushResult> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return "failed";

  try {
    await sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(pesan),
      {
        vapidDetails: {
          subject: env.VAPID_SUBJECT,
          publicKey: env.VAPID_PUBLIC_KEY,
          privateKey: env.VAPID_PRIVATE_KEY,
        },
        TTL: Math.min(TTL_MAKS_DETIK, Math.max(60, Math.floor(ttlDetik))),
        urgency: "high",
        timeout: BATAS_WAKTU_MS,
      },
    );
    return "sent";
  } catch (galat) {
    if (galat instanceof WebPushError && (galat.statusCode === 404 || galat.statusCode === 410)) {
      return "expired";
    }
    // Yang dicatat hanya nama layanan push (misalnya fcm.googleapis.com), tanpa kunci.
    const status = galat instanceof WebPushError ? galat.statusCode : "tanpa status";
    console.error(`Gagal mengirim push (${status}) ke ${namaLayanan(target.endpoint)}:`, galat);
    return "failed";
  }
}
