import { z } from "zod";

/**
 * Warna bawaan subkelas, dipakai bergiliran bila warna tidak dikirim saat membuat subkelas.
 * Frontend boleh menampilkannya sebagai pilihan cepat; pengguna tetap boleh memakai kode hex lain.
 */
export const SUBCLASS_COLOR_PALETTE = [
  "#3B82F6",
  "#EF4444",
  "#22C55E",
  "#F97316",
  "#8B5CF6",
  "#14B8A6",
  "#EC4899",
  "#EAB308",
] as const;

/** Kode hex 6 digit seperti #3b82f6. Disimpan dengan huruf besar (#3B82F6). */
const colorSchema = z
  .string({ error: "Warna subkelas harus berupa teks." })
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Warna subkelas harus kode hex 6 digit, contoh #3B82F6.")
  .transform((nilai) => nilai.toUpperCase());

/**
 * SKEMA ZOD (POST /api/v1/classes/[classId]/subclasses)
 */
export const createSubclassSchema = z.object({
  name: z
    .string({ error: "Nama subkelas wajib berupa teks." })
    .trim()
    .min(1, "Nama subkelas tidak boleh kosong.")
    .max(150, "Nama subkelas maksimal 150 karakter."),
  description: z
    .string({ error: "Deskripsi harus berupa teks." })
    .trim()
    .max(125, "Deskripsi maksimal 125 karakter.")
    .transform((val) => (val === "" ? null : val))
    .nullable()
    .optional(),
  // Tidak dikirim: diambil bergiliran dari SUBCLASS_COLOR_PALETTE.
  color: colorSchema.optional(),
  pjUserIds: z
    .array(
      z
        .string({ error: "ID pengguna harus berupa teks." })
        .trim()
        .min(1, "ID pengguna tidak boleh kosong."),
      { error: "pjUserIds harus berupa daftar ID pengguna." },
    )
    .max(2, "PJ awal maksimal 2 orang.")
    .optional()
    .default([]),
});

export type CreateSubclassInput = z.infer<typeof createSubclassSchema>;

/**
 * SKEMA ZOD (PATCH /api/v1/subclasses/[subclassId])
 */
export const updateSubclassSchema = z
  .object({
    name: z
      .string({ error: "Nama subkelas wajib berupa teks." })
      .trim()
      .min(1, "Nama subkelas tidak boleh kosong.")
      .max(150, "Nama subkelas maksimal 150 karakter.")
      .optional(),
    description: z
      .string({ error: "Deskripsi harus berupa teks." })
      .trim()
      .max(125, "Deskripsi maksimal 125 karakter.")
      .transform((val) => (val === "" ? null : val))
      .nullable()
      .optional(),
    color: colorSchema.optional(),
  })
  .refine((isi) => Object.values(isi).some((nilai) => nilai !== undefined), {
    message: "Kirim minimal satu field untuk diubah.",
  });

export type UpdateSubclassInput = z.infer<typeof updateSubclassSchema>;

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/pj)
 */
export const assignPjSchema = z.object({
  userId: z
    .string({ error: "ID pengguna wajib diisi." })
    .trim()
    .min(1, "ID pengguna tidak boleh kosong."),
});

export type AssignPjInput = z.infer<typeof assignPjSchema>;

export type SubclassPjItemDto = {
  subclassId: string;
  userId: string;
  name: string;
  image: string | null;
  createdAt: string;
};

export type SubclassDto = {
  id: string;
  classId: string;
  name: string;
  description: string | null;
  /** Warna penanda subkelas, kode hex huruf besar seperti #3B82F6. */
  color: string;
  createdAt: string;
  updatedAt: string;
};

export type SubclassPjDto = {
  subclassId: string;
  userId: string;
  createdAt: string;
};
