import { createClass, listMyClasses } from "@/server/controllers/class";
import { handle, ok, readJson } from "@/server/http";

/**
 * `GET /api/v1/classes`: daftar kelas yang diikuti pengguna yang sedang login.
 */
export const GET = handle(async (req) => {
  const data = await listMyClasses(new URL(req.url).searchParams);
  return ok(data.items, 200, data.meta);
});

/**
 * `POST /api/v1/classes`: mengajukan kelas baru. Status awalnya `pending`,
 * jadi belum tampil sebagai kelas sampai disetujui superadmin.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);
  return ok(await createClass(body), 201);
});
