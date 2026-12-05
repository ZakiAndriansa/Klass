import { z } from "zod";

const endpointSchema = z
  .url({
    protocol: /^https?$/,
    error: "Endpoint push harus berupa URL http atau https yang valid.",
  })
  .max(512, "Endpoint push maksimal 512 karakter.");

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
