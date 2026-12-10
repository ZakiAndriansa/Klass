import "server-only";

import { paginationSchema, type ListMeta } from "@/types/api/common";
import { NotFoundError } from "@/server/http";
import { requireAuth } from "@/server/auth";
import { pushSubscriptionModel } from "@/server/models/push-subscription";
import { getVapidPublicKey } from "@/server/push";
import {
  subscribePushSchema,
  unsubscribePushSchema,
  type PushPublicKeyDto,
  type PushSubscriptionDto,
} from "@/types/api/push-subscription";

type PushSubscriptionRow = Awaited<
  ReturnType<typeof pushSubscriptionModel.listByUser>
>["rows"][number];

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
 * `isNew` menentukan status response: 201 untuk langganan baru, 200 bila endpoint sudah ada.
 * Siapa yang boleh: Pengguna yang sudah login.
 */
export async function subscribePush(
  bodyInput: unknown,
): Promise<{ data: PushSubscriptionDto; isNew: boolean }> {
  const input = subscribePushSchema.parse(bodyInput);

  const user = await requireAuth();

  const getline = await pushSubscriptionModel.save({
    userId: user.id,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
  });

  return { data: toPushSubscriptionDto(getline), isNew: getline.isNew };
}

/**
 * Menghapus langganan notifikasi web push perangkat milik pengguna yang sedang login.
 * Siapa yang boleh: Pengguna yang sudah login.
 */
export async function unsubscribePush(bodyInput: unknown): Promise<null> {
  const input = unsubscribePushSchema.parse(bodyInput);

  const user = await requireAuth();

  const deleted = await pushSubscriptionModel.remove(user.id, input.endpoint);
  if (!deleted) {
    throw new NotFoundError("Langganan notifikasi tidak ditemukan.");
  }

  return null;
}

/**
 * Mengambil daftar perangkat langganan notifikasi milik pengguna yang sedang login (berhalaman).
 * Siapa yang boleh: Pengguna yang sudah login.
 */
export async function listPushSubscriptions(
  queryInput: unknown = {},
): Promise<{ data: PushSubscriptionDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  const user = await requireAuth();

  const hasil = await pushSubscriptionModel.listByUser(user.id, { page, limit });

  return {
    data: hasil.rows.map(toPushSubscriptionDto),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}

/**
 * Kunci publik VAPID untuk `pushManager.subscribe({ applicationServerKey })` di frontend.
 * `publicKey: null` berarti server belum mengatur notifikasi, jadi tombol aktifkan disembunyikan.
 * Siapa yang boleh: siapa saja. Kunci ini memang publik.
 */
export function getPushPublicKey(): PushPublicKeyDto {
  return { publicKey: getVapidPublicKey() };
}
