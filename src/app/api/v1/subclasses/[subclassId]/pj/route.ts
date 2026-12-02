import { readJson, handle, ok } from "@/server/http";
import { assignPj } from "@/server/controllers/subclass";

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
