import { getMaterialPhoto } from "@/server/controllers/material";
import { handle } from "@/server/http";

/**
 * GET /api/v1/subclasses/[subclassId]/materials/[materialId]/photo
 * Menampilkan foto materi. Response-nya gambar itu sendiri, bukan JSON.
 */
export const GET = handle(
  async (_req, ctx: { params: Promise<{ subclassId: string; materialId: string }> }) => {
    const { subclassId, materialId } = await ctx.params;
    const foto = await getMaterialPhoto(subclassId, materialId);

    const namaAscii = (foto.fileName ?? "foto").replace(/[^\x20-\x7e]|["\\]/g, "_");
    const namaAsli = encodeURIComponent(foto.fileName ?? "foto");

    return new Response(new Uint8Array(foto.fileData), {
      headers: {
        "Content-Type": foto.fileType,
        "Content-Length": String(foto.fileData.length),
        "Content-Disposition": `inline; filename="${namaAscii}"; filename*=UTF-8''${namaAsli}`,
        // Hanya untuk anggota kelas, jadi tidak boleh disimpan cache bersama.
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
);
