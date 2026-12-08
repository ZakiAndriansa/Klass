import { handle, ok } from "@/server/http";
import { getScheduleCalendar } from "@/server/controllers/schedule";

/**
 * GET /api/v1/classes/[classId]/schedules/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD&subclassId=
 * Mengambil pertemuan nyata per tanggal (maksimal 62 hari), pengecualian sudah diterapkan.
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const data = await getScheduleCalendar(classId, {
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    subclassId: searchParams.get("subclassId") ?? undefined,
  });

  return ok(data);
});
