import { readJson, handle, ok } from "@/server/http";
import { createAssignment, listAssignments } from "@/server/controllers/assignment";

/**
 * POST /api/v1/subclasses/[subclassId]/assignments
 * Membuat tugas baru di dalam subkelas.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const body = await readJson(req);

  const data = await createAssignment(subclassId, body);
  return ok(data, 201);
});

/**
 * GET /api/v1/subclasses/[subclassId]/assignments
 * Mengambil daftar tugas di dalam subkelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listAssignments(subclassId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});
