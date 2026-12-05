import { listClassMembers } from "@/server/controllers/class-member";
import { handle, ok } from "@/server/http";

/**
 * `GET /api/v1/classes/[classId]/members`: daftar anggota kelas, berhalaman.
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { items, meta } = await listClassMembers(classId, new URL(req.url).searchParams);
  return ok(items, 200, meta);
});
