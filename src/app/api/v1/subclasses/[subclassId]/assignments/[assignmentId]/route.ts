import { readJson, handle, ok } from "@/server/http";
import { updateAssignment } from "@/server/controllers/assignment";

/**
 * PATCH /api/v1/subclasses/[subclassId]/assignments/[assignmentId]
 * Mengubah tugas dan/atau pengingatnya di dalam subkelas.
 */
export const PATCH = handle(
  async (req, ctx: { params: Promise<{ subclassId: string; assignmentId: string }> }) => {
    const { subclassId, assignmentId } = await ctx.params;
    const body = await readJson(req);

    const data = await updateAssignment(subclassId, assignmentId, body);
    return ok(data);
  },
);
