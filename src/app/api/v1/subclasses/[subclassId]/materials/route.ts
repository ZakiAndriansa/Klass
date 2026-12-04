import { readJson, handle, ok } from "@/server/http";
import { createMaterial } from "@/server/controllers/material";

/**
 * POST api/v1/subclasses/[subclassId]/materials
 * Menambahkan materi baru di dalam subkelas
 */
export const POST = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const body = await readJson(req);

  const data = await createMaterial(subclassId, body);
  return ok(data, 201);
});
