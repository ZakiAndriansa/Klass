import "server-only";

import { NotFoundError } from "@/server/http";
import { posterModel } from "@/server/models/poster";
import { requireSuperadmin } from "@/server/permissions";
import type { ListMeta } from "@/types/api/common";
import {
  createPosterSchema,
  posterQuerySchema,
  reorderPostersSchema,
  updatePosterSchema,
  type PosterDto,
} from "@/types/api/poster";

type PosterRow = NonNullable<Awaited<ReturnType<typeof posterModel.findById>>>;

function toPosterDto(row: PosterRow): PosterDto {
  return {
    id: row.id,
    title: row.title,
    imageUrl: row.imageUrl,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Daftar poster di halaman utama (berhalaman).
 * Siapa yang boleh: siapa saja untuk poster aktif; daftar lengkap hanya superadmin.
 */
export async function listPosters(
  searchParams: URLSearchParams,
): Promise<{ items: PosterDto[]; meta: ListMeta }> {
  const { page, limit, status } = posterQuerySchema.parse(Object.fromEntries(searchParams));

  // Poster aktif tampil di halaman publik, jadi sengaja tidak memanggil
  // `requireAuth()`. Yang dijaga hanya daftar lengkapnya.
  if (status === "all") {
    await requireSuperadmin();
    const { rows, total } = await posterModel.list({ page, limit });
    return { items: rows.map(toPosterDto), meta: { page, limit, total } };
  }

  const { rows, total } = await posterModel.listActive({ page, limit });
  return { items: rows.map(toPosterDto), meta: { page, limit, total } };
}

/**Menambah poster baru. Wewenang superadmin (PRD F11) */
export async function createPoster(input: unknown): Promise<PosterDto> {
  const { title, imageUrl, isActive, sortOrder } = createPosterSchema.parse(input);
  await requireSuperadmin();

  // `isActive` dan `sortOrder` dibiarkan `undefined` bila tidak dikirim, supaya
  // nilai awal dari database yang dipakai, bukan tebakan controller.
  const row = await posterModel.create({ title, imageUrl, isActive, sortOrder });
  return toPosterDto(row);
}

/**
 * Mengubah judul, gambar, atau keadaan aktif poster.
 * Siapa yang boleh: Superadmin
 */
export async function updatePoster(posterId: string, input: unknown): Promise<PosterDto> {
  const perubahan = updatePosterSchema.parse(input);
  await requireSuperadmin();

  // Body kosong diteruskan apa adanya. Model yang memutuskan tidak ada yang
  // diubah lalu mengembalikan baris lama, bukan menolaknya sebagai galat.
  const row = await posterModel.update(posterId, perubahan);
  if (!row) throw new NotFoundError("Poster tidak ditemukan.");

  return toPosterDto(row);
}

/**Menghapus poster. Wewenang superadmin (PRD F11) */
export async function deletePoster(posterId: string): Promise<null> {
  await requireSuperadmin();

  const berhasil = await posterModel.remove(posterId);
  if (!berhasil) throw new NotFoundError("Poster tidak ditemukan.");

  return null;
}

/**
 * Mengubah urutan tampilan semua poster sekaligus.
 * Siapa yang boleh: Superadmin.
 *
 * Model sudah menolak ID berulang dengan `ValidationError` (400) dan menulis
 * semua posisi dalam satu transaksi, jadi `false` di sini hanya berarti ada ID
 * yang tidak ditemukan dan tidak ada satu baris pun yang berubah.
 */
export async function reorderPosters(input: unknown): Promise<null> {
  const { items } = reorderPostersSchema.parse(input);
  await requireSuperadmin();

  const berhasil = await posterModel.reorder(items);
  if (!berhasil) throw new NotFoundError("Poster tidak ditemukan.");

  return null;
}
