import { resetClassTheme, updateClassTheme } from "@/server/controllers/class";
import { handle, ok, readJson } from "@/server/http";

export const PATCH = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await updateClassTheme(classId, body));
});

/** `DELETE /api/v1/classes/[classId]/theme`: superadmin mengembalikan tema ke bawaan. */
export const DELETE = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  return ok(await resetClassTheme(classId));
});
