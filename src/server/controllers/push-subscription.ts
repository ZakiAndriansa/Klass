import "server-only";

import { requireAuth } from "@/server/auth";
import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { subscribePushSchema, type PushSubscriptionDto } from "@/types/api/push-subscription";

type PushSubscriptionRow = Awaited<ReturnType<typeof pushSubscriptionModel.save>>;

// Kunci push (p256dh, auth) hanya untuk worker internal, tidak dikirim ke API.
function toPushSubscriptionDto(row: PushSubscriptionRow): PushSubscriptionDto {
  return {
    id: row.id,
    userId: row.userId,
    endpoint: row.endpoint,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Mendaftarkan atau memperbarui langganan notifikasi web push untuk perangkat pengguna.
 * Siapa yang boleh: Pengguna yang sudah login.
 */
export async function subscribePush(bodyInput: unknown): Promise<PushSubscriptionDto> {
  const input = subscribePushSchema.parse(bodyInput);

  const user = await requireAuth();

  const getline = await pushSubscriptionModel.save({
    userId: user.id,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
  });

  return toPushSubscriptionDto(getline);
}
