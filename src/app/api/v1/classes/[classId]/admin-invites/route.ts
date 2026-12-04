import { createAdminInvite, listClassAdminInvites } from "@/server/controllers/admin-invite";
import { handle, ok, readJson } from "@/server/http";

/**
 * `GET /api/v1/classes/[classId]/admin-invites`: undangan admin di satu kelas.
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { items, meta } = await listClassAdminInvites(classId, new URL(req.url).searchParams);
  return ok(items, 200, meta);
});

/**
 * `POST /api/v1/classes/[classId]/admin-invites`: mengundang admin lewat email.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await createAdminInvite(classId, body), 201);
});
