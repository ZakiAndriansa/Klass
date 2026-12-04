import { handle, ok } from "@/server/http";
import { removeMaterial } from "@/server/controllers/material";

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
