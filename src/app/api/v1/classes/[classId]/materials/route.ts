import { handle, ok } from "@/server/http";
import { listMaterialsByClass } from "@/server/controllers/material";

/**
 * GET /api/v1/classes/[classId]/materials
 * Mengambil seluruh daftar materi di dalam kelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listMaterialsByClass(classId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});
