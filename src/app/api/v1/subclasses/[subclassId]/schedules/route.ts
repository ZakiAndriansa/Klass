import { readJson, handle, ok } from "@/server/http";
import { createSchedule, listSchedules } from "@/server/controllers/schedule";

/**
 * GET /api/v1/subclasses/[subclassId]/schedules
 * Mengambil daftar jadwal di dalam subkelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listSchedules(subclassId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});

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
