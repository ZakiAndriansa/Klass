import { rejectClassRequest } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

export const POST = handle(async (_req, ctx: { params: Promise<{ requestId: string }> }) => {
  const { requestId } = await ctx.params;
  return ok(await rejectClassRequest(requestId));
});
