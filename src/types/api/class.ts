import { z } from "zod";

import type { ClassRole } from "./class-access";
import { paginationSchema } from "./common";

export const classStatusSchema = z.enum(["pending", "active", "rejected", "archived"]);
export type ClassStatus = z.infer<typeof classStatusSchema>;

export const createClassSchema = z.object({
  name: z
    .string({ error: "Nama kelas wajib diisi." })
    .trim()
    .min(3, "Nama kelas minimal 3 karakter.")
    .max(50, "Nama kelas maksimal 50 karakter."),
  isListed: z.boolean({ error: "isListed harus berupa boolean." }).optional(),
  memberLimit: z
    .number({ error: "Batas anggota harus berupa angka." })
    .int("Batas anggota harus bilangan bulat.")
    .min(1, "Batas anggota minimal 1 orang.")
    .max(10_000, "Batas anggota maksimal 10.000 orang.")
    .nullable()
    .optional(),
});
export type CreateClassInput = z.infer<typeof createClassSchema>;

/**
 * SKEMA ZOD (PATCH /api/v1/classes/[classId])
 *
 * Berbeda dari `createClassSchema`, semua field opsional: yang tidak dikirim
 * tidak diubah. `inviteCode` tidak bisa diketik; kirim `regenerateInviteCode: true`
 * untuk mendapat kode baru. Tema tidak lewat sini, tetapi lewat `/classes/{classId}/theme`.
 *
 * Body kosong `{}` ditolak, sesuai aturan nomor 6 di `docs/api.md`: `PATCH` yang
 * tidak membawa satu field pun berarti kirimannya sendiri yang salah.
 */
export const updateClassSchema = createClassSchema
  .partial()
  .extend({
    // Kode undangan dibuat server. Admin hanya bisa meminta kode baru, misalnya
    // saat kode lama tersebar ke orang yang tidak diinginkan.
    regenerateInviteCode: z
      .literal(true, { error: "regenerateInviteCode hanya boleh bernilai true." })
      .optional(),
  })
  .refine((isi) => Object.keys(isi).length > 0, "Kirim minimal satu field untuk diubah.");
export type UpdateClassInput = z.infer<typeof updateClassSchema>;

/**
 * SKEMA ZOD QUERY (GET /api/v1/class-requests)
 *
 * Antrian berisi pengajuan yang belum diputuskan, jadi bawaannya `pending`.
 * Status lain tetap bisa diminta lewat `?status=`, misalnya `rejected` untuk
 * menelusuri pengajuan yang sudah ditolak.
 */
export const classRequestQuerySchema = paginationSchema.extend({
  status: classStatusSchema.default("pending"),
});
export type ClassRequestQuery = z.infer<typeof classRequestQuerySchema>;

/**
 * SKEMA ZOD QUERY (GET /api/v1/class-requests/me)
 *
 * Pengajuan milik pengguna yang sedang login. Berbeda dari antrian superadmin,
 * bawaannya tidak disaring status: pengaju perlu melihat semua pengajuannya,
 * termasuk yang sudah ditolak, untuk tahu mana yang masih menunggu.
 */
export const myClassRequestQuerySchema = paginationSchema.extend({
  status: classStatusSchema.optional(),
});
export type MyClassRequestQuery = z.infer<typeof myClassRequestQuerySchema>;

/**
 * SKEMA ZOD QUERY (GET /api/v1/listed-classes)
 *
 * Daftar kelas terdaftar yang bisa dimasuki tanpa kode. `q` mencari di nama kelas;
 * kosong berarti semua.
 */
export const listedClassQuerySchema = paginationSchema.extend({
  q: z
    .string({ error: "Kata pencarian harus berupa teks." })
    .trim()
    .max(50, "Kata pencarian maksimal 50 karakter.")
    .optional(),
});
export type ListedClassQuery = z.infer<typeof listedClassQuerySchema>;

/**
 * SKEMA ZOD (POST /api/v1/class-requests/[requestId]/reject)
 *
 * Alasan wajib diisi karena pengaju membacanya untuk tahu apa yang harus
 * diperbaiki sebelum mengajukan ulang.
 */
export const rejectClassRequestSchema = z.object({
  reason: z
    .string({ error: "Alasan penolakan wajib diisi." })
    .trim()
    .min(1, "Alasan penolakan wajib diisi.")
    .max(500, "Alasan penolakan maksimal 500 karakter."),
});
export type RejectClassRequestInput = z.infer<typeof rejectClassRequestSchema>;

const warnaHex = z
  .string({ error: "Warna wajib diisi." })
  .regex(/^#[0-9a-fA-F]{6}$/, "Warna harus kode heksadesimal 6 digit, mis. #f5c542.");

/** Kanal warna 0–255 menjadi terang relatif menurut WCAG 2.1. */
function terangRelatif(nilai: number): number {
  const kanal = nilai / 255;
  return kanal <= 0.03928 ? kanal / 12.92 : ((kanal + 0.055) / 1.055) ** 2.4;
}

function luminans(hex: string): number {
  const angka = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * terangRelatif((angka >> 16) & 255) +
    0.7152 * terangRelatif((angka >> 8) & 255) +
    0.0722 * terangRelatif(angka & 255)
  );
}

export function contrastRatio(warnaA: string, warnaB: string): number {
  const [terang, gelap] = [luminans(warnaA), luminans(warnaB)].sort((a, b) => b - a);
  return (terang + 0.05) / (gelap + 0.05);
}

export const classStyleSchema = z
  .object({
    color: warnaHex,
    textColor: warnaHex,
    logoUrl: z
      .url({ protocol: /^https?$/, error: "logoUrl harus tautan http atau https." })
      .max(2048, "logoUrl maksimal 2048 karakter.")
      .nullable()
      .optional(),
    backgroundUrl: z
      .url({ protocol: /^https?$/, error: "backgroundUrl harus tautan http atau https." })
      .max(2048, "backgroundUrl maksimal 2048 karakter.")
      .nullable()
      .optional(),
    bannerUrl: z
      .url({ protocol: /^https?$/, error: "bannerUrl harus tautan http atau https." })
      .max(2048, "bannerUrl maksimal 2048 karakter.")
      .nullable()
      .optional(),
  })
  .superRefine((isi, ctx) => {
    if (contrastRatio(isi.color, isi.textColor) < 4.5) {
      ctx.addIssue({
        code: "custom",
        path: ["textColor"],
        message: "Kontras teks terhadap warna kelas minimal 4,5:1 supaya tetap terbaca.",
      });
    }
  });

export type ClassStyle = z.infer<typeof classStyleSchema>;

export type ClassDto = {
  id: string;
  name: string;
  status: ClassStatus;
  isListed: boolean;
  inviteCode: string | null;
  memberLimit: number | null;
  style: ClassStyle | null;
  /** Alasan penolakan pengajuan; null selama kelas belum pernah ditolak. */
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * Kelas beserta peran pengguna di dalamnya. `role` bernilai `null` bila ia
 * superadmin tetapi bukan anggota kelas ini, sama seperti `ClassAccessDto`.
 */
export type MyClassDto = ClassDto & { role: ClassRole | null };

export type ClassRequestDto = ClassDto & { requesterName: string | null };

/**
 * Kelas terdaftar untuk daftar "cari kelas". Sengaja ringkas: kode undangan, batas
 * anggota, dan data pengaju tidak ikut karena pembacanya belum tentu anggota.
 */
export type ListedClassDto = { id: string; name: string; style: ClassStyle | null };
