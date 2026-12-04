import { reorderPosters } from "@/server/controllers/poster";
import { handle, ok, readJson } from "@/server/http";

/**
 * `POST /api/v1/posters/reorder`: mengubah urutan tampilan semua poster sekaligus.
 *
 * Aksi, bukan CRUD, jadi memakai sub-sumber-daya dengan POST (lihat `docs/api.md`
 * bagian "Penamaan URL"). Body berisi `{ "items": [{ "id", "sortOrder" }] }`.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);

  return ok(await reorderPosters(body));
});
