import { banClassMember, listClassBans } from "@/server/controllers/class-member";
import { handle, ok, readJson } from "@/server/http";

/**
 * `GET /api/v1/classes/[classId]/bans`: daftar orang yang diblokir, berhalaman. Khusus admin kelas.
 */
export const GET = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const { items, meta } = await listClassBans(classId, new URL(req.url).searchParams);
  return ok(items, 200, meta);
});

/**
 * `POST /api/v1/classes/[classId]/bans`: mengeluarkan anggota sekaligus memblokirnya.
 * `userId` sasaran ada di body karena alamat ini tidak memuat id anggota.
 */
export const POST = handle(async (req, ctx: { params: Promise<{ classId: string }> }) => {
  const { classId } = await ctx.params;
  const body = await readJson(req);
  return ok(await banClassMember(classId, body), 201);
});
