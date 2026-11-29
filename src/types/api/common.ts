/**
 * Bentuk umum respons API, dipakai backend (`src/server/http`) dan frontend (`src/lib/api-client`).
 */

import { z } from "zod";

/** Keterangan halaman pada respons daftar. */
export type ListMeta = {
  page: number;
  limit: number;
  total: number;
};

/** Respons berhasil. `meta` hanya ada pada daftar berhalaman. */
export type ApiSuccess<T> = {
  data: T;
  meta?: ListMeta;
};

/** Respons gagal. Frontend bercabang berdasarkan `code` dan menampilkan `message`. */
export type ApiFailure = {
  error: {
    code: string;
    message: string;
    details: unknown;
  };
};

/** Query daftar berhalaman, dipakai semua endpoint yang mengembalikan `meta`. */
export const paginationSchema = z.object({
  page: z.coerce
    .number({ error: "Halaman harus berupa angka." })
    .int("Halaman harus bilangan bulat.")
    .min(1, "Halaman minimal 1.")
    .default(1),
  limit: z.coerce
    .number({ error: "Limit harus berupa angka." })
    .int("Limit harus bilangan bulat.")
    .min(1, "Limit minimal 1.")
    .max(100, "Limit maksimal 100.")
    .default(20),
});

export type PaginationQuery = z.infer<typeof paginationSchema>;
