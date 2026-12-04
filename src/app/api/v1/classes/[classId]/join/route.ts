import { joinClass } from "@/server/controllers/class-member";
import { handle, ok, readJson } from "@/server/http";

/**
 * `POST /api/v1/classes/[classId]/join`: menggabungkan diri ke kelas.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await joinClass(classId, body), 201);
});
