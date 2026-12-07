import { leaveClass } from "@/server/controllers/class-member";
import { handle, ok } from "@/server/http";

/** `POST /api/v1/classes/[classId]/leave`: keluar dari kelas sendiri. */
export const POST = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  return ok(await leaveClass(classId));
});
