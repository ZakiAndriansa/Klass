import { z } from "zod";

/**
 * Layanan push resmi milik browser. Endpoint selain ini ditolak, supaya server
 * tidak pernah mengirim permintaan ke alamat sembarang.
 *
 * Chrome dan browser berbasis Chromium: fcm.googleapis.com
 * Firefox: updates.push.services.mozilla.com
 * Safari: web.push.apple.com
 * Edge di Windows: *.notify.windows.com
 */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];
const PUSH_HOST_SUFFIXES = [".notify.windows.com", ".push.apple.com"];

export function isKnownPushHost(endpoint: string): boolean {
  let host: string;
  try {
    host = new URL(endpoint).hostname.toLowerCase();
  } catch {
    return false;
  }
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((akhiran) => host.endsWith(akhiran));
}

const endpointSchema = z
  .url({
    protocol: /^https$/,
    error: "Endpoint push harus berupa URL https yang valid.",
  })
  .max(512, "Endpoint push maksimal 512 karakter.")
  .refine(isKnownPushHost, "Endpoint push harus berasal dari layanan push browser yang dikenal.");

/**
 * SKEMA ZOD (POST /api/v1/push-subscriptions)
 */
export const subscribePushSchema = z.object({
  endpoint: endpointSchema,
  p256dh: z
    .string({ error: "Kunci p256dh wajib diisi." })
    .trim()
    .min(1, "Kunci p256dh tidak boleh kosong.")
    .max(512, "Kunci p256dh maksimal 512 karakter."),
  auth: z
    .string({ error: "Kunci auth wajib diisi." })
    .trim()
    .min(1, "Kunci auth tidak boleh kosong.")
    .max(256, "Kunci auth maksimal 256 karakter."),
});

export type SubscribePushInput = z.infer<typeof subscribePushSchema>;

/**
 * SKEMA ZOD (DELETE /api/v1/push-subscriptions)
 */
export const unsubscribePushSchema = z.object({
  endpoint: endpointSchema,
});

export type UnsubscribePushInput = z.infer<typeof unsubscribePushSchema>;

export type PushSubscriptionDto = {
  id: string;
  userId: string;
  endpoint: string;
  createdAt: string;
};

/** Jawaban `GET /api/v1/push-subscriptions/public-key`. `null` berarti notifikasi belum diatur di server. */
export type PushPublicKeyDto = {
  publicKey: string | null;
};
