import { archiveClass } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

/** `POST /api/v1/classes/[classId]/archive`: admin kelas mengarsipkan kelasnya. */
export const POST = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  return ok(await archiveClass(classId));
});
