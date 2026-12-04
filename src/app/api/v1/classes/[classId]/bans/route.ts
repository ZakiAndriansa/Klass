import { banClassMember } from "@/server/controllers/class-member";
import { handle, ok, readJson } from "@/server/http";

/**
 * `POST /api/v1/classes/[classId]/bans`: mengeluarkan anggota sekaligus memblokirnya.
 * `userId` sasaran ada di body karena alamat ini tidak memuat id anggota.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await banClassMember(classId, body), 201);
});
