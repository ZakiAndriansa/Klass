import { listClassRequests } from "@/server/controllers/class";
import { handle, ok } from "@/server/http";

export const GET = handle(async (req) => {
  const { items, meta } = await listClassRequests(new URL(req.url).searchParams);
  return ok(items, 200, meta);
});
