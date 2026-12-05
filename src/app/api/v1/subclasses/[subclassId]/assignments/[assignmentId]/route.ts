import { readJson, handle, ok } from "@/server/http";
import { updateAssignment, deleteAssignment, getAssignment } from "@/server/controllers/assignment";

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

/**
 * DELETE /api/v1/subclasses/[subclassId]/assignments/[assignmentId]
 * Menghapus tugas dari dalam subkelas.
 */
export const DELETE = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; assignmentId: string }> }) => {
    const { subclassId, assignmentId } = await ctx.params;

    const data = await deleteAssignment(subclassId, assignmentId);
    return ok(data);
  },
);

/**
 * GET /api/v1/subclasses/[subclassId]/assignments/[assignmentId]
 * Mengambil detail satu tugas beserta pengingatnya di dalam subkelas.
 */
export const GET = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; assignmentId: string }> }) => {
    const { subclassId, assignmentId } = await ctx.params;

    const data = await getAssignment(subclassId, assignmentId);
    return ok(data);
  },
);
