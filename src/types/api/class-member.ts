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

/**
 * SKEMA ZOD (POST /api/v1/classes/join)
 *
 * Gabung cukup dengan kode undangan, tanpa perlu tahu `classId`.
 * Dipakai untuk kelas privat yang tidak muncul di daftar.
 */
export const joinClassByCodeSchema = z.object({
  inviteCode: z
    .string({ error: "Kode undangan wajib diisi." })
    .trim()
    .min(4, "Kode undangan minimal 4 karakter.")
    .max(32, "Kode undangan maksimal 32 karakter."),
});
export type JoinClassByCodeInput = z.infer<typeof joinClassByCodeSchema>;

/**
 * SKEMA ZOD (POST /api/v1/classes/[classId]/bans)
 *
 * Mengeluarkan anggota sekaligus memblokirnya. `reason` boleh tidak dikirim;
 * string kosong atau hanya spasi disimpan sebagai null supaya tidak ada alasan
 * yang tampak terisi padahal isinya kosong.
 */
export const banClassMemberSchema = z.object({
  userId: z.string({ error: "userId wajib diisi." }).trim().min(1, "userId wajib diisi."),
  reason: z
    .string({ error: "Alasan harus berupa teks." })
    .trim()
    .max(500, "Alasan maksimal 500 karakter.")
    .transform((nilai) => (nilai === "" ? null : nilai))
    .nullable()
    .optional(),
});
export type BanClassMemberInput = z.infer<typeof banClassMemberSchema>;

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

/** Satu baris blokir, seperti yang dikembalikan `POST /classes/{classId}/bans`. */
export type ClassBanDto = {
  classId: string;
  userId: string;
  reason: string | null;
  createdAt: string;
};

/** Satu baris daftar blokir (`GET /classes/{classId}/bans`), lengkap dengan nama pengguna. */
export type ClassBanListItemDto = ClassBanDto & {
  name: string;
};
