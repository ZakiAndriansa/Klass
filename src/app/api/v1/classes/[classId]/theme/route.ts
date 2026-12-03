import { updateClassTheme } from "@/server/controllers/class";
import { handle, ok, readJson } from "@/server/http";

export const PATCH = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await updateClassTheme(classId, body));
});
