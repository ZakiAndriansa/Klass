import { getUserAvatar } from "@/server/controllers/profile";
import { handle } from "@/server/http";

/**
 * GET /api/v1/users/[userId]/avatar
 * Menampilkan foto profil unggahan manual seorang pengguna.
 * Response berupa biner gambar langsung, bukan JSON.
 */
export const GET = handle(async (_req, ctx: { params: Promise<{ userId: string }> }) => {
  const { userId } = await ctx.params;
  const foto = await getUserAvatar(userId);

  return new Response(new Uint8Array(foto.fileData), {
    headers: {
      "Content-Type": foto.fileType,
      "Content-Length": String(foto.fileData.length),
      "Content-Disposition": 'inline; filename="avatar"',
      // Hanya untuk pengguna yang login, jadi tidak boleh disimpan cache publik.
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
