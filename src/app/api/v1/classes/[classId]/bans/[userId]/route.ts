import { unbanClassMember } from "@/server/controllers/class-member";
import { handle, ok } from "@/server/http";

/**
 * `DELETE /api/v1/classes/[classId]/bans/[userId]`: membuka blokir anggota.
 */
export const DELETE = handle(
  async (_req, ctx: { params: Promise<{ classId: string; userId: string }> }) => {
    const { classId, userId } = await ctx.params;
    return ok(await unbanClassMember(classId, userId));
  },
);
