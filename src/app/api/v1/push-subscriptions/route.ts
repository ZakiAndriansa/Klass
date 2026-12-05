import { readJson, handle, ok } from "@/server/http";
import { subscribePush } from "@/server/controllers/push-subscription";

/**
 * POST /api/v1/push-subscriptions
 * Mendaftarkan atau memperbarui langganan notifikasi push perangkat pengguna.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);

  const data = await subscribePush(body);
  return ok(data, 201);
});
