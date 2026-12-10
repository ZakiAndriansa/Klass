import { handle, ok } from "@/server/http";
import { getMyClassProgress } from "@/server/controllers/assignment";

/**
 * GET /api/v1/classes/[classId]/progress/me
 * Mengambil seluruh status pengerjaan tugas milik pengguna yang sedang login di satu kelas.
 */
export const GET = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;

  const data = await getMyClassProgress(classId);
  return ok(data);
});
