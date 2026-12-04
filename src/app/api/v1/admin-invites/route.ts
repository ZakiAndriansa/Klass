import { listMyAdminInvites } from "@/server/controllers/admin-invite";
import { handle, ok } from "@/server/http";

/** `GET /api/v1/admin-invites`: undangan admin milik pengguna yang sedang login. */
export const GET = handle(async (req) => {
  const { items, meta } = await listMyAdminInvites(new URL(req.url).searchParams);
  return ok(items, 200, meta);
});
