import { handle, ok } from "@/server/http";
import { getClassProgress } from "@/server/controllers/assignment";

/**
 * GET /api/v1/classes/[classId]/progress
 * Mengambil rekap progres tugas anggota kelas (khusus Admin kelas dan PJ subkelas).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const data = await getClassProgress(classId, {
    subclassId: searchParams.get("subclassId") ?? undefined,
  });
  return ok(data);
});
