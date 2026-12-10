import { handle, ok } from "@/server/http";
import { getPushPublicKey } from "@/server/controllers/push-subscription";

/**
 * GET /api/v1/push-subscriptions/public-key
 * Kunci publik VAPID untuk mendaftarkan notifikasi push di browser. Tidak perlu login.
 */
export const GET = handle(async () => ok(getPushPublicKey()));
