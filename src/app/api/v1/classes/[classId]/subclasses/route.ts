import { createSubclass, listSubclasses } from "@/server/controllers/subclass";
import { readJson, handle, ok } from "@/server/http";

/**
 * GET /api/v1/classes/[classId]/subclasses
 * Mengambil daftar subkelas di dalam kelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listSubclasses(classId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});

/**
 * POST /api/v1/classes/[classId]/subclasses
 * Membuat subkelas baru di dalam kelas.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);

  const data = await createSubclass(classId, body);
  return ok(data, 201);
});
