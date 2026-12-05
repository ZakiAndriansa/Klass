import { readJson, handle, ok } from "@/server/http";
import { updateSchedule, deleteSchedule } from "@/server/controllers/schedule";

/**
 * PATCH /api/v1/subclasses/[subclassId]/schedules/[scheduleId]
 * Mengubah jadwal di dalam subkelas.
 */
export const PATCH = handle(
  async (req, ctx: { params: Promise<{ subclassId: string; scheduleId: string }> }) => {
    const { subclassId, scheduleId } = await ctx.params;
    const body = await readJson(req);

    const data = await updateSchedule(subclassId, scheduleId, body);
    return ok(data);
  },
);

/**
 * DELETE /api/v1/subclasses/[subclassId]/schedules/[scheduleId]
 * Menghapus jadwal dari dalam subkelas.
 */
export const DELETE = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; scheduleId: string }> }) => {
    const { subclassId, scheduleId } = await ctx.params;

    const data = await deleteSchedule(subclassId, scheduleId);
    return ok(data);
  },
);
