import { readJson, handle, ok } from "@/server/http";
import { assignPj, listPj } from "@/server/controllers/subclass";

/**
 * GET /api/v1/subclasses/[subclassId]/pj
 * Mengambil daftar penanggung jawab (PJ) pada suatu subkelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listPj(subclassId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});

/**
 * POST (/api/v1/subclasses/[subclassId]/pj)
 * Menunjuk pj
 */
export const POST = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const body = await readJson(req);

  const data = await assignPj(subclassId, body);
  return ok(data, 201);
});
