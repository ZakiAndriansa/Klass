import { deletePoster, updatePoster } from "@/server/controllers/poster";
import { handle, ok, readJson } from "@/server/http";

/**
 * `PATCH /api/v1/posters/[posterId]`: mengubah judul, gambar, atau keadaan aktif poster.
 * `sortOrder` tidak ada di sini karena urutan hanya diubah lewat `POST /api/v1/posters/reorder`.
 */
export const PATCH = handle(async (req, ctx: { params: Promise<{ posterId: string }> }) => {
  const { posterId } = await ctx.params;
  const body = await readJson(req);

  return ok(await updatePoster(posterId, body));
});

/** `DELETE /api/v1/posters/[posterId]`: menghapus poster. */
export const DELETE = handle(async (_req, ctx: { params: Promise<{ posterId: string }> }) => {
  const { posterId } = await ctx.params;

  return ok(await deletePoster(posterId));
});
