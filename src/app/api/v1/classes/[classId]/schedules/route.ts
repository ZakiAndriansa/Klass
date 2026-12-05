import { handle, ok } from "@/server/http";
import { listSchedulesByClass } from "@/server/controllers/schedule";

/**
 * GET /api/v1/classes/[classId]/schedules
 * Mengambil seluruh daftar jadwal di dalam kelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listSchedulesByClass(classId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});
