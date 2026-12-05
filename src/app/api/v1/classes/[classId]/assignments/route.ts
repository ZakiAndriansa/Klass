import { handle, ok } from "@/server/http";
import { listAssignmentsByClass } from "@/server/controllers/assignment";

/**
 * GET /api/v1/classes/[classId]/assignments
 * Mengambil seluruh daftar tugas di dalam kelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listAssignmentsByClass(classId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});
