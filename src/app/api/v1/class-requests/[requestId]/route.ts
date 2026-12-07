import { cancelClassRequest } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

/** `DELETE /api/v1/class-requests/[requestId]`: pengaju membatalkan pengajuannya yang masih pending. */
export const DELETE = handle(async (_req, ctx: { params: Promise<{ requestId: string }> }) => {
  const { requestId } = await ctx.params;
  return ok(await cancelClassRequest(requestId));
});
