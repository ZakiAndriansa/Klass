import { z } from "zod";

import { paginationSchema } from "./common";

/**
 * SKEMA ZOD (POST /api/v1/posters)
 *
 * `sortOrder` dan `isActive` boleh tidak dikirim: model sudah punya nilai awal
 * (urutan 0, aktif). `isListed` tidak ada di sini karena poster tidak punya
 * keadaan terdaftar/tersembunyi; yang ada hanya aktif dan tidak aktif.
 */
export const createPosterSchema = z.object({
  title: z
    .string({ error: "Judul poster wajib diisi." })
    .trim()
    .min(1, "Judul poster tidak boleh kosong.")
    .max(150, "Judul poster maksimal 150 karakter."),
  imageUrl: z
    .url({ protocol: /^https?$/, error: "imageUrl harus tautan http atau https." })
    .max(2048, "imageUrl maksimal 2048 karakter."),
  isActive: z.boolean({ error: "isActive harus berupa boolean." }).optional(),
  sortOrder: z
    .number({ error: "Urutan harus berupa angka." })
    .int("Urutan harus bilangan bulat.")
    .min(0, "Urutan minimal 0.")
    .max(1_000_000, "Urutan maksimal 1.000.000.")
    .optional(),
});
export type CreatePosterInput = z.infer<typeof createPosterSchema>;

/**
 * SKEMA ZOD (PATCH /api/v1/posters/[posterId])
 *
 * Semua field opsional dan tanpa nilai awal, supaya `PATCH` benar-benar parsial:
 * field yang tidak dikirim tidak diubah. `sortOrder` tidak ada di sini karena
 * urutan hanya diubah lewat `POST /api/v1/posters/reorder` sekaligus.
 *
 * Body kosong `{}` ditolak, sesuai aturan nomor 6 di `docs/api.md`: `PATCH` yang
 * tidak membawa satu field pun berarti kirimannya sendiri yang salah.
 */
export const updatePosterSchema = z
  .object({
    title: z
      .string({ error: "Judul poster wajib berupa teks." })
      .trim()
      .min(1, "Judul poster tidak boleh kosong.")
      .max(150, "Judul poster maksimal 150 karakter.")
      .optional(),
    imageUrl: z
      .url({ protocol: /^https?$/, error: "imageUrl harus tautan http atau https." })
      .max(2048, "imageUrl maksimal 2048 karakter.")
      .optional(),
    isActive: z.boolean({ error: "isActive harus berupa boolean." }).optional(),
  })
  .refine((isi) => Object.keys(isi).length > 0, "Kirim minimal satu field untuk diubah.");
export type UpdatePosterInput = z.infer<typeof updatePosterSchema>;

/**
 * SKEMA ZOD (POST /api/v1/posters/reorder)
 *
 * Mengubah urutan tampilan sekaligus. ID berulang ditolak model dengan 400;
 * ID yang tidak ada ditolak controller dengan 404 dan tidak ada baris yang
 * berubah karena model menulisnya dalam satu transaksi.
 */
export const reorderPostersSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string({ error: "ID poster wajib diisi." }).trim().min(1, "ID poster wajib diisi."),
        sortOrder: z
          .number({ error: "Urutan harus berupa angka." })
          .int("Urutan harus bilangan bulat.")
          .min(0, "Urutan minimal 0.")
          .max(1_000_000, "Urutan maksimal 1.000.000."),
      }),
      { error: "items wajib berupa daftar poster." },
    )
    .min(1, "Daftar urutan minimal berisi satu poster.")
    .max(100, "Daftar urutan maksimal 100 poster."),
});
export type ReorderPostersInput = z.infer<typeof reorderPostersSchema>;

/**
 * SKEMA ZOD QUERY (GET /api/v1/posters)
 *
 * Bawaannya `active`, karena halaman utama hanya menampilkan poster aktif dan
 * endpoint ini boleh dibaca tanpa login. `all` menyertakan poster tidak aktif
 * dan hanya boleh diminta superadmin.
 */
export const posterQuerySchema = paginationSchema.extend({
  status: z.enum(["active", "all"], { error: "status harus active atau all." }).default("active"),
});
export type PosterQuery = z.infer<typeof posterQuerySchema>;

export type PosterDto = {
  id: string;
  title: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};
