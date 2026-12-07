import { z } from "zod";

/** Ukuran maksimal foto materi: 5 MB. */
export const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

/** Batas seluruh body unggahan: foto ditambah ruang untuk judul dan pembatas formulir. */
export const MAX_PHOTO_UPLOAD_BYTES = MAX_PHOTO_SIZE + 64 * 1024;

/** Jenis foto yang boleh diunggah. Video dan berkas lain dikirim sebagai tautan (`linkUrl`). */
export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

const titleSchema = z
  .string({ error: "Judul wajib diisi." })
  .trim()
  .min(1, "Judul tidak boleh kosong.")
  .max(150, "Judul maksimal 150 karakter.");

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/materials, body JSON)
 *
 * Materi berupa tautan: video, dokumen, folder Drive, dan lainnya.
 */
export const createMaterialSchema = z.object({
  title: titleSchema,
  linkUrl: z
    .string({ error: "Tautan wajib diisi." })
    .trim()
    .max(2048, "Tautan maksimal 2048 karakter.")
    .pipe(
      z.url({ protocol: /^https?$/, error: "Tautan harus berupa URL http atau https yang valid." }),
    ),
});

export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/materials, body multipart/form-data)
 *
 * Materi berupa foto. Fotonya sendiri (field `file`) diperiksa controller, bukan di sini.
 */
export const createPhotoMaterialSchema = z.object({
  title: titleSchema,
});

export type CreatePhotoMaterialInput = z.infer<typeof createPhotoMaterialSchema>;

/**
 * Materi seperti yang dikirim API.
 *
 * Materi foto: `fileUrl` berisi alamat `GET .../materials/{materialId}/photo`, dan `fileType`,
 * `fileName`, `fileSize` terisi. Materi tautan: hanya `linkUrl` yang terisi.
 */
export type MaterialDto = {
  id: string;
  subclassId: string;
  uploadedBy: string | null;
  title: string;
  fileUrl: string | null;
  fileType: string | null;
  linkUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  createdAt: string;
  updatedAt: string;
};
