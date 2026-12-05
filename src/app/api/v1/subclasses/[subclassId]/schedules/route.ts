import { readJson, handle, ok } from "@/server/http";
import { createSchedule } from "@/server/controllers/schedule";

/**
 * POST /api/v1/subclasses/[subclassId]/schedules
 * Menambahkan jadwal baru di dalam subkelas.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const body = await readJson(req);

  const data = await createSchedule(subclassId, body);
  return ok(data, 201);
});
