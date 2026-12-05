import { readJson, handle, ok } from "@/server/http";
import { updateSchedule } from "@/server/controllers/schedule";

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
