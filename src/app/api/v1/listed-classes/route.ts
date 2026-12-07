import { listListedClasses } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

/**
 * `GET /api/v1/listed-classes`: kelas terdaftar yang bisa dimasuki tanpa kode,
 * dengan pencarian nama lewat `?q=`.
 */
export const GET = handle(async (req) => {
  const { items, meta } = await listListedClasses(new URL(req.url).searchParams);
  return ok(items, 200, meta);
});
