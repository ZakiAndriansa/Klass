import { handle, ok } from "@/server/http";
import { listScheduleExceptions } from "@/server/controllers/schedule";

/**
 * GET /api/v1/subclasses/[subclassId]/schedules/[scheduleId]/exceptions
 * Mengambil daftar pengecualian (pertemuan yang dipindah atau ditiadakan) satu jadwal mingguan.
 */
export const GET = handle(
  async (req, ctx: { params: Promise<{ subclassId: string; scheduleId: string }> }) => {
    const { subclassId, scheduleId } = await ctx.params;
    const { searchParams } = new URL(req.url);

    const { data, meta } = await listScheduleExceptions(subclassId, scheduleId, {
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    return ok(data, 200, meta);
  },
);
