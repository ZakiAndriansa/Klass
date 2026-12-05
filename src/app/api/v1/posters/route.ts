import { createPoster, listPosters } from "@/server/controllers/poster";
import { handle, ok, readJson } from "@/server/http";

/**
 * `GET /api/v1/posters`: poster di halaman utama, berhalaman.
 *
 * Bawaannya hanya poster aktif dan boleh dibaca tanpa login. `?status=all`
 * menyertakan yang tidak aktif dan hanya boleh diminta superadmin.
 */
export const GET = handle(async (req) => {
  const { items, meta } = await listPosters(new URL(req.url).searchParams);
  return ok(items, 200, meta);
});

/**
 * `POST /api/v1/posters`: menambah poster baru. Wewenang superadmin.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);
  return ok(await createPoster(body), 201);
});
