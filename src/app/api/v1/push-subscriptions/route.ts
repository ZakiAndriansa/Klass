import { readJson, handle, ok } from "@/server/http";
import {
  subscribePush,
  unsubscribePush,
  listPushSubscriptions,
} from "@/server/controllers/push-subscription";

/**
 * GET /api/v1/push-subscriptions
 * Mengambil daftar langganan notifikasi push milik pengguna yang sedang login (berhalaman).
 */
export const GET = handle(async (req) => {
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listPushSubscriptions({
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});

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
