import { deleteClass, getClass, updateClass } from "@/server/controllers/class";
import { handle, ok, readJson } from "@/server/http";

/** `GET /api/v1/classes/[classId]`: satu kelas beserta peran pengguna di dalamnya. */
export const GET = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  return ok(await getClass(classId));
});

/**
 * `PATCH /api/v1/classes/[classId]`: mengubah nama, isListed, dan memberLimit, atau
 * meminta kode undangan baru. Tema tidak lewat sini, tetapi lewat `/classes/[classId]/theme`.
 */
export const PATCH = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await updateClass(classId, body));
});

/** `DELETE /api/v1/classes/[classId]`: superadmin menghapus kelas beserta seluruh isinya. */
export const DELETE = handle(async (_req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  return ok(await deleteClass(classId));
});
