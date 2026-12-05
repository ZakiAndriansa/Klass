import { readJson, handle, ok } from "@/server/http";
import { subscribePush, unsubscribePush } from "@/server/controllers/push-subscription";

/**
 * POST /api/v1/push-subscriptions
 * Mendaftarkan atau memperbarui langganan notifikasi push perangkat pengguna.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);

  const data = await subscribePush(body);
  return ok(data, 201);
});

/**
 * DELETE /api/v1/push-subscriptions
 * Menghentikan langganan notifikasi push perangkat pengguna berdasarkan endpoint.
 */
export const DELETE = handle(async (req) => {
  const body = await readJson(req);

  const data = await unsubscribePush(body);
  return ok(data);
});
