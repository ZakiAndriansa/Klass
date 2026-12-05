import { z } from "zod";

/**
 * SKEMA ZOD (POST /api/v1/classes/[classId]/admin-invites)
 *
 * Email orang yang diundang menjadi admin kelas. Bentuknya diperiksa di sini,
 * bukan di model, supaya kiriman yang salah ditolak sebelum database disentuh.
 */
export const createAdminInviteSchema = z.object({
  email: z.email({ error: "Email tidak valid." }).max(255, "Email maksimal 255 karakter."),
});
export type CreateAdminInviteInput = z.infer<typeof createAdminInviteSchema>;

/**
 * SKEMA ZOD (POST /api/v1/admin-invites/[inviteId]/accept)
 *
 * `classId` ada di body, bukan di URL, karena URL penerimaan sengaja tidak
 * bersarang lebih dari dua tingkat (lihat docs/api.md bagian "Penamaan URL").
 * Model mencocokkan `inviteId`, `classId`, dan email dari sesi sekaligus.
 */
export const acceptAdminInviteSchema = z.object({
  classId: z.string({ error: "classId wajib diisi." }).trim().min(1, "classId wajib diisi."),
});
export type AcceptAdminInviteInput = z.infer<typeof acceptAdminInviteSchema>;

/**
 * Undangan admin seperti yang dikirim API.
 *
 * `invitedBy` hanya berisi ID pengundang; nama pengundang tidak dibaca model.
 * `classId` adalah ID kelas yang sedang diajukan, sesuai aturan penamaan URL.
 */
export type AdminInviteDto = {
  id: string;
  classId: string;
  /** Nama kelas, supaya penerima tahu kelas mana yang dimaksud tanpa membuka tiap id. */
  className: string;
  email: string;
  status: "pending" | "accepted" | "revoked";
  invitedBy: string | null;
  createdAt: string;
};
