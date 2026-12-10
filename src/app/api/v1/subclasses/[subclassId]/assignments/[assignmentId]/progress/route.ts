import { handle, ok, readJson } from "@/server/http";
import { updateMyAssignmentProgress } from "@/server/controllers/assignment";

/**
 * PUT /api/v1/subclasses/[subclassId]/assignments/[assignmentId]/progress
 * Memperbarui status pengerjaan tugas milik pengguna yang sedang login (`todo`, `doing`, `done`).
 */
export const PUT = handle(
  async (req, ctx: { params: Promise<{ subclassId: string; assignmentId: string }> }) => {
    const { subclassId, assignmentId } = await ctx.params;
    const body = await readJson(req);

    const data = await updateMyAssignmentProgress(subclassId, assignmentId, body);
    return ok(data);
  },
);
