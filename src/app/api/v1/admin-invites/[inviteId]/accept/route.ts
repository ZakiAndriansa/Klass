import { acceptMyAdminInvite } from "@/server/controllers/admin-invite";
import { handle, ok, readJson } from "@/server/http";

/** `POST /api/v1/admin-invites/[inviteId]/accept`: menerima undangan admin. */
export const POST = handle(async (req, ctx: { params: Promise<{ inviteId: string }> }) => {
  const { inviteId } = await ctx.params;
  const body = await readJson(req);
  return ok(await acceptMyAdminInvite(inviteId, body));
});
