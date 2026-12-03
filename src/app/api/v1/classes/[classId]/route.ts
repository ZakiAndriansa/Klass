import { getClass } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

export const GET = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  return ok(await getClass(classId));
});
