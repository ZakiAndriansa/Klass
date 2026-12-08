import { readJson, handle, ok } from "@/server/http";
import { deleteScheduleException, upsertScheduleException } from "@/server/controllers/schedule";

type Params = { params: Promise<{ subclassId: string; scheduleId: string; originalDate: string }> };

/**
 * PUT /api/v1/subclasses/[subclassId]/schedules/[scheduleId]/exceptions/[originalDate]
 * Memindah, mengubah, atau meniadakan satu pertemuan jadwal mingguan pada `originalDate`.
 */
export const PUT = handle(async (req, ctx: Params) => {
  const { subclassId, scheduleId, originalDate } = await ctx.params;
  const body = await readJson(req);

  const data = await upsertScheduleException(subclassId, scheduleId, originalDate, body);
  return ok(data);
});

/**
 * DELETE /api/v1/subclasses/[subclassId]/schedules/[scheduleId]/exceptions/[originalDate]
 * Membatalkan pengecualian, sehingga pertemuan kembali mengikuti jadwal mingguannya.
 */
export const DELETE = handle(async (_req, ctx: Params) => {
  const { subclassId, scheduleId, originalDate } = await ctx.params;

  const data = await deleteScheduleException(subclassId, scheduleId, originalDate);
  return ok(data);
});
