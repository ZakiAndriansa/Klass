import { z } from "zod";

import type { ClassRole } from "./class-access";

/**
 * SKEMA ZOD (POST /api/v1/classes/[classId]/join)
 *
 * `inviteCode` hanya wajib untuk kelas yang tidak terdaftar (`isListed: false`).
 * Apakah kodenya cocok atau tidak diputuskan model, bukan di sini.
 */
export const joinClassSchema = z.object({
  inviteCode: z
    .string({ error: "Kode undangan harus berupa teks." })
    .trim()
    .min(4, "Kode undangan minimal 4 karakter.")
    .max(32, "Kode undangan maksimal 32 karakter.")
    .optional(),
});
export type JoinClassInput = z.infer<typeof joinClassSchema>;

/** Keanggotaan seperti yang dikembalikan `POST /classes/{classId}/join`. */
export type MembershipDto = {
  classId: string;
  userId: string;
  role: ClassRole;
  createdAt: string;
};

/** Satu baris daftar anggota, lengkap dengan identitas pengguna. */
export type ClassMemberDto = MembershipDto & {
  name: string;
  image: string | null;
};
