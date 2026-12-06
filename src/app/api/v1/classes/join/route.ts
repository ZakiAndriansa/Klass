import { joinClassByCode } from "@/server/controllers/class-member";
import { handle, ok, readJson } from "@/server/http";

/**
 * `POST /api/v1/classes/join`: gabung ke kelas hanya dengan kode undangan.
 */
export const POST = handle(async (req) => {
  const body = await readJson(req);
  return ok(await joinClassByCode(body), 201);
});
