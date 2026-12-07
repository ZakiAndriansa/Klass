import { readJson, readForm, isMultipart, handle, ok } from "@/server/http";
import { createMaterial, createPhotoMaterial, listMaterials } from "@/server/controllers/material";
import { MAX_PHOTO_UPLOAD_BYTES } from "@/types/api/material";

/**
 * POST api/v1/subclasses/[subclassId]/materials
 * Menambahkan materi baru di dalam subkelas.
 * Body JSON untuk materi tautan, multipart/form-data untuk materi foto.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;

  const data = isMultipart(req)
    ? await createPhotoMaterial(subclassId, () => readForm(req, MAX_PHOTO_UPLOAD_BYTES))
    : await createMaterial(subclassId, await readJson(req));
  return ok(data, 201);
});

/**
 * GET /api/v1/subclasses/[subclassId]/materials
 * Mengambil daftar materi di dalam subkelas (berhalaman).
 */
export const GET = handle(async (req, ctx: { params: Promise<{ subclassId: string }> }) => {
  const { subclassId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  const { data, meta } = await listMaterials(subclassId, {
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
  });

  return ok(data, 200, meta);
});
