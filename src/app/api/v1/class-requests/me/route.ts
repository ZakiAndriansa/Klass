import { listMyClassRequests } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

/**
 * `GET /api/v1/class-requests/me`: pengajuan kelas milik pengguna yang sedang
 * login. Dipakai pengaju untuk memantau status pengajuannya sendiri, termasuk
 * alasan bila ditolak. Berbeda dari `/class-requests` yang hanya untuk superadmin.
 */
export const GET = handle(async (req) => {
  const { items, meta } = await listMyClassRequests(new URL(req.url).searchParams);
  return ok(items, 200, meta);
});
