import { rejectClassRequest } from "@/server/controllers/class";
import { handle, ok, readJson } from "@/server/http";

/**
 * `POST /api/v1/class-requests/[requestId]/reject`: menolak pengajuan kelas.
 * Alasan wajib dikirim di body supaya pengaju tahu apa yang harus diperbaiki.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ requestId: string }> }) => {
  const { requestId } = await ctx.params;
  const body = await readJson(req);

  return ok(await rejectClassRequest(requestId, body));
});
