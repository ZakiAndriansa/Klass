import { revokeClassAdminInvite } from "@/server/controllers/admin-invite";
import { handle, ok } from "@/server/http";

/**
 * `DELETE /api/v1/classes/[classId]/admin-invites/[inviteId]`: mencabut undangan admin.
 */
export const DELETE = handle(
  async (_req, ctx: { params: Promise<{ classId: string; inviteId: string }> }) => {
    const { classId, inviteId } = await ctx.params;
    return ok(await revokeClassAdminInvite(classId, inviteId));
  },
);
