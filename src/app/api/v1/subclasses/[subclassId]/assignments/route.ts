import { readJson, handle, ok } from "@/server/http";
import { createAssignment } from "@/server/controllers/assignment";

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
