import { handle, ok } from "@/server/http";
import { removeMaterial, getMaterial } from "@/server/controllers/material";

/**
 * DELETE /api/v1/subclasses/[subclassId]/materials/[materialId]
 * menghapus materi dari dalam subkelas.
 */
export const DELETE = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; materialId: string }> }) => {
    const { subclassId, materialId } = await ctx.params;

    const data = await removeMaterial(subclassId, materialId);
    return ok(data);
  },
);

/**
 * GET /api/v1/subclasses/[subclassId]/materials/[materialId]
 * Mengambil detail satu materi di dalam subkelas.
 */
export const GET = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; materialId: string }> }) => {
    const { subclassId, materialId } = await ctx.params;

    const data = await getMaterial(subclassId, materialId);
    return ok(data);
  },
);
