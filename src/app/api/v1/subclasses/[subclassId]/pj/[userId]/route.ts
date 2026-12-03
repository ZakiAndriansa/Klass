import { handle, ok } from "@/server/http";
import { unassignPj } from "@/server/controllers/subclass";

/**
 * DELETE /api/v1/subclasses/[subclassId]
 * menghapus subkelas.
 */
export const DELETE = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; userId: string }> }) => {
    const { subclassId, userId } = await ctx.params;

    const data = await unassignPj(subclassId, userId);
    return ok(data);
  },
);
